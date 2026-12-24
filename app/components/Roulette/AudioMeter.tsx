'use client';

import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, User } from 'lucide-react';

export interface AudioLevelFrame {
  low: number;
  mid: number;
  high: number;
  peak: number;
  isSpeaking: boolean;
}

const IDLE_FRAME: AudioLevelFrame = {
  low: 0,
  mid: 0,
  high: 0,
  peak: 0,
  isSpeaking: false,
};

/**
 * Shared real-time Web Audio frequency analyser subscription.
 * Binds to a single audio MediaStreamTrack so downstream video filter swaps
 * never tear down the AudioContext, updates DOM refs directly via rAF
 * (zero React re-renders/sec), and never connects to audioCtx.destination.
 */
function subscribeAudioTrackLevel(
  audioTrack: MediaStreamTrack | null,
  isMuted: boolean,
  onFrame: (frame: AudioLevelFrame) => void
): () => void {
  if (!audioTrack || isMuted || !audioTrack.enabled || audioTrack.readyState === 'ended') {
    onFrame(IDLE_FRAME);
    return () => {};
  }

  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let animationFrameId = 0;
  let isCancelled = false;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) {
      onFrame(IDLE_FRAME);
      return () => {};
    }

    audioCtx = new AudioContextClass();

    if (audioCtx.state === 'suspended') {
      const resumeAudio = () => {
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
      };
      window.addEventListener('click', resumeAudio, { once: true, passive: true });
      window.addEventListener('touchstart', resumeAudio, { once: true, passive: true });
    }

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.4;

    source = audioCtx.createMediaStreamSource(new MediaStream([audioTrack]));
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const renderMeter = () => {
      if (isCancelled || !analyser) return;

      analyser.getByteFrequencyData(dataArray);
      const low = (dataArray[1] + dataArray[2] + dataArray[3]) / (3 * 255);
      const mid = (dataArray[4] + dataArray[5] + dataArray[6] + dataArray[7]) / (4 * 255);
      const high = (dataArray[8] + dataArray[9] + dataArray[10] + dataArray[11]) / (4 * 255);
      const peak = Math.max(low, mid, high);
      const isSpeaking = peak > 0.08;

      onFrame({ low, mid, high, peak, isSpeaking });
      animationFrameId = requestAnimationFrame(renderMeter);
    };

    renderMeter();
  } catch (err) {
    console.warn('[AudioMeter] Error initializing Web Audio meter:', err);
    onFrame(IDLE_FRAME);
  }

  return () => {
    isCancelled = true;
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    if (source) {
      try { source.disconnect(); } catch {}
    }
    if (analyser) {
      try { analyser.disconnect(); } catch {}
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch {}
    }
  };
}

interface AudioMeterProps {
  stream: MediaStream | null;
  isMuted?: boolean;
  className?: string;
}

export default function AudioMeter({
  stream,
  isMuted = false,
  className = '',
}: AudioMeterProps) {
  const bar1Ref = useRef<HTMLDivElement | null>(null);
  const bar2Ref = useRef<HTMLDivElement | null>(null);
  const bar3Ref = useRef<HTMLDivElement | null>(null);
  const iconRef = useRef<HTMLDivElement | null>(null);
  const primaryAudioTrack = stream?.getAudioTracks()[0] || null;

  useEffect(() => {
    return subscribeAudioTrackLevel(primaryAudioTrack, isMuted, ({ low, mid, high, isSpeaking }) => {
      const inactiveColor = isMuted ? 'rgba(244, 63, 94, 0.5)' : 'rgba(115, 115, 115, 0.6)';
      const activeColor = '#34d399';
      const color = isSpeaking ? activeColor : inactiveColor;
      const h1 = Math.max(3, Math.min(14, 3 + low * 18));
      const h2 = Math.max(3, Math.min(14, 3 + mid * 20));
      const h3 = Math.max(3, Math.min(14, 3 + high * 16));

      if (bar1Ref.current) {
        bar1Ref.current.style.height = `${h1}px`;
        bar1Ref.current.style.backgroundColor = color;
      }
      if (bar2Ref.current) {
        bar2Ref.current.style.height = `${h2}px`;
        bar2Ref.current.style.backgroundColor = color;
      }
      if (bar3Ref.current) {
        bar3Ref.current.style.height = `${h3}px`;
        bar3Ref.current.style.backgroundColor = color;
      }
      if (iconRef.current) {
        iconRef.current.style.color = isSpeaking
          ? activeColor
          : isMuted
          ? 'rgb(251, 113, 133)'
          : 'rgb(163, 163, 163)';
      }
    });
  }, [primaryAudioTrack, isMuted]);

  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 select-none pointer-events-none transition-all shadow-md ${className}`}
      aria-hidden="true"
    >
      <div ref={iconRef} className="transition-colors">
        {isMuted ? (
          <MicOff className="w-3 h-3 text-rose-400" />
        ) : (
          <Mic className="w-3 h-3 text-neutral-400" />
        )}
      </div>

      <div className="flex items-end gap-[2px] h-3.5">
        <div
          ref={bar1Ref}
          style={{ height: '3px' }}
          className="w-[2.5px] rounded-full transition-[height] duration-75"
        />
        <div
          ref={bar2Ref}
          style={{ height: '3px' }}
          className="w-[2.5px] rounded-full transition-[height] duration-75"
        />
        <div
          ref={bar3Ref}
          style={{ height: '3px' }}
          className="w-[2.5px] rounded-full transition-[height] duration-75"
        />
      </div>
    </div>
  );
}

interface VoiceAvatarProps {
  src?: string | null;
  fallbackText?: string;
  stream: MediaStream | null;
  isMuted?: boolean;
  size?: 'sm' | 'lg';
  status?: 'connected' | 'connecting' | string;
  className?: string;
}

/**
 * Profile picture with real-time voice-reactive halo & mini equalizer pill
 * built directly onto the avatar itself (replaces detached audio-meter badges).
 */
export function VoiceAvatar({
  src,
  fallbackText,
  stream,
  isMuted = false,
  size = 'sm',
  status = 'connected',
  className = '',
}: VoiceAvatarProps) {
  const outerRingRef = useRef<HTMLDivElement | null>(null);
  const avatarRingRef = useRef<HTMLDivElement | null>(null);
  const bar1Ref = useRef<HTMLDivElement | null>(null);
  const bar2Ref = useRef<HTMLDivElement | null>(null);
  const bar3Ref = useRef<HTMLDivElement | null>(null);

  const primaryAudioTrack = stream?.getAudioTracks()[0] || null;

  useEffect(() => {
    const isLarge = size === 'lg';
    return subscribeAudioTrackLevel(primaryAudioTrack, isMuted, ({ low, mid, high, peak, isSpeaking }) => {
      const clampedPeak = Math.min(1, Math.max(0, peak));
      if (outerRingRef.current) {
        if (isMuted) {
          outerRingRef.current.style.opacity = '0.25';
          outerRingRef.current.style.transform = 'scale(1)';
          outerRingRef.current.style.borderColor = 'rgba(244, 63, 94, 0.45)';
          outerRingRef.current.style.boxShadow = 'none';
        } else if (isSpeaking) {
          const scale = isLarge ? 1.08 + clampedPeak * 0.42 : 1.08 + clampedPeak * 0.28;
          outerRingRef.current.style.opacity = `${Math.min(0.95, 0.45 + clampedPeak * 0.5)}`;
          outerRingRef.current.style.transform = `scale(${scale.toFixed(3)})`;
          outerRingRef.current.style.borderColor = 'rgba(52, 211, 153, 0.85)';
          outerRingRef.current.style.boxShadow = isLarge
            ? '0 0 24px rgba(52, 211, 153, 0.35)'
            : '0 0 10px rgba(52, 211, 153, 0.4)';
        } else {
          outerRingRef.current.style.opacity = isLarge ? '0.2' : '0';
          outerRingRef.current.style.transform = 'scale(1)';
          outerRingRef.current.style.borderColor = 'rgba(255, 255, 255, 0.2)';
          outerRingRef.current.style.boxShadow = 'none';
        }
      }

      if (avatarRingRef.current) {
        avatarRingRef.current.style.borderColor = isSpeaking
          ? 'rgba(52, 211, 153, 0.9)'
          : isMuted
          ? 'rgba(244, 63, 94, 0.55)'
          : 'rgba(255, 255, 255, 0.22)';
      }

      const maxBar = isLarge ? 13 : 8;
      const minBar = 2.5;
      const h1 = Math.max(minBar, Math.min(maxBar, minBar + low * (isLarge ? 18 : 11)));
      const h2 = Math.max(minBar, Math.min(maxBar, minBar + mid * (isLarge ? 20 : 12)));
      const h3 = Math.max(minBar, Math.min(maxBar, minBar + high * (isLarge ? 16 : 10)));
      const barColor = isSpeaking
        ? '#34d399'
        : isMuted
        ? 'rgba(244, 63, 94, 0.65)'
        : 'rgba(212, 212, 212, 0.72)';

      if (bar1Ref.current) {
        bar1Ref.current.style.height = `${h1}px`;
        bar1Ref.current.style.backgroundColor = barColor;
      }
      if (bar2Ref.current) {
        bar2Ref.current.style.height = `${h2}px`;
        bar2Ref.current.style.backgroundColor = barColor;
      }
      if (bar3Ref.current) {
        bar3Ref.current.style.height = `${h3}px`;
        bar3Ref.current.style.backgroundColor = barColor;
      }
    });
  }, [primaryAudioTrack, isMuted, size]);

  if (size === 'lg') {
    return (
      <div className={`relative inline-flex items-center justify-center ${className}`}>
        <div
          ref={outerRingRef}
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-2 border-white/20 pointer-events-none transition-[opacity,border-color,box-shadow] duration-100"
        />
        <div
          ref={avatarRingRef}
          className="relative z-10 w-24 h-24 rounded-full overflow-hidden bg-neutral-900 border-2 border-white/20 shadow-2xl flex items-center justify-center transition-colors duration-100"
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" className="w-full h-full object-cover" />
          ) : fallbackText ? (
            <span className="text-2xl font-bold text-white select-none">{fallbackText}</span>
          ) : (
            <User className="w-9 h-9 text-neutral-300" />
          )}
        </div>
        <div
          aria-hidden="true"
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/90 border border-white/20 shadow-lg"
        >
          {isMuted ? (
            <MicOff className="w-3 h-3 text-rose-400" />
          ) : (
            <div className="flex items-end gap-[2.5px] h-3.5">
              <div ref={bar1Ref} className="w-[2.5px] rounded-full" style={{ height: '3px', backgroundColor: 'rgba(212,212,212,0.72)' }} />
              <div ref={bar2Ref} className="w-[2.5px] rounded-full" style={{ height: '3px', backgroundColor: 'rgba(212,212,212,0.72)' }} />
              <div ref={bar3Ref} className="w-[2.5px] rounded-full" style={{ height: '3px', backgroundColor: 'rgba(212,212,212,0.72)' }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative shrink-0 ${className}`}>
      <div
        ref={outerRingRef}
        aria-hidden="true"
        className="absolute -inset-0.5 rounded-full border border-transparent pointer-events-none transition-[opacity,border-color,box-shadow] duration-75"
      />
      <div
        ref={avatarRingRef}
        className="relative w-6 h-6 sm:w-7 sm:h-7 rounded-full overflow-hidden bg-white/10 border border-white/20 flex items-center justify-center transition-colors duration-75"
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="w-full h-full object-cover" />
        ) : fallbackText ? (
          <span className="text-[11px] font-bold text-white select-none">{fallbackText}</span>
        ) : (
          <User className="w-3.5 h-3.5 text-neutral-300" />
        )}
      </div>

      {/* Sound bars / status pill hugging the bottom-right corner of the PFP itself */}
      <span
        aria-hidden="true"
        className={`absolute -bottom-0.5 -right-1 z-10 inline-flex items-center justify-center rounded-full bg-black/95 border border-white/25 px-1 h-3 min-w-[14px] shadow ${
          status === 'connecting' ? 'animate-pulse' : ''
        }`}
      >
        {isMuted ? (
          <MicOff className="w-2 h-2 text-rose-400" />
        ) : (
          <span className="inline-flex items-end gap-[1.5px] h-2">
            <div ref={bar1Ref} className="w-[1.5px] rounded-full" style={{ height: '2.5px', backgroundColor: 'rgba(212,212,212,0.72)' }} />
            <div ref={bar2Ref} className="w-[1.5px] rounded-full" style={{ height: '2.5px', backgroundColor: 'rgba(212,212,212,0.72)' }} />
            <div ref={bar3Ref} className="w-[1.5px] rounded-full" style={{ height: '2.5px', backgroundColor: 'rgba(212,212,212,0.72)' }} />
          </span>
        )}
      </span>
    </div>
  );
}

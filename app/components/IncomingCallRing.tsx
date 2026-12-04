'use client';

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Video } from 'lucide-react';

interface IncomingCallRingProps {
  incomingCall: {
    from: string;
    fromName?: string;
    type: 'audio' | 'video';
    channelName: string;
  } | null;
  onAccept: () => void;
  onReject: () => void;
}

export function IncomingCallRing({ incomingCall, onAccept, onReject }: IncomingCallRingProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vibrateTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const stopAll = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      if (fallbackTimerRef.current) {
        clearInterval(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      if (vibrateTimerRef.current) {
        clearInterval(vibrateTimerRef.current);
        vibrateTimerRef.current = null;
      }
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(0);
        } catch {}
      }
    };

    if (!incomingCall) {
      stopAll();
      return stopAll;
    }

    const playSynthRing = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        [0, 0.22].forEach((offset) => {
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();
          osc1.type = 'sine';
          osc2.type = 'sine';
          osc1.frequency.setValueAtTime(440, now + offset);
          osc2.frequency.setValueAtTime(480, now + offset);
          gain.gain.setValueAtTime(0.08, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);
          osc1.start(now + offset);
          osc2.start(now + offset);
          osc1.stop(now + offset + 0.18);
          osc2.stop(now + offset + 0.18);
        });
      } catch {}
    };

    if (!audioRef.current) {
      audioRef.current = new Audio('/Aura_Call_2026-06-04T070202.wav');
      audioRef.current.loop = true;
    }

    const playPromise = audioRef.current.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Fallback Web Audio ringer if HTMLAudio autoplay is blocked
        playSynthRing();
        fallbackTimerRef.current = setInterval(playSynthRing, 2000);
      });
    }

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([300, 200, 300]);
        vibrateTimerRef.current = setInterval(() => {
          try {
            navigator.vibrate([300, 200, 300]);
          } catch {}
        }, 2000);
      } catch {}
    }

    return stopAll;
  }, [incomingCall]);

  if (!incomingCall) return null;

  const displayName = incomingCall.fromName || incomingCall.from;
  const showHandle =
    incomingCall.from &&
    incomingCall.fromName &&
    incomingCall.fromName.toLowerCase() !== incomingCall.from.toLowerCase();

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-2xl"
      >
        <div className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-[2.5rem] overflow-hidden shadow-2xl">
          <div className="flex flex-col items-center pt-16 pb-10 px-8 text-center">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center mb-8 ring-4 ring-white/10 ring-offset-4 ring-offset-zinc-900">
                <span className="text-3xl font-bold text-white">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              </div>
              {/* Ringing animation */}
              <div className="absolute inset-0 -m-2 rounded-full border-2 border-blue-500/50 animate-ping" />
            </div>

            <h2 className="text-2xl font-bold text-white mb-1">
              {displayName}
            </h2>
            {showHandle && (
              <p className="text-xs font-mono text-zinc-400 mb-2">
                @{incomingCall.from}
              </p>
            )}
            <p className="text-zinc-300 font-medium text-sm">
              Incoming {incomingCall.type === 'video' ? 'Video' : 'Audio'} Call...
            </p>
          </div>

          <div className="flex items-center justify-center gap-12 pb-16 px-8">
            <button
              type="button"
              onClick={onReject}
              className="group flex flex-col items-center gap-2 cursor-pointer"
            >
              <div className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center transition-transform hover:scale-110 active:scale-95">
                <PhoneOff className="w-8 h-8 text-white fill-current" />
              </div>
              <span className="text-xs font-semibold text-zinc-400 group-hover:text-red-400">Decline</span>
            </button>

            <button
              type="button"
              onClick={onAccept}
              className="group flex flex-col items-center gap-2 cursor-pointer"
            >
              <div className="w-20 h-20 rounded-full bg-green-500 flex items-center justify-center transition-transform hover:scale-110 active:scale-95 shadow-[0_0_30px_rgba(34,197,94,0.3)]">
                {incomingCall.type === 'video' ? (
                  <Video className="w-10 h-10 text-white fill-current" />
                ) : (
                  <Phone className="w-10 h-10 text-white fill-current" />
                )}
              </div>
              <span className="text-xs font-semibold text-white group-hover:text-green-400">Accept</span>
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

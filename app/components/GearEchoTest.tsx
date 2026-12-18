'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Mic, RotateCcw, Volume2 } from 'lucide-react';
import AudioMeter from './Roulette/AudioMeter';
import { applyHtmlMediaAudioRoute } from '@/app/utils/audioRouting';
import { describeMediaError } from '@/app/lib/browserCompat';

type EchoPhase = 'idle' | 'recording' | 'playing' | 'done' | 'error';

interface GearEchoTestProps {
  selectedMicId?: string;
  selectedSpeakerId?: string;
}

/** Synthesize a soft 2-note confirmation chime as a WAV Blob for HTMLAudioElement sink routing. */
function buildChimeWavBlob(): Blob {
  const sampleRate = 24000;
  const durationSec = 0.72;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const isSecond = t >= 0.24;
    const freq = isSecond ? 659.25 : 523.25; // C5 -> E5
    const noteT = isSecond ? t - 0.24 : t;
    const noteLen = isSecond ? 0.48 : 0.24;
    const attack = Math.min(1, noteT / 0.015);
    const decay = Math.exp((-4.5 * noteT) / noteLen);
    const sample = Math.sin(2 * Math.PI * freq * noteT) * 0.28 * attack * decay;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

export default function GearEchoTest({
  selectedMicId = '',
  selectedSpeakerId = '',
}: GearEchoTestProps) {
  const [speakerTesting, setSpeakerTesting] = useState(false);
  const [speakerPassed, setSpeakerPassed] = useState(false);
  const [echoPhase, setEchoPhase] = useState<EchoPhase>('idle');
  const [secondsLeft, setSecondsLeft] = useState(4);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const peakDetectedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peakRafRef = useRef<number | null>(null);

  const cleanupRecording = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (peakRafRef.current) {
      cancelAnimationFrame(peakRafRef.current);
      peakRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setMicStream(null);
  }, []);

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = '';
      }
    };
  }, [cleanupRecording]);

  const ensureAudioElement = () => {
    if (!audioElRef.current) {
      audioElRef.current = new Audio();
      audioElRef.current.setAttribute('playsinline', 'true');
    }
    return audioElRef.current;
  };

  const handleSpeakerTest = async () => {
    setStatusMsg(null);
    setSpeakerTesting(true);
    try {
      const audioEl = ensureAudioElement();
      audioEl.pause();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      const url = URL.createObjectURL(buildChimeWavBlob());
      objectUrlRef.current = url;
      audioEl.src = url;
      await applyHtmlMediaAudioRoute('speaker', [audioEl], selectedSpeakerId);
      audioEl.onended = () => {
        setSpeakerTesting(false);
        setSpeakerPassed(true);
      };
      await audioEl.play();
      setSpeakerPassed(true);
    } catch {
      setSpeakerTesting(false);
      setStatusMsg('Could not play sound. Unmute tab or check output device.');
    }
  };

  const monitorPeak = (stream: MediaStream) => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const src = ctx.createMediaStreamSource(stream);
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let max = 0;
        for (let i = 0; i < data.length; i++) {
          if (data[i] > max) max = data[i];
        }
        if (max > 14) peakDetectedRef.current = true;
        peakRafRef.current = requestAnimationFrame(tick);
      };
      peakRafRef.current = requestAnimationFrame(tick);
    } catch {}
  };

  const handleEchoTest = async () => {
    if (echoPhase === 'recording') {
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      return;
    }

    cleanupRecording();
    setStatusMsg(null);
    peakDetectedRef.current = false;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setEchoPhase('error');
      setStatusMsg('Microphone test is not supported in this browser.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: selectedMicId
          ? {
              deviceId: { exact: selectedMicId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
        video: false,
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }

      micStreamRef.current = stream;
      setMicStream(stream);
      monitorPeak(stream);

      if (typeof MediaRecorder === 'undefined') {
        setEchoPhase('done');
        setStatusMsg('Live mic connected. Watch the green bars move as you speak.');
        stopTimeoutRef.current = setTimeout(() => cleanupRecording(), 4000);
        return;
      }

      const chunks: BlobPart[] = [];
      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        const heardSignal = peakDetectedRef.current;
        cleanupRecording();

        if (chunks.length === 0) {
          setEchoPhase('error');
          setStatusMsg('No audio was captured. Try switching your mic above.');
          return;
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        try {
          const audioEl = ensureAudioElement();
          audioEl.src = url;
          await applyHtmlMediaAudioRoute('speaker', [audioEl], selectedSpeakerId);
          setEchoPhase('playing');
          audioEl.onended = () => {
            setEchoPhase('done');
            setStatusMsg(
              heardSignal
                ? 'Playback finished. If you heard your voice, your mic + speaker work.'
                : 'Playback finished, but your mic input sounded silent—check hardware mute or switch mics.'
            );
          };
          await audioEl.play();
        } catch {
          setEchoPhase('done');
          setStatusMsg(
            heardSignal
              ? 'Mic captured sound cleanly, but autoplay blocked echo playback.'
              : 'Mic connected, but sounded silent. Check hardware mute.'
          );
        }
      };

      setEchoPhase('recording');
      setSecondsLeft(4);
      recorder.start();

      intervalRef.current = setInterval(() => {
        setSecondsLeft((prev) => Math.max(0, prev - 1));
      }, 1000);

      stopTimeoutRef.current = setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 4000);
    } catch (err) {
      cleanupRecording();
      setEchoPhase('error');
      const described = describeMediaError(err);
      setStatusMsg(`${described.title}: ${described.advice}`);
    }
  };

  return (
    <div className="space-y-2.5 pt-2.5 border-t border-white/10">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
          Audio &amp; Echo Check
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={handleSpeakerTest}
          disabled={speakerTesting}
          className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-white transition-colors cursor-pointer disabled:opacity-60"
        >
          {speakerTesting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : speakerPassed ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
          <span>{speakerTesting ? 'Playing...' : 'Test Speaker'}</span>
        </button>

        <button
          type="button"
          onClick={handleEchoTest}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
            echoPhase === 'recording'
              ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
              : echoPhase === 'playing'
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-white/10 hover:bg-white/15 border-white/10 text-white'
          }`}
        >
          {echoPhase === 'recording' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
              <span>Speak ({secondsLeft}s)</span>
            </>
          ) : echoPhase === 'playing' ? (
            <>
              <Volume2 className="w-3.5 h-3.5 animate-pulse" />
              <span>Echoing...</span>
            </>
          ) : echoPhase === 'done' ? (
            <>
              <RotateCcw className="w-3 h-3 text-emerald-400" />
              <span>Retest Mic</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5" />
              <span>4s Mic Echo</span>
            </>
          )}
        </button>
      </div>

      {micStream && (
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10">
          <span className="text-[10px] text-neutral-300">Live mic input</span>
          <AudioMeter stream={micStream} />
        </div>
      )}

      {statusMsg && (
        <p className="text-[10px] leading-snug text-neutral-300">{statusMsg}</p>
      )}
    </div>
  );
}

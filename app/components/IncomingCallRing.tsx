'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Video, Volume2 } from 'lucide-react';
import { SupertimeMark } from './SupertimeLogo';

export interface IncomingCallPayload {
  from: string;
  fromName?: string;
  fromAvatar?: string;
  type: 'audio' | 'video';
  channelName: string;
}

interface IncomingCallRingProps {
  incomingCall: IncomingCallPayload | null;
  onAccept: () => void;
  onReject: () => void;
}

function IncomingCallRingStage({
  incomingCall,
  onAccept,
  onReject,
}: {
  incomingCall: IncomingCallPayload;
  onAccept: () => void;
  onReject: () => void;
}) {
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [ringSeconds, setRingSeconds] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio('/Aura_Call_2026-06-04T070202.wav');
    audio.loop = true;
    audioRef.current = audio;

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    }

    const timer = setInterval(() => {
      setRingSeconds((s) => s + 1);
    }, 1000);

    return () => {
      clearInterval(timer);
      audio.pause();
      audio.currentTime = 0;
    };
  }, []);

  const handleEnableSound = () => {
    if (!audioRef.current) return;
    audioRef.current
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  };

  const displayName = incomingCall.fromName || incomingCall.from || 'Someone';
  const showHandle =
    incomingCall.from &&
    incomingCall.from !== displayName &&
    !/^user_/i.test(incomingCall.from);
  const isVideo = incomingCall.type === 'video';
  const hasPortrait = Boolean(incomingCall.fromAvatar && !imgError);

  const mins = Math.floor(ringSeconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = (ringSeconds % 60).toString().padStart(2, '0');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-[1000] h-[100dvh] w-full bg-[#060606] text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* FULL-SCREEN MONOCHROME PORTRAIT OR OBSIDIAN • × CANVAS */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#060606]">
        {hasPortrait ? (
          <motion.img
            src={incomingCall.fromAvatar}
            alt={displayName}
            onError={() => setImgError(true)}
            initial={{ scale: 1.06, opacity: 0.6 }}
            animate={{ scale: [1.02, 1.07, 1.02], opacity: 1 }}
            transition={{
              scale: { duration: 11, repeat: Infinity, ease: 'easeInOut' },
              opacity: { duration: 0.45 },
            }}
            className="w-full h-full object-cover object-center grayscale contrast-[1.18] brightness-[0.84]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#060606]">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.08) 0%, rgba(16,185,129,0.05) 32%, rgba(6,6,6,0) 70%)',
              }}
            />
            <motion.div
              animate={{ scale: [1, 1.04, 1], opacity: [0.18, 0.28, 0.18] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="flex flex-col items-center"
            >
              <SupertimeMark size={200} className="text-white" />
            </motion.div>
          </div>
        )}

        {/* Chiaroscuro Editorial Scrims */}
        <div className="absolute inset-0 bg-black/25 pointer-events-none" />
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#060606]/90 via-[#060606]/40 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#060606] via-[#060606]/85 to-transparent pointer-events-none" />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 40%, rgba(6,6,6,0) 35%, rgba(6,6,6,0.78) 100%)',
          }}
        />
      </div>

      {/* Subtle 1px Pentagram Architectural Frame */}
      <div className="pointer-events-none absolute inset-3 sm:inset-5 rounded-[1.75rem] border border-white/[0.09] z-10" />

      {/* Top Monochrome Status Bar */}
      <div className="relative z-20 flex items-center justify-between px-7 sm:px-9 pt-[max(1.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <SupertimeMark size={18} className="text-white/90" />
          <span className="font-mono text-[10px] uppercase tracking-[0.26em] text-zinc-300">
            Supertime
          </span>
        </div>

        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/[0.12]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse shadow-[0_0_8px_#10B981]" />
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-200">
            {isVideo ? 'Video' : 'Audio'} · {mins}:{secs}
          </span>
        </div>
      </div>

      {/* Lower-Third Identity + Monochrome / Red & Green Hardware Controls */}
      <div className="relative z-20 px-7 sm:px-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] flex flex-col justify-end">
        <div className="max-w-md mx-auto w-full">
          {/* Editorial Eyebrow */}
          <div className="flex items-center gap-2 mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shadow-[0_0_10px_#10B981]" />
            <span className="font-mono text-[10px] uppercase tracking-[0.26em] text-zinc-300">
              Incoming {isVideo ? 'Video' : 'Audio'} Session
            </span>
          </div>

          {/* Caller Name */}
          <h2 className="text-4xl sm:text-5xl font-semibold tracking-[-0.03em] text-white leading-[1.04] truncate">
            {displayName}
          </h2>

          {/* Subline */}
          <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-400">
            {showHandle ? `@${incomingCall.from} · ` : ''}Waiting in your studio
          </p>

          {autoplayBlocked && (
            <button
              type="button"
              onClick={handleEnableSound}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.08] backdrop-blur-md border border-white/[0.14] font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-200 hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#10B981]" />
              Tap to unmute ringtone
            </button>
          )}

          {/* Hairline Divider */}
          <div className="my-7 h-px w-full bg-white/[0.10]" />

          {/* Tactile Monochrome Controls with Intentional Red & Green Signals */}
          <div className="flex items-center justify-between px-4 sm:px-6">
            {/* Decline: Matte Obsidian + Crimson LED Signal */}
            <button
              type="button"
              onClick={onReject}
              className="group flex flex-col items-center gap-3 cursor-pointer"
            >
              <div className="relative w-[72px] h-[72px] rounded-full bg-[#0C0C0E]/85 backdrop-blur-xl border border-white/[0.16] flex items-center justify-center transition-all group-hover:border-red-500/60 group-hover:bg-red-500/15 active:scale-95 shadow-[0_16px_40px_rgba(0,0,0,0.65)]">
                <PhoneOff className="w-6 h-6 text-[#EF4444]" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400 group-hover:text-red-300">
                Decline
              </span>
            </button>

            {/* Answer: Pure Light Contrast + Live Emerald Presence Ring */}
            <button
              type="button"
              onClick={onAccept}
              className="group flex flex-col items-center gap-3 cursor-pointer"
            >
              <div className="relative flex items-center justify-center">
                <motion.div
                  animate={{ scale: [1, 1.32], opacity: [0.55, 0] }}
                  transition={{ duration: 1.9, repeat: Infinity, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full border border-[#10B981] pointer-events-none"
                />
                <div className="relative w-[76px] h-[76px] rounded-full bg-white text-[#060606] border-2 border-[#10B981] flex items-center justify-center transition-all shadow-[0_0_40px_rgba(16,185,129,0.42)] group-hover:scale-105 active:scale-95">
                  {isVideo ? (
                    <Video className="w-7 h-7 fill-current" />
                  ) : (
                    <Phone className="w-7 h-7 fill-current" />
                  )}
                </div>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white group-hover:text-[#10B981]">
                Answer
              </span>
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function IncomingCallRing({ incomingCall, onAccept, onReject }: IncomingCallRingProps) {
  return (
    <AnimatePresence>
      {incomingCall && (
        <IncomingCallRingStage
          key={incomingCall.channelName}
          incomingCall={incomingCall}
          onAccept={onAccept}
          onReject={onReject}
        />
      )}
    </AnimatePresence>
  );
}

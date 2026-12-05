'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Video, Volume2 } from 'lucide-react';
import { SupertimeMark } from './SupertimeLogo';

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
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (incomingCall) {
      if (!audioRef.current) {
        audioRef.current = new Audio('/Aura_Call_2026-06-04T070202.wav');
        audioRef.current.loop = true;
      }

      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setAutoplayBlocked(false);
          })
          .catch(() => {
            setAutoplayBlocked(true);
          });
      }
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    }

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, [incomingCall]);

  const handleEnableSound = () => {
    if (!audioRef.current) return;
    audioRef.current
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  };

  if (!incomingCall) return null;

  const displayName = incomingCall.fromName || incomingCall.from || 'Someone';
  const initial = displayName.charAt(0).toUpperCase();
  const isVideo = incomingCall.type === 'video';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="fixed inset-0 z-[1000] h-[100dvh] w-full bg-[#060606] text-white flex flex-col justify-between overflow-hidden select-none"
      >
        {/* Subtle A24 / Obsidian ambient presence halo */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.13) 0%, rgba(16, 185, 129, 0.03) 36%, rgba(6, 6, 6, 0) 70%)',
          }}
        />

        {/* Hairline Top Bar */}
        <div className="relative z-10 flex items-center justify-between px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <SupertimeMark size={20} className="text-white" />
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400">
              Supertime · Call
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.10]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse shadow-[0_0_8px_#10B981]" />
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-200">
              {isVideo ? 'Video' : 'Audio'}
            </span>
          </div>
        </div>

        {/* Center Identity Stage */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="relative flex items-center justify-center mb-10">
            {/* Concentric calm pulse rings */}
            <motion.div
              animate={{ scale: [1, 1.35], opacity: [0.35, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
              className="absolute w-36 h-36 rounded-[2.5rem] border border-[#10B981]/50 pointer-events-none"
            />
            <motion.div
              animate={{ scale: [1, 1.65], opacity: [0.22, 0] }}
              transition={{ duration: 2.4, delay: 0.7, repeat: Infinity, ease: 'easeOut' }}
              className="absolute w-36 h-36 rounded-[2.75rem] border border-white/20 pointer-events-none"
            />

            {/* Squircle Caller Emblem */}
            <div className="relative w-32 h-32 rounded-[2.25rem] bg-[#0F0F12] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex items-center justify-center">
              <span className="text-4xl font-semibold tracking-tight text-white">
                {initial}
              </span>
              <div className="absolute -bottom-2.5 -right-2.5 w-9 h-9 rounded-2xl bg-[#060606] border border-white/[0.16] flex items-center justify-center shadow-lg">
                <SupertimeMark size={18} className="text-[#10B981]" />
              </div>
            </div>
          </div>

          <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#10B981] mb-3">
            Incoming {isVideo ? 'Video' : 'Audio'} Session
          </p>

          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white mb-2 max-w-sm truncate">
            {displayName}
          </h2>

          {incomingCall.from && incomingCall.from !== displayName && (
            <p className="font-mono text-xs text-zinc-500 tracking-wide">
              @{incomingCall.from}
            </p>
          )}

          {autoplayBlocked && (
            <button
              type="button"
              onClick={handleEnableSound}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] border border-white/[0.12] text-xs font-medium text-zinc-300 hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#10B981]" />
              Tap to hear ringtone
            </button>
          )}
        </div>

        {/* Bottom Thumb-Reach Controls */}
        <div className="relative z-10 px-8 pt-6 pb-[max(2.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.06] bg-gradient-to-t from-black/80 to-transparent">
          <div className="max-w-xs mx-auto flex items-center justify-between gap-10">
            <button
              type="button"
              onClick={onReject}
              className="group flex flex-col items-center gap-3 cursor-pointer"
            >
              <div className="w-[72px] h-[72px] rounded-full bg-white/[0.06] border border-white/[0.14] flex items-center justify-center transition-all group-hover:bg-red-500/20 group-hover:border-red-500/50 active:scale-95">
                <PhoneOff className="w-7 h-7 text-red-400" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400 group-hover:text-red-300">
                Decline
              </span>
            </button>

            <button
              type="button"
              onClick={onAccept}
              className="group flex flex-col items-center gap-3 cursor-pointer"
            >
              <div className="w-[76px] h-[76px] rounded-full bg-[#10B981] text-black flex items-center justify-center transition-all shadow-[0_0_40px_rgba(16,185,129,0.45)] group-hover:scale-105 active:scale-95">
                {isVideo ? (
                  <Video className="w-7 h-7 fill-current" />
                ) : (
                  <Phone className="w-7 h-7 fill-current" />
                )}
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white group-hover:text-[#10B981]">
                Answer
              </span>
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

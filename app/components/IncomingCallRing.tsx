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

    return () => {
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
  const isVideo = incomingCall.type === 'video';
  const hasPortrait = Boolean(incomingCall.fromAvatar && !imgError);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[1000] h-[100dvh] w-full bg-[#060606] text-white flex flex-col justify-end overflow-hidden select-none"
    >
      {/* Full-screen monochrome portrait */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#060606]">
        {hasPortrait ? (
          <motion.img
            src={incomingCall.fromAvatar}
            alt={displayName}
            onError={() => setImgError(true)}
            initial={{ scale: 1.04, opacity: 0.7 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="w-full h-full object-cover object-center grayscale contrast-[1.15] brightness-[0.85]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#060606]">
            <SupertimeMark size={160} className="text-white opacity-15" />
          </div>
        )}

        {/* Clean dark bottom gradient for effortless readability */}
        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-[#060606] via-[#060606]/70 to-transparent pointer-events-none" />
      </div>

      {/* Minimal lower-third identity + Decline / Answer */}
      <div className="relative z-10 px-8 pb-[max(3rem,env(safe-area-inset-bottom))] max-w-md mx-auto w-full text-center">
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white truncate">
          {displayName}
        </h2>

        <p className="mt-1.5 text-xs uppercase tracking-[0.22em] text-zinc-400">
          {isVideo ? 'Video' : 'Audio'}
        </p>

        {autoplayBlocked && (
          <button
            type="button"
            onClick={handleEnableSound}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 text-[11px] text-zinc-300 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#10B981]" />
            Unmute
          </button>
        )}

        <div className="mt-12 flex items-center justify-center gap-14">
          <button
            type="button"
            onClick={onReject}
            aria-label="Decline"
            className="w-[68px] h-[68px] rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/[0.14] flex items-center justify-center transition-all hover:bg-red-500/20 active:scale-95 cursor-pointer"
          >
            <PhoneOff className="w-6 h-6 text-[#EF4444]" />
          </button>

          <button
            type="button"
            onClick={onAccept}
            aria-label="Answer"
            className="relative flex items-center justify-center cursor-pointer"
          >
            <motion.div
              animate={{ scale: [1, 1.3], opacity: [0.45, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
              className="absolute inset-0 rounded-full border border-[#10B981] pointer-events-none"
            />
            <div className="relative w-[68px] h-[68px] rounded-full bg-white text-[#060606] border border-[#10B981] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shadow-[0_0_32px_rgba(16,185,129,0.35)]">
              {isVideo ? (
                <Video className="w-6 h-6 fill-current" />
              ) : (
                <Phone className="w-6 h-6 fill-current" />
              )}
            </div>
          </button>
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

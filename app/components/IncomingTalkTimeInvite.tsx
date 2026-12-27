'use client';

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Radio, X, ArrowRight } from 'lucide-react';

interface TalkTimeInvite {
  from: string;
  fromEmail: string;
  roomId: string;
  roomTitle: string;
  joinUrl: string;
}

interface IncomingTalkTimeInviteProps {
  invite: TalkTimeInvite | null;
  onDismiss: () => void;
}

export function IncomingTalkTimeInvite({ invite, onDismiss }: IncomingTalkTimeInviteProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (invite) {
      // Soft chime — reuse the existing call sound at lower volume
      try {
        if (!audioRef.current) {
          audioRef.current = new Audio('/Aura_Call_2026-06-04T070202.wav');
          audioRef.current.volume = 0.4;
          audioRef.current.loop = false;
        }
        audioRef.current.play().catch(() => {});
      } catch {}
    } else {
      audioRef.current?.pause();
    }
  }, [invite]);

  // Auto-dismiss after 30s
  useEffect(() => {
    if (!invite) return;
    const t = setTimeout(onDismiss, 30000);
    return () => clearTimeout(t);
  }, [invite, onDismiss]);

  return (
    <AnimatePresence>
      {invite && (
        <motion.div
          initial={{ opacity: 0, y: 80, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 80, scale: 0.92 }}
          transition={{ type: 'spring', damping: 22, stiffness: 260 }}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9999] w-full max-w-sm px-4"
        >
          <div className="relative bg-surface/95 backdrop-blur-2xl border border-border rounded-2xl shadow-2xl overflow-hidden">

            {/* Dismiss */}
            <button
              onClick={onDismiss}
              className="absolute top-3.5 right-3.5 z-10 w-7 h-7 rounded-full bg-background border border-border flex items-center justify-center text-muted hover:text-foreground transition-all cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            <div className="relative z-10 p-5 flex items-start gap-3.5">
              {/* Icon */}
              <div className="relative flex-shrink-0">
                <div className="w-11 h-11 bg-foreground/5 border border-border rounded-full flex items-center justify-center">
                  <Radio className="w-5 h-5 text-foreground" />
                </div>
                <div className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-surface animate-pulse" />
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted px-2 py-0.5 bg-background border border-border rounded-full">
                    TalkTime Invite
                  </span>
                </div>
                <p className="text-sm font-semibold text-foreground leading-tight">
                  {invite.from} wants to talk
                </p>
                <p className="text-xs text-muted mt-0.5 truncate">
                  &quot;{invite.roomTitle}&quot;
                </p>

                {/* Actions */}
                <div className="flex items-center gap-2 mt-3.5">
                  <button
                    onClick={() => {
                      window.location.href = invite.joinUrl;
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 bg-foreground text-background font-semibold text-xs rounded-full hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span>Join Now</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onDismiss}
                    className="px-4 py-2 bg-background border border-border text-muted text-xs font-medium rounded-full hover:text-foreground transition-all cursor-pointer"
                  >
                    Later
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

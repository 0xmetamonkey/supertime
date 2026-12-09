'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  X,
  Sparkles,
  Coins,
  CheckCircle2,
  Volume2,
  Video,
  Mic,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  playPingSentSound,
  playYahooBuzzSound,
  triggerScreenBuzz,
  unlockSoundEffects,
} from '../utils/soundEffects';
import type { ChatMessage } from './chat/upgrade/useChatConnection';

interface PingModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUsername: string;
  isPreview?: boolean;
  videoRate?: number;
  audioRate?: number;
  onOpenChat?: () => void;
  onSuccess?: (dmMessage?: ChatMessage) => void;
}

const QUICK_CHIPS: Array<{ label: string; type?: 'free' | 'paid'; text: string }> = [
  { label: 'Got a min?', text: 'Hey! Got a minute right now?' },
  { label: 'Free sesh?', type: 'free', text: 'Up for a quick free sesh?' },
  { label: 'Paid sesh?', type: 'paid', text: 'Ready to book a paid sesh right now!' },
  { label: 'Check DM!', text: 'Just sent you a message — check your DM!' },
];

export default function PingModal({
  isOpen,
  onClose,
  targetUsername,
  isPreview = false,
  videoRate: propVideoRate,
  audioRate: propAudioRate,
  onOpenChat,
  onSuccess,
}: PingModalProps) {
  const [mounted, setMounted] = useState(false);
  const [sessionType, setSessionType] = useState<'free' | 'paid'>('free');
  const [callMode, setCallMode] = useState<'video' | 'audio'>('video');
  const [duration, setDuration] = useState<number>(15);
  const [rates, setRates] = useState<{ video: number; audio: number }>({
    video: propVideoRate ?? 100,
    audio: propAudioRate ?? 50,
  });
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setStatus('idle');
    setErrorMsg('');
    unlockSoundEffects();

    if (propVideoRate !== undefined || propAudioRate !== undefined) {
      setRates({
        video: propVideoRate ?? 100,
        audio: propAudioRate ?? 50,
      });
      return;
    }

    fetch(`/api/user/rates?username=${encodeURIComponent(targetUsername)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setRates({
            video: Number(data.videoRate) || 100,
            audio: Number(data.audioRate) || 50,
          });
        }
      })
      .catch(() => {});
  }, [isOpen, targetUsername, propVideoRate, propAudioRate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeRate = callMode === 'video' ? rates.video : rates.audio;

  const handleTestBuzz = () => {
    unlockSoundEffects();
    playYahooBuzzSound();
    triggerScreenBuzz('full');
  };

  const handleSendPing = async () => {
    if (isPreview) {
      handleTestBuzz();
      return;
    }

    unlockSoundEffects();
    setSending(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: targetUsername,
          type: sessionType,
          callMode,
          duration,
          message: message.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send ping');
      }

      playPingSentSound();
      triggerScreenBuzz('recoil');
      setStatus('success');
      onSuccess?.(data.dmMessage);

      // If there's no explicit Open Chat button (e.g. already inside chat), auto-close smoothly
      if (!onOpenChat) {
        setTimeout(() => {
          onClose();
          setStatus('idle');
          setMessage('');
        }, 1050);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong');
      setStatus('error');
    } finally {
      setSending(false);
    }
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[99999] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="bg-surface border border-border/80 dark:border-white/10 rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-sm max-h-[90dvh] overflow-y-auto p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] relative"
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4 sm:hidden" />

            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-border/60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FACC15]/15 border border-[#FACC15]/35 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5 text-amber-500 dark:text-[#FACC15] fill-current" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-foreground tracking-tight truncate">
                    Buzz @{targetUsername}
                  </h3>
                  <p className="text-xs text-muted">
                    Shakes their screen & drops into chat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full hover:bg-foreground/5 flex items-center justify-center text-muted hover:text-foreground transition-colors cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {status === 'success' ? (
              <div className="py-8 text-center">
                <motion.div
                  initial={{ scale: 0.7, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  className="w-14 h-14 bg-[#FACC15]/20 text-amber-500 dark:text-[#FACC15] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#FACC15]/40"
                >
                  <CheckCircle2 className="w-7 h-7" />
                </motion.div>
                <h4 className="font-semibold text-lg text-foreground">Buzzed!</h4>
                <p className="text-xs text-muted mt-1">
                  Sent {sessionType === 'paid' ? `Paid (₹${activeRate}/m)` : 'Free'} {duration}m{' '}
                  {callMode} sesh ping to @{targetUsername}.
                </p>

                {onOpenChat && (
                  <div className="mt-6 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setStatus('idle');
                        setMessage('');
                        onOpenChat();
                      }}
                      className="w-full py-3 bg-[#FACC15] hover:bg-[#FDE047] text-zinc-950 font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <span>View Ping in Chat</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setStatus('idle');
                        setMessage('');
                      }}
                      className="w-full py-2.5 text-xs font-medium text-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                      Stay on profile
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3.5 pt-4">
                {isPreview && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FACC15]/10 border border-[#FACC15]/30 text-xs text-foreground/80">
                    This is your public profile preview — tap below to feel the Buzz effect yourself.
                  </div>
                )}

                {/* Free vs Paid Toggle */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-background rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setSessionType('free')}
                    className={`py-2.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      sessionType === 'free'
                        ? 'bg-surface text-foreground shadow-sm border border-border/80'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Free Sesh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionType('paid')}
                    className={`py-2.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      sessionType === 'paid'
                        ? 'bg-surface text-foreground shadow-sm border border-border/80'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    <span>Paid Sesh · ₹{activeRate}/m</span>
                  </button>
                </div>

                {/* Format (Video / Audio) + Duration (5 / 15 / 30m) */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-background rounded-xl border border-border">
                    <button
                      type="button"
                      onClick={() => setCallMode('video')}
                      className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        callMode === 'video'
                          ? 'bg-surface text-foreground shadow-sm border border-border/80'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCallMode('audio')}
                      className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        callMode === 'audio'
                          ? 'bg-surface text-foreground shadow-sm border border-border/80'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Audio</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-1 bg-background rounded-xl border border-border">
                    {[5, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDuration(mins)}
                        className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-0.5 transition-all cursor-pointer ${
                          duration === mins
                            ? 'bg-surface text-foreground shadow-sm border border-border/80'
                            : 'text-muted hover:text-foreground'
                        }`}
                        title={`${mins} minutes`}
                      >
                        <Clock className="w-3 h-3 hidden sm:inline opacity-60" />
                        <span>{mins}m</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick 1-Tap Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        if (chip.type) setSessionType(chip.type);
                        setMessage(chip.text);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        message === chip.text
                          ? 'bg-foreground text-background border-foreground'
                          : 'bg-background border-border text-muted hover:text-foreground hover:border-foreground/30'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {/* Optional 1-line note */}
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !sending) {
                      e.preventDefault();
                      handleSendPing();
                    }
                  }}
                  placeholder="Optional note (e.g. Quick feedback or collab?)"
                  maxLength={180}
                  className="w-full text-sm px-3.5 py-3 rounded-xl border border-border bg-background text-foreground placeholder:text-muted/70 outline-none focus:border-foreground transition-colors"
                />

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-medium border border-rose-500/20">
                    {errorMsg}
                  </div>
                )}

                {/* Primary Buzz CTA */}
                <button
                  type="button"
                  onClick={handleSendPing}
                  disabled={sending}
                  className="w-full py-3.5 bg-[#FACC15] hover:bg-[#FDE047] text-zinc-950 font-semibold text-sm rounded-xl shadow-[0_6px_20px_rgba(250,204,21,0.28)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {isPreview ? (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>Test Buzz Shake & Sound</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4 fill-zinc-950" />
                      <span>
                        {sending
                          ? 'Buzzing...'
                          : `Buzz @${targetUsername}`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

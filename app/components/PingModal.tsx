'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, X, Send, Sparkles, Coins, Clock, CheckCircle2 } from 'lucide-react';

import type { ChatMessage } from './chat/upgrade/useChatConnection';

interface PingModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUsername: string;
  isPreview?: boolean;
  onSuccess?: (dmMessage?: ChatMessage) => void;
}

export default function PingModal({
  isOpen,
  onClose,
  targetUsername,
  isPreview = false,
  onSuccess,
}: PingModalProps) {
  const [mounted, setMounted] = useState(false);
  const [sessionType, setSessionType] = useState<'free' | 'paid'>('free');
  const [message, setMessage] = useState('');
  const [duration, setDuration] = useState(15);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setStatus('idle');
      setErrorMsg('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSendPing = async () => {
    if (isPreview) return;
    setSending(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: targetUsername,
          type: sessionType,
          message: message.trim() || undefined,
          duration,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send ping');
      }

      setStatus('success');
      onSuccess?.(data.dmMessage);
      setTimeout(() => {
        onClose();
        setStatus('idle');
        setMessage('');
      }, 1300);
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
            initial={{ y: '100%', opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="bg-surface border border-border/80 dark:border-white/10 rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md p-6 relative overflow-hidden"
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4 sm:hidden" />

            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-border/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5 text-amber-500 fill-amber-500/20" />
                </div>
                <div>
                  <h3 className="font-semibold text-base text-foreground tracking-tight">
                    Ping @{targetUsername}
                  </h3>
                  <p className="text-xs text-muted">
                    Ask for a free or paid sesh right now
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full hover:bg-foreground/5 flex items-center justify-center text-muted hover:text-foreground transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {status === 'success' ? (
              <div className="py-10 text-center">
                <div className="w-14 h-14 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="font-semibold text-lg text-foreground">Ping sent</h4>
                <p className="text-xs text-muted mt-1">
                  @{targetUsername} got your {sessionType} sesh ping.
                </p>
              </div>
            ) : (
              <div className="space-y-4 pt-5">
                {isPreview && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-400 font-medium">
                    Preview mode — visitors can use this to ping you for a free or paid sesh.
                  </div>
                )}

                {/* Free vs Paid Segmented Switcher */}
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
                    <span>Paid Sesh</span>
                  </button>
                </div>

                {/* Duration Selector */}
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Duration
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[5, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDuration(mins)}
                        className={`py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          duration === mins
                            ? 'bg-foreground text-background border-foreground shadow-sm'
                            : 'bg-background border-border text-muted hover:text-foreground hover:border-foreground/30'
                        }`}
                      >
                        {mins} mins
                      </button>
                    ))}
                  </div>
                </div>

                {/* Note / Message */}
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-2">
                    Quick Note
                  </label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="What do you want to jam on or talk about?"
                    rows={3}
                    maxLength={280}
                    className="w-full text-sm p-3.5 rounded-xl border border-border bg-background text-foreground placeholder:text-muted/70 outline-none focus:border-foreground transition-colors resize-none"
                  />
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-medium border border-rose-500/20">
                    {errorMsg}
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="button"
                  onClick={handleSendPing}
                  disabled={sending || isPreview}
                  className="w-full py-3.5 bg-foreground text-background font-semibold text-sm rounded-xl hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isPreview
                      ? 'Preview Only'
                      : sending
                      ? 'Sending Ping...'
                      : `Send ${sessionType === 'paid' ? 'Paid' : 'Free'} Ping`}
                  </span>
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

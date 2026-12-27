'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Mic, ShieldCheck, User, Video, X } from 'lucide-react';

export type RecordingConsentState =
  | 'idle'
  | 'requesting'
  | 'pending_approval'
  | 'granted'
  | 'denied';

interface RecordingConsentModalProps {
  consentState: RecordingConsentState;
  partnerName?: string;
  partnerAvatar?: string | null;
  callMode?: 'video' | 'audio';
  partnerIsRecording?: boolean;
  statusMessage?: string | null;
  onAccept: () => void;
  onDecline: () => void;
  onCancelRequest?: () => void;
}

/**
 * Shared recording consent UI used in both Supertalk matches and 1:1 Live Calls:
 * - `pending_approval`: Modal shown to the peer being asked to allow recording
 * - `requesting`: Floating pill shown to the requester while waiting on peer approval
 * - `partnerIsRecording`: Transparent top badge shown whenever peer is actively recording
 * - `statusMessage`: Crisp feedback when a request is declined or times out
 */
export default function RecordingConsentModal({
  consentState,
  partnerName = 'Your partner',
  partnerAvatar,
  callMode = 'video',
  partnerIsRecording = false,
  statusMessage,
  onAccept,
  onDecline,
  onCancelRequest,
}: RecordingConsentModalProps) {
  useEffect(() => {
    if (consentState !== 'pending_approval' && consentState !== 'requesting') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (consentState === 'pending_approval') onDecline();
        else onCancelRequest?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [consentState, onDecline, onCancelRequest]);

  return (
    <>
      {/* Transparent indicator so the consenting peer always knows recording is active */}
      <AnimatePresence>
        {partnerIsRecording && (
          <motion.div
            data-no-swipe="true"
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="fixed top-14 left-1/2 -translate-x-1/2 z-[640] flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-600/90 backdrop-blur-xl border border-white/25 text-white shadow-xl pointer-events-none"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap">
              {partnerName} is recording
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Requester waiting pill (while awaiting peer decision) */}
      <AnimatePresence>
        {consentState === 'requesting' && (
          <motion.div
            data-no-swipe="true"
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.16 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-[650] flex items-center gap-2.5 pl-3 pr-2 py-2 rounded-full bg-[#0C0C0E]/95 backdrop-blur-2xl border border-white/20 text-white shadow-2xl max-w-[calc(100vw-2rem)]"
          >
            <Loader2 className="w-3.5 h-3.5 text-neutral-300 animate-spin shrink-0" />
            <span className="text-xs font-medium truncate">
              Waiting for {partnerName} to allow recording…
            </span>
            {onCancelRequest && (
              <button
                type="button"
                onClick={onCancelRequest}
                aria-label="Cancel recording request"
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-neutral-200 transition-colors cursor-pointer shrink-0 flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Declined / Timeout Toast */}
      <AnimatePresence>
        {statusMessage && consentState !== 'pending_approval' && consentState !== 'requesting' && (
          <motion.div
            data-no-swipe="true"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-[650] px-4 py-2 rounded-full bg-[#0C0C0E]/95 backdrop-blur-2xl border border-white/15 text-xs font-medium text-neutral-200 shadow-2xl pointer-events-none whitespace-nowrap"
          >
            {statusMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Approver Consent Modal */}
      <AnimatePresence>
        {consentState === 'pending_approval' && (
          <motion.div
            data-no-swipe="true"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recording-consent-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[700] bg-black/70 backdrop-blur-md flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-sm bg-[#0C0C0E]/95 backdrop-blur-3xl border border-white/15 rounded-3xl p-6 sm:p-7 shadow-[0_32px_64px_rgba(0,0,0,0.8)] text-center relative overflow-hidden"
            >
              <div className="relative mx-auto w-14 h-14 mb-5 flex items-center justify-center">
                {partnerAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={partnerAvatar}
                    alt=""
                    className="w-14 h-14 rounded-full object-cover border border-white/20"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center">
                    <User className="w-6 h-6 text-neutral-300" />
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-black border border-white/20 flex items-center justify-center shadow">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_10px_#ef4444]" />
                </span>
              </div>

              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-400 mb-1.5">
                Recording Consent
              </p>
              <h2 id="recording-consent-title" className="text-lg sm:text-xl font-semibold tracking-tight text-white mb-2">
                {partnerName} wants to record
              </h2>
              <p className="text-neutral-400 text-xs sm:text-sm leading-relaxed mb-5">
                Nothing is captured unless you tap <span className="text-white font-medium">Allow</span>. You&apos;ll see a live badge if recording starts and can end the call anytime.
              </p>

              <div className="flex items-center justify-center gap-3 mb-6 py-2 px-3 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-[11px] text-neutral-300">
                <span className="inline-flex items-center gap-1.5">
                  {callMode === 'audio' ? <Mic className="w-3.5 h-3.5 text-neutral-400" /> : <Video className="w-3.5 h-3.5 text-neutral-400" />}
                  <span>{callMode === 'audio' ? 'Live audio' : 'Video & audio'}</span>
                </span>
                <span className="text-neutral-600">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Mutual consent required</span>
                </span>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={onDecline}
                  className="flex-1 py-3 bg-white/[0.06] text-neutral-200 text-xs font-semibold rounded-full border border-white/[0.12] hover:bg-white/[0.12] transition-all active:scale-95 cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={onAccept}
                  className="flex-1 py-3 bg-white text-black text-xs font-semibold rounded-full hover:bg-neutral-200 transition-all active:scale-95 cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                >
                  Allow
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

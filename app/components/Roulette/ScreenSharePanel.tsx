'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MonitorUp,
  MonitorOff,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';

interface ScreenShareButtonProps {
  isScreenSharing: boolean;
  canScreenShare: boolean;
  onToggle: () => void;
}

/**
 * Toolbar pill button that starts or stops display capture inside Supertalks.
 * Automatically hides on browsers/WebViews without `getDisplayMedia`.
 */
export function ScreenShareButton({
  isScreenSharing,
  canScreenShare,
  onToggle,
}: ScreenShareButtonProps) {
  if (!canScreenShare) return null;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isScreenSharing}
      title={isScreenSharing ? 'Stop Screen Share (S)' : 'Share Screen (S)'}
      className={`relative p-2 sm:p-3 2xl:p-3.5 rounded-full transition-all active:scale-95 border cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
        isScreenSharing
          ? 'bg-white text-black border-white shadow-sm'
          : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
      }`}
    >
      {isScreenSharing ? (
        <MonitorOff className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
      ) : (
        <MonitorUp className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
      )}
      {isScreenSharing && (
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-black animate-pulse" />
      )}
    </button>
  );
}

interface LocalScreenSharePillProps {
  isSharing: boolean;
  onStop: () => void;
  onSwitch: () => void;
}

/**
 * Floating HUD pill anchored inside the sharer's own preview pane.
 * Lets the user switch shared windows or stop sharing with one tap.
 */
export function LocalScreenSharePill({
  isSharing,
  onStop,
  onSwitch,
}: LocalScreenSharePillProps) {
  return (
    <AnimatePresence>
      {isSharing && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-auto absolute bottom-20 md:bottom-24 2xl:bottom-28 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-full bg-black/80 backdrop-blur-xl border border-white/15 shadow-2xl text-xs text-white max-w-[calc(100%-1.5rem)]"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="font-medium whitespace-nowrap">Sharing screen</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSwitch();
            }}
            title="Switch shared window or tab"
            className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-neutral-100 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span className="hidden sm:inline">Switch</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStop();
            }}
            className="px-2.5 py-0.5 rounded-full bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            Stop
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface PartnerScreenSharePillProps {
  isSharing: boolean;
  isSpotlight: boolean;
  onToggleSpotlight: () => void;
}

/**
 * Badge anchored on top-right of the remote video pane when partner shares their screen,
 * letting the viewer toggle between focused (enlarged) and 50/50 split layout.
 */
export function PartnerScreenSharePill({
  isSharing,
  isSpotlight,
  onToggleSpotlight,
}: PartnerScreenSharePillProps) {
  return (
    <AnimatePresence>
      {isSharing && (
        <motion.div
          initial={{ opacity: 0, y: -8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-auto absolute top-14 right-3 sm:top-16 sm:right-4 2xl:top-20 2xl:right-6 z-25 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/80 backdrop-blur-xl border border-white/15 shadow-2xl text-xs text-white"
        >
          <MonitorUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="font-medium whitespace-nowrap hidden sm:inline">Screen share</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSpotlight();
            }}
            title={isSpotlight ? 'Return to 50/50 split view' : 'Expand shared screen'}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-neutral-100 transition-colors cursor-pointer"
          >
            {isSpotlight ? (
              <>
                <Minimize2 className="w-3 h-3" />
                <span>Split</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3 h-3" />
                <span>Focus</span>
              </>
            )}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ScreenShareErrorToastProps {
  error: string | null;
  onDismiss: () => void;
}

export function ScreenShareErrorToast({ error, onDismiss }: ScreenShareErrorToastProps) {
  return (
    <AnimatePresence>
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          className="pointer-events-auto fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-neutral-900/95 border border-white/15 text-xs text-neutral-100 shadow-2xl backdrop-blur-xl"
        >
          <span className="leading-snug">{error}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss screen share message"
            className="p-1 rounded-full hover:bg-white/10 text-neutral-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

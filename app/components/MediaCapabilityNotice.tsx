'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Copy, RefreshCw } from 'lucide-react';
import { copyCurrentLink, probeMediaSupport, type MediaCapability } from '@/app/lib/browserCompat';

interface Props {
  /** Compact = one line under the preview; full = the card used in lobbies. */
  variant?: 'full' | 'compact';
  /** Fired when the user taps "Check again" after fixing the browser situation. */
  onRetry?: () => void;
}

/**
 * Explains, in one action, why a call cannot start in this browser view.
 *
 * Rendered by the Supertalks/Roulette lobbies and the in-call stage. It only
 * appears when probeMediaSupport() finds a hard blocker (social in-app browser,
 * http origin, no getUserMedia, ancient iOS) — a plain permission denial is
 * handled by the per-screen retry UI, because that one *is* fixable in place.
 */
export default function MediaCapabilityNotice({ variant = 'full', onRetry }: Props) {
  const [capability, setCapability] = useState<MediaCapability | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Deferred one frame rather than set synchronously in the effect: the server
    // render has no navigator.userAgent, so probing during mount would produce a
    // hydration mismatch, and probing during render trips React's rules of hooks.
    const frame = requestAnimationFrame(() => {
      if (!cancelled) setCapability(probeMediaSupport());
    });
    // Some in-app browsers report a different UA after they hand off to the
    // system browser, so re-probe when the tab becomes visible again.
    const onVisible = () => {
      if (document.visibilityState === 'visible') setCapability(probeMediaSupport());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const handleCopy = useCallback(async () => {
    if (await copyCurrentLink()) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }, []);

  const handleRetry = useCallback(() => {
    setCapability(probeMediaSupport());
    onRetry?.();
  }, [onRetry]);

  const blocker = capability?.blocker ?? null;
  const recovery = capability?.recovery ?? null;
  const browserName = useMemo(() => capability?.inAppBrowser ?? null, [capability]);

  if (!blocker) return null;

  if (variant === 'compact') {
    // Same escape hatch as the full card, just sized for a screen that already
    // has a primary CTA. Naming the problem without offering the workaround
    // leaves the user exactly where they were.
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-left">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
          <p className="text-[12px] leading-snug text-amber-100">{blocker}</p>
        </div>
        <div className="mt-2 flex items-center gap-2 pl-6">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-amber-300 transition-colors"
          >
            <Copy className="w-3 h-3" />
            {copied ? 'Link copied' : 'Copy link for Chrome/Safari'}
          </button>
          {recovery && (
            <span className="text-[11px] leading-snug text-neutral-400">{recovery}</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="w-full rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-left"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-amber-400" />
        <div className="flex-1 space-y-1">
          <p className="text-sm font-semibold text-amber-200">
            {browserName ? `Camera is blocked in ${browserName}` : 'Your browser is blocking the call'}
          </p>
          <p className="text-[13px] leading-relaxed text-neutral-300">{blocker}</p>
          {recovery && (
            <p className="text-[13px] leading-relaxed text-neutral-400">{recovery}</p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[13px] font-semibold text-black hover:bg-amber-300 transition-colors"
        >
          <Copy className="w-3.5 h-3.5" />
          {copied ? 'Link copied' : 'Copy link to open in Chrome/Safari'}
        </button>
        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-medium text-neutral-200 hover:bg-white/10 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Check again
        </button>
      </div>
    </div>
  );
}

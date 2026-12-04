'use client';

/**
 * PushPermissionPrompt
 *
 * Asks for notification permission once, 5 seconds after sign-in,
 * if the user has never been asked. On grant, fetches an FCM token
 * and registers it via /api/user/push-token.
 *
 * Styled to match Supertime's design system:
 * bg-surface, border-border, rounded-3xl, text-foreground/muted.
 */

import React, { useEffect, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, X } from 'lucide-react';

export default function PushPermissionPrompt() {
  const { isSignedIn } = useUser();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!isSignedIn) return;
    if (typeof window === 'undefined') return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    try { if (localStorage.getItem('st_push_asked')) return; } catch {}

    const t = setTimeout(() => setShow(true), 5000);
    return () => clearTimeout(t);
  }, [isSignedIn]);

  const dismiss = () => {
    setShow(false);
    try { localStorage.setItem('st_push_asked', '1'); } catch {}
  };

  const enable = async () => {
    dismiss();
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return;
      const { requestForToken } = await import('@/app/lib/firebase');
      const token = await requestForToken();
      if (!token) return;
      await fetch('/api/user/push-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
    } catch {}
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="fixed bottom-24 left-0 right-0 z-[9990] flex justify-center px-4 md:bottom-6"
        >
          <div className="w-full max-w-sm bg-surface border border-border/80 dark:border-white/10 rounded-2xl shadow-2xl p-4">
            {/* Drag handle (mobile) */}
            <div className="w-8 h-1 bg-border rounded-full mx-auto mb-3 md:hidden" />

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-blue-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-foreground tracking-tight">
                  Stay notified
                </p>
                <p className="text-xs text-muted mt-0.5 leading-snug">
                  Get notified when someone calls or messages you.
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={enable}
                    className="flex-1 bg-foreground text-background text-xs font-semibold py-2 rounded-xl hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Enable notifications
                  </button>
                  <button
                    onClick={dismiss}
                    className="px-3 py-2 text-xs text-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    Not now
                  </button>
                </div>
              </div>
              <button
                onClick={dismiss}
                className="w-7 h-7 rounded-full hover:bg-foreground/5 flex items-center justify-center text-muted hover:text-foreground transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

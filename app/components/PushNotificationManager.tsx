'use client';

import { useEffect, useState } from 'react';
import { requestForToken, onMessageListener } from '@/app/lib/firebase';

interface PushNotificationManagerProps {
  userId?: string | null;
}

const DISMISS_STORAGE_KEY = 'supertime_push_banner_dismissed';

export function PushNotificationManager({ userId }: PushNotificationManagerProps) {
  const [permission, setPermission] = useState<string>('default');
  const [supportsNotifications, setSupportsNotifications] = useState<boolean>(true);
  const [needsIOSInstall, setNeedsIOSInstall] = useState<boolean>(false);
  const [mounted, setMounted] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [isDebugMode, setIsDebugMode] = useState(false);

  const saveTokenToServer = async (token: string) => {
    try {
      const response = await fetch('/api/user/push-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        console.error('[Push] Backend failed to save token:', response.status);
      }
    } catch (err) {
      console.error('[Push] Error saving token:', err);
    }
  };

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;

    setIsDebugMode(window.location.search.includes('debug_push=true'));

    try {
      if (sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1') {
        setIsDismissed(true);
      }
    } catch {}

    const ua = window.navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    if ('Notification' in window) {
      setSupportsNotifications(true);
      const currentPerm = Notification.permission;
      setPermission(currentPerm);

      // Proactive refresh: sync this device's FCM token once per browser session
      const syncKey = `supertime_fcm_synced:${userId || 'anon'}`;
      let alreadySynced = false;
      try {
        alreadySynced = sessionStorage.getItem(syncKey) === '1';
      } catch {}

      if (currentPerm === 'granted' && !alreadySynced) {
        requestForToken().then((token) => {
          if (token) {
            saveTokenToServer(token);
            try {
              sessionStorage.setItem(syncKey, '1');
            } catch {}
          }
        });
      }
    } else {
      setSupportsNotifications(false);
      if (isIOS && !isStandalone) {
        setNeedsIOSInstall(true);
      }
    }
  }, [userId]);

  const requestPermission = async () => {
    if (!('Notification' in window)) return;

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted' && userId) {
        const token = await requestForToken();
        if (token) {
          await saveTokenToServer(token);
        }
      }
    } catch (err) {
      console.error('[Push] Exception in requestPermission flow:', err);
    }
  };

  useEffect(() => {
    if (permission === 'granted') {
      onMessageListener().catch(() => {});
    }
  }, [permission]);

  const dismissBanner = () => {
    setIsDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {}
  };

  const sendTestPush = async () => {
    if (!userId) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const response = await fetch('/api/debug/test-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userId }),
      });
      const data = await response.json();
      if (response.ok) {
        setTestResult(`Push sent to ${data.sent}/${data.totalTokens} device(s)`);
      } else {
        setTestResult(data.error || 'Failed');
      }
    } catch (err: unknown) {
      setTestResult(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setIsTesting(false);
    }
  };

  if (!mounted) return null;

  const showDebugPill = isDebugMode && permission === 'granted';
  const showBanner =
    !isDismissed &&
    ((supportsNotifications && permission !== 'granted') || needsIOSInstall);

  if (!showBanner && !showDebugPill) return null;

  return (
    <>
      {showBanner && (
        <div className="fixed top-0 left-0 right-0 z-[9999] animate-in slide-in-from-top duration-500 pointer-events-auto">
          <div className="bg-neo-yellow border-b-4 border-black px-4 py-3 md:py-4 shadow-[0_4px_0_0_rgba(0,0,0,1)]">
            <div className="max-w-7xl mx-auto flex flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-8 h-8 md:w-10 md:h-10 bg-white border-2 border-black flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] flex-shrink-0">
                  <svg
                    className="w-5 h-5 md:w-6 md:h-6 text-black"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                    />
                  </svg>
                </div>
                <div className="min-w-0 pr-2">
                  <h3 className="text-[10px] md:text-sm font-black uppercase italic tracking-tighter leading-none mb-1 text-black">
                    {needsIOSInstall
                      ? 'Install App for Call Alerts'
                      : permission === 'denied'
                        ? 'Notifications Blocked'
                        : 'Enable Call Ringer'}
                  </h3>
                  <p className="text-[8px] md:text-[10px] font-bold text-black/70 uppercase tracking-wide leading-tight">
                    {needsIOSInstall
                      ? 'On iPhone, tap Share → Add to Home Screen, then open Supertime from your Home Screen.'
                      : permission === 'denied'
                        ? 'Reset site notification permissions in browser settings to receive calls.'
                        : 'Allow notifications on this phone so incoming calls ring even when minimized.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {!needsIOSInstall && permission !== 'denied' && (
                  <button
                    onClick={requestPermission}
                    className="px-3 py-1.5 md:px-4 md:py-2 bg-black text-white text-[9px] md:text-[10px] font-black uppercase tracking-widest border-2 border-black shadow-[2px_2px_0px_0px_rgba(255,255,255,0.3)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none transition-all active:scale-95 cursor-pointer"
                  >
                    Enable
                  </button>
                )}
                <button
                  onClick={dismissBanner}
                  className="p-1 md:p-2 text-black hover:bg-black/5 rounded-full transition-colors cursor-pointer"
                  aria-label="Dismiss"
                >
                  <svg className="w-4 h-4 md:w-5 md:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDebugPill && (
        <div className="fixed bottom-24 right-4 z-[9999] flex flex-col items-end gap-1.5">
          {testResult && (
            <div className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium border border-white/10 shadow-lg">
              {testResult}
            </div>
          )}
          <button
            onClick={sendTestPush}
            disabled={isTesting}
            className="px-3.5 py-2 rounded-full bg-black text-white text-xs font-bold border border-white/20 shadow-xl hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {isTesting ? 'Sending Ring...' : 'Test Call Push'}
          </button>
        </div>
      )}
    </>
  );
}

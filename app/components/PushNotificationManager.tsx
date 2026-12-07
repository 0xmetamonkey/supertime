'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellOff, CheckCircle2, Loader2, Share, X } from 'lucide-react';
import { requestForToken, onMessageListener } from '@/app/lib/firebase';

interface PushNotificationManagerProps {
  userId?: string | null;
}

const DISMISS_STORAGE_KEY = 'supertime_push_prompt_dismissed_v1';
const SNOOZE_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const ENTRANCE_DELAY_MS = 1400;

const IMMERSIVE_ROUTE_PREFIXES = [
  '/setup',
  '/admin',
  '/roulette',
  '/hourglass',
  '/supertalks',
  '/talktime',
  '/studio/room',
  '/local-rtc',
];

type DismissRecord =
  | { state: 'snoozed'; until: number }
  | { state: 'denied_dismissed' };

function readDismissState(currentPermission: string): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as DismissRecord;
    if (parsed.state === 'denied_dismissed') {
      return currentPermission === 'denied';
    }
    if (parsed.state === 'snoozed') {
      return Date.now() < parsed.until;
    }
  } catch {
    // Ignore malformed storage or restricted storage environments
  }
  return false;
}

function writeDismissState(currentPermission: string) {
  try {
    const record: DismissRecord =
      currentPermission === 'denied'
        ? { state: 'denied_dismissed' }
        : { state: 'snoozed', until: Date.now() + SNOOZE_DURATION_MS };
    localStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(record));
  } catch {}
}

export function PushNotificationManager({ userId }: PushNotificationManagerProps) {
  const pathname = usePathname();
  const [permission, setPermission] = useState<string>('default');
  const [supportsNotifications, setSupportsNotifications] = useState<boolean>(true);
  const [needsIOSInstall, setNeedsIOSInstall] = useState<boolean>(false);
  const [mounted, setMounted] = useState(false);
  const [readyToShow, setReadyToShow] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [isDebugMode, setIsDebugMode] = useState(false);

  const saveTokenToServer = useCallback(async (token: string) => {
    try {
      const response = await fetch('/api/user/push-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        setErrorMessage(`Failed to save push token: ${errorData.error || response.status}`);
        console.error('[Push] Backend failed to save token:', response.status, errorData);
        return false;
      }
      const data = await response.json().catch(() => ({}));
      console.log('[Push] Token saved for:', data.savedFor);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setErrorMessage(`Error saving push token: ${msg}`);
      console.error('[Push] Error saving token:', err);
      return false;
    }
  }, [setErrorMessage]);

  const syncTokenOncePerSession = useCallback(async (options?: { force?: boolean }) => {
    const syncKey = `supertime_fcm_synced:${userId || 'anon'}`;
    let alreadySynced = false;
    try {
      alreadySynced = sessionStorage.getItem(syncKey) === '1';
    } catch {}

    if (alreadySynced && !options?.force) return;

    const token = await requestForToken();
    if (token) {
      const saved = await saveTokenToServer(token);
      if (saved) {
        try {
          sessionStorage.setItem(syncKey, '1');
        } catch {}
      }
    }
  }, [saveTokenToServer, userId]);

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;

    setIsDebugMode(window.location.search.includes('debug_push=true'));

    const isDebug = window.location.search.includes('debug_push=true');

    const ua = window.navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    let initialPerm = 'default';
    if ('Notification' in window) {
      setSupportsNotifications(true);
      initialPerm = Notification.permission;
      setPermission(initialPerm);

      if (initialPerm === 'granted') {
        syncTokenOncePerSession({ force: isDebug });
      }
    } else {
      setSupportsNotifications(false);
      if (isIOS && !isStandalone) {
        setNeedsIOSInstall(true);
      }
    }

    setIsDismissed(readDismissState(initialPerm));

    const delayTimer = window.setTimeout(() => {
      setReadyToShow(true);
    }, ENTRANCE_DELAY_MS);

    let permissionStatus: PermissionStatus | null = null;
    const handlePermissionChange = () => {
      if (!('Notification' in window)) return;
      const nextPerm = Notification.permission;
      setPermission(nextPerm);
      setIsDismissed(readDismissState(nextPerm));
      if (nextPerm === 'granted') {
        syncTokenOncePerSession();
      }
    };

    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          permissionStatus = status;
          status.addEventListener('change', handlePermissionChange);
        })
        .catch(() => {});
    }

    return () => {
      window.clearTimeout(delayTimer);
      if (permissionStatus) {
        permissionStatus.removeEventListener('change', handlePermissionChange);
      }
    };
  }, [syncTokenOncePerSession]);

  const requestPermission = async () => {
    if (!('Notification' in window) || isRequesting) return;

    setIsRequesting(true);
    setErrorMessage(null);

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        setJustEnabled(true);
        if (userId) {
          const token = await requestForToken();
          if (token) {
            const saved = await saveTokenToServer(token);
            if (saved) {
              try {
                sessionStorage.setItem(`supertime_fcm_synced:${userId}`, '1');
              } catch {}
            }
          }
        }
        window.setTimeout(() => {
          setJustEnabled(false);
        }, 2200);
      }
    } catch (err) {
      console.error('[Push] Exception in requestPermission flow:', err);
      setErrorMessage('Could not enable alerts. Please check browser settings.');
    } finally {
      setIsRequesting(false);
    }
  };

  useEffect(() => {
    if (permission === 'granted') {
      onMessageListener().catch(() => {});
    }
  }, [permission]);

  const dismissBanner = () => {
    setIsDismissed(true);
    setJustEnabled(false);
    writeDismissState(permission);
  };

  const sendTestPush = async () => {
    if (!userId) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      // Force a fresh FCM token before each debug test. This replaces any stale
      // token (e.g. a native endpoint URL registered by the old fallback) that
      // Firebase Admin would reject with messaging/invalid-argument.
      const token = await requestForToken();
      if (!token) {
        setTestResult('Could not obtain FCM token — check the console');
        return;
      }
      const saved = await saveTokenToServer(token);
      if (!saved) {
        setTestResult('Could not save FCM token — check the console');
        return;
      }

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

  const isImmersiveRoute = IMMERSIVE_ROUTE_PREFIXES.some((prefix) =>
    pathname?.startsWith(prefix)
  );

  const showDebugPill = isDebugMode && permission === 'granted';
  const needsActionBanner =
    (supportsNotifications && permission !== 'granted') || needsIOSInstall;
  const showBanner =
    readyToShow &&
    !isImmersiveRoute &&
    !isDismissed &&
    (needsActionBanner || justEnabled);

  return (
    <>
      <AnimatePresence>
        {showBanner && (
          <motion.aside
            key="push-permission-prompt"
            role="region"
            aria-label="Notification alerts"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-3 right-3 mx-auto max-w-md md:bottom-6 md:right-6 md:left-auto md:mx-0 md:w-[360px] z-50 pointer-events-auto"
          >
            <div className="bg-surface/95 backdrop-blur-xl text-foreground border border-border rounded-2xl shadow-2xl p-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    justEnabled
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-500'
                      : permission === 'denied'
                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-500'
                        : 'bg-foreground/5 border-border text-foreground'
                  }`}
                >
                  {justEnabled ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : needsIOSInstall ? (
                    <Share className="w-4 h-4" />
                  ) : permission === 'denied' ? (
                    <BellOff className="w-4 h-4" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1 pr-6">
                  <h3 className="text-[13px] font-semibold text-foreground leading-snug">
                    {justEnabled
                      ? 'Call alerts enabled'
                      : needsIOSInstall
                        ? 'Install Supertime for call alerts'
                        : permission === 'denied'
                          ? 'Notifications are blocked'
                          : 'Turn on call alerts'}
                  </h3>
                  <p className="text-xs text-muted leading-relaxed mt-0.5">
                    {justEnabled
                      ? "You're all set — incoming calls will ring on this device."
                      : needsIOSInstall
                        ? 'Tap Share, then "Add to Home Screen", and open Supertime from your Home Screen.'
                        : permission === 'denied'
                          ? 'Allow notifications from your browser’s site settings icon in the address bar so calls can ring.'
                          : 'Get notified right away when someone calls or messages you, even in the background.'}
                  </p>
                  {errorMessage && (
                    <p className="text-xs text-red-500 mt-1.5">{errorMessage}</p>
                  )}
                </div>

                {!justEnabled && (
                  <button
                    type="button"
                    onClick={dismissBanner}
                    className="absolute top-3 right-3 p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-background/70 transition-colors cursor-pointer"
                    aria-label="Dismiss notification prompt"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!justEnabled && (
                <div className="mt-3 pl-12 flex items-center gap-2">
                  {!needsIOSInstall && permission !== 'denied' && (
                    <button
                      type="button"
                      onClick={requestPermission}
                      disabled={isRequesting}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
                    >
                      {isRequesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {isRequesting ? 'Enabling...' : 'Enable alerts'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={dismissBanner}
                    className="px-3 py-2 rounded-xl text-xs font-medium text-muted hover:text-foreground hover:bg-background/70 transition-colors cursor-pointer"
                  >
                    {needsIOSInstall || permission === 'denied' ? 'Got it' : 'Not now'}
                  </button>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {showDebugPill && (
        <div className="fixed bottom-24 right-4 z-[9999] flex flex-col items-end gap-1.5">
          {testResult && (
            <div className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium border border-white/10 shadow-lg">
              {testResult}
            </div>
          )}
          <button
            type="button"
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

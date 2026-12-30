'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellOff, CheckCircle2, Loader2, Share, X } from 'lucide-react';
import { requestForToken, subscribeForegroundMessages } from '@/app/lib/firebase';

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
  const syncInFlightRef = useRef<Promise<boolean> | null>(null);
  const lastSyncRef = useRef(0);

  const saveTokenToServer = useCallback(async (token: string) => {
    try {
      const response = await fetch('/api/user/push-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('[Push] Failed to save token:', response.status, errorData);
        setErrorMessage('Could not save notification settings. Please try again.');
        return false;
      }
      setErrorMessage(null);
      return true;
    } catch (err) {
      console.error('[Push] Error saving token:', err);
      setErrorMessage('Could not save notification settings. Check your connection and try again.');
      return false;
    }
  }, []);

  const syncPushToken = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    if (syncInFlightRef.current) return syncInFlightRef.current;

    const run = (async () => {
      const token = await requestForToken();
      if (!token) {
        setErrorMessage('Alerts could not be enabled on this device. Please try again.');
        return false;
      }

      const saved = await saveTokenToServer(token);
      if (saved) {
        lastSyncRef.current = Date.now();
      }
      return saved;
    })();

    syncInFlightRef.current = run;
    try {
      return await run;
    } finally {
      syncInFlightRef.current = null;
    }
  }, [saveTokenToServer, userId]);

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;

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
        void syncPushToken();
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
        void syncPushToken();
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

    // Refresh the FCM token after the browser's push service reconnects, the
    // app regains focus, or a new service worker takes control. Tokens can be
    // invalidated when a worker is unregistered or site data is cleared, and a
    // stale token makes real calls fail with registration-token-not-registered.
    const maybeSync = () => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (lastSyncRef.current && Date.now() - lastSyncRef.current < 5 * 60 * 1000) return;
      void syncPushToken();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') maybeSync();
    };
    const serviceWorker = 'serviceWorker' in navigator ? navigator.serviceWorker : null;

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', maybeSync);
    serviceWorker?.addEventListener('controllerchange', maybeSync);

    return () => {
      window.clearTimeout(delayTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', maybeSync);
      serviceWorker?.removeEventListener('controllerchange', maybeSync);
      if (permissionStatus) {
        permissionStatus.removeEventListener('change', handlePermissionChange);
      }
    };
  }, [syncPushToken]);

  const requestPermission = async () => {
    if (!('Notification' in window) || isRequesting) return;

    setIsRequesting(true);
    setErrorMessage(null);

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        const registered = userId ? await syncPushToken() : false;

        if (registered) {
          setJustEnabled(true);
          window.setTimeout(() => {
            setJustEnabled(false);
          }, 2200);
        } else if (userId) {
          setErrorMessage(
            'Notifications are allowed, but alerts could not be registered on this device. Please try again.'
          );
        }
      }
    } catch (err) {
      console.error('[Push] Exception in requestPermission flow:', err);
      setErrorMessage('Could not enable alerts. Please check browser settings.');
    } finally {
      setIsRequesting(false);
    }
  };

  useEffect(() => {
    if (permission !== 'granted') return;

    const unsubscribe = subscribeForegroundMessages((payload) => {
      const data = payload?.data;
      if (!data) return;

      if (data.action === 'cancel-call') {
        window.dispatchEvent(
          new CustomEvent('supertime:cancel-call', {
            detail: { channelName: data.channelName || '' },
          })
        );
        return;
      }

      if (data.action === 'incoming-call' && data.channelName) {
        window.dispatchEvent(
          new CustomEvent('supertime:incoming-call', {
            detail: {
              from: data.caller || data.from || 'Caller',
              fromName: data.fromName || '',
              fromAvatar: data.fromAvatar || '',
              type: data.callType === 'audio' ? 'audio' : 'video',
              channelName: data.channelName,
            },
          })
        );
        return;
      }

      if (data.type === 'ping') {
        window.dispatchEvent(
          new CustomEvent('supertime:incoming-ping', {
            detail: {
              id: data.messageId || data.id,
              from: data.caller || data.from || '',
              pingType: data.pingType,
              duration: data.duration,
              message: data.note || data.message || '',
            },
          })
        );
        return;
      }

      if (data.type === 'believer') {
        window.dispatchEvent(
          new CustomEvent('supertime:incoming-believer', {
            detail: {
              id: data.messageId || data.id,
              from: data.caller || data.from || '',
              believersCount: Number(data.believersCount) || undefined,
            },
          })
        );
        return;
      }

      if (data.type === 'booking' || data.type === 'purchase' || data.type === 'announcement') {
        window.dispatchEvent(
          new CustomEvent('supertime:notification', {
            detail: {
              id: data.messageId || data.id,
              type: data.type,
              from: data.caller || data.from || 'Supertime',
              title: data.title || 'Supertime',
              body: data.body || '',
              text: data.body || '',
              url: data.url || '/dashboard',
              actionLabel: data.actionLabel || '',
            },
          })
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [permission]);

  const dismissBanner = () => {
    setIsDismissed(true);
    setJustEnabled(false);
    writeDismissState(permission);
  };

  if (!mounted) return null;

  const isImmersiveRoute = IMMERSIVE_ROUTE_PREFIXES.some((prefix) =>
    pathname?.startsWith(prefix)
  );

  const needsActionBanner =
    (supportsNotifications && permission !== 'granted') || needsIOSInstall;
  const needsRetry = permission === 'granted' && Boolean(errorMessage) && !justEnabled;
  const showBanner =
    readyToShow &&
    !isImmersiveRoute &&
    !isDismissed &&
    (needsActionBanner || justEnabled || needsRetry);

  return (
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
                    ? 'Alerts enabled'
                    : needsIOSInstall
                      ? 'Install Supertime for alerts'
                      : permission === 'denied'
                        ? 'Notifications are blocked'
                        : needsRetry
                          ? 'Alerts need attention'
                          : 'Turn on alerts'}
                </h3>
                <p className="text-xs text-muted leading-relaxed mt-0.5">
                  {justEnabled
                    ? "You're all set — calls, buzzes, and messages will notify this device."
                    : needsIOSInstall
                      ? 'Tap Share, then "Add to Home Screen", and open Supertime from your Home Screen.'
                      : permission === 'denied'
                        ? 'Allow notifications from your browser’s site settings icon in the address bar so buzzes and calls can reach you.'
                        : needsRetry
                          ? 'Notifications are allowed, but this device could not be registered. Tap Retry below.'
                          : 'Get notified right away when someone buzzes, calls, or messages you — even when the app is closed.'}
                </p>
                {errorMessage && !needsRetry && (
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
                    {isRequesting ? 'Enabling...' : permission === 'granted' ? 'Retry' : 'Enable alerts'}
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
  );
}

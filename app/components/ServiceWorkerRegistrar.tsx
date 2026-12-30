'use client';

import { useEffect } from 'react';

/**
 * Registers the single Supertime service worker (/sw.js).
 *
 * Chrome only offers "Install app" once a service worker with a fetch handler
 * controls the start_url scope, so this has to run on every page - not only
 * on authenticated pages - and it has to run before the user looks for the
 * install prompt.
 */
export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          console.log('[Service Worker] Registered, scope:', reg.scope);
          // Pick up a newly deployed worker without forcing a hard reload.
          reg.update().catch(() => {});
        })
        .catch((err) => {
          console.error('[Service Worker] Registration failed:', err);
        });
    };

    register();

    const getPwaDeviceId = () => {
      try {
        const key = 'supertime_pwa_device_id';
        let id = localStorage.getItem(key);
        if (!id) {
          id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
          localStorage.setItem(key, id);
        }
        return id;
      } catch {
        return '';
      }
    };

    const trackPwaEvent = (event: 'installed' | 'standalone_open') => {
      const deviceId = getPwaDeviceId();
      void fetch('/api/pwa/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event, deviceId }),
      }).catch(() => {});
    };

    // Track standalone PWA opens once per browser session
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      try {
        const sessionKey = 'supertime_pwa_open_tracked';
        if (!sessionStorage.getItem(sessionKey)) {
          sessionStorage.setItem(sessionKey, '1');
          trackPwaEvent('standalone_open');
        }
      } catch {
        trackPwaEvent('standalone_open');
      }
    }

    // Expose the Chrome install prompt so the UI can trigger it on demand.
    // Fires once, when the browser decides the app is installable.
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('supertime:installable', { detail: event }));
    };
    const onInstalled = () => {
      window.dispatchEvent(new CustomEvent('supertime:installed'));
      trackPwaEvent('installed');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return null;
}

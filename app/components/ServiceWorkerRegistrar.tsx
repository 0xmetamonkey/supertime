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

    // Expose the Chrome install prompt so the UI can trigger it on demand.
    // Fires once, when the browser decides the app is installable.
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('supertime:installable', { detail: event }));
    };
    const onInstalled = () => {
      window.dispatchEvent(new CustomEvent('supertime:installed'));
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

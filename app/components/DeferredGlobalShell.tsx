'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

const PushNotificationManager = dynamic(
  () => import('./PushNotificationManager').then((m) => m.PushNotificationManager),
  { ssr: false }
);
const GlobalChatListener = dynamic(() => import('./GlobalChatListener'), { ssr: false });
const GlobalStudioRecorder = dynamic(() => import('../dashboard/GlobalStudioRecorder'), {
  ssr: false,
});

/**
 * Defers heavy realtime/push/recorder JS bundles until after first paint so
 * initial navigation and hydration feel instant.
 */
export default function DeferredGlobalShell({ username }: { username: string }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof idleWin.requestIdleCallback === 'function') {
      const id = idleWin.requestIdleCallback(() => setReady(true), { timeout: 600 });
      return () => idleWin.cancelIdleCallback?.(id);
    }

    const timer = window.setTimeout(() => setReady(true), 250);
    return () => window.clearTimeout(timer);
  }, []);

  if (!ready || !username) return null;

  return (
    <>
      <PushNotificationManager userId={username} />
      <GlobalChatListener username={username} />
      <GlobalStudioRecorder username={username} />
    </>
  );
}

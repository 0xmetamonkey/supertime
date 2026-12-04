'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@clerk/nextjs';

interface QueuedEvent {
  event: string;
  path: string;
  title?: string;
  label?: string;
  targetUsername?: string;
  loadMs?: number;
  metadata?: Record<string, unknown>;
}

const VISITOR_KEY = 'st_analytics_vid';
const SESSION_KEY = 'st_analytics_sid';

function getOrCreateId(storage: Storage | undefined, key: string, prefix: string): string {
  if (!storage) return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    storage.setItem(key, created);
    return created;
  } catch {
    return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getDeviceInfo() {
  if (typeof navigator === 'undefined') return { device: 'desktop' };
  const ua = navigator.userAgent || '';
  const lower = ua.toLowerCase();
  const device = /ipad|tablet|playbook|silk/i.test(lower)
    ? 'tablet'
    : /mobi|android|iphone|ipod/i.test(lower)
    ? 'mobile'
    : 'desktop';

  let browser = 'Other';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browser = 'Safari';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';

  let os = 'Other';
  if (/windows/i.test(ua)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/linux/i.test(ua)) os = 'Linux';

  return { device, browser, os };
}

function sendPayload(payload: Record<string, unknown>, useBeacon = false) {
  const body = JSON.stringify(payload);
  if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon('/api/analytics/track', blob)) return;
    } catch {
      // Fallback to fetch below
    }
  }
  fetch('/api/analytics/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: useBeacon,
  }).catch(() => {});
}

export function trackClientEvent(
  event: string,
  options?: { label?: string; targetUsername?: string; metadata?: Record<string, unknown> }
) {
  if (typeof window === 'undefined') return;
  const sessionId = getOrCreateId(window.sessionStorage, SESSION_KEY, 's');
  const visitorId = getOrCreateId(window.localStorage, VISITOR_KEY, 'v');
  const { device, browser, os } = getDeviceInfo();
  sendPayload({
    event,
    path: window.location.pathname,
    title: document.title,
    sessionId,
    visitorId,
    device,
    browser,
    os,
    ...options,
  });
}

function getClickableLabel(el: HTMLElement): string | null {
  const explicit = el.getAttribute('data-track') || el.getAttribute('aria-label');
  if (explicit) return explicit.trim().slice(0, 60);

  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 60);

  if (el instanceof HTMLAnchorElement && el.getAttribute('href')) {
    return el.getAttribute('href')!.slice(0, 60);
  }
  return el.tagName.toLowerCase();
}

export default function AnalyticsTracker() {
  const pathname = usePathname() || '/';
  const { user } = useUser();

  const sessionIdRef = useRef<string>('');
  const visitorIdRef = useRef<string>('');
  const queueRef = useRef<QueuedEvent[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorCountRef = useRef(0);
  const lastViewedPathRef = useRef<string>('');
  const initialMountRef = useRef(true);

  const actorUsername =
    user?.username ||
    user?.firstName?.toLowerCase() ||
    user?.primaryEmailAddress?.emailAddress?.split('@')[0];

  const flushQueue = (useBeacon = false) => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (queueRef.current.length === 0) return;

    const batch = queueRef.current.splice(0, 25);
    const { device, browser, os } = getDeviceInfo();

    sendPayload(
      {
        sessionId: sessionIdRef.current,
        visitorId: visitorIdRef.current,
        actorUsername,
        device,
        browser,
        os,
        events: batch,
      },
      useBeacon
    );
  };

  const enqueueEvent = (ev: QueuedEvent) => {
    queueRef.current.push(ev);
    if (queueRef.current.length >= 8) {
      flushQueue(false);
    } else if (!flushTimerRef.current) {
      flushTimerRef.current = setTimeout(() => flushQueue(false), 3500);
    }
  };

  // Initialize IDs, click tracking, error tracking, heartbeat, and unload beacon
  useEffect(() => {
    if (typeof window === 'undefined') return;
    sessionIdRef.current = getOrCreateId(window.sessionStorage, SESSION_KEY, 's');
    visitorIdRef.current = getOrCreateId(window.localStorage, VISITOR_KEY, 'v');

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const clickable = target.closest('button, a, [role="button"], [data-track]') as HTMLElement | null;
      if (!clickable) return;

      const label = getClickableLabel(clickable);
      if (!label) return;

      const href = clickable instanceof HTMLAnchorElement ? clickable.getAttribute('href') || undefined : undefined;
      enqueueEvent({
        event: 'ui_click',
        path: window.location.pathname,
        label,
        metadata: href ? { href: href.slice(0, 120) } : undefined,
      });
    };

    const handleError = (e: ErrorEvent) => {
      if (errorCountRef.current >= 5) return;
      errorCountRef.current += 1;
      enqueueEvent({
        event: 'client_error',
        path: window.location.pathname,
        label: (e.message || 'Unknown error').slice(0, 100),
        metadata: {
          filename: e.filename ? e.filename.slice(-80) : undefined,
          lineno: e.lineno,
        },
      });
    };

    const handleRejection = (e: PromiseRejectionEvent) => {
      if (errorCountRef.current >= 5) return;
      errorCountRef.current += 1;
      const reason = e.reason instanceof Error ? e.reason.message : String(e.reason || 'Unhandled rejection');
      enqueueEvent({
        event: 'client_error',
        path: window.location.pathname,
        label: reason.slice(0, 100),
      });
    };

    const sendHeartbeat = () => {
      if (document.hidden) return;
      const { device, browser, os } = getDeviceInfo();
      sendPayload({
        event: 'heartbeat',
        isHeartbeat: true,
        path: window.location.pathname,
        title: document.title,
        sessionId: sessionIdRef.current,
        visitorId: visitorIdRef.current,
        actorUsername,
        device,
        browser,
        os,
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        flushQueue(true);
      } else {
        sendHeartbeat();
      }
    };

    const handlePageHide = () => {
      flushQueue(true);
      const { device, browser, os } = getDeviceInfo();
      sendPayload(
        {
          event: 'session_end',
          path: window.location.pathname,
          sessionId: sessionIdRef.current,
          visitorId: visitorIdRef.current,
          actorUsername,
          device,
          browser,
          os,
        },
        true
      );
    };

    document.addEventListener('click', handleClick, { passive: true });
    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    const heartbeatInterval = setInterval(sendHeartbeat, 20000);

    return () => {
      document.removeEventListener('click', handleClick);
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      clearInterval(heartbeatInterval);
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorUsername]);

  // Track every route navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!sessionIdRef.current) {
      sessionIdRef.current = getOrCreateId(window.sessionStorage, SESSION_KEY, 's');
      visitorIdRef.current = getOrCreateId(window.localStorage, VISITOR_KEY, 'v');
    }

    if (lastViewedPathRef.current === pathname) return;
    lastViewedPathRef.current = pathname;

    const { device, browser, os } = getDeviceInfo();
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source') || undefined;
    const utmMedium = params.get('utm_medium') || undefined;
    const utmCampaign = params.get('utm_campaign') || undefined;

    let loadMs: number | undefined;
    if (initialMountRef.current) {
      initialMountRef.current = false;
      try {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        if (nav && nav.domContentLoadedEventEnd > 0) {
          loadMs = Math.round(nav.domContentLoadedEventEnd);
        }
      } catch {}
    }

    sendPayload({
      event: 'page_view',
      path: pathname,
      title: document.title,
      sessionId: sessionIdRef.current,
      visitorId: visitorIdRef.current,
      actorUsername,
      device,
      browser,
      os,
      referrer: document.referrer || undefined,
      utmSource,
      utmMedium,
      utmCampaign,
      loadMs,
      metadata: {
        screen: `${window.innerWidth}x${window.innerHeight}`,
      },
    });
  }, [pathname, actorUsername]);

  return null;
}

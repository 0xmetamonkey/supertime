/*
 * Supertime service worker.
 *
 * Two jobs, deliberately merged into ONE worker because two service workers
 * cannot both own the "/" scope:
 *   1. PWA: installability (a fetch handler is required for Chrome to offer
 *      "Install app") plus a small offline shell.
 *   2. Push: the Firebase Cloud Messaging background handler that used to live
 *      in /firebase-messaging-sw.js.
 *
 * /firebase-messaging-sw.js is now a thin shim that imports this file, so
 * installations registered before this change keep working.
 */

/* ------------------------------------------------------------------ */
/* Cache plumbing                                                      */
/* ------------------------------------------------------------------ */

const VERSION = 'v2';
const STATIC_CACHE = `supertime-static-${VERSION}`;
const PAGE_CACHE = `supertime-pages-${VERSION}`;

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/icon.png',
];

/* Never cache these: they are auth, payments, realtime or build plumbing. */
const BYPASS_PREFIXES = [
  '/api/',
  '/_next/webpack-hmr',
  '/_next/static/development/',
  '/socket.io',
  '/.well-known/',
  '/~partytown/',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      // allSettled: one missing asset must not block the whole install.
      await Promise.allSettled(
        PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: 'reload' })))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('supertime-') && k !== STATIC_CACHE && k !== PAGE_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isBypassed(url, request) {
  if (url.origin !== self.location.origin) return true;
  if (request.method !== 'GET') return true;
  if (BYPASS_PREFIXES.some((p) => url.pathname.startsWith(p))) return true;
  // Next.js App Router flight requests - never cache or replay these.
  if (url.searchParams.has('_rsc')) return true;
  if (request.headers.get('RSC')) return true;
  return false;
}

function isStaticAsset(pathname) {
  if (pathname.startsWith('/_next/static/')) return true;
  if (pathname === '/favicon.ico' || pathname === '/favicon.svg') return true;
  if (pathname.startsWith('/_next/image')) return true;
  return /\.(png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp3|mp4|webm)$/i.test(pathname);
}

function isCacheable(response) {
  if (!response || !response.ok || response.status !== 200) return false;
  const cacheControl = response.headers.get('Cache-Control') || '';
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) return false;
  return true;
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (isCacheable(response)) {
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidatePage(request, event) {
  const cache = await caches.open(PAGE_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (isCacheable(response)) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch((err) => {
      if (cached) return cached;
      throw err;
    });

  if (cached) {
    // Serve the cached shell immediately for an instant open, refresh in background.
    event.waitUntil(networkPromise.catch(() => {}));
    return cached;
  }

  try {
    return await networkPromise;
  } catch (err) {
    const shell = await cache.match('/');
    if (shell) return shell;
    const staticShell = await caches.open(STATIC_CACHE).then((c) => c.match('/'));
    if (staticShell) return staticShell;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (isBypassed(url, request)) return; // default browser handling

  if (request.mode === 'navigate') {
    event.respondWith(staleWhileRevalidatePage(request, event));
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Everything else (RSC payloads, images proxied elsewhere, etc.): straight
  // to the network, never cached.
});

/* ------------------------------------------------------------------ */
/* Firebase Cloud Messaging                                             */
/* ------------------------------------------------------------------ */
/*
 * Firebase compat SDK is initialized here so the client-side
 * getToken() (in app/lib/firebase.ts) can register an FCM token.
 *
 * Background display is handled twice for data-only messages: by the
 * Firebase onBackgroundMessage callback and by the native 'push' listener.
 * eventDispatchPush() dedupes them so only one notification is shown.
 */

importScripts('https://www.gstatic.com/firebasejs/10.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.0.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyArNzoCmOfKHZIPhy-Jx-CTq5RVm0578QY',
  authDomain: 'supertime-b9ac2.firebaseapp.com',
  projectId: 'supertime-b9ac2',
  storageBucket: 'supertime-b9ac2.firebasestorage.app',
  messagingSenderId: '502678672221',
  appId: '1:502678672221:web:1cdf1eff1a351933004eb4',
});

const messaging = firebase.messaging();

// Firebase's background callback handles data-only messages.
messaging.onBackgroundMessage((payload) => {
  // Notification messages (payload.notification) are displayed by the FCM SDK
  // itself. Only data-only messages need our custom display below.
  if (payload.notification) {
    return;
  }
  const data = payload.data || {};
  return eventDispatchPush(data);
});

/* ------------------------------------------------------------------ */
/* Push notifications (native Push API)                               */
/* ------------------------------------------------------------------ */
/*
 * Native push handler. Receives the same FCM data messages and acts as a
 * second path to display so pings & calls still pop up even when the PWA
 * isn't open. Duplicates are collapsed by eventDispatchPush().
 */

let lastNotificationKey = '';
let lastNotificationAt = 0;

async function eventDispatchPush(data) {
  // Dismiss any active incoming-call notification on cancel-call
  if (data.action === 'cancel-call') {
    const notifications = await self.registration.getNotifications({ tag: 'incoming-call' });
    notifications.forEach((notification) => notification.close());
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clientsList.forEach((client) => {
      client.postMessage({
        type: 'SUPERTIME_CANCEL_CALL',
        channelName: data.channelName || '',
      });
    });
    return;
  }

  // Both Firebase's onBackgroundMessage callback and the native push listener
  // can run for the same FCM message. Collapse them into a single notification.
  const sender = data.caller || data.from || '';
  const dedupeKey = [
    data.action || data.type || '',
    data.channelName || '',
    sender,
    data.to || '',
    data.messageId || '',
    data.body || '',
  ].join('|');
  const now = Date.now();
  if (dedupeKey !== '|||||' && dedupeKey === lastNotificationKey && now - lastNotificationAt < 5000) {
    return;
  }
  lastNotificationKey = dedupeKey;
  lastNotificationAt = now;

  const title = data.title || 'Supertime';
  const body = data.body || 'You have a new notification';

  const isCall =
    data.action === 'incoming-call' ||
    data.type === 'incoming-call' ||
    Boolean(data.channelName);
  const isChat = data.type === 'chat-message';
  const isPing = data.type === 'ping';
  const isBeliever = data.type === 'believer';
  const isBooking = data.type === 'booking';
  const isPurchase = data.type === 'purchase';
  const isAnnouncement = data.type === 'announcement';

  // If the app is focused and visible, the in-app Ably/FCM listener handles
  // the popup. When closed or behind another app, fire the OS pop-up.
  // Calls skip this check on purpose so a ringing call is never missed.
  if (isChat || isPing || isBeliever || isBooking || isPurchase || isAnnouncement) {
    const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windowClients.some((client) => client.focused && client.visibilityState === 'visible')) {
      return;
    }
  }

  const notificationOptions = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data,
    // A tag is always required so renotify works and related alerts replace
    // each other.
    tag: isCall
      ? 'incoming-call'
      : isChat
        ? `chat-message:${sender || 'unknown'}`
        : isPing
          ? `ping:${sender || 'unknown'}`
          : isBeliever
            ? `believer:${sender || 'unknown'}`
            : isBooking
              ? `booking:${data.messageId || sender || 'unknown'}`
              : isPurchase
                ? `purchase:${data.messageId || sender || 'unknown'}`
                : isAnnouncement
                  ? `announcement:${data.messageId || 'broadcast'}`
                  : 'supertime-notification',
    renotify: true,
    requireInteraction: isCall || isPing,
  };

  if (isCall) {
    notificationOptions.vibrate = [400, 200, 400, 200, 400, 200, 400];
    notificationOptions.actions = [
      { action: 'answer', title: 'Answer' },
      { action: 'reject', title: 'Decline' },
    ];
  } else if (isPing) {
    notificationOptions.vibrate = [150, 50, 150, 50, 220, 50, 220];
    notificationOptions.actions = [
      { action: 'reply', title: 'Open Chat' },
    ];
  } else if (isBeliever) {
    notificationOptions.actions = [
      { action: 'view-profile', title: 'View Profile' },
    ];
  } else if (isChat) {
    notificationOptions.actions = [
      { action: 'reply', title: 'Reply' },
    ];
  } else if (isBooking) {
    notificationOptions.actions = [
      { action: 'open-url', title: data.actionLabel || 'View Booking' },
    ];
  } else if (isPurchase) {
    notificationOptions.actions = [
      { action: 'open-url', title: data.actionLabel || 'View Details' },
    ];
  } else if (isAnnouncement) {
    notificationOptions.actions = [
      { action: 'open-url', title: data.actionLabel || 'Open' },
    ];
  }

  await self.registration.showNotification(title, notificationOptions);
}

/** Focus an existing app window (navigating it if needed) or open a new one. */
async function openOrFocus(urlToOpen) {
  const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windowClients) {
    if (client.url.startsWith(self.location.origin) && 'focus' in client) {
      if ('navigate' in client) {
        const navigated = await client.navigate(urlToOpen);
        return navigated ? navigated.focus() : undefined;
      }
      return client.focus();
    }
  }
  return self.clients.openWindow(urlToOpen);
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    if (event.data) {
      payload = event.data.json() || {};
    }
  } catch {}

  // Notification messages are displayed by the FCM SDK; don't show a second,
  // generic notification from this native handler.
  if (payload.notification) {
    return;
  }

  // FCM delivers a data-only message wrapped in an envelope:
  //   { data: { action, title, body, ... }, messageId, ... }
  // Firebase's onBackgroundMessage receives the inner object, so unwrap it
  // here too or the native handler would show a generic duplicate.
  const data =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? payload.data
      : payload;

  event.waitUntil(
    (async () => {
      await eventDispatchPush(data);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const sender = data.caller || data.from || '';

  if (data.type === 'believer' || event.action === 'view-profile') {
    const profilePath = data.url || (sender ? `/${encodeURIComponent(sender)}` : '/dashboard');
    const urlToOpen = new URL(profilePath, self.location.origin).href;
    event.waitUntil(openOrFocus(urlToOpen));
    return;
  }

  if (
    data.type === 'booking' ||
    data.type === 'purchase' ||
    data.type === 'announcement' ||
    event.action === 'open-url'
  ) {
    const target = data.url || '/dashboard';
    const isExternal = /^https?:\/\//i.test(target) && !target.startsWith(self.location.origin);
    if (isExternal) {
      event.waitUntil(self.clients.openWindow(target));
    } else {
      const urlToOpen = new URL(target, self.location.origin).href;
      event.waitUntil(openOrFocus(urlToOpen));
    }
    return;
  }

  // Chat or ping notification (or the Reply action): open that conversation.
  if (data.type === 'chat-message' || data.type === 'ping' || event.action === 'reply') {
    const peer = sender ? `&to=${encodeURIComponent(sender)}` : '';
    const urlToOpen = new URL(data.url || `/dashboard?tab=inbox${peer}`, self.location.origin).href;
    event.waitUntil(openOrFocus(urlToOpen));
    return;
  }

  if (event.action === 'reject') {
    event.waitUntil(
      fetch('/api/call/signal', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          from: sender,
          to: data.to || '',
        }),
      }).catch(() => {})
    );
    return;
  }

  const isCallNotification =
    event.action === 'answer' ||
    data.action === 'incoming-call' ||
    data.type === 'incoming-call' ||
    Boolean(data.channelName);

  if (isCallNotification && data.channelName) {
    const callType = data.callType || (data.type === 'audio' || data.type === 'video' ? data.type : 'video');
    const params = new URLSearchParams({
      call_channel: data.channelName,
      call_type: callType,
    });
    // Only the explicit Answer action joins immediately. Tapping the
    // notification body opens Studio with the normal incoming-call ring.
    if (event.action === 'answer') params.set('auto_answer', '1');
    if (sender) params.set('call_from', sender);
    if (data.fromName) params.set('call_from_name', data.fromName);
    if (data.fromAvatar) params.set('call_from_avatar', data.fromAvatar);

    const urlToOpen = new URL(`/studio?${params.toString()}`, self.location.origin).href;
    event.waitUntil(openOrFocus(urlToOpen));
    return;
  }

  // Unknown notification type: at least bring the user into the app.
  event.waitUntil(openOrFocus(new URL('/', self.location.origin).href));
});

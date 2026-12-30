'use client';

import { useEffect, useRef, useState } from 'react';
import Ably from 'ably';
import { useRouter, usePathname } from 'next/navigation';
import { MessageSquare, Zap, X, Volume2, Heart, CalendarCheck, ShoppingBag, Megaphone } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { IncomingCallRing } from './IncomingCallRing';
import {
  playTimeRequestSound,
  playYahooBuzzSound,
  triggerScreenBuzz,
  unlockSoundEffects,
} from '../utils/soundEffects';

interface NotificationPopup {
  id: string;
  from: string;
  title?: string;
  text?: string;
  message?: string;
  type?: string;
  url?: string;
  actionLabel?: string;
  pingType?: string;
  duration?: number;
  believersCount?: number;
  isPing?: boolean;
  isBeliever?: boolean;
  isBooking?: boolean;
  isPurchase?: boolean;
  isAnnouncement?: boolean;
  soundBlocked?: boolean;
}

type AudioContextWindow = Window & { webkitAudioContext?: typeof AudioContext };

interface GlobalIncomingCall {
  from: string;
  fromName?: string;
  fromAvatar?: string;
  type: 'audio' | 'video';
  channelName: string;
}

export default function GlobalChatListener({ username }: { username: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const ablyRef = useRef<Ably.Realtime | null>(null);
  const seenPingIdsRef = useRef<Set<string>>(new Set());
  const [popups, setPopups] = useState<NotificationPopup[]>([]);
  const [buzzFlash, setBuzzFlash] = useState(false);
  const [incomingCall, setIncomingCall] = useState<GlobalIncomingCall | null>(null);

  const hasLocalCallUI =
    pathname === '/studio' ||
    pathname?.toLowerCase() === `/${username.toLowerCase()}`;

  const pathnameRef = useRef(pathname);
  const hasLocalCallUIRef = useRef(hasLocalCallUI);
  useEffect(() => {
    pathnameRef.current = pathname;
    hasLocalCallUIRef.current = hasLocalCallUI;
  }, [pathname, hasLocalCallUI]);

  // 1. Service Worker registration, gesture audio unlock & silent FCM sync
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator && !navigator.serviceWorker.controller) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .catch((err) => {
          console.error('[Service Worker] Registration failed:', err);
        });
    }

    const handleFirstGesture = () => {
      if (unlockSoundEffects()) {
        window.removeEventListener('pointerdown', handleFirstGesture);
        window.removeEventListener('touchstart', handleFirstGesture);
        window.removeEventListener('keydown', handleFirstGesture);
      }
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    const handleBuzzFlash = (e: Event) => {
      const intensity = (e as CustomEvent<{ intensity?: string }>).detail?.intensity;
      if (intensity === 'full') {
        setBuzzFlash(true);
        window.setTimeout(() => setBuzzFlash(false), 950);
      }
    };
    window.addEventListener('supertime:buzz-flash', handleBuzzFlash);

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      window.removeEventListener('supertime:buzz-flash', handleBuzzFlash);
    };
  }, []);

  // 2. Ably Real-time Message Listener & Native Notifications (stays connected across route changes!)
  useEffect(() => {
    if (!username) return;

    const client = new Ably.Realtime({
      authUrl: `/api/ably/token?clientId=${encodeURIComponent(username)}&t=${Date.now()}`,
      authMethod: 'GET',
    });

    const channel = client.channels.get(`user:${username.toLowerCase()}`);

    channel.subscribe('call:incoming', (message) => {
      if (hasLocalCallUIRef.current) return;
      const data = message.data || {};
      if (!data.channelName) return;
      setIncomingCall((prev) => {
        if (prev?.channelName === data.channelName) return prev;
        return {
          from: data.from || 'Caller',
          fromName: data.fromName,
          fromAvatar: data.fromAvatar,
          type: data.type === 'audio' ? 'audio' : 'video',
          channelName: data.channelName,
        };
      });
    });

    channel.subscribe('call:cancelled', (message) => {
      const cancelChannel = message?.data?.channelName;
      setIncomingCall((prev) => {
        if (!prev) return null;
        if (cancelChannel && prev.channelName && prev.channelName !== cancelChannel) {
          return prev;
        }
        return null;
      });
    });

    channel.subscribe('call:rejected', () => {
      setIncomingCall(null);
    });

    const handleIncomingPing = (rawData: Record<string, unknown>) => {
      const from =
        (typeof rawData?.caller === 'string' && rawData.caller) ||
        (typeof rawData?.from === 'string' && rawData.from) ||
        '';
      if (!from || from.toLowerCase() === username.toLowerCase()) return;

      const pingId =
        (typeof rawData.id === 'string' && rawData.id) ||
        `${from}:${rawData.timestamp || Date.now()}`;
      if (seenPingIdsRef.current.has(pingId)) return;
      seenPingIdsRef.current.add(pingId);

      const pingType = rawData.pingType === 'paid' ? 'paid' : 'free';
      const duration = Number(rawData.duration) || 15;
      const msgText =
        typeof rawData.message === 'string' && rawData.message.trim()
          ? rawData.message.trim()
          : pingType === 'paid'
          ? 'Wants a paid sesh right now!'
          : 'Buzzed to grab your attention!';

      const currentPath = pathnameRef.current;
      const searchParams = new URLSearchParams(window.location.search);
      const to = searchParams.get('to');
      const tab = searchParams.get('tab');
      const isViewingChat = (currentPath === '/chat') || (currentPath === '/dashboard' && tab === 'inbox');
      const isViewingThisThread = isViewingChat && to?.toLowerCase() === from.toLowerCase();

      if (!isViewingThisThread) {
        window.dispatchEvent(new CustomEvent('supertime:unread-chat', { detail: { from } }));
      }

      // Yahoo-style full screen shake + electric buzz sound + haptic vibration
      triggerScreenBuzz('full');
      const played = playYahooBuzzSound();

      setPopups((prev) => [
        ...prev,
        {
          id: pingId,
          from,
          pingType,
          duration,
          message: msgText,
          isPing: true,
          soundBlocked: !played,
        },
      ]);

      // Native OS notification
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        const typeLabel = pingType === 'paid' ? 'Paid' : 'Free';
        const systemNotif = new Notification(`⚡ BUZZ from @${from}!`, {
          body: `${typeLabel} sesh: "${msgText}"`,
          icon: '/icon-192.png',
          tag: `ping:${from}`,
        });
        systemNotif.onclick = () => {
          window.focus();
          router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(from)}`);
          systemNotif.close();
        };
      }

      setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== pingId));
      }, 8000);
    };

    const handleIncomingBeliever = (rawData: Record<string, unknown>) => {
      const from =
        (typeof rawData?.caller === 'string' && rawData.caller) ||
        (typeof rawData?.from === 'string' && rawData.from) ||
        '';
      if (!from || from.toLowerCase() === username.toLowerCase()) return;

      const notifId =
        (typeof rawData.id === 'string' && rawData.id) ||
        `believer:${from}:${rawData.timestamp || Date.now()}`;
      if (seenPingIdsRef.current.has(notifId)) return;
      seenPingIdsRef.current.add(notifId);

      const believersCount = Number(rawData.believersCount) || undefined;
      playTimeRequestSound();

      setPopups((prev) => [
        ...prev,
        {
          id: notifId,
          from,
          believersCount,
          isBeliever: true,
        },
      ]);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        const systemNotif = new Notification(`✨ ${from} believed in you!`, {
          body: believersCount
            ? `You now have ${believersCount} ${believersCount === 1 ? 'believer' : 'believers'} on Supertime.`
            : `${from} just became a believer.`,
          icon: '/icon-192.png',
          tag: `believer:${from}`,
        });
        systemNotif.onclick = () => {
          window.focus();
          router.push(`/${encodeURIComponent(from)}`);
          systemNotif.close();
        };
      }

      setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== notifId));
      }, 5500);
    };

    const handleGenericNotification = (rawData: Record<string, unknown>) => {
      const type =
        rawData.type === 'booking' || rawData.type === 'purchase' || rawData.type === 'announcement'
          ? rawData.type
          : null;
      if (!type) return;

      const notifId =
        (typeof rawData.id === 'string' && rawData.id) ||
        (typeof rawData.messageId === 'string' && rawData.messageId) ||
        `${type}:${rawData.timestamp || Date.now()}`;
      if (seenPingIdsRef.current.has(notifId)) return;
      seenPingIdsRef.current.add(notifId);

      const title =
        (typeof rawData.title === 'string' && rawData.title.trim()) ||
        (type === 'booking' ? 'Booking Update' : type === 'purchase' ? 'New Purchase' : 'Supertime');
      const body =
        (typeof rawData.body === 'string' && rawData.body.trim()) ||
        (typeof rawData.text === 'string' && rawData.text.trim()) ||
        '';
      const url = (typeof rawData.url === 'string' && rawData.url.trim()) || '/dashboard';
      const from = (typeof rawData.from === 'string' && rawData.from.trim()) || 'Supertime';
      const actionLabel =
        typeof rawData.actionLabel === 'string' && rawData.actionLabel.trim()
          ? rawData.actionLabel.trim()
          : undefined;

      playTimeRequestSound();

      setPopups((prev) => [
        ...prev,
        {
          id: notifId,
          from,
          title,
          text: body,
          type,
          url,
          actionLabel,
          isBooking: type === 'booking',
          isPurchase: type === 'purchase',
          isAnnouncement: type === 'announcement',
        },
      ]);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        const systemNotif = new Notification(title, {
          body,
          icon: '/icon-192.png',
          tag: `${type}:${notifId}`,
        });
        systemNotif.onclick = () => {
          window.focus();
          if (/^https?:\/\//i.test(url) && !url.startsWith(window.location.origin)) {
            window.open(url, '_blank', 'noopener,noreferrer');
          } else {
            router.push(url);
          }
          systemNotif.close();
        };
      }

      setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== notifId));
      }, type === 'announcement' ? 8000 : 6500);
    };

    channel.subscribe('notification', (message) => {
      const data = message.data;
      if (!data) return;

      if (data.type === 'booking' || data.type === 'purchase' || data.type === 'announcement') {
        handleGenericNotification(data);
        return;
      }

      if (!data.from) return;

      const isSelf = data.from.toLowerCase() === username.toLowerCase();
      if (isSelf) return;

      // Pings ALWAYS notify & buzz, even if viewing the chat!
      if (data.type === 'ping') {
        handleIncomingPing(data);
        return;
      }

      if (data.type === 'believer') {
        handleIncomingBeliever(data);
        return;
      }

      const currentPath = pathnameRef.current;

      // If we are already on the chat page with this person, don't show regular DM toast
      const searchParams = new URLSearchParams(window.location.search);
      const to = searchParams.get('to');
      const tab = searchParams.get('tab');
      const isViewingChat = (currentPath === '/chat') || (currentPath === '/dashboard' && tab === 'inbox');
      if (isViewingChat && to?.toLowerCase() === data.from.toLowerCase()) {
        return;
      }

      if (data.type === 'dm') {
        // Send delivered receipt back to sender
        try {
          const dmParticipants = [username.toLowerCase(), data.from.toLowerCase()].sort();
          const dmChannel = client.channels.get(`dm:${dmParticipants.join(':')}`);
          dmChannel.publish('delivered', { messageId: data.id }).catch(() => {});
        } catch (err) {
          console.error('[GlobalChatListener] Delivered receipt publish failed:', err);
        }

        // Show custom popup
        const popupId = data.id || Math.random().toString(36);
        setPopups(prev => [...prev, { ...data, id: popupId }]);

        // Signal unread chat to sidebar
        window.dispatchEvent(new CustomEvent('supertime:unread-chat', { detail: { from: data.from } }));

        // Trigger native desktop system notification
        if (typeof window !== 'undefined' && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            const systemNotif = new Notification(`New message from @${data.from}`, {
              body: data.text,
              icon: '/icon-192.png',
              tag: `chat-dm:${data.from}`,
            });
            systemNotif.onclick = () => {
              window.focus();
              router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(data.from)}`);
              systemNotif.close();
            };
          }
        }
        
        setTimeout(() => {
          setPopups(prev => prev.filter(p => p.id !== popupId));
        }, 3500);
        
        // Play sound
        try {
          const AudioCtx = window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const osc = ctx.createOscillator();
          const fontGain = ctx.createGain();
          osc.connect(fontGain);
          fontGain.connect(ctx.destination);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(600, ctx.currentTime);
          osc.frequency.setValueAtTime(900, ctx.currentTime + 0.08);
          fontGain.gain.setValueAtTime(0.15, ctx.currentTime);
          fontGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.2);
        } catch {}
      }
    });

    const onIncomingPingEvent = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (detail) handleIncomingPing(detail);
    };
    const onIncomingBelieverEvent = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (detail) handleIncomingBeliever(detail);
    };
    const onGenericNotificationEvent = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (detail) handleGenericNotification(detail);
    };
    window.addEventListener('supertime:incoming-ping', onIncomingPingEvent);
    window.addEventListener('supertime:incoming-believer', onIncomingBelieverEvent);
    window.addEventListener('supertime:notification', onGenericNotificationEvent);

    ablyRef.current = client;

    return () => {
      window.removeEventListener('supertime:incoming-ping', onIncomingPingEvent);
      window.removeEventListener('supertime:incoming-believer', onIncomingBelieverEvent);
      window.removeEventListener('supertime:notification', onGenericNotificationEvent);
      channel.unsubscribe();
      client.close();
    };
  }, [username, router]);

  // Fallback check for pending calls when user opens or returns to any non-Studio page
  useEffect(() => {
    if (!username || hasLocalCallUI) {
      return;
    }
    let cancelled = false;
    const checkPending = async () => {
      try {
        const res = await fetch(`/api/call/signal?username=${encodeURIComponent(username)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;

        if (data?.incoming?.channelName) {
          setIncomingCall((prev) => {
            if (prev?.channelName === data.incoming.channelName) return prev;
            return {
              from: data.incoming.from || 'Caller',
              fromName: data.incoming.fromName,
              fromAvatar: data.incoming.fromAvatar,
              type: data.incoming.type === 'audio' ? 'audio' : 'video',
              channelName: data.incoming.channelName,
            };
          });
        } else if (data?.active === false) {
          setIncomingCall(null);
        }
      } catch {}
    };

    checkPending();
    const pollInterval = incomingCall ? setInterval(checkPending, 2000) : null;
    const expireTimer = incomingCall
      ? setTimeout(() => {
          setIncomingCall(null);
        }, 45000)
      : null;

    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkPending();
    };
    const onCancelEvent = (event: Event) => {
      const cancelChannel = (event as CustomEvent<{ channelName?: string }>).detail?.channelName;
      setIncomingCall((prev) => {
        if (!prev) return null;
        if (cancelChannel && prev.channelName && prev.channelName !== cancelChannel) {
          return prev;
        }
        return null;
      });
    };
    const onIncomingEvent = (event: Event) => {
      if (hasLocalCallUIRef.current) return;
      const detail = (event as CustomEvent<GlobalIncomingCall>).detail;
      if (!detail?.channelName) return;
      setIncomingCall((prev) => (prev?.channelName === detail.channelName ? prev : detail));
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'SUPERTIME_CANCEL_CALL') return;
      const cancelChannel = event.data?.channelName;
      setIncomingCall((prev) => {
        if (!prev) return null;
        if (cancelChannel && prev.channelName && prev.channelName !== cancelChannel) {
          return prev;
        }
        return null;
      });
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('supertime:cancel-call', onCancelEvent);
    window.addEventListener('supertime:incoming-call', onIncomingEvent);
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    return () => {
      cancelled = true;
      if (pollInterval) clearInterval(pollInterval);
      if (expireTimer) clearTimeout(expireTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('supertime:cancel-call', onCancelEvent);
      window.removeEventListener('supertime:incoming-call', onIncomingEvent);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, [username, hasLocalCallUI, incomingCall]);

  const handleAcceptGlobalCall = async () => {
    if (!incomingCall) return;
    const call = incomingCall;
    setIncomingCall(null);

    try {
      const client = ablyRef.current;
      if (client && call.from) {
        const callerChannel = client.channels.get(`user:${call.from.toLowerCase()}`);
        await callerChannel.publish('call:accepted', { from: username }).catch(() => {});
      }
      fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'answer', from: call.from, to: username }),
      }).catch(() => {});
    } catch {}

    const params = new URLSearchParams({
      call_channel: call.channelName,
      call_type: call.type,
      call_from: call.from,
      auto_answer: '1',
    });
    if (call.fromName) params.set('call_from_name', call.fromName);
    if (call.fromAvatar) params.set('call_from_avatar', call.fromAvatar);
    router.push(`/studio?${params.toString()}`);
  };

  const handleRejectGlobalCall = async () => {
    if (!incomingCall) return;
    const call = incomingCall;
    setIncomingCall(null);

    try {
      const client = ablyRef.current;
      if (client && call.from) {
        const callerChannel = client.channels.get(`user:${call.from.toLowerCase()}`);
        await callerChannel.publish('call:rejected', { from: username }).catch(() => {});
      }
      fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject', from: call.from, to: username }),
      }).catch(() => {});
    } catch {}
  };

  return (
    <>
      {!hasLocalCallUI && (
        <IncomingCallRing
          incomingCall={incomingCall}
          onAccept={handleAcceptGlobalCall}
          onReject={handleRejectGlobalCall}
        />
      )}

      {/* Electric Yellow Viewport Edge Flash on Incoming Buzz */}
      <AnimatePresence>
        {buzzFlash && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.35, 0.9, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="fixed inset-0 z-[9998] pointer-events-none ring-4 ring-inset ring-[#FACC15] bg-[#FACC15]/10"
          />
        )}
      </AnimatePresence>

      {/* Responsive Inside-Viewport Notification Stack */}
      <div className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-4 sm:right-4 sm:w-[370px] z-[9999] flex flex-col gap-2 pointer-events-none">
        <AnimatePresence>
          {popups.map((popup) => (
            <motion.div
              key={popup.id}
              initial={{ opacity: 0, y: -20, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.15 } }}
              onClick={() => {
                setPopups((prev) => prev.filter((p) => p.id !== popup.id));
                if (popup.isBooking || popup.isPurchase || popup.isAnnouncement) {
                  const target = popup.url || '/dashboard';
                  if (/^https?:\/\//i.test(target) && !target.startsWith(window.location.origin)) {
                    window.open(target, '_blank', 'noopener,noreferrer');
                  } else {
                    router.push(target);
                  }
                } else if (popup.isBeliever) {
                  router.push(`/${encodeURIComponent(popup.from)}`);
                } else {
                  router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(popup.from)}`);
                }
              }}
              className={`border rounded-2xl p-4 flex items-start gap-3 w-full cursor-pointer transition-all pointer-events-auto backdrop-blur-xl ${
                popup.isPing
                  ? 'bg-surface/95 border-[#FACC15]/60 shadow-[0_12px_36px_rgba(250,204,21,0.25)]'
                  : popup.isBeliever
                    ? 'bg-surface/95 border-rose-500/35 shadow-2xl hover:bg-background'
                    : popup.isBooking || popup.isPurchase
                      ? 'bg-surface/95 border-emerald-500/40 shadow-2xl hover:bg-background'
                      : popup.isAnnouncement
                        ? 'bg-surface/95 border-blue-500/40 shadow-2xl hover:bg-background'
                        : 'bg-surface/95 border-border shadow-2xl hover:bg-background'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  popup.isPing
                    ? 'bg-[#FACC15] text-zinc-950 shadow-sm'
                    : popup.isBeliever
                      ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                      : popup.isBooking || popup.isPurchase
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : popup.isAnnouncement
                          ? 'bg-blue-500/15 text-blue-500 border border-blue-500/30'
                          : 'bg-blue-500/10 text-blue-500'
                }`}
              >
                {popup.isPing ? (
                  <Zap className="w-5 h-5 fill-zinc-950" />
                ) : popup.isBeliever ? (
                  <Heart className="w-4.5 h-4.5 fill-rose-500 text-rose-500" />
                ) : popup.isBooking ? (
                  <CalendarCheck className="w-4 h-4" />
                ) : popup.isPurchase ? (
                  <ShoppingBag className="w-4 h-4" />
                ) : popup.isAnnouncement ? (
                  <Megaphone className="w-4 h-4" />
                ) : (
                  <MessageSquare className="w-4 h-4" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm text-foreground flex items-center gap-1.5 min-w-0 truncate">
                    <span className="truncate">{popup.title || `@${popup.from}`}</span>
                    {popup.isPing && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#FACC15]/20 text-amber-600 dark:text-[#FACC15] shrink-0">
                        {popup.pingType === 'paid' ? 'Buzz · Paid' : 'Buzz · Free'}
                      </span>
                    )}
                    {popup.isBeliever && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20 shrink-0">
                        Believer
                      </span>
                    )}
                    {popup.isBooking && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                        Booking
                      </span>
                    )}
                    {popup.isPurchase && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                        Order
                      </span>
                    )}
                    {popup.isAnnouncement && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/25 shrink-0">
                        Update
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPopups((prev) => prev.filter((p) => p.id !== popup.id));
                    }}
                    className="p-1 -mr-1 rounded-full text-muted hover:text-foreground transition-colors shrink-0"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-muted mt-1 leading-snug line-clamp-2">
                  {popup.isPing
                    ? popup.message || 'Buzzed to grab your attention!'
                    : popup.isBeliever
                      ? `${popup.from} believed in you!${popup.believersCount ? ` · ${popup.believersCount} ${popup.believersCount === 1 ? 'believer' : 'believers'}` : ''}`
                      : popup.text}
                </p>
                {popup.isPing && (
                  <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center text-[11px] font-semibold bg-[#FACC15] text-zinc-950 px-3 py-1 rounded-lg">
                      Reply in Chat
                    </span>
                    {popup.soundBlocked && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          unlockSoundEffects();
                          playYahooBuzzSound();
                          setPopups((prev) =>
                            prev.map((p) =>
                              p.id === popup.id ? { ...p, soundBlocked: false } : p
                            )
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-foreground/5 text-foreground hover:bg-foreground/10 transition-colors"
                      >
                        <Volume2 className="w-3 h-3" />
                        Play Sound
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}

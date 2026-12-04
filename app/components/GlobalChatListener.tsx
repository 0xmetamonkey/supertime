'use client';

import { useEffect, useRef, useState } from 'react';
import Ably from 'ably';
import { useRouter, usePathname } from 'next/navigation';
import { MessageSquare, X, Zap, PhoneMissed } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface NotificationPopup {
  id: string;
  from: string;
  text?: string;
  message?: string;
  type?: string;
  pingType?: string;
  duration?: number;
  isPing?: boolean;
  isMissedCall?: boolean;
  callType?: string;
}

type AudioContextWindow = Window & { webkitAudioContext?: typeof AudioContext };

export default function GlobalChatListener({ username }: { username: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const ablyRef = useRef<Ably.Realtime | null>(null);
  const [popups, setPopups] = useState<NotificationPopup[]>([]);

  // 1. Service Worker registration & silent FCM token refresh when already granted
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .catch((err) => {
          console.error('[Service Worker] Registration failed:', err);
        });
    }

    if (username && 'Notification' in window && Notification.permission === 'granted') {
      import('@/app/lib/firebase')
        .then(({ requestForToken }) => requestForToken())
        .then((token) => {
          if (!token) return;
          return fetch('/api/user/push-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
          });
        })
        .catch(() => {});
    }
  }, [username]);

  // 2. Ably Real-time Message & Ping Listener + Native Notifications
  useEffect(() => {
    if (!username) return;

    const client = new Ably.Realtime({
      authUrl: `/api/ably/token?clientId=${encodeURIComponent(username)}&t=${Date.now()}`,
      authMethod: 'GET',
    });

    const channel = client.channels.get(`user:${username.toLowerCase()}`);

    channel.subscribe('notification', (message) => {
      const data = message.data;
      if (!data?.from) return;

      const isSelf = data.from.toLowerCase() === username.toLowerCase();
      if (isSelf) return;

      const searchParams = new URLSearchParams(window.location.search);
      const to = searchParams.get('to');
      const tab = searchParams.get('tab');
      const isViewingChat = (pathname === '/chat') || (pathname === '/dashboard' && tab === 'inbox');
      const isViewingThisThread = isViewingChat && to?.toLowerCase() === data.from.toLowerCase();

      // Pings ALWAYS notify (even if viewing chat), since they're specifically for grabbing attention
      if (data.type === 'ping') {
        const popupId = data.id || Math.random().toString(36);
        setPopups((prev) => [...prev, { ...data, id: popupId, isPing: true }]);

        if (!isViewingThisThread) {
          window.dispatchEvent(new CustomEvent('supertime:unread-chat', { detail: { from: data.from } }));
        }

        // Native notification (system level)
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          const pingLabel = data.pingType === 'paid' ? 'Paid' : 'Free';
          const systemNotif = new Notification(`⚡ Ping from @${data.from}`, {
            body: `${pingLabel} ${data.duration || 15}m sesh: "${data.message || 'Ready to talk?'}"`,
            icon: '/icon.png',
            tag: `ping:${data.from}`,
          });
          systemNotif.onclick = () => {
            window.focus();
            router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(data.from)}`);
            systemNotif.close();
          };
        }

        setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popupId));
        }, 7000);

        // Ping chime
        try {
          const AudioCtx = window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.1);
          gain.gain.setValueAtTime(0.22, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.35);
        } catch {}
        return;
      }

      if (data.type === 'inbox_refresh') {
        window.dispatchEvent(new Event('supertime:inbox-updated'));
        return;
      }

      if (data.type === 'missed_call') {
        const popupId = data.id || Math.random().toString(36);
        setPopups((prev) => [
          ...prev,
          {
            ...data,
            id: popupId,
            isMissedCall: true,
            callType: data.callType || data.meta?.callType || 'audio',
          },
        ]);
        window.dispatchEvent(new CustomEvent('supertime:unread-chat', { detail: { from: data.from } }));
        window.dispatchEvent(new Event('supertime:inbox-updated'));

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          const callLabel = (data.callType || data.meta?.callType) === 'video' ? 'video' : 'audio';
          const systemNotif = new Notification(`Missed ${callLabel} call from @${data.from}`, {
            body: 'Open Inbox to view and call back.',
            icon: '/icon.png',
            tag: `missed-call:${data.from}`,
          });
          systemNotif.onclick = () => {
            window.focus();
            router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(data.from)}`);
            systemNotif.close();
          };
        }

        setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popupId));
        }, 7000);
        return;
      }

      // Regular DM notifications are suppressed when actively viewing that thread
      if (isViewingThisThread) {
        return;
      }

      if (data.type === 'dm') {
        try {
          const dmParticipants = [username.toLowerCase(), data.from.toLowerCase()].sort();
          const dmChannel = client.channels.get(`dm:${dmParticipants.join(':')}`);
          dmChannel.publish('delivered', { messageId: data.id }).catch(() => {});
        } catch (err) {
          console.error('[GlobalChatListener] Delivered receipt publish failed:', err);
        }

        const popupId = data.id || Math.random().toString(36);
        setPopups((prev) => [...prev, { ...data, id: popupId }]);

        window.dispatchEvent(new CustomEvent('supertime:unread-chat', { detail: { from: data.from } }));

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          const systemNotif = new Notification(`New message from @${data.from}`, {
            body: data.text,
            icon: '/icon.png',
            tag: `chat-dm:${data.from}`,
          });
          systemNotif.onclick = () => {
            window.focus();
            router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(data.from)}`);
            systemNotif.close();
          };
        }

        setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popupId));
        }, 3500);

        try {
          const AudioCtx = window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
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

    ablyRef.current = client;

    return () => {
      channel.unsubscribe();
      client.close();
    };
  }, [username, pathname, router]);

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)]">
      <AnimatePresence>
        {popups.map((popup) => (
          <motion.div
            key={popup.id}
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
            onClick={() => {
              setPopups((prev) => prev.filter((p) => p.id !== popup.id));
              router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(popup.from)}`);
            }}
            className="bg-surface border border-border/80 dark:border-white/10 shadow-2xl rounded-2xl p-4 flex items-start gap-3 w-80 sm:w-84 cursor-pointer hover:bg-background/95 transition-all pointer-events-auto"
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                popup.isMissedCall
                  ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                  : popup.isPing
                    ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                    : 'bg-blue-500/10 text-blue-500'
              }`}
            >
              {popup.isMissedCall ? (
                <PhoneMissed className="w-4.5 h-4.5" />
              ) : popup.isPing ? (
                <Zap className="w-4.5 h-4.5 fill-current" />
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
            </div>
            <div className="flex-1 min-w-0 mt-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-sm text-foreground flex items-center gap-1.5 truncate">
                  <span>@{popup.from}</span>
                  {popup.isPing && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                      {popup.pingType === 'paid' ? 'Paid' : 'Free'} · {popup.duration || 15}m
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPopups((prev) => prev.filter((p) => p.id !== popup.id));
                  }}
                  className="p-0.5 rounded-full text-muted hover:text-foreground transition-colors shrink-0"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-muted mt-1 leading-snug line-clamp-2">
                {popup.isMissedCall
                  ? `Missed ${popup.callType === 'video' ? 'video' : 'audio'} call · Tap to open chat & call back`
                  : popup.isPing
                    ? (popup.message || `Pinged for a ${popup.duration || 15}m sesh`)
                    : popup.text}
              </p>
              {(popup.isPing || popup.isMissedCall) && (
                <div className="mt-2.5">
                  <span className="inline-flex items-center text-[11px] font-semibold bg-foreground text-background px-2.5 py-1 rounded-lg">
                    {popup.isMissedCall ? 'Open Chat & Call Back' : 'Open Chat'}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

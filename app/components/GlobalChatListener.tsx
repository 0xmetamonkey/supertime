'use client';

import { useEffect, useRef, useState } from 'react';
import Ably from 'ably';
import { useRouter, usePathname } from 'next/navigation';
import { MessageSquare, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { IncomingCallRing } from './IncomingCallRing';

interface NotificationPopup {
  id: string;
  from: string;
  text?: string;
  message?: string;
  type?: string;
  pingType?: string;
  duration?: number;
  isPing?: boolean;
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
  const [popups, setPopups] = useState<NotificationPopup[]>([]);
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

  // 1. Service Worker registration (only if not already registered)
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !navigator.serviceWorker.controller) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .catch((err) => {
          console.error('[Service Worker] Registration failed:', err);
        });
    }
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

    channel.subscribe('notification', (message) => {
      const data = message.data;
      const currentPath = pathnameRef.current;

      // If we are already on the chat page with this person, don't show toast
      const searchParams = new URLSearchParams(window.location.search);
      const to = searchParams.get('to');
      const tab = searchParams.get('tab');
      const isViewingChat = (currentPath === '/chat') || (currentPath === '/dashboard' && tab === 'inbox');
      if (isViewingChat && to?.toLowerCase() === data.from.toLowerCase()) {
        return;
      }
      
      if (data.type === 'ping' && data.from !== username) {
        const popupId = data.id || Math.random().toString(36);
        setPopups(prev => [...prev, { ...data, id: popupId, isPing: true }]);

        // Native notification
        if (typeof window !== 'undefined' && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            const systemNotif = new Notification(`⚡ Ping from @${data.from}!`, {
              body: `${data.from} requested a ${data.pingType?.toUpperCase() || ''} session (${data.duration || 15}m): "${data.message || ''}"`,
              icon: '/icon.png',
              tag: `ping:${data.from}`,
            });
            systemNotif.onclick = () => {
              window.focus();
              router.push(`/dashboard?tab=inbox&to=${data.from}`);
              systemNotif.close();
            };
          }
        }

        setTimeout(() => {
          setPopups(prev => prev.filter(p => p.id !== popupId));
        }, 6000);

        // Ping sound (higher pitch double-ping)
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
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.35);
        } catch {}
      }

      if (data.type === 'dm' && data.from !== username) {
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
              icon: '/icon.png',
              tag: `chat-dm:${data.from}`,
            });
            systemNotif.onclick = () => {
              window.focus();
              router.push(`/dashboard?tab=inbox&to=${data.from}`);
              systemNotif.close();
            };
          }
        }
        
        setTimeout(() => {
          setPopups(prev => prev.filter(p => p.id !== popupId));
        }, 3000);
        
        // Play sound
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
      <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {popups.map(popup => (
          <motion.div
            key={popup.id}
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
            onClick={() => {
              setPopups(prev => prev.filter(p => p.id !== popup.id));
              router.push(`/dashboard?tab=inbox&to=${popup.from}`);
            }}
            className={`border shadow-2xl rounded-2xl p-4 flex items-start gap-3 w-84 cursor-pointer hover:opacity-95 transition-all ring-1 pointer-events-auto ${
              popup.isPing
                ? 'bg-amber-50 dark:bg-zinc-900 border-amber-400 ring-amber-400/20'
                : 'bg-surface border-border ring-black/5 hover:bg-background'
            }`}
          >
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              popup.isPing ? 'bg-amber-400 text-black border border-black shadow-[1px_1px_0px_0px_rgba(0,0,0,1)]' : 'bg-blue-500/10 text-blue-500'
            }`}>
              {popup.isPing ? <Zap className="w-5 h-5 fill-black" /> : <MessageSquare className="w-4 h-4" />}
            </div>
            <div className="flex-1 min-w-0 mt-0.5">
              <div className="flex items-center justify-between gap-1">
                <p className="font-bold text-sm text-foreground flex items-center gap-1.5">
                  @{popup.from}
                  {popup.isPing && (
                    <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-black text-amber-300">
                      {popup.pingType} sesh
                    </span>
                  )}
                </p>
              </div>
              <p className="text-xs text-muted mt-1 leading-snug line-clamp-2">
                {popup.isPing ? (popup.message || `Pinged for a ${popup.duration || 15}m session`) : popup.text}
              </p>
              {popup.isPing && (
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-black text-white px-2.5 py-1 rounded-md">
                    Open Chat & Respond
                  </span>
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

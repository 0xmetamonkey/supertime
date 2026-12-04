'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import Ably from 'ably';
import dynamic from 'next/dynamic';
import { PhoneOff } from 'lucide-react';
import { IncomingCallRing } from './IncomingCallRing';

const SuperCall = dynamic(() => import('./SuperCall'), { ssr: false });

export interface CallSessionInfo {
  from: string;
  fromName?: string;
  to?: string;
  type: 'audio' | 'video';
  channelName: string;
  direction?: 'incoming' | 'outgoing';
}

export interface TelephoneContextValue {
  isConnected: boolean;
  username: string;
  incomingCall: CallSessionInfo | null;
  activeCall: CallSessionInfo | null;
  isAccepted: boolean;
  hasBeenRejected: boolean;
  setHasBeenRejected: (v: boolean) => void;
  initiateCall: (targetUserId: string, type: 'audio' | 'video', fromName?: string) => Promise<string>;
  cancelCall: (targetUserId: string, explicitChannelName?: string, isMissedTimeout?: boolean) => Promise<void>;
  rejectCall: () => Promise<void>;
  acceptCall: () => Promise<CallSessionInfo | null>;
  endActiveCall: (durationSeconds?: number) => void;
  registerLocalCallHost: (active: boolean) => void;
}

const defaultTelephoneValue: TelephoneContextValue = {
  isConnected: false,
  username: '',
  incomingCall: null,
  activeCall: null,
  isAccepted: false,
  hasBeenRejected: false,
  setHasBeenRejected: () => {},
  initiateCall: async () => '',
  cancelCall: async () => {},
  rejectCall: async () => {},
  acceptCall: async () => null,
  endActiveCall: () => {},
  registerLocalCallHost: () => {},
};

const TelephoneContext = createContext<TelephoneContextValue>(defaultTelephoneValue);

export function TelephoneProvider({
  username,
  userId,
  displayName,
  children,
}: {
  username: string;
  userId: string;
  displayName?: string;
  children: React.ReactNode;
}) {
  const normalizedUser = (username || '').toLowerCase().trim();

  const [isConnected, setIsConnected] = useState(false);
  const [incomingCall, setIncomingCall] = useState<CallSessionInfo | null>(null);
  const [activeCall, setActiveCall] = useState<CallSessionInfo | null>(null);
  const [isAccepted, setIsAccepted] = useState(false);
  const [hasBeenRejected, setHasBeenRejected] = useState(false);
  const [localCallHostCount, setLocalCallHostCount] = useState(0);

  // Global SuperCall HUD state (used when answered outside Studio / CreatorClient / ActiveChatWindow)
  const [globalDuration, setGlobalDuration] = useState(0);
  const [globalPeerConnected, setGlobalPeerConnected] = useState(false);

  const clientRef = useRef<Ably.Realtime | null>(null);
  const handledChannelsRef = useRef<Set<string>>(new Set());
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeCallRef = useRef<CallSessionInfo | null>(null);
  const incomingCallRef = useRef<CallSessionInfo | null>(null);
  const isAcceptedRef = useRef<boolean>(false);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);
  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);
  useEffect(() => {
    isAcceptedRef.current = isAccepted;
  }, [isAccepted]);

  const registerLocalCallHost = useCallback((active: boolean) => {
    setLocalCallHostCount((c) => Math.max(0, c + (active ? 1 : -1)));
  }, []);

  const showIncomingNotification = useCallback((call: CallSessionInfo) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    if (document.visibilityState === 'visible') return;
    try {
      const notif = new Notification(`Incoming ${call.type === 'video' ? 'Video' : 'Audio'} Call`, {
        body: `${call.fromName || `@${call.from}`} is calling you on Supertime`,
        icon: '/icon.png',
        tag: 'incoming-call',
        requireInteraction: true,
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    } catch {}
  }, []);

  const handleIncomingSignal = useCallback(
    (payload: { from: string; fromName?: string; type?: 'audio' | 'video'; channelName: string }) => {
      if (!payload?.channelName || !payload?.from) return;
      if (payload.from.toLowerCase().trim() === normalizedUser) return;
      if (handledChannelsRef.current.has(payload.channelName)) return;
      if (activeCallRef.current?.channelName === payload.channelName) return;
      if (incomingCallRef.current?.channelName === payload.channelName) return;

      const nextCall: CallSessionInfo = {
        from: payload.from,
        fromName: payload.fromName || payload.from,
        to: normalizedUser,
        type: payload.type === 'video' ? 'video' : 'audio',
        channelName: payload.channelName,
        direction: 'incoming',
      };
      setHasBeenRejected(false);
      setIsAccepted(false);
      setIncomingCall(nextCall);
      showIncomingNotification(nextCall);
    },
    [normalizedUser, showIncomingNotification]
  );

  // Pick up ?call_channel= from push notification click
  useEffect(() => {
    if (typeof window === 'undefined' || !normalizedUser) return;
    const params = new URLSearchParams(window.location.search);
    const callChannel = params.get('call_channel');
    const callType = params.get('call_type') as 'audio' | 'video' | null;
    if (callChannel && callType) {
      setIsAccepted(true);
      setActiveCall({
        from: 'Caller',
        fromName: 'Incoming Call',
        to: normalizedUser,
        type: callType === 'video' ? 'video' : 'audio',
        channelName: callChannel,
        direction: 'incoming',
      });
      const url = new URL(window.location.href);
      url.searchParams.delete('call_channel');
      url.searchParams.delete('call_type');
      window.history.replaceState({}, '', url.toString());
    }
  }, [normalizedUser]);

  // Unified global Ably subscription for incoming calls across the whole product
  useEffect(() => {
    if (!normalizedUser) return;

    const client = new Ably.Realtime({
      authUrl: `/api/ably/token?clientId=${encodeURIComponent(normalizedUser)}&t=${Date.now()}`,
      authMethod: 'GET',
      authHeaders: { 'ngrok-skip-browser-warning': 'true' },
    });

    const channel = client.channels.get(`user:${normalizedUser}`);

    const onConnected = () => setIsConnected(true);
    const onDisconnected = () => setIsConnected(false);

    client.connection.on('connected', onConnected);
    client.connection.on('disconnected', onDisconnected);
    client.connection.on('failed', onDisconnected);

    channel.subscribe((message) => {
      if (message.name === 'call:incoming') {
        handleIncomingSignal(message.data);
      } else if (message.name === 'call:cancelled') {
        const cancelledChannel = message.data?.channelName;
        if (cancelledChannel) handledChannelsRef.current.add(cancelledChannel);
        setIncomingCall(null);
        if (!isAcceptedRef.current) {
          setActiveCall(null);
        }
        window.dispatchEvent(new Event('supertime:inbox-updated'));
      } else if (message.name === 'call:rejected') {
        const rejectedChannel = message.data?.channelName;
        if (rejectedChannel) handledChannelsRef.current.add(rejectedChannel);
        setIncomingCall(null);
        setHasBeenRejected(true);
        setActiveCall(null);
        window.dispatchEvent(new Event('supertime:inbox-updated'));
      } else if (message.name === 'call:accepted') {
        setIsAccepted(true);
      }
    });

    clientRef.current = client;

    // Initial KV check in case a call started right before navigation
    fetch(`/api/call/signal?username=${encodeURIComponent(normalizedUser)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.incoming) {
          handleIncomingSignal(data.incoming);
        }
      })
      .catch(() => {});

    return () => {
      channel.unsubscribe();
      client.close();
      clientRef.current = null;
      setIsConnected(false);
    };
  }, [normalizedUser, handleIncomingSignal]);

  // Lightweight fallback polling ONLY while Ably is disconnected
  useEffect(() => {
    if (!normalizedUser || isConnected) return;
    const poll = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`/api/call/signal?username=${encodeURIComponent(normalizedUser)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.incoming) {
          handleIncomingSignal(data.incoming);
        }
      } catch {}
    };
    const interval = setInterval(poll, 10000);
    return () => clearInterval(interval);
  }, [normalizedUser, isConnected, handleIncomingSignal]);

  const initiateCall = useCallback(
    async (targetUserId: string, type: 'audio' | 'video', fromName?: string) => {
      const targetLower = targetUserId.toLowerCase().trim();
      const channelName = `call:${normalizedUser}-${targetLower}-${Date.now()}`;
      setHasBeenRejected(false);
      setIsAccepted(false);
      setGlobalDuration(0);
      setGlobalPeerConnected(false);

      // Call server signal endpoint (persists ring state + broadcasts Ably + sends FCM push)
      const res = await fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'call',
          from: normalizedUser,
          fromName: fromName || displayName || normalizedUser,
          to: targetLower,
          type,
          channelName,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'Failed to initiate call');
      }

      const data = await res.json().catch(() => ({}));
      const finalChannel = data.channelName || channelName;

      setActiveCall({
        from: normalizedUser,
        fromName: fromName || displayName || normalizedUser,
        to: targetLower,
        type,
        channelName: finalChannel,
        direction: 'outgoing',
      });

      return finalChannel;
    },
    [normalizedUser, displayName]
  );

  const cancelCall = useCallback(
    async (targetUserId: string, explicitChannelName?: string, isMissedTimeout = false) => {
      const targetLower = targetUserId.toLowerCase().trim();
      const current = activeCallRef.current;
      const ch = explicitChannelName || current?.channelName;

      if (ch) handledChannelsRef.current.add(ch);
      setActiveCall(null);
      setIsAccepted(false);

      try {
        await fetch('/api/call/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: isMissedTimeout ? 'missed' : 'end',
            from: normalizedUser,
            to: targetLower,
            type: current?.type || 'audio',
            channelName: ch,
          }),
        });
      } catch (e) {
        console.error('[Telephone] cancelCall failed:', e);
      }
      window.dispatchEvent(new Event('supertime:inbox-updated'));
    },
    [normalizedUser]
  );

  const rejectCall = useCallback(async () => {
    const call = incomingCallRef.current;
    if (!call) return;

    handledChannelsRef.current.add(call.channelName);
    setIncomingCall(null);
    setActiveCall(null);

    try {
      await fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          from: call.from,
          to: normalizedUser,
          type: call.type,
          channelName: call.channelName,
        }),
      });
    } catch (e) {
      console.error('[Telephone] rejectCall failed:', e);
    }
    window.dispatchEvent(new Event('supertime:inbox-updated'));
  }, [normalizedUser]);

  const acceptCall = useCallback(async () => {
    const call = incomingCallRef.current;
    if (!call) return null;

    handledChannelsRef.current.add(call.channelName);
    setIsAccepted(true);
    setGlobalDuration(0);
    setGlobalPeerConnected(false);
    setActiveCall({ ...call, direction: 'incoming' });
    setIncomingCall(null);

    try {
      await fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'answer',
          from: call.from,
          to: normalizedUser,
          type: call.type,
          channelName: call.channelName,
        }),
      });
    } catch (e) {
      console.error('[Telephone] acceptCall signal failed:', e);
    }

    return call;
  }, [normalizedUser]);

  const endActiveCall = useCallback(
    (durationSeconds?: number) => {
      const current = activeCallRef.current;
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }

      setActiveCall(null);
      setIsAccepted(false);
      setGlobalPeerConnected(false);
      setGlobalDuration(0);

      if (current) {
        handledChannelsRef.current.add(current.channelName);
        const target =
          current.direction === 'outgoing'
            ? current.to || current.channelName.split('-')[1] || ''
            : current.from;

        void fetch('/api/call/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'end',
            from: current.from,
            to: target || normalizedUser,
            type: current.type,
            channelName: current.channelName,
            durationSeconds: typeof durationSeconds === 'number' ? durationSeconds : globalDuration,
          }),
        })
          .then(() => {
            window.dispatchEvent(new Event('supertime:inbox-updated'));
          })
          .catch(() => {});
      }
    },
    [normalizedUser, globalDuration]
  );

  // 45s safety timeout on outgoing unanswered calls -> records Missed Call automatically!
  useEffect(() => {
    if (activeCall && activeCall.direction === 'outgoing' && !isAccepted) {
      if (!safetyTimerRef.current) {
        safetyTimerRef.current = setTimeout(() => {
          const target = activeCall.to || activeCall.channelName.split('-')[1] || '';
          if (target) {
            void cancelCall(target, activeCall.channelName, true);
          } else {
            endActiveCall(0);
          }
        }, 45000);
      }
    } else if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }

    return () => {
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };
  }, [activeCall, isAccepted, cancelCall, endActiveCall]);

  // Global duration counter when the fallback SuperCall overlay is active anywhere in the app
  const shouldRenderGlobalStage = Boolean(activeCall && isAccepted && localCallHostCount === 0);

  useEffect(() => {
    if (!shouldRenderGlobalStage || !globalPeerConnected) return;
    const timer = setInterval(() => {
      setGlobalDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [shouldRenderGlobalStage, globalPeerConnected]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <TelephoneContext.Provider
      value={{
        isConnected,
        username: normalizedUser,
        incomingCall,
        activeCall,
        isAccepted,
        hasBeenRejected,
        setHasBeenRejected,
        initiateCall,
        cancelCall,
        rejectCall,
        acceptCall,
        endActiveCall,
        registerLocalCallHost,
      }}
    >
      {children}

      {/* Global Incoming Call Ring — rings anywhere in the product */}
      <IncomingCallRing
        incomingCall={incomingCall}
        onAccept={() => {
          void acceptCall();
        }}
        onReject={() => {
          void rejectCall();
        }}
      />

      {/* Global SuperCall HUD when answered from any non-call page (Home, Explore, Inbox, etc.) */}
      {shouldRenderGlobalStage && activeCall && (
        <div className="fixed inset-0 z-[9500] bg-zinc-950">
          <div className="absolute top-6 left-6 right-6 z-[9510] flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="bg-black/50 backdrop-blur-xl border border-white/10 px-4 py-2 rounded-xl">
                <span className="text-white text-sm font-black tabular-nums">
                  {globalPeerConnected ? formatTimer(globalDuration) : 'Connecting...'}
                </span>
              </div>
              <div className="bg-black/50 backdrop-blur-xl border border-white/10 px-4 py-2 rounded-xl">
                <span className="text-white/80 text-sm font-medium">
                  @{activeCall.from}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => endActiveCall(globalDuration)}
              className="pointer-events-auto flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors shadow-lg cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End</span>
            </button>
          </div>

          <SuperCall
            key={activeCall.channelName}
            channelName={activeCall.channelName}
            uid={`user-${userId || normalizedUser}`}
            type={activeCall.type}
            isCreator={true}
            onDisconnect={() => endActiveCall(globalDuration)}
            onPeerJoined={() => setGlobalPeerConnected(true)}
            onPeerLeft={() => setGlobalPeerConnected(false)}
          />
        </div>
      )}
    </TelephoneContext.Provider>
  );
}

export function useTelephone(): TelephoneContextValue {
  return useContext(TelephoneContext);
}

/**
 * Call inside StudioClient, CreatorClient, or ActiveChatWindow while its local
 * <SuperCall /> UI is mounted, so TelephoneProvider does not mount a duplicate stage.
 */
export function useRegisterLocalCallHost(isActive: boolean) {
  const { registerLocalCallHost } = useTelephone();
  useEffect(() => {
    if (!isActive) return;
    registerLocalCallHost(true);
    return () => registerLocalCallHost(false);
  }, [isActive, registerLocalCallHost]);
}

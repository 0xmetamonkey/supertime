'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

export interface PartnerMeta {
  isCreator: boolean;
  plan?: string;
  username: string;
  creatorEmail: string;
  videoRate: number;
  showPrice?: boolean;
  activity?: string;
  location?: string;
  profileImage?: string;
  displayName: string;
}

export interface MatchedEvent {
  roomId: string;
  partnerId: string;
  role: 'initiator' | 'receiver';
  mode?: 'video' | 'audio';
  partnerMeta?: PartnerMeta;
}

export interface SignalEvent {
  type: 'offer' | 'answer' | 'candidate' | 'screen_share' | 'credit_transfer';
  data: any;
  fromSocketId: string;
}

export type RecordConsentAction = 'request' | 'cancel' | 'accept' | 'decline' | 'started' | 'stopped';

interface UseRouletteSocketProps {
  serverUrl?: string;
  peerId: string;
  onMatched?: (match: MatchedEvent) => void;
  onSignal?: (signal: SignalEvent) => void;
  onPeerSkipped?: () => void;
  onPeerLeft?: () => void;
  onPeerRequestedTime?: (payload: { cost: number; seconds: number; unlimited?: boolean }) => void;
  onTimeExtended?: (payload: { addedSeconds: number; unlimited?: boolean; cost?: number; isPayer?: boolean }) => void;
  onReaction?: (payload: { emoji: string }) => void;
  onChatMessage?: (payload: { id: string; text: string; ts: number }) => void;
  onPartnerActivity?: (payload: { activity: string }) => void;
  onPartnerLocation?: (payload: { location: string }) => void;
  onRecordConsent?: (payload: { action: RecordConsentAction }) => void;
  onQueued?: (payload: { queueLength: number }) => void;
  onWaitingForPeer?: (payload: { roomId: string }) => void;
  onRoomFull?: (payload: { roomId: string }) => void;
}

export function useRouletteSocket({
  serverUrl,
  peerId,
  onMatched,
  onSignal,
  onPeerSkipped,
  onPeerLeft,
  onPeerRequestedTime,
  onTimeExtended,
  onReaction,
  onChatMessage,
  onPartnerActivity,
  onPartnerLocation,
  onRecordConsent,
  onQueued,
  onWaitingForPeer,
  onRoomFull,
}: UseRouletteSocketProps) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  // 'reconnecting' is the state that used to be invisible: the socket gave up
  // after 10 attempts, the UI still said "searching", and no match ever came.
  const [status, setStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'offline'>('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Replay state. The server drops queue/room membership with the socket, so a
  // phone that briefly loses Wi-Fi (or is backgrounded) must re-announce itself
  // rather than sit in a room nobody knows about.
  const activeRoomRef = useRef<{ roomId: string; mode: 'video' | 'audio'; meta?: Partial<PartnerMeta> } | null>(null);
  const pendingJoinRef = useRef<{ recentPeers: string[]; meta?: Partial<PartnerMeta>; mode: 'video' | 'audio'; preferPeerId?: string } | null>(null);
  const everConnectedRef = useRef(false);

  // Fetch real-time online pool metrics immediately on mount
  useEffect(() => {
    fetch('/api/roulette/online')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data?.count === 'number' && !socketRef.current?.connected) {
          setOnlineCount(data.count);
        }
      })
      .catch(() => {});
  }, []);

  // Store callbacks in refs to avoid reconnection cycles
  const callbacksRef = useRef({
    onMatched,
    onSignal,
    onPeerSkipped,
    onPeerLeft,
    onPeerRequestedTime,
    onTimeExtended,
    onReaction,
    onChatMessage,
    onPartnerActivity,
    onPartnerLocation,
    onRecordConsent,
    onQueued,
    onWaitingForPeer,
    onRoomFull,
  });

  useEffect(() => {
    callbacksRef.current = {
      onMatched,
      onSignal,
      onPeerSkipped,
      onPeerLeft,
      onPeerRequestedTime,
      onTimeExtended,
      onReaction,
      onChatMessage,
      onPartnerActivity,
      onPartnerLocation,
      onRecordConsent,
      onQueued,
      onWaitingForPeer,
      onRoomFull,
    };
  }, [
    onMatched,
    onSignal,
    onPeerSkipped,
    onPeerLeft,
    onPeerRequestedTime,
    onTimeExtended,
    onReaction,
    onChatMessage,
    onPartnerActivity,
    onPartnerLocation,
    onRecordConsent,
    onQueued,
    onWaitingForPeer,
    onRoomFull,
  ]);

  // Determine socket endpoint
  const getSocketUrl = useCallback(() => {
    if (serverUrl) return serverUrl;
    if (process.env.NEXT_PUBLIC_ROULETTE_SOCKET_URL) {
      return process.env.NEXT_PUBLIC_ROULETTE_SOCKET_URL;
    }
    if (typeof window !== 'undefined') {
      const { hostname, origin } = window.location;
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.startsWith('192.168.') ||
        hostname.startsWith('10.') ||
        hostname.endsWith('.local')
      ) {
        return `http://${hostname}:3001`;
      }
      return 'https://roulette-signaling-production.up.railway.app';
    }
    return process.env.NODE_ENV === 'production'
      ? 'https://roulette-signaling-production.up.railway.app'
      : 'http://localhost:3001';
  }, [serverUrl]);

  useEffect(() => {
    const targetUrl = getSocketUrl();
    console.log('[Roulette Socket] Connecting to:', targetUrl);

    const socket = io(targetUrl, {
      // Websocket first: the offer / answer / candidate exchange is the
      // critical path for a fast connection, and starting on HTTP polling
      // means every signaling message pays an extra round trip until the
      // upgrade completes. `tryAllTransports` keeps polling as a fallback.
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      extraHeaders: {
        'ngrok-skip-browser-warning': 'true',
      },
      // Retries used to stop at 10. On a phone that means: lock the screen for
      // half a minute, come back, and the pool is unreachable until reload.
      // Socket.IO reconnects forever with exponential backoff, capped here so
      // the server is not hammered when it is genuinely down.
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 700,
      reconnectionDelayMax: 8000,
      randomizationFactor: 0.4,
      timeout: 10000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[Roulette Socket] Connected. Socket ID:', socket.id);
      const isResume = everConnectedRef.current;
      everConnectedRef.current = true;
      setIsConnected(true);
      setStatus('connected');
      setConnectionError(null);

      // Re-announce after a drop: room first (an in-progress call matters more
      // than the queue), then a queued search that never got a match.
      if (isResume) {
        const room = activeRoomRef.current;
        if (room) {
          console.log('[Roulette Socket] Re-joining room after reconnect:', room.roomId);
          socket.emit('join_room', { roomId: room.roomId, peerId, mode: room.mode, ...room.meta });
        } else if (pendingJoinRef.current) {
          const q = pendingJoinRef.current;
          console.log('[Roulette Socket] Re-joining queue after reconnect');
          socket.emit('join_queue', {
            peerId,
            recentPeers: q.recentPeers,
            mode: q.mode,
            ...(q.preferPeerId ? { preferPeerId: q.preferPeerId } : {}),
            ...q.meta,
          });
        }
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[Roulette Socket] Disconnected:', reason);
      setIsConnected(false);
      // "io client disconnect" / "ping timeout" are transient; a namespace
      // disconnect means the server rejected us. Either way the room state is
      // kept so the reconnect handler can restore it.
      setStatus(reason === 'io client disconnect' ? 'offline' : 'reconnecting');
    });

    socket.on('connect_error', (err) => {
      console.warn('[Roulette Socket] Connection error:', err.message);
      setIsConnected(false);
      setStatus(everConnectedRef.current ? 'reconnecting' : 'connecting');
      setConnectionError(
        everConnectedRef.current
          ? 'Lost the matchmaking server. Reconnecting…'
          : 'Cannot reach the matchmaking server right now.'
      );
    });

    socket.io.on('reconnect_attempt', () => setStatus('reconnecting'));

    socket.on('matched', (data: MatchedEvent) => {
      console.log('[Roulette Socket] Matched event:', data);
      pendingJoinRef.current = null;
      activeRoomRef.current = { roomId: data.roomId, mode: data.mode ?? 'video' };
      setActiveRoomId(data.roomId);
      callbacksRef.current.onMatched?.(data);
    });

    socket.on('queued', (data: { queueLength: number }) => {
      callbacksRef.current.onQueued?.(data);
    });

    socket.on('signal', (data: SignalEvent) => {
      callbacksRef.current.onSignal?.(data);
    });

    socket.on('peer_skipped', () => {
      console.log('[Roulette Socket] Peer skipped');
      activeRoomRef.current = null;
      setActiveRoomId(null);
      callbacksRef.current.onPeerSkipped?.();
    });

    socket.on('peer_left', () => {
      console.log('[Roulette Socket] Peer left');
      activeRoomRef.current = null;
      setActiveRoomId(null);
      callbacksRef.current.onPeerLeft?.();
    });

    socket.on('peer_requested_time', (payload: { cost?: number; seconds?: number; unlimited?: boolean } = {}) => {
      callbacksRef.current.onPeerRequestedTime?.({
        cost: payload.cost || 0,
        seconds: payload.seconds || 30,
        unlimited: !!payload.unlimited,
      });
    });

    socket.on('time_extended', (data: { addedSeconds: number; unlimited?: boolean; cost?: number; payerSocketId?: string }) => {
      const isPayer =
        data.payerSocketId === 'mutual' ||
        (!!data.payerSocketId && data.payerSocketId === socket.id);
      callbacksRef.current.onTimeExtended?.({
        addedSeconds: data.addedSeconds,
        unlimited: !!data.unlimited,
        cost: data.cost,
        isPayer,
      });
    });

    socket.on('reaction', (data: { emoji: string }) => {
      callbacksRef.current.onReaction?.(data);
    });

    socket.on('chat_message', (data: { id: string; text: string; ts: number }) => {
      callbacksRef.current.onChatMessage?.(data);
    });

    socket.on('partner_activity', (data: { activity: string }) => {
      callbacksRef.current.onPartnerActivity?.(data);
    });

    socket.on('partner_location', (data: { location: string }) => {
      callbacksRef.current.onPartnerLocation?.(data);
    });

    socket.on('record_consent', (data: { action: RecordConsentAction }) => {
      callbacksRef.current.onRecordConsent?.(data);
    });

    socket.on('waiting_for_peer', (data: { roomId: string }) => {
      callbacksRef.current.onWaitingForPeer?.(data);
    });

    socket.on('room_full', (data: { roomId: string }) => {
      callbacksRef.current.onRoomFull?.(data);
    });

    socket.on('online_count', (data: { count: number }) => {
      if (typeof data?.count === 'number') {
        setOnlineCount(Math.max(1, data.count));
      }
    });

    return () => {
      console.log('[Roulette Socket] Disconnecting socket...');
      pendingJoinRef.current = null;
      activeRoomRef.current = null;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [getSocketUrl]);

  // Manual "try again" for the UI: Socket.IO backs off on its own, but a user
  // who just fixed their network expects the retry to be instant.
  const reconnectNow = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    if (socket.connected) return;
    socket.io.reconnection(true);
    socket.connect();
    setStatus('connecting');
  }, []);

  const joinQueue = useCallback((recentPeers: string[] = [], meta?: Partial<PartnerMeta>, mode: 'video' | 'audio' = 'video', preferPeerId?: string) => {
    // Remember the intent even when the socket is down: joining used to be a
    // silent no-op here, which is what "I pressed start and nothing happened"
    // actually was. The connect handler replays it as soon as we are back.
    pendingJoinRef.current = { recentPeers, meta, mode, preferPeerId };
    if (!socketRef.current || !socketRef.current.connected) {
      console.warn('[Roulette Socket] Cannot join queue: socket not connected (queued for reconnect)');
      setStatus((prev) => (prev === 'connected' ? 'reconnecting' : prev));
      socketRef.current?.connect();
      return false;
    }
    console.log('[Roulette Socket] Emitting join_queue with peerId:', peerId, 'mode:', mode);
    socketRef.current.emit('join_queue', {
      peerId,
      recentPeers,
      mode,
      ...(preferPeerId ? { preferPeerId } : {}),
      ...meta,
    });
    return true;
  }, [peerId]);

  const leaveQueue = useCallback(() => {
    pendingJoinRef.current = null;
    if (socketRef.current?.connected) socketRef.current.emit('leave_queue', { peerId });
  }, [peerId]);

  const joinRoom = useCallback((roomId: string, meta?: Partial<PartnerMeta>, mode: 'video' | 'audio' = 'video') => {
    activeRoomRef.current = { roomId, mode, meta };
    if (!socketRef.current || !socketRef.current.connected) {
      console.warn('[Roulette Socket] Cannot join room: socket not connected (will retry on reconnect)');
      socketRef.current?.connect();
      return;
    }
    console.log('[Roulette Socket] Emitting join_room with roomId:', roomId, 'peerId:', peerId);
    setActiveRoomId(roomId);
    socketRef.current.emit('join_room', {
      roomId,
      peerId,
      mode,
      ...meta,
    });
  }, [peerId]);

  const sendSignal = useCallback((roomId: string, type: 'offer' | 'answer' | 'candidate' | 'screen_share' | 'credit_transfer', data: any) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    socketRef.current.emit('signal', { roomId, type, data });
  }, []);

  const skip = useCallback((roomId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    socketRef.current.emit('skip', { roomId: targetRoom });
    activeRoomRef.current = null;
    setActiveRoomId(null);
  }, [activeRoomId]);

  const requestTimeExtension = useCallback((roomId?: string, cost: number = 0, amountSeconds: number = 30, unlimited: boolean = false) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    socketRef.current.emit('request_time_extension', { roomId: targetRoom, cost, amountSeconds, unlimited });
  }, [activeRoomId]);

  const acceptTimeExtension = useCallback((roomId?: string, cost: number = 0, amountSeconds: number = 30, unlimited: boolean = false) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    socketRef.current.emit('accept_time_extension', { roomId: targetRoom, cost, amountSeconds, unlimited });
  }, [activeRoomId]);

  const sendReaction = useCallback((emoji: string, roomId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    socketRef.current.emit('reaction', { roomId: targetRoom, emoji });
  }, [activeRoomId]);

  const sendChatMessage = useCallback((text: string, roomId?: string, id?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    socketRef.current.emit('chat_message', { roomId: targetRoom, text, id, ts: Date.now() });
  }, [activeRoomId]);

  const updateActivity = useCallback((activity: string, roomId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    socketRef.current.emit('activity_update', { roomId: targetRoom, activity });
  }, [activeRoomId]);

  const updateLocation = useCallback((location: string, roomId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId || undefined;
    socketRef.current.emit('location_update', { roomId: targetRoom, location });
  }, [activeRoomId]);

  const sendRecordConsent = useCallback((action: RecordConsentAction, roomId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const targetRoom = roomId || activeRoomId;
    if (!targetRoom) return;
    socketRef.current.emit('record_consent', { roomId: targetRoom, action });
  }, [activeRoomId]);

  return {
    socket: socketRef.current,
    isConnected,
    activeRoomId,
    joinQueue,
    leaveQueue,
    joinRoom,
    sendSignal,
    skip,
    requestTimeExtension,
    acceptTimeExtension,
    sendReaction,
    sendChatMessage,
    updateActivity,
    updateLocation,
    sendRecordConsent,
    onlineCount,
    status,
    connectionError,
    reconnectNow,
  };
}

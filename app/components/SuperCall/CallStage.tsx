'use client';

import React, { useCallback, useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import AgoraRTC, {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
  IAgoraRTCRemoteUser
} from 'agora-rtc-sdk-ng';
import { Mic, MicOff, Video, VideoOff, X, Volume2, Phone, MonitorUp, SlidersHorizontal, PictureInPicture2, WifiOff } from 'lucide-react';
import { playRouteSwitchSound } from '@/app/utils/soundEffects';
import {
  type AudioOutputRoute,
  applyAgoraAudioRoute,
  getDefaultAudioOutputRoute,
  getSavedSpeakerDeviceId,
  notifyNativeAudioRoute,
  notifyNativeBluetoothWarmup,
  notifyNativeCallState,
  saveSpeakerDeviceId,
} from '@/app/utils/audioRouting';
import { motion, AnimatePresence } from 'framer-motion';
import { useAlertDialog } from '../AlertDialog';
import AcousticPresenceFace from './AcousticPresenceFace';
import { SupertimeMark } from '../SupertimeLogo';
import { useAgoraCameraFilter } from '@/app/hooks/useAgoraCameraFilter';
import { useSwipeFilmGesture } from '@/app/hooks/useSwipeFilmGesture';
import { useIdleVisibility } from '@/app/hooks/useIdleVisibility';
import { useCallKeepAlive } from '@/app/hooks/useCallKeepAlive';
import { getCameraFilterPreset, stepCameraFilter } from '@/app/utils/cameraFilters';
import { CameraFilterPopover } from '../CameraFilterStrip';
import CameraMicSettingsButton from '../CameraMicSettingsButton';
import HeroRecorderBar, { type HeroRecorderHandle } from '../landing/HeroRecorderBar';
import RecordingConsentModal, { type RecordingConsentState } from '../RecordingConsentModal';
import WebRTCCallStage from './WebRTCCallStage';

interface CallStageProps {
  channelName: string;
  uid: string | number;
  type: string | null;
  creatorEmail?: string;
  isCreator?: boolean;
  transport?: 'agora' | 'webrtc';
  onDisconnect: () => void;
  onSaveArtifact?: (url: string) => void;
  onPeerJoined?: () => void;
  onPeerLeft?: () => void;
}

export default function CallStage(props: CallStageProps) {
  const searchParams = useSearchParams();
  const activeTransport = props.transport ?? searchParams?.get('transport') ?? 'webrtc';

  if (activeTransport !== 'agora') {
    return <WebRTCCallStage {...props} />;
  }

  return <AgoraCallStage {...props} />;
}

function AgoraCallStage({
  channelName, uid: passedUid, type, isCreator, creatorEmail, onDisconnect, onSaveArtifact, onPeerJoined, onPeerLeft
}: CallStageProps) {
  const [client, setClient] = useState<IAgoraRTCClient | null>(null);
  const { alert: customAlert, AlertDialog } = useAlertDialog();
  const [localTracks, setLocalTracks] = useState<any>(null);
  const [remoteUsers, setRemoteUsers] = useState<IAgoraRTCRemoteUser[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);

  // Agora UID must be a number for some older SDK versions or if we want better compatibility,
  // but string is supported in v4+. We'llHash it if it's a string just in case, or use as is.
  // Agora UID must be a number
  const hashUID = (str: string) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  };

  const uid = typeof passedUid === 'number' ? passedUid : hashUID(passedUid || 'anonymous');
  const [volumes, setVolumes] = useState<Record<string, number>>({});

  // Recording & Consent State
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [consentState, setConsentState] = useState<RecordingConsentState>('idle');
  const [partnerIsRecording, setPartnerIsRecording] = useState(false);
  const [consentStatusMsg, setConsentStatusMsg] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const dataStreamIdRef = useRef<number | null>(null);
  const callRecorderRef = useRef<HeroRecorderHandle | null>(null);
  const callLocalStreamRef = useRef<MediaStream | null>(null);
  const callRemoteStreamRef = useRef<MediaStream | null>(null);
  const callRemoteVideoElRef = useRef<HTMLVideoElement | null>(null);
  const consentTargetRef = useRef<'vault' | 'archive'>('vault');
  const isConsentRequesterRef = useRef(false);
  const consentTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consentToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isProUser, setIsProUser] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPlan = () => {
      fetch('/api/wallet')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data && typeof data.isPro === 'boolean') {
            setIsProUser(data.isPro);
          }
        })
        .catch(() => {});
    };
    loadPlan();
    window.addEventListener('supertime:plan-upgraded', loadPlan);
    return () => {
      active = false;
      window.removeEventListener('supertime:plan-upgraded', loadPlan);
    };
  }, []);

  // Dragging state for PiP
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef({ startX: 0, startY: 0, lastX: 0, lastY: 0 });

  // Chat & Tipping State
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [showTipModal, setShowTipModal] = useState(false);
  const [userBalance, setUserBalance] = useState<number>(0);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const [audioOutputRoute, setAudioOutputRoute] = useState<AudioOutputRoute>(() =>
    getDefaultAudioOutputRoute()
  );
  const audioOutputRouteRef = useRef<AudioOutputRoute>(audioOutputRoute);
  audioOutputRouteRef.current = audioOutputRoute;
  const [audioRouteToast, setAudioRouteToast] = useState<string | null>(null);
  const audioToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Camera, Mic & Speaker device picker state (supports Bluetooth headsets, USB mics, multiple cams)
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [speakerDevices, setSpeakerDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(() => getSavedSpeakerDeviceId());
  const [showDeviceSettings, setShowDeviceSettings] = useState<boolean>(false);
  const [isSwitchingDevice, setIsSwitchingDevice] = useState<boolean>(false);

  const showAudioToast = (label: string) => {
    setAudioRouteToast(label);
    if (audioToastTimerRef.current) clearTimeout(audioToastTimerRef.current);
    audioToastTimerRef.current = setTimeout(() => setAudioRouteToast(null), 2500);
  };

  const toggleSpeaker = async () => {
    const nextRoute: AudioOutputRoute = audioOutputRoute === 'speaker' ? 'earpiece' : 'speaker';
    setAudioOutputRoute(nextRoute);
    audioOutputRouteRef.current = nextRoute;
    playRouteSwitchSound();

    const res = await applyAgoraAudioRoute(
      nextRoute,
      remoteUsers.map((u) => u.audioTrack as any),
      () => AgoraRTC.getPlaybackDevices()
    );
    showAudioToast(res.label);
  };

  // Guard against concurrent connection attempts
  const isConnectingRef = useRef(false);

  const onDragStart = (e: any) => {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    dragRef.current.startX = clientX;
    dragRef.current.startY = clientY;
    dragRef.current.lastX = pos.x;
    dragRef.current.lastY = pos.y;
    setDragging(true);
  };

  const onDragMove = (e: any) => {
    if (!dragging) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const dx = clientX - dragRef.current.startX;
    const dy = clientY - dragRef.current.startY;
    setPos({
      x: dragRef.current.lastX + dx,
      y: dragRef.current.lastY + dy
    });
  };

  const onDragEnd = () => setDragging(false);

  const isVideo = type === 'video';
  const tracksRef = useRef<any[]>([]);
  const remoteStageRef = useRef<HTMLDivElement | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // 'chat' scenario prioritized earpiece on mobile.
    // We create the client with mode 'rtc' for low latency 2-way audio.
    const c = AgoraRTC.createClient({
      mode: 'rtc',
      codec: 'vp8'
    });

    // Explicitly set audio scenario and profile for mobile earpiece prioritization
    try {
      if ((c as any).setAudioScenario) {
        console.log('[AGORA] 🎧 Setting audio scenario to CHAT');
        (c as any).setAudioScenario('chat');
      }

      if ((c as any).setAudioProfile) {
        console.log('[AGORA] 🎧 Setting audio profile to speech_standard');
        (c as any).setAudioProfile('speech_standard');
      }
    } catch (e) {
      console.warn('[AGORA] Audio hint failed:', e);
    }

    setClient(c);
    c.enableAudioVolumeIndicator();

    // Monitor connection health
    const handleStateChange = (curState: string, revState: string, reason?: string) => {
      console.log(`[AGORA] 🌐 State: ${curState}, Reason: ${reason}`);

      if (curState === 'RECONNECTING' || (curState === 'DISCONNECTED' && reason === 'INTERRUPTED')) {
        setIsReconnecting(true);
      } else if (curState === 'CONNECTED') {
        setIsReconnecting(false);
        setErrorMessage(null);
      }

      if (curState === 'FAILED') {
        setErrorMessage(`Connection failed: ${reason || 'Unknown reason'}. Please try reloading.`);
        setIsReconnecting(false);
      }
    };

    c.on('connection-state-change', handleStateChange);

    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      c.off('connection-state-change', handleStateChange);
      c.leave();
    };
  }, []);

  useEffect(() => {
    if (!client) return;
    let active = true;

    // Listeners for remote user events
    const handleUserPublished = async (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
      if (user.uid === uid) return;
      console.log(`[CALL] 📥 Remote user published: ${user.uid} (${mediaType})`);

      // If we were in a grace period, clear it
      if (reconnectTimeoutRef.current) {
        console.log('[CALL] ⚡ Peer re-joined during grace period. Clearing timeout.');
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
        setIsReconnecting(false);
      }

      try {
        await client.subscribe(user, mediaType);
        // ... existing subscription logic ...
        console.log(`[CALL] ✨ Subscribed to ${user.uid} (${mediaType})`);

        // Update state to trigger re-render
        // We use a functional update to ensure we always have the freshest list
        setRemoteUsers(prev => {
          if (!prev.find(u => u.uid === user.uid)) {
            onPeerJoined?.();
            return [...prev, user];
          }
          return [...prev.filter(u => u.uid !== user.uid), user];
        });

        if (mediaType === 'audio' && user.audioTrack) {
          user.audioTrack.play();
          void applyAgoraAudioRoute(
            audioOutputRouteRef.current,
            [user.audioTrack as any],
            () => AgoraRTC.getPlaybackDevices()
          );
        }
      } catch (err) {
        console.error(`[CALL] ❌ Subscription failed for ${user.uid}`, err);
      }
    };

    const handleUserUnpublished = (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
      console.log(`[CALL] 📤 Remote user unpublished: ${user.uid} (${mediaType})`);
      if (mediaType === 'video') {
        setRemoteUsers(prev => [...prev]); // Force refresh to clear video player
      }
    };

    const handleUserLeft = (user: IAgoraRTCRemoteUser) => {
      console.log(`[CALL] 📤 Remote user left: ${user.uid}`);
      setRemoteUsers(prev => {
        const next = prev.filter(u => u.uid !== user.uid);
        if (prev.length > 0 && next.length === 0) {
          onPeerLeft?.();
          callRecorderRef.current?.stopRecording();
          setPartnerIsRecording(false);
          if (consentTimeoutRef.current) {
            clearTimeout(consentTimeoutRef.current);
            consentTimeoutRef.current = null;
          }
          isConsentRequesterRef.current = false;
          setConsentState('idle');
        }
        return next;
      });

      if (!channelName.startsWith('room-')) {
        // GRACE PERIOD: On mobile, network can flicker. Don't DC immediately.
        setIsReconnecting(true);
        console.log('[CALL] 🛡️ Peer left private session. Starting 15s grace period...');

        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);

        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('[CALL] ⏳ Grace period expired. Ending session.');
          onDisconnect();
        }, 15000); // 15 second window to recover
      }
    };

    const handleVolumeIndicator = (result: { uid: string | number; level: number }[]) => {
      const newVols: Record<string, number> = {};
      result.forEach(v => { newVols[v.uid.toString()] = v.level; });
      setVolumes(newVols);
    };

    const handleStreamMessage = (msgUid: string | number, payload: Uint8Array) => {
      try {
        const text = new TextDecoder().decode(payload);
        const msg = JSON.parse(text);
        console.log("[CALL] 📨 Stream message received:", msg);
        if (msg.type === 'REQ_REC') {
          isConsentRequesterRef.current = false;
          setConsentState('pending_approval');
        } else if (msg.type === 'CANCEL_REC') {
          setConsentState((prev) => (prev === 'pending_approval' ? 'idle' : prev));
        } else if (msg.type === 'RES_REC_OK') {
          if (consentTimeoutRef.current) {
            clearTimeout(consentTimeoutRef.current);
            consentTimeoutRef.current = null;
          }
          if (!isConsentRequesterRef.current) return;
          setConsentState('granted');
          if (consentTargetRef.current === 'archive') {
            isConsentRequesterRef.current = false;
            callRecorderRef.current?.startRecording(true);
          }
        } else if (msg.type === 'RES_REC_NO') {
          if (consentTimeoutRef.current) {
            clearTimeout(consentTimeoutRef.current);
            consentTimeoutRef.current = null;
          }
          isConsentRequesterRef.current = false;
          setConsentState('denied');
          setConsentStatusMsg('Peer declined recording — nothing captured');
          if (consentToastTimerRef.current) clearTimeout(consentToastTimerRef.current);
          consentToastTimerRef.current = setTimeout(() => setConsentStatusMsg(null), 2800);
          setTimeout(() => setConsentState((prev) => (prev === 'denied' ? 'idle' : prev)), 2500);
        } else if (msg.type === 'REC_STARTED') {
          setPartnerIsRecording(true);
        } else if (msg.type === 'REC_STOPPED') {
          setPartnerIsRecording(false);
        }
      } catch (e) {
        console.error("Failed to parse stream message", e);
      }
    };

    // Attach listeners
    client.on('user-published', handleUserPublished);
    client.on('user-unpublished', handleUserUnpublished);
    client.on('user-left', handleUserLeft);
    client.on('volume-indicator', handleVolumeIndicator);
    client.on('stream-message', handleStreamMessage);

    const connect = async () => {
      if (isConnectingRef.current) return;
      isConnectingRef.current = true;
      setErrorMessage(null);

      try {
        console.log(`[CALL] 1. Loading token & opening media in parallel for ${channelName}...`);
        const baseAudioConfig: any = { AEC: true, AGC: true, ANS: true };
        const savedMic =
          typeof window !== 'undefined' ? localStorage.getItem('supertime_selected_mic') : null;
        const savedCam =
          typeof window !== 'undefined' ? localStorage.getItem('supertime_selected_cam') : null;

        const tokenPromise = fetch(`/api/agora/token?channelName=${encodeURIComponent(channelName)}&uid=${uid}`)
          .then(async (res) => {
            if (!res.ok) throw new Error(`Token server error: ${res.status}`);
            return res.json();
          });

        const createWithOptionalDevices = async () => {
          const preferredAudioConfig = savedMic
            ? { ...baseAudioConfig, microphoneId: savedMic }
            : baseAudioConfig;
          const preferredVideoConfig = savedCam ? { cameraId: savedCam } : undefined;
          try {
            return isVideo
              ? await AgoraRTC.createMicrophoneAndCameraTracks(preferredAudioConfig, preferredVideoConfig)
              : await Promise.all([AgoraRTC.createMicrophoneAudioTrack(preferredAudioConfig)]);
          } catch (prefErr) {
            if (!savedMic && !savedCam) throw prefErr;
            // Fallback cleanly if previously saved USB/Bluetooth headset was disconnected
            return isVideo
              ? await AgoraRTC.createMicrophoneAndCameraTracks(baseAudioConfig, undefined)
              : await Promise.all([AgoraRTC.createMicrophoneAudioTrack(baseAudioConfig)]);
          }
        };

        const mediaPromise = createWithOptionalDevices().catch((mediaError: any) => {
          console.error("[CALL] Media Access Failed:", mediaError);
          if (mediaError.code === "PERMISSION_DENIED" || mediaError.name === "NotAllowedError") {
            throw new Error("Microphone/Camera access denied. Please allow permissions in your browser settings.");
          }
          if (mediaError.code === "DEVICE_NOT_FOUND" || mediaError.name === "NotFoundError") {
            throw new Error("No Microphone/Camera found. Please check your devices.");
          }
          throw new Error("Could not access media devices: " + (mediaError.message || "Unknown error"));
        });

        const [data, tracks] = await Promise.all([tokenPromise, mediaPromise]);

        if (!data?.token) {
          tracks.forEach((t) => t.close());
          throw new Error("Could not acquire token from server. Refresh?");
        }
        if (!active) {
          tracks.forEach((t) => t.close());
          return;
        }

        setLocalTracks(tracks);
        tracksRef.current = tracks;
        void refreshMediaDevices();

        const joinUid = data.uid;
        console.log(`[CALL] 2. Joining Agora channel ${channelName} (UID: ${joinUid})`);
        await client.join(data.appId, channelName, data.token, joinUid);
        setIsConnected(true);

        try {
          const streamId = (client as any).createDataStream({ ordered: true, reliable: true });
          dataStreamIdRef.current = streamId;
        } catch (streamErr) {
          console.warn("[CALL] Failed to create data stream:", streamErr);
        }

        await client.publish(tracks);
        console.log(`[CALL] ✅ Connected & published local tracks.`);

      } catch (err: any) {
        console.error("[CALL] FATAL ERROR:", err);
        setErrorMessage(err.message || "Unknown Connection Failure");
        if (tracksRef.current) {
          tracksRef.current.forEach(t => t.close());
          tracksRef.current = [];
          setLocalTracks(null);
        }
      } finally {
        isConnectingRef.current = false;
      }
    };

    connect();

    return () => {
      active = false;
      if (tracksRef.current) {
        tracksRef.current.forEach(t => { t.stop(); t.close(); });
        tracksRef.current = [];
      }
      setLocalTracks(null);
      dataStreamIdRef.current = null;
      client.leave();
    };
  }, [client, channelName, passedUid, isVideo]);

  // Chat Polling Logic
  useEffect(() => {
    if (!isConnected) return;
    const fetchMsgs = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`/api/broadcast/chat?channelName=${channelName}`);
        const data = await res.json();
        if (data.messages) setMessages(data.messages);
      } catch (e) { }
    };
    fetchMsgs();
    const interval = setInterval(fetchMsgs, 2000);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchMsgs();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isConnected, channelName]);

  // Fetch Wallet Balance
  useEffect(() => {
    if (!isCreator && isConnected) {
      fetch('/api/wallet').then(res => res.json()).then(data => setUserBalance(data.balance || 0));
    }
  }, [isCreator, isConnected]);

  const sendMessage = async (textOverride?: string, isTip = false, amount = 0) => {
    const text = textOverride || chatInput;
    if (!text && !isTip) return;

    try {
      await fetch('/api/broadcast/chat', {
        method: 'POST',
        body: JSON.stringify({
          channelName,
          text,
          from: isCreator ? 'Creator' : 'Fan',
          isTip,
          tipAmount: amount
        })
      });
      if (!textOverride) setChatInput('');
    } catch (e) { }
  };

  const handleTip = async (amount: number) => {
    if (userBalance < amount) {
      customAlert({
        title: 'Insufficient Credits',
        message: 'Insufficient balance!',
        variant: 'warning',
      });
      return;
    }
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        body: JSON.stringify({ action: 'deduct_split', amount, recipientEmail: creatorEmail })
      });
      const data = await res.json();
      if (data.success) {
        setUserBalance(data.balance);
        sendMessage(`Sent ${amount} Credits!`, true, amount);
        setShowTipModal(false);
      }
    } catch (e) {
      customAlert({
        title: 'Tip Failed',
        message: 'Tip failed. Please try again.',
        variant: 'error',
      });
    }
  };

  // Exponential backoff retry logic
  const handleRetry = async () => {
    if (retryCount >= 3) {
      setErrorMessage('Max retries reached. Please refresh the page.');
      return;
    }

    setIsRetrying(true);
    const delay = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s
    console.log(`[CALL] 🔄 Retrying connection in ${delay}ms (attempt ${retryCount + 1}/3)`);

    await new Promise(resolve => setTimeout(resolve, delay));

    setRetryCount(prev => prev + 1);
    setErrorMessage(null);
    setIsRetrying(false);

    // The useEffect will automatically trigger reconnection when errorMessage becomes null
    window.location.reload();
  };

  const toggleMic = async () => {
    if (!localTracks?.[0]) return;
    const track = localTracks[0];
    const newState = !track.enabled;
    console.log(`[CALL] 🎙️ Toggling Mic: ${newState ? 'ON' : 'OFF'}`);
    await track.setEnabled(newState);
    setLocalTracks([...localTracks]);
  };

  const toggleCam = async () => {
    if (isVideo && localTracks?.[1]) {
      const track = localTracks[1];
      const newState = !track.enabled;
      console.log(`[CALL] 📷 Toggling Cam: ${newState ? 'ON' : 'OFF'}`);
      await track.setEnabled(newState);
      setLocalTracks([...localTracks]);
    }
  };

  const refreshMediaDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vInputs = devices.filter((d) => d.kind === 'videoinput');
      const aInputs = devices.filter((d) => d.kind === 'audioinput');
      const aOutputs = devices.filter((d) => d.kind === 'audiooutput');
      setVideoDevices(vInputs);
      setAudioDevices(aInputs);
      setSpeakerDevices(aOutputs);

      const activeMicId =
        tracksRef.current?.[0]?.getMediaStreamTrack?.()?.getSettings?.()?.deviceId || '';
      const activeCamId =
        tracksRef.current?.[1]?.getMediaStreamTrack?.()?.getSettings?.()?.deviceId || '';

      setSelectedAudioId((prev) => {
        for (const candidate of [activeMicId, prev]) {
          if (candidate && aInputs.some((d) => d.deviceId === candidate)) return candidate;
        }
        return aInputs[0]?.deviceId || '';
      });
      setSelectedVideoId((prev) => {
        for (const candidate of [activeCamId, prev]) {
          if (candidate && vInputs.some((d) => d.deviceId === candidate)) return candidate;
        }
        return vInputs[0]?.deviceId || '';
      });
      setSelectedSpeakerId((prev) => {
        for (const candidate of [prev, getSavedSpeakerDeviceId()]) {
          if (candidate && aOutputs.some((d) => d.deviceId === candidate)) return candidate;
        }
        return aOutputs[0]?.deviceId || '';
      });
    } catch (err) {
      console.warn('[CALL] enumerateDevices failed:', err);
    }
  }, []);

  useEffect(() => {
    void refreshMediaDevices();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) return;
    const onChange = () => {
      void refreshMediaDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', onChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', onChange);
    };
  }, [refreshMediaDevices]);

  const handleSelectAudioDevice = async (deviceId: string) => {
    setSelectedAudioId(deviceId);
    try {
      localStorage.setItem('supertime_selected_mic', deviceId);
    } catch {}
    const micTrack = tracksRef.current?.[0] as (IMicrophoneAudioTrack & { setDevice?: (id: string) => Promise<void> }) | undefined;
    if (!micTrack) return;

    setIsSwitchingDevice(true);
    try {
      if (micTrack.enabled && typeof micTrack.setDevice === 'function') {
        await micTrack.setDevice(deviceId);
      } else if (client) {
        const wasEnabled = micTrack.enabled;
        const nextMic = await AgoraRTC.createMicrophoneAudioTrack({
          AEC: true,
          AGC: true,
          ANS: true,
          microphoneId: deviceId,
        } as any);
        await nextMic.setEnabled(wasEnabled);
        await client.unpublish([micTrack]).catch(() => {});
        try { micTrack.close(); } catch {}
        await client.publish([nextMic]);
        const nextTracks = [...tracksRef.current];
        nextTracks[0] = nextMic;
        tracksRef.current = nextTracks;
        setLocalTracks(nextTracks);
      }
      const matched = audioDevices.find((d) => d.deviceId === deviceId);
      showAudioToast(`Mic: ${matched?.label || 'Updated'}`);
    } catch (err) {
      console.warn('[CALL] Failed to switch microphone:', err);
      showAudioToast('Could not switch mic');
    } finally {
      setIsSwitchingDevice(false);
    }
  };

  const handleSelectVideoDevice = async (deviceId: string) => {
    if (!isVideo) return;
    setSelectedVideoId(deviceId);
    try {
      localStorage.setItem('supertime_selected_cam', deviceId);
    } catch {}
    const camTrack = tracksRef.current?.[1] as (ICameraVideoTrack & { setDevice?: (id: string) => Promise<void> }) | undefined;
    if (!camTrack) return;

    setIsSwitchingDevice(true);
    try {
      if (camTrack.enabled && typeof camTrack.setDevice === 'function') {
        await camTrack.setDevice(deviceId);
      } else if (client) {
        const wasEnabled = camTrack.enabled;
        const nextCam = await AgoraRTC.createCameraVideoTrack({ cameraId: deviceId });
        await nextCam.setEnabled(wasEnabled);
        await client.unpublish([camTrack]).catch(() => {});
        try { camTrack.close(); } catch {}
        await client.publish([nextCam]);
        const nextTracks = [...tracksRef.current];
        nextTracks[1] = nextCam;
        tracksRef.current = nextTracks;
        setLocalTracks(nextTracks);
      }
      const matched = videoDevices.find((d) => d.deviceId === deviceId);
      showAudioToast(`Camera: ${matched?.label || 'Updated'}`);
    } catch (err) {
      console.warn('[CALL] Failed to switch camera:', err);
      showAudioToast('Could not switch camera');
    } finally {
      setIsSwitchingDevice(false);
    }
  };

  const handleSelectSpeakerDevice = async (deviceId: string) => {
    setSelectedSpeakerId(deviceId);
    saveSpeakerDeviceId(deviceId);
    setAudioOutputRoute('speaker');
    audioOutputRouteRef.current = 'speaker';

    const res = await applyAgoraAudioRoute(
      'speaker',
      remoteUsers.map((u) => u.audioTrack as any),
      () => AgoraRTC.getPlaybackDevices(),
      deviceId
    );
    const matched = speakerDevices.find((d) => d.deviceId === deviceId);
    showAudioToast(matched?.label ? `Speaker: ${matched.label}` : res.label);
  };

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const screenTrackRef = useRef<any>(null);
  const originalVideoTrackRef = useRef<any>(null);

  const {
    cameraFilter,
    showFilterMenu,
    setShowFilterMenu,
    filterMenuRef,
    selectCameraFilter,
  } = useAgoraCameraFilter({
    client,
    localTracks,
    setLocalTracks,
    isConnected,
    isBlocked: isScreenSharing,
  });

  const cameraFilterRef = useRef(cameraFilter);
  useEffect(() => {
    cameraFilterRef.current = cameraFilter;
  }, [cameraFilter]);

  const swipeFilmHandlers = useSwipeFilmGesture({
    enabled: isVideo && !isScreenSharing,
    onStep: (dir) => {
      const nextId = stepCameraFilter(cameraFilterRef.current, dir);
      cameraFilterRef.current = nextId;
      selectCameraFilter(nextId);
    },
  });

  const toggleScreenShare = async () => {
    if (!client) return;
    
    if (isScreenSharing) {
      if (screenTrackRef.current) {
        await client.unpublish([screenTrackRef.current]);
        screenTrackRef.current.close();
        screenTrackRef.current = null;
      }
      if (originalVideoTrackRef.current) {
        await client.publish([originalVideoTrackRef.current]);
        setLocalTracks((prev: any) => {
          const newTracks = [...prev];
          newTracks[1] = originalVideoTrackRef.current;
          return newTracks;
        });
        originalVideoTrackRef.current = null;
      }
      setIsScreenSharing(false);
    } else {
      try {
        const screenTrackResult = await AgoraRTC.createScreenVideoTrack({ encoderConfig: "1080p_1" });
        const track = Array.isArray(screenTrackResult) ? screenTrackResult[0] : screenTrackResult;
        
        track.on("track-ended", () => {
          if (screenTrackRef.current) toggleScreenShare();
        });

        screenTrackRef.current = track;
        
        if (localTracks?.[1]) {
          originalVideoTrackRef.current = localTracks[1];
          await client.unpublish([originalVideoTrackRef.current]);
        }
        
        await client.publish([track]);
        
        setLocalTracks((prev: any) => {
          const newTracks = [...prev];
          if (newTracks.length > 1) {
            newTracks[1] = track;
          } else {
            newTracks.push(track);
          }
          return newTracks;
        });
        
        setIsScreenSharing(true);
      } catch (e) {
        console.error("Screen share failed", e);
      }
    }
  };

  const sendSignal = (msg: any): boolean => {
    if (!client) return false;
    try {
      if (dataStreamIdRef.current === null) {
        const streamId = (client as any).createDataStream?.({ ordered: true, reliable: true });
        if (typeof streamId === 'number' || streamId !== undefined) {
          dataStreamIdRef.current = streamId;
        }
      }
      if (dataStreamIdRef.current === null) return false;
      const payload = new TextEncoder().encode(JSON.stringify(msg));
      (client as any).sendStreamMessage(dataStreamIdRef.current, payload);
      return true;
    } catch (e) {
      console.error("Failed to send stream message", e);
      return false;
    }
  };

  useEffect(() => {
    const lTracks: MediaStreamTrack[] = [];
    const localAudio = localTracks?.[0]?.getMediaStreamTrack?.() as MediaStreamTrack | undefined;
    const localVideo = localTracks?.[1]?.getMediaStreamTrack?.() as MediaStreamTrack | undefined;
    if (localAudio) lTracks.push(localAudio);
    if (localVideo) lTracks.push(localVideo);
    callLocalStreamRef.current = lTracks.length > 0 ? new MediaStream(lTracks) : null;

    const rTracks: MediaStreamTrack[] = [];
    const primaryRemote = remoteUsers[0];
    const remoteAudio = primaryRemote?.audioTrack?.getMediaStreamTrack?.() as MediaStreamTrack | undefined;
    const remoteVideo = primaryRemote?.videoTrack?.getMediaStreamTrack?.() as MediaStreamTrack | undefined;
    if (remoteAudio) rTracks.push(remoteAudio);
    if (remoteVideo) rTracks.push(remoteVideo);
    callRemoteStreamRef.current = rTracks.length > 0 ? new MediaStream(rTracks) : null;
    callRemoteVideoElRef.current =
      (remoteStageRef.current?.querySelector('video') as HTMLVideoElement | null) || null;
  }, [localTracks, remoteUsers]);

  useEffect(() => {
    return () => {
      if (consentTimeoutRef.current) clearTimeout(consentTimeoutRef.current);
      if (consentToastTimerRef.current) clearTimeout(consentToastTimerRef.current);
    };
  }, []);

  const requestRecording = (target: 'vault' | 'archive' = 'vault') => {
    if (remoteUsers.length === 0) {
      consentTargetRef.current = target;
      isConsentRequesterRef.current = true;
      if (target === 'archive') {
        callRecorderRef.current?.startRecording(true);
      } else {
        setConsentState('granted');
        void startRecording();
      }
      return;
    }

    if (consentState === 'requesting') return;
    consentTargetRef.current = target;
    isConsentRequesterRef.current = true;
    setConsentStatusMsg(null);
    const sent = sendSignal({ type: 'REQ_REC' });
    if (!sent) {
      isConsentRequesterRef.current = false;
      setConsentStatusMsg('Unable to reach peer for recording consent');
      if (consentToastTimerRef.current) clearTimeout(consentToastTimerRef.current);
      consentToastTimerRef.current = setTimeout(() => setConsentStatusMsg(null), 2800);
      return;
    }

    setConsentState('requesting');
    if (consentTimeoutRef.current) clearTimeout(consentTimeoutRef.current);
    consentTimeoutRef.current = setTimeout(() => {
      isConsentRequesterRef.current = false;
      sendSignal({ type: 'CANCEL_REC' });
      setConsentState('idle');
      setConsentStatusMsg('Peer didn’t respond to recording request');
      if (consentToastTimerRef.current) clearTimeout(consentToastTimerRef.current);
      consentToastTimerRef.current = setTimeout(() => setConsentStatusMsg(null), 2800);
    }, 25000);
  };

  const respondToConsent = (granted: boolean) => {
    isConsentRequesterRef.current = false;
    sendSignal({ type: granted ? 'RES_REC_OK' : 'RES_REC_NO' });
    setConsentState('idle');
  };

  const cancelConsentRequest = () => {
    if (consentTimeoutRef.current) {
      clearTimeout(consentTimeoutRef.current);
      consentTimeoutRef.current = null;
    }
    isConsentRequesterRef.current = false;
    sendSignal({ type: 'CANCEL_REC' });
    setConsentState('idle');
  };

  useEffect(() => {
    if (
      consentState === 'granted' &&
      isConsentRequesterRef.current &&
      consentTargetRef.current === 'vault' &&
      !isRecording &&
      !isUploading &&
      onSaveArtifact
    ) {
      isConsentRequesterRef.current = false;
      void startRecording();
    }
  }, [consentState, isRecording, isUploading, onSaveArtifact]);

  // Recording Logic (Optimized)
  const [recordDuration, setRecordDuration] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const startRecording = async () => {
    try {
      console.log("[REC] ⏺️ Initializing premium recording engine...");
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const destination = audioCtx.createMediaStreamDestination();

      if (localTracks?.[0]) {
        const localSource = audioCtx.createMediaStreamSource(new MediaStream([localTracks[0].getMediaStreamTrack()]));
        localSource.connect(destination);
      }

      remoteUsers.forEach(user => {
        if (user.audioTrack) {
          const remoteSource = audioCtx.createMediaStreamSource(new MediaStream([user.audioTrack.getMediaStreamTrack()]));
          remoteSource.connect(destination);
        }
      });

      const recordedStream = new MediaStream();
      destination.stream.getAudioTracks().forEach(track => recordedStream.addTrack(track));

      const videoTrack = remoteUsers.find(u => u.videoTrack)?.videoTrack?.getMediaStreamTrack() ||
        localTracks?.[1]?.getMediaStreamTrack();

      if (videoTrack) recordedStream.addTrack(videoTrack);

      const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type)) || '';
      const recorder = new MediaRecorder(recordedStream, {
        mimeType,
        videoBitsPerSecond: 2500000
      });

      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        sendSignal({ type: 'REC_STOPPED' });
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        await uploadRecording(blob);
        audioCtx.close();
      };

      recorder.start();
      sendSignal({ type: 'REC_STARTED' });
      setIsRecording(true);
      setRecordDuration(0);
      timerRef.current = setInterval(() => setRecordDuration(d => d + 1), 1000);
    } catch (e) {
      console.error("Recording failed", e);
      sendSignal({ type: 'REC_STOPPED' });
      setConsentState('idle');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setConsentState('idle');
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const uploadRecording = async (blob: Blob) => {
    setIsUploading(true);
    try {
      const filename = `call-${Date.now()}.webm`;
      const res = await fetch(`/api/upload?filename=${filename}`, { method: 'POST', body: blob });
      const data = await res.json();
      if (data.url && onSaveArtifact) {
        onSaveArtifact(data.url);
      }
    } catch (e) { } finally { setIsUploading(false); }
  };

  const formatDuration = (s: number) => {
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const remotePeer = remoteUsers[0];
  const remoteVolume = volumes[remotePeer?.uid?.toString() || ''] || 0;
  const isCallAlive = isConnected || remoteUsers.length > 0;

  useEffect(() => {
    notifyNativeCallState(isCallAlive, isVideo);
    if (isCallAlive) {
      notifyNativeAudioRoute(audioOutputRouteRef.current);
    }
    return () => {
      if (isCallAlive) {
        notifyNativeCallState(false, isVideo);
      }
    };
  }, [isCallAlive, isVideo]);

  const recoverAgoraMediaOnResume = async () => {
    const activeAudioTracks: any[] = [];
    remoteUsers.forEach((user) => {
      const track = user.audioTrack as any;
      if (track) {
        activeAudioTracks.push(track);
        if (!track.isPlaying) {
          try {
            track.play();
          } catch {}
        }
      }
    });
    if (activeAudioTracks.length > 0) {
      void applyAgoraAudioRoute(
        audioOutputRouteRef.current,
        activeAudioTracks,
        () => AgoraRTC.getPlaybackDevices()
      );
    }

    const micTrack = tracksRef.current?.[0];
    const underlyingTrack = micTrack?.getMediaStreamTrack?.() as MediaStreamTrack | undefined;
    if (client && micTrack && underlyingTrack && underlyingTrack.readyState === 'ended') {
      try {
        const wasEnabled = micTrack.enabled;
        const freshMic = await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, AGC: true, ANS: true });
        await freshMic.setEnabled(wasEnabled);
        await client.unpublish([micTrack]).catch(() => {});
        try { micTrack.close(); } catch {}
        await client.publish([freshMic]);
        const nextTracks = [...tracksRef.current];
        nextTracks[0] = freshMic;
        tracksRef.current = nextTracks;
        setLocalTracks(nextTracks);
        console.log('[CALL] 🎙️ Recovered dead microphone track after background switch');
      } catch (err) {
        console.warn('[CALL] Could not recover microphone track on resume:', err);
      }
    }
  };

  const {
    canPiP,
    isPiPActive,
    togglePiP,
  } = useCallKeepAlive({
    active: isConnected || remoteUsers.length > 0,
    title: 'Supertime 1:1 Call',
    subtitle: isVideo ? 'Live Video Call · Supertime' : 'Live Voice Call · Supertime',
    isMuted: !(localTracks?.[0]?.enabled ?? true),
    videoReady: Boolean(isVideo && remotePeer?.videoTrack),
    onToggleMute: () => {
      void toggleMic();
    },
    onHangUp: onDisconnect,
    getPiPVideoElement: () =>
      isVideo ? (remoteStageRef.current?.querySelector('video') as HTMLVideoElement | null) : null,
    onResume: () => {
      void recoverAgoraMediaOnResume();
    },
  });

  const { isIdle: isHudHidden } = useIdleVisibility({
    enabled: Boolean(isVideo && remotePeer && remotePeer.videoTrack),
    timeoutMs: 7000,
    paused: Boolean(
      errorMessage ||
        isReconnecting ||
        showDeviceSettings ||
        showFilterMenu ||
        showChat ||
        showTipModal ||
        dragging ||
        consentState === 'pending_approval' ||
        consentState === 'requesting'
    ),
  });

  const idleHudClass = isHudHidden
    ? 'opacity-0 pointer-events-none [&_*]:pointer-events-none transition-opacity duration-300'
    : 'transition-opacity duration-300';

  return (
    <div className="fixed inset-0 z-[500] h-[100dvh] w-full bg-[#060606] text-white overflow-hidden select-none">
      {/* ERROR OVERLAY - PREVENTS CRASHES BY SHOWING UI INSTEAD */}
      {errorMessage && (
        <div className="absolute inset-0 z-[1000] bg-[#060606]/95 backdrop-blur-2xl flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-300">
          <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mb-6 border border-red-500/25">
            <WifiOff className="w-6 h-6 text-red-400" />
          </div>
          <h3 className="text-white font-semibold text-2xl tracking-tight mb-3">Connection Interrupted</h3>
          <p className="text-zinc-400 mb-8 max-w-md text-sm border-l-2 border-red-500/70 pl-4 text-left bg-white/[0.03] p-4 rounded-r-xl">
            {errorMessage}
          </p>
          <div className="flex flex-col gap-3 w-full max-w-xs">
            <button
              onClick={() => window.location.reload()}
              className="bg-white text-black w-full py-3.5 text-xs font-mono uppercase tracking-[0.18em] rounded-full hover:opacity-90 transition-opacity cursor-pointer"
            >
              Restart Session
            </button>
            <button
              onClick={onDisconnect}
              className="bg-white/[0.06] border border-white/[0.12] text-zinc-200 w-full py-3.5 text-xs font-mono uppercase tracking-[0.18em] rounded-full hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              Exit Call
            </button>
          </div>
        </div>
      )}

      {/* IMMERSIVE FULL-SCREEN STAGE (REMOTE PEER) */}
      <div
        ref={remoteStageRef}
        className="absolute inset-0 z-0 bg-[#060606] flex items-center justify-center touch-pan-y overscroll-x-none select-none"
        {...swipeFilmHandlers}
      >
        {remotePeer ? (
          remotePeer.videoTrack ? (
            <div className="relative w-full h-full">
              <VideoPlayer track={remotePeer.videoTrack} />
              {/* Subtle cinematic edge scrims so controls & status remain legible */}
              <div className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/65 to-transparent transition-opacity duration-300 ${isHudHidden ? 'opacity-0' : 'opacity-100'}`} />
              <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 to-transparent transition-opacity duration-300 ${isHudHidden ? 'opacity-0' : 'opacity-100'}`} />
            </div>
          ) : (
            <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#060606]">
              <AcousticPresenceFace
                volume={remoteVolume}
                status="live"
                label="Live Presence · Voice"
              />
            </div>
          )
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#060606] px-6">
            <AcousticPresenceFace
              volume={0}
              status="awaiting"
              label="Ringing · Waiting to Join"
            />

            {/* Safety Valve for slow connections */}
            {!isConnected && (
              <button
                onClick={onDisconnect}
                className="mt-6 px-5 py-2 bg-white/[0.05] border border-white/[0.10] rounded-full font-mono text-[10px] text-zinc-400 uppercase tracking-[0.2em] hover:bg-white/[0.10] hover:text-white transition-all active:scale-95 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </div>

      {/* TOP-RIGHT OVERLAYS (ARCHIVE + RECORD + DEVICE SETTINGS + LIVE / REC / RECONNECTING) */}
      <div className="absolute top-0 left-0 right-0 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] flex flex-col items-end gap-2 z-[520] pointer-events-none">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {remotePeer && (
            <div className={`px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/[0.10] flex items-center gap-2 ${isHudHidden ? idleHudClass : 'pointer-events-auto transition-opacity duration-300'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-200">
                Live
              </span>
            </div>
          )}
          <div className={`flex items-center gap-1.5 ${showDeviceSettings || consentState === 'requesting' || !isHudHidden ? 'pointer-events-auto opacity-100 transition-opacity duration-300' : idleHudClass}`}>
            <HeroRecorderBar
              ref={callRecorderRef}
              talkMode={isVideo ? 'video' : 'audio'}
              cameraActive={Boolean(isVideo && localTracks?.[1]?.enabled)}
              cameraStreamRef={callLocalStreamRef}
              remoteStreamRef={callRemoteStreamRef}
              remoteVideoElementRef={callRemoteVideoElRef}
              selectedAudioId={selectedAudioId}
              activeFilterLabel={getCameraFilterPreset(cameraFilter).label}
              activeFilterPreset={getCameraFilterPreset(cameraFilter)}
              isPro={isProUser}
              isInActiveCall={remoteUsers.length > 0}
              consentWaiting={consentState === 'requesting'}
              onRequestConsentRecording={() => requestRecording('archive')}
              onRecordingStateChange={(rec) => sendSignal({ type: rec ? 'REC_STARTED' : 'REC_STOPPED' })}
            />
            <CameraMicSettingsButton
              mode={isVideo ? 'video' : 'audio'}
              videoDevices={videoDevices}
              audioDevices={audioDevices}
              speakerDevices={speakerDevices}
              selectedVideoId={selectedVideoId}
              selectedAudioId={selectedAudioId}
              selectedSpeakerId={selectedSpeakerId}
              onVideoChange={(id) => void handleSelectVideoDevice(id)}
              onAudioChange={(id) => void handleSelectAudioDevice(id)}
              onSpeakerChange={(id) => void handleSelectSpeakerDevice(id)}
              onMenuOpen={() => {
                notifyNativeBluetoothWarmup();
                void refreshMediaDevices();
              }}
              onMicInteract={() => {
                notifyNativeBluetoothWarmup();
                void refreshMediaDevices();
              }}
              onOpenChange={setShowDeviceSettings}
              isSwitchingDevice={isSwitchingDevice}
              buttonSizeClass="w-9 h-9"
            />
          </div>
        </div>
        {isRecording && (
          <div className="pointer-events-auto bg-red-600/90 backdrop-blur-md px-3 py-1 rounded-full border border-white/20 flex items-center gap-2 shadow-xl">
            <div className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            <span className="text-white font-mono text-[10px] uppercase tracking-[0.18em] whitespace-nowrap">
              REC · {formatDuration(recordDuration)}
            </span>
          </div>
        )}
        {isReconnecting && (
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="bg-[#0F0F12]/90 backdrop-blur-xl text-amber-300 px-3.5 py-1.5 rounded-full border border-amber-400/30 flex items-center gap-2.5 shadow-xl">
              <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                Reconnecting
              </span>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="bg-white/[0.08] border border-white/[0.14] text-white font-mono text-[9px] uppercase tracking-[0.18em] px-3.5 py-1.5 rounded-full hover:bg-white/[0.14] cursor-pointer"
            >
              Recover
            </button>
          </div>
        )}
      </div>

      {/* DRAGGABLE SELF VIEW (OBSIDIAN SQUIRCLE) */}
      {isVideo && localTracks?.[1] && (
        <div
          onMouseDown={onDragStart}
          onMouseMove={onDragMove}
          onMouseUp={onDragEnd}
          onTouchStart={onDragStart}
          onTouchMove={onDragMove}
          onTouchEnd={onDragEnd}
          style={{
            transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
            transition: dragging ? 'none' : 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
          className="absolute bottom-28 right-5 md:bottom-32 md:right-8 w-28 h-40 md:w-32 md:h-44 bg-[#0B0B0D]/80 backdrop-blur-2xl border border-white/[0.16] rounded-[1.75rem] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.7)] z-20 cursor-move touch-none group"
        >
          {localTracks[1].enabled ? (
            <VideoPlayer track={localTracks[1]} />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#0C0C0E]">
              <SupertimeMark size={30} className="text-zinc-500" />
            </div>
          )}
          <div className={`absolute top-2.5 left-1/2 -translate-x-1/2 w-7 h-1 bg-white/20 rounded-full transition-opacity duration-300 ${isHudHidden ? 'opacity-0' : 'opacity-100'}`} />
          {localTracks?.[0] && !localTracks[0].enabled && (
            <div className={`absolute bottom-2.5 left-2.5 w-6 h-6 rounded-full bg-black/70 border border-white/15 flex items-center justify-center transition-opacity duration-300 ${isHudHidden ? 'opacity-0' : 'opacity-100'}`}>
              <MicOff className="w-3 h-3 text-red-400" />
            </div>
          )}
        </div>
      )}

      {/* MINIMALIST OBSIDIAN GLASS DOCK */}
      <div className={`absolute bottom-0 left-0 right-0 flex flex-col items-center z-30 pointer-events-none px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] ${idleHudClass}`}>
        <AnimatePresence>
          {audioRouteToast && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.95 }}
              transition={{ duration: 0.16 }}
              className="mb-3 px-3.5 py-1.5 rounded-full bg-[#0C0C0E]/90 backdrop-blur-xl border border-white/15 text-[11px] font-medium text-white shadow-xl"
            >
              {audioRouteToast}
            </motion.div>
          )}
        </AnimatePresence>
        {isVideo && showFilterMenu && (
          <div ref={filterMenuRef} className="mb-3 pointer-events-auto">
            <CameraFilterPopover
              value={cameraFilter}
              onChange={selectCameraFilter}
            />
          </div>
        )}
        <div className="flex items-center gap-2 sm:gap-2.5 p-1.5 sm:p-2 bg-[#0C0C0E]/80 backdrop-blur-2xl border border-white/[0.12] rounded-full shadow-[0_24px_60px_rgba(0,0,0,0.85)] pointer-events-auto max-w-full overflow-x-auto no-scrollbar">
          <button
            onClick={toggleMic}
            aria-label={localTracks?.[0]?.enabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer ${
              localTracks?.[0]?.enabled
                ? 'bg-white/[0.06] border-white/[0.10] text-white/85 hover:bg-white/[0.12]'
                : 'bg-red-500/20 border-red-500/40 text-red-400'
            }`}
          >
            {localTracks?.[0]?.enabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </button>

          {isVideo && (
            <>
              <button
                onClick={toggleCam}
                aria-label={localTracks?.[1]?.enabled && !isScreenSharing ? 'Turn camera off' : 'Turn camera on'}
                className={`flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer ${
                  localTracks?.[1]?.enabled && !isScreenSharing
                    ? 'bg-white/[0.06] border-white/[0.10] text-white/85 hover:bg-white/[0.12]'
                    : 'bg-red-500/20 border-red-500/40 text-red-400'
                }`}
              >
                {localTracks?.[1]?.enabled && !isScreenSharing ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              <button
                onClick={toggleScreenShare}
                aria-label="Share screen"
                className={`flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer ${
                  isScreenSharing
                    ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#10B981]'
                    : 'bg-white/[0.06] border-white/[0.10] text-white/85 hover:bg-white/[0.12]'
                }`}
              >
                <MonitorUp className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setShowFilterMenu((prev) => !prev)}
                disabled={isScreenSharing}
                aria-label={`Film Look: ${getCameraFilterPreset(cameraFilter).label}`}
                title={`Film Look: ${getCameraFilterPreset(cameraFilter).label}`}
                className={`relative flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer disabled:opacity-40 ${
                  cameraFilter !== 'natural' || showFilterMenu
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.06] border-white/[0.10] text-white/85 hover:bg-white/[0.12]'
                }`}
              >
                <SlidersHorizontal className="w-5 h-5" />
                {cameraFilter !== 'natural' && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 border border-black" />
                )}
              </button>
            </>
          )}

          {canPiP && (isVideo ? Boolean(remotePeer?.videoTrack) : Boolean(remotePeer)) && (
            <button
              type="button"
              onClick={() => void togglePiP()}
              aria-pressed={isPiPActive}
              aria-label="Pop out mini call window"
              title={isPiPActive ? 'Exit Floating Mini Window' : 'Pop Out Mini Window'}
              className={`flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer ${
                isPiPActive
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.06] border-white/[0.10] text-white/85 hover:bg-white/[0.12]'
              }`}
            >
              <PictureInPicture2 className="w-5 h-5" />
            </button>
          )}

          <button
            onClick={toggleSpeaker}
            aria-pressed={audioOutputRoute === 'speaker'}
            className={`flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer ${
              audioOutputRoute === 'speaker'
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.06] border-white/[0.10] text-white/85 hover:bg-white/[0.12]'
            }`}
            title={audioOutputRoute === 'speaker' ? 'Loudspeaker On (Tap for Earpiece)' : 'Earpiece Active (Tap for Loudspeaker)'}
          >
            {audioOutputRoute === 'earpiece' ? (
              <Phone className="w-5 h-5" />
            ) : (
              <Volume2 className="w-5 h-5" />
            )}
          </button>

          <button
            onClick={() => (isRecording ? stopRecording() : requestRecording('vault'))}
            disabled={isUploading || consentState === 'requesting'}
            aria-label="Record call"
            className={`flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all border cursor-pointer ${
              isRecording
                ? 'bg-red-500/20 border-red-500/50 scale-105'
                : 'bg-white/[0.06] border-white/[0.10] hover:bg-white/[0.12]'
            }`}
          >
            {isUploading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <div className={`w-3 h-3 rounded-full transition-all duration-300 ${isRecording ? 'bg-red-500 animate-pulse shadow-[0_0_12px_#ef4444]' : 'bg-red-500/80'}`} />
            )}
          </button>

          <button
            onClick={onDisconnect}
            aria-label="End call"
            className="flex-shrink-0 w-13 h-11 sm:w-14 sm:h-12 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-500 transition-all active:scale-95 shadow-[0_0_24px_rgba(220,38,38,0.45)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* SHARED RECORDING CONSENT FLOW */}
      <RecordingConsentModal
        consentState={consentState}
        partnerName={isCreator ? 'Caller' : 'Host'}
        callMode={isVideo ? 'video' : 'audio'}
        partnerIsRecording={partnerIsRecording}
        statusMessage={consentStatusMsg}
        onAccept={() => respondToConsent(true)}
        onDecline={() => respondToConsent(false)}
        onCancelRequest={cancelConsentRequest}
      />

      <style jsx global>{`
        video { object-fit: cover !important; width: 100% !important; height: 100% !important; }
      `}</style>
      {AlertDialog}
    </div>
  );
}

// Optimized Video Component
const VideoPlayer = React.memo(({ track }: { track: any }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!track || !ref.current) return;
    track.play(ref.current);
    return () => { track.stop(); };
  }, [track]);
  return <div ref={ref} className="w-full h-full" />;
});
VideoPlayer.displayName = 'VideoPlayer';

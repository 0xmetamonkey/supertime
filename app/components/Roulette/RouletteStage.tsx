'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  FastForward,
  SkipBack,
  Lock,
  Clock,
  SwitchCamera,
  X,
  Loader2,
  Volume2,
  Phone,
  Coins,
  CreditCard,
  Plus,
  Check,
  ChevronDown,
  MessageCircle,
  Send,
  Infinity as InfinityIcon,
  PictureInPicture2,
  MonitorPlay,
  AudioLines,
  MapPin,
  Link2,
} from 'lucide-react';
import {
  CameraEffectToggles,
  attachHandSwipeDetector,
  getCameraFilterPreset,
  persistCameraEffectToggle,
  persistCameraFilter,
  readCameraEffectToggles,
  stepCameraFilter,
} from '@/app/utils/cameraFilters';
import {
  getFaceMaskPreset,
  persistFaceMask,
  stepFaceMask,
} from '@/app/utils/faceMaskRenderer';
import { useSwipeFilmGesture } from '@/app/hooks/useSwipeFilmGesture';
import { useIdleVisibility } from '@/app/hooks/useIdleVisibility';
import { useCallKeepAlive } from '@/app/hooks/useCallKeepAlive';
import CameraMicSettingsButton from '@/app/components/CameraMicSettingsButton';
import HeroRecorderBar, { type HeroRecorderHandle } from '@/app/components/landing/HeroRecorderBar';
import RecordingConsentModal, { type RecordingConsentState } from '@/app/components/RecordingConsentModal';
import Link from 'next/link';
import { VoiceAvatar } from './AudioMeter';
import {
  ScreenShareButton,
  LocalScreenSharePill,
  PartnerScreenSharePill,
  ScreenShareErrorToast,
} from './ScreenSharePanel';
import MediaCapabilityNotice from '@/app/components/MediaCapabilityNotice';
import UpgradeModal from '@/app/components/UpgradeModal';
import { SupertimeMark } from '@/app/components/SupertimeLogo';
import { useWebRTC } from '@/app/hooks/useWebRTC';
import { useRouletteSocket, MatchedEvent, SignalEvent, PartnerMeta, RecordConsentAction } from '@/app/hooks/useRouletteSocket';
import { playTimeRequestSound, playTimeExtendedSound, playRouteSwitchSound } from '@/app/utils/soundEffects';
import {
  type AudioOutputRoute,
  applyHtmlMediaAudioRoute,
  getDefaultAudioOutputRoute,
  getSavedSpeakerDeviceId,
  notifyNativeAudioRoute,
  notifyNativeBluetoothWarmup,
  notifyNativeCallState,
  saveSpeakerDeviceId,
} from '@/app/utils/audioRouting';

interface RouletteStageProps {
  onClose?: () => void;
  defaultTimerDuration?: number;
  initialLocalStream?: MediaStream | null;
  initialMode?: 'video' | 'audio';
  /** Camera the user selected before entering (landing page / lobby). */
  preferredCameraId?: string;
  /** Microphone the user selected before entering (landing page / lobby). */
  preferredMicId?: string;
  /** Optional private room id to bypass random matchmaking and connect directly via WebRTC P2P. */
  directRoomId?: string;
  initialUserMeta?: {
    isCreator?: boolean;
    isPro?: boolean;
    plan?: string;
    username?: string;
    creatorEmail?: string;
    videoRate?: number;
    displayName?: string;
    profileImage?: string;
  };
}

const DEFAULT_DURATION = 30; // 30 seconds default countdown

const TIME_EXTENSION_TIERS = [
  { seconds: 30, label: '+30s' },
  { seconds: 60, label: '+1m' },
  { seconds: 120, label: '+2m' },
  { seconds: 300, label: '+5m' },
  { seconds: 900, label: '+15m' },
  { seconds: 1800, label: '+30m' },
] as const;

const ACTIVITY_PRESETS = [
  'Prompting',
  'Streaming',
  'Sitting',
  'Laying',
  'Crying',
  'Frying',
  'Smoking',
  'Joking',
  'Singing',
  'Talking',
  'Designing',
  'Building',
  'Sleeping',
  'Eating',
  'Creating',
  'Procreating',
  'Walking',
  'Traveling',
  'Flying',
  'Saving',
  'Gardening',
  'Playing',
  'Slaying',
] as const;

interface ChatMessage {
  id: string;
  sender: 'me' | 'partner';
  text: string;
  ts: number;
}

function formatExtensionLabel(seconds: number, unlimited?: boolean): string {
  if (unlimited || seconds < 0) return 'Open (∞)';
  if (seconds >= 60 && seconds % 60 === 0) {
    return `+${seconds / 60}m`;
  }
  if (seconds > 60) {
    const mins = Math.floor(seconds / 60);
    const rem = seconds % 60;
    return `+${mins}m ${rem}s`;
  }
  return `+${seconds}s`;
}

const SEARCHING_QUOTES = [
  { text: "A stranger is just a friend you haven't met yet.", author: "W.B. Yeats" },
  { text: "The greatest adventures begin with a simple hello.", author: "Spontaneous" },
  { text: "Real connections happen when you least expect them.", author: "Supertime" },
  { text: "30 seconds can spark an idea that lasts a lifetime.", author: "Discovery" },
  { text: "Step out of your comfort zone. Meet the world.", author: "Open Mind" },
  { text: "Be curious, not judgmental. Enjoy the conversation!", author: "Walt Whitman" },
  { text: "Every person you meet knows something you don't.", author: "Bill Nye" },
  { text: "Spontaneity is the spice of human connection.", author: "Unscripted" },
];

const ICEBREAKERS = [
  "What song is currently on repeat for you?",
  "If you could teleport anywhere right now, where to?",
  "What's a talent or hobby people wouldn't guess you have?",
  "Coffee, tea, or water to start your day?",
  "What's the best movie or show you watched this year?",
  "If you had 1 superpower for 24 hours, what would it be?",
  "What's one thing that made you smile today?",
];

export default function RouletteStage({
  onClose,
  defaultTimerDuration = DEFAULT_DURATION,
  initialLocalStream,
  initialMode = 'video',
  preferredCameraId,
  preferredMicId,
  directRoomId,
  initialUserMeta,
}: RouletteStageProps) {
  const [copiedDirectLink, setCopiedDirectLink] = useState(false);
  const [peerId] = useState(() => `peer_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`);
  const [callMode, setCallMode] = useState<'video' | 'audio'>(initialMode);

  // Roulette States
  const [sessionState, setSessionState] = useState<'idle' | 'searching' | 'connecting' | 'connected' | 'skipped'>('idle');
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerMeta, setPartnerMeta] = useState<PartnerMeta | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [role, setRole] = useState<'initiator' | 'receiver' | null>(null);
  const [recentPeers, setRecentPeers] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>(
    initialMode === 'audio' ? 'Initializing microphone...' : 'Initializing camera...'
  );

  // Dynamic Searching Quotes & Quick Partner Info (Zero-Delay HUD)
  const [quoteIndex, setQuoteIndex] = useState<number>(0);
  const [icebreaker, setIcebreaker] = useState<string>('');
  const [showPartnerDossier, setShowPartnerDossier] = useState<boolean>(false);
  const [isRetryingCam, setIsRetryingCam] = useState<boolean>(false);
  const isSkippingRef = useRef<boolean>(false);

  // Wallet & Monetization States
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [lowBalanceAlert, setLowBalanceAlert] = useState<boolean>(false);
  const [extensionMessage, setExtensionMessage] = useState<string>('+30s Added!');

  // Timer & Extension States
  const [timeLeft, setTimeLeft] = useState<number>(defaultTimerDuration);
  const [isUntimed, setIsUntimed] = useState<boolean>(false);
  const [hasRequestedTime, setHasRequestedTime] = useState<boolean>(false);
  const [peerRequestedTime, setPeerRequestedTime] = useState<boolean>(false);
  const [peerRequestMeta, setPeerRequestMeta] = useState<{ cost: number; seconds: number; unlimited?: boolean } | null>(null);
  const [showExtensionAlert, setShowExtensionAlert] = useState<boolean>(false);
  const [showDurationMenu, setShowDurationMenu] = useState<boolean>(false);
  const [customMinutes, setCustomMinutes] = useState<string>('10');
  const [showPrice, setShowPrice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('supertime_show_price') === 'true';
    } catch {
      return false;
    }
  });
  const [autoAcceptTime, setAutoAcceptTime] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('supertime_auto_accept_extensions') === 'true';
    } catch {
      return false;
    }
  });
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didLongPressRef = useRef<boolean>(false);
  const durationMenuRef = useRef<HTMLDivElement | null>(null);
  const autoAcceptRef = useRef<boolean>(autoAcceptTime);
  autoAcceptRef.current = autoAcceptTime;

  // Present "-ing" Activity Status States (including user-saved custom statuses)
  const [activity, setActivity] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Prompting';
    try {
      return localStorage.getItem('supertime_activity') || 'Prompting';
    } catch {
      return 'Prompting';
    }
  });
  const [customActivities, setCustomActivities] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem('supertime_custom_activities');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [partnerActivity, setPartnerActivity] = useState<string | null>(null);
  const [showActivityMenu, setShowActivityMenu] = useState<boolean>(false);
  const [customActivityDraft, setCustomActivityDraft] = useState<string>('');
  const activityMenuRef = useRef<HTMLDivElement | null>(null);
  const [filterToast, setFilterToast] = useState<{ label: string; desc: string; source: 'hand' | 'swipe' | 'pick' } | null>(null);
  const filterToastTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Back / Rewind Participant & Upgrade Gate States
  const previousPartnerRef = useRef<{ peerId: string; displayName: string } | null>(null);
  const [showBackUpgradeModal, setShowBackUpgradeModal] = useState<boolean>(false);
  const [isUpgradeCheckoutOpen, setIsUpgradeCheckoutOpen] = useState<boolean>(false);

  // Live In-Call Chat States
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState<string>('');
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const isChatOpenRef = useRef<boolean>(isChatOpen);
  isChatOpenRef.current = isChatOpen;
  const chatListEndRef = useRef<HTMLDivElement | null>(null);

  // Persistent Recorder + Mutual Consent States
  const recorderRef = useRef<HeroRecorderHandle | null>(null);
  const localStreamMutableRef = useRef<MediaStream | null>(null);
  const remoteStreamMutableRef = useRef<MediaStream | null>(null);
  const [recordConsentState, setRecordConsentState] = useState<RecordingConsentState>('idle');
  const [partnerIsRecording, setPartnerIsRecording] = useState<boolean>(false);
  const [recordConsentStatus, setRecordConsentStatus] = useState<string | null>(null);
  const [isLocalRecordingActive, setIsLocalRecordingActive] = useState<boolean>(false);
  const recordConsentTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordStatusToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Place & Country (Shown by default from edge geo; optional Settings overrides in localStorage)
  const [detectedLocation, setDetectedLocation] = useState<string>('');
  const [hideLocation, setHideLocation] = useState<boolean>(false);
  const [customLocation, setCustomLocation] = useState<string>('');
  const [partnerLocation, setPartnerLocation] = useState<string | null>(null);

  const canHideLocation = Boolean(
    initialUserMeta?.isPro ||
      initialUserMeta?.plan === 'pro' ||
      initialUserMeta?.plan === 'pro_plus' ||
      initialUserMeta?.plan === 'enterprise'
  );
  const canSpoofLocation =
    initialUserMeta?.plan === 'pro_plus' || initialUserMeta?.plan === 'enterprise';

  const effectiveLocation =
    canHideLocation && hideLocation
      ? ''
      : canSpoofLocation && customLocation
      ? customLocation
      : detectedLocation;
  const effectiveLocationRef = useRef<string>(effectiveLocation);
  effectiveLocationRef.current = effectiveLocation;

  // Compact Controls Popout & Desktop Triple-Click Expand States
  const [isControlsPopoutOpen, setIsControlsPopoutOpen] = useState<boolean>(false);
  const [expandDesktopControls, setExpandDesktopControls] = useState<boolean>(false);
  const controlsPopoutRef = useRef<HTMLDivElement | null>(null);
  const controlsTapTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    try {
      if (localStorage.getItem('supertime_controls_expanded') === 'true') {
        setExpandDesktopControls(true);
      }
      if (localStorage.getItem('supertime_hide_location') === 'true') {
        setHideLocation(true);
      }
      const savedLoc = localStorage.getItem('supertime_custom_location');
      if (savedLoc) {
        setCustomLocation(savedLoc);
      }
      const cachedGeo = sessionStorage.getItem('supertime_geo_label');
      if (cachedGeo) {
        setDetectedLocation(cachedGeo);
      }
    } catch {}

    fetch('/api/geo')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.label && typeof data.label === 'string') {
          setDetectedLocation(data.label);
          try {
            sessionStorage.setItem('supertime_geo_label', data.label);
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isControlsPopoutOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (controlsPopoutRef.current && !controlsPopoutRef.current.contains(e.target as Node)) {
        setIsControlsPopoutOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, [isControlsPopoutOpen]);

  const toggleDesktopControlsExpanded = useCallback(() => {
    setIsControlsPopoutOpen(false);
    setExpandDesktopControls((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('supertime_controls_expanded', String(next));
      } catch {}
      return next;
    });
  }, []);

  const handleControlsTriggerClick = useCallback(() => {
    const now = Date.now();
    const recent = [...controlsTapTimestampsRef.current.filter((t) => now - t < 650), now];
    controlsTapTimestampsRef.current = recent;

    if (recent.length >= 3) {
      controlsTapTimestampsRef.current = [];
      toggleDesktopControlsExpanded();
      return;
    }

    setIsControlsPopoutOpen((prev) => !prev);
  }, [toggleDesktopControlsExpanded]);

  const toggleAutoAccept = useCallback(() => {
    setAutoAcceptTime((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('supertime_auto_accept_extensions', String(next));
      } catch {}
      return next;
    });
  }, []);

  const toggleShowPrice = useCallback(() => {
    setShowPrice((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('supertime_show_price', String(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    if (!showDurationMenu && !showActivityMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (showDurationMenu && durationMenuRef.current && !durationMenuRef.current.contains(e.target as Node)) {
        setShowDurationMenu(false);
      }
      if (showActivityMenu && activityMenuRef.current && !activityMenuRef.current.contains(e.target as Node)) {
        setShowActivityMenu(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
    };
  }, [showDurationMenu, showActivityMenu]);

  useEffect(() => {
    if (isChatOpen) {
      setUnreadChatCount(0);
      chatListEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isChatOpen, chatMessages.length]);

  // Floating Reactions
  const [floatingEmojis, setFloatingEmojis] = useState<
    Array<{ id: number; emoji: string; x: number; startY: number; drift: number; scale: number }>
  >([]);

  // Video & Audio element references
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isAudioLocked, setIsAudioLocked] = useState<boolean>(false);
  const [isRemoteVideoPlaying, setIsRemoteVideoPlaying] = useState<boolean>(false);
  const [isPartnerScreenSharing, setIsPartnerScreenSharing] = useState<boolean>(false);
  const [isScreenSpotlight, setIsScreenSpotlight] = useState<boolean>(true);
  const isScreenSharingRef = useRef<boolean>(false);

  // Audio Output Routing (Phone defaults to Earpiece; Laptop/Desktop defaults to Speaker)
  const [audioOutputRoute, setAudioOutputRoute] = useState<AudioOutputRoute>(() =>
    getDefaultAudioOutputRoute()
  );
  const audioOutputRouteRef = useRef<AudioOutputRoute>(audioOutputRoute);
  audioOutputRouteRef.current = audioOutputRoute;
  const [audioOutputToast, setAudioOutputToast] = useState<string | null>(null);
  const audioToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showAudioToast = useCallback((label: string) => {
    setAudioOutputToast(label);
    if (audioToastTimerRef.current) clearTimeout(audioToastTimerRef.current);
    audioToastTimerRef.current = setTimeout(() => setAudioOutputToast(null), 2500);
  }, []);

  const toggleAudioOutput = useCallback(async () => {
    const nextRoute: AudioOutputRoute = audioOutputRoute === 'speaker' ? 'earpiece' : 'speaker';
    setAudioOutputRoute(nextRoute);
    audioOutputRouteRef.current = nextRoute;
    playRouteSwitchSound();

    const res = await applyHtmlMediaAudioRoute(nextRoute, [
      remoteAudioRef.current,
      remoteVideoRef.current,
    ]);
    showAudioToast(res.label);
  }, [audioOutputRoute, showAudioToast]);

  // Fetch & sync user wallet balance cleanly
  const refreshWalletBalance = useCallback(() => {
    fetch('/api/wallet')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.balance === 'number') {
          setWalletBalance(data.balance);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshWalletBalance();
    window.addEventListener('supertime:wallet-updated', refreshWalletBalance);
    return () => window.removeEventListener('supertime:wallet-updated', refreshWalletBalance);
  }, [refreshWalletBalance]);

  // Stable references for async callbacks
  const roomIdRef = useRef<string | null>(null);
  roomIdRef.current = roomId;
  const partnerIdRef = useRef<string | null>(null);
  partnerIdRef.current = partnerId;
  const recentPeersRef = useRef<string[]>([]);
  recentPeersRef.current = recentPeers;
  const partnerMetaRef = useRef<PartnerMeta | null>(null);
  partnerMetaRef.current = partnerMeta;

  // Forward refs for WebRTC methods
  const createOfferRef = useRef<() => Promise<RTCSessionDescriptionInit | null>>(async () => null);
  const handleOfferRef = useRef<(sdp: RTCSessionDescriptionInit) => Promise<RTCSessionDescriptionInit | null>>(async () => null);
  const handleAnswerRef = useRef<(sdp: RTCSessionDescriptionInit) => Promise<void>>(async () => {});
  const handleIceCandidateRef = useRef<(candidate: RTCIceCandidateInit) => Promise<void>>(async () => {});

  // The peer connection is pre-warmed while the user waits for a partner, so
  // ICE candidates are gathered BEFORE the room id exists. They are buffered
  // here and flushed to the partner the moment the match is confirmed.
  const pendingLocalCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const sentLocalCandidatesRef = useRef<Set<string>>(new Set());
  const flushLocalCandidatesRef = useRef<(roomId: string) => void>(() => {});

  // Socket communication hook
  const {
    isConnected: isSocketConnected,
    status: socketStatus,
    connectionError: socketError,
    reconnectNow: socketReconnect,
    joinQueue: socketJoinQueue,
    joinRoom: socketJoinRoom,
    sendSignal: socketSendSignal,
    skip: socketSkip,
    requestTimeExtension: socketRequestTimeExtension,
    acceptTimeExtension: socketAcceptTimeExtension,
    sendReaction: socketSendReaction,
    sendChatMessage: socketSendChatMessage,
    updateActivity: socketUpdateActivity,
    updateLocation: socketUpdateLocation,
    sendRecordConsent: socketSendRecordConsent,
    onlineCount,
  } = useRouletteSocket({
    peerId,
    onMatched: async (match: MatchedEvent) => {
      console.log('[Roulette Stage] Matched with partner:', match.partnerId, 'role:', match.role, 'room:', match.roomId);
      // Stop any unconsented solo lobby take before connecting with a matched peer
      recorderRef.current?.stopRecording();
      if (recordConsentTimeoutRef.current) {
        clearTimeout(recordConsentTimeoutRef.current);
        recordConsentTimeoutRef.current = null;
      }
      setRecordConsentState('idle');
      setPartnerIsRecording(false);

      // Clean up any previous peer connection immediately so new match starts completely fresh.
      // The warm (pre-gathered) connection is kept so the handshake starts instantly.
      cleanupPeerConnection(true);

      // Synchronously set refs immediately so early ICE candidates & signals are never dropped
      roomIdRef.current = match.roomId;
      partnerIdRef.current = match.partnerId;
      partnerMetaRef.current = match.partnerMeta || null;

      // Ship the ICE candidates that were gathered during pre-warming.
      flushLocalCandidatesRef.current(match.roomId);

      setRoomId(match.roomId);
      setPartnerId(match.partnerId);
      setPartnerMeta(match.partnerMeta || null);
      setPartnerActivity(match.partnerMeta?.activity || null);
      setPartnerLocation(match.partnerMeta?.location || null);
      setRole(match.role);
      if (match.mode) {
        setCallMode(match.mode);
      }
      setSessionState('connecting');
      setStatusMessage(match.mode === 'audio' ? 'Matched! Connecting live audio...' : 'Matched! Connecting live video...');
      setTimeLeft(defaultTimerDuration);
      setIsUntimed(false);
      setHasRequestedTime(false);
      setPeerRequestedTime(false);
      setPeerRequestMeta(null);
      setShowDurationMenu(false);
      setIsRemoteVideoPlaying(false);
      setIsPartnerScreenSharing(false);
      setIsScreenSpotlight(true);
      setChatMessages([]);
      setUnreadChatCount(0);

      if (isScreenSharingRef.current) {
        socketSendSignal(match.roomId, 'screen_share', { active: true });
      }

      if (match.role === 'initiator') {
        // No artificial delay: the server has already placed both peers in the
        // room and the peer connection is pre-warmed, so the offer can go out
        // the moment it exists.
        try {
          console.log('[Roulette Stage] Initiator creating WebRTC offer for room:', match.roomId);
          const offer = await createOfferRef.current();
          if (offer && roomIdRef.current === match.roomId) {
            socketSendSignal(match.roomId, 'offer', offer);
            flushLocalCandidatesRef.current(match.roomId);
          }
        } catch (err) {
          console.error('[Roulette Stage] Error creating offer:', err);
        }
      }
    },
    onSignal: async (signal: SignalEvent) => {
      try {
        if (signal.type === 'offer') {
          console.log('[Roulette Stage] Received offer, handling...');
          const answer = await handleOfferRef.current(signal.data);
          if (answer && roomIdRef.current) {
            console.log('[Roulette Stage] Sending answer back...');
            socketSendSignal(roomIdRef.current, 'answer', answer);
            flushLocalCandidatesRef.current(roomIdRef.current);
          }
        } else if (signal.type === 'answer') {
          console.log('[Roulette Stage] Received answer, setting remote description...');
          await handleAnswerRef.current(signal.data);
        } else if (signal.type === 'candidate') {
          if (signal.data) {
            await handleIceCandidateRef.current(signal.data);
          }
        } else if (signal.type === 'screen_share') {
          const active = Boolean(signal.data?.active);
          setIsPartnerScreenSharing(active);
          if (active) setIsScreenSpotlight(true);
        } else if (signal.type === 'credit_transfer') {
          const received = Number(signal.data?.speakerShare) || Number(signal.data?.amount) || 0;
          if (received > 0) {
            setExtensionMessage(`+${received} Credits received`);
            setShowExtensionAlert(true);
            playTimeExtendedSound();
            setTimeout(() => setShowExtensionAlert(false), 3000);
          }
          refreshWalletBalance();
          window.dispatchEvent(new Event('supertime:wallet-updated'));
        }
      } catch (err) {
        console.error('[Roulette Stage] Error handling signal:', signal.type, err);
      }
    },
    onPeerSkipped: () => {
      console.log('[Roulette Stage] Stranger skipped');
      setStatusMessage('Stranger moved on to the next person.');
      triggerSkip(true);
    },
    onPeerLeft: () => {
      console.log('[Roulette Stage] Stranger disconnected');
      setStatusMessage('Stranger disconnected. Finding someone new...');
      triggerSkip(true);
    },
    onPeerRequestedTime: (payload) => {
      console.log('[Roulette Stage] Peer requested time:', payload);
      const unlimited = Boolean(payload.unlimited || payload.seconds === -1);
      const reqSeconds = unlimited ? -1 : payload.seconds || 30;
      const reqCost = payload.cost || 0;

      if (autoAcceptRef.current && roomIdRef.current) {
        setTimeout(() => {
          if (roomIdRef.current) {
            socketAcceptTimeExtension(roomIdRef.current, reqCost, reqSeconds, unlimited);
          }
        }, 120);
        return;
      }

      setPeerRequestMeta({ cost: reqCost, seconds: reqSeconds, unlimited });
      setPeerRequestedTime(true);
      playTimeRequestSound();
      try {
        navigator.vibrate?.([70, 40, 70]);
      } catch {}
    },
    onTimeExtended: (payload) => {
      const unlimited = Boolean(payload.unlimited || payload.addedSeconds === -1);
      const added = payload.addedSeconds || 30;
      const cost = payload.cost || 0;
      const label = formatExtensionLabel(added, unlimited);

      if (unlimited) {
        setIsUntimed(true);
      } else {
        setIsUntimed(false);
        setTimeLeft((prev) => prev + added);
      }

      if (cost > 0) {
        if (payload.isPayer) {
          // Settle payment atomically on the server and ONLY update balances when verified
          setIsProcessingPayment(true);
          fetch('/api/roulette/extend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              creatorEmail: partnerMetaRef.current?.creatorEmail,
              creatorUsername: partnerMetaRef.current?.username,
              amount: cost,
            }),
          })
            .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
            .then(({ ok, data }) => {
              if (ok && data?.success) {
                if (typeof data.newBalance === 'number') {
                  setWalletBalance(data.newBalance);
                } else {
                  refreshWalletBalance();
                }
                window.dispatchEvent(new Event('supertime:wallet-updated'));
                setExtensionMessage(`${label} added · -${cost} Credits`);
                setShowExtensionAlert(true);
                setTimeout(() => setShowExtensionAlert(false), 2600);
                if (roomIdRef.current && data.recipientCredited) {
                  socketSendSignal(roomIdRef.current, 'credit_transfer', {
                    amount: cost,
                    speakerShare: data.speakerShare,
                    kind: 'extend',
                  });
                }
              } else {
                setExtensionMessage(data?.error || 'Credit transfer failed');
                setShowExtensionAlert(true);
                setTimeout(() => setShowExtensionAlert(false), 2800);
                refreshWalletBalance();
              }
            })
            .catch(() => {
              setExtensionMessage('Network error during credit transfer');
              setShowExtensionAlert(true);
              setTimeout(() => setShowExtensionAlert(false), 2800);
              refreshWalletBalance();
            })
            .finally(() => setIsProcessingPayment(false));
          setExtensionMessage(`${label} added · Settling ${cost} Credits...`);
        } else {
          setExtensionMessage(unlimited ? 'Open mode (∞) enabled' : `${label} added`);
        }
      } else {
        setExtensionMessage(unlimited ? 'Open mode (∞) enabled' : `${label} added`);
      }

      setShowExtensionAlert(true);
      setHasRequestedTime(false);
      setPeerRequestedTime(false);
      setPeerRequestMeta(null);
      playTimeExtendedSound();
      setTimeout(() => setShowExtensionAlert(false), 2500);
    },
    onReaction: (payload) => {
      triggerFloatingEmoji(payload.emoji || '🔥');
    },
    onChatMessage: (payload) => {
      setChatMessages((prev) => [
        ...prev.slice(-49),
        { id: payload.id, sender: 'partner', text: payload.text, ts: payload.ts || Date.now() },
      ]);
      if (!isChatOpenRef.current) {
        setUnreadChatCount((c) => c + 1);
      }
    },
    onPartnerActivity: (payload) => {
      setPartnerActivity(payload.activity || null);
    },
    onPartnerLocation: (payload) => {
      setPartnerLocation(payload.location || null);
    },
    onRecordConsent: (payload: { action: RecordConsentAction }) => {
      const clearPendingTimer = () => {
        if (recordConsentTimeoutRef.current) {
          clearTimeout(recordConsentTimeoutRef.current);
          recordConsentTimeoutRef.current = null;
        }
      };
      const showTempStatus = (msg: string) => {
        setRecordConsentStatus(msg);
        if (recordStatusToastTimerRef.current) clearTimeout(recordStatusToastTimerRef.current);
        recordStatusToastTimerRef.current = setTimeout(() => setRecordConsentStatus(null), 2800);
      };

      if (payload.action === 'request') {
        setRecordConsentState('pending_approval');
      } else if (payload.action === 'cancel') {
        setRecordConsentState((prev) => (prev === 'pending_approval' ? 'idle' : prev));
      } else if (payload.action === 'accept') {
        clearPendingTimer();
        setRecordConsentState('granted');
        recorderRef.current?.startRecording(true);
      } else if (payload.action === 'decline') {
        clearPendingTimer();
        setRecordConsentState('denied');
        const name = partnerMetaRef.current?.isCreator
          ? partnerMetaRef.current.displayName || partnerMetaRef.current.username
          : 'Stranger';
        showTempStatus(`${name} declined recording — nothing captured`);
        setTimeout(() => setRecordConsentState((prev) => (prev === 'denied' ? 'idle' : prev)), 2500);
      } else if (payload.action === 'started') {
        setPartnerIsRecording(true);
      } else if (payload.action === 'stopped') {
        setPartnerIsRecording(false);
      }
    },
    onQueued: () => {
      setSessionState('searching');
      setStatusMessage('Searching for someone to talk to...');
    },
  });

  useEffect(() => {
    if (isSocketConnected && (roomId || sessionState === 'searching')) {
      socketUpdateLocation(effectiveLocation, roomId || undefined);
    }
  }, [effectiveLocation, roomId, sessionState, isSocketConnected, socketUpdateLocation]);

  // Ship every ICE candidate that was gathered before the room existed.
  const flushPendingLocalCandidates = useCallback(
    (targetRoomId: string) => {
      const queued = pendingLocalCandidatesRef.current;
      if (queued.length === 0) return;
      pendingLocalCandidatesRef.current = [];
      queued.forEach((payload) => {
        const key = payload.candidate || '';
        if (key) {
          if (sentLocalCandidatesRef.current.has(key)) return;
          sentLocalCandidatesRef.current.add(key);
        }
        socketSendSignal(targetRoomId, 'candidate', payload);
      });
    },
    [socketSendSignal]
  );
  flushLocalCandidatesRef.current = flushPendingLocalCandidates;

  // Hide prices by default; only charge/display if partner is a creator who opted in to showPrice
  const isPriceVisible = Boolean(
    partnerMeta?.isCreator && partnerMeta?.showPrice && (partnerMeta?.videoRate || 0) > 0
  );
  const currentCost = isPriceVisible ? Math.ceil((partnerMeta?.videoRate || 0) / 2) : 0;

  // Initialize WebRTC Hook
  const {
    localStream,
    remoteStream,
    connectionState,
    isAudioMuted,
    isVideoMuted,
    facingMode,
    hasCameraPermission,
    error: rtcError,
    mediaDevices,
    selectedCameraId,
    selectedMicId,
    isSwitchingDevice,
    deviceError,
    cameraFilter,
    setCameraFilter,
    faceMask,
    setFaceMask,
    isScreenSharing,
    canScreenShare,
    screenShareError,
    initLocalStream,
    createOffer,
    handleOffer,
    handleAnswer,
    handleIceCandidate,
    cleanupPeerConnection,
    toggleAudio,
    toggleVideo,
    flipCamera,
    switchDevice,
    prewarmPeerConnection,
    startScreenShare,
    stopScreenShare,
    toggleScreenShare,
    clearScreenShareError,
    recoverMediaOnResume,
  } = useWebRTC({
    initialStream: initialLocalStream,
    mode: callMode,
    preferredCameraId,
    preferredMicId,
    onIceCandidate: (candidate) => {
      const payload = candidate.toJSON
        ? candidate.toJSON()
        : {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
            usernameFragment: candidate.usernameFragment,
          };

      const key = payload.candidate || '';
      if (key && sentLocalCandidatesRef.current.has(key)) return;

      const rid = roomIdRef.current;
      if (rid) {
        if (key) sentLocalCandidatesRef.current.add(key);
        socketSendSignal(rid, 'candidate', payload);
      } else {
        // Gathered before the room existed (pre-warmed connection) — hold it
        // until the partner is known instead of throwing it away.
        pendingLocalCandidatesRef.current.push(payload);
      }
    },
    onConnectionStateChange: (state) => {
      console.log('[Roulette Stage] WebRTC connection state:', state);
      if (state === 'connected') {
        setSessionState('connected');
        setStatusMessage('Connected!');
      } else if (state === 'failed') {
        setStatusMessage('Connection lost. Finding next peer...');
        triggerSkip(false);
      }
    },
  });

  // Keep ref copies up to date
  createOfferRef.current = createOffer;
  handleOfferRef.current = handleOffer;
  handleAnswerRef.current = handleAnswer;
  handleIceCandidateRef.current = handleIceCandidate;
  isScreenSharingRef.current = isScreenSharing;

  // Notify partner whenever local screen sharing toggles inside an active room
  useEffect(() => {
    if (!roomId) return;
    socketSendSignal(roomId, 'screen_share', { active: isScreenSharing });
  }, [isScreenSharing, roomId, socketSendSignal]);

  const [effectToggles, setEffectToggles] = useState<CameraEffectToggles>(() => readCameraEffectToggles());
  const [showDeviceSettings, setShowDeviceSettings] = useState(false);
  const cameraFilterRef = useRef(cameraFilter);
  cameraFilterRef.current = cameraFilter;
  const faceMaskRef = useRef(faceMask);
  faceMaskRef.current = faceMask;

  const toggleEffect = useCallback(
    (key: keyof CameraEffectToggles) => {
      setEffectToggles((prev) => {
        const nextVal = !prev[key];
        persistCameraEffectToggle(key, nextVal);
        if (key === 'videoFilters' && !nextVal) {
          setCameraFilter('natural');
          persistCameraFilter('natural');
        }
        if (key === 'faceGestures' && !nextVal) {
          setFaceMask('none');
          persistFaceMask('none');
        }
        return { ...prev, [key]: nextVal };
      });
    },
    [setCameraFilter, setFaceMask]
  );

  useEffect(() => {
    if (!effectToggles.videoFilters && cameraFilter !== 'natural') {
      setCameraFilter('natural');
    }
    if (!effectToggles.faceGestures && faceMask !== 'none') {
      setFaceMask('none');
    }
  }, [effectToggles.videoFilters, effectToggles.faceGestures, cameraFilter, faceMask, setCameraFilter, setFaceMask]);

  const triggerFilterChange = useCallback(
    (nextId: ReturnType<typeof stepCameraFilter>, source: 'hand' | 'swipe' | 'pick') => {
      if (!effectToggles.videoFilters && nextId !== 'natural') return;
      setCameraFilter(nextId);
      const preset = getCameraFilterPreset(nextId);
      setFilterToast({ label: preset.label, desc: preset.desc, source });
      if (filterToastTimerRef.current) clearTimeout(filterToastTimerRef.current);
      filterToastTimerRef.current = setTimeout(() => setFilterToast(null), 1350);
    },
    [setCameraFilter, effectToggles.videoFilters]
  );

  const triggerMaskChange = useCallback(
    (nextMaskId: ReturnType<typeof stepFaceMask>, source: 'hand' | 'swipe' | 'pick') => {
      if (!effectToggles.faceGestures && nextMaskId !== 'none') return;
      setFaceMask(nextMaskId);
      const preset = getFaceMaskPreset(nextMaskId);
      setFilterToast({ label: preset.label, desc: preset.desc, source });
      if (filterToastTimerRef.current) clearTimeout(filterToastTimerRef.current);
      filterToastTimerRef.current = setTimeout(() => setFilterToast(null), 1350);
    },
    [setFaceMask, effectToggles.faceGestures]
  );

  // Hand-wave swipe detector on local Supertalks video preview
  useEffect(() => {
    if (
      callMode !== 'video' ||
      isVideoMuted ||
      isScreenSharing ||
      !localStream ||
      !effectToggles.handGestures ||
      (!effectToggles.videoFilters && !effectToggles.faceGestures)
    ) {
      return;
    }
    const detector = attachHandSwipeDetector(
      () => localVideoRef.current,
      (dir) => {
        if (!effectToggles.videoFilters) return;
        const nextId = stepCameraFilter(cameraFilterRef.current, dir);
        triggerFilterChange(nextId, 'hand');
      },
      {
        mirrored: facingMode === 'user',
        onVerticalSwipe: (dir) => {
          if (!effectToggles.faceGestures) return;
          const nextMask = stepFaceMask(faceMaskRef.current, dir);
          triggerMaskChange(nextMask, 'hand');
        },
      }
    );
    return () => detector.stop();
  }, [
    callMode,
    isVideoMuted,
    isScreenSharing,
    localStream,
    facingMode,
    effectToggles.handGestures,
    effectToggles.videoFilters,
    effectToggles.faceGestures,
    triggerFilterChange,
    triggerMaskChange,
  ]);

  const swipeFilmHandlers = useSwipeFilmGesture({
    enabled:
      callMode === 'video' &&
      !isScreenSharing &&
      (effectToggles.videoFilters || effectToggles.faceGestures),
    onStep: (dir) => {
      if (!effectToggles.videoFilters) return;
      triggerFilterChange(stepCameraFilter(cameraFilterRef.current, dir), 'swipe');
    },
    onVerticalStep: (dir) => {
      if (!effectToggles.faceGestures) return;
      triggerMaskChange(stepFaceMask(faceMaskRef.current, dir), 'swipe');
    },
  });

  // Device pickers — both parties can switch their camera / microphone at any
  // point during the talk, without dropping the connection.
  const cameraDevices = mediaDevices.filter((d) => d.kind === 'videoinput');
  const micDevices = mediaDevices.filter((d) => d.kind === 'audioinput');
  const speakerDevices = mediaDevices.filter((d) => d.kind === 'audiooutput');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(() => getSavedSpeakerDeviceId());
  const speakerValue = speakerDevices.some((d) => d.deviceId === selectedSpeakerId)
    ? selectedSpeakerId
    : speakerDevices[0]?.deviceId || '';
  const handleSpeakerChange = useCallback(
    async (deviceId: string) => {
      setSelectedSpeakerId(deviceId);
      saveSpeakerDeviceId(deviceId);
      setAudioOutputRoute('speaker');
      audioOutputRouteRef.current = 'speaker';
      const res = await applyHtmlMediaAudioRoute(
        'speaker',
        [remoteAudioRef.current, remoteVideoRef.current],
        deviceId
      );
      const matched = speakerDevices.find((d) => d.deviceId === deviceId);
      showAudioToast(matched?.label ? `Speaker: ${matched.label}` : res.label);
    },
    [speakerDevices, showAudioToast]
  );
  const activeCameraId = localStream?.getVideoTracks()[0]?.getSettings?.().deviceId || '';
  const activeMicId = localStream?.getAudioTracks()[0]?.getSettings?.().deviceId || '';
  const cameraValue = cameraDevices.some((d) => d.deviceId === selectedCameraId)
    ? selectedCameraId
    : cameraDevices.some((d) => d.deviceId === activeCameraId)
    ? activeCameraId
    : cameraDevices[0]?.deviceId || '';
  const micValue = micDevices.some((d) => d.deviceId === selectedMicId)
    ? selectedMicId
    : micDevices.some((d) => d.deviceId === activeMicId)
    ? activeMicId
    : micDevices[0]?.deviceId || '';

  useEffect(() => {
    localStreamMutableRef.current = localStream;
    remoteStreamMutableRef.current = remoteStream;
  }, [localStream, remoteStream]);

  useEffect(() => {
    return () => {
      if (recordConsentTimeoutRef.current) clearTimeout(recordConsentTimeoutRef.current);
      if (recordStatusToastTimerRef.current) clearTimeout(recordStatusToastTimerRef.current);
    };
  }, []);

  const requestMatchRecording = useCallback(() => {
    const activeRoom = roomIdRef.current;
    if (!activeRoom) {
      recorderRef.current?.startRecording(true);
      return;
    }
    if (recordConsentState === 'requesting') return;
    setRecordConsentStatus(null);
    setRecordConsentState('requesting');
    socketSendRecordConsent('request', activeRoom);

    if (recordConsentTimeoutRef.current) clearTimeout(recordConsentTimeoutRef.current);
    recordConsentTimeoutRef.current = setTimeout(() => {
      setRecordConsentState((prev) => {
        if (prev !== 'requesting') return prev;
        socketSendRecordConsent('cancel', roomIdRef.current || undefined);
        const name = partnerMetaRef.current?.isCreator
          ? partnerMetaRef.current.displayName || partnerMetaRef.current.username
          : 'Stranger';
        setRecordConsentStatus(`${name} didn’t respond to recording request`);
        if (recordStatusToastTimerRef.current) clearTimeout(recordStatusToastTimerRef.current);
        recordStatusToastTimerRef.current = setTimeout(() => setRecordConsentStatus(null), 2800);
        return 'idle';
      });
    }, 25000);
  }, [recordConsentState, socketSendRecordConsent]);

  const respondToRecordConsent = useCallback(
    (allow: boolean) => {
      const activeRoom = roomIdRef.current;
      if (activeRoom) {
        socketSendRecordConsent(allow ? 'accept' : 'decline', activeRoom);
      }
      setRecordConsentState('idle');
    },
    [socketSendRecordConsent]
  );

  const cancelRecordConsentRequest = useCallback(() => {
    if (recordConsentTimeoutRef.current) {
      clearTimeout(recordConsentTimeoutRef.current);
      recordConsentTimeoutRef.current = null;
    }
    if (roomIdRef.current) {
      socketSendRecordConsent('cancel', roomIdRef.current);
    }
    setRecordConsentState('idle');
  }, [socketSendRecordConsent]);

  const handleRecordingStateChange = useCallback(
    (recording: boolean) => {
      setIsLocalRecordingActive(recording);
      if (roomIdRef.current) {
        socketSendRecordConsent(recording ? 'started' : 'stopped', roomIdRef.current);
      }
      if (!recording) {
        setRecordConsentState((prev) => (prev === 'granted' ? 'idle' : prev));
      }
    },
    [socketSendRecordConsent]
  );

  // Attach local media stream to local video element
  useEffect(() => {
    const video = localVideoRef.current;
    if (!video || !localStream) return;

    video.srcObject = localStream;
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');

    const ensurePlaying = () => {
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          console.warn('[WebRTC] Local video play error (will retry on touch):', err);
        });
      }
    };

    ensurePlaying();
    video.addEventListener('loadedmetadata', ensurePlaying);
    return () => {
      video.removeEventListener('loadedmetadata', ensurePlaying);
    };
  }, [localStream]);

  // Attach remote media stream to remote video & audio elements
  useEffect(() => {
    const video = remoteVideoRef.current;
    const audio = remoteAudioRef.current;

    if (remoteStream) {
      console.log('[Roulette Stage] Attaching remoteStream tracks:', remoteStream.getTracks().map((t) => `${t.kind}:${t.enabled}:${t.readyState}`));

      if (video) {
        const currentSrc = video.srcObject as MediaStream | null;
        const currentTracks = currentSrc ? currentSrc.getTracks() : [];
        const newTracks = remoteStream.getTracks();
        const isSameTracks =
          currentTracks.length === newTracks.length &&
          currentTracks.every((t) => newTracks.some((nt) => nt.id === t.id));

        if (!currentSrc || !isSameTracks) {
          video.srcObject = remoteStream;
        }
        // Video element MUST be muted so browser Autoplay Policy NEVER pauses video frame decoding!
        video.muted = true;
        video.defaultMuted = true;
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');

        const markPlayingIfReady = () => {
          if (video.videoWidth > 0 || video.readyState >= 3) {
            setIsRemoteVideoPlaying(true);
          }
        };

        // Immediate play call - do not stall on metadata
        const playPromise = video.play();
        if (playPromise !== undefined) {
          playPromise
            .then(markPlayingIfReady)
            .catch((err) => {
              console.warn('[WebRTC] Remote video initial play deferred:', err);
            });
        }

        const handleLoaded = () => {
          video.play().then(markPlayingIfReady).catch(() => {});
        };
        const handlePlaying = () => {
          setIsRemoteVideoPlaying(true);
        };
        video.addEventListener('loadedmetadata', handleLoaded, { once: true });
        video.addEventListener('canplay', handleLoaded, { once: true });
        video.addEventListener('playing', handlePlaying, { once: true });
      }

      if (audio) {
        const liveAudioTracks = remoteStream
          .getAudioTracks()
          .filter((t) => t.readyState === 'live');
        const currentAudioSrc = audio.srcObject as MediaStream | null;
        const currentAudioTracks = currentAudioSrc ? currentAudioSrc.getAudioTracks() : [];
        const isSameAudioTracks =
          currentAudioTracks.length === liveAudioTracks.length &&
          currentAudioTracks.every((t) => liveAudioTracks.some((nt) => nt.id === t.id));

        // Bind <audio> strictly to an audio-only MediaStream so video/screen-share swaps never reset audio
        let reassignedAudio = false;
        if (liveAudioTracks.length > 0 && (!currentAudioSrc || !isSameAudioTracks)) {
          audio.srcObject = new MediaStream(liveAudioTracks);
          reassignedAudio = true;
        } else if (liveAudioTracks.length === 0 && currentAudioSrc) {
          audio.srcObject = null;
        }

        audio.muted = false;
        audio.setAttribute('playsinline', 'true');
        audio.setAttribute('webkit-playsinline', 'true');
        void applyHtmlMediaAudioRoute(audioOutputRouteRef.current, [audio, video]);
        if (liveAudioTracks.length > 0 && (reassignedAudio || audio.paused)) {
          const audioPromise = audio.play();
          if (audioPromise !== undefined) {
            audioPromise
              .then(() => {
                setIsAudioLocked(false);
              })
              .catch((err) => {
                console.warn('[WebRTC] Remote audio autoplay blocked (tap to unmute needed):', err);
                setIsAudioLocked(true);
              });
          }
        }
      }

      setSessionState('connected');
      setStatusMessage('Connected!');
    } else {
      setIsRemoteVideoPlaying(false);
      if (video) video.srcObject = null;
      if (audio) audio.srcObject = null;
    }
  }, [remoteStream, audioOutputRoute]);

  // Global document interaction listener to unlock or resume remote audio seamlessly on any tap/click
  useEffect(() => {
    const handleDocumentInteraction = () => {
      const audioEl = remoteAudioRef.current;
      if (audioEl && audioEl.srcObject && (isAudioLocked || audioEl.paused)) {
        audioEl.muted = false;
        audioEl.play().then(() => {
          setIsAudioLocked(false);
        }).catch(() => {});
      }
    };
    window.addEventListener('click', handleDocumentInteraction, { passive: true });
    window.addEventListener('touchend', handleDocumentInteraction, { passive: true });
    window.addEventListener('pointerup', handleDocumentInteraction, { passive: true });
    return () => {
      window.removeEventListener('click', handleDocumentInteraction);
      window.removeEventListener('touchend', handleDocumentInteraction);
      window.removeEventListener('pointerup', handleDocumentInteraction);
    };
  }, [isAudioLocked]);

  // If browser/OS pauses remote audio while connected & visible, resume immediately
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl || sessionState !== 'connected') return;
    const handleUnexpectedPause = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (audioEl.srcObject) {
        audioEl.play().then(() => setIsAudioLocked(false)).catch(() => setIsAudioLocked(true));
      }
    };
    audioEl.addEventListener('pause', handleUnexpectedPause);
    return () => {
      audioEl.removeEventListener('pause', handleUnexpectedPause);
    };
  }, [sessionState]);

  // Audio unlocker function for mobile browsers
  const unlockAudio = useCallback(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current
        .play()
        .then(() => {
          setIsAudioLocked(false);
        })
        .catch(() => {
          setIsAudioLocked(true);
        });
    }
  }, []);

  // Start gathering ICE candidates as soon as the stage mounts. By the time a
  // partner is matched the connection is already warm, which removes the
  // gathering round-trip from the critical path.
  useEffect(() => {
    prewarmPeerConnection().catch(() => {});
  }, [prewarmPeerConnection]);

  // Step 1: Initialize local media (camera+mic or mic-only) on mount
  useEffect(() => {
    let mounted = true;
    if (initialLocalStream && initialLocalStream.active) {
      setSessionState('searching');
      setStatusMessage(callMode === 'audio' ? 'Searching for someone to talk to (Audio)...' : 'Looking for someone to talk to...');
      return;
    }

    initLocalStream(facingMode, callMode === 'audio').then((stream) => {
      if (mounted) {
        if (stream) {
          setSessionState('searching');
          setStatusMessage(callMode === 'audio' ? 'Searching for someone to talk to (Audio)...' : 'Looking for someone to talk to...');
        } else {
          setStatusMessage(callMode === 'audio' ? 'Microphone access required. Please grant permission.' : 'Camera access required. Please grant permission.');
        }
      }
    });

    return () => {
      mounted = false;
    };
  }, [initLocalStream, initialLocalStream, facingMode, callMode]);

  const activityRef = useRef<string>(activity);
  activityRef.current = activity;
  const showPriceRef = useRef<boolean>(showPrice);
  showPriceRef.current = showPrice;

  // Step 2: Trigger search (or direct room join) once media is ready and Socket is connected
  useEffect(() => {
    if (sessionState === 'searching' && isSocketConnected && !roomId && localStream) {
      const meta = {
        ...initialUserMeta,
        showPrice: showPriceRef.current,
        activity: activityRef.current,
        location: effectiveLocationRef.current,
      };
      if (directRoomId) {
        console.log(`[Roulette Stage] Joining direct P2P room ${directRoomId} (mode: ${callMode})...`);
        setStatusMessage('Waiting for your guest to join...');
        socketJoinRoom(directRoomId, meta, callMode);
        return;
      }
      console.log(`[Roulette Stage] ${callMode === 'audio' ? 'Mic' : 'Camera'} & Socket ready. Joining matchmaking queue (mode: ${callMode})...`);
      socketJoinQueue(recentPeersRef.current, meta, callMode);
    }
  }, [sessionState, isSocketConnected, roomId, localStream, directRoomId, socketJoinRoom, socketJoinQueue, initialUserMeta, callMode]);

  // Rotate quotes every 3.5s while searching
  useEffect(() => {
    if (sessionState !== 'searching') return;
    const interval = setInterval(() => {
      setQuoteIndex((prev) => (prev + 1) % SEARCHING_QUOTES.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [sessionState]);

  // Skip / Next Peer Action (with 800ms debounce guard)
  const triggerSkip = useCallback((isRemoteSkip = false) => {
    if (isSkippingRef.current) return;
    isSkippingRef.current = true;
    setTimeout(() => {
      isSkippingRef.current = false;
    }, 800);

    const currentRoom = roomIdRef.current;
    const currentPartner = partnerIdRef.current;

    if (!isRemoteSkip && currentRoom) {
      socketSkip(currentRoom);
    }

    recorderRef.current?.stopRecording();
    if (recordConsentTimeoutRef.current) {
      clearTimeout(recordConsentTimeoutRef.current);
      recordConsentTimeoutRef.current = null;
    }
    setRecordConsentState('idle');
    setPartnerIsRecording(false);
    setRecordConsentStatus(null);

    cleanupPeerConnection();
    // Re-warm a fresh peer connection so the next match connects just as fast.
    prewarmPeerConnection().catch(() => {});

    let updatedRecents = recentPeersRef.current;    if (currentPartner) {
      previousPartnerRef.current = {
        peerId: currentPartner,
        displayName: partnerMetaRef.current?.isCreator
          ? partnerMetaRef.current.displayName || partnerMetaRef.current.username
          : 'Stranger',
      };
      updatedRecents = [currentPartner, ...recentPeersRef.current.filter((p) => p !== currentPartner).slice(0, 4)];
      setRecentPeers(updatedRecents);
      recentPeersRef.current = updatedRecents;
    }

    roomIdRef.current = null;
    partnerIdRef.current = null;
    setRoomId(null);
    setPartnerId(null);
    setPartnerMeta(null);
    setPartnerActivity(null);
    setPartnerLocation(null);
    setRole(null);
    setTimeLeft(defaultTimerDuration);
    setIsUntimed(false);
    setHasRequestedTime(false);
    setPeerRequestedTime(false);
    setPeerRequestMeta(null);
    setShowDurationMenu(false);
    setIsRemoteVideoPlaying(false);
    setIsPartnerScreenSharing(false);
    setShowPartnerDossier(false);
    setChatMessages([]);
    setUnreadChatCount(0);
    setSessionState('searching');
    setStatusMessage(callMode === 'audio' ? 'Searching for an audio conversation...' : 'Searching for someone to talk to...');

    setTimeout(() => {
      socketJoinQueue(
        updatedRecents,
        {
          ...initialUserMeta,
          showPrice: showPriceRef.current,
          activity: activityRef.current,
          location: effectiveLocationRef.current,
        },
        callMode
      );
    }, 300);
  }, [socketSkip, cleanupPeerConnection, defaultTimerDuration, socketJoinQueue, initialUserMeta, callMode, prewarmPeerConnection]);

  // Back / Rewind to Previous Participant (Pro / Upgraded Feature)
  const triggerBack = useCallback(() => {
    if (!initialUserMeta?.isPro) {
      setShowBackUpgradeModal(true);
      return;
    }

    const prevPartner = previousPartnerRef.current;
    if (!prevPartner) {
      setExtensionMessage('No previous participant yet');
      setShowExtensionAlert(true);
      setTimeout(() => setShowExtensionAlert(false), 2000);
      return;
    }

    if (isSkippingRef.current) return;
    isSkippingRef.current = true;
    setTimeout(() => {
      isSkippingRef.current = false;
    }, 800);

    const currentRoom = roomIdRef.current;
    if (currentRoom) {
      socketSkip(currentRoom);
    }
    cleanupPeerConnection();

    roomIdRef.current = null;
    partnerIdRef.current = null;
    setRoomId(null);
    setPartnerId(null);
    setPartnerMeta(null);
    setPartnerActivity(null);
    setPartnerLocation(null);
    setRole(null);
    setTimeLeft(defaultTimerDuration);
    setIsUntimed(false);
    setHasRequestedTime(false);
    setPeerRequestedTime(false);
    setPeerRequestMeta(null);
    setShowDurationMenu(false);
    setIsRemoteVideoPlaying(false);
    setIsPartnerScreenSharing(false);
    setChatMessages([]);
    setUnreadChatCount(0);
    setSessionState('searching');
    setStatusMessage(`Going back to ${prevPartner.displayName}...`);

    const filteredRecents = recentPeersRef.current.filter((p) => p !== prevPartner.peerId);
    setTimeout(() => {
      socketJoinQueue(
        filteredRecents,
        {
          ...initialUserMeta,
          showPrice: showPriceRef.current,
          activity: activityRef.current,
          location: effectiveLocationRef.current,
        },
        callMode,
        prevPartner.peerId
      );
    }, 300);
  }, [initialUserMeta, socketSkip, cleanupPeerConnection, defaultTimerDuration, socketJoinQueue, callMode]);

  // Session Countdown Timer (Monkey.app 30-sec ticking timer; paused in Open ∞ mode)
  // ONLY counts down when both peers are connected and remote media is actively rendering
  useEffect(() => {
    const hasLiveAudio = remoteStream?.getAudioTracks().some((t) => t.readyState === 'live');
    const isMediaActive = callMode === 'audio' ? hasLiveAudio : isRemoteVideoPlaying;

    if (sessionState !== 'connected' || !remoteStream || !isMediaActive || isUntimed) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          triggerSkip(false); // Time expired: auto-advance to next match!
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [sessionState, remoteStream, callMode, isRemoteVideoPlaying, isUntimed, triggerSkip]);

  const [lowBalanceRequiredCost, setLowBalanceRequiredCost] = useState<number>(10);

  const getCostForDuration = useCallback(
    (seconds: number) => {
      if (!isPriceVisible || seconds <= 0) return 0;
      return Math.max(1, Math.round(currentCost * (seconds / 30)));
    },
    [isPriceVisible, currentCost]
  );

  // Accept incoming peer time-extension request (no charge to acceptor)
  const handleAcceptExtension = useCallback(() => {
    if (!roomId || !peerRequestedTime || isProcessingPayment) return;
    unlockAudio();
    const unlimited = Boolean(peerRequestMeta?.unlimited || peerRequestMeta?.seconds === -1);
    const reqSeconds = unlimited ? -1 : peerRequestMeta?.seconds || 30;
    const reqCost = peerRequestMeta?.cost ?? 0;
    socketAcceptTimeExtension(roomId, reqCost, reqSeconds, unlimited);
    setPeerRequestedTime(false);
    setPeerRequestMeta(null);
  }, [roomId, peerRequestedTime, isProcessingPayment, unlockAudio, peerRequestMeta, socketAcceptTimeExtension]);

  // Initiate a +Time request for 30s (tap), multi-duration (1m..30m/custom), or Open (∞)
  const handleRequestExtension = useCallback(
    (seconds = 30, unlimited = false) => {
      setShowDurationMenu(false);
      if (!roomId) {
        setExtensionMessage('Available once matched');
        setShowExtensionAlert(true);
        setTimeout(() => setShowExtensionAlert(false), 2000);
        return;
      }
      if (hasRequestedTime || isProcessingPayment) return;
      unlockAudio();

      if (peerRequestedTime) {
        handleAcceptExtension();
        return;
      }

      const tierCost = unlimited ? 0 : getCostForDuration(seconds);
      if (tierCost > 0 && walletBalance < tierCost) {
        setLowBalanceRequiredCost(tierCost);
        setLowBalanceAlert(true);
        setTimeout(() => setLowBalanceAlert(false), 4000);
        return;
      }

      setHasRequestedTime(true);
      socketRequestTimeExtension(roomId, tierCost, unlimited ? -1 : seconds, unlimited);
    },
    [
      roomId,
      hasRequestedTime,
      isProcessingPayment,
      unlockAudio,
      peerRequestedTime,
      handleAcceptExtension,
      getCostForDuration,
      walletBalance,
      socketRequestTimeExtension,
    ]
  );

  // Instant peer-to-peer Credit transfer mid-call (independent of +Time / Show Price)
  const handleSendDirectCredits = useCallback(
    async (rawAmount: number) => {
      const amount = Math.floor(Number(rawAmount) || 0);
      if (!roomId || amount <= 0 || isProcessingPayment) return;
      const recipientEmail = partnerMetaRef.current?.creatorEmail?.trim();
      const recipientUsername = partnerMetaRef.current?.username?.trim();
      if (!recipientEmail && !recipientUsername) {
        setExtensionMessage('Partner account cannot receive Credits yet');
        setShowExtensionAlert(true);
        setTimeout(() => setShowExtensionAlert(false), 2600);
        return;
      }
      if (walletBalance < amount) {
        setShowDurationMenu(false);
        setLowBalanceRequiredCost(amount);
        setLowBalanceAlert(true);
        setTimeout(() => setLowBalanceAlert(false), 4000);
        return;
      }

      setShowDurationMenu(false);
      setIsProcessingPayment(true);
      try {
        const res = await fetch('/api/roulette/extend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            creatorEmail: recipientEmail,
            creatorUsername: recipientUsername,
            amount,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          if (typeof data.newBalance === 'number') {
            setWalletBalance(data.newBalance);
          } else {
            refreshWalletBalance();
          }
          window.dispatchEvent(new Event('supertime:wallet-updated'));
          setExtensionMessage(`Sent ${amount} Credits`);
          setShowExtensionAlert(true);
          playTimeExtendedSound();
          setTimeout(() => setShowExtensionAlert(false), 2600);
          if (roomIdRef.current && data.recipientCredited) {
            socketSendSignal(roomIdRef.current, 'credit_transfer', {
              amount,
              speakerShare: data.speakerShare,
              kind: 'direct',
            });
          }
        } else {
          setExtensionMessage(data?.error || 'Could not send Credits');
          setShowExtensionAlert(true);
          setTimeout(() => setShowExtensionAlert(false), 2800);
          refreshWalletBalance();
        }
      } catch {
        setExtensionMessage('Network error sending Credits');
        setShowExtensionAlert(true);
        setTimeout(() => setShowExtensionAlert(false), 2800);
      } finally {
        setIsProcessingPayment(false);
      }
    },
    [roomId, isProcessingPayment, walletBalance, refreshWalletBalance, socketSendSignal]
  );

  const handleSelectActivity = useCallback(
    (nextActivity: string, saveAsCustom = false) => {
      const cleaned = nextActivity.trim().slice(0, 28);
      if (!cleaned) return;
      setActivity(cleaned);
      setShowActivityMenu(false);
      setCustomActivityDraft('');
      try {
        localStorage.setItem('supertime_activity', cleaned);
      } catch {}

      if (saveAsCustom) {
        const isPreset = ACTIVITY_PRESETS.some((p) => p.toLowerCase() === cleaned.toLowerCase());
        if (!isPreset) {
          setCustomActivities((prev) => {
            const next = [cleaned, ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase())].slice(0, 16);
            try {
              localStorage.setItem('supertime_custom_activities', JSON.stringify(next));
            } catch {}
            return next;
          });
        }
      }

      if (roomIdRef.current) {
        socketUpdateActivity(cleaned, roomIdRef.current);
      }
    },
    [socketUpdateActivity]
  );

  const handleRemoveCustomActivity = useCallback((target: string) => {
    setCustomActivities((prev) => {
      const next = prev.filter((item) => item.toLowerCase() !== target.toLowerCase());
      try {
        localStorage.setItem('supertime_custom_activities', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleSendChat = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const text = chatDraft.trim();
      if (!text || !roomIdRef.current) return;
      const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setChatMessages((prev) => [
        ...prev.slice(-49),
        { id: msgId, sender: 'me', text, ts: Date.now() },
      ]);
      setChatDraft('');
      socketSendChatMessage(text, roomIdRef.current, msgId);
    },
    [chatDraft, socketSendChatMessage]
  );

  // Desktop / TV keyboard shortcuts (Escape to close overlays or exit; ← / → for Back / Next)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isUpgradeCheckoutOpen) {
          setIsUpgradeCheckoutOpen(false);
        } else if (showBackUpgradeModal) {
          setShowBackUpgradeModal(false);
        } else if (lowBalanceAlert) {
          setLowBalanceAlert(false);
        } else if (showDurationMenu || showActivityMenu || isControlsPopoutOpen) {
          setShowDurationMenu(false);
          setShowActivityMenu(false);
          setIsControlsPopoutOpen(false);
        } else if (onClose) {
          onClose();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        toggleAudio();
      } else if (key === 's' && callMode === 'video' && canScreenShare) {
        toggleScreenShare();
      } else if (key === 'c') {
        setIsChatOpen((prev) => !prev);
      } else if (key === 't') {
        if (peerRequestedTime) {
          handleAcceptExtension();
        } else {
          handleRequestExtension(30);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerBack();
      } else if (key === 'n' || e.key === 'ArrowRight') {
        e.preventDefault();
        triggerSkip(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isUpgradeCheckoutOpen,
    showBackUpgradeModal,
    lowBalanceAlert,
    showDurationMenu,
    showActivityMenu,
    isControlsPopoutOpen,
    onClose,
    toggleAudio,
    callMode,
    canScreenShare,
    toggleScreenShare,
    peerRequestedTime,
    handleAcceptExtension,
    handleRequestExtension,
    triggerBack,
    triggerSkip,
  ]);

  // Long-press pointer gestures (~380ms hold opens duration picker; quick tap adds +30s)
  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handleTimeButtonPointerDown = useCallback(() => {
    if (hasRequestedTime || isProcessingPayment || peerRequestedTime) return;
    didLongPressRef.current = false;
    cancelLongPress();
    longPressTimerRef.current = setTimeout(() => {
      didLongPressRef.current = true;
      setShowDurationMenu(true);
    }, 380);
  }, [hasRequestedTime, isProcessingPayment, peerRequestedTime, cancelLongPress]);

  const handleTimeButtonClick = useCallback(() => {
    cancelLongPress();
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (peerRequestedTime) {
      handleAcceptExtension();
    } else {
      handleRequestExtension(30);
    }
  }, [cancelLongPress, peerRequestedTime, handleAcceptExtension, handleRequestExtension]);

  // Floating Emoji Reaction
  const sendReaction = (emoji: string) => {
    triggerFloatingEmoji(emoji);
    if (roomId) {
      socketSendReaction(emoji, roomId);
    }
  };

  const triggerFloatingEmoji = (emoji: string) => {
    const burst = Array.from({ length: 6 }, (_, idx) => {
      const id = Date.now() + Math.random() + idx * 0.001;
      // Spread evenly across the full screen width (6%..94%) with slight jitter
      const laneWidth = 88 / 6;
      const x = Math.round(6 + idx * laneWidth + Math.random() * (laneWidth * 0.7));
      const startY = Math.floor(Math.random() * 38) + 52; // 52%..90% viewport height
      const drift = Math.round((Math.random() - 0.5) * 110);
      const scale = Number((0.95 + Math.random() * 0.55).toFixed(2));
      return { id, emoji, x, startY, drift, scale };
    });
    const ids = new Set(burst.map((b) => b.id));
    setFloatingEmojis((prev) => [...prev.slice(-30), ...burst]);
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 2400);
  };

  // Format Timer mm:ss
  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isRouletteCallActive = sessionState === 'connected' || sessionState === 'connecting';

  useEffect(() => {
    notifyNativeCallState(isRouletteCallActive, callMode === 'video');
    if (isRouletteCallActive) {
      notifyNativeAudioRoute(audioOutputRouteRef.current);
    }
    return () => {
      if (isRouletteCallActive) {
        notifyNativeCallState(false, callMode === 'video');
      }
    };
  }, [isRouletteCallActive, callMode]);

  const {
    canPiP,
    isPiPActive,
    togglePiP,
  } = useCallKeepAlive({
    active: isRouletteCallActive,
    title: partnerMeta?.isCreator ? (partnerMeta.displayName || partnerMeta.username) : 'Supertalks Live Call',
    subtitle: callMode === 'audio' ? 'Audio Supertalk · Supertime' : 'Live Video Call · Supertime',
    isMuted: isAudioMuted,
    videoReady: callMode === 'video' && isRemoteVideoPlaying,
    onToggleMute: toggleAudio,
    onHangUp: () => {
      triggerSkip(false);
    },
    getPiPVideoElement: () => (callMode === 'video' ? remoteVideoRef.current : null),
    onResume: () => {
      if (!isSocketConnected) {
        socketReconnect();
      }
      const audioEl = remoteAudioRef.current;
      const videoEl = remoteVideoRef.current;
      if (audioEl && audioEl.srcObject) {
        audioEl.muted = false;
        void applyHtmlMediaAudioRoute(audioOutputRouteRef.current, [audioEl, videoEl]);
        if (audioEl.paused) {
          audioEl.play().then(() => setIsAudioLocked(false)).catch(() => setIsAudioLocked(true));
        }
      }
      if (videoEl && videoEl.srcObject && videoEl.paused) {
        videoEl.play().catch(() => {});
      }
      void recoverMediaOnResume();
    },
  });

  const { isIdle: isHudHidden } = useIdleVisibility({
    enabled: callMode === 'video' && sessionState === 'connected',
    timeoutMs: 7000,
    paused:
      showDurationMenu ||
      showActivityMenu ||
      showPartnerDossier ||
      showDeviceSettings ||
      isControlsPopoutOpen ||
      peerRequestedTime ||
      lowBalanceAlert ||
      showBackUpgradeModal ||
      isUpgradeCheckoutOpen ||
      isAudioLocked ||
      isSwitchingDevice ||
      isLocalRecordingActive ||
      recordConsentState === 'requesting' ||
      recordConsentState === 'pending_approval',
  });

  const idleHudClass = isHudHidden
    ? 'opacity-0 pointer-events-none [&_*]:pointer-events-none transition-opacity duration-300'
    : 'transition-opacity duration-300';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white select-none overflow-hidden h-[100dvh]">
      {/* Real-time Honest Online Count Indicator (hidden once matched) */}
      {onlineCount > 0 && sessionState === 'searching' && (
        <div className={`absolute top-3 left-3 sm:top-4 sm:left-4 2xl:top-6 2xl:left-6 z-40 hidden sm:flex items-center gap-2 px-3 py-1.5 2xl:px-4 2xl:py-2 rounded-full bg-black/70 border border-white/10 backdrop-blur-md text-xs 2xl:text-sm text-neutral-300 pointer-events-none ${idleHudClass}`}>
          <span className="relative flex h-1.5 w-1.5 2xl:h-2 2xl:w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 2xl:h-2 2xl:w-2 bg-white" />
          </span>
          <span className="font-semibold text-white tabular-nums">{onlineCount.toLocaleString()}</span>
          <span className="text-neutral-400">live</span>
        </div>
      )}

      {/* Unified Top-Center Time Capsule: Live Clock + +Time Duration Selector */}
      <div
        ref={durationMenuRef}
        className={`absolute top-3 left-3 sm:top-4 sm:left-1/2 sm:-translate-x-1/2 2xl:top-6 z-50 ${idleHudClass}`}
      >
        <div
          className={`inline-flex items-center rounded-full border backdrop-blur-md shadow-xl transition-all ${
            peerRequestedTime && !hasRequestedTime
              ? 'bg-white text-black border-white shadow-lg animate-pulse'
              : isUntimed
              ? 'bg-black/80 text-white border-white/30'
              : timeLeft <= 10
              ? 'bg-black/80 text-white border-white/50'
              : 'bg-black/75 text-neutral-200 border-white/15'
          }`}
        >
          {/* Live Countdown / Open Status */}
          <div className="flex items-center gap-1.5 pl-3 pr-2.5 sm:pl-3.5 sm:pr-3 py-1.5 2xl:pl-4 2xl:pr-3.5 2xl:py-2 pointer-events-none">
            {isUntimed ? (
              <InfinityIcon className={`w-3.5 h-3.5 2xl:w-4 2xl:h-4 ${peerRequestedTime && !hasRequestedTime ? 'text-black' : 'text-white'}`} />
            ) : (
              <Clock
                className={`w-3.5 h-3.5 2xl:w-4 2xl:h-4 ${
                  peerRequestedTime && !hasRequestedTime
                    ? 'text-black'
                    : timeLeft <= 10
                    ? 'text-white animate-pulse'
                    : 'text-neutral-400'
                }`}
              />
            )}
            <span
              className={`font-mono text-xs sm:text-sm 2xl:text-base font-bold tracking-widest tabular-nums ${
                peerRequestedTime && !hasRequestedTime ? 'text-black' : 'text-white'
              }`}
            >
              {isUntimed ? 'Open' : formatTimer(timeLeft)}
            </span>
          </div>

          {/* +Time Action Trigger */}
          <button
            type="button"
            onPointerDown={handleTimeButtonPointerDown}
            onPointerUp={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onClick={() => {
              cancelLongPress();
              if (didLongPressRef.current) {
                didLongPressRef.current = false;
                return;
              }
              if (peerRequestedTime) {
                handleAcceptExtension();
              } else if (isUntimed) {
                setShowDurationMenu((prev) => !prev);
              } else {
                handleRequestExtension(30);
              }
            }}
            onContextMenu={(e) => {
              if (!peerRequestedTime && !hasRequestedTime) {
                e.preventDefault();
                setShowDurationMenu((prev) => !prev);
              }
            }}
            disabled={hasRequestedTime || isProcessingPayment}
            title={
              peerRequestedTime
                ? 'Accept extension request'
                : isUntimed
                ? 'Open talk — click to change or add a timer'
                : 'Tap for +30s · Hold or click arrow for +1m to +30m, Custom, or Open (∞)'
            }
            className={`px-2.5 sm:px-3 py-1.5 2xl:px-3.5 2xl:py-2 border-l font-semibold text-xs 2xl:text-sm flex items-center gap-1 active:scale-95 select-none touch-none cursor-pointer disabled:cursor-default focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
              peerRequestedTime && !hasRequestedTime
                ? 'border-black/15 text-black'
                : 'border-white/15 text-neutral-200 hover:text-white'
            } ${!(!peerRequestedTime && !hasRequestedTime) ? 'rounded-r-full pr-3' : ''}`}
          >
            {isProcessingPayment ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : peerRequestedTime && !hasRequestedTime ? (
              <Check className="w-3.5 h-3.5" />
            ) : !isUntimed ? (
              <Plus className="w-3.5 h-3.5" />
            ) : null}
            <span className="tabular-nums">
              {hasRequestedTime
                ? 'Requested...'
                : peerRequestedTime
                ? `Accept ${formatExtensionLabel(peerRequestMeta?.seconds || 30, peerRequestMeta?.unlimited)}`
                : isUntimed
                ? 'Timer'
                : isPriceVisible
                ? `30s · ${currentCost} Cr`
                : '30s'}
            </span>
          </button>

          {!peerRequestedTime && !hasRequestedTime && (
            <button
              type="button"
              aria-label="Choose duration"
              onClick={() => setShowDurationMenu((prev) => !prev)}
              className="pr-2.5 pl-1.5 py-1.5 2xl:py-2 border-l border-white/15 text-neutral-400 hover:text-white flex items-center cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none rounded-r-full"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDurationMenu ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        {/* Multi-Duration Popover (Opens Downwards under Center Time Capsule) */}
        <AnimatePresence>
          {showDurationMenu && !peerRequestedTime && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="absolute top-full left-0 sm:left-1/2 sm:-translate-x-1/2 mt-2 w-56 2xl:w-64 p-2 rounded-2xl bg-neutral-950/95 border border-white/15 shadow-2xl backdrop-blur-xl z-50"
            >
              <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-neutral-500">
                Extend talk
              </div>
              <div className="grid grid-cols-2 gap-1 mt-1">
                {TIME_EXTENSION_TIERS.map((tier) => {
                  const tierCost = getCostForDuration(tier.seconds);
                  const canAfford = tierCost === 0 || walletBalance >= tierCost;
                  return (
                    <button
                      key={tier.seconds}
                      type="button"
                      onClick={() => handleRequestExtension(tier.seconds)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                        canAfford
                          ? 'text-white bg-white/5 hover:bg-white hover:text-black'
                          : 'text-neutral-500 hover:bg-neutral-900'
                      }`}
                    >
                      <span className="font-semibold tabular-nums">{tier.label}</span>
                      {isPriceVisible && tierCost > 0 && (
                        <span className="text-[10px] opacity-75 tabular-nums">{tierCost} Cr</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Custom Minutes Row */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const mins = Math.max(1, Math.min(180, parseInt(customMinutes, 10) || 10));
                  handleRequestExtension(mins * 60);
                }}
                className="mt-2 pt-2 border-t border-white/10 flex items-center gap-1.5"
              >
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  aria-label="Custom minutes"
                  className="w-16 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white text-center font-mono focus:outline-none focus:border-white"
                />
                <span className="text-[11px] text-neutral-400">min</span>
                <button
                  type="submit"
                  className="ml-auto px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white hover:text-black text-white text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  Add
                </button>
              </form>

              {/* Open (No Time Limit) Option */}
              <button
                type="button"
                onClick={() => handleRequestExtension(-1, true)}
                className="mt-1.5 w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs bg-white/5 hover:bg-white hover:text-black text-white transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <span className="font-semibold flex items-center gap-1.5">
                  <InfinityIcon className="w-3.5 h-3.5" />
                  Open (no limit)
                </span>
                <span className="text-[10px] opacity-75">Until Next</span>
              </button>

              {/* Send Credits Directly Mid-Call */}
              {(partnerMeta?.creatorEmail || partnerMeta?.username) && (
                <div className="mt-2 pt-2 border-t border-white/10">
                  <div className="px-1.5 pb-1.5 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                    <span>Send Credits</span>
                    <span className="tabular-nums text-neutral-300">{walletBalance} Credits</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[10, 25, 50, 100].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={isProcessingPayment}
                        onClick={() => handleSendDirectCredits(amt)}
                        className="py-1.5 rounded-lg text-[11px] font-semibold bg-white/5 hover:bg-white hover:text-black text-white transition-colors cursor-pointer disabled:opacity-40"
                      >
                        {amt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Creator Optional Price Display Toggle */}
              {initialUserMeta?.isCreator && (
                <button
                  type="button"
                  onClick={toggleShowPrice}
                  aria-pressed={showPrice}
                  className="mt-1.5 pt-2 border-t border-white/10 w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] text-neutral-300 hover:text-white cursor-pointer"
                >
                  <span>Show my price</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      showPrice ? 'bg-white text-black' : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {showPrice ? 'On' : 'Hidden'}
                  </span>
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Top-Right Persistent Record + Archive + Device & Gesture Settings */}
      <div
        className={`absolute top-3 right-3 sm:top-4 sm:right-4 2xl:top-6 2xl:right-6 z-50 flex items-center gap-1.5 ${
          showDeviceSettings || isLocalRecordingActive || recordConsentState === 'requesting'
            ? 'opacity-100 pointer-events-auto transition-opacity duration-300'
            : idleHudClass
        }`}
      >
        <HeroRecorderBar
          ref={recorderRef}
          talkMode={callMode}
          cameraActive={callMode === 'video' && !isVideoMuted && Boolean(localStream?.getVideoTracks().length)}
          cameraStreamRef={localStreamMutableRef}
          videoElementRef={localVideoRef}
          remoteStreamRef={remoteStreamMutableRef}
          remoteVideoElementRef={remoteVideoRef}
          selectedAudioId={micValue}
          activeFilterLabel={getCameraFilterPreset(cameraFilter).label}
          activeFilterPreset={getCameraFilterPreset(cameraFilter)}
          faceMaskActive={effectToggles.faceGestures && faceMask !== 'none'}
          username={initialUserMeta?.username}
          isPro={Boolean(initialUserMeta?.isPro)}
          isInActiveCall={Boolean(roomId)}
          consentWaiting={recordConsentState === 'requesting'}
          onRequestConsentRecording={requestMatchRecording}
          onRecordingStateChange={handleRecordingStateChange}
        />
        <CameraMicSettingsButton
          mode={callMode}
          videoDevices={cameraDevices}
          audioDevices={micDevices}
          speakerDevices={speakerDevices}
          selectedVideoId={cameraValue}
          selectedAudioId={micValue}
          selectedSpeakerId={speakerValue}
          onVideoChange={(id) => void switchDevice('video', id)}
          onAudioChange={(id) => void switchDevice('audio', id)}
          onSpeakerChange={(id) => void handleSpeakerChange(id)}
          onMenuOpen={() => void notifyNativeBluetoothWarmup()}
          onMicInteract={() => void notifyNativeBluetoothWarmup()}
          onOpenChange={setShowDeviceSettings}
          isSwitchingDevice={isSwitchingDevice}
          effectToggles={effectToggles}
          onToggleEffect={toggleEffect}
        />
      </div>

      {/* Main Dual Video Canvas */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row w-full relative">
        {/* Remote Video (Stranger / Artist) */}
        <div
          onClick={unlockAudio}
          className={`${
            isPartnerScreenSharing && isScreenSpotlight ? 'flex-[4]' : 'flex-1'
          } relative flex items-center justify-center bg-neutral-900 overflow-hidden border-b md:border-b-0 md:border-r border-neutral-800 cursor-pointer transition-all duration-300`}
        >
          <audio ref={remoteAudioRef} autoPlay playsInline />

          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted
            onPlaying={() => setIsRemoteVideoPlaying(true)}
            onLoadedData={() => {
              if (remoteVideoRef.current && remoteVideoRef.current.videoWidth > 0) {
                setIsRemoteVideoPlaying(true);
              }
            }}
            className={
              isPartnerScreenSharing
                ? 'w-full h-full object-contain bg-black'
                : 'w-full h-full object-cover'
            }
          />

          {/* Audio-Only Mode Voice Stage for Remote Peer */}
          {callMode === 'audio' && remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-950 z-15 p-6 text-center select-none">
              <VoiceAvatar
                src={partnerMeta?.profileImage}
                fallbackText={(partnerMeta?.displayName || partnerMeta?.username || 'S')[0].toUpperCase()}
                stream={remoteStream}
                size="lg"
                status={sessionState}
                className={`mb-6 ${
                  partnerMeta?.plan && partnerMeta.plan !== 'free'
                    ? 'ring-2 ring-white/50 rounded-full'
                    : ''
                }`}
              />

              <div className="space-y-2 z-10">
                <div className="flex items-center justify-center gap-2">
                  <h3 className="text-xl font-bold text-white tracking-tight">
                    {partnerMeta?.displayName || partnerMeta?.username || 'Stranger'}
                  </h3>
                  {(partnerMeta?.plan === 'pro_plus' || partnerMeta?.plan === 'enterprise') && (
                    <span className="text-[10px] bg-white text-black px-2 py-0.5 rounded-full font-bold tracking-wider uppercase">
                      VIP
                    </span>
                  )}
                  {partnerMeta?.plan === 'pro' && (
                    <span className="text-[10px] bg-white/15 text-white border border-white/25 px-2 py-0.5 rounded-full font-bold tracking-wider uppercase">
                      PRO
                    </span>
                  )}
                  {partnerMeta?.isCreator && (
                    <span className="text-[10px] bg-white/10 text-neutral-200 border border-white/15 px-2 py-0.5 rounded-full font-medium">
                      Creator
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-neutral-200 text-xs font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  <span>Live Voice · Audio Supertalk</span>
                </div>
              </div>
            </div>
          )}

          {/* Tap to Unmute Banner */}
          {isAudioLocked && sessionState === 'connected' && (
            <div className="absolute top-16 inset-x-4 flex justify-center z-40 pointer-events-auto">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  unlockAudio();
                }}
                className="px-4 py-2 rounded-full bg-white text-black font-semibold text-xs shadow-2xl flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                Tap to Unmute Audio
              </button>
            </div>
          )}

          {((callMode === 'audio' && !remoteStream) ||
            (callMode === 'video' && (!remoteStream || remoteStream.getVideoTracks().length === 0 || !isRemoteVideoPlaying))) && (
            <div className="absolute inset-0 z-10 bg-neutral-900 grid grid-rows-[1fr_auto_1fr] items-center justify-items-center text-center px-5 pt-10 pb-3 md:px-6 md:pt-20 md:pb-20 gap-2">
              <div aria-hidden="true" />

              {/* True Dead-Center: Supertime Mark Loader + 1-Line Status + Urgent Diagnostics */}
              <div className="w-full max-w-sm flex flex-col items-center justify-center gap-3">
                <div className="flex flex-col items-center gap-2.5 sm:gap-3">
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center">
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border border-white/25 supertime-ripple"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border border-white/20 supertime-ripple-delayed"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border border-white/[0.07] border-t-white/65 border-r-white/20 animate-spin"
                      style={{ animationDuration: '1.35s', willChange: 'transform' }}
                    />
                    <div className="relative flex items-center justify-center">
                      <SupertimeMark size={26} className="text-white/95 block sm:hidden" />
                      <SupertimeMark size={28} className="text-white/95 hidden sm:block" />
                    </div>
                  </div>

                  <p className="text-xs font-medium text-neutral-400 tracking-tight">
                    {sessionState === 'connected'
                      ? 'Connecting video...'
                      : sessionState === 'searching'
                      ? 'Finding someone...'
                      : 'Connecting...'}
                  </p>
                </div>

                {/* A dead signaling connection used to look identical to a quiet
                    pool: spinner forever, no match. Show retry only when broken. */}
                {(!isSocketConnected || socketError) && (
                  <div className="w-full max-w-xs rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-left">
                    <p className="text-xs font-semibold text-amber-200">
                      {socketStatus === 'reconnecting'
                        ? 'Lost the matchmaking server'
                        : 'Not connected to the matchmaking server'}
                    </p>
                    <p className="text-[11px] leading-relaxed text-neutral-300 mt-0.5">
                      {socketError || 'Reconnecting automatically...'}
                    </p>
                    <button
                      type="button"
                      onClick={() => socketReconnect()}
                      className="mt-2 w-full px-3 py-2 rounded-full bg-white text-black text-[11px] font-bold hover:bg-neutral-200 active:scale-95 transition-all"
                    >
                      Reconnect now
                    </button>
                  </div>
                )}

                {!localStream && <MediaCapabilityNotice variant="compact" />}
              </div>

              {/* Bottom Center: Borderless Searching Quote (never collides with center loader) */}
              <div className="self-end w-full max-w-[260px] flex items-center justify-center pointer-events-none">
                {sessionState === 'searching' && (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={quoteIndex}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.35 }}
                      className="text-center px-2"
                    >
                      <p className="text-[11px] sm:text-sm italic text-neutral-300/90 font-serif leading-snug sm:leading-relaxed">
                        &ldquo;{SEARCHING_QUOTES[quoteIndex].text}&rdquo;
                      </p>
                      <p className="text-[9px] sm:text-[10px] text-neutral-500 font-sans tracking-widest uppercase mt-1 sm:mt-1.5">
                        — {SEARCHING_QUOTES[quoteIndex].author}
                      </p>
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </div>
          )}

          {/* Partner Status Overlay Tag (Below top bar row on all viewports so there is zero overlap) */}
          <div className={`absolute top-14 left-3 sm:top-16 sm:left-4 2xl:top-20 2xl:left-6 z-20 flex items-center gap-2 bg-black/70 backdrop-blur-md pl-1.5 pr-3 py-1 2xl:pl-2 2xl:pr-4 2xl:py-1.5 rounded-full border border-white/10 text-xs 2xl:text-sm text-left max-w-[calc(100%-2rem)] sm:max-w-[calc(100%-6rem)] ${idleHudClass}`}>
            {/* Partner DP with integrated live voice activity indicator */}
            <VoiceAvatar
              src={partnerMeta?.profileImage}
              stream={remoteStream}
              size="sm"
              status={sessionState}
              className={
                partnerMeta?.plan && partnerMeta.plan !== 'free'
                  ? 'ring-1 ring-white/60 rounded-full'
                  : undefined
              }
            />

            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-medium text-neutral-100 truncate leading-tight">
                  {partnerMeta?.isCreator ? `${partnerMeta.displayName || partnerMeta.username}` : 'Stranger'}
                </span>
                {(partnerMeta?.plan === 'pro_plus' || partnerMeta?.plan === 'enterprise') && (
                  <span className="text-[9px] bg-white text-black px-1.5 py-0.5 rounded-full font-bold tracking-wider uppercase shrink-0 leading-none">
                    VIP
                  </span>
                )}
                {partnerMeta?.plan === 'pro' && (
                  <span className="text-[9px] bg-white/15 text-white border border-white/25 px-1.5 py-0.5 rounded-full font-bold tracking-wider uppercase shrink-0 leading-none">
                    PRO
                  </span>
                )}
                {partnerActivity && (
                  <span className="text-[11px] 2xl:text-xs text-neutral-300 border-l border-white/15 pl-1.5 truncate leading-tight">
                    {partnerActivity}
                  </span>
                )}
                {isPriceVisible && (
                  <span className="text-[10px] text-neutral-300 bg-white/10 px-1.5 py-0.5 rounded-full font-medium shrink-0 leading-none">
                    ₹{partnerMeta?.videoRate}/m
                  </span>
                )}
              </div>
              {partnerLocation && (
                <span className="inline-flex items-center gap-1 text-[10px] 2xl:text-[11px] text-neutral-400 truncate leading-tight mt-0.5">
                  <MapPin className="w-2.5 h-2.5 text-neutral-400 shrink-0" />
                  <span className="truncate">{partnerLocation}</span>
                </span>
              )}
            </div>
          </div>

          <div className={`absolute inset-0 pointer-events-none ${idleHudClass}`}>
            <PartnerScreenSharePill
              isSharing={isPartnerScreenSharing}
              isSpotlight={isScreenSpotlight}
              onToggleSpotlight={() => setIsScreenSpotlight((prev) => !prev)}
            />
          </div>
        </div>

        {/* Local Video (Self Preview — Horizontal swipe = film look, Vertical swipe = Laughs face mask) */}
        <div
          className={`${
            isPartnerScreenSharing && isScreenSpotlight ? 'h-32 md:h-auto md:flex-1' : 'flex-1'
          } relative flex items-center justify-center bg-black overflow-hidden touch-none overscroll-none select-none ${
            isScreenSharing ? '' : 'cursor-grab active:cursor-grabbing'
          } transition-all duration-300`}
          {...swipeFilmHandlers}
        >
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={
              isScreenSharing
                ? 'w-full h-full object-contain bg-black'
                : `w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`
            }
          />

          <div className={`absolute inset-0 pointer-events-none ${idleHudClass}`}>
            <LocalScreenSharePill
              isSharing={isScreenSharing}
              onStop={stopScreenShare}
              onSwitch={startScreenShare}
            />
          </div>

          <AnimatePresence>
            {filterToast && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.94 }}
                transition={{ duration: 0.16 }}
                className="absolute inset-0 flex items-center justify-center pointer-events-none z-30"
              >
                <div className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-xl border border-white/20 text-white shadow-2xl flex items-center gap-2">
                  <span className="text-xs font-semibold tracking-tight">
                    {filterToast.source === 'hand' ? '✋ ' : ''}{filterToast.label}
                  </span>
                  <span className="text-[11px] text-neutral-400 border-l border-white/15 pl-2">
                    {filterToast.desc}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Audio-Only Mode Voice Stage for Local User */}
          {callMode === 'audio' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-950 z-20 p-6 text-center select-none">
              <VoiceAvatar
                src={initialUserMeta?.profileImage}
                fallbackText="You"
                stream={localStream}
                isMuted={isAudioMuted}
                size="lg"
                className="mb-5"
              />
              <p className="text-base font-bold text-white">Your Voice</p>
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs text-neutral-300">
                {isAudioMuted ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-500" />
                    <span>Microphone Muted</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>Microphone Live</span>
                  </>
                )}
              </div>
            </div>
          )}

          {!localStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-neutral-950 z-30">
              {hasCameraPermission === false ? (
                <>
                  <div className="w-14 h-14 rounded-full bg-white/5 border border-white/15 flex items-center justify-center mb-3">
                    <VideoOff className="w-6 h-6 text-neutral-300" />
                  </div>
                  <h3 className="text-sm font-bold text-white mb-1">Camera Access Required</h3>
                  <p className="text-xs text-neutral-400 max-w-xs mb-3">
                    Supertalks requires camera and microphone access to connect you with peers.
                  </p>
                  {rtcError && (
                    <div className="mb-3 px-3 py-1.5 rounded-xl bg-neutral-900 border border-white/15 text-[11px] text-neutral-300 font-mono max-w-xs break-all text-left">
                      <span className="font-bold text-white">Diag: </span>
                      {rtcError}
                    </div>
                  )}
                  <button
                    onClick={async () => {
                      setIsRetryingCam(true);
                      try {
                        await initLocalStream();
                      } finally {
                        setIsRetryingCam(false);
                      }
                    }}
                    disabled={isRetryingCam}
                    className="px-5 py-2.5 rounded-full bg-white text-black font-bold text-xs hover:bg-neutral-200 active:scale-95 transition-all shadow-lg shadow-white/10 mb-3 flex items-center gap-2 disabled:opacity-50"
                  >
                    {isRetryingCam && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isRetryingCam ? 'Requesting Camera...' : 'Enable Camera & Mic'}</span>
                  </button>
                  <p className="text-[11px] text-neutral-500 max-w-xs leading-normal">
                    If using Expo Go or Android WebView, test directly in <span className="text-white font-medium">Chrome or Safari</span> for native browser camera support.
                  </p>
                </>
              ) : (
                <>
                  <Loader2 className="w-7 h-7 text-white animate-spin mb-3" />
                  <p className="text-sm font-medium text-neutral-200">Starting your camera...</p>
                  <p className="text-xs text-neutral-500 mt-1 max-w-xs">
                    Please grant camera & microphone permissions when prompted.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Local User Tag & Interactive "-ing" Activity Status (Top-Right Corner of Local Pane) */}
          <div ref={activityMenuRef} className={`absolute top-3 right-3 md:top-16 md:right-4 2xl:top-20 2xl:right-6 z-30 flex flex-col items-end ${idleHudClass}`}>
            <button
              type="button"
              onClick={() => setShowActivityMenu((prev) => !prev)}
              aria-expanded={showActivityMenu}
              title="Set what you're doing right now"
              className="flex flex-row-reverse items-center gap-2 bg-black/70 hover:bg-black/85 backdrop-blur-md pr-1.5 pl-3 py-1 2xl:pr-2 2xl:pl-4 2xl:py-1.5 rounded-full border border-white/15 text-xs 2xl:text-sm cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none max-w-[calc(100vw-2rem)] sm:max-w-[320px]"
            >
              {/* Local User DP with integrated live voice activity indicator */}
              <VoiceAvatar
                src={initialUserMeta?.profileImage}
                stream={localStream}
                isMuted={isAudioMuted}
                size="sm"
              />

              <div className="min-w-0 flex flex-col items-end text-right">
                <div className="flex items-center gap-1.5 min-w-0">
                  {showPrice && walletBalance > 0 && (
                    <span className="text-[10px] text-neutral-400 tabular-nums shrink-0 leading-tight">
                      {walletBalance} Credits
                    </span>
                  )}
                  <span className="text-[11px] 2xl:text-xs text-neutral-300 truncate leading-tight">
                    {activity}
                  </span>
                  <span className="font-medium text-neutral-100 border-l border-white/15 pl-1.5 truncate leading-tight">
                    {initialUserMeta?.displayName || 'You'}
                  </span>
                </div>
              </div>
            </button>

            <AnimatePresence>
              {showActivityMenu && (
                <motion.div
                  data-no-swipe="true"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="mt-2.5 w-72 sm:w-80 2xl:w-96 p-3 rounded-2xl bg-neutral-950/95 border border-white/15 shadow-2xl backdrop-blur-xl text-left"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      Right now you&apos;re
                    </span>
                    <span className="text-[11px] font-medium text-white">{activity}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
                    {customActivities.map((savedCustom) => {
                      const active = activity.toLowerCase() === savedCustom.toLowerCase();
                      return (
                        <div
                          key={`custom-${savedCustom}`}
                          className={`inline-flex items-center rounded-full text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-white text-black font-semibold'
                              : 'bg-white/15 text-neutral-100 border border-white/20'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectActivity(savedCustom)}
                            className="pl-2.5 pr-1.5 py-1 cursor-pointer focus-visible:outline-none"
                          >
                            {savedCustom}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveCustomActivity(savedCustom);
                            }}
                            aria-label={`Remove ${savedCustom}`}
                            className={`pr-2 pl-0.5 py-1 cursor-pointer opacity-60 hover:opacity-100 ${
                              active ? 'text-black' : 'text-neutral-300'
                            }`}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                    {ACTIVITY_PRESETS.map((preset) => {
                      const active = activity.toLowerCase() === preset.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleSelectActivity(preset)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                            active
                              ? 'bg-white text-black font-semibold'
                              : 'bg-white/10 text-neutral-300 hover:bg-white/20 hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSelectActivity(customActivityDraft, true);
                    }}
                    className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      maxLength={28}
                      value={customActivityDraft}
                      onChange={(e) => setCustomActivityDraft(e.target.value)}
                      placeholder="Custom (e.g. Coding, Chilling...)"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors cursor-pointer"
                    >
                      Set
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Floating Emojis Across Entire Viewport */}
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          <AnimatePresence>
            {floatingEmojis.map((item) => (
              <motion.div
                key={item.id}
                style={{ left: `${item.x}%`, top: `${item.startY}%` }}
                initial={{ opacity: 0, y: 0, x: 0, scale: 0.45 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  y: '-65vh',
                  x: item.drift,
                  scale: [0.5, item.scale, item.scale * 1.15, 0.9],
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.2, ease: 'easeOut' }}
                className="absolute text-4xl sm:text-5xl select-none"
              >
                {item.emoji}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Audio Route Toast Notification */}
        <AnimatePresence>
          {audioOutputToast && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className="absolute top-20 inset-x-0 flex justify-center z-50 pointer-events-none"
            >
              <div className="px-4 py-2 rounded-full bg-neutral-900/95 text-white font-semibold text-xs shadow-2xl border border-white/20 backdrop-blur-md flex items-center gap-2">
                <span>{audioOutputToast}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Device Switch Failure Notice */}
        <AnimatePresence>
          {deviceError && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              className="absolute top-20 inset-x-0 flex justify-center z-50 pointer-events-none px-4"
            >
              <div className="px-4 py-2 rounded-full bg-neutral-900/95 text-white font-semibold text-xs shadow-2xl border border-white/20 backdrop-blur-md flex items-center gap-2">
                <VideoOff className="w-3.5 h-3.5" />
                <span>{deviceError}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Prominent Center Incoming Time Extension Prompt (only when Auto-Accept is off) */}
        <AnimatePresence>
          {peerRequestedTime && !hasRequestedTime && !autoAcceptTime && (
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-0 flex items-center justify-center p-4 z-50 pointer-events-none"
            >
              <div className="pointer-events-auto w-full max-w-sm rounded-2xl bg-neutral-950/95 border-2 border-white/80 shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-xl px-3.5 py-3 sm:px-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 text-left">
                  <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 animate-pulse">
                    {peerRequestMeta?.unlimited ? (
                      <InfinityIcon className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-white truncate">
                      {partnerMeta?.isCreator
                        ? `${partnerMeta.displayName || partnerMeta.username} wants ${formatExtensionLabel(peerRequestMeta?.seconds || 30, peerRequestMeta?.unlimited)}`
                        : `Partner requested ${formatExtensionLabel(peerRequestMeta?.seconds || 30, peerRequestMeta?.unlimited)}`}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Tap Accept or press <kbd className="px-1 py-0.5 rounded bg-white/10 text-neutral-200 font-mono text-[10px]">T</kbd> to extend
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleAcceptExtension}
                    disabled={isProcessingPayment}
                    className="px-3.5 py-2 rounded-full bg-white text-black hover:bg-neutral-200 active:scale-95 text-xs font-bold flex items-center gap-1 shadow transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPeerRequestedTime(false);
                      setPeerRequestMeta(null);
                    }}
                    aria-label="Dismiss time request"
                    title="Dismiss"
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-neutral-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Time Extended Toast Notification */}
        <AnimatePresence>
          {showExtensionAlert && (
            <motion.div
              initial={{ y: -12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -12, opacity: 0 }}
              className="absolute top-16 inset-x-0 flex justify-center z-40 pointer-events-none"
            >
              <div className="px-4 py-2 rounded-full bg-white text-black font-semibold text-xs shadow-2xl flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                <span>{extensionMessage}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Low Balance Alert Modal */}
        <AnimatePresence>
          {lowBalanceAlert && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="absolute inset-x-4 top-20 z-50 flex justify-center"
            >
              <div className="p-5 rounded-2xl bg-neutral-950 border border-white/15 shadow-2xl max-w-xs w-full text-center">
                <Coins className="w-7 h-7 text-white mx-auto mb-2.5" />
                <h3 className="font-semibold text-sm text-white">Insufficient Credits</h3>
                <p className="text-xs text-neutral-400 mt-1 mb-4">
                  Needs {lowBalanceRequiredCost} Credits. Balance: {walletBalance} Credits.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setLowBalanceAlert(false)}
                    className="flex-1 py-2 rounded-full bg-neutral-900 border border-white/10 text-neutral-300 font-medium text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <Link
                    href="/dashboard?tab=wallet"
                    target="_blank"
                    className="flex-1 py-2 rounded-full bg-white text-black font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-neutral-200 transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Top Up
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Permanent Left-Side In-Call Chat Panel (stays open until explicitly closed) */}
      <AnimatePresence>
        {isChatOpen && (
          <motion.div
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.18 }}
            className="absolute bottom-16 left-2.5 sm:top-28 sm:bottom-20 sm:left-4 2xl:top-32 2xl:bottom-24 2xl:left-6 z-45 w-[min(19rem,calc(100vw-1.25rem))] sm:w-80 2xl:w-96 max-h-[44dvh] sm:max-h-none rounded-2xl bg-black/75 border border-white/10 backdrop-blur-xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <MessageCircle className="w-3.5 h-3.5 text-neutral-300" />
                <span>Talk Chat</span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatOpen(false)}
                className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close chat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 px-3 py-2.5 overflow-y-auto space-y-2 text-xs">
              {chatMessages.length === 0 ? (
                <p className="text-neutral-500 text-[11px] py-4 text-center">
                  {roomId ? 'Say hi — messages stay while chatting.' : 'Chat opens as soon as you match.'}
                </p>
              ) : (
                chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender === 'me' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] px-3 py-1.5 rounded-2xl break-words ${
                        msg.sender === 'me'
                          ? 'bg-white text-black font-medium'
                          : 'bg-white/10 text-neutral-100 border border-white/10'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))
              )}
              <div ref={chatListEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-2 border-t border-white/10 flex items-center gap-1.5 bg-black/40 shrink-0"
            >
              <input
                type="text"
                maxLength={500}
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={roomId ? 'Message...' : 'Waiting for match...'}
                disabled={!roomId}
                className="flex-1 px-3 py-1.5 rounded-full bg-neutral-900 border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!roomId || !chatDraft.trim()}
                aria-label="Send message"
                className="p-2 rounded-full bg-white text-black hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-default transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Edge-to-Edge Bottom Controls (No Solid Strip) */}
      <div className={`pointer-events-none absolute bottom-3 inset-x-2 sm:bottom-4 sm:inset-x-4 2xl:bottom-6 2xl:inset-x-8 z-40 flex items-center justify-between gap-1.5 sm:gap-2 ${idleHudClass}`}>
        {/* Left: Compact Pop-out Controls + Chat (max 2 on mobile; triple-click on desktop toggles all inline buttons) */}
        <div
          ref={controlsPopoutRef}
          className="pointer-events-auto relative flex items-center gap-1 sm:gap-1.5 p-1 rounded-full bg-black/55 backdrop-blur-xl border border-white/10 shadow-2xl shrink-0"
        >
          {/* Pop-out Control Menu (when collapsed) */}
          <AnimatePresence>
            {isControlsPopoutOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                className="absolute bottom-full left-0 mb-2.5 p-2 rounded-2xl bg-neutral-950/95 border border-white/15 backdrop-blur-xl shadow-2xl z-50"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleAudio}
                    className={`p-2.5 rounded-full transition-all active:scale-95 border cursor-pointer ${
                      isAudioMuted
                        ? 'bg-white text-black border-white'
                        : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
                    }`}
                    title={isAudioMuted ? 'Unmute Mic (M)' : 'Mute Mic (M)'}
                    aria-label={isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}
                  >
                    {isAudioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>

                  {/* Speaker / Earpiece Toggle Button (Mobile Only) */}
                  <button
                    type="button"
                    onClick={toggleAudioOutput}
                    className={`md:hidden p-2.5 rounded-full transition-all active:scale-95 border cursor-pointer ${
                      audioOutputRoute === 'earpiece'
                        ? 'bg-white text-black border-white'
                        : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
                    }`}
                    title={audioOutputRoute === 'earpiece' ? 'Audio Route: Earpiece' : 'Audio Route: Speaker'}
                    aria-label="Toggle Speaker or Earpiece"
                  >
                    {audioOutputRoute === 'earpiece' ? (
                      <Phone className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  {callMode === 'video' && (
                    <>
                      <button
                        type="button"
                        onClick={toggleVideo}
                        disabled={isScreenSharing}
                        className={`p-2.5 rounded-full transition-all active:scale-95 border ${
                          isScreenSharing
                            ? 'bg-neutral-900/50 text-neutral-500 border-white/5 opacity-50 cursor-not-allowed'
                            : isVideoMuted
                            ? 'bg-white text-black border-white cursor-pointer'
                            : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800 cursor-pointer'
                        }`}
                        title={isScreenSharing ? 'Camera paused while screen sharing' : isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
                        aria-label={isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
                      >
                        {isVideoMuted ? <VideoOff className="w-4 h-4" /> : <VideoIcon className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={flipCamera}
                        disabled={isScreenSharing}
                        className={`p-2.5 rounded-full bg-neutral-900/90 text-white border border-white/10 active:scale-95 transition-all ${
                          isScreenSharing ? 'opacity-50 cursor-not-allowed' : 'hover:bg-neutral-800 cursor-pointer'
                        }`}
                        title={isScreenSharing ? 'Stop screen share to flip camera' : 'Flip Camera (Front/Back)'}
                        aria-label="Flip Camera"
                      >
                        <SwitchCamera className="w-4 h-4" />
                      </button>

                      <ScreenShareButton
                        isScreenSharing={isScreenSharing}
                        canScreenShare={canScreenShare}
                        onToggle={() => {
                          toggleScreenShare();
                          setIsControlsPopoutOpen(false);
                        }}
                      />
                    </>
                  )}

                  {canPiP && (callMode === 'audio' ? sessionState === 'connected' : isRemoteVideoPlaying) && (
                    <button
                      type="button"
                      onClick={() => {
                        void togglePiP();
                        setIsControlsPopoutOpen(false);
                      }}
                      aria-pressed={isPiPActive}
                      title={isPiPActive ? 'Exit Floating Mini Window' : 'Pop Out Mini Window'}
                      className={`p-2.5 rounded-full transition-all active:scale-95 border cursor-pointer ${
                        isPiPActive
                          ? 'bg-white text-black border-white'
                          : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
                      }`}
                    >
                      <PictureInPicture2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Reaction Emotions inside Media Pop-out */}
                <div className="pt-1.5 mt-1.5 border-t border-white/10 flex items-center justify-between gap-1">
                  {['🔥', '❤️', '😂', '👏'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => sendReaction(emoji)}
                      aria-label={`Send ${emoji} reaction`}
                      className="w-8 h-8 flex items-center justify-center text-base hover:scale-125 transition-transform active:scale-95 cursor-pointer rounded-full hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Single Media Controls Button: Distinct from Top-Right Settings */}
          <button
            type="button"
            onClick={handleControlsTriggerClick}
            aria-expanded={isControlsPopoutOpen}
            title="Media Controls"
            className={`${
              expandDesktopControls ? 'md:hidden' : ''
            } relative p-2 sm:p-3 2xl:p-3.5 rounded-full transition-all active:scale-95 border cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
              isControlsPopoutOpen
                ? 'bg-white text-black border-white'
                : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
            }`}
          >
            {callMode === 'audio' ? (
              <AudioLines className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
            ) : (
              <MonitorPlay className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
            )}
            {(isAudioMuted || (callMode === 'video' && isVideoMuted) || isScreenSharing) && !isControlsPopoutOpen && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-white ring-2 ring-black" />
            )}
          </button>

          {/* Expanded All-Buttons Row (Desktop Only, toggled by triple-clicking controls button) */}
          {expandDesktopControls && (
            <div className="hidden md:flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleDesktopControlsExpanded}
                title="Collapse into single button (or triple-click)"
                aria-label="Collapse controls"
                className="p-2.5 sm:p-3 2xl:p-3.5 rounded-full bg-neutral-900/90 text-neutral-400 hover:text-white border border-white/10 hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                {callMode === 'audio' ? (
                  <AudioLines className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
                ) : (
                  <MonitorPlay className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
                )}
              </button>

              <button
                onClick={toggleAudio}
                className={`p-2 sm:p-3 2xl:p-3.5 rounded-full transition-all active:scale-95 border cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                  isAudioMuted
                    ? 'bg-white text-black border-white'
                    : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
                }`}
                title={isAudioMuted ? 'Unmute Mic (M)' : 'Mute Mic (M)'}
              >
                {isAudioMuted ? <MicOff className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />}
              </button>

              {callMode === 'video' && (
                <>
                  <button
                    onClick={toggleVideo}
                    disabled={isScreenSharing}
                    className={`p-2 sm:p-3 2xl:p-3.5 rounded-full transition-all active:scale-95 border focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                      isScreenSharing
                        ? 'bg-neutral-900/50 text-neutral-500 border-white/5 opacity-50 cursor-not-allowed'
                        : isVideoMuted
                        ? 'bg-white text-black border-white cursor-pointer'
                        : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800 cursor-pointer'
                    }`}
                    title={isScreenSharing ? 'Camera paused while screen sharing' : isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
                  >
                    {isVideoMuted ? <VideoOff className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" /> : <VideoIcon className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />}
                  </button>

                  <button
                    onClick={flipCamera}
                    disabled={isScreenSharing}
                    className={`p-2 sm:p-3 2xl:p-3.5 rounded-full bg-neutral-900/90 text-white border border-white/10 active:scale-95 transition-all focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                      isScreenSharing ? 'opacity-50 cursor-not-allowed' : 'hover:bg-neutral-800 cursor-pointer'
                    }`}
                    title={isScreenSharing ? 'Stop screen share to flip camera' : 'Flip Camera (Front/Back)'}
                  >
                    <SwitchCamera className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
                  </button>

                  <ScreenShareButton
                    isScreenSharing={isScreenSharing}
                    canScreenShare={canScreenShare}
                    onToggle={toggleScreenShare}
                  />
                </>
              )}

              {canPiP && (callMode === 'audio' ? sessionState === 'connected' : isRemoteVideoPlaying) && (
                <button
                  type="button"
                  onClick={() => void togglePiP()}
                  aria-pressed={isPiPActive}
                  title={isPiPActive ? 'Exit Floating Mini Window' : 'Pop Out Mini Window (keeps visible across tabs)'}
                  className={`p-2 sm:p-3 2xl:p-3.5 rounded-full transition-all active:scale-95 border cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                    isPiPActive
                      ? 'bg-white text-black border-white'
                      : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
                  }`}
                >
                  <PictureInPicture2 className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
                </button>
              )}
            </div>
          )}

          {/* Standalone In-Call Chat Toggle (kept as its own quick button; max 2 buttons on phone) */}
          <button
            type="button"
            onClick={() => {
              setIsControlsPopoutOpen(false);
              setIsChatOpen((prev) => !prev);
            }}
            aria-pressed={isChatOpen}
            title="Toggle Chat (C)"
            className={`relative p-2 sm:p-3 2xl:p-3.5 rounded-full transition-all active:scale-95 border cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
              isChatOpen
                ? 'bg-white text-black border-white'
                : 'bg-neutral-900/90 text-white border-white/10 hover:bg-neutral-800'
            }`}
          >
            <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-6 2xl:h-6" />
            {!isChatOpen && unreadChatCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-white text-black text-[10px] font-bold flex items-center justify-center shadow">
                {unreadChatCount > 9 ? '9+' : unreadChatCount}
              </span>
            )}
          </button>
        </div>

        {/* Right: Auto-Accept, Back (Upgrade for Free users), & Next */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 p-1 rounded-full bg-black/55 backdrop-blur-xl border border-white/10 shadow-2xl shrink-0">
          <button
            type="button"
            onClick={toggleAutoAccept}
            aria-pressed={autoAcceptTime}
            aria-label="Auto-accept incoming time extensions"
            title="Automatically accept incoming +Time requests without tapping each round"
            className={`px-2.5 py-2 sm:px-3.5 sm:py-2.5 2xl:px-4 2xl:py-3 rounded-full text-[11px] sm:text-xs 2xl:text-sm font-medium whitespace-nowrap flex items-center gap-1.5 transition-all active:scale-95 border cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
              autoAcceptTime
                ? 'bg-white text-black border-white font-semibold shadow-sm'
                : 'bg-neutral-900/90 text-neutral-200 border-white/15 hover:bg-neutral-800 hover:text-white'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 shrink-0 rounded-full ${
                autoAcceptTime ? 'bg-black' : 'bg-neutral-500'
              }`}
            />
            <span className="sm:hidden">Auto</span>
            <span className="hidden sm:inline">Auto-accept</span>
          </button>

          <button
            type="button"
            onClick={triggerBack}
            aria-label="Back to previous participant"
            title={initialUserMeta?.isPro ? 'Previous participant (←)' : 'Previous participant · Upgrade required (←)'}
            className="p-2 sm:px-3 sm:py-2.5 2xl:px-3.5 2xl:py-3 rounded-full bg-neutral-900/90 hover:bg-neutral-800 text-neutral-200 hover:text-white border border-white/15 flex items-center gap-1 active:scale-95 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <SkipBack className="w-3.5 h-3.5 sm:w-4 sm:h-4 2xl:w-5 2xl:h-5" />
            {!initialUserMeta?.isPro && <Lock className="w-2.5 h-2.5 text-neutral-400 hidden sm:inline" />}
          </button>

          <button
            onClick={() => triggerSkip(false)}
            title="Next person (N or →)"
            className="px-3.5 py-2 sm:px-5 sm:py-2.5 2xl:px-6 2xl:py-3 rounded-full bg-white hover:bg-neutral-200 text-black font-bold text-xs sm:text-sm 2xl:text-base whitespace-nowrap flex items-center gap-1.5 shadow-xl active:scale-95 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <span>Next</span>
            <FastForward className="w-3.5 h-3.5 sm:w-4 sm:h-4 2xl:w-5 2xl:h-5 fill-current" />
          </button>
        </div>
      </div>

      {/* Bottom-Center Hover Pop-Out Exit (X) */}
      <div className={`fixed bottom-0 left-1/2 -translate-x-1/2 z-40 pb-3 sm:pb-4 2xl:pb-6 pt-5 px-5 flex flex-col items-center gap-2 group ${isHudHidden ? idleHudClass : 'pointer-events-auto transition-opacity duration-300'}`}>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Supertalks"
            title="Exit Supertalks (Esc)"
            className="p-2.5 sm:p-3 2xl:p-3.5 rounded-full bg-white text-black hover:bg-neutral-200 shadow-2xl border border-white/20 cursor-pointer opacity-0 translate-y-3 scale-75 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:scale-100 group-focus-within:pointer-events-auto active:scale-95 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <X className="w-4 h-4 2xl:w-5 2xl:h-5" />
          </button>
        )}

        <span className="w-9 h-1 rounded-full bg-white/20 group-hover:bg-white/60 transition-colors" />
      </div>

      {/* Back / Rewind Upgrade Prompt Modal */}
      <AnimatePresence>
        {showBackUpgradeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowBackUpgradeModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.14 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-2xl bg-neutral-950 border border-white/15 p-5 shadow-2xl text-center"
            >
              <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center mx-auto mb-3">
                <SkipBack className="w-4 h-4 text-white" />
              </div>
              <h3 className="text-sm font-bold text-white">Go back to your last talk</h3>
              <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
                Upgrade to Supertime Pro to rewind with the left arrow key (←) and reconnect with previous participants.
              </p>
              <div className="flex gap-2 mt-5">
                <button
                  type="button"
                  onClick={() => setShowBackUpgradeModal(false)}
                  className="flex-1 py-2.5 rounded-full bg-neutral-900 border border-white/10 text-neutral-300 text-xs font-medium hover:text-white transition-colors cursor-pointer"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowBackUpgradeModal(false);
                    setIsUpgradeCheckoutOpen(true);
                  }}
                  className="flex-1 py-2.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors cursor-pointer"
                >
                  Upgrade
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <UpgradeModal
        isOpen={isUpgradeCheckoutOpen}
        onClose={() => setIsUpgradeCheckoutOpen(false)}
      />

      <ScreenShareErrorToast
        error={screenShareError}
        onDismiss={clearScreenShareError}
      />

      {directRoomId && sessionState === 'searching' && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/80 backdrop-blur-xl border border-white/15 shadow-2xl">
          <span className="text-[11px] font-medium text-neutral-200 whitespace-nowrap">
            Private room · waiting for guest
          </span>
          <button
            type="button"
            onClick={async () => {
              const url = `${window.location.origin}/supertalks?room=${encodeURIComponent(directRoomId)}&mode=${callMode}`;
              try {
                await navigator.clipboard.writeText(url);
                setCopiedDirectLink(true);
                setTimeout(() => setCopiedDirectLink(false), 2000);
              } catch {
                window.prompt('Copy this private call link:', url);
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 transition-colors cursor-pointer"
          >
            {copiedDirectLink ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
            <span>{copiedDirectLink ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>
      )}

      <RecordingConsentModal
        consentState={recordConsentState}
        partnerName={partnerMeta?.isCreator ? partnerMeta.displayName || partnerMeta.username : 'Stranger'}
        partnerAvatar={partnerMeta?.profileImage}
        callMode={callMode}
        partnerIsRecording={partnerIsRecording}
        statusMessage={recordConsentStatus}
        onAccept={() => respondToRecordConsent(true)}
        onDecline={() => respondToRecordConsent(false)}
        onCancelRequest={cancelRecordConsentRequest}
      />
    </div>
  );
}

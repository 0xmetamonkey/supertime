'use client';

import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  SwitchCamera,
  Volume2,
  Copy,
  Check,
  RefreshCw,
  Radio,
  Wifi,
  WifiOff,
  CheckCircle2,
  Activity,
  AlertTriangle,
  Play,
  RotateCcw,
  Sparkles,
  Layers,
  Monitor,
  HelpCircle,
  X,
  VolumeX,
} from 'lucide-react';
import { useWebRTC } from '@/app/hooks/useWebRTC';
import { useRouletteSocket, MatchedEvent, SignalEvent } from '@/app/hooks/useRouletteSocket';
import AudioMeter from '@/app/components/Roulette/AudioMeter';

function LocalRTCContent() {
  const searchParams = useSearchParams();
  const initialRoom = searchParams.get('room') || 'local-test';

  const [roomId, setRoomId] = useState(initialRoom);
  const [roomInput, setRoomInput] = useState(initialRoom);
  const [peerId] = useState(() => `node_${Math.random().toString(36).substring(2, 7)}`);
  const [displayName, setDisplayName] = useState(() => `Machine-${Math.floor(100 + Math.random() * 900)}`);
  
  const [copied, setCopied] = useState(false);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [peerRole, setPeerRole] = useState<'initiator' | 'receiver' | null>(null);
  const [roomStatus, setRoomStatus] = useState<'idle' | 'waiting' | 'connecting' | 'connected'>('idle');
  const [statusText, setStatusText] = useState('Initializing local devices...');
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [isPlayingTestTone, setIsPlayingTestTone] = useState(false);
  const [logs, setLogs] = useState<Array<{ id: number; time: string; text: string; type: 'info' | 'success' | 'warn' | 'error' }>>([]);

  const addLog = useCallback((text: string, type: 'info' | 'success' | 'warn' | 'error' = 'info') => {
    const time = new Date().toLocaleTimeString();
    setLogs((prev) => [{ id: Date.now() + Math.random(), time, text, type }, ...prev.slice(0, 39)]);
  }, []);

  // Video element refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  // References for signaling
  const roomIdRef = useRef<string>(roomId);
  // eslint-disable-next-line react-hooks/refs
  roomIdRef.current = roomId;
  const sendSignalRef = useRef<(roomId: string, type: 'offer' | 'answer' | 'candidate', data: any) => void>(() => {});
  const createOfferRef = useRef<() => Promise<RTCSessionDescriptionInit | null>>(async () => null);
  const handleOfferRef = useRef<(sdp: RTCSessionDescriptionInit) => Promise<RTCSessionDescriptionInit | null>>(async () => null);
  const handleAnswerRef = useRef<(sdp: RTCSessionDescriptionInit) => Promise<void>>(async () => {});
  const handleIceCandidateRef = useRef<(candidate: RTCIceCandidateInit) => Promise<void>>(async () => {});

  // WebRTC Hook
  const {
    localStream,
    remoteStream,
    connectionState,
    isAudioMuted,
    isVideoMuted,
    facingMode,
    hasCameraPermission,
    error: rtcError,
    initLocalStream,
    createOffer,
    handleOffer,
    handleAnswer,
    handleIceCandidate,
    cleanupPeerConnection,
    toggleAudio,
    toggleVideo,
    flipCamera,
  } = useWebRTC({
    mode: 'video',
    onIceCandidate: (candidate) => {
      if (candidate && roomIdRef.current) {
        addLog(`ICE Candidate generated -> sending to peer`, 'info');
        sendSignalRef.current(roomIdRef.current, 'candidate', candidate);
      }
    },
    onConnectionStateChange: (state) => {
      addLog(`WebRTC state changed: ${state}`, state === 'connected' ? 'success' : state === 'failed' ? 'error' : 'info');
      if (state === 'connected') {
        setRoomStatus('connected');
        setStatusText('P2P Direct Video & Audio Active');
      } else if (state === 'disconnected' || state === 'failed') {
        setStatusText(`WebRTC ${state}. Check network.`);
      }
    },
  });

  // Keep ref callbacks up-to-date without triggering re-renders.
  // Suppressed: written in render body intentionally so they are always
  // current before any synchronous event handler fires in the same cycle.
  // eslint-disable-next-line react-hooks/refs
  createOfferRef.current = createOffer;
  // eslint-disable-next-line react-hooks/refs
  handleOfferRef.current = handleOffer;
  // eslint-disable-next-line react-hooks/refs
  handleAnswerRef.current = handleAnswer;
  // eslint-disable-next-line react-hooks/refs
  handleIceCandidateRef.current = handleIceCandidate;

  // Socket signaling hook
  const {
    isConnected: isSocketConnected,
    joinRoom,
    sendSignal,
    skip,
  } = useRouletteSocket({
    peerId,
    onWaitingForPeer: ({ roomId: waitingRoom }) => {
      addLog(`Joined room "${waitingRoom}". Waiting for machine in other room...`, 'info');
      setRoomStatus('waiting');
      setStatusText('Waiting for 2nd machine to join this room...');
    },
    onMatched: async (match: MatchedEvent) => {
      addLog(`Matched with ${match.partnerId} as ${match.role}!`, 'success');
      setActivePartnerId(match.partnerId);
      setPeerRole(match.role);
      setRoomStatus('connecting');
      setStatusText(`Peer joined! Establishing P2P WebRTC (${match.role})...`);

      if (match.role === 'initiator') {
        setTimeout(async () => {
          try {
            addLog('Creating WebRTC Offer as initiator...', 'info');
            const offer = await createOfferRef.current();
            if (offer && roomIdRef.current === match.roomId) {
              addLog('Offer created -> sending to remote peer', 'info');
              sendSignal(match.roomId, 'offer', offer);
            }
          } catch (err: any) {
            addLog(`Error creating offer: ${err?.message || err}`, 'error');
          }
        }, 150);
      }
    },
    onSignal: async (signal: SignalEvent) => {
      try {
        if (signal.type === 'offer') {
          addLog('Received remote WebRTC Offer -> creating Answer...', 'info');
          const answer = await handleOfferRef.current(signal.data);
          if (answer && roomIdRef.current) {
            addLog('Answer created -> sending back to remote peer', 'info');
            sendSignal(roomIdRef.current, 'answer', answer);
          }
        } else if (signal.type === 'answer') {
          addLog('Received remote WebRTC Answer -> setting remote description', 'info');
          await handleAnswerRef.current(signal.data);
        } else if (signal.type === 'candidate') {
          if (signal.data) {
            await handleIceCandidateRef.current(signal.data);
          }
        }
      } catch (err: any) {
        addLog(`Error processing signal (${signal.type}): ${err?.message || err}`, 'error');
      }
    },
    onPeerLeft: () => {
      addLog('Remote peer disconnected or left room', 'warn');
      cleanupPeerConnection();
      setActivePartnerId(null);
      setRoomStatus('waiting');
      setStatusText('Remote machine disconnected. Waiting for reconnect...');
    },
    onPeerSkipped: () => {
      addLog('Remote peer left room', 'warn');
      cleanupPeerConnection();
      setActivePartnerId(null);
      setRoomStatus('waiting');
      setStatusText('Remote machine left room.');
    },
  });

  // eslint-disable-next-line react-hooks/refs
  sendSignalRef.current = sendSignal;

  // Initialize camera and microphone on mount
  useEffect(() => {
    let active = true;
    const startMedia = async () => {
      addLog('Requesting camera & microphone access...', 'info');
      try {
        const stream = await initLocalStream('user');
        if (active && stream) {
          addLog('Local camera & microphone acquired!', 'success');
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        }
      } catch (err: any) {
        if (active) {
          addLog(`Media access failed: ${err?.message || err}`, 'error');
        }
      }
    };
    startMedia();
    return () => {
      active = false;
    };
  }, [initLocalStream, addLog]);

  // Attach local stream to video element
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  // Attach remote stream to video and audio elements
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      addLog('Remote video stream attached to display', 'success');
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play().catch((err) => {
        addLog(`Remote audio auto-play policy warning: ${err?.message}`, 'warn');
      });
    }
  }, [remoteStream, addLog]);

  // Join room once socket is connected
  useEffect(() => {
    if (isSocketConnected && roomId) {
      addLog(`Socket signaling connected. Joining room: ${roomId}`, 'info');
      joinRoom(roomId, { displayName });
    }
  }, [isSocketConnected, roomId, displayName, joinRoom, addLog]);

  // Handle changing room
  const handleJoinNewRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomInput.trim() || roomInput.trim() === roomId) return;
    cleanupPeerConnection();
    setRoomId(roomInput.trim());
    setActivePartnerId(null);
    setRoomStatus('idle');
    addLog(`Switching to room: ${roomInput.trim()}`, 'info');
  };

  // Copy shareable test link for the machine in the other room
  const localIpUrl = typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3000/local-rtc?room=${encodeURIComponent(roomId)}`
    : '';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(localIpUrl);
      setCopied(true);
      addLog(`Copied share link to clipboard: ${localIpUrl}`, 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this link on the other machine:', localIpUrl);
    }
  };

  // Test Audio Tone generator: emits a crisp 440Hz test beep locally
  const playTestAudioTone = () => {
    try {
      setIsPlayingTestTone(true);
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime); // 440 Hz (A4)
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 1.2);

      addLog('Emitted local audio test tone (440Hz chime)', 'info');
      setTimeout(() => setIsPlayingTestTone(false), 1200);
    } catch (e: any) {
      setIsPlayingTestTone(false);
      addLog(`Audio tone failed: ${e?.message}`, 'error');
    }
  };

  // Manual reconnect helper
  const handleManualReconnect = () => {
    addLog('Restarting P2P WebRTC handshake...', 'info');
    cleanupPeerConnection();
    if (isSocketConnected && roomId) {
      joinRoom(roomId, { displayName });
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white font-sans flex flex-col selection:bg-emerald-500/30">
      {/* Top Navbar */}
      <header className="border-b border-neutral-800 bg-neutral-900/60 backdrop-blur-xl px-4 py-3 sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Radio className="w-5 h-5 text-black stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm tracking-wide text-white">Local WebRTC Test Bench</h1>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                LAN P2P
              </span>
            </div>
            <p className="text-xs text-neutral-400">Zero cloud relays · Direct machine-to-machine video & audio</p>
          </div>
        </div>

        {/* Server & P2P status badges */}
        <div className="flex items-center gap-2 text-xs">
          {/* Socket Signaling Badge */}
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
            isSocketConnected
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-400'
              : 'bg-rose-950/40 border-rose-500/30 text-rose-400'
          }`}>
            <span className={`w-2 h-2 rounded-full ${isSocketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
            <span>Signaling {isSocketConnected ? 'Ready (3001)' : 'Offline'}</span>
          </div>

          {/* WebRTC P2P Badge */}
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
            connectionState === 'connected'
              ? 'bg-teal-950/40 border-teal-500/30 text-teal-300'
              : connectionState === 'connecting'
              ? 'bg-amber-950/40 border-amber-500/30 text-amber-300'
              : 'bg-neutral-800/60 border-neutral-700 text-neutral-400'
          }`}>
            <Activity className="w-3.5 h-3.5" />
            <span>P2P: {connectionState}</span>
          </div>

          <button
            onClick={() => setShowTroubleshoot(!showTroubleshoot)}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-300 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-neutral-400" />
            <span>LAN Guide</span>
          </button>
        </div>
      </header>

      {/* LAN Instructions & Share Bar */}
      <div className="bg-neutral-900/40 border-b border-neutral-800/60 px-4 py-2.5">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Room Selector Form */}
          <form onSubmit={handleJoinNewRoom} className="flex items-center gap-2">
            <span className="text-neutral-400 font-medium">Room:</span>
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="e.g. office-test"
              className="bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-emerald-500 w-32"
            />
            {roomInput.trim() !== roomId && (
              <button
                type="submit"
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium transition-colors"
              >
                Switch
              </button>
            )}
            <span className="text-neutral-500 text-[11px] ml-1">ID: {peerId}</span>
          </form>

          {/* Quick Share Link for Machine B */}
          <div className="flex items-center gap-2 bg-neutral-950/80 border border-neutral-800 rounded-lg px-3 py-1.5">
            <span className="text-neutral-400 text-[11px]">Open on 2nd Machine:</span>
            <code className="text-emerald-400 font-mono text-[11px] select-all">{localIpUrl || 'http://192.168.1.107:3000/local-rtc'}</code>
            <button
              onClick={handleCopyLink}
              className="ml-2 flex items-center gap-1 text-neutral-300 hover:text-white px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 transition-colors"
              title="Copy URL"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span className="text-[10px]">{copied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* LAN Camera Permission Troubleshooting Guide (Dropdown / Banner) */}
      <AnimatePresence>
        {showTroubleshoot && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-emerald-950/20 border-b border-emerald-500/20 px-4 py-3"
          >
            <div className="max-w-6xl mx-auto flex items-start justify-between gap-4">
              <div className="space-y-1.5 text-xs text-neutral-300">
                <div className="flex items-center gap-2 font-semibold text-emerald-400">
                  <AlertTriangle className="w-4 h-4 text-emerald-400" />
                  <span>Important for the Machine in the Other Room (Camera & Mic Permissions)</span>
                </div>
                <p className="text-neutral-300 leading-relaxed">
                  Browsers (Chrome, Edge, Brave) allow camera/mic on <code className="text-emerald-300 bg-neutral-900 px-1 py-0.5 rounded">localhost</code> without HTTPS, but when accessing over a local IP (e.g. <code className="text-emerald-300 bg-neutral-900 px-1 py-0.5 rounded">http://192.168.1.107:3000</code>), Chrome blocks camera permissions by default unless you enable this 5-second setting:
                </p>
                <ol className="list-decimal list-inside space-y-1 text-neutral-400 pl-1">
                  <li>On the second machine, open: <code className="text-white select-all bg-neutral-900 px-1 py-0.5 rounded">chrome://flags/#unsafely-treat-insecure-origin-as-secure</code></li>
                  <li>Paste this server URL: <code className="text-emerald-300 font-mono select-all bg-neutral-900 px-1 py-0.5 rounded">{typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:3000` : 'http://192.168.1.107:3000'}</code></li>
                  <li>Change the dropdown to <strong>Enabled</strong> and click <strong>Relaunch</strong>. Camera and microphone will now work instantly!</li>
                </ol>
              </div>
              <button
                onClick={() => setShowTroubleshoot(false)}
                className="text-neutral-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Video Stage */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 flex flex-col gap-4">
        {/* Status Notification Bar */}
        <div className="flex items-center justify-between bg-neutral-900/50 border border-neutral-800 rounded-xl px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${
              roomStatus === 'connected' ? 'bg-emerald-400' : roomStatus === 'waiting' ? 'bg-amber-400 animate-ping' : 'bg-neutral-500'
            }`} />
            <span className="font-medium text-neutral-200">{statusText}</span>
          </div>
          {activePartnerId && (
            <div className="flex items-center gap-2 text-neutral-400 text-[11px]">
              <span>Partner: <span className="font-mono text-emerald-400">{activePartnerId}</span></span>
              <span>•</span>
              <span className="capitalize text-neutral-300">Role: {peerRole}</span>
            </div>
          )}
        </div>

        {/* Video Grid (Local & Remote) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-[420px]">
          {/* LOCAL STREAM CARD */}
          <div className="relative bg-neutral-900 rounded-2xl border border-neutral-800 overflow-hidden flex flex-col shadow-xl">
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-xs font-semibold text-white border border-white/10 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                This Machine (Local)
              </span>
              <span className="text-[11px] text-neutral-400 bg-black/40 px-2 py-0.5 rounded">
                {displayName}
              </span>
            </div>

            {/* Audio meter on local camera feed */}
            <div className="absolute top-3 right-3 z-10">
              <AudioMeter stream={localStream} isMuted={isAudioMuted} className="bg-black/60 backdrop-blur-md border border-white/10 px-2 py-1 rounded-lg" />
            </div>

            {/* Local Video Tag */}
            <div className="flex-1 w-full h-full relative flex items-center justify-center bg-black min-h-[280px]">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''} ${isVideoMuted ? 'hidden' : 'block'}`}
              />
              {isVideoMuted && (
                <div className="flex flex-col items-center justify-center gap-2 text-neutral-500">
                  <VideoOff className="w-10 h-10 stroke-[1.5]" />
                  <span className="text-xs">Camera is off</span>
                </div>
              )}
              {!hasCameraPermission && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-neutral-950/90 text-neutral-300 space-y-2">
                  <AlertTriangle className="w-8 h-8 text-amber-400" />
                  <p className="font-semibold text-sm">Camera Permission Needed</p>
                  <p className="text-xs text-neutral-400 max-w-sm">
                    {rtcError || 'Please allow camera and mic permissions in the browser to start testing.'}
                  </p>
                  <button
                    onClick={() => initLocalStream('user')}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                  >
                    Grant Permissions
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Local Indicators */}
            <div className="px-4 py-2 bg-neutral-900/90 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
              <span>{isAudioMuted ? 'Mic Muted' : 'Mic Active'}</span>
              <span>{facingMode === 'user' ? 'Front Camera' : 'Rear Camera'}</span>
            </div>
          </div>

          {/* REMOTE STREAM CARD */}
          <div className="relative bg-neutral-900 rounded-2xl border border-neutral-800 overflow-hidden flex flex-col shadow-xl">
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-xs font-semibold text-white border border-white/10 flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${connectionState === 'connected' ? 'bg-emerald-400' : 'bg-neutral-500'}`} />
                Other Machine (Remote)
              </span>
              {activePartnerId && (
                <span className="text-[11px] text-emerald-400 font-mono bg-black/40 px-2 py-0.5 rounded">
                  {activePartnerId}
                </span>
              )}
            </div>

            {/* Remote Audio Meter */}
            <div className="absolute top-3 right-3 z-10">
              <AudioMeter stream={remoteStream} className="bg-black/60 backdrop-blur-md border border-white/10 px-2 py-1 rounded-lg" />
            </div>

            {/* Remote Video Tag */}
            <div className="flex-1 w-full h-full relative flex items-center justify-center bg-black min-h-[280px]">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`w-full h-full object-cover ${connectionState === 'connected' ? 'block' : 'hidden'}`}
              />
              {/* Invisible dedicated remote audio player to ensure sound plays even if video tag is hidden */}
              <audio ref={remoteAudioRef} autoPlay playsInline />

              {connectionState !== 'connected' && (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-neutral-400">
                  <div className="w-14 h-14 rounded-2xl bg-neutral-800/60 border border-neutral-700/60 flex items-center justify-center">
                    <Monitor className="w-7 h-7 text-neutral-400" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-white text-sm">
                      {roomStatus === 'waiting' ? 'Waiting for 2nd machine...' : 'No Remote Peer Connected'}
                    </h3>
                    <p className="text-xs text-neutral-400 max-w-xs">
                      Open <code className="text-emerald-400 bg-neutral-900 px-1 py-0.5 rounded select-all font-mono text-[11px]">{localIpUrl || 'http://192.168.1.107:3000/local-rtc'}</code> on the machine in the other room.
                    </p>
                  </div>
                  <button
                    onClick={handleCopyLink}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors shadow-lg shadow-emerald-600/20"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link for 2nd Machine</span>
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Remote Indicators */}
            <div className="px-4 py-2 bg-neutral-900/90 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
              <span>ICE Status: {connectionState}</span>
              <span>Audio Routing: Direct WebRTC</span>
            </div>
          </div>
        </div>

        {/* Media Controls Toolbar */}
        <div className="bg-neutral-900/80 border border-neutral-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2">
            {/* Mic Toggle */}
            <button
              onClick={toggleAudio}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-md ${
                isAudioMuted
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
              }`}
            >
              {isAudioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-400" />}
              <span>{isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
            </button>

            {/* Video Toggle */}
            <button
              onClick={toggleVideo}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-md ${
                isVideoMuted
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
              }`}
            >
              {isVideoMuted ? <VideoOff className="w-4 h-4" /> : <VideoIcon className="w-4 h-4 text-emerald-400" />}
              <span>{isVideoMuted ? 'Enable Cam' : 'Disable Cam'}</span>
            </button>

            {/* Camera Flip (Mobile / Laptop) */}
            <button
              onClick={flipCamera}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold transition-all"
              title="Flip Camera (Front/Rear)"
            >
              <SwitchCamera className="w-4 h-4 text-neutral-400" />
              <span>Flip Cam</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Audio Test Tone Generator */}
            <button
              onClick={playTestAudioTone}
              disabled={isPlayingTestTone}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-all"
              title="Play 440Hz test chime through audio speakers"
            >
              <Volume2 className={`w-4 h-4 ${isPlayingTestTone ? 'animate-bounce text-emerald-400' : ''}`} />
              <span>{isPlayingTestTone ? 'Beeping...' : 'Test Speaker Chime'}</span>
            </button>

            {/* Manual Reconnect / ICE Restart */}
            <button
              onClick={handleManualReconnect}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold transition-all"
              title="Restart WebRTC Handshake"
            >
              <RotateCcw className="w-4 h-4 text-neutral-400" />
              <span>Reconnect</span>
            </button>
          </div>
        </div>

        {/* Live Diagnostics & Handshake Log (Collapsible / Real-time) */}
        <div className="bg-neutral-900/50 border border-neutral-800/80 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <h2 className="text-xs font-bold text-neutral-200 uppercase tracking-wider">Live WebRTC Diagnostic Logs</h2>
            </div>
            <span className="text-[11px] text-neutral-500">{logs.length} events recorded</span>
          </div>

          <div className="font-mono text-[11px] space-y-1 max-h-36 overflow-y-auto pr-2 select-text scrollbar-thin">
            {logs.length === 0 ? (
              <p className="text-neutral-500 italic">No events yet. Signaling and WebRTC state changes will display here live.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-neutral-500 text-[10px] shrink-0">{log.time}</span>
                  <span
                    className={
                      log.type === 'success'
                        ? 'text-emerald-400'
                        : log.type === 'error'
                        ? 'text-rose-400 font-bold'
                        : log.type === 'warn'
                        ? 'text-amber-400'
                        : 'text-neutral-300'
                    }
                  >
                    {log.text}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LocalRTCClient() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 text-white flex items-center justify-center text-sm font-sans">
          Loading Local WebRTC Test Bench...
        </div>
      }
    >
      <LocalRTCContent />
    </Suspense>
  );
}

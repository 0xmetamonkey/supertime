'use client';

import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Mic, MicOff, Video, VideoOff, Phone, WifiOff, Maximize2, Minimize2, MoreHorizontal, Volume2, Circle, Smile } from 'lucide-react';
import { useWebRTC } from '@/app/hooks/useWebRTC';
import { useIdleVisibility } from '@/app/hooks/useIdleVisibility';
import { useGlobalCall } from './GlobalCallContext';
import { startRingbackTone } from '@/app/utils/soundEffects';
import CameraMicSettingsButton from '../CameraMicSettingsButton';
import AcousticPresenceFace from './AcousticPresenceFace';

export interface WebRTCCallStageProps {
  channelName: string;
  uid: string | number;
  type: string | null;
  creatorEmail?: string;
  isCreator?: boolean;
  onDisconnect: () => void;
  onSaveArtifact?: (url: string) => void;
  onPeerJoined?: () => void;
  onPeerLeft?: () => void;
}

export default function WebRTCCallStage({
  channelName,
  uid,
  type,
  isCreator,
  onDisconnect,
  onPeerJoined,
  onPeerLeft,
}: WebRTCCallStageProps) {
  const isVideo = type !== 'audio';
  const mountTimeRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const [connectMs, setConnectMs] = useState<number | null>(null);
  const [statusText, setStatusText] = useState<string>('Starting camera & mic...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [pipCorner, setPipCorner] = useState<'tl' | 'tr' | 'bl' | 'br'>('br');
  const [isSwapped, setIsSwapped] = useState(false);
  const [pipSize, setPipSize] = useState<'sm' | 'md' | 'lg' | 'half'>('sm');
  const [layoutMode, setLayoutMode] = useState<'pip' | 'equal'>('pip');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isEarpiece, setIsEarpiece] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const { activeCall, isMinimized: globalMinimized, startCall, minimizeCall, expandCall } = useGlobalCall();
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(55);
  const { isIdle } = useIdleVisibility({ enabled: true, timeoutMs: 3500 });
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const {
    localStream,
    remoteStream,
    isAudioMuted,
    isVideoMuted,
    mediaDevices,
    selectedCameraId,
    selectedMicId,
    isSwitchingDevice,
    switchDevice,
    initLocalStream,
    createOffer,
    handleOffer,
    handleAnswer,
    handleIceCandidate,
    toggleAudio,
    toggleVideo,
    cleanupPeerConnection,
  } = useWebRTC({
    mode: isVideo ? 'video' : 'audio',
    onIceCandidate: (candidate) => {
      socketRef.current?.emit('signal', {
        roomId: channelName,
        type: 'candidate',
        data: candidate,
      });
    },
    onConnectionStateChange: (state) => {
      const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - mountTimeRef.current);
      console.log(`[WebRTC SuperCall] Connection state: ${state} (${elapsed}ms)`);
      if (state === 'connected') {
        setIsConnected(true);
        setConnectMs(elapsed);
        setStatusText('Connected');
        onPeerJoined?.();
      } else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
        setIsConnected(false);
        if (state === 'failed') {
          setErrorMessage('WebRTC connection failed. Try switching to Agora or rejoining.');
        }
      }
    },
  });

  // Play caller ringback tone while waiting for peer
  useEffect(() => {
    if (isConnected || remoteStream) return;
    const tone = startRingbackTone();
    return () => {
      tone.stop();
    };
  }, [isConnected, remoteStream]);

  // Attach local stream to preview video
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  // Attach remote stream to video/audio elements
  useEffect(() => {
    if (!remoteStream) return;
    if (isVideo && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (!isVideo && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, isVideo]);

  // Main signaling + media lifecycle
  useEffect(() => {
    let active = true;
    const t0 = mountTimeRef.current;

    const init = async () => {
      try {
        await initLocalStream();
        if (!active) return;
        console.log(`[WebRTC SuperCall] Local media ready (${Math.round(performance.now() - t0)}ms)`);
        setStatusText('Connecting to signaling...');

        const socketUrl =
          process.env.NEXT_PUBLIC_ROULETTE_SOCKET_URL ||
          (typeof window !== 'undefined' ? window.location.origin : '');

        const socket = io(socketUrl, {
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 5,
        });
        socketRef.current = socket;

        socket.on('connect', () => {
          if (!active) return;
          console.log(`[WebRTC SuperCall] Socket connected (${Math.round(performance.now() - t0)}ms)`);
          setStatusText('Waiting for peer...');
          socket.emit('join_room', {
            roomId: channelName,
            peerId: String(uid || 'anonymous'),
            mode: isVideo ? 'video' : 'audio',
            isCreator: Boolean(isCreator),
          });
        });

        socket.on('matched', async (data: { role: 'initiator' | 'receiver' }) => {
          if (!active) return;
          console.log(`[WebRTC SuperCall] Matched as ${data.role} (${Math.round(performance.now() - t0)}ms)`);
          setStatusText('Negotiating peer connection...');

          if (data.role === 'initiator') {
            const offer = await createOffer();
            if (offer) {
              socket.emit('signal', {
                roomId: channelName,
                type: 'offer',
                data: offer,
              });
            }
          }
        });

        socket.on('signal', async (payload: { type: string; data: any }) => {
          if (!active) return;
          if (payload.type === 'offer') {
            const answer = await handleOffer(payload.data);
            if (answer) {
              socket.emit('signal', {
                roomId: channelName,
                type: 'answer',
                data: answer,
              });
            }
          } else if (payload.type === 'answer') {
            await handleAnswer(payload.data);
          } else if (payload.type === 'candidate') {
            await handleIceCandidate(payload.data);
          }
        });

        socket.on('partner_left', () => {
          if (!active) return;
          setIsConnected(false);
          setStatusText('Peer left the call');
          onPeerLeft?.();
        });

        socket.on('reaction', (data: { emoji?: string }) => {
          if (!active || !data?.emoji) return;
          setFloatingReaction(data.emoji);
          setTimeout(() => setFloatingReaction(null), 1800);
        });

        socket.on('connect_error', (err) => {
          if (!active) return;
          console.error('[WebRTC SuperCall] Socket error:', err);
          setErrorMessage('Signaling server unreachable. Check NEXT_PUBLIC_ROULETTE_SOCKET_URL.');
        });
      } catch (err: any) {
        if (!active) return;
        console.error('[WebRTC SuperCall] Init error:', err);
        setErrorMessage(err?.message || 'Failed to start camera/microphone.');
      }
    };

    init();

    return () => {
      active = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
      cleanupPeerConnection();
    };
  }, [channelName, uid, isVideo, isCreator]);

  const handleHangup = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    socketRef.current?.disconnect();
    cleanupPeerConnection();
    onDisconnect();
  };

  const sendReaction = (emoji: string) => {
    setFloatingReaction(emoji);
    setTimeout(() => setFloatingReaction(null), 1800);
    socketRef.current?.emit('reaction', { roomId: channelName, emoji });
    setShowMoreMenu(false);
  };

  const toggleRecording = () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const stream = remoteStream || localStream;
    if (!stream || typeof MediaRecorder === 'undefined') return;
    try {
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `supercall-${channelName}.webm`;
        a.click();
        URL.revokeObjectURL(url);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch (err) {
      console.error('[WebRTC SuperCall] Recording error:', err);
    }
    setShowMoreMenu(false);
  };

  // Auto Browser PiP when switching tabs (Supertalks philosophy)
  useEffect(() => {
    if (!isVideo) return;
    const enterPiP = async () => {
      const videoEl = (remoteStream ? remoteVideoRef.current : localVideoRef.current) as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<void> }) | null;
      if (!videoEl || videoEl.readyState < 2) return;
      try {
        if (!document.pictureInPictureElement && videoEl.requestPictureInPicture) {
          await videoEl.requestPictureInPicture();
        }
      } catch {
        // Browser may require prior user gesture
      }
    };

    const handleVisibility = async () => {
      if (document.hidden) {
        await enterPiP();
      } else if (document.pictureInPictureElement) {
        try {
          await document.exitPictureInPicture();
        } catch {
          // ignore
        }
      }
    };

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('enterpictureinpicture' as MediaSessionAction, enterPiP);
      } catch {
        // ignore unsupported action
      }
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('enterpictureinpicture' as MediaSessionAction, null);
        } catch {
          // ignore
        }
      }
    };
  }, [isVideo, remoteStream]);

  const toggleAudioRoute = async () => {
    const next = !isEarpiece;
    setIsEarpiece(next);
    const el = (isVideo ? remoteVideoRef.current : remoteAudioRef.current) as (HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (el?.setSinkId) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        if (outputs.length > 1) {
          await el.setSinkId(next ? outputs[1].deviceId : outputs[0].deviceId);
        }
      } catch {
        // Fallback silently on browsers without setSinkId permission
      }
    }
    setShowMoreMenu(false);
  };

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, moved: false };
    setDragOffset({ x: 0, y: 0 });
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStartRef.current.moved = true;
    }
    setDragOffset({ x: dx, y: dy });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const wasMoved = dragStartRef.current.moved;
    dragStartRef.current = null;
    setDragOffset(null);

    if (wasMoved && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const isRight = e.clientX > rect.left + rect.width / 2;
      const isBottom = e.clientY > rect.top + rect.height / 2;
      setPipCorner(isBottom ? (isRight ? 'br' : 'bl') : (isRight ? 'tr' : 'tl'));
    } else if (!wasMoved) {
      setIsSwapped((prev) => !prev);
    }
  };

  const cornerClasses: Record<'tl' | 'tr' | 'bl' | 'br', string> = {
    tl: 'top-0 left-0',
    tr: 'top-0 right-0',
    bl: 'bottom-0 left-0',
    br: 'bottom-0 right-0',
  };

  const pipSizeClasses: Record<'sm' | 'md' | 'lg' | 'half', string> = {
    sm: 'w-32 h-44 md:w-56 md:h-36',
    md: 'w-44 h-60 md:w-72 md:h-44',
    lg: 'w-56 h-76 md:w-96 md:h-60',
    half: 'w-full h-1/2 md:w-1/2 md:h-1/2',
  };

  const cyclePipSize = () => {
    if (layoutMode === 'equal') {
      setLayoutMode('pip');
      setPipSize('sm');
      return;
    }
    if (pipSize === 'sm') setPipSize('md');
    else if (pipSize === 'md') setPipSize('lg');
    else if (pipSize === 'lg') setPipSize('half');
    else setLayoutMode('equal');
  };

  const mainStream = isSwapped ? localStream : remoteStream;
  const pipStream = isSwapped ? remoteStream : localStream;
  const mainIsLocal = isSwapped;

  if (isMinimized || (activeCall && globalMinimized)) {
    return (
      <div className="relative w-full h-full rounded-2xl overflow-hidden bg-zinc-900 flex items-center justify-center group">
        {isVideo && (remoteStream || localStream) ? (
          <video
            ref={remoteStream ? remoteVideoRef : localVideoRef}
            autoPlay
            muted={!remoteStream}
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <AcousticPresenceFace status={isConnected ? 'live' : 'awaiting'} />
        )}
        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsMinimized(false);
              if (activeCall) expandCall();
            }}
            className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white"
            title="Expand call"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleHangup}
            className="p-2 rounded-full bg-red-500/80 hover:bg-red-600 text-white"
            title="End call"
          >
            <Phone className="w-4 h-4 rotate-[135deg]" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className="relative w-full h-full flex-1 bg-[#070709] text-white flex flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Primary stage: Equal split OR Full-screen + PiP */}
      {isVideo ? (
        layoutMode === 'equal' ? (
          <div className="w-full h-full grid grid-cols-1 md:grid-cols-2 bg-black">
            <div className="relative w-full h-full overflow-hidden border-b md:border-b-0 md:border-r border-white/10 flex items-center justify-center">
              {remoteStream ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <p className="text-sm font-medium text-white/60">Waiting for them</p>
              )}
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-medium text-white/85">
                Peer
              </div>
            </div>
            <div className="relative w-full h-full overflow-hidden flex items-center justify-center bg-zinc-950">
              {localStream && (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover -scale-x-100"
                />
              )}
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-medium text-white/85">
                You
              </div>
              <button
                type="button"
                onClick={cyclePipSize}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition"
                title="Switch back to PiP"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : mainStream ? (
          <video
            ref={mainIsLocal ? localVideoRef : remoteVideoRef}
            autoPlay
            muted={mainIsLocal}
            playsInline
            className={`w-full h-full object-cover ${mainIsLocal ? '-scale-x-100' : ''}`}
          />
        ) : (
          <p className="text-sm font-medium tracking-wide text-white/60">Waiting for them</p>
        )
      ) : (
        <div className="flex flex-col items-center gap-4">
          <AcousticPresenceFace status={isConnected ? 'live' : 'awaiting'} />
          <p className="text-sm text-white/70">{statusText}</p>
          <audio ref={remoteAudioRef} autoPlay playsInline />
        </div>
      )}

      {/* Draggable corner-snapping rectangular PiP */}
      {isVideo && layoutMode === 'pip' && (
        <div
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          style={
            dragOffset
              ? { transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`, transition: 'none' }
              : { transition: 'all 220ms cubic-bezier(0.22, 1, 0.36, 1)' }
          }
          className={`group absolute ${cornerClasses[pipCorner]} z-20 ${pipSizeClasses[pipSize]} overflow-hidden border border-white/15 bg-zinc-900/90 shadow-2xl cursor-grab active:cursor-grabbing touch-none flex items-center justify-center`}
        >
          {pipStream ? (
            <video
              ref={mainIsLocal ? remoteVideoRef : localVideoRef}
              autoPlay
              muted={!mainIsLocal}
              playsInline
              className={`w-full h-full object-cover ${!mainIsLocal ? '-scale-x-100' : ''}`}
            />
          ) : (
            <span className="text-[11px] text-white/50 font-medium px-2 text-center">Waiting for them</span>
          )}
          <div className="absolute top-2 right-2 flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={cyclePipSize}
              className="p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white"
              title="Cycle size (sm / md / lg / half / equal)"
            >
              {pipSize === 'half' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/55 text-[10px] font-medium text-white/80">
            {mainIsLocal ? 'Peer' : 'You'}
          </div>
        </div>
      )}

      {/* Error banner */}
      {errorMessage && (
        <div className="absolute top-16 left-4 right-4 z-30 flex flex-col sm:flex-row items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-red-500/90 text-white text-xs font-medium shadow-lg text-center">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {(errorMessage.toLowerCase().includes('camera') || errorMessage.toLowerCase().includes('permission')) && (
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                initLocalStream().catch((err: any) =>
                  setErrorMessage(err?.message || 'Camera/microphone permission denied.')
                );
              }}
              className="px-3 py-1 rounded-full bg-white text-black font-semibold text-xs hover:bg-white/90 transition"
            >
              Allow Camera &amp; Mic
            </button>
          )}
        </div>
      )}

      {/* Quiet Time & Credits Nudge (only shown in final 60s) */}
      {remainingSeconds !== null && remainingSeconds <= 60 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-xl border border-white/15 text-xs text-white/85 shadow-lg">
          <span>{remainingSeconds}s left</span>
          <button
            type="button"
            onClick={() => setRemainingSeconds((prev) => (prev ?? 0) + 300)}
            className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-medium transition"
          >
            +5 min
          </button>
        </div>
      )}

      {/* Floating reaction */}
      {floatingReaction && (
        <div className="absolute inset-0 z-30 pointer-events-none flex items-center justify-center">
          <span className="text-6xl animate-bounce drop-shadow-2xl">{floatingReaction}</span>
        </div>
      )}

      {/* Minimal Controls */}
      <div
        className={`absolute bottom-4 pb-[env(safe-area-inset-bottom)] z-20 flex flex-col items-center gap-2 max-w-[calc(100vw-1.5rem)] transition-opacity duration-300 ${
          !isIdle || showMoreMenu ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {showMoreMenu && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-2xl sm:rounded-full bg-black/85 backdrop-blur-xl border border-white/15 shadow-2xl max-w-[calc(100vw-1.5rem)]">
            <CameraMicSettingsButton
              menuPlacement="top"
              mode={isVideo ? 'video' : 'audio'}
              videoDevices={mediaDevices.filter((d) => d.kind === 'videoinput')}
              audioDevices={mediaDevices.filter((d) => d.kind === 'audioinput')}
              selectedVideoId={selectedCameraId}
              selectedAudioId={selectedMicId}
              onVideoChange={(id) => switchDevice('video', id)}
              onAudioChange={(id) => switchDevice('audio', id)}
              isSwitchingDevice={isSwitchingDevice}
            />
            <button
              onClick={toggleAudioRoute}
              className={`p-2.5 rounded-full transition ${isEarpiece ? 'bg-sky-500 text-white' : 'bg-white/10 hover:bg-white/20'}`}
              title={isEarpiece ? 'Earpiece / Alt output' : 'Speaker'}
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              onClick={toggleRecording}
              className={`p-2.5 rounded-full transition ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-white/10 hover:bg-white/20'}`}
              title={isRecording ? 'Stop recording' : 'Record call'}
            >
              <Circle className="w-4 h-4 fill-current" />
            </button>
            <div className="h-5 w-px bg-white/15 mx-0.5" />
            {['❤️', '🔥', '😂', '👏', '✨'].map((emoji) => (
              <button
                key={emoji}
                onClick={() => sendReaction(emoji)}
                className="p-1.5 rounded-full hover:bg-white/15 transition text-base leading-none"
                title={`Send ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-black/65 backdrop-blur-xl border border-white/10 shadow-2xl">
          <button
            onClick={toggleAudio}
            className={`p-3 rounded-full transition ${!isAudioMuted ? 'bg-white/15 hover:bg-white/25' : 'bg-red-500 hover:bg-red-600'}`}
            title={!isAudioMuted ? 'Mute' : 'Unmute'}
          >
            {!isAudioMuted ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </button>

          {isVideo && (
            <button
              onClick={toggleVideo}
              className={`p-3 rounded-full transition ${!isVideoMuted ? 'bg-white/15 hover:bg-white/25' : 'bg-red-500 hover:bg-red-600'}`}
              title={!isVideoMuted ? 'Turn off camera' : 'Turn on camera'}
            >
              {!isVideoMuted ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>
          )}

          <button
            onClick={() => setShowMoreMenu((prev) => !prev)}
            className={`p-3 rounded-full transition ${showMoreMenu ? 'bg-white text-black' : 'bg-white/15 hover:bg-white/25 text-white'}`}
            title="Filters, Audio, Record & Reactions"
          >
            {showMoreMenu ? <Smile className="w-5 h-5" /> : <MoreHorizontal className="w-5 h-5" />}
          </button>

          <button
            onClick={() => {
              if (activeCall) {
                minimizeCall();
              } else {
                startCall({
                  channelName,
                  uid,
                  type,
                  isCreator,
                  returnPath: typeof window !== 'undefined' ? window.location.pathname + window.location.search : undefined,
                });
                minimizeCall();
              }
            }}
            className="p-3 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
            title="Minimize to corner"
          >
            <Minimize2 className="w-5 h-5" />
          </button>

          <button
            onClick={handleHangup}
            className="px-4 py-3 rounded-full bg-red-500/20 hover:bg-red-500/35 border border-red-400/30 text-red-300 transition flex items-center justify-center"
            title="End call"
          >
            <Phone className="w-5 h-5 rotate-[135deg]" />
          </button>
        </div>
      </div>
    </div>
  );
}

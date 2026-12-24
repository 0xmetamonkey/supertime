'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  CameraFilterId,
  FilteredVideoPipeline,
  createFilteredVideoPipeline,
  persistCameraFilter,
  readSavedCameraFilter,
} from '@/app/utils/cameraFilters';
import {
  FaceMaskId,
  persistFaceMask,
  readSavedFaceMask,
} from '@/app/utils/faceMaskRenderer';

export interface UseWebRTCOptions {
  onIceCandidate?: (candidate: RTCIceCandidate) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  iceServers?: RTCConfiguration;
  initialStream?: MediaStream | null;
  mode?: 'video' | 'audio';
  /** Device chosen for the camera (from the lobby / landing page). */
  preferredCameraId?: string;
  /** Device chosen for the microphone (from the lobby / landing page). */
  preferredMicId?: string;
}

const SAVED_CAM_KEY = 'supertime_selected_cam';
const SAVED_MIC_KEY = 'supertime_selected_mic';

/** Device the user picked earlier, if any (shared with the landing page). */
function readSavedDeviceId(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

const DEFAULT_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

/**
 * A peer connection older than this is never reused — its ICE candidates
 * (and any relay allocation) may already be stale.
 */
const WARM_PC_MAX_AGE_MS = 90_000;

// Module-level short-lived ICE server cache (Cloudflare TURN keys have 24h TTL)
let cachedIceServers: RTCIceServer[] | null = null;
let cachedIceExpiresAt = 0;
let inFlightIcePromise: Promise<RTCIceServer[]> | null = null;

async function fetchPooledIceServers(): Promise<RTCIceServer[]> {
  if (typeof window === 'undefined') {
    return DEFAULT_ICE_SERVERS.iceServers || [];
  }

  const now = Date.now();
  if (cachedIceServers && now < cachedIceExpiresAt) {
    return cachedIceServers;
  }

  if (inFlightIcePromise) {
    return inFlightIcePromise;
  }

  inFlightIcePromise = fetch('/api/turn', {
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`TURN API returned ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
        cachedIceServers = data.iceServers;
        // Refresh halfway through TTL (12h) or minimum 1h
        const ttlMs = (typeof data.ttl === 'number' ? data.ttl : 86400) * 500;
        cachedIceExpiresAt = Date.now() + Math.max(ttlMs, 3600_000);
        console.log('[WebRTC] Loaded pooled ICE/TURN servers from:', data.providers);
        return data.iceServers as RTCIceServer[];
      }
      throw new Error('Empty iceServers list');
    })
    .catch((err) => {
      console.warn('[WebRTC] TURN fetch fallback to default STUN servers:', err);
      return DEFAULT_ICE_SERVERS.iceServers || [];
    })
    .finally(() => {
      inFlightIcePromise = null;
    });

  return inFlightIcePromise;
}

/**
 * Starts the pooled ICE/TURN fetch ahead of time — call this while the user is
 * still in the lobby. Without it the first prewarm in RouletteStage has to wait
 * on the round trip, so the peer connection is created after the match instead
 * of before it and the prewarm buys nothing.
 */
export function prefetchIceConfig() {
  if (typeof window === 'undefined') return;
  fetchPooledIceServers().catch(() => {});
}

/**
 * Generates a synthetic animated canvas video stream with optional real/silent audio.
 * Prevents local multi-tab testing failures on Windows when another tab locks the physical webcam.
 */
function createSyntheticMediaStream(label = 'Local Peer (Cam Busy)'): MediaStream {
  if (typeof window === 'undefined') return new MediaStream();

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');

  let hue = Math.floor(Math.random() * 360);
  let frame = 0;

  const draw = () => {
    if (!ctx) return;
    frame++;
    hue = (hue + 0.6) % 360;

    const grad = ctx.createLinearGradient(0, 0, 640, 480);
    grad.addColorStop(0, `hsl(${hue}, 65%, 15%)`);
    grad.addColorStop(1, `hsl(${(hue + 60) % 360}, 75%, 10%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 480);

    const radius = 75 + Math.sin(frame * 0.08) * 12;
    ctx.beginPath();
    ctx.arc(320, 200, radius, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${hue}, 80%, 45%)`;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.font = 'bold 44px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', 320, 200);

    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(label, 320, 310);

    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('● Virtual Cam Feed (Hardware Cam Locked)', 320, 340);

    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(new Date().toLocaleTimeString(), 320, 370);
  };

  draw();
  const timer = setInterval(draw, 1000 / 25);

  const stream = canvas.captureStream(25);
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    const origStop = videoTrack.stop.bind(videoTrack);
    videoTrack.stop = () => {
      clearInterval(timer);
      origStop();
    };
  }

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      const audioCtx = new AudioCtx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      gain.gain.value = 0.0001;
      const dst = audioCtx.createMediaStreamDestination();
      osc.connect(gain);
      gain.connect(dst);
      osc.start();
      const audioTrack = dst.stream.getAudioTracks()[0];
      if (audioTrack) stream.addTrack(audioTrack);
    }
  } catch (e) {
    console.warn('[WebRTC] Synthetic audio generator note:', e);
  }

  return stream;
}

/** Finds an RTCRtpSender for `kind` even when `sender.track` is temporarily null. */
function findSenderByKind(pc: RTCPeerConnection, kind: 'audio' | 'video'): RTCRtpSender | undefined {
  const transceiver = pc
    .getTransceivers()
    .find((t) => t.sender?.track?.kind === kind || t.receiver?.track?.kind === kind);
  if (transceiver?.sender) return transceiver.sender;
  return pc.getSenders().find((s) => s.track?.kind === kind);
}

export function useWebRTC(options?: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(() => {
    if (options?.initialStream && options.initialStream.active) {
      return options.initialStream;
    }
    return null;
  });
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>('new');
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(() => {
    if (options?.initialStream && options.initialStream.active) {
      return true;
    }
    return null;
  });
  const [error, setError] = useState<string | null>(null);

  // ---- Device selection (in-call camera / microphone pickers) ----
  const [mediaDevices, setMediaDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [isSwitchingDevice, setIsSwitchingDevice] = useState<boolean>(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [cameraFilter, setCameraFilterState] = useState<CameraFilterId>(() => readSavedCameraFilter());
  const [faceMask, setFaceMaskState] = useState<FaceMaskId>(() => readSavedFaceMask());
  const [isScreenSharing, setIsScreenSharing] = useState<boolean>(false);
  const [canScreenShare, setCanScreenShare] = useState<boolean>(false);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  /** True once the current peer connection produced an offer/answer. */
  const pcNegotiatedRef = useRef<boolean>(false);
  /** Creation timestamp of the current peer connection (for warm reuse). */
  const pcCreatedAtRef = useRef<number>(0);
  const localStreamRef = useRef<MediaStream | null>(options?.initialStream || null);
  const rawVideoTrackRef = useRef<MediaStreamTrack | null>(options?.initialStream?.getVideoTracks()[0] || null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackBeforeShareRef = useRef<MediaStreamTrack | null>(null);
  const micTrackBeforeShareRef = useRef<MediaStreamTrack | null>(null);
  const mixedAudioCtxRef = useRef<AudioContext | null>(null);
  const videoMutedBeforeShareRef = useRef<boolean>(false);
  const isScreenSharingRef = useRef<boolean>(false);
  const filterPipelineRef = useRef<FilteredVideoPipeline | null>(null);
  const cameraFilterRef = useRef<CameraFilterId>(cameraFilter);
  cameraFilterRef.current = cameraFilter;
  const faceMaskRef = useRef<FaceMaskId>(faceMask);
  faceMaskRef.current = faceMask;
  const isAudioMutedRef = useRef<boolean>(isAudioMuted);
  isAudioMutedRef.current = isAudioMuted;
  const selectedMicIdRef = useRef<string>(selectedMicId);
  selectedMicIdRef.current = selectedMicId;
  const isRecoveringMediaRef = useRef<boolean>(false);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const iceConfigRef = useRef<RTCConfiguration>(options?.iceServers || DEFAULT_ICE_SERVERS);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const ensureIceConfig = useCallback(async (): Promise<RTCConfiguration> => {
    if (optionsRef.current?.iceServers) {
      iceConfigRef.current = optionsRef.current.iceServers;
      return iceConfigRef.current;
    }
    const servers = await fetchPooledIceServers();
    iceConfigRef.current = { iceServers: servers };
    return iceConfigRef.current;
  }, []);

  // Pre-warm TURN credentials & detect display-capture capability on mount
  useEffect(() => {
    setCanScreenShare(
      typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getDisplayMedia === 'function'
    );
    if (!options?.iceServers) {
      ensureIceConfig().catch(() => {});
    }
  }, [ensureIceConfig, options?.iceServers]);

  useEffect(() => {
    if (options?.initialStream && options.initialStream.active) {
      localStreamRef.current = options.initialStream;
      setLocalStream(options.initialStream);
      setHasCameraPermission(true);
    }
  }, [options?.initialStream]);

  // ---- Real-time Camera Film Filters (Zero-renegotiation WebRTC swap) ----
  const syncOutgoingVideoTrack = useCallback(async (stream: MediaStream, nextTrack: MediaStreamTrack) => {
    // Add the replacement track before removing the outgoing one so local <video>
    // decoders never observe an empty track list and stall/black-out mid-swap.
    if (!stream.getVideoTracks().includes(nextTrack)) {
      stream.addTrack(nextTrack);
    }
    stream.getVideoTracks().forEach((track) => {
      if (track !== nextTrack) {
        stream.removeTrack(track);
      }
    });

    const refreshedStream = new MediaStream(stream.getTracks());
    localStreamRef.current = refreshedStream;
    setLocalStream(refreshedStream);

    const pc = pcRef.current;
    if (pc && pc.signalingState !== 'closed') {
      const videoSender = findSenderByKind(pc, 'video');
      if (videoSender) {
        try {
          await videoSender.replaceTrack(nextTrack);
        } catch (err) {
          console.warn('[WebRTC] Could not replace outgoing filtered video track:', err);
        }
      }
    }
    return refreshedStream;
  }, []);

  const applyFilterToStream = useCallback(
    async (filterId: CameraFilterId, maskId: FaceMaskId, streamOverride?: MediaStream | null) => {
      if (isScreenSharingRef.current) return;
      const stream = streamOverride || localStreamRef.current;
      const liveStreamVideo = stream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
      const rawTrack =
        rawVideoTrackRef.current && rawVideoTrackRef.current.readyState === 'live'
          ? rawVideoTrackRef.current
          : liveStreamVideo;
      if (!stream || !rawTrack) return;
      rawVideoTrackRef.current = rawTrack;

      if (filterId === 'natural' && maskId === 'none') {
        const previousPipeline = filterPipelineRef.current;
        filterPipelineRef.current = null;
        await syncOutgoingVideoTrack(stream, rawTrack);
        if (previousPipeline) {
          previousPipeline.destroy();
        }
        return;
      }

      if (filterPipelineRef.current && filterPipelineRef.current.track.readyState === 'live') {
        filterPipelineRef.current.setFilter(filterId);
        filterPipelineRef.current.setMask(maskId);
        return;
      }

      if (filterPipelineRef.current) {
        filterPipelineRef.current.destroy();
        filterPipelineRef.current = null;
      }

      try {
        const pipeline = createFilteredVideoPipeline(rawTrack, filterId, maskId);
        if (!pipeline) {
          await syncOutgoingVideoTrack(stream, rawTrack);
          return;
        }
        filterPipelineRef.current = pipeline;
        await syncOutgoingVideoTrack(stream, pipeline.track);
      } catch (err) {
        console.warn('[WebRTC] Filtered pipeline failed, falling back to raw camera:', err);
        await syncOutgoingVideoTrack(stream, rawTrack);
      }
    },
    [syncOutgoingVideoTrack]
  );

  const setCameraFilter = useCallback(
    async (nextId: CameraFilterId) => {
      setCameraFilterState(nextId);
      cameraFilterRef.current = nextId;
      persistCameraFilter(nextId);
      await applyFilterToStream(nextId, faceMaskRef.current);
    },
    [applyFilterToStream]
  );

  const setFaceMask = useCallback(
    async (nextMaskId: FaceMaskId) => {
      setFaceMaskState(nextMaskId);
      faceMaskRef.current = nextMaskId;
      persistFaceMask(nextMaskId);
      await applyFilterToStream(cameraFilterRef.current, nextMaskId);
    },
    [applyFilterToStream]
  );

  // ---- Enumerate cameras / microphones for the in-call pickers ----
  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter(
        (d) => d.kind === 'videoinput' || d.kind === 'audioinput' || d.kind === 'audiooutput'
      );
      setMediaDevices(inputs);

      const stream = localStreamRef.current;
      const activeCam = (rawVideoTrackRef.current || stream?.getVideoTracks()[0])?.getSettings?.().deviceId || '';
      const activeMic = stream?.getAudioTracks()[0]?.getSettings?.().deviceId || '';

      setSelectedCameraId((prev) => {
        for (const id of [prev, activeCam]) {
          if (id && inputs.some((d) => d.kind === 'videoinput' && d.deviceId === id)) return id;
        }
        return '';
      });
      setSelectedMicId((prev) => {
        for (const id of [prev, activeMic]) {
          if (id && inputs.some((d) => d.kind === 'audioinput' && d.deviceId === id)) return id;
        }
        return '';
      });
    } catch (err) {
      console.warn('[WebRTC] Could not enumerate devices:', err);
    }
  }, []);

  // Device labels are only readable after permission is granted, so refresh
  // once media is live and whenever the OS reports a camera/mic change.
  useEffect(() => {
    if (!localStream) return;
    refreshDevices().catch(() => {});
    const onDeviceChange = () => {
      refreshDevices().catch(() => {});
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', onDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
    };
  }, [localStream, refreshDevices]);

  // Initialize or fetch local user media (camera + mic OR audio-only)
  const initLocalStream = useCallback(async (
    desiredFacingMode = facingMode,
    overrideAudioOnly?: boolean,
    ignorePreferredDevice = false,
    preserveExistingAudio = false
  ) => {
    try {
      if (typeof window === 'undefined') return null;

      const isAudioOnly = overrideAudioOnly ?? (optionsRef.current?.mode === 'audio');
      const curStream = localStreamRef.current;
      const curLiveAudio = curStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
      const curLiveVideo = curStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;

      // Fast-path: reuse active stream only when required live tracks exist (never reuse a video-only stream without mic)
      if (
        curStream &&
        curStream.active &&
        (isAudioOnly ? Boolean(curLiveAudio) : Boolean(curLiveVideo && curLiveAudio))
      ) {
        setHasCameraPermission(true);
        setLocalStream(curStream);
        return curStream;
      }

      const mediaDevices = navigator.mediaDevices || (navigator as any).webkitGetUserMedia;
      if (!mediaDevices || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Media access is not supported by this browser. Please open in Chrome or Safari.');
      }

      const preservedAudioTrack = preserveExistingAudio && curLiveAudio ? curLiveAudio : null;

      // Stop existing tracks & filter pipeline if switching media mode or camera
      if (filterPipelineRef.current) {
        filterPipelineRef.current.destroy();
        filterPipelineRef.current = null;
      }
      if (rawVideoTrackRef.current) {
        try { rawVideoTrackRef.current.stop(); } catch {}
        rawVideoTrackRef.current = null;
      }
      if (curStream) {
        curStream.getTracks().forEach((track) => {
          if (preservedAudioTrack && track === preservedAudioTrack) return;
          try { track.stop(); } catch {}
        });
      }

      let stream: MediaStream | null = null;
      let lastMediaError: unknown = null;

      // Use the camera / microphone the user picked on the landing page (or in
      // the lobby) so the talk opens the SAME device the preview showed.
      // Without this the browser silently falls back to its default device,
      // which is why a camera could work on the landing page but never open
      // once the talk started.
      const preferredCam =
        optionsRef.current?.preferredCameraId || readSavedDeviceId(SAVED_CAM_KEY);
      const preferredMic =
        optionsRef.current?.preferredMicId || readSavedDeviceId(SAVED_MIC_KEY);

      // `ignorePreferredDevice` is used when flipping the camera: there the
      // facing mode must win over the previously picked device.
      const usePreferredCam = preferredCam && !ignorePreferredDevice;
      const usePreferredMic = preferredMic && !ignorePreferredDevice;

      const videoConstraints = (): MediaTrackConstraints =>
        usePreferredCam
          ? { deviceId: { exact: preferredCam }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { facingMode: desiredFacingMode, width: { ideal: 640 }, height: { ideal: 480 } };
      const audioConstraints = (): MediaTrackConstraints => ({
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(usePreferredMic ? { deviceId: { exact: preferredMic } } : {}),
      });

      if (isAudioOnly) {
        // Pure audio capture — no camera turned on, zero battery/camera strain
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints(),
            video: false,
          });
        } catch (errMic) {
          lastMediaError = errMic;
          console.warn('[WebRTC] Chosen microphone failed, trying default mic...', errMic);
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          } catch (errMicDefault) {
            lastMediaError = errMicDefault;
          }
        }
      } else {
        // Primary Strategy: Request the chosen video & audio together.
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints(),
            audio: audioConstraints(),
          });
        } catch (errCombined) {
          lastMediaError = errCombined;
          console.warn('[WebRTC] Preferred video+audio failed, trying basic video+audio...', errCombined);
          try {
            // Keep the chosen devices but drop the size / enhancement hints
            stream = await navigator.mediaDevices.getUserMedia({
              video: usePreferredCam ? { deviceId: { exact: preferredCam } } : true,
              audio: usePreferredMic ? { deviceId: { exact: preferredMic } } : true,
            });
          } catch (errRelaxed) {
            lastMediaError = errRelaxed;
            console.warn('[WebRTC] Basic video+audio failed, falling back to video-only...', errRelaxed);
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: desiredFacingMode },
              });
            } catch (errVideoFacing) {
              lastMediaError = errVideoFacing;
              console.warn('[WebRTC] Video with facingMode failed, trying unconstrained video...', errVideoFacing);
              try {
                stream = await navigator.mediaDevices.getUserMedia({
                  video: true,
                });
              } catch (errUnconstrained) {
                lastMediaError = errUnconstrained;
                console.warn('[WebRTC] Unconstrained hardware video failed:', errUnconstrained);
              }
            }
          }
        }

        // Brief retry if camera handle was just released by previous route preview (e.g., Landing -> /supertalks)
        const lastErrName = lastMediaError instanceof Error ? lastMediaError.name : '';
        if (!stream && (lastErrName === 'NotReadableError' || lastErrName === 'TrackStartError')) {
          await new Promise((r) => setTimeout(r, 350));
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: usePreferredCam ? { deviceId: { exact: preferredCam } } : true,
              audio: usePreferredMic ? { deviceId: { exact: preferredMic } } : true,
            });
          } catch (retryErr) {
            lastMediaError = retryErr;
            try {
              stream = await navigator.mediaDevices.getUserMedia({ video: true });
            } catch (retryVideoErr) {
              lastMediaError = retryVideoErr;
            }
          }
        }
      }

      // Never hide permission denial behind a virtual camera
      const finalErrName = lastMediaError instanceof Error ? lastMediaError.name : '';
      const isPermissionDenied = finalErrName === 'NotAllowedError' || finalErrName === 'PermissionDeniedError';
      if (!stream && isPermissionDenied) {
        throw lastMediaError;
      }

      // Only use virtual camera fallback for same-PC multi-tab localhost testing when camera is locked
      const isLocalhost =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';
      if (!stream && !isAudioOnly && isLocalhost && (finalErrName === 'NotReadableError' || finalErrName === 'TrackStartError' || finalErrName === 'NotFoundError')) {
        console.warn('[WebRTC] Localhost hardware camera busy/unavailable. Falling back to virtual camera stream...');
        const synthetic = createSyntheticMediaStream('Localhost Tab 2 (Cam In Use)');
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const realAudioTrack = audioStream.getAudioTracks()[0];
          if (realAudioTrack) {
            synthetic.getAudioTracks().forEach((t) => t.stop());
            synthetic.addTrack(realAudioTrack);
          }
        } catch {
          console.log('[WebRTC] Real microphone unavailable; keeping synthetic audio.');
        }
        stream = synthetic;
      }

      if (!stream) {
        if (lastMediaError) throw lastMediaError;
        throw new Error(isAudioOnly ? 'Unable to capture microphone.' : 'Unable to capture camera stream.');
      }

      // If video-only fallback succeeded (or audio was excluded), attempt to attach audio unless already preserved
      if (!preservedAudioTrack && stream.getAudioTracks().length === 0) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const audioTrack = audioStream.getAudioTracks()[0];
          if (audioTrack && stream.active) {
            stream.addTrack(audioTrack);
          }
        } catch (audioErr) {
          console.warn('[WebRTC] Optional audio track attachment failed:', audioErr);
        }
      }

      if (preservedAudioTrack) {
        stream.getAudioTracks().forEach((t) => {
          if (t !== preservedAudioTrack) {
            stream.removeTrack(t);
            try { t.stop(); } catch {}
          }
        });
        if (!stream.getAudioTracks().includes(preservedAudioTrack)) {
          stream.addTrack(preservedAudioTrack);
        }
      }

      // Render local media
      rawVideoTrackRef.current = stream.getVideoTracks()[0] || null;
      localStreamRef.current = stream;
      if (
        (cameraFilterRef.current !== 'natural' || faceMaskRef.current !== 'none') &&
        rawVideoTrackRef.current
      ) {
        await applyFilterToStream(cameraFilterRef.current, faceMaskRef.current, stream);
      }

      // Push newly acquired tracks onto an existing PeerConnection so the remote peer stays in sync
      const currentOutStream = localStreamRef.current || stream;
      const activePc = pcRef.current;
      if (activePc && activePc.signalingState !== 'closed') {
        const outVideo = currentOutStream.getVideoTracks()[0];
        if (outVideo && !isScreenSharingRef.current) {
          const vs = findSenderByKind(activePc, 'video');
          if (vs) {
            await vs.replaceTrack(outVideo).catch(() => {});
          }
        }
        const outAudio = currentOutStream.getAudioTracks()[0];
        if (outAudio) {
          const as = findSenderByKind(activePc, 'audio');
          if (as && as.track !== outAudio) {
            await as.replaceTrack(outAudio).catch(() => {});
          }
        }
      }

      setLocalStream(currentOutStream);
      setHasCameraPermission(true);
      setError(null);

      return currentOutStream;
    } catch (err: unknown) {
      let errMsg = 'Camera / Microphone access denied';
      if (err instanceof Error) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          errMsg = 'Permission blocked. Click the tune/lock icon in your browser address bar and set Camera & Mic to "Allow".';
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          errMsg = 'No camera or microphone found on your device.';
        } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
          errMsg = 'Camera/Mic is currently in use by another app or phone call. Please close other apps and retry.';
        } else {
          errMsg = `${err.name}: ${err.message}`;
        }
      }
      console.error('[WebRTC] Error acquiring media stream:', err);
      setHasCameraPermission(false);
      setError(errMsg);
      return null;
    }
  }, [facingMode]);

  // ---- Switch the live camera / microphone mid-call ----
  // Uses sender.replaceTrack() so the swap happens without any renegotiation:
  // the other side sees the new device immediately, the call never drops.
  const switchDevice = useCallback(
    async (kind: 'video' | 'audio', deviceId: string) => {
      const stream = localStreamRef.current;
      if (!stream || !deviceId) return;
      const oldTrack = kind === 'video'
        ? (rawVideoTrackRef.current || stream.getVideoTracks()[0])
        : stream.getAudioTracks()[0];
      if (!oldTrack) return;
      if (oldTrack.getSettings?.().deviceId === deviceId) return;

      setIsSwitchingDevice(true);
      setDeviceError(null);
      try {
        const newStream = await navigator.mediaDevices.getUserMedia(
          kind === 'video'
            ? { video: { deviceId: { exact: deviceId } }, audio: false }
            : {
                video: false,
                audio: {
                  deviceId: { exact: deviceId },
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
              }
        );
        const newTrack = kind === 'video' ? newStream.getVideoTracks()[0] : newStream.getAudioTracks()[0];
        if (!newTrack) throw new Error(`No ${kind} track returned for the selected device`);

        // Preserve the current mute state on the fresh track.
        newTrack.enabled = oldTrack.enabled;

        if (kind === 'video') {
          if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach((t) => {
              t.onended = null;
              try { t.stop(); } catch {}
            });
            screenStreamRef.current = null;
          }
          if (isScreenSharingRef.current) {
            isScreenSharingRef.current = false;
            setIsScreenSharing(false);
          }
          cameraTrackBeforeShareRef.current = null;
          rawVideoTrackRef.current = newTrack;
          if (filterPipelineRef.current) {
            filterPipelineRef.current.updateSourceTrack(newTrack);
          } else {
            const pc = pcRef.current;
            if (pc && pc.signalingState !== 'closed') {
              const sender = findSenderByKind(pc, 'video');
              if (sender) await sender.replaceTrack(newTrack);
              else pc.addTrack(newTrack, stream);
            }
            if (!stream.getVideoTracks().includes(newTrack)) {
              stream.addTrack(newTrack);
            }
            stream.getVideoTracks().forEach((t) => {
              if (t !== newTrack) stream.removeTrack(t);
            });
            const refreshedStream = new MediaStream(stream.getTracks());
            localStreamRef.current = refreshedStream;
            setLocalStream(refreshedStream);
          }
          oldTrack.stop();
          setSelectedCameraId(deviceId);
          try {
            localStorage.setItem(SAVED_CAM_KEY, deviceId);
          } catch {}
        } else {
          const pc = pcRef.current;
          if (pc && pc.signalingState !== 'closed') {
            const sender = findSenderByKind(pc, 'audio');
            if (sender) {
              await sender.replaceTrack(newTrack);
            } else {
              pc.addTrack(newTrack, stream);
            }
          }
          if (!stream.getAudioTracks().includes(newTrack)) {
            stream.addTrack(newTrack);
          }
          stream.removeTrack(oldTrack);
          const refreshedStream = new MediaStream(stream.getTracks());
          localStreamRef.current = refreshedStream;
          setLocalStream(refreshedStream);
          oldTrack.stop();
          setSelectedMicId(deviceId);
          try {
            localStorage.setItem(SAVED_MIC_KEY, deviceId);
          } catch {}
        }

        console.log(`[WebRTC] Switched ${kind} device ->`, newTrack.getSettings?.().deviceId);
      } catch (err) {
        console.warn('[WebRTC] Device switch failed:', err);
        const name = err instanceof Error ? err.name : '';
        setDeviceError(
          name === 'NotReadableError' || name === 'TrackStartError'
            ? 'That camera or mic is busy in another app. Close it and try again.'
            : name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Permission denied for the selected device.'
            : `Could not switch device: ${err instanceof Error ? err.message : 'unknown error'}`
        );
        await refreshDevices();
      } finally {
        setIsSwitchingDevice(false);
      }
    },
    [refreshDevices]
  );

  // Clean up RTCPeerConnection safely.
  // `preserveWarm` keeps an already-gathering (but not yet negotiated)
  // connection alive so the next match can reuse its ICE candidates.
  const cleanupPeerConnection = useCallback((preserveWarm = false) => {
    const pc = pcRef.current;
    if (pc) {
      const keepWarm =
        preserveWarm &&
        !pcNegotiatedRef.current &&
        pc.signalingState !== 'closed' &&
        Date.now() - pcCreatedAtRef.current < WARM_PC_MAX_AGE_MS;

      if (!keepWarm) {
        pc.onicecandidate = null;
        pc.onicecandidateerror = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        try {
          pc.close();
        } catch {}
        pcRef.current = null;
        pcNegotiatedRef.current = false;
      }
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    setRemoteStream(null);
    pendingCandidatesRef.current = [];
    setConnectionState('closed');
  }, []);

  // Attach or update local tracks on the peer connection without adding duplicate transceivers
  const syncLocalTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream || pc.signalingState === 'closed') return;
    stream.getTracks().forEach((track) => {
      if (track.readyState !== 'live') return;
      const existingSender = findSenderByKind(pc, track.kind === 'audio' ? 'audio' : 'video');
      if (existingSender) {
        if (existingSender.track !== track) {
          existingSender.replaceTrack(track).catch(() => {});
        }
      } else {
        pc.addTrack(track, stream);
      }
    });
  }, []);

  // Create (or reuse a warm) RTCPeerConnection instance.
  // A "warm" connection has been gathering ICE candidates while the user was
  // still waiting for a partner, so the first candidate pair can be found the
  // moment a match happens instead of after a fresh gathering round.
  const createPeerConnection = useCallback(
    (overrideConfig?: RTCConfiguration, forceFresh = false) => {
      const existing = pcRef.current;
      const isWarm =
        !forceFresh &&
        Boolean(existing) &&
        existing!.signalingState !== 'closed' &&
        !pcNegotiatedRef.current &&
        Date.now() - pcCreatedAtRef.current < WARM_PC_MAX_AGE_MS;

      if (isWarm) {
        syncLocalTracks(existing!);
        return existing!;
      }

      if (existing) {
        try {
          existing.onicecandidate = null;
          existing.onicecandidateerror = null;
          existing.ontrack = null;
          existing.onconnectionstatechange = null;
          existing.oniceconnectionstatechange = null;
          existing.close();
        } catch {}
        pcRef.current = null;
      }

      const baseConfig = overrideConfig || optionsRef.current?.iceServers || iceConfigRef.current || DEFAULT_ICE_SERVERS;
      const config: RTCConfiguration = {
        ...baseConfig,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
        // Gather candidates in the background so they are ready when a match
        // happens instead of after the offer has been sent.
        iceCandidatePoolSize: 4,
      };
      const pc = new RTCPeerConnection(config);
      pcRef.current = pc;
      pcNegotiatedRef.current = false;
      pcCreatedAtRef.current = Date.now();

      // Send local ICE candidates to remote peer via signaling callback
      pc.onicecandidate = (event) => {
        if (event.candidate && optionsRef.current?.onIceCandidate) {
          optionsRef.current.onIceCandidate(event.candidate);
        }
      };

      pc.onicecandidateerror = (event) => {
        // Surface TURN/STUN auth or firewall drops concisely for network diagnostics
        if (event.errorCode && event.errorCode !== 701) {
          console.warn('[WebRTC] ICE candidate error:', event.errorCode, event.errorText, event.url);
        }
      };

      // Receive remote tracks and attach to a single persistent MediaStream container
      // so the HTML5 video pipeline is never aborted by srcObject reassignment
      pc.ontrack = (event) => {
        console.log('[WebRTC] Received remote track:', event.track.kind, event.track.id, 'enabled:', event.track.enabled);
        event.track.enabled = true;

        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const container = remoteStreamRef.current;

        // Prune ended tracks before adding fresh ones so dead audio/video tracks never linger
        container.getTracks().forEach((t) => {
          if (t.readyState === 'ended') {
            container.removeTrack(t);
          }
        });

        const addTrackSafely = (track: MediaStreamTrack) => {
          if (track.readyState === 'ended') return;
          if (!container.getTracks().some((t) => t.id === track.id)) {
            container.addTrack(track);
          }
          track.onended = () => {
            if (remoteStreamRef.current) {
              remoteStreamRef.current.removeTrack(track);
              setRemoteStream(new MediaStream(remoteStreamRef.current.getTracks()));
            }
          };
          track.onunmute = () => {
            console.log('[WebRTC] Remote track unmuted and active:', track.kind);
            if (remoteStreamRef.current) {
              setRemoteStream(new MediaStream(remoteStreamRef.current.getTracks()));
            }
          };
        };

        addTrackSafely(event.track);

        if (event.streams && event.streams[0]) {
          event.streams[0].getTracks().forEach(addTrackSafely);
        }

        setRemoteStream(new MediaStream(container.getTracks()));
        setConnectionState('connected');
      };

      // Monitor connection health
      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        console.log('[WebRTC] Connection state changed:', state);
        setConnectionState(state);
        if (optionsRef.current?.onConnectionStateChange) {
          optionsRef.current.onConnectionStateChange(state);
        }
      };

      pc.oniceconnectionstatechange = () => {
        const iceState = pc.iceConnectionState;
        console.log('[WebRTC] ICE connection state changed:', iceState);
        if (iceState === 'connected' || iceState === 'completed') {
          setConnectionState('connected');
          if (optionsRef.current?.onConnectionStateChange) {
            optionsRef.current.onConnectionStateChange('connected');
          }
          // Log selected candidate pair (host vs srflx vs TURN relay) for firewall diagnostics
          pc.getStats()
            .then((stats) => {
              stats.forEach((report) => {
                if (report.type === 'candidate-pair' && report.state === 'succeeded') {
                  const local = stats.get(report.localCandidateId);
                  const remote = stats.get(report.remoteCandidateId);
                  console.log(
                    `[WebRTC] Active ICE Route: local=${local?.candidateType}(${local?.protocol}:${local?.port}) <-> remote=${remote?.candidateType}(${remote?.protocol}:${remote?.port})`
                  );
                }
              });
            })
            .catch(() => {});
        } else if (iceState === 'failed' && typeof pc.restartIce === 'function') {
          console.warn('[WebRTC] ICE failed, attempting automatic restartIce()...');
          try {
            pc.restartIce();
          } catch {}
        }
      };

      // Attach local media tracks to peer connection
      syncLocalTracks(pc);

      return pc;
    },
    [syncLocalTracks]
  );

  // Start gathering ICE candidates before a partner has even been found.
  // Called as soon as the stage mounts so the connection is warm by the time
  // the matchmaking server pairs the user with someone.
  const prewarmPeerConnection = useCallback(async () => {
    try {
      const config = await ensureIceConfig();
      const pc = createPeerConnection(config);
      syncLocalTracks(pc);
      console.log('[WebRTC] Pre-warmed peer connection (ICE gathering started)');
      return pc;
    } catch (err) {
      console.warn('[WebRTC] Pre-warm failed:', err);
      return null;
    }
  }, [createPeerConnection, ensureIceConfig, syncLocalTracks]);

  // Create an SDP offer (Initiator role)
  const createOffer = useCallback(async (): Promise<RTCSessionDescriptionInit | null> => {
    try {
      const config = await ensureIceConfig();
      let pc = createPeerConnection(config);

      // Ensure local tracks are attached before creating offer
      syncLocalTracks(pc);

      const isAudioOnly = optionsRef.current?.mode === 'audio';
      let offer: RTCSessionDescriptionInit;
      try {
        offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: !isAudioOnly,
        });
      } catch (err) {
        // The warm connection could not produce an offer (rare) — fall back to
        // a brand-new connection so the call still goes through.
        console.warn('[WebRTC] Offer failed on the warm connection, retrying on a fresh one:', err);
        pc = createPeerConnection(config, true);
        syncLocalTracks(pc);
        offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: !isAudioOnly,
        });
      }
      await pc.setLocalDescription(offer);
      pcNegotiatedRef.current = true;
      console.log(`[WebRTC] Created and set local offer (mode: ${isAudioOnly ? 'audio' : 'video'})`);
      return offer;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Failed to create offer';
      console.error('[WebRTC] Error creating offer:', err);
      setError(errMsg);
      return null;
    }
  }, [createPeerConnection, ensureIceConfig, syncLocalTracks]);

  // Handle incoming SDP offer and return SDP answer (Receiver role)
  const handleOffer = useCallback(async (offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit | null> => {
    try {
      const config = await ensureIceConfig();
      let pc = createPeerConnection(config);

      // Ensure local tracks are attached before creating answer
      syncLocalTracks(pc);

      const isAudioOnly = optionsRef.current?.mode === 'audio';

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        console.log('[WebRTC] Set remote offer');
      } catch (err) {
        console.warn('[WebRTC] Could not apply the offer to the warm connection, retrying on a fresh one:', err);
        pc = createPeerConnection(config, true);
        syncLocalTracks(pc);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        console.log('[WebRTC] Set remote offer (fresh connection)');
      }

      // Process any candidates that arrived before the offer was set
      while (pendingCandidatesRef.current.length > 0) {
        const candidate = pendingCandidatesRef.current.shift();
        if (candidate && candidate.candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (e) {
            console.warn('[WebRTC] Queued ICE candidate addition warning:', e);
          }
        }
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      pcNegotiatedRef.current = true;
      console.log(`[WebRTC] Created and set local answer (mode: ${isAudioOnly ? 'audio' : 'video'})`);
      return answer;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Failed to handle offer';
      console.error('[WebRTC] Error handling offer:', err);
      setError(errMsg);
      return null;
    }
  }, [createPeerConnection, ensureIceConfig, syncLocalTracks]);

  // Handle incoming SDP answer (Initiator receives answer from Receiver)
  const handleAnswer = useCallback(async (answer: RTCSessionDescriptionInit) => {
    try {
      const pc = pcRef.current;
      if (!pc) throw new Error('PeerConnection does not exist to accept answer');
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      console.log('[WebRTC] Set remote answer');

      // Process queued candidates
      while (pendingCandidatesRef.current.length > 0) {
        const candidate = pendingCandidatesRef.current.shift();
        if (candidate && candidate.candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (e) {
            console.warn('[WebRTC] Queued ICE candidate addition warning:', e);
          }
        }
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Failed to handle answer';
      console.error('[WebRTC] Error handling answer:', err);
      setError(errMsg);
    }
  }, []);

  // Handle incoming remote ICE candidate
  const handleIceCandidate = useCallback(async (candidate: RTCIceCandidateInit) => {
    try {
      if (!candidate || !candidate.candidate) return;
      const pc = pcRef.current;
      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        // Remote description not ready yet, queue candidate
        pendingCandidatesRef.current.push(candidate);
      }
    } catch (err) {
      console.warn('[WebRTC] Warning adding ICE candidate:', err);
    }
  }, []);

  // Controls: Toggle Audio (keeps underlying saved mic muted/unmuted even when tab audio is mixed)
  const toggleAudio = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      const nextEnabled = audioTrack ? !audioTrack.enabled : false;
      if (audioTrack) {
        audioTrack.enabled = nextEnabled;
      }
      if (micTrackBeforeShareRef.current && micTrackBeforeShareRef.current !== audioTrack) {
        micTrackBeforeShareRef.current.enabled = nextEnabled;
      }
      if (audioTrack || micTrackBeforeShareRef.current) {
        setIsAudioMuted(!nextEnabled);
      }
    }
  }, []);

  // Controls: Toggle Video
  const toggleVideo = useCallback(() => {
    if (isScreenSharingRef.current) return;
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        const nextEnabled = !videoTrack.enabled;
        videoTrack.enabled = nextEnabled;
        if (rawVideoTrackRef.current && rawVideoTrackRef.current !== videoTrack) {
          rawVideoTrackRef.current.enabled = nextEnabled;
        }
        setIsVideoMuted(!nextEnabled);
      }
    }
  }, []);

  // Controls: Flip camera (ideal for mobile phone testing)
  const flipCamera = useCallback(async () => {
    if (isScreenSharingRef.current) return;
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    // Ignore the previously picked camera here — the facing mode must win.
    const newStream = await initLocalStream(nextMode, undefined, true);

    // Replace video track on active peer connection if connected
    if (newStream && pcRef.current) {
      const newVideoTrack = newStream.getVideoTracks()[0];
      const videoSender = findSenderByKind(pcRef.current, 'video');
      if (videoSender && newVideoTrack) {
        await videoSender.replaceTrack(newVideoTrack);
      }
    }
    await refreshDevices();
  }, [facingMode, initLocalStream, refreshDevices]);

  const teardownMixedAudio = useCallback(async (restoreLiveMic: boolean) => {
    if (mixedAudioCtxRef.current) {
      try {
        await mixedAudioCtxRef.current.close();
      } catch {}
      mixedAudioCtxRef.current = null;
    }

    const savedMic = micTrackBeforeShareRef.current;
    if (!restoreLiveMic) {
      micTrackBeforeShareRef.current = null;
      return;
    }
    micTrackBeforeShareRef.current = null;

    const stream = localStreamRef.current;
    if (stream && savedMic && savedMic.readyState === 'live') {
      stream.getAudioTracks().forEach((t) => {
        if (t !== savedMic) {
          stream.removeTrack(t);
          try { t.stop(); } catch {}
        }
      });
      if (!stream.getAudioTracks().includes(savedMic)) {
        stream.addTrack(savedMic);
      }
      const pc = pcRef.current;
      if (pc && pc.signalingState !== 'closed') {
        const audioSender = findSenderByKind(pc, 'audio');
        if (audioSender) {
          await audioSender.replaceTrack(savedMic).catch(() => {});
        }
      }
    }
  }, []);

  // Controls: Stop Screen Share and restore prior camera feed & mic cleanly
  const stopScreenShare = useCallback(async () => {
    if (!isScreenSharingRef.current && !screenStreamRef.current) return;

    const existingDisplay = screenStreamRef.current;
    screenStreamRef.current = null;
    if (existingDisplay) {
      existingDisplay.getTracks().forEach((t) => {
        t.onended = null;
        try { t.stop(); } catch {}
      });
    }

    isScreenSharingRef.current = false;
    setIsScreenSharing(false);
    setScreenShareError(null);

    await teardownMixedAudio(true);

    const stream = localStreamRef.current;
    const savedCam = cameraTrackBeforeShareRef.current;
    cameraTrackBeforeShareRef.current = null;

    if (stream && savedCam && savedCam.readyState === 'live') {
      savedCam.enabled = !videoMutedBeforeShareRef.current;
      rawVideoTrackRef.current = savedCam;
      setIsVideoMuted(videoMutedBeforeShareRef.current);

      if (cameraFilterRef.current !== 'natural' || faceMaskRef.current !== 'none') {
        await applyFilterToStream(cameraFilterRef.current, faceMaskRef.current, stream);
      } else {
        await syncOutgoingVideoTrack(stream, savedCam);
      }
      setLocalStream(new MediaStream(stream.getTracks()));
    } else if (optionsRef.current?.mode !== 'audio') {
      // Camera track ended while sharing — re-acquire camera WITHOUT killing live microphone
      if (stream) {
        stream.getVideoTracks().forEach((t) => stream.removeTrack(t));
      }
      await initLocalStream(facingMode, false, false, true);
    }
  }, [applyFilterToStream, facingMode, initLocalStream, syncOutgoingVideoTrack, teardownMixedAudio]);

  // Controls: Start (or switch) Screen Share using getDisplayMedia + zero-renegotiation replaceTrack
  const startScreenShare = useCallback(async (): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      setScreenShareError('Screen sharing is not supported in this browser.');
      return false;
    }

    setScreenShareError(null);
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: true,
      });

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) {
        displayStream.getTracks().forEach((t) => t.stop());
        setScreenShareError('No display video track was returned.');
        return false;
      }

      try {
        screenTrack.contentHint = 'detail';
      } catch {}

      // Pause active camera filter/mask pipeline without losing saved presets
      if (filterPipelineRef.current) {
        filterPipelineRef.current.destroy();
        filterPipelineRef.current = null;
      }

      if (!isScreenSharingRef.current) {
        cameraTrackBeforeShareRef.current =
          rawVideoTrackRef.current || localStreamRef.current?.getVideoTracks()[0] || null;
        videoMutedBeforeShareRef.current = isVideoMuted;
      }

      // Clean up any previous mixed audio context before swapping
      await teardownMixedAudio(true);

      // Stop previous display stream if switching shared windows
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          try { t.stop(); } catch {}
        });
      }
      screenStreamRef.current = displayStream;

      let stream = localStreamRef.current;
      if (!stream) {
        stream = new MediaStream();
        localStreamRef.current = stream;
      }

      // If user checked "Share tab/system audio", mix it with live mic so the remote peer hears both
      const displayAudioTrack = displayStream.getAudioTracks()[0];
      const liveMic = stream.getAudioTracks().find((t) => t.readyState === 'live') || null;
      if (displayAudioTrack) {
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            const dest = ctx.createMediaStreamDestination();
            if (liveMic) {
              micTrackBeforeShareRef.current = liveMic;
              const micSource = ctx.createMediaStreamSource(new MediaStream([liveMic]));
              micSource.connect(dest);
            }
            const sysSource = ctx.createMediaStreamSource(new MediaStream([displayAudioTrack]));
            sysSource.connect(dest);

            const mixedTrack = dest.stream.getAudioTracks()[0];
            if (mixedTrack) {
              mixedAudioCtxRef.current = ctx;
              displayAudioTrack.onended = () => {
                if (isScreenSharingRef.current) {
                  teardownMixedAudio(true).catch(() => {});
                }
              };
              stream.getAudioTracks().forEach((t) => stream.removeTrack(t));
              stream.addTrack(mixedTrack);
              const pc = pcRef.current;
              if (pc && pc.signalingState !== 'closed') {
                const audioSender = findSenderByKind(pc, 'audio');
                if (audioSender) {
                  await audioSender.replaceTrack(mixedTrack).catch(() => {});
                }
              }
            } else {
              await ctx.close().catch(() => {});
            }
          }
        } catch (mixErr) {
          console.warn('[WebRTC] Could not mix shared tab audio with mic, keeping mic only:', mixErr);
          await teardownMixedAudio(true);
        }
      }

      screenTrack.onended = () => {
        stopScreenShare();
      };

      isScreenSharingRef.current = true;
      setIsScreenSharing(true);
      setIsVideoMuted(false);

      await syncOutgoingVideoTrack(stream, screenTrack);
      setLocalStream(new MediaStream(stream.getTracks()));
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') {
        return false;
      }
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setScreenShareError('Screen sharing was canceled or blocked in browser permissions.');
      } else {
        setScreenShareError(
          `Could not share screen: ${err instanceof Error ? err.message : 'unknown error'}`
        );
      }
      return false;
    }
  }, [isVideoMuted, stopScreenShare, syncOutgoingVideoTrack, teardownMixedAudio]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharingRef.current) {
      await stopScreenShare();
    } else {
      await startScreenShare();
    }
  }, [startScreenShare, stopScreenShare]);

  const clearScreenShareError = useCallback(() => {
    setScreenShareError(null);
  }, []);

  // Recover audio context, killed microphone track, or stalled ICE after OS lock / app switch
  const recoverMediaOnResume = useCallback(async () => {
    if (mixedAudioCtxRef.current && mixedAudioCtxRef.current.state === 'suspended') {
      mixedAudioCtxRef.current.resume().catch(() => {});
    }

    const stream = localStreamRef.current;
    const pc = pcRef.current;

    if (stream && !isRecoveringMediaRef.current) {
      const liveAudioTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (liveAudioTracks.length === 0 && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        isRecoveringMediaRef.current = true;
        try {
          const preferredMic = selectedMicIdRef.current || optionsRef.current?.preferredMicId || '';
          const audioConstraints: MediaTrackConstraints = {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            ...(preferredMic ? { deviceId: { exact: preferredMic } } : {}),
          };
          const freshStream = await navigator.mediaDevices
            .getUserMedia({ audio: audioConstraints, video: false })
            .catch(() =>
              navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: false,
              })
            );
          const freshMic = freshStream.getAudioTracks()[0];
          if (freshMic) {
            freshMic.enabled = !isAudioMutedRef.current;
            stream.getAudioTracks().forEach((old) => {
              stream.removeTrack(old);
              try { old.stop(); } catch {}
            });
            stream.addTrack(freshMic);

            if (pc && pc.signalingState !== 'closed') {
              const audioSender = findSenderByKind(pc, 'audio');
              if (audioSender) {
                await audioSender.replaceTrack(freshMic).catch(() => {});
              } else {
                pc.addTrack(freshMic, stream);
              }
            }
            setLocalStream(new MediaStream(stream.getTracks()));
            console.log('[WebRTC] Recovered dead local mic track on foreground return');
          }
        } catch (err) {
          console.warn('[WebRTC] Could not re-acquire local mic on resume:', err);
        } finally {
          isRecoveringMediaRef.current = false;
        }
      }
    }

    if (
      pc &&
      pc.signalingState !== 'closed' &&
      (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') &&
      typeof pc.restartIce === 'function'
    ) {
      try {
        console.log('[WebRTC] Restarting ICE on foreground resume (state:', pc.iceConnectionState, ')');
        pc.restartIce();
      } catch {}
    }
  }, []);

  // Total teardown on unmount
  useEffect(() => {
    return () => {
      cleanupPeerConnection();
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          try { t.stop(); } catch {}
        });
        screenStreamRef.current = null;
      }
      if (cameraTrackBeforeShareRef.current) {
        try { cameraTrackBeforeShareRef.current.stop(); } catch {}
        cameraTrackBeforeShareRef.current = null;
      }
      if (micTrackBeforeShareRef.current) {
        try { micTrackBeforeShareRef.current.stop(); } catch {}
        micTrackBeforeShareRef.current = null;
      }
      if (mixedAudioCtxRef.current) {
        mixedAudioCtxRef.current.close().catch(() => {});
        mixedAudioCtxRef.current = null;
      }
      if (filterPipelineRef.current) {
        filterPipelineRef.current.destroy();
        filterPipelineRef.current = null;
      }
      if (rawVideoTrackRef.current) {
        try { rawVideoTrackRef.current.stop(); } catch {}
        rawVideoTrackRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cleanupPeerConnection]);

  return {
    localStream,
    remoteStream,
    connectionState,
    isAudioMuted,
    isVideoMuted,
    facingMode,
    hasCameraPermission,
    error,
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
    refreshDevices,
    prewarmPeerConnection,
    startScreenShare,
    stopScreenShare,
    toggleScreenShare,
    clearScreenShareError,
    recoverMediaOnResume,
  };
}

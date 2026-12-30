'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Video, Camera, Mic, Sparkles, Globe, Lock } from 'lucide-react';
import { useUser, useClerk } from "@clerk/nextjs";
import { checkAvailability, completeOnboarding } from './actions';
import Header from './components/Header';
import Footer from './components/Footer';
import CameraMicSettingsButton from './components/CameraMicSettingsButton';
import { getSavedSpeakerDeviceId, notifyNativeBluetoothWarmup, saveSpeakerDeviceId } from './utils/audioRouting';
import HowItWorks from './components/landing/HowItWorks';
import EarningsCalculator from './components/landing/EarningsCalculator';
import HeroRecorderBar, { type HeroRecorderHandle } from './components/landing/HeroRecorderBar';
import {
  CameraEffectToggles,
  CameraFilterId,
  attachHandSwipeDetector,
  getCameraFilterPreset,
  persistCameraEffectToggle,
  persistCameraFilter,
  readCameraEffectToggles,
  readSavedCameraFilter,
  stepCameraFilter,
} from './utils/cameraFilters';
import {
  FaceMaskId,
  FacePoseTracker,
  drawLaughsFaceMask,
  getFaceMaskPreset,
  mapPoseToCoverBox,
  persistFaceMask,
  readSavedFaceMask,
  stepFaceMask,
} from './utils/faceMaskRenderer';
import { useSwipeFilmGesture } from './hooks/useSwipeFilmGesture';
import { attachPalmGestureDetector } from './utils/palmGestureDetector';

export default function LandingPageClient({
  session,
  savedUsername,
  featuredCreators = [],
  initialIsPro = false,
}: {
  session: any,
  savedUsername: string | null,
  featuredCreators?: any[],
  initialIsPro?: boolean,
}) {
  const router = useRouter();
  const { user: clerkUser, isLoaded } = useUser();
  const { openSignIn } = useClerk();

  const [isPro, setIsPro] = useState(initialIsPro);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [talkMode, setTalkMode] = useState<'video' | 'audio'>('video');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefMatch, setPrefMatch] = useState<'all' | 'f' | 'm'>('all');
  const [prefRegion, setPrefRegion] = useState<'GLB' | 'IN' | 'US' | 'EU'>('GLB');
  const [prefMinAge, setPrefMinAge] = useState(18);
  const [prefMaxAge, setPrefMaxAge] = useState(35);
  const hasCustomPrefs = prefMatch !== 'all' || prefRegion !== 'GLB' || prefMinAge !== 18 || prefMaxAge !== 35;
  const [doubleTapRecordEnabled, setDoubleTapRecordEnabled] = useState(true);
  const [palmGestureEnabled, setPalmGestureEnabled] = useState(false);
  const [palmHoldProgress, setPalmHoldProgress] = useState(0);
  const [palmCountdown, setPalmCountdown] = useState<number | null>(null);
  const [palmStatus, setPalmStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const recorderRef = useRef<HeroRecorderHandle | null>(null);
  const heroHeadlineRef = useRef<HTMLHeadingElement | null>(null);
  const lastTapRef = useRef<number>(0);

  // Keep Pro status synced when user upgrades in modal without full page reload
  useEffect(() => {
    setIsPro(initialIsPro);
  }, [initialIsPro]);

  useEffect(() => {
    const refreshPlan = () => {
      fetch('/api/wallet')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data.isPro === 'boolean') {
            setIsPro(data.isPro);
          }
        })
        .catch(() => {});
    };
    window.addEventListener('supertime:plan-upgraded', refreshPlan);
    return () => window.removeEventListener('supertime:plan-upgraded', refreshPlan);
  }, []);

  // Restore user-customized hero headline client-side to avoid SSR hydration mismatch
  useEffect(() => {
    try {
      const saved = localStorage.getItem('supertime_hero_headline')?.trim();
      if (saved && heroHeadlineRef.current) {
        heroHeadlineRef.current.textContent = saved.slice(0, 64);
      }
    } catch {}
  }, []);
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  // The server already resolved the session for this request. Use it for the
  // first paint so a signed-in reload never renders the logged-out landing
  // page while Clerk's client bundle is still loading.
  const isLoggedIn = isLoaded ? !!clerkUser : !!session?.user;

  // Ref for smooth-scrolling to claim input from calculator / how-it-works
  const claimInputRef = useRef<HTMLInputElement>(null);

  const scrollToClaim = () => {
    if (claimInputRef.current) {
      claimInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      claimInputRef.current.focus();
    }
  };

  // Live selfie camera preview for signed-in users
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Tracks whether this page is still mounted. A getUserMedia that resolves
  // after the user has navigated away must release the camera immediately —
  // otherwise the device stays locked and the talk can never open it.
  const mountedRef = useRef(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Hardware device selection (Camera, Mic, Speaker) + Pre-Call Film Looks
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [speakerDevices, setSpeakerDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(() => getSavedSpeakerDeviceId());
  const micUnlockAttemptedRef = useRef(false);
  const micUnlockInFlightRef = useRef(false);

  const [effectToggles, setEffectToggles] = useState<CameraEffectToggles>(() => readCameraEffectToggles());
  const [cameraFilter, setCameraFilter] = useState<CameraFilterId>(() => readSavedCameraFilter());
  const [faceMask, setFaceMask] = useState<FaceMaskId>(() => readSavedFaceMask());
  const [filterToast, setFilterToast] = useState<{ label: string; desc: string; byHand?: boolean } | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const effectTogglesRef = useRef<CameraEffectToggles>(effectToggles);
  effectTogglesRef.current = effectToggles;
  const cameraFilterRef = useRef<CameraFilterId>(cameraFilter);
  cameraFilterRef.current = cameraFilter;
  const faceMaskRef = useRef<FaceMaskId>(faceMask);
  faceMaskRef.current = faceMask;
  const maskOverlayRef = useRef<HTMLCanvasElement | null>(null);

  const toggleEffect = useCallback((key: keyof CameraEffectToggles) => {
    setEffectToggles((prev) => {
      const nextVal = !prev[key];
      const next = { ...prev, [key]: nextVal };
      effectTogglesRef.current = next;
      persistCameraEffectToggle(key, nextVal);
      if (key === 'videoFilters' && !nextVal) {
        setCameraFilter('natural');
        cameraFilterRef.current = 'natural';
        persistCameraFilter('natural');
      }
      if (key === 'faceGestures' && !nextVal) {
        setFaceMask('none');
        faceMaskRef.current = 'none';
        persistFaceMask('none');
      }
      return next;
    });
  }, []);

  const selectFilmFilter = useCallback((nextId: CameraFilterId, byHand = false, showFeedback = true) => {
    setCameraFilter(nextId);
    cameraFilterRef.current = nextId;
    persistCameraFilter(nextId);
    if (showFeedback) {
      const preset = getCameraFilterPreset(nextId);
      setFilterToast({ label: preset.label, desc: preset.desc, byHand });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setFilterToast(null), 1350);
    }
  }, []);

  const selectFaceMask = useCallback((nextMaskId: FaceMaskId, byHand = false, showFeedback = true) => {
    setFaceMask(nextMaskId);
    faceMaskRef.current = nextMaskId;
    persistFaceMask(nextMaskId);
    if (showFeedback) {
      const preset = getFaceMaskPreset(nextMaskId);
      setFilterToast({ label: preset.label, desc: preset.desc, byHand });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setFilterToast(null), 1350);
    }
  }, []);

  const swipeGestureHandlers = useSwipeFilmGesture({
    enabled:
      isLoggedIn &&
      talkMode === 'video' &&
      (effectToggles.videoFilters || effectToggles.faceGestures),
    onStep: (dir) => {
      if (!effectTogglesRef.current.videoFilters) return;
      selectFilmFilter(stepCameraFilter(cameraFilterRef.current, dir), false, true);
    },
    onVerticalStep: (dir) => {
      if (!effectTogglesRef.current.faceGestures) return;
      selectFaceMask(stepFaceMask(faceMaskRef.current, dir), false, true);
    },
  });

  useEffect(() => {
    fetch('/api/roulette/online')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data?.count === 'number') {
          setOnlineCount(data.count);
        }
      })
      .catch(() => { });
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!mountedRef.current) return;

      const vInputs = devices.filter((d) => d.kind === 'videoinput');
      const aInputs = devices.filter((d) => d.kind === 'audioinput');
      const aOutputs = devices.filter((d) => d.kind === 'audiooutput');
      setVideoDevices(vInputs);
      setAudioDevices(aInputs);
      setSpeakerDevices(aOutputs);

      if (vInputs.length > 0) {
        setSelectedVideoId((prev) => {
          if (prev && vInputs.some((d) => d.deviceId === prev)) return prev;
          const saved = typeof window !== 'undefined' ? localStorage.getItem('supertime_selected_cam') : null;
          const matching = vInputs.find((d) => d.deviceId === saved);
          return matching ? matching.deviceId : vInputs[0].deviceId;
        });
      }
      if (aInputs.length > 0) {
        setSelectedAudioId((prev) => {
          if (prev && aInputs.some((d) => d.deviceId === prev)) return prev;
          const saved = typeof window !== 'undefined' ? localStorage.getItem('supertime_selected_mic') : null;
          const matching = aInputs.find((d) => d.deviceId === saved);
          return matching ? matching.deviceId : aInputs[0].deviceId;
        });
      }
      if (aOutputs.length > 0) {
        setSelectedSpeakerId((prev) => {
          if (prev && aOutputs.some((d) => d.deviceId === prev)) return prev;
          const saved = getSavedSpeakerDeviceId();
          const matching = aOutputs.find((d) => d.deviceId === saved);
          return matching ? matching.deviceId : aOutputs[0].deviceId;
        });
      }
    } catch (err) {
      console.warn('[Landing Hero Preview] enumerateDevices error:', err);
    }
  }, []);

  // Browsers hide extra microphones & labels behind a single anonymized "Mic 1" placeholder
  // until microphone permission is granted for this origin. Probe once cleanly and stop
  // the temporary track immediately so preview stays muted and never locks the device.
  const unlockAudioDevices = useCallback(
    async (forceRetry = false) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      if (micUnlockInFlightRef.current) return;
      if (!forceRetry && micUnlockAttemptedRef.current) return;

      micUnlockAttemptedRef.current = true;
      micUnlockInFlightRef.current = true;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const aInputs = devices.filter((d) => d.kind === 'audioinput');
        const alreadyUnlocked = aInputs.some((d) => Boolean(d.label) && Boolean(d.deviceId));
        if (!alreadyUnlocked) {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          micStream.getTracks().forEach((track) => track.stop());
        }
        await refreshDevices();
      } catch (err) {
        console.warn('[Landing Hero Preview] Microphone unlock skipped/denied:', err);
        await refreshDevices();
      } finally {
        micUnlockInFlightRef.current = false;
      }
    },
    [refreshDevices]
  );

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', refreshDevices);
      };
    }
  }, [refreshDevices]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Hand-wave swipe detection on Landing camera mirror before starting Supertalk
  useEffect(() => {
    if (
      !isLoggedIn ||
      talkMode !== 'video' ||
      !cameraActive ||
      !effectToggles.handGestures ||
      (!effectToggles.videoFilters && !effectToggles.faceGestures)
    ) {
      return;
    }
    const detector = attachHandSwipeDetector(
      () => videoRef.current,
      (dir) => {
        if (!effectTogglesRef.current.videoFilters) return;
        const nextId = stepCameraFilter(cameraFilterRef.current, dir);
        selectFilmFilter(nextId, true, true);
      },
      {
        mirrored: true,
        onVerticalSwipe: (dir) => {
          if (!effectTogglesRef.current.faceGestures) return;
          const nextMask = stepFaceMask(faceMaskRef.current, dir);
          selectFaceMask(nextMask, true, true);
        },
      }
    );
    return () => detector.stop();
  }, [
    isLoggedIn,
    talkMode,
    cameraActive,
    effectToggles.handGestures,
    effectToggles.videoFilters,
    effectToggles.faceGestures,
    selectFilmFilter,
    selectFaceMask,
  ]);

  // Real-time tracked Face-Lab Laughs mask overlay on the pre-call camera mirror
  useEffect(() => {
    if (
      !isLoggedIn ||
      talkMode !== 'video' ||
      !cameraActive ||
      !effectToggles.faceGestures ||
      faceMask === 'none'
    ) {
      const canvas = maskOverlayRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const tracker = new FacePoseTracker();
    let rafId = 0;

    const renderLoop = () => {
      const video = videoRef.current;
      const canvas = maskOverlayRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cssW = canvas.clientWidth || window.innerWidth;
        const cssH = canvas.clientHeight || window.innerHeight;
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cssW, cssH);
          const now = performance.now();
          const pose = tracker.update(video, now);
          if (pose) {
            const box = mapPoseToCoverBox(
              pose,
              video.videoWidth,
              video.videoHeight,
              cssW,
              cssH,
              true
            );
            drawLaughsFaceMask(ctx, box, faceMask, now);
          }
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      cancelAnimationFrame(rafId);
      tracker.dispose();
    };
  }, [isLoggedIn, talkMode, cameraActive, faceMask]);

  const startCameraStream = async (targetVideoId?: string) => {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      const videoConstraints: MediaTrackConstraints = targetVideoId
        ? { deviceId: { exact: targetVideoId }, width: { ideal: 640 }, height: { ideal: 480 } }
        : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } };

      let stream: MediaStream;
      if (!micUnlockAttemptedRef.current) {
        micUnlockAttemptedRef.current = true;
        try {
          // Request camera + mic once together so live browsers reveal all connected
          // microphones/labels immediately, then release the temporary audio track.
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: true,
          });
          stream.getAudioTracks().forEach((track) => {
            track.stop();
            stream.removeTrack(track);
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false, // muted self-preview
        });
      }

      // The user may have navigated into the talk while we were waiting for
      // the camera. Release it so the talk can open the same device.
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setCameraError(null);

      // Populate labeled devices after permission is granted
      await refreshDevices();
    } catch (err: any) {
      console.warn('[Landing Hero Preview] Camera mirror error:', err);
      if (!mountedRef.current) return;
      setCameraActive(false);
      setCameraError(err.message || 'Camera preview not available');
      // Even if camera failed (e.g. desktop without webcam), still unlock mic options
      await unlockAudioDevices(false);
    }
  };

  // Initialize camera preview if user is signed in and in video mode
  useEffect(() => {
    if (!isLoggedIn) return;

    if (talkMode === 'audio') {
      // In audio mode, turn off camera mirror completely
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
      // Unlock & list all audio devices so mic can be selected
      unlockAudioDevices(false);
      return;
    }

    startCameraStream(selectedVideoId);

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [isLoggedIn, talkMode]);

  const handleVideoChange = async (newDeviceId: string) => {
    setSelectedVideoId(newDeviceId);
    try {
      localStorage.setItem('supertime_selected_cam', newDeviceId);
    } catch {}
    if (talkMode === 'video' && isLoggedIn) {
      await startCameraStream(newDeviceId);
    }
  };

  const handleAudioChange = (newDeviceId: string) => {
    setSelectedAudioId(newDeviceId);
    try {
      localStorage.setItem('supertime_selected_mic', newDeviceId);
    } catch {}
  };

  const handleSpeakerChange = (newDeviceId: string) => {
    setSelectedSpeakerId(newDeviceId);
    saveSpeakerDeviceId(newDeviceId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username) return;
    setError('');
    setLoading(true);

    try {
      const isAvailable = await checkAvailability(username);
      if (!isAvailable) {
        setError('Username taken. Try another?');
        setLoading(false);
        return;
      }

      if (isLoggedIn) {
        await completeOnboarding(username, 'creator');
        window.location.href = '/dashboard';
      } else {
        router.push(`/sign-in?forceRedirectUrl=/dashboard`);
      }
    } catch (e: any) {
      console.error("Claim Error:", e);
      setError(e.message || "Failed to process request. Try again.");
      setLoading(false);
    }
  };

  const supertalksHref = `/supertalks?mode=${talkMode}${
    selectedVideoId ? `&cam=${encodeURIComponent(selectedVideoId)}` : ''
  }${selectedAudioId ? `&mic=${encodeURIComponent(selectedAudioId)}` : ''}`;
  const activeFilmPreset = getCameraFilterPreset(
    effectToggles.videoFilters ? cameraFilter : 'natural'
  );

  const cancelPalmCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setPalmCountdown(null);
  }, []);

  const triggerPalmCountdown = useCallback(() => {
    if (countdownTimerRef.current) return;
    setPalmCountdown(3);
    let remaining = 3;
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setPalmCountdown(null);
        recorderRef.current?.toggleRecording();
      } else {
        setPalmCountdown(remaining);
      }
    }, 1000);
  }, []);

  useEffect(() => {
    if (!isLoggedIn || talkMode !== 'video' || !cameraActive || !palmGestureEnabled) {
      setPalmHoldProgress(0);
      setPalmStatus('idle');
      return;
    }

    const detector = attachPalmGestureDetector(
      () => videoRef.current,
      () => triggerPalmCountdown(),
      {
        holdMs: 650,
        cooldownMs: 5000,
        onHoldProgress: (p) => setPalmHoldProgress(p),
        onStatus: (s) => setPalmStatus(s),
      }
    );

    return () => {
      detector.stop();
      setPalmHoldProgress(0);
    };
  }, [cameraActive, isLoggedIn, palmGestureEnabled, talkMode, triggerPalmCountdown]);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  const handleViewfinderTap = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!doubleTapRecordEnabled) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-no-swipe="true"], button, a, input, select, textarea')) return;

      const now = Date.now();
      if (now - lastTapRef.current < 320) {
        lastTapRef.current = 0;
        recorderRef.current?.toggleRecording();
      } else {
        lastTapRef.current = now;
      }
    },
    [doubleTapRecordEnabled]
  );

  if (isLoggedIn) {
    return (
      <div
        className="fixed inset-0 h-[100dvh] w-full bg-neutral-950 text-white font-sans select-none touch-none overscroll-none antialiased flex flex-col overflow-hidden cursor-grab active:cursor-grabbing"
        onPointerUp={handleViewfinderTap}
        {...swipeGestureHandlers}
      >
        {/* Always-Visible Top Navigation Bar */}
        <div className="relative z-30 shrink-0">
          <Header />
        </div>

        {/* Full-Screen Live Viewfinder Backdrop */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          {talkMode === 'audio' ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-950 select-none">
              <div className="relative flex items-center justify-center mb-4">
                <div className="w-40 h-40 rounded-full bg-white/5 animate-ping absolute" />
                <div className="w-28 h-28 rounded-full bg-white/10 animate-pulse absolute" />
                <div className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-2xl relative z-10">
                  <Mic className="w-7 h-7" />
                </div>
              </div>
              <p className="text-sm font-semibold text-white tracking-tight">Audio Mode Ready</p>
              <p className="text-xs text-neutral-400 mt-1">Camera off · Matching voice-first</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  filter: activeFilmPreset.cssFilter !== 'none' ? activeFilmPreset.cssFilter : undefined,
                }}
                className={`w-full h-full object-cover -scale-x-100 transition-all duration-300 ${
                  cameraActive ? 'opacity-100' : 'opacity-0'
                }`}
              />
              {cameraActive && activeFilmPreset.tint && (
                <div
                  className="absolute inset-0 pointer-events-none transition-colors duration-300"
                  style={{
                    backgroundColor: activeFilmPreset.tint.color,
                    opacity: activeFilmPreset.tint.opacity,
                  }}
                />
              )}
              {cameraActive && effectToggles.faceGestures && faceMask !== 'none' && (
                <canvas
                  ref={maskOverlayRef}
                  className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
                />
              )}
              {cameraActive && activeFilmPreset.letterbox && (
                <>
                  <div className="absolute top-0 inset-x-0 h-[10%] bg-[#060606] z-10 transition-all duration-300" />
                  <div className="absolute bottom-0 inset-x-0 h-[10%] bg-[#060606] z-10 transition-all duration-300" />
                </>
              )}
              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-neutral-950">
                  <div className="w-12 h-12 rounded-full bg-white/5 border border-white/15 flex items-center justify-center mb-3">
                    <Camera className="w-5 h-5 text-neutral-400" />
                  </div>
                  <p className="text-xs sm:text-sm text-neutral-400 max-w-xs">
                    {cameraError ? cameraError : 'Starting full-screen camera mirror...'}
                  </p>
                </div>
              )}
            </>
          )}

          {/* Subtle Atmospheric Vignette (no heavy grey band at bottom) */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30" />
        </div>

        {/* Transient Gesture / Film Look Feedback HUD */}
        {filterToast && talkMode === 'video' && (
          <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-30">
            <div className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-xl border border-white/20 text-white shadow-2xl flex items-center gap-2">
              <span className="text-xs font-semibold tracking-tight">
                {filterToast.byHand ? '✋ ' : ''}{filterToast.label}
              </span>
              <span className="text-[11px] text-neutral-400 border-l border-white/15 pl-2">
                {filterToast.desc}
              </span>
            </div>
          </div>
        )}

        {/* Samsung-Style Palm Hold Progress Ring */}
        {palmHoldProgress > 0 && palmCountdown === null && (
          <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-30">
            <div className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-xl border border-white/20 text-white shadow-2xl flex items-center gap-2.5">
              <span className="text-sm">✋</span>
              <div className="w-16 h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-100"
                  style={{ width: `${Math.round(palmHoldProgress * 100)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-300">
                Hold
              </span>
            </div>
          </div>
        )}

        {/* Samsung-Style 3-2-1 Palm Countdown Overlay */}
        {palmCountdown !== null && (
          <div
            data-no-swipe="true"
            onClick={cancelPalmCountdown}
            className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/30 backdrop-blur-[2px] cursor-pointer"
          >
            <div className="w-28 h-28 rounded-full bg-black/70 border border-white/30 flex items-center justify-center shadow-2xl">
              <span className="text-5xl font-bold tracking-tight text-white tabular-nums">
                {palmCountdown}
              </span>
            </div>
            <span className="mt-3 px-3 py-1 rounded-full bg-black/70 border border-white/15 text-[11px] text-neutral-300">
              Tap anywhere to cancel
            </span>
          </div>
        )}

        {/* Full-Width Top-Right Corner: Quiet Recorder + Archive + Device Controls (vertical centered camera shutter rail in mobile landscape) */}
        <div className="relative z-30 shrink-0 w-full px-4 sm:px-6 pt-3 sm:pt-4 flex justify-end pointer-events-none mobile-landscape:fixed mobile-landscape:inset-y-0 mobile-landscape:right-0 mobile-landscape:w-auto mobile-landscape:pt-0 mobile-landscape:px-0 mobile-landscape:pr-[max(env(safe-area-inset-right),16px)] mobile-landscape:items-center mobile-landscape:justify-center">
          <div className="pointer-events-auto flex items-center gap-1.5 mobile-landscape:flex-col mobile-landscape:gap-4 mobile-landscape:items-center">
            <HeroRecorderBar
              ref={recorderRef}
              cameraRailMode
              talkMode={talkMode}
              cameraActive={cameraActive}
              cameraStreamRef={streamRef}
              videoElementRef={videoRef}
              maskCanvasRef={maskOverlayRef}
              selectedAudioId={selectedAudioId}
              activeFilterLabel={activeFilmPreset.label}
              activeFilterPreset={activeFilmPreset}
              faceMaskActive={effectToggles.faceGestures && faceMask !== 'none'}
              username={savedUsername}
              isPro={isPro}
            />
            <div className="mobile-landscape:order-1">
              <CameraMicSettingsButton
                mode={talkMode}
                videoDevices={videoDevices}
                audioDevices={audioDevices}
                speakerDevices={speakerDevices}
                selectedVideoId={selectedVideoId}
                selectedAudioId={selectedAudioId}
                selectedSpeakerId={selectedSpeakerId}
                onVideoChange={(id) => void handleVideoChange(id)}
                onAudioChange={handleAudioChange}
                onSpeakerChange={handleSpeakerChange}
                onMicInteract={() => {
                  notifyNativeBluetoothWarmup();
                  if (audioDevices.every((d) => !d.label || !d.deviceId)) {
                    void unlockAudioDevices(true);
                  } else {
                    void refreshDevices();
                  }
                }}
                onMenuOpen={() => {
                  notifyNativeBluetoothWarmup();
                  if (audioDevices.every((d) => !d.label || !d.deviceId)) {
                    void unlockAudioDevices(true);
                  } else {
                    void refreshDevices();
                  }
                }}
                cameraFallbackLabel={cameraActive ? 'Camera Connected' : 'Default Camera'}
                effectToggles={effectToggles}
                onToggleEffect={toggleEffect}
                doubleTapRecord={doubleTapRecordEnabled}
                onToggleDoubleTapRecord={() => setDoubleTapRecordEnabled((v) => !v)}
                palmRecord={palmGestureEnabled}
                palmRecordStatus={palmStatus}
                onTogglePalmRecord={() => setPalmGestureEnabled((v) => !v)}
              />
            </div>
          </div>
        </div>

        {/* Always-Visible Foreground Text & CTA (above transparent bottom nav on phone; horizontal row in mobile landscape) */}
        <main className="relative z-20 flex-1 flex flex-col justify-end w-full max-w-6xl mx-auto px-5 sm:px-8 md:px-12 pb-24 sm:pb-16 mobile-landscape:max-w-none mobile-landscape:pl-[max(env(safe-area-inset-left),20px)] mobile-landscape:pr-28 mobile-landscape:pb-4">

          <div className="flex flex-col items-start gap-6 mobile-landscape:gap-2.5">
            {/* Bottom-Left: Hero Text & Action Stack */}
            <div className="space-y-3.5 max-w-md mobile-landscape:max-w-none mobile-landscape:space-y-2">
              <h1
                ref={heroHeadlineRef}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-label="Edit hero headline (default: Talk live in Supertime.)"
                title="Click to edit"
                spellCheck={false}
                data-no-swipe="true"
                onPaste={(e) => {
                  e.preventDefault();
                  const text = e.clipboardData.getData('text/plain').replace(/\s+/g, ' ').trim().slice(0, 64);
                  document.execCommand('insertText', false, text);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.currentTarget.textContent = 'Talk live in Supertime.';
                    try { localStorage.removeItem('supertime_hero_headline'); } catch {}
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  const cleaned = (e.currentTarget.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 64);
                  const next = cleaned || 'Talk live in Supertime.';
                  e.currentTarget.textContent = next;
                  try {
                    if (next === 'Talk live in Supertime.') {
                      localStorage.removeItem('supertime_hero_headline');
                    } else {
                      localStorage.setItem('supertime_hero_headline', next);
                    }
                  } catch {}
                }}
                className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white leading-[1.08] drop-shadow-lg outline-none cursor-text rounded-lg px-1 -mx-1 hover:bg-white/5 focus:bg-white/10 transition-colors mobile-landscape:text-2xl"
              >
                Talk live in Supertime.
              </h1>

              <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed max-w-sm drop-shadow mobile-landscape:hidden">
                Spontaneous 1-on-1 conversations with real people. Pure human presence.
              </p>

              {/* Controls: stacked on portrait, sleek single horizontal row in mobile landscape */}
              <div className="flex flex-col gap-3.5 mobile-landscape:flex-row mobile-landscape:items-center mobile-landscape:gap-2.5">
              {/* Compact Media Mode Switcher + Minimal Black Globe Preferences */}
              <div className="flex items-center gap-2" data-no-swipe="true">
                <div className="inline-flex items-center p-0.5 rounded-xl bg-black/60 backdrop-blur-xl border border-white/15 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setTalkMode('video')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[10px] text-[11px] font-semibold transition-all cursor-pointer ${
                      talkMode === 'video'
                        ? 'bg-white text-black shadow-xs'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    <Video className="w-3 h-3" />
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTalkMode('audio')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[10px] text-[11px] font-semibold transition-all cursor-pointer ${
                      talkMode === 'audio'
                        ? 'bg-white text-black shadow-xs'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    <Mic className="w-3 h-3" />
                    <span>Audio</span>
                  </button>
                </div>

                {/* Minimal Black Earth Preferences Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPrefsOpen((o) => !o)}
                    aria-label="Preferences"
                    title="Preferences"
                    className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all cursor-pointer shadow-lg ${
                      prefsOpen
                        ? 'bg-black border-white/40 text-white'
                        : 'bg-black/80 border-white/15 text-neutral-300 hover:text-white hover:border-white/35'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </button>

                  {prefsOpen && (
                    <div
                      data-no-swipe="true"
                      className="absolute bottom-11 left-0 w-72 max-w-[calc(100vw-2rem)] rounded-[22px] bg-[#09090b]/95 backdrop-blur-2xl border border-white/[0.12] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)] z-40"
                    >
                      {/* Subtle top hairline sheen */}
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />

                      {/* Top Upgrade / Save CTA */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPrefsOpen(false);
                          window.setTimeout(() => {
                            window.dispatchEvent(new Event('supertime:open-upgrade'));
                          }, 0);
                        }}
                        className={`w-full px-4 py-3 flex items-center justify-between gap-2 border-b border-white/[0.08] text-left transition-colors cursor-pointer ${
                          hasCustomPrefs
                            ? 'bg-white text-black hover:bg-neutral-200'
                            : 'bg-white/[0.06] hover:bg-white/[0.12] text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Lock className={`w-3.5 h-3.5 shrink-0 ${hasCustomPrefs ? 'text-black' : 'text-white'}`} />
                          <span className="text-xs font-semibold tracking-tight truncate">
                            {hasCustomPrefs ? 'Upgrade to save' : 'Filter with Pro'}
                          </span>
                        </div>
                        <span className={`text-xs shrink-0 ${hasCustomPrefs ? 'text-black/70' : 'text-neutral-400'}`}>→</span>
                      </button>

                      {/* Interactive filter preview */}
                      <div className="p-4 space-y-3.5">
                        {/* Active live line */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                            <span className="text-xs font-medium text-white tracking-tight">
                              {prefMatch === 'all' ? 'Anyone' : prefMatch === 'f' ? 'Women' : 'Men'} · {prefRegion === 'GLB' ? 'Worldwide' : prefRegion}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-neutral-500">
                            {hasCustomPrefs ? 'Preview' : 'Live'}
                          </span>
                        </div>

                        {/* Match */}
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-neutral-400">Match</span>
                          <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/10 text-xs">
                            {([
                              { id: 'all', label: 'All' },
                              { id: 'f', label: '♀' },
                              { id: 'm', label: '♂' },
                            ] as const).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setPrefMatch(opt.id)}
                                className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer ${
                                  prefMatch === opt.id
                                    ? 'bg-white text-black font-medium'
                                    : 'text-neutral-300 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Region */}
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-neutral-400">Region</span>
                          <div className="flex items-center gap-1 text-[10px] font-mono">
                            {(['GLB', 'IN', 'US', 'EU'] as const).map((code) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => setPrefRegion(code)}
                                className={`px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                                  prefRegion === code
                                    ? 'border-white bg-white text-black font-semibold'
                                    : 'border-white/10 text-neutral-400 hover:text-white hover:border-white/30'
                                }`}
                              >
                                {code}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Interactive Age Range */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-neutral-400">Age</span>
                            <span className="text-[10px] font-mono text-white tabular-nums">
                              {prefMinAge} — {prefMaxAge}
                            </span>
                          </div>
                          <div className="relative h-5 flex items-center">
                            <div className="absolute inset-x-0 h-[3px] rounded-full bg-white/15" />
                            <div
                              className="absolute h-[3px] rounded-full bg-white/80"
                              style={{
                                left: `${((prefMinAge - 18) / (65 - 18)) * 100}%`,
                                right: `${100 - ((prefMaxAge - 18) / (65 - 18)) * 100}%`,
                              }}
                            />
                            <input
                              type="range"
                              min={18}
                              max={65}
                              value={prefMinAge}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setPrefMinAge(Math.min(val, prefMaxAge - 1));
                              }}
                              aria-label="Minimum age"
                              className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:shadow"
                            />
                            <input
                              type="range"
                              min={18}
                              max={65}
                              value={prefMaxAge}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setPrefMaxAge(Math.max(val, prefMinAge + 1));
                              }}
                              aria-label="Maximum age"
                              className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:shadow"
                            />
                          </div>
                        </div>

                        {/* Save button */}
                        <div className="pt-1 flex items-center gap-2">
                          {hasCustomPrefs && (
                            <button
                              type="button"
                              onClick={() => {
                                setPrefMatch('all');
                                setPrefRegion('GLB');
                                setPrefMinAge(18);
                                setPrefMaxAge(35);
                              }}
                              className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-neutral-300 transition-colors cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPrefsOpen(false);
                              if (hasCustomPrefs) {
                                window.setTimeout(() => {
                                  window.dispatchEvent(new Event('supertime:open-upgrade'));
                                }, 0);
                              }
                            }}
                            className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                              hasCustomPrefs
                                ? 'bg-white text-black hover:bg-neutral-200'
                                : 'bg-white/10 text-neutral-300 hover:bg-white/15 border border-white/10'
                            }`}
                          >
                            {hasCustomPrefs && <Lock className="w-3 h-3" />}
                            <span>{hasCustomPrefs ? 'Save' : 'Done'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Primary CTA */}
              <div className="max-w-xs w-full mobile-landscape:w-auto mobile-landscape:max-w-none">
                <Link
                  href={supertalksHref}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-white text-black font-bold text-sm sm:text-base hover:bg-neutral-200 active:scale-[0.99] transition-all cursor-pointer shadow-2xl whitespace-nowrap mobile-landscape:w-auto mobile-landscape:py-2 mobile-landscape:px-5 mobile-landscape:text-xs mobile-landscape:rounded-xl"
                >
                  <span>{talkMode === 'audio' ? 'Start an Audio Supertalk' : 'Start a Supertalk'}</span>
                </Link>
              </div>
              </div>
            </div>
          </div>
        </main>

        {/* Always-Visible Bottom Bar / Footer (desktop only, transparent over mirror) */}
        <Footer className="hidden md:block relative z-20 py-2 !bg-transparent border-t border-white/10 text-neutral-300" showFearless={false} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-foreground selection:text-background antialiased transition-colors duration-300 flex flex-col justify-between">
      {/* Navigation */}
      <Header />

      {/* Hero Section — Balanced, Modern & Fit Within Viewport */}
      <section className="py-6 sm:py-8 md:py-10 flex-1 flex flex-col justify-center overflow-x-hidden">
        <div className="w-full px-5 sm:px-8 md:px-12 max-w-5xl mx-auto">

          {/* ============================================================== */}
          {/* SIGNED-OUT HERO STATE: Left Content + Right Claim Card        */}
          {/* ============================================================== */}
          <div className="grid md:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left Column: Heading, Subtitle, Switcher, Button & Online Count */}
              <div className="md:col-span-7 min-w-0 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-border text-xs font-semibold text-muted shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Monetize your time & presence directly</span>
                </div>

                <h1 className="text-[26px] sm:text-4xl md:text-5xl font-extrabold tracking-tight text-foreground leading-[1.1]">
                  Your presence has value.<br />
                  Get paid to talk live.
                </h1>

                <p className="text-sm sm:text-base text-muted leading-relaxed max-w-md">
                  Claim your custom link, set your rate per minute or session, and host 1:1 video calls with clients, fans, and peers. Direct browser HD calls, upfront payments, and 24h UPI payouts.
                </p>

                {/* Primary Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-2.5 max-w-md pt-1">
                  <button
                    type="button"
                    onClick={scrollToClaim}
                    className="flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-bold text-sm hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer shadow-sm"
                  >
                    <span>Claim Your Link</span>
                  </button>

                  <Link
                    href={supertalksHref}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-surface border border-border text-foreground font-semibold text-xs hover:border-foreground/30 transition-all cursor-pointer shrink-0"
                  >
                    <Video className="w-3.5 h-3.5 text-muted" />
                    <span>Try Free Supertalk</span>
                  </Link>
                </div>

                {/* Discovery */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted max-w-sm px-1 pt-0.5">
                  {onlineCount !== null && onlineCount > 0 && (
                    <>
                      <span className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {`${onlineCount.toLocaleString()} live now`}
                      </span>
                      <span>·</span>
                    </>
                  )}
                  <Link href="/explore" className="hover:text-foreground underline underline-offset-2 font-medium">
                    Explore artists
                  </Link>
                </div>
              </div>

              {/* Right Column: Claim Handle Card */}
              <div className="md:col-span-5 min-w-0 flex justify-center">
                <div className="w-full max-w-sm p-5 sm:p-6 rounded-3xl bg-surface border border-border shadow-xs space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-muted uppercase tracking-wider mb-1">
                      Claim your personal link
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      Reserve your personal handle for direct paid calls, bookings, and live presence.
                    </p>
                  </div>

                  {!isLoggedIn && (
                    <>
                      <button
                        type="button"
                        onClick={() => openSignIn({ forceRedirectUrl: '/dashboard' })}
                        className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-background border border-border text-foreground font-semibold text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800/80 hover:border-foreground/30 active:scale-[0.99] transition-all cursor-pointer shadow-2xs"
                      >
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                          />
                          <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                          />
                          <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                          />
                          <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                          />
                        </svg>
                        <span>Continue with Google</span>
                      </button>

                      <div className="relative flex items-center py-0.5">
                        <div className="flex-grow border-t border-border" />
                        <span className="shrink-0 mx-3 text-[11px] font-medium text-muted uppercase tracking-wider">or</span>
                        <div className="flex-grow border-t border-border" />
                      </div>
                    </>
                  )}

                  <form onSubmit={handleSubmit} className="w-full">
                    <div className="flex items-center bg-background border border-border rounded-xl overflow-hidden focus-within:border-foreground transition-all p-1 shadow-xs">
                      <span className="text-muted text-[11px] sm:text-xs font-medium pl-2 sm:pl-2.5 select-none shrink-0">supertime.wtf/</span>
                      <input
                        ref={claimInputRef}
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                        placeholder="yourname"
                        className="flex-1 bg-transparent border-none outline-none text-foreground font-medium text-xs placeholder:text-muted/50 px-1.5 py-2 min-w-0"
                      />
                      <button
                        type="submit"
                        disabled={!username || loading}
                        className="bg-black dark:bg-white text-white dark:text-black text-xs font-semibold px-3 py-1.5 rounded-lg hover:opacity-90 disabled:opacity-40 transition-all shrink-0 cursor-pointer"
                      >
                        {loading ? '...' : 'Claim'}
                      </button>
                    </div>
                    {error && (
                      <div className="text-xs font-medium text-red-500 pt-1.5 pl-1">
                        {error}
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>

        </div>
      </section>

      {/* Marketing sections — only shown to visitors/logged-out users */}
      {!isLoggedIn && (
        <>
          {/* How It Works Section */}
          <section id="how-it-works" className="py-20 px-4 sm:px-6 md:px-8 border-t border-border bg-surface/30 scroll-mt-14">
            <HowItWorks onClaimClick={scrollToClaim} />
          </section>

          {/* Earnings Calculator Section */}
          <section id="calculator" className="py-20 px-4 sm:px-6 md:px-8 border-t border-border scroll-mt-14">
            <EarningsCalculator onClaimClick={scrollToClaim} />
          </section>

          {/* Bottom CTA Banner */}
          <section className="py-20 px-4 sm:px-6 md:px-8 border-t border-border bg-surface/50 text-center relative overflow-hidden">
            <div className="max-w-2xl mx-auto space-y-6 relative z-10">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Launch Today · 100% Free to Claim</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                Your link is waiting for you.
              </h2>

              <p className="text-sm sm:text-base text-muted leading-relaxed max-w-lg mx-auto">
                Reserve your handle today before someone else takes it. Set your rate and host your first paid 1-on-1 session tonight.
              </p>

              <form onSubmit={handleSubmit} className="max-w-md mx-auto">
                <div className="flex items-center bg-background border border-border rounded-2xl overflow-hidden focus-within:border-foreground transition-all p-1.5 shadow-sm">
                  <span className="text-muted text-xs sm:text-sm font-medium pl-3 select-none shrink-0">supertime.wtf/</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    placeholder="yourname"
                    className="flex-1 bg-transparent border-none outline-none text-foreground font-medium text-xs sm:text-sm placeholder:text-muted/50 px-2 py-2.5 min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={!username || loading}
                    className="bg-black dark:bg-white text-white dark:text-black text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-40 transition-all shrink-0 cursor-pointer"
                  >
                    {loading ? '...' : 'Claim Link'}
                  </button>
                </div>
                {error && (
                  <div className="text-xs font-medium text-red-500 pt-2 text-center">
                    {error}
                  </div>
                )}
              </form>
            </div>
          </section>
        </>
      )}

      {/* Footer */}
      <Footer
        className={isLoggedIn ? "mt-auto py-5" : "mt-auto pt-8 pb-6"}
        showFearless={!isLoggedIn}
      />
    </div>
  );
}

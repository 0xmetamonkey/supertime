'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Video, Camera, Mic, ChevronDown, Sparkles, SlidersHorizontal, X } from 'lucide-react';
import { useUser } from "@clerk/nextjs";
import { checkAvailability, completeOnboarding } from './actions';
import Header from './components/Header';
import Footer from './components/Footer';
import HowItWorks from './components/landing/HowItWorks';
import EarningsCalculator from './components/landing/EarningsCalculator';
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

export default function LandingPageClient({
  session,
  savedUsername,
  featuredCreators = []
}: {
  session: any,
  savedUsername: string | null,
  featuredCreators?: any[]
}) {
  const router = useRouter();
  const { user: clerkUser } = useUser();

  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [talkMode, setTalkMode] = useState<'video' | 'audio'>('video');
  const isLoggedIn = !!clerkUser;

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

  // Hardware device selection (Camera & Mic) + Pre-Call Film Looks
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);
  const deviceMenuRef = useRef<HTMLDivElement | null>(null);
  const micUnlockAttemptedRef = useRef(false);
  const micUnlockInFlightRef = useRef(false);

  useEffect(() => {
    if (!showDeviceMenu) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (deviceMenuRef.current && !deviceMenuRef.current.contains(event.target as Node)) {
        setShowDeviceMenu(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDeviceMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showDeviceMenu]);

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
      setVideoDevices(vInputs);
      setAudioDevices(aInputs);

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
      if (!targetVideoId && !micUnlockAttemptedRef.current) {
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

  if (isLoggedIn) {
    return (
      <div
        className="h-[100dvh] bg-neutral-950 text-white font-sans select-none touch-none overscroll-none antialiased flex flex-col relative overflow-hidden cursor-grab active:cursor-grabbing"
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

          {/* Subtle Atmospheric Gradient Vignette so foreground text and icons always pop */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/50" />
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

        {/* Full-Width Top-Right Corner: Compact Round Device Controls Button + Popover */}
        <div
          ref={deviceMenuRef}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="relative z-30 shrink-0 w-full px-4 sm:px-6 pt-3 sm:pt-4 flex justify-end pointer-events-none"
        >
          <div className="relative pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                const nextOpen = !showDeviceMenu;
                setShowDeviceMenu(nextOpen);
                if (nextOpen && audioDevices.every((d) => !d.label || !d.deviceId)) {
                  void unlockAudioDevices(true);
                } else if (nextOpen) {
                  void refreshDevices();
                }
              }}
              aria-label="Camera and microphone options"
              aria-expanded={showDeviceMenu}
              title="Camera & Microphone"
              className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-xl border shadow-xl transition-all cursor-pointer active:scale-95 ${
                showDeviceMenu
                  ? 'bg-white text-black border-white'
                  : 'bg-black/55 hover:bg-black/75 text-white border-white/20'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {showDeviceMenu && (
              <div className="absolute right-0 top-12 w-72 max-w-[calc(100vw-2rem)] p-3.5 rounded-2xl bg-neutral-950/92 backdrop-blur-2xl border border-white/15 shadow-2xl text-white space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    Camera &amp; Mic
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDeviceMenu(false)}
                    aria-label="Close device settings"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {talkMode === 'video' && (
                  <div className="space-y-1">
                    <label className="text-[11px] text-neutral-400 font-medium block">Camera</label>
                    <div className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors">
                      <Camera className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                      <select
                        value={selectedVideoId}
                        onChange={(e) => handleVideoChange(e.target.value)}
                        className="bg-transparent text-white text-xs font-medium outline-none cursor-pointer w-full truncate appearance-none pr-4"
                        title="Select Camera"
                      >
                        {videoDevices.length > 0 ? (
                          videoDevices.map((d, i) => (
                            <option key={d.deviceId || i} value={d.deviceId} className="bg-neutral-900 text-white text-xs">
                              {d.label || `Camera ${i + 1}`}
                            </option>
                          ))
                        ) : (
                          <option value="" className="bg-neutral-900 text-white text-xs">
                            {cameraActive ? 'Camera Connected' : 'Default Camera'}
                          </option>
                        )}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 pointer-events-none shrink-0" />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] text-neutral-400 font-medium block">Microphone</label>
                  <div className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors">
                    <Mic className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                    <select
                      value={selectedAudioId}
                      onChange={(e) => handleAudioChange(e.target.value)}
                      onPointerDown={() => {
                        if (audioDevices.every((d) => !d.label || !d.deviceId)) {
                          void unlockAudioDevices(true);
                        }
                      }}
                      onFocus={() => {
                        if (audioDevices.every((d) => !d.label || !d.deviceId)) {
                          void unlockAudioDevices(true);
                        }
                      }}
                      className="bg-transparent text-white text-xs font-medium outline-none cursor-pointer w-full truncate appearance-none pr-4"
                      title="Select Microphone"
                    >
                      {audioDevices.length > 0 ? (
                        audioDevices.map((d, i) => (
                          <option key={d.deviceId || i} value={d.deviceId} className="bg-neutral-900 text-white text-xs">
                            {d.label || `Mic ${i + 1}`}
                          </option>
                        ))
                      ) : (
                        <option value="" className="bg-neutral-900 text-white text-xs">Default Mic</option>
                      )}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 pointer-events-none shrink-0" />
                  </div>
                </div>

                {talkMode === 'video' && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
                      Effects &amp; Gestures
                    </span>
                    <div className="space-y-1.5">
                      {(
                        [
                          {
                            key: 'faceGestures',
                            label: 'Face Gestures',
                            desc: 'Face masks & up/down swipe',
                          },
                          {
                            key: 'videoFilters',
                            label: 'Video Filters',
                            desc: 'Film looks & left/right swipe',
                          },
                          {
                            key: 'handGestures',
                            label: 'Hand Gestures',
                            desc: 'Wave hand to switch',
                          },
                        ] as const
                      ).map((item) => {
                        const enabled = effectToggles[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            onClick={() => toggleEffect(item.key)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-white">{item.label}</div>
                              <div className="text-[10px] text-neutral-400 truncate">{item.desc}</div>
                            </div>
                            <span
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                enabled ? 'bg-emerald-500' : 'bg-white/20'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                  enabled ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Always-Visible Foreground Text & CTA */}
        <main className="relative z-20 flex-1 flex flex-col justify-end w-full max-w-6xl mx-auto px-5 sm:px-8 md:px-12 pb-5 sm:pb-8">

          <div className="flex flex-col items-start gap-6">
            {/* Bottom-Left: Hero Text & Action Stack */}
            <div className="space-y-3.5 max-w-md">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white leading-[1.08] drop-shadow-lg">
                Talk live in Supertime.
              </h1>

              <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed max-w-sm drop-shadow">
                Spontaneous 1-on-1 conversations with real people. Pure human presence.
              </p>

              {/* Media Mode Switcher (Video vs Audio-Only) */}
              <div className="flex items-center p-1 rounded-2xl bg-black/60 backdrop-blur-xl border border-white/15 shadow-lg max-w-sm">
                <button
                  type="button"
                  onClick={() => setTalkMode('video')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    talkMode === 'video'
                      ? 'bg-white text-black shadow-xs'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Video Mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTalkMode('audio')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    talkMode === 'audio'
                      ? 'bg-white text-black shadow-xs'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Audio Only</span>
                </button>
              </div>

              {/* Primary CTA */}
              <div className="max-w-sm">
                <Link
                  href={supertalksHref}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-white text-black font-bold text-sm sm:text-base hover:bg-neutral-200 active:scale-[0.99] transition-all cursor-pointer shadow-2xl"
                >
                  <span>{talkMode === 'audio' ? 'Start an Audio Supertalk' : 'Start a Supertalk'}</span>
                </Link>
              </div>
            </div>
          </div>
        </main>

        {/* Always-Visible Bottom Bar / Footer */}
        <Footer className="relative z-20 py-2.5 bg-black/55 backdrop-blur-md border-t border-white/10 text-neutral-400" showFearless={false} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-foreground selection:text-background antialiased transition-colors duration-300 flex flex-col justify-between">
      {/* Navigation */}
      <Header />

      {/* Hero Section — Balanced, Modern & Fit Within Viewport */}
      <section className="py-6 sm:py-8 md:py-10 flex-1 flex flex-col justify-center">
        <div className="w-full px-5 sm:px-8 md:px-12 max-w-5xl mx-auto">

          {/* ============================================================== */}
          {/* SIGNED-OUT HERO STATE: Left Content + Right Claim Card        */}
          {/* ============================================================== */}
          <div className="grid md:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left Column: Heading, Subtitle, Switcher, Button & Online Count */}
              <div className="md:col-span-7 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-border text-xs font-semibold text-muted shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Monetize your time & presence directly</span>
                </div>

                <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-foreground leading-[1.1]">
                  Your presence has value.<br />
                  Get paid to talk live.
                </h1>

                <p className="text-sm sm:text-base text-muted leading-relaxed max-w-md">
                  Claim your custom link, set your rate per minute or session, and host 1:1 video calls with clients, fans, and peers. Direct browser HD calls, upfront payments, and instant payouts.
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
              <div className="md:col-span-5 flex justify-center">
                <div className="w-full max-w-sm p-5 sm:p-6 rounded-3xl bg-surface border border-border shadow-xs space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-muted uppercase tracking-wider mb-1">
                      Claim your personal link
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      Reserve your personal handle for direct paid calls, bookings, and live presence.
                    </p>
                  </div>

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

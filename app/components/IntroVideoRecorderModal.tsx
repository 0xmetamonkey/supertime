'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  Square,
  Play,
  Pause,
  RotateCcw,
  Check,
  X,
  Loader2,
  Volume2,
  VolumeX,
  AlertCircle,
  Clock,
} from 'lucide-react';
import {
  CameraFilterId,
  FilteredVideoPipeline,
  attachHandSwipeDetector,
  createFilteredVideoPipeline,
  getCameraFilterPreset,
  persistCameraFilter,
  readSavedCameraFilter,
  stepCameraFilter,
} from '@/app/utils/cameraFilters';
import { CameraFilterBar } from './CameraFilterStrip';

interface IntroVideoRecorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (videoUrl: string) => void;
  username: string;
}

export default function IntroVideoRecorderModal({
  isOpen,
  onClose,
  onSuccess,
  username,
}: IntroVideoRecorderModalProps) {
  const [phase, setPhase] = useState<'preview' | 'recording' | 'review'>('preview');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(30);
  const [isUploading, setIsUploading] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [isPreviewMuted, setIsPreviewMuted] = useState(true);
  const [isPlayingReview, setIsPlayingReview] = useState(true);
  const [cameraFilter, setCameraFilter] = useState<CameraFilterId>(() => readSavedCameraFilter());

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);
  const filterPipelineRef = useRef<FilteredVideoPipeline | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const cameraFilterRef = useRef<CameraFilterId>(cameraFilter);
  cameraFilterRef.current = cameraFilter;

  // Stop all camera and mic tracks cleanly
  const stopTracks = useCallback(() => {
    if (filterPipelineRef.current) {
      filterPipelineRef.current.destroy();
      filterPipelineRef.current = null;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((track) => track.stop());
      rawStreamRef.current = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
  }, [stream]);

  const applyIntroFilter = useCallback(
    (filterId: CameraFilterId, baseStream?: MediaStream | null) => {
      const raw = baseStream || rawStreamRef.current;
      if (!raw) return;
      const rawVideo = raw.getVideoTracks()[0];
      if (!rawVideo) return;

      if (filterId === 'natural') {
        if (filterPipelineRef.current) {
          filterPipelineRef.current.destroy();
          filterPipelineRef.current = null;
        }
        setStream(raw);
        return;
      }

      if (filterPipelineRef.current) {
        filterPipelineRef.current.setFilter(filterId);
        return;
      }

      const pipeline = createFilteredVideoPipeline(rawVideo, filterId);
      if (!pipeline) {
        setStream(raw);
        return;
      }
      filterPipelineRef.current = pipeline;
      const outStream = new MediaStream([pipeline.track, ...raw.getAudioTracks()]);
      setStream(outStream);
    },
    []
  );

  const handleFilterChange = (nextId: CameraFilterId) => {
    setCameraFilter(nextId);
    persistCameraFilter(nextId);
    applyIntroFilter(nextId);
  };

  // Request camera and microphone stream
  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      // Prefer vertical aspect ratio (9:16) for mobile-friendly intro reels
      const userMedia = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
        audio: true,
      });

      rawStreamRef.current = userMedia;
      applyIntroFilter(cameraFilter, userMedia);
    } catch (err: any) {
      console.warn('Initial camera constraint failed, falling back to standard constraints', err);
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        rawStreamRef.current = fallbackStream;
        applyIntroFilter(cameraFilter, fallbackStream);
      } catch (fallbackErr: any) {
        console.error('Failed to open camera/mic:', fallbackErr);
        setCameraError(
          fallbackErr.name === 'NotAllowedError'
            ? 'Camera or microphone access was denied. Please allow permissions in your browser.'
            : 'Could not access camera or microphone. Please make sure no other app is using it.'
        );
      }
    }
  }, [applyIntroFilter, cameraFilter]);

  // Initialize or teardown when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setPhase('preview');
      setRecordedBlob(null);
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
      setCountdown(30);
      startCamera();
    } else {
      stopTracks();
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }

    return () => {
      stopTracks();
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [isOpen]);

  // Connect video element when stream is ready
  useEffect(() => {
    if (videoRef.current && stream && phase !== 'review') {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream, phase]);

  // Hand-wave swipe support during Intro preview
  useEffect(() => {
    if (!isOpen || phase !== 'preview' || !stream) return;
    const detector = attachHandSwipeDetector(
      () => videoRef.current,
      (dir) => {
        const nextId = stepCameraFilter(cameraFilterRef.current, dir);
        handleFilterChange(nextId);
      },
      { mirrored: true }
    );
    return () => detector.stop();
  }, [isOpen, phase, stream]);

  // Stop recording handler
  const handleStopRecording = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setPhase('review');
  }, []);

  // Start recording handler
  const handleStartRecording = () => {
    if (!stream) return;
    recordedChunksRef.current = [];

    // Select suitable MIME type
    const possibleTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    let selectedType = '';
    for (const type of possibleTypes) {
      if (MediaRecorder.isTypeSupported(type)) {
        selectedType = type;
        break;
      }
    }

    const options = selectedType ? { mimeType: selectedType } : undefined;
    const recorder = new MediaRecorder(stream, options);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const mimeType = recorder.mimeType || 'video/webm';
      const blob = new Blob(recordedChunksRef.current, { type: mimeType });
      setRecordedBlob(blob);
      const url = URL.createObjectURL(blob);
      setRecordedUrl(url);

      // Stop stream tracks once recording is finished so camera turns off
      stopTracks();
    };

    recorder.start(500); // 500ms timeslices
    setPhase('recording');
    setCountdown(30);

    // 30-second countdown timer
    const startTime = Date.now();
    const duration = 30 * 1000;

    timerIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remainingSeconds = Math.max(0, Math.ceil((duration - elapsed) / 1000));
      setCountdown(remainingSeconds);

      if (elapsed >= duration) {
        handleStopRecording();
      }
    }, 200);
  };

  // Retake video
  const handleRetake = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedBlob(null);
    setPhase('preview');
    setCountdown(30);
    startCamera();
  };

  // Upload recorded video
  const handleSaveAndUpload = async () => {
    if (!recordedBlob) return;
    setIsUploading(true);
    try {
      const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const filename = `intro-${username.toLowerCase()}-${Date.now()}.${ext}`;

      const res = await fetch(`/api/upload?filename=${encodeURIComponent(filename)}`, {
        method: 'POST',
        headers: {
          'Content-Type': recordedBlob.type || 'video/webm',
        },
        body: recordedBlob,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to upload video');
      }

      const data = await res.json();
      if (!data.url) throw new Error('Upload succeeded but no URL was returned');

      onSuccess(data.url);
      handleClose();
    } catch (err: any) {
      console.error('Intro video upload failed:', err);
      alert(err.message || 'Failed to upload video. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    stopTracks();
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedBlob(null);
    onClose();
  };

  if (!isOpen) return null;

  const progressPercentage = ((30 - countdown) / 30) * 100;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-850">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-pulse" />
              <h2 className="text-sm font-semibold text-white tracking-tight">Record 30s Intro Video</h2>
            </div>
            <button
              onClick={handleClose}
              disabled={isUploading}
              className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Video Viewport */}
          <div className="relative aspect-[9/14] bg-black overflow-hidden flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center text-zinc-300 space-y-3">
                <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
                <p className="text-sm">{cameraError}</p>
                <button
                  onClick={startCamera}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white rounded-xl transition-colors cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            ) : phase === 'review' ? (
              // Review Video Element
              <div className="relative w-full h-full">
                <video
                  ref={reviewVideoRef}
                  src={recordedUrl || undefined}
                  className="w-full h-full object-cover"
                  autoPlay
                  loop
                  playsInline
                  controls={false}
                  onPlay={() => setIsPlayingReview(true)}
                  onPause={() => setIsPlayingReview(false)}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (reviewVideoRef.current) {
                      if (isPlayingReview) {
                        reviewVideoRef.current.pause();
                      } else {
                        reviewVideoRef.current.play();
                      }
                    }
                  }}
                  className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors group cursor-pointer"
                >
                  {!isPlayingReview && (
                    <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                      <Play className="w-7 h-7 ml-1" />
                    </div>
                  )}
                </button>
              </div>
            ) : (
              // Live Camera Element (swipe left/right or wave hand to cycle film look)
              <div
                className="relative w-full h-full cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement)?.closest('button')) return;
                  swipeStartRef.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerUp={(e) => {
                  if (!swipeStartRef.current || phase !== 'preview') return;
                  const dx = e.clientX - swipeStartRef.current.x;
                  const dy = e.clientY - swipeStartRef.current.y;
                  swipeStartRef.current = null;
                  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                    const dir: 1 | -1 = dx < 0 ? 1 : -1;
                    handleFilterChange(stepCameraFilter(cameraFilterRef.current, dir));
                  }
                }}
              >
                <video
                  ref={videoRef}
                  className="w-full h-full object-cover -scale-x-100" // Mirror camera
                  autoPlay
                  playsInline
                  muted
                />
                {phase === 'preview' && cameraFilter !== 'natural' && (
                  <div className="absolute top-4 left-4 z-10 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[10px] font-mono uppercase tracking-wider text-white">
                    {getCameraFilterPreset(cameraFilter).label}
                  </div>
                )}

                {/* Recording Progress Indicator */}
                {phase === 'recording' && (
                  <>
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-xs font-semibold text-white">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                        <span>REC 00:{countdown < 10 ? `0${countdown}` : countdown}</span>
                      </div>
                      <span className="text-xs font-mono text-zinc-300 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                        Max 30s
                      </span>
                    </div>

                    {/* Top Progress Bar */}
                    <div className="absolute top-0 left-0 right-0 h-1 bg-white/20 z-20">
                      <motion.div
                        className="h-full bg-red-500"
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>
                  </>
                )}

                {phase === 'preview' && (
                  <>
                    <div className="absolute top-4 right-4 z-10">
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-xs font-medium text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-purple-400" />
                        <span>30s limit</span>
                      </div>
                    </div>
                    <div className="absolute bottom-3 inset-x-0 z-10">
                      <CameraFilterBar
                        value={cameraFilter}
                        onChange={handleFilterChange}
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="p-5 bg-zinc-950 border-t border-zinc-850">
            {phase === 'preview' && !cameraError && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleStartRecording}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 via-pink-600 to-rose-600 hover:from-purple-500 hover:to-rose-500 text-white font-semibold text-sm shadow-lg shadow-purple-600/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <div className="w-3.5 h-3.5 rounded-full bg-white" />
                  Start 30s Recording
                </button>
                <p className="text-[11px] text-zinc-500 text-center font-normal">
                  Introduce yourself, your story, or what fans can look forward to.
                </p>
              </div>
            )}

            {phase === 'recording' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="w-full py-3.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm shadow-lg shadow-red-600/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-white" />
                  Done Recording ({countdown}s left)
                </button>
                <p className="text-[11px] text-zinc-400 text-center animate-pulse">
                  Recording in progress... Click when you're finished or wait for 30s.
                </p>
              </div>
            )}

            {phase === 'review' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleRetake}
                    disabled={isUploading}
                    className="py-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 font-semibold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndUpload}
                    disabled={isUploading}
                    className="py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs shadow-md shadow-purple-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Use This Video
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 text-center font-normal">
                  Your video intro will be saved and displayed on your public profile.
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

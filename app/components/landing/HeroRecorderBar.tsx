'use client';

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Download,
  HardDrive,
  Loader2,
  Lock,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { uploadMediaFile } from '@/app/lib/mediaUpload';
import {
  LocalArchiveItem,
  deleteLocalRecording,
  downloadLocalBlob,
  formatBytes,
  formatDurationSec,
  listLocalRecordings,
  markRecordingShared,
  resolveRecordingExtension,
  saveLocalRecording,
} from '@/app/lib/localArchive';

export interface HeroRecorderHandle {
  toggleRecording: () => void;
  startRecording: (bypassConsent?: boolean) => void;
  stopRecording: () => void;
  openArchive: () => void;
}

interface ActiveFilterPresetLike {
  label: string;
  cssFilter: string;
  tint?: { color: string; opacity: number };
  letterbox?: boolean;
}

interface HeroRecorderBarProps {
  talkMode: 'video' | 'audio';
  cameraActive: boolean;
  cameraStreamRef: React.MutableRefObject<MediaStream | null>;
  videoElementRef?: React.RefObject<HTMLVideoElement | null>;
  remoteStreamRef?: React.MutableRefObject<MediaStream | null>;
  remoteVideoElementRef?: React.RefObject<HTMLVideoElement | null>;
  maskCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  selectedAudioId?: string;
  activeFilterLabel?: string;
  activeFilterPreset?: ActiveFilterPresetLike;
  faceMaskActive?: boolean;
  username?: string | null;
  /** True on Pro / Pro Plus / Founder accounts — removes the free-plan corner watermark on exported video. */
  isPro?: boolean;
  /** When true (matched call), starting recording runs `onRequestConsentRecording` first instead of starting immediately. */
  isInActiveCall?: boolean;
  consentWaiting?: boolean;
  onRequestConsentRecording?: () => void;
  onRecordingStateChange?: (recording: boolean) => void;
  /** When true (landing viewfinder), rearranges into a vertical right-edge camera shutter rail in mobile landscape. */
  cameraRailMode?: boolean;
}

interface PendingTake {
  blob: Blob;
  url: string;
  mode: 'video' | 'audio';
  mimeType: string;
  durationSec: number;
  title: string;
  filterLabel?: string;
}

function pickSupportedMimeType(mode: 'video' | 'audio'): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates =
    mode === 'video'
      ? [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4;codecs=avc1,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=h264,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9,opus',
          'video/webm',
        ]
      : [
          'audio/mp4;codecs=mp4a.40.2',
          'audio/mp4',
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/ogg',
        ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

function defaultTakeTitle(mode: 'video' | 'audio'): string {
  const dateStr = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const timeStr = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${mode === 'video' ? 'Video' : 'Voice'} Take · ${dateStr}, ${timeStr}`;
}

function drawSupertimeWatermark(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const pad = Math.max(12, Math.round(width * 0.02));
  const label = 'supertime.wtf';
  const fontSize = Math.max(13, Math.round(width * 0.022));
  ctx.save();
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const textWidth = ctx.measureText(label).width;
  const boxW = Math.round(textWidth + fontSize * 1.15);
  const boxH = Math.round(fontSize * 1.65);
  const x = pad;
  const y = height - boxH - pad;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, boxH / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + (boxW - textWidth) / 2, y + boxH / 2 + 0.5);
  ctx.restore();
}

const HeroRecorderBar = forwardRef<HeroRecorderHandle, HeroRecorderBarProps>(function HeroRecorderBar(
  {
    talkMode,
    cameraActive,
    cameraStreamRef,
    videoElementRef,
    remoteStreamRef,
    remoteVideoElementRef,
    maskCanvasRef,
    selectedAudioId,
    activeFilterLabel,
    activeFilterPreset,
    faceMaskActive = false,
    isPro = false,
    isInActiveCall = false,
    consentWaiting = false,
    onRequestConsentRecording,
    onRecordingStateChange,
    cameraRailMode = false,
  },
  ref
) {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [pendingTake, setPendingTake] = useState<PendingTake | null>(null);

  // Save/Share state inside Review modal
  const [savingLocal, setSavingLocal] = useState(false);
  const [sharingBelievers, setSharingBelievers] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Local Archive drawer state
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveItems, setArchiveItems] = useState<LocalArchiveItem[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const ownedTracksRef = useRef<MediaStreamTrack[]>([]);
  const mixAudioCtxRef = useRef<AudioContext | null>(null);
  const compositeRafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const durationRef = useRef(0);
  const activeModeRef = useRef<'video' | 'audio'>('video');
  const activeFilterRef = useRef<string | undefined>(undefined);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const onRecordingStateChangeRef = useRef(onRecordingStateChange);

  useEffect(() => {
    onRecordingStateChangeRef.current = onRecordingStateChange;
  }, [onRecordingStateChange]);

  // Gesture tracking refs
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pointerStartYRef = useRef<number | null>(null);
  const startedViaHoldRef = useRef(false);
  const lockedRef = useRef(false);
  const isRecordingRef = useRef(false);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    lockedRef.current = isLocked;
  }, [isLocked]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshArchive = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const items = await listLocalRecordings();
      setArchiveItems(items);
    } catch {
      // IndexedDB may be unavailable in restricted private modes
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshArchive();
  }, [refreshArchive]);

  // Clean up object URLs & active tracks on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {}
      }
      ownedTracksRef.current.forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      ownedTracksRef.current = [];
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pendingTake?.url) URL.revokeObjectURL(pendingTake.url);
    };
  }, [pendingTake?.url]);

  useEffect(() => {
    return () => {
      if (playingUrl) URL.revokeObjectURL(playingUrl);
    };
  }, [playingUrl]);

  const stopOwnedTracks = useCallback(() => {
    if (compositeRafRef.current !== null) {
      cancelAnimationFrame(compositeRafRef.current);
      compositeRafRef.current = null;
    }
    ownedTracksRef.current.forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    ownedTracksRef.current = [];
    if (mixAudioCtxRef.current) {
      mixAudioCtxRef.current.close().catch(() => {});
      mixAudioCtxRef.current = null;
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    timerRef.current = setInterval(() => {
      durationRef.current += 1;
      setDurationSec(durationRef.current);
    }, 1000);
  }, [stopTimer]);

  const startRecording = useCallback(
    async (lockImmediately = true, bypassConsent = false) => {
      if (isRecordingRef.current) return;
      if (isInActiveCall && onRequestConsentRecording && !bypassConsent) {
        onRequestConsentRecording();
        return;
      }
      setRecordError(null);

      try {
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('Recording is not supported in this browser.');
        }

        const remoteStream = remoteStreamRef?.current || null;
        const localLiveAudio =
          cameraStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') || null;
        const remoteLiveAudio =
          remoteStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
        const remoteLiveVideo =
          remoteStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
        const localLiveVideo =
          cameraStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null;

        const mode: 'video' | 'audio' =
          talkMode === 'video' && (cameraActive || Boolean(remoteLiveVideo)) ? 'video' : 'audio';
        activeModeRef.current = mode;
        activeFilterRef.current = mode === 'video' ? activeFilterLabel : undefined;

        const combinedStream = new MediaStream();
        const ownedTracks: MediaStreamTrack[] = [];

        if (remoteLiveAudio || localLiveAudio) {
          // Inside an active call or with a live mic track: mix cleanly via AudioContext without re-opening mic
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const mixCtx = new AudioCtx();
            mixAudioCtxRef.current = mixCtx;
            const dest = mixCtx.createMediaStreamDestination();
            if (localLiveAudio) {
              const localSrc = mixCtx.createMediaStreamSource(new MediaStream([localLiveAudio]));
              localSrc.connect(dest);
            }
            if (remoteLiveAudio) {
              const remoteSrc = mixCtx.createMediaStreamSource(new MediaStream([remoteLiveAudio]));
              remoteSrc.connect(dest);
            }
            const mixedTrack = dest.stream.getAudioTracks()[0];
            if (mixedTrack) {
              ownedTracks.push(mixedTrack);
              combinedStream.addTrack(mixedTrack);
            }
          } else if (localLiveAudio) {
            const cloned = localLiveAudio.clone();
            ownedTracks.push(cloned);
            combinedStream.addTrack(cloned);
          }
        } else {
          const audioConstraints: MediaTrackConstraints = {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            ...(selectedAudioId ? { deviceId: { ideal: selectedAudioId } } : {}),
          };
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
          micStream.getAudioTracks().forEach((track) => {
            ownedTracks.push(track);
            combinedStream.addTrack(track);
          });
        }
        ownedTracksRef.current = ownedTracks;

        if (mode === 'video') {
          const videoEl = videoElementRef?.current;
          const remoteVideoEl = remoteVideoElementRef?.current;

          if (remoteLiveVideo && remoteVideoEl && remoteVideoEl.readyState >= 2) {
            // Active video match/call: composite remote video main stage + self PiP corner
            const width = Math.min(1280, remoteVideoEl.videoWidth || 720);
            const height = Math.min(1280, remoteVideoEl.videoHeight || 720);
            const offscreen = document.createElement('canvas');
            offscreen.width = width;
            offscreen.height = height;
            const ctx = offscreen.getContext('2d');

            if (ctx) {
              const drawCallFrame = () => {
                ctx.clearRect(0, 0, width, height);
                if (remoteVideoEl.readyState >= 2) {
                  ctx.drawImage(remoteVideoEl, 0, 0, width, height);
                } else {
                  ctx.fillStyle = '#09090b';
                  ctx.fillRect(0, 0, width, height);
                }

                if (videoEl && videoEl.readyState >= 2 && localLiveVideo && localLiveVideo.enabled) {
                  const pipW = Math.round(width * 0.24);
                  const pipH = Math.round(pipW * ((videoEl.videoHeight || 3) / (videoEl.videoWidth || 4)));
                  const pad = 14;
                  const px = width - pipW - pad;
                  const py = height - pipH - pad;
                  ctx.save();
                  ctx.beginPath();
                  ctx.roundRect(px, py, pipW, pipH, 12);
                  ctx.clip();
                  ctx.translate(px + pipW, py);
                  ctx.scale(-1, 1);
                  ctx.drawImage(videoEl, 0, 0, pipW, pipH);
                  ctx.restore();
                  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.roundRect(px, py, pipW, pipH, 12);
                  ctx.stroke();
                }

                if (!isPro) {
                  drawSupertimeWatermark(ctx, width, height);
                }

                compositeRafRef.current = requestAnimationFrame(drawCallFrame);
              };

              drawCallFrame();
              const capturedStream = offscreen.captureStream(30);
              const capturedVideoTrack = capturedStream.getVideoTracks()[0];
              if (capturedVideoTrack) {
                ownedTracksRef.current.push(capturedVideoTrack);
                combinedStream.addTrack(capturedVideoTrack);
              }
            } else {
              combinedStream.addTrack(remoteLiveVideo);
            }
          } else if (remoteLiveVideo) {
            combinedStream.addTrack(remoteLiveVideo);
          } else {
            const videoTrack = localLiveVideo;
            const hasFilter = Boolean(activeFilterPreset && activeFilterPreset.cssFilter !== 'none');
            const hasTint = Boolean(activeFilterPreset?.tint);
            const hasLetterbox = Boolean(activeFilterPreset?.letterbox);
            const shouldWatermark = !isPro;
            const needsComposite = Boolean(
              videoEl &&
                videoEl.readyState >= 2 &&
                (faceMaskActive || hasFilter || hasTint || hasLetterbox || shouldWatermark)
            );

            if (needsComposite && videoEl) {
              const width = Math.min(1280, videoEl.videoWidth || 720);
              const height = Math.min(1280, videoEl.videoHeight || 720);
              const offscreen = document.createElement('canvas');
              offscreen.width = width;
              offscreen.height = height;
              const ctx = offscreen.getContext('2d');

              if (ctx) {
                const drawFrame = () => {
                  ctx.save();
                  ctx.clearRect(0, 0, width, height);
                  // Match mirrored viewfinder with active film look
                  ctx.filter = hasFilter && activeFilterPreset ? activeFilterPreset.cssFilter : 'none';
                  ctx.translate(width, 0);
                  ctx.scale(-1, 1);
                  ctx.drawImage(videoEl, 0, 0, width, height);
                  ctx.restore();

                  // Active tint overlay
                  if (hasTint && activeFilterPreset?.tint) {
                    ctx.save();
                    ctx.globalAlpha = activeFilterPreset.tint.opacity;
                    ctx.fillStyle = activeFilterPreset.tint.color;
                    ctx.fillRect(0, 0, width, height);
                    ctx.restore();
                  }

                  // Active face mask canvas overlay
                  const maskCanvas = maskCanvasRef?.current;
                  if (faceMaskActive && maskCanvas && maskCanvas.width > 0 && maskCanvas.height > 0) {
                    ctx.drawImage(maskCanvas, 0, 0, width, height);
                  }

                  // Optional cinema letterbox bars
                  if (hasLetterbox) {
                    const barH = Math.round(height * 0.1);
                    ctx.fillStyle = '#060606';
                    ctx.fillRect(0, 0, width, barH);
                    ctx.fillRect(0, height - barH, width, barH);
                  }

                  if (shouldWatermark) {
                    drawSupertimeWatermark(ctx, width, height);
                  }

                  compositeRafRef.current = requestAnimationFrame(drawFrame);
                };

                drawFrame();
                const capturedStream = offscreen.captureStream(30);
                const capturedVideoTrack = capturedStream.getVideoTracks()[0];
                if (capturedVideoTrack) {
                  ownedTracksRef.current.push(capturedVideoTrack);
                  combinedStream.addTrack(capturedVideoTrack);
                }
              } else if (videoTrack && videoTrack.readyState === 'live') {
                combinedStream.addTrack(videoTrack);
              }
            } else if (videoTrack && videoTrack.readyState === 'live') {
              combinedStream.addTrack(videoTrack);
            } else {
              activeModeRef.current = 'audio';
            }
          }
        }

        const mimeType = pickSupportedMimeType(activeModeRef.current);
        const recorder = new MediaRecorder(combinedStream, {
          ...(mimeType ? { mimeType } : {}),
          ...(activeModeRef.current === 'video' ? { videoBitsPerSecond: 1_800_000 } : {}),
        });

        chunksRef.current = [];
        durationRef.current = 0;
        setDurationSec(0);
        setIsPaused(false);
        setIsLocked(lockImmediately);
        lockedRef.current = lockImmediately;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = () => {
          stopTimer();
          stopOwnedTracks();
          setIsRecording(false);
          setIsPaused(false);
          setIsHolding(false);
          setIsLocked(false);
          onRecordingStateChangeRef.current?.(false);

          const rawMime = recorder.mimeType || mimeType || (activeModeRef.current === 'video' ? 'video/mp4' : 'audio/mp4');
          const finalMime = rawMime.split(';')[0].trim();
          const blob = new Blob(chunksRef.current, { type: finalMime });
          chunksRef.current = [];

          if (blob.size < 100) {
            return;
          }

          const url = URL.createObjectURL(blob);
          setReviewError(null);
          setPendingTake({
            blob,
            url,
            mode: activeModeRef.current,
            mimeType: finalMime,
            durationSec: Math.max(1, durationRef.current),
            title: defaultTakeTitle(activeModeRef.current),
            filterLabel: activeFilterRef.current,
          });
        };

        recorderRef.current = recorder;
        recorder.start(500);
        setIsRecording(true);
        onRecordingStateChangeRef.current?.(true);
        startTimer();
      } catch (err: unknown) {
        stopOwnedTracks();
        stopTimer();
        setIsRecording(false);
        setIsHolding(false);
        onRecordingStateChangeRef.current?.(false);
        const message = err instanceof Error ? err.message : 'Could not start recording. Check mic permissions.';
        setRecordError(message);
        showToast(message);
      }
    },
    [
      activeFilterLabel,
      activeFilterPreset,
      cameraActive,
      cameraStreamRef,
      faceMaskActive,
      isPro,
      isInActiveCall,
      maskCanvasRef,
      onRequestConsentRecording,
      remoteStreamRef,
      remoteVideoElementRef,
      selectedAudioId,
      showToast,
      startTimer,
      stopOwnedTracks,
      stopTimer,
      talkMode,
      videoElementRef,
    ]
  );

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
  }, []);

  const togglePause = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      stopTimer();
      setIsPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      startTimer();
      setIsPaused(false);
    }
  }, [startTimer, stopTimer]);

  // Shutter button gesture handlers: Tap = toggle, Hold = record until release, Slide up = lock
  const handleShutterPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isRecording || isInActiveCall || consentWaiting) {
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointerStartYRef.current = e.clientY;
    startedViaHoldRef.current = false;

    holdTimerRef.current = setTimeout(() => {
      startedViaHoldRef.current = true;
      setIsHolding(true);
      void startRecording(false);
    }, 260);
  };

  const handleShutterPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!startedViaHoldRef.current || lockedRef.current || pointerStartYRef.current === null) return;
    const deltaY = pointerStartYRef.current - e.clientY;
    if (deltaY >= 52) {
      setIsLocked(true);
      lockedRef.current = true;
      setIsHolding(false);
      showToast('Recording locked hands-free');
    }
  };

  const handleShutterPointerUp = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pointerStartYRef.current = null;

    if (startedViaHoldRef.current) {
      startedViaHoldRef.current = false;
      setIsHolding(false);
      if (!lockedRef.current) {
        stopRecording();
      }
      return;
    }

    // Normal quick tap
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording(true);
    }
  };

  const handleShutterPointerCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pointerStartYRef.current = null;
    if (startedViaHoldRef.current && !lockedRef.current) {
      startedViaHoldRef.current = false;
      setIsHolding(false);
      stopRecording();
    }
  };

  const shareBlobToBelievers = async (params: {
    blob: Blob;
    title: string;
    mode: 'video' | 'audio';
    mimeType: string;
    durationSec: number;
  }): Promise<{ url: string; postId: string }> => {
    const ext = resolveRecordingExtension(params.mimeType, params.mode);
    const filename = `archive_${params.mode}_${Date.now()}.${ext}`;
    const uploaded = await uploadMediaFile(params.blob, filename);

    const postId = `archive-${Date.now()}`;
    const postPayload = {
      id: postId,
      title: params.title.trim() || defaultTakeTitle(params.mode),
      content:
        params.mode === 'video'
          ? `Exclusive video archive (${formatDurationSec(params.durationSec)}) for Believers.`
          : `Exclusive voice archive (${formatDurationSec(params.durationSec)}) for Believers.`,
      ...(params.mode === 'video' ? { videoUrl: uploaded.url } : { audioUrl: uploaded.url }),
      isLocked: true,
    };

    const res = await fetch('/api/user/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'upsert', post: postPayload }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.error || 'Could not add this recording to your Believer Pack.');
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('supertime:posts-updated'));
    }

    return { url: uploaded.url, postId };
  };

  const handleSaveLocal = async () => {
    if (!pendingTake) return;
    setSavingLocal(true);
    setReviewError(null);
    try {
      const item: LocalArchiveItem = {
        id: `local-${Date.now()}`,
        title: pendingTake.title.trim() || defaultTakeTitle(pendingTake.mode),
        mode: pendingTake.mode,
        mimeType: pendingTake.mimeType,
        durationSec: pendingTake.durationSec,
        sizeBytes: pendingTake.blob.size,
        createdAt: Date.now(),
        blob: pendingTake.blob,
        filterLabel: pendingTake.filterLabel,
        sharedWithBelievers: false,
      };
      await saveLocalRecording(item);
      await refreshArchive();
      setPendingTake(null);
      showToast('Saved privately to local archive');
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : 'Failed to save locally.');
    } finally {
      setSavingLocal(false);
    }
  };

  const handleShareTakeWithBelievers = async () => {
    if (!pendingTake) return;
    setSharingBelievers(true);
    setReviewError(null);
    try {
      const title = pendingTake.title.trim() || defaultTakeTitle(pendingTake.mode);
      const { url, postId } = await shareBlobToBelievers({
        blob: pendingTake.blob,
        title,
        mode: pendingTake.mode,
        mimeType: pendingTake.mimeType,
        durationSec: pendingTake.durationSec,
      });

      const item: LocalArchiveItem = {
        id: `local-${Date.now()}`,
        title,
        mode: pendingTake.mode,
        mimeType: pendingTake.mimeType,
        durationSec: pendingTake.durationSec,
        sizeBytes: pendingTake.blob.size,
        createdAt: Date.now(),
        blob: pendingTake.blob,
        filterLabel: pendingTake.filterLabel,
        sharedWithBelievers: true,
        sharedUrl: url,
        sharedPostId: postId,
        sharedAt: Date.now(),
      };
      await saveLocalRecording(item);
      await refreshArchive();
      setPendingTake(null);
      showToast('Shared with Believers & kept locally');
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSharingBelievers(false);
    }
  };

  const handlePromoteArchiveItem = async (item: LocalArchiveItem) => {
    if (item.sharedWithBelievers) return;
    setPromotingId(item.id);
    try {
      const { url, postId } = await shareBlobToBelievers({
        blob: item.blob,
        title: item.title,
        mode: item.mode,
        mimeType: item.mimeType,
        durationSec: item.durationSec,
      });
      await markRecordingShared(item.id, { sharedUrl: url, sharedPostId: postId });
      await refreshArchive();
      showToast('Added to Believer Pack');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to share with Believers');
    } finally {
      setPromotingId(null);
    }
  };

  const handleDeleteArchiveItem = async (id: string) => {
    if (playingId === id) {
      setPlayingId(null);
      if (playingUrl) URL.revokeObjectURL(playingUrl);
      setPlayingUrl(null);
    }
    await deleteLocalRecording(id);
    await refreshArchive();
    showToast('Removed from local archive');
  };

  const handleTogglePlayArchiveItem = (item: LocalArchiveItem) => {
    if (playingId === item.id) {
      setPlayingId(null);
      if (playingUrl) URL.revokeObjectURL(playingUrl);
      setPlayingUrl(null);
      return;
    }
    if (playingUrl) URL.revokeObjectURL(playingUrl);
    setPlayingId(item.id);
    setPlayingUrl(URL.createObjectURL(item.blob));
  };

  useImperativeHandle(
    ref,
    () => ({
      toggleRecording: () => {
        if (isRecordingRef.current) {
          stopRecording();
        } else {
          void startRecording(true);
        }
      },
      startRecording: (bypassConsent = false) => void startRecording(true, bypassConsent),
      stopRecording: () => stopRecording(),
      openArchive: () => {
        setArchiveOpen(true);
        void refreshArchive();
      },
    }),
    [refreshArchive, startRecording, stopRecording]
  );

  return (
    <>
      {/* Quiet Top-Right Shutter & Archive Trigger (vertical right-edge camera rail in mobile landscape) */}
      <div
        className={`flex items-center gap-1.5 shrink-0 ${
          cameraRailMode ? 'mobile-landscape:contents' : ''
        }`}
        data-no-swipe="true"
      >
        {/* Hold-to-record + slide-up-to-lock shutter button */}
        <div
          className={`relative flex items-center ${
            cameraRailMode ? 'mobile-landscape:order-2' : ''
          }`}
        >
          {isHolding && !isLocked && (
            <div className="absolute top-11 right-0 mobile-landscape:top-1/2 mobile-landscape:-translate-y-1/2 mobile-landscape:right-20 whitespace-nowrap px-2.5 py-1 rounded-full bg-black/85 border border-white/20 text-[10px] font-medium text-white flex items-center gap-1 shadow-xl pointer-events-none">
              <Lock className="w-2.5 h-2.5" />
              <span>Slide up to lock</span>
            </div>
          )}

          <button
            type="button"
            disabled={consentWaiting}
            onPointerDown={handleShutterPointerDown}
            onPointerMove={handleShutterPointerMove}
            onPointerUp={handleShutterPointerUp}
            onPointerCancel={handleShutterPointerCancel}
            aria-label={
              consentWaiting
                ? 'Waiting for recording consent'
                : isRecording
                ? 'Stop recording'
                : isInActiveCall
                ? 'Request consent to record call'
                : 'Record to local archive (or double-tap viewfinder)'
            }
            title={
              consentWaiting
                ? 'Waiting for partner consent...'
                : isRecording
                ? 'Tap to stop'
                : isInActiveCall
                ? 'Record call (asks partner consent)'
                : 'Record · or double-tap viewfinder'
            }
            className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer touch-none select-none shadow-lg disabled:opacity-75 disabled:cursor-wait ${
              cameraRailMode
                ? 'mobile-landscape:w-16 mobile-landscape:h-16 mobile-landscape:border-[3px] mobile-landscape:border-white mobile-landscape:bg-black/30 mobile-landscape:backdrop-blur-md mobile-landscape:p-1.5 mobile-landscape:shadow-[0_8px_28px_rgba(0,0,0,0.45)]'
                : ''
            } ${
              isRecording
                ? 'border-white/50 bg-black/80 scale-105'
                : 'border-white/15 bg-black/55 backdrop-blur-xl hover:bg-black/75 hover:border-white/35 active:scale-95'
            }`}
          >
            {consentWaiting ? (
              <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
            ) : (
              <span
                className={`transition-all duration-200 ${
                  isRecording
                    ? `w-3 h-3 rounded-[3px] bg-red-500/90 animate-pulse ${
                        cameraRailMode
                          ? 'mobile-landscape:w-6 mobile-landscape:h-6 mobile-landscape:rounded-md mobile-landscape:bg-red-500'
                          : ''
                      }`
                    : `w-2.5 h-2.5 rounded-full bg-white/80 ${
                        cameraRailMode
                          ? 'mobile-landscape:w-full mobile-landscape:h-full mobile-landscape:bg-white'
                          : ''
                      }`
                }`}
              />
            )}
          </button>
        </div>

        {/* Local Archive Drawer Button */}
        <button
          type="button"
          onClick={() => {
            setArchiveOpen(true);
            void refreshArchive();
          }}
          aria-label="Open local archive"
          title="Local Archive"
          className={`relative w-9 h-9 rounded-full bg-black/55 backdrop-blur-xl border border-white/15 text-white/85 hover:text-white hover:bg-black/75 hover:border-white/35 flex items-center justify-center transition-all cursor-pointer shadow-lg ${
            cameraRailMode
              ? 'mobile-landscape:order-3 mobile-landscape:w-10 mobile-landscape:h-10 mobile-landscape:bg-black/45 mobile-landscape:border-white/25'
              : ''
          }`}
        >
          <Archive className="w-4 h-4" />
          {archiveItems.length > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-white text-black text-[9px] font-bold flex items-center justify-center shadow">
              {archiveItems.length}
            </span>
          )}
        </button>
      </div>

      {/* Active Recording Floating HUD */}
      {isRecording && (
        <div
          data-no-swipe="true"
          className="fixed top-20 mobile-landscape:top-3 left-1/2 -translate-x-1/2 z-[630] flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-black/85 backdrop-blur-2xl border border-white/20 shadow-2xl text-white"
        >
          <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-red-500 animate-pulse'}`} />
          <span className="text-xs font-mono font-semibold tracking-wide min-w-[38px]">
            {formatDurationSec(durationSec)}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 hidden sm:inline">
            {isPaused ? 'Paused' : isLocked ? 'Locked' : 'Hold'}
          </span>
          <button
            type="button"
            onClick={togglePause}
            aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={stopRecording}
            aria-label="Stop recording"
            className="px-2.5 py-1 rounded-full bg-red-500 hover:bg-red-600 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Square className="w-2.5 h-2.5 fill-white" />
            <span>Stop</span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {(toast || recordError) && (
        <div
          data-no-swipe="true"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[660] px-4 py-2 rounded-full bg-black/90 backdrop-blur-xl border border-white/20 text-xs font-medium text-white shadow-2xl pointer-events-none"
        >
          {toast || recordError}
        </div>
      )}

      {/* Review & Save Sheet (after stopping) */}
      {pendingTake && (
        <div
          data-no-swipe="true"
          className="fixed inset-0 z-[660] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-neutral-950 border border-white/15 shadow-2xl text-white">
            {/* Header */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-white/10">
              <div>
                <h3 className="text-sm font-semibold">Review take</h3>
                <p className="text-[11px] text-neutral-400 flex items-center gap-1 mt-0.5">
                  <HardDrive className="w-3 h-3" />
                  <span>Stored only on this device until you share</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingTake(null)}
                aria-label="Discard recording"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Preview */}
            <div className="bg-black flex items-center justify-center max-h-64 overflow-hidden">
              {pendingTake.mode === 'video' ? (
                <video
                  src={pendingTake.url}
                  controls
                  playsInline
                  preload="auto"
                  className="w-full max-h-64 object-contain"
                />
              ) : (
                <div className="w-full p-6 flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center">
                    <Mic className="w-5 h-5 text-white" />
                  </div>
                  <audio src={pendingTake.url} controls className="w-full" />
                </div>
              )}
            </div>

            {/* Metadata & Actions */}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between text-[11px] text-neutral-400 font-mono">
                <span>
                  {pendingTake.mode.toUpperCase()} · {formatDurationSec(pendingTake.durationSec)}
                </span>
                <span>{formatBytes(pendingTake.blob.size)}</span>
              </div>

              <input
                type="text"
                value={pendingTake.title}
                onChange={(e) => setPendingTake((prev) => (prev ? { ...prev, title: e.target.value } : null))}
                placeholder="Name this recording..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-neutral-500 outline-none focus:border-white/40"
              />

              {reviewError && (
                <div className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                  {reviewError}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={savingLocal || sharingBelievers}
                  onClick={handleSaveLocal}
                  className="w-full py-2.5 px-4 rounded-xl bg-white text-black font-semibold text-sm flex flex-col items-center justify-center hover:bg-neutral-200 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {savingLocal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
                    <span>Save to Archive</span>
                  </span>
                  <span className="text-[10px] font-normal text-black/60">
                    Kept privately in this browser
                  </span>
                </button>

                <button
                  type="button"
                  disabled={savingLocal || sharingBelievers}
                  onClick={handleShareTakeWithBelievers}
                  className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm flex flex-col items-center justify-center disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {sharingBelievers ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                    <span>Share with Believers</span>
                  </span>
                  <span className="text-[10px] font-normal text-neutral-400">
                    Upload &amp; lock for subscribers
                  </span>
                </button>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      downloadLocalBlob(
                        pendingTake.blob,
                        pendingTake.title,
                        pendingTake.mimeType,
                        pendingTake.mode
                      );
                      showToast('Downloading to device...');
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-transparent hover:bg-white/10 border border-white/10 text-xs font-medium text-neutral-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save file</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingLocal || sharingBelievers}
                    onClick={() => setPendingTake(null)}
                    className="flex-1 py-2.5 rounded-xl bg-transparent hover:bg-red-500/15 border border-white/10 text-xs font-medium text-neutral-400 hover:text-red-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Local Archive Drawer */}
      {archiveOpen && (
        <div
          data-no-swipe="true"
          className="fixed inset-0 z-[660] flex justify-end bg-black/70 backdrop-blur-sm"
          onClick={() => setArchiveOpen(false)}
        >
          <div
            className="w-full max-w-md h-full bg-neutral-950 border-l border-white/15 flex flex-col text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Local Archive</h3>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Kept on this device. Toggle any take to share with Believers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                aria-label="Close local archive"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {archiveLoading ? (
                <div className="flex items-center justify-center py-12 text-neutral-400 text-xs gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading local archive...</span>
                </div>
              ) : archiveItems.length === 0 ? (
                <div className="py-16 text-center space-y-2 px-6">
                  <HardDrive className="w-8 h-8 text-neutral-600 mx-auto" />
                  <p className="text-sm font-medium text-neutral-300">No local takes yet</p>
                  <p className="text-xs text-neutral-500">
                    Double-tap anywhere on the viewfinder or tap the quiet dot in the top-right to record privately.
                  </p>
                </div>
              ) : (
                archiveItems.map((item) => {
                  const isPlaying = playingId === item.id;
                  const isPromoting = promotingId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {item.mode === 'video' ? (
                              <Video className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            ) : (
                              <Mic className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            )}
                            <p className="text-xs font-semibold truncate">{item.title}</p>
                          </div>
                          <p className="text-[10px] font-mono text-neutral-500 mt-1">
                            {formatDurationSec(item.durationSec)} · {formatBytes(item.sizeBytes)}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 flex items-center gap-1 ${
                            item.sharedWithBelievers
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-white/10 text-neutral-300'
                          }`}
                        >
                          {item.sharedWithBelievers ? (
                            <>
                              <Check className="w-2.5 h-2.5" />
                              Believers
                            </>
                          ) : (
                            <>
                              <HardDrive className="w-2.5 h-2.5" />
                              Local
                            </>
                          )}
                        </span>
                      </div>

                      {isPlaying && playingUrl && (
                        <div className="rounded-xl overflow-hidden bg-black">
                          {item.mode === 'video' ? (
                            <video src={playingUrl} controls playsInline preload="auto" className="w-full max-h-48 object-contain" />
                          ) : (
                            <audio src={playingUrl} controls autoPlay className="w-full" />
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTogglePlayArchiveItem(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {isPlaying ? <X className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          <span>{isPlaying ? 'Hide' : 'Play'}</span>
                        </button>

                        {!item.sharedWithBelievers && (
                          <button
                            type="button"
                            disabled={isPromoting}
                            onClick={() => handlePromoteArchiveItem(item)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                          >
                            {isPromoting ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>Share w/ Believers</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => downloadLocalBlob(item.blob, item.title, item.mimeType, item.mode)}
                          aria-label="Download recording"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-300 cursor-pointer transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteArchiveItem(item.id)}
                          aria-label="Delete recording"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-neutral-400 hover:text-red-300 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
});

HeroRecorderBar.displayName = 'HeroRecorderBar';

export default HeroRecorderBar;

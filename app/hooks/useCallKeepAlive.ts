'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

const subscribePiPSupport = () => () => {};
const getPiPSupportedClient = () =>
  typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);
const getPiPSupportedServer = () => false;

interface UseCallKeepAliveOptions {
  active: boolean;
  title: string;
  subtitle?: string;
  isMuted?: boolean;
  videoReady?: boolean;
  onToggleMute?: () => void;
  onHangUp?: () => void;
  onResume?: () => void;
  getPiPVideoElement?: () => HTMLVideoElement | null;
}

/**
 * Keeps live voice/video calls resilient across mobile screen dim/lock,
 * browser/app switches, and desktop/Android Picture-in-Picture pop-outs:
 *  - Screen Wake Lock (`navigator.wakeLock`) while call is active
 *  - Active MediaSession metadata & lock-screen / media-shade actions
 *  - Foreground recovery (`visibilitychange`, `pageshow`, `focus`)
 *  - Mini Floating Video Pop-Out (Picture-in-Picture + autoPictureInPicture)
 */
export function useCallKeepAlive({
  active,
  title,
  subtitle = 'Live on Supertime',
  isMuted = false,
  videoReady = false,
  onToggleMute,
  onHangUp,
  onResume,
  getPiPVideoElement,
}: UseCallKeepAliveOptions) {
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const [isPiPActive, setIsPiPActive] = useState(false);
  const canPiP = useSyncExternalStore(
    subscribePiPSupport,
    getPiPSupportedClient,
    getPiPSupportedServer
  );
  const audioPiPRef = useRef<{
    video: HTMLVideoElement;
    canvas: HTMLCanvasElement;
    timerId: number;
    stream: MediaStream;
  } | null>(null);

  const onToggleMuteRef = useRef(onToggleMute);
  const onHangUpRef = useRef(onHangUp);
  const onResumeRef = useRef(onResume);
  const getPiPVideoRef = useRef(getPiPVideoElement);
  const titleRef = useRef(title);
  const subtitleRef = useRef(subtitle);
  const isMutedRef = useRef(isMuted);

  useEffect(() => {
    onToggleMuteRef.current = onToggleMute;
    onHangUpRef.current = onHangUp;
    onResumeRef.current = onResume;
    getPiPVideoRef.current = getPiPVideoElement;
    titleRef.current = title;
    subtitleRef.current = subtitle;
    isMutedRef.current = isMuted;
  });

  const cleanupAudioPiPFallback = useCallback(() => {
    const inst = audioPiPRef.current;
    if (!inst) return;
    audioPiPRef.current = null;
    window.clearInterval(inst.timerId);
    try {
      inst.stream.getTracks().forEach((t) => t.stop());
    } catch {}
    inst.video.pause();
    inst.video.srcObject = null;
    inst.video.remove();
  }, []);

  const getOrCreateAudioPiPVideo = useCallback(async (): Promise<HTMLVideoElement | null> => {
    if (typeof document === 'undefined') return null;
    if (audioPiPRef.current) return audioPiPRef.current.video;

    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') return null;

    let phase = 0;
    const drawAudioCard = () => {
      phase += 0.35;
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle monochrome concentric voice rings
      const cx = canvas.width / 2;
      const cy = 84;
      const pulse = 36 + Math.sin(phase) * 5;
      ctx.beginPath();
      ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = isMutedRef.current ? 'rgba(244, 63, 94, 0.35)' : 'rgba(52, 211, 153, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#18181b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const label = (titleRef.current || 'Supertime').trim();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label[0]?.toUpperCase() || 'S', cx, cy + 6);

      ctx.font = '600 15px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText(label.slice(0, 26), cx, 148);

      ctx.font = '500 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isMutedRef.current ? '#fb7185' : '#34d399';
      ctx.fillText(
        isMutedRef.current ? 'Muted · Supertime Audio' : `${subtitleRef.current || 'Live Voice · Supertime'}`,
        cx,
        172
      );
    };

    drawAudioCard();
    const timerId = window.setInterval(drawAudioCard, 120);
    const stream = canvas.captureStream(8);
    const video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('aria-hidden', 'true');
    video.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body?.appendChild(video);
    video.srcObject = stream;
    try {
      await video.play();
    } catch {}

    audioPiPRef.current = { video, canvas, timerId, stream };
    return video;
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (!active || typeof document === 'undefined' || document.visibilityState !== 'visible') return;
    if (wakeLockRef.current && !wakeLockRef.current.released) return;
    try {
      if (navigator.wakeLock?.request) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // Ignored cleanly when battery-saver or browser policy denies Wake Lock
    }
  }, [active]);

  const releaseWakeLock = useCallback(async () => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (sentinel) {
      try {
        await sentinel.release();
      } catch {}
    }
  }, []);

  const enterPiP = useCallback(async () => {
    if (typeof document === 'undefined' || !document.pictureInPictureEnabled) return false;
    let videoEl = getPiPVideoRef.current?.();
    if (!videoEl) {
      videoEl = await getOrCreateAudioPiPVideo();
    }
    if (!videoEl) return false;
    if (videoEl.readyState < 1) {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        videoEl?.addEventListener('loadedmetadata', done, { once: true });
        window.setTimeout(done, 450);
      });
    }
    if (videoEl.readyState < 1) return false;
    try {
      if (document.pictureInPictureElement === videoEl) {
        setIsPiPActive(true);
        return true;
      }
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture().catch(() => {});
      }
      videoEl.disablePictureInPicture = false;
      if (videoEl.paused) {
        await videoEl.play().catch(() => {});
      }
      await videoEl.requestPictureInPicture();
      setIsPiPActive(true);
      return true;
    } catch {
      cleanupAudioPiPFallback();
      return false;
    }
  }, [cleanupAudioPiPFallback, getOrCreateAudioPiPVideo]);

  const exitPiP = useCallback(async () => {
    if (typeof document === 'undefined') return;
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {}
    }
    cleanupAudioPiPFallback();
    setIsPiPActive(false);
  }, [cleanupAudioPiPFallback]);

  const togglePiP = useCallback(async () => {
    if (typeof document !== 'undefined' && document.pictureInPictureElement) {
      await exitPiP();
      return false;
    }
    return enterPiP();
  }, [enterPiP, exitPiP]);

  // Detect PiP capability & keep autoPictureInPicture armed on the remote video element
  useEffect(() => {
    if (typeof document === 'undefined') return;

    if (!active) {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      }
      cleanupAudioPiPFallback();
      queueMicrotask(() => setIsPiPActive(false));
      return;
    }

    const syncPiPTarget = () => {
      const videoEl = getPiPVideoRef.current?.();
      if (!videoEl) return;
      videoEl.disablePictureInPicture = false;
      try {
        (videoEl as HTMLVideoElement & { autoPictureInPicture?: boolean }).autoPictureInPicture = true;
      } catch {}
    };

    syncPiPTarget();

    const onEnterPiP = () => setIsPiPActive(true);
    const onLeavePiP = () => {
      setIsPiPActive(false);
      cleanupAudioPiPFallback();
      // Closing a native PiP window pauses its source <video>; immediately resume media so video/audio keep flowing.
      const videoEl = getPiPVideoRef.current?.();
      if (videoEl && videoEl.srcObject && videoEl.paused) {
        videoEl.play().catch(() => {});
      }
      onResumeRef.current?.();
    };
    document.addEventListener('enterpictureinpicture', onEnterPiP, true);
    document.addEventListener('leavepictureinpicture', onLeavePiP, true);

    return () => {
      document.removeEventListener('enterpictureinpicture', onEnterPiP, true);
      document.removeEventListener('leavepictureinpicture', onLeavePiP, true);
    };
  }, [active, videoReady, cleanupAudioPiPFallback]);

  // Register WakeLock + Foreground recovery (`visibilitychange` / `pageshow` / `focus`)
  useEffect(() => {
    if (!active) {
      void releaseWakeLock();
      return;
    }

    void acquireWakeLock();

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void acquireWakeLock();
        onResumeRef.current?.();
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('focus', handleResume);

    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('focus', handleResume);
      void releaseWakeLock();
    };
  }, [active, acquireWakeLock, releaseWakeLock]);

  // Register active call MediaSession metadata & OS notification-shade actions
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    if (!active) {
      try {
        ms.playbackState = 'none';
        ms.metadata = null;
      } catch {}
      const actions: Array<MediaSessionAction | 'hangup' | 'togglemicrophone' | 'enterpictureinpicture'> = [
        'play',
        'pause',
        'hangup',
        'togglemicrophone',
        'enterpictureinpicture',
      ];
      actions.forEach((action) => {
        try {
          ms.setActionHandler(action as MediaSessionAction, null);
        } catch {}
      });
      return;
    }

    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title,
          artist: subtitle,
          artwork: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
      ms.playbackState = 'playing';
      void ms.setMicrophoneActive?.(!isMuted)?.catch?.(() => {});
    } catch {}

    const tryBind = (action: string, handler: (() => void) | null) => {
      try {
        ms.setActionHandler(action as MediaSessionAction, handler);
      } catch {}
    };

    tryBind('play', () => {
      try {
        ms.playbackState = 'playing';
      } catch {}
      onResumeRef.current?.();
    });
    tryBind('pause', () => {
      // Keep media session alive for calls; resume remote playback immediately
      onResumeRef.current?.();
    });
    tryBind('togglemicrophone', () => {
      onToggleMuteRef.current?.();
    });
    tryBind('hangup', () => {
      onHangUpRef.current?.();
    });
    tryBind('enterpictureinpicture', () => {
      void enterPiP();
    });

    return () => {
      ['play', 'pause', 'togglemicrophone', 'hangup', 'enterpictureinpicture'].forEach((a) =>
        tryBind(a, null)
      );
    };
  }, [active, title, subtitle, isMuted, enterPiP]);

  return {
    canPiP,
    isPiPActive,
    enterPiP,
    exitPiP,
    togglePiP,
  };
}

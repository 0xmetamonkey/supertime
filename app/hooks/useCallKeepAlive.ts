'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
  const [canPiP, setCanPiP] = useState(false);

  const onToggleMuteRef = useRef(onToggleMute);
  onToggleMuteRef.current = onToggleMute;
  const onHangUpRef = useRef(onHangUp);
  onHangUpRef.current = onHangUp;
  const onResumeRef = useRef(onResume);
  onResumeRef.current = onResume;
  const getPiPVideoRef = useRef(getPiPVideoElement);
  getPiPVideoRef.current = getPiPVideoElement;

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
    const videoEl = getPiPVideoRef.current?.();
    if (!videoEl || videoEl.readyState < 1) return false;
    try {
      if (document.pictureInPictureElement === videoEl) {
        setIsPiPActive(true);
        return true;
      }
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture().catch(() => {});
      }
      videoEl.disablePictureInPicture = false;
      await videoEl.requestPictureInPicture();
      setIsPiPActive(true);
      return true;
    } catch {
      return false;
    }
  }, []);

  const exitPiP = useCallback(async () => {
    if (typeof document === 'undefined') return;
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {}
    }
    setIsPiPActive(false);
  }, []);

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
    setCanPiP(Boolean(document.pictureInPictureEnabled));

    if (!active) {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      }
      setIsPiPActive(false);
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
    const onLeavePiP = () => setIsPiPActive(false);
    document.addEventListener('enterpictureinpicture', onEnterPiP, true);
    document.addEventListener('leavepictureinpicture', onLeavePiP, true);

    return () => {
      document.removeEventListener('enterpictureinpicture', onEnterPiP, true);
      document.removeEventListener('leavepictureinpicture', onLeavePiP, true);
    };
  }, [active, videoReady]);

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

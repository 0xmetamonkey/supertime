'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface UseIdleVisibilityOptions {
  enabled: boolean;
  timeoutMs?: number;
  paused?: boolean;
}

/**
 * Hides active video-call UI chrome after `timeoutMs` of user inactivity
 * and wakes immediately on pointer move, touch, click, scroll, or keypress.
 */
export function useIdleVisibility({
  enabled,
  timeoutMs = 7000,
  paused = false,
}: UseIdleVisibilityOptions) {
  const [isIdle, setIsIdle] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearIdleTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleIdle = useCallback(() => {
    clearIdleTimer();
    timerRef.current = setTimeout(() => {
      setIsIdle(true);
    }, timeoutMs);
  }, [clearIdleTimer, timeoutMs]);

  const wake = useCallback(() => {
    setIsIdle(false);
    if (enabled && !paused) {
      scheduleIdle();
    }
  }, [enabled, paused, scheduleIdle]);

  useEffect(() => {
    if (!enabled || paused) {
      clearIdleTimer();
      setIsIdle(false);
      return;
    }

    scheduleIdle();

    const handleActivity = () => {
      setIsIdle((prev) => (prev ? false : prev));
      scheduleIdle();
    };

    const events: Array<keyof WindowEventMap> = [
      'pointermove',
      'pointerdown',
      'touchstart',
      'keydown',
      'wheel',
    ];

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleActivity, { passive: true });
    });

    return () => {
      clearIdleTimer();
      events.forEach((eventName) => {
        window.removeEventListener(eventName, handleActivity);
      });
    };
  }, [enabled, paused, clearIdleTimer, scheduleIdle]);

  return { isIdle: enabled && !paused && isIdle, wake };
}

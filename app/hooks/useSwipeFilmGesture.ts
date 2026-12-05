'use client';

import { useRef, useEffect, useCallback } from 'react';

interface UseSwipeFilmGestureOptions {
  enabled: boolean;
  onStep: (direction: 1 | -1) => void;
}

/**
 * Responsive horizontal gesture controller for mouse drag, touch swipe, and
 * trackpad horizontal scroll. Triggers immediately mid-drag at 38px without
 * waiting for mouse release and allows continuous scrubbing every 85px.
 */
export function useSwipeFilmGesture({ enabled, onStep }: UseSwipeFilmGestureOptions) {
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const wheelLockRef = useRef<number>(0);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, select, input, textarea, label, form, [role="button"]')) {
        return;
      }

      cleanupDragRef.current?.();

      let anchorX = e.clientX;
      let anchorY = e.clientY;
      let threshold = 38;
      let aborted = false;

      const handleMove = (ev: PointerEvent) => {
        if (aborted) return;
        const dx = ev.clientX - anchorX;
        const dy = ev.clientY - anchorY;

        if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.4) {
          aborted = true;
          teardown();
          return;
        }

        if (Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy) * 1.1) {
          try {
            window.getSelection()?.removeAllRanges();
          } catch {}
          const dir: 1 | -1 = dx < 0 ? 1 : -1;
          onStepRef.current(dir);
          anchorX = ev.clientX;
          anchorY = ev.clientY;
          threshold = 85; // Smooth continuous scrubbing after initial flick
        }
      };

      const teardown = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', teardown);
        window.removeEventListener('pointercancel', teardown);
        cleanupDragRef.current = null;
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', teardown);
      window.addEventListener('pointercancel', teardown);
      cleanupDragRef.current = teardown;
    },
    [enabled]
  );

  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      if (!enabled) return;
      if (Math.abs(e.deltaX) >= 22 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) {
        const now = performance.now();
        if (now - wheelLockRef.current > 360) {
          wheelLockRef.current = now;
          onStepRef.current(e.deltaX > 0 ? 1 : -1);
        }
      }
    },
    [enabled]
  );

  return { onPointerDown, onWheel };
}

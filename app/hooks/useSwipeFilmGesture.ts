'use client';

import { useRef, useEffect, useCallback } from 'react';

interface UseSwipeFilmGestureOptions {
  enabled: boolean;
  onStep: (direction: 1 | -1) => void;
  /** Optional vertical swipe/drag/wheel callback (e.g. cycling Face-Lab Laughs masks) */
  onVerticalStep?: (direction: 1 | -1) => void;
}

const INITIAL_THRESHOLD_PX = 26;
const SCRUB_THRESHOLD_PX = 72;
const LOCK_AXIS_PX = 10;
const VERTICAL_ABORT_PX = 40;

function isInteractiveTarget(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null;
  return Boolean(
    el?.closest(
      'button, a, select, input, textarea, label, form, [role="button"], [data-no-swipe="true"]'
    )
  );
}

/**
 * Responsive 2D swipe & drag controller:
 * - Horizontal swipe / drag / wheel cycles camera film looks (`onStep`)
 * - Vertical swipe / drag / wheel cycles Face-Lab Laughs masks (`onVerticalStep`, when provided)
 * Works seamlessly across mobile thumbs (non-passive axis lock), mouse/pen drag, and trackpad.
 */
export function useSwipeFilmGesture({
  enabled,
  onStep,
  onVerticalStep,
}: UseSwipeFilmGestureOptions) {
  const onStepRef = useRef(onStep);
  const onVerticalStepRef = useRef(onVerticalStep);
  useEffect(() => {
    onStepRef.current = onStep;
  }, [onStep]);
  useEffect(() => {
    onVerticalStepRef.current = onVerticalStep;
  }, [onVerticalStep]);

  const wheelLockRef = useRef<number>(0);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!enabled) return;
      if (e.touches.length !== 1) return;
      if (isInteractiveTarget(e.target)) return;

      const initialTouch = e.touches[0];
      if (!initialTouch) return;

      cleanupDragRef.current?.();

      const touchId = initialTouch.identifier;
      const supportsVertical = Boolean(onVerticalStepRef.current);
      let anchorX = initialTouch.clientX;
      let anchorY = initialTouch.clientY;
      let lastX = initialTouch.clientX;
      let lastY = initialTouch.clientY;
      let hasStepped = false;
      let lockedAxis: 'x' | 'y' | null = null;
      let aborted = false;

      const findTouch = (list: TouchList): Touch | null => {
        for (let i = 0; i < list.length; i += 1) {
          if (list[i].identifier === touchId) return list[i];
        }
        return null;
      };

      const handleTouchMove = (ev: TouchEvent) => {
        if (aborted) return;
        if (ev.touches.length > 1) {
          aborted = true;
          teardown();
          return;
        }

        const touch = findTouch(ev.touches);
        if (!touch) return;

        lastX = touch.clientX;
        lastY = touch.clientY;

        const dx = touch.clientX - anchorX;
        const dy = touch.clientY - anchorY;

        if (!supportsVertical && !lockedAxis && Math.abs(dy) > VERTICAL_ABORT_PX && Math.abs(dy) > Math.abs(dx) * 1.5) {
          aborted = true;
          teardown();
          return;
        }

        if (!lockedAxis) {
          if (Math.abs(dx) >= LOCK_AXIS_PX && Math.abs(dx) >= Math.abs(dy) * 0.9) {
            lockedAxis = 'x';
          } else if (supportsVertical && Math.abs(dy) >= LOCK_AXIS_PX && Math.abs(dy) > Math.abs(dx) * 1.05) {
            lockedAxis = 'y';
          }
        }

        if (lockedAxis && ev.cancelable) {
          ev.preventDefault();
        }

        const threshold = hasStepped ? SCRUB_THRESHOLD_PX : INITIAL_THRESHOLD_PX;
        if (lockedAxis === 'x' && Math.abs(dx) >= threshold) {
          hasStepped = true;
          onStepRef.current(dx < 0 ? 1 : -1);
          anchorX = touch.clientX;
          anchorY = touch.clientY;
        } else if (lockedAxis === 'y' && supportsVertical && Math.abs(dy) >= threshold) {
          hasStepped = true;
          onVerticalStepRef.current?.(dy < 0 ? 1 : -1);
          anchorX = touch.clientX;
          anchorY = touch.clientY;
        }
      };

      const handleTouchEnd = (ev: TouchEvent) => {
        const changed = findTouch(ev.changedTouches);
        if (changed) {
          lastX = changed.clientX;
          lastY = changed.clientY;
        }

        if (!aborted && !hasStepped) {
          const dx = lastX - anchorX;
          const dy = lastY - anchorY;
          if (Math.abs(dx) >= INITIAL_THRESHOLD_PX && Math.abs(dx) >= Math.abs(dy) * 0.9) {
            onStepRef.current(dx < 0 ? 1 : -1);
          } else if (supportsVertical && Math.abs(dy) >= INITIAL_THRESHOLD_PX && Math.abs(dy) > Math.abs(dx) * 1.05) {
            onVerticalStepRef.current?.(dy < 0 ? 1 : -1);
          }
        }
        teardown();
      };

      const teardown = () => {
        window.removeEventListener('touchmove', handleTouchMove);
        window.removeEventListener('touchend', handleTouchEnd);
        window.removeEventListener('touchcancel', handleTouchEnd);
        cleanupDragRef.current = null;
      };

      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleTouchEnd, { passive: true });
      window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
      cleanupDragRef.current = teardown;
    },
    [enabled]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isInteractiveTarget(e.target)) return;

      cleanupDragRef.current?.();

      const pointerId = e.pointerId;
      const supportsVertical = Boolean(onVerticalStepRef.current);
      let anchorX = e.clientX;
      let anchorY = e.clientY;
      let lastX = e.clientX;
      let lastY = e.clientY;
      let hasStepped = false;
      let lockedAxis: 'x' | 'y' | null = null;
      let aborted = false;

      const handleMove = (ev: PointerEvent) => {
        if (aborted || ev.pointerId !== pointerId) return;
        lastX = ev.clientX;
        lastY = ev.clientY;
        const dx = ev.clientX - anchorX;
        const dy = ev.clientY - anchorY;

        if (!supportsVertical && !lockedAxis && Math.abs(dy) > VERTICAL_ABORT_PX && Math.abs(dy) > Math.abs(dx) * 1.5) {
          aborted = true;
          teardown();
          return;
        }

        if (!lockedAxis) {
          if (Math.abs(dx) >= LOCK_AXIS_PX && Math.abs(dx) >= Math.abs(dy) * 0.9) {
            lockedAxis = 'x';
          } else if (supportsVertical && Math.abs(dy) >= LOCK_AXIS_PX && Math.abs(dy) > Math.abs(dx) * 1.05) {
            lockedAxis = 'y';
          }
        }

        const threshold = hasStepped ? SCRUB_THRESHOLD_PX : INITIAL_THRESHOLD_PX;
        if (lockedAxis === 'x' && Math.abs(dx) >= threshold) {
          try {
            window.getSelection()?.removeAllRanges();
          } catch {}
          hasStepped = true;
          onStepRef.current(dx < 0 ? 1 : -1);
          anchorX = ev.clientX;
          anchorY = ev.clientY;
        } else if (lockedAxis === 'y' && supportsVertical && Math.abs(dy) >= threshold) {
          try {
            window.getSelection()?.removeAllRanges();
          } catch {}
          hasStepped = true;
          onVerticalStepRef.current?.(dy < 0 ? 1 : -1);
          anchorX = ev.clientX;
          anchorY = ev.clientY;
        }
      };

      const handleUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        lastX = ev.clientX;
        lastY = ev.clientY;
        if (!aborted && !hasStepped) {
          const dx = lastX - anchorX;
          const dy = lastY - anchorY;
          if (Math.abs(dx) >= INITIAL_THRESHOLD_PX && Math.abs(dx) >= Math.abs(dy) * 0.9) {
            onStepRef.current(dx < 0 ? 1 : -1);
          } else if (supportsVertical && Math.abs(dy) >= INITIAL_THRESHOLD_PX && Math.abs(dy) > Math.abs(dx) * 1.05) {
            onVerticalStepRef.current?.(dy < 0 ? 1 : -1);
          }
        }
        teardown();
      };

      const teardown = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
        cleanupDragRef.current = null;
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
      cleanupDragRef.current = teardown;
    },
    [enabled]
  );

  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      if (!enabled) return;
      const now = performance.now();
      if (now - wheelLockRef.current <= 360) return;

      if (Math.abs(e.deltaX) >= 22 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) {
        wheelLockRef.current = now;
        onStepRef.current(e.deltaX > 0 ? 1 : -1);
      } else if (
        onVerticalStepRef.current &&
        Math.abs(e.deltaY) >= 26 &&
        Math.abs(e.deltaY) > Math.abs(e.deltaX) * 1.25
      ) {
        wheelLockRef.current = now;
        onVerticalStepRef.current(e.deltaY > 0 ? 1 : -1);
      }
    },
    [enabled]
  );

  return { onPointerDown, onTouchStart, onWheel };
}

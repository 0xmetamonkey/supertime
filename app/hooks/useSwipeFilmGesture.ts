'use client';

import { useRef, useEffect, useCallback } from 'react';

interface UseSwipeFilmGestureOptions {
  enabled: boolean;
  onStep: (direction: 1 | -1) => void;
}

const INITIAL_THRESHOLD_PX = 26;
const SCRUB_THRESHOLD_PX = 72;
const LOCK_HORIZONTAL_PX = 10;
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
 * Responsive horizontal gesture controller for mobile thumb swipes (native Touch
 * Events with non-passive horizontal lock + fast flick-on-release), desktop
 * mouse/pen drag, and trackpad horizontal scroll.
 */
export function useSwipeFilmGesture({ enabled, onStep }: UseSwipeFilmGestureOptions) {
  const onStepRef = useRef(onStep);
  useEffect(() => {
    onStepRef.current = onStep;
  }, [onStep]);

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
      let anchorX = initialTouch.clientX;
      let anchorY = initialTouch.clientY;
      let lastX = initialTouch.clientX;
      let lastY = initialTouch.clientY;
      let hasStepped = false;
      let lockedHorizontal = false;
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

        if (!lockedHorizontal && Math.abs(dy) > VERTICAL_ABORT_PX && Math.abs(dy) > Math.abs(dx) * 1.5) {
          aborted = true;
          teardown();
          return;
        }

        const isHorizontalIntent =
          lockedHorizontal || (Math.abs(dx) >= LOCK_HORIZONTAL_PX && Math.abs(dx) >= Math.abs(dy) * 0.85);

        if (isHorizontalIntent) {
          lockedHorizontal = true;
          if (ev.cancelable) {
            ev.preventDefault();
          }
        }

        const threshold = hasStepped ? SCRUB_THRESHOLD_PX : INITIAL_THRESHOLD_PX;
        if (Math.abs(dx) >= threshold && isHorizontalIntent) {
          hasStepped = true;
          const dir: 1 | -1 = dx < 0 ? 1 : -1;
          onStepRef.current(dir);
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
          if (Math.abs(dx) >= INITIAL_THRESHOLD_PX && Math.abs(dx) >= Math.abs(dy) * 0.85) {
            const dir: 1 | -1 = dx < 0 ? 1 : -1;
            onStepRef.current(dir);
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
      // Touch input is handled directly by onTouchStart for mobile browser reliability
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isInteractiveTarget(e.target)) return;

      cleanupDragRef.current?.();

      const pointerId = e.pointerId;
      let anchorX = e.clientX;
      let anchorY = e.clientY;
      let lastX = e.clientX;
      let lastY = e.clientY;
      let hasStepped = false;
      let aborted = false;

      const handleMove = (ev: PointerEvent) => {
        if (aborted || ev.pointerId !== pointerId) return;
        lastX = ev.clientX;
        lastY = ev.clientY;
        const dx = ev.clientX - anchorX;
        const dy = ev.clientY - anchorY;

        if (Math.abs(dy) > VERTICAL_ABORT_PX && Math.abs(dy) > Math.abs(dx) * 1.5) {
          aborted = true;
          teardown();
          return;
        }

        const threshold = hasStepped ? SCRUB_THRESHOLD_PX : INITIAL_THRESHOLD_PX;
        if (Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy) * 0.85) {
          try {
            window.getSelection()?.removeAllRanges();
          } catch {}
          hasStepped = true;
          const dir: 1 | -1 = dx < 0 ? 1 : -1;
          onStepRef.current(dir);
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
          if (Math.abs(dx) >= INITIAL_THRESHOLD_PX && Math.abs(dx) >= Math.abs(dy) * 0.85) {
            const dir: 1 | -1 = dx < 0 ? 1 : -1;
            onStepRef.current(dir);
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

  return { onPointerDown, onTouchStart, onWheel };
}

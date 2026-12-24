'use client';

/**
 * Samsung-style "Show Palm" gesture detector using MediaPipe HandLandmarker.
 * Loaded lazily from CDN only when the user enables Palm-to-Record, so default
 * bundle size and CPU overhead remain zero.
 */

interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

interface HandLandmarkerLike {
  detectForVideo: (video: HTMLVideoElement, timestampMs: number) => { landmarks?: HandLandmark[][] };
  close?: () => void;
}

const MEDIAPIPE_VISION_ESM =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const MEDIAPIPE_WASM_ROOT =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const HAND_LANDMARKER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let cachedHandLandmarkerPromise: Promise<HandLandmarkerLike | null> | null = null;

async function getHandLandmarker(): Promise<HandLandmarkerLike | null> {
  if (typeof window === 'undefined') return null;
  if (cachedHandLandmarkerPromise) return cachedHandLandmarkerPromise;

  cachedHandLandmarkerPromise = (async () => {
    try {
      const vision = (await import(/* webpackIgnore: true */ MEDIAPIPE_VISION_ESM)) as {
        FilesetResolver: { forVisionTasks: (url: string) => Promise<unknown> };
        HandLandmarker: {
          createFromOptions: (
            fileset: unknown,
            options: Record<string, unknown>
          ) => Promise<HandLandmarkerLike>;
        };
      };

      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
      const createOpts = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: {
          modelAssetPath: HAND_LANDMARKER_MODEL,
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      try {
        return await vision.HandLandmarker.createFromOptions(fileset, createOpts('GPU'));
      } catch (gpuErr) {
        console.warn('[PalmGesture] GPU delegate unavailable, falling back to CPU:', gpuErr);
        return await vision.HandLandmarker.createFromOptions(fileset, createOpts('CPU'));
      }
    } catch (err) {
      console.warn('[PalmGesture] HandLandmarker failed to initialize:', err);
      cachedHandLandmarkerPromise = null;
      return null;
    }
  })();

  return cachedHandLandmarkerPromise;
}

/**
 * Returns true if the detected hand looks like an upright open palm
 * (index, middle, ring, and pinky tips all clearly extended above their PIP joints).
 */
function isOpenPalm(landmarks: HandLandmark[]): boolean {
  if (!landmarks || landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y);
  if (palmSize < 0.08) return false;

  const fingerPairs: Array<[number, number]> = [
    [8, 6],   // index tip vs pip
    [12, 10], // middle tip vs pip
    [16, 14], // ring tip vs pip
    [20, 18], // pinky tip vs pip
  ];

  let extendedCount = 0;
  for (const [tipIdx, pipIdx] of fingerPairs) {
    const tip = landmarks[tipIdx];
    const pip = landmarks[pipIdx];
    const tipDist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
    const pipDist = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
    if (tipDist > pipDist * 1.08 && tip.y < pip.y) {
      extendedCount++;
    }
  }

  // Thumb extended laterally away from index MCP
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const thumbOpen = Math.hypot(thumbTip.x - indexMcp.x, thumbTip.y - indexMcp.y) > palmSize * 0.35;

  return extendedCount === 4 && thumbOpen;
}

export function attachPalmGestureDetector(
  getVideo: () => HTMLVideoElement | null,
  onPalmTrigger: () => void,
  options?: {
    holdMs?: number;
    cooldownMs?: number;
    onHoldProgress?: (progress: number) => void;
    onStatus?: (status: 'loading' | 'ready' | 'error') => void;
  }
): { stop: () => void } {
  if (typeof window === 'undefined') {
    return { stop: () => {} };
  }

  const holdMs = options?.holdMs ?? 650;
  const cooldownMs = options?.cooldownMs ?? 4500;
  let stopped = false;
  let timer: number | null = null;
  let palmStartedAt: number | null = null;
  let lastTriggerAt = 0;

  options?.onStatus?.('loading');

  void getHandLandmarker().then((landmarker) => {
    if (stopped) return;
    if (!landmarker) {
      options?.onStatus?.('error');
      return;
    }
    options?.onStatus?.('ready');

    let lastVideoTime = -1;
    const loop = () => {
      if (stopped) return;
      const video = getVideo();
      const now = performance.now();

      if (
        video &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.currentTime !== lastVideoTime &&
        now - lastTriggerAt > cooldownMs
      ) {
        lastVideoTime = video.currentTime;
        try {
          const result = landmarker.detectForVideo(video, now);
          const hand = result?.landmarks?.[0];
          if (hand && isOpenPalm(hand)) {
            if (palmStartedAt === null) palmStartedAt = now;
            const elapsed = now - palmStartedAt;
            const progress = Math.min(1, elapsed / holdMs);
            options?.onHoldProgress?.(progress);

            if (elapsed >= holdMs) {
              lastTriggerAt = now;
              palmStartedAt = null;
              options?.onHoldProgress?.(0);
              onPalmTrigger();
            }
          } else {
            if (palmStartedAt !== null) {
              palmStartedAt = null;
              options?.onHoldProgress?.(0);
            }
          }
        } catch {
          // Skip transient frame errors
        }
      }

      timer = window.setTimeout(loop, 140);
    };

    loop();
  });

  return {
    stop: () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      options?.onHoldProgress?.(0);
    },
  };
}

'use client';

import {
  FaceMaskId,
  FacePoseTracker,
  drawLaughsFaceMask,
  mapPoseToCoverBox,
} from './faceMaskRenderer';

export type CameraFilterId =
  | 'natural'
  | 'silver-100'
  | 'mono-400'
  | 'tri-x'
  | 'matte-slate'
  | 'obsidian-noir'
  | 'noir-239'
  | 'parchment'
  | 'perfect-days'
  | 'soft-3am'
  | 'kodak-2383'
  | 'anamorphic';

export interface CameraFilterPreset {
  id: CameraFilterId;
  label: string;
  desc: string;
  cssFilter: string;
  vignette: number; // 0..1
  grain?: number;   // 0..0.35 subtle cached 16mm grain opacity
  letterbox?: boolean;
  tint?: { color: string; opacity: number };
  swatchBg: string;
}

export const CAMERA_FILTERS: CameraFilterPreset[] = [
  {
    id: 'natural',
    label: 'Natural',
    desc: 'Raw camera · zero processing',
    cssFilter: 'none',
    vignette: 0,
    grain: 0,
    swatchBg: 'linear-gradient(135deg, #3b82f6 0%, #10b981 50%, #f59e0b 100%)',
  },
  {
    id: 'silver-100',
    label: 'Silver 100',
    desc: 'Acros luminous portrait B&W',
    cssFilter: 'grayscale(1) contrast(1.08) brightness(1.09)',
    vignette: 0.14,
    grain: 0.04,
    tint: { color: '#dbeafe', opacity: 0.06 },
    swatchBg: 'linear-gradient(135deg, #ffffff 0%, #cbd5e1 55%, #1e293b 100%)',
  },
  {
    id: 'mono-400',
    label: 'Mono 400',
    desc: 'Ilford 400 crisp monochrome',
    cssFilter: 'grayscale(1) contrast(1.18) brightness(1.03)',
    vignette: 0.22,
    grain: 0.14,
    swatchBg: 'linear-gradient(135deg, #e5e5e5 0%, #525252 55%, #111111 100%)',
  },
  {
    id: 'tri-x',
    label: 'Tri-X 400',
    desc: 'Kodak warm press grain B&W',
    cssFilter: 'grayscale(1) contrast(1.26) brightness(1.05)',
    vignette: 0.26,
    grain: 0.2,
    tint: { color: '#f3ebd8', opacity: 0.08 },
    swatchBg: 'linear-gradient(135deg, #f5f0e6 0%, #78716c 55%, #1c1917 100%)',
  },
  {
    id: 'matte-slate',
    label: 'Matte Slate',
    desc: 'Faded lifted darkroom B&W',
    cssFilter: 'grayscale(1) contrast(0.9) brightness(1.1)',
    vignette: 0.28,
    grain: 0.12,
    tint: { color: '#27272a', opacity: 0.08 },
    swatchBg: 'linear-gradient(135deg, #d4d4d8 0%, #71717a 55%, #27272a 100%)',
  },
  {
    id: 'obsidian-noir',
    label: 'Obsidian Noir',
    desc: 'Deep contrast silver studio B&W',
    cssFilter: 'grayscale(1) contrast(1.42) brightness(0.94)',
    vignette: 0.45,
    grain: 0.16,
    swatchBg: 'linear-gradient(135deg, #ffffff 0%, #18181b 55%, #060606 100%)',
  },
  {
    id: 'noir-239',
    label: 'Noir 2.39:1',
    desc: 'Widescreen silver cinema B&W',
    cssFilter: 'grayscale(1) contrast(1.28) brightness(0.98)',
    vignette: 0.34,
    grain: 0.14,
    letterbox: true,
    swatchBg: 'linear-gradient(180deg, #000 0%, #000 18%, #a1a1aa 50%, #000 82%, #000 100%)',
  },
  {
    id: 'parchment',
    label: 'Parchment',
    desc: 'Warm manuscript sepia tone',
    cssFilter: 'sepia(0.42) saturate(0.82) contrast(1.06) brightness(1.03)',
    vignette: 0.24,
    grain: 0.1,
    tint: { color: '#F1EBDD', opacity: 0.08 },
    swatchBg: 'linear-gradient(135deg, #F1EBDD 0%, #E6DECB 55%, #9D3C23 100%)',
  },
  {
    id: 'perfect-days',
    label: 'Perfect Days',
    desc: 'Quiet 35mm golden daylight',
    cssFilter: 'contrast(1.06) saturate(0.86) sepia(0.16) brightness(1.02)',
    vignette: 0.18,
    grain: 0.11,
    tint: { color: '#F59E0B', opacity: 0.04 },
    swatchBg: 'linear-gradient(135deg, #fde68a 0%, #f59e0b 55%, #1f2937 100%)',
  },
  {
    id: 'kodak-2383',
    label: 'Kodak 2383',
    desc: '35mm cinema print teal & amber',
    cssFilter: 'contrast(1.22) saturate(1.12) sepia(0.12) hue-rotate(-5deg) brightness(0.98)',
    vignette: 0.32,
    grain: 0.12,
    tint: { color: '#0f2b2e', opacity: 0.08 },
    swatchBg: 'linear-gradient(135deg, #f59e0b 0%, #0f766e 60%, #0a1416 100%)',
  },
  {
    id: 'anamorphic',
    label: 'Cinema 2.39:1',
    desc: 'Widescreen matte + 35mm film',
    cssFilter: 'contrast(1.16) saturate(0.92) sepia(0.14) brightness(0.99)',
    vignette: 0.3,
    grain: 0.13,
    letterbox: true,
    tint: { color: '#141824', opacity: 0.06 },
    swatchBg: 'linear-gradient(180deg, #000 0%, #000 18%, #d4a373 50%, #000 82%, #000 100%)',
  },
  {
    id: 'soft-3am',
    label: 'Soft 3AM',
    desc: 'Lifted nocturnal faded 16mm',
    cssFilter: 'contrast(0.88) saturate(0.72) brightness(1.07) sepia(0.1)',
    vignette: 0.3,
    grain: 0.16,
    tint: { color: '#1e1b4b', opacity: 0.09 },
    swatchBg: 'linear-gradient(135deg, #a1a1aa 0%, #27272a 60%, #09090b 100%)',
  },
];

export const SAVED_CAMERA_FILTER_KEY = 'supertime_camera_filter';

export function getCameraFilterPreset(id?: string | null): CameraFilterPreset {
  return CAMERA_FILTERS.find((f) => f.id === id) || CAMERA_FILTERS[0];
}

export function stepCameraFilter(currentId: CameraFilterId, direction: 1 | -1): CameraFilterId {
  const idx = CAMERA_FILTERS.findIndex((f) => f.id === currentId);
  const baseIdx = idx >= 0 ? idx : 0;
  const nextIdx = (baseIdx + direction + CAMERA_FILTERS.length) % CAMERA_FILTERS.length;
  return CAMERA_FILTERS[nextIdx].id;
}

export function readSavedCameraFilter(): CameraFilterId {
  if (typeof window === 'undefined') return 'natural';
  try {
    const saved = localStorage.getItem(SAVED_CAMERA_FILTER_KEY);
    if (saved && CAMERA_FILTERS.some((f) => f.id === saved)) {
      return saved as CameraFilterId;
    }
  } catch {}
  return 'natural';
}

export function persistCameraFilter(id: CameraFilterId): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SAVED_CAMERA_FILTER_KEY, id);
  } catch {}
}

export interface CameraEffectToggles {
  handGestures: boolean;
  faceGestures: boolean;
  videoFilters: boolean;
}

const CAMERA_EFFECT_TOGGLE_KEYS: Record<keyof CameraEffectToggles, string> = {
  handGestures: 'supertime_enable_hand_gestures',
  faceGestures: 'supertime_enable_face_gestures',
  videoFilters: 'supertime_enable_video_filters',
};

export function readCameraEffectToggles(): CameraEffectToggles {
  if (typeof window === 'undefined') {
    return { handGestures: true, faceGestures: true, videoFilters: true };
  }
  const readFlag = (key: string) => {
    try {
      const val = localStorage.getItem(key);
      return val === null ? true : val !== 'false';
    } catch {
      return true;
    }
  };
  return {
    handGestures: readFlag(CAMERA_EFFECT_TOGGLE_KEYS.handGestures),
    faceGestures: readFlag(CAMERA_EFFECT_TOGGLE_KEYS.faceGestures),
    videoFilters: readFlag(CAMERA_EFFECT_TOGGLE_KEYS.videoFilters),
  };
}

export function persistCameraEffectToggle(
  key: keyof CameraEffectToggles,
  enabled: boolean
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CAMERA_EFFECT_TOGGLE_KEYS[key], String(enabled));
  } catch {}
}

let cachedGrainPatternCanvas: HTMLCanvasElement | null = null;
function getGrainTileCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainPatternCanvas) return cachedGrainPatternCanvas;
  const tile = document.createElement('canvas');
  tile.width = 144;
  tile.height = 144;
  const gCtx = tile.getContext('2d');
  if (!gCtx) return null;
  const img = gCtx.createImageData(144, 144);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 255) | 0;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 28;
  }
  gCtx.putImageData(img, 0, 0);
  cachedGrainPatternCanvas = tile;
  return tile;
}

export interface FilteredVideoPipeline {
  track: MediaStreamTrack;
  setFilter: (nextId: CameraFilterId) => void;
  setMask: (nextMaskId: FaceMaskId) => void;
  updateSourceTrack: (nextSourceTrack: MediaStreamTrack) => void;
  destroy: () => void;
}

/**
 * Processes a raw camera MediaStreamTrack through an offscreen canvas with real-time
 * film color grading, optional tracked Face-Lab Laughs mask, subtle cached 16mm grain,
 * vignette & cinema matte so both local preview and remote callers receive the look seamlessly.
 */
export function createFilteredVideoPipeline(
  initialSourceTrack: MediaStreamTrack,
  initialFilterId: CameraFilterId,
  initialMaskId: FaceMaskId = 'none'
): FilteredVideoPipeline | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  let activeFilter = getCameraFilterPreset(initialFilterId);
  let activeMask: FaceMaskId = initialMaskId;
  let faceTracker: FacePoseTracker | null = activeMask !== 'none' ? new FacePoseTracker() : null;
  let destroyed = false;

  const video = document.createElement('video');
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute('playsinline', 'true');
  video.setAttribute('webkit-playsinline', 'true');
  video.setAttribute('aria-hidden', 'true');
  video.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body?.appendChild(video);
  video.srcObject = new MediaStream([initialSourceTrack]);

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  const grainTile = getGrainTileCanvas();
  const grainPattern = ctx && grainTile ? ctx.createPattern(grainTile, 'repeat') : null;

  const syncCanvasDimensions = () => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const maxEdge = 960;
    const scale = Math.min(1, maxEdge / Math.max(vw, vh));
    const targetW = Math.max(2, Math.round((vw * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((vh * scale) / 2) * 2);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  };

  video.addEventListener('loadedmetadata', syncCanvasDimensions);
  video.play().catch(() => {});

  const drawFrame = () => {
    if (destroyed || !ctx) return;
    try {
      if (video.paused && video.readyState >= 2) {
        video.play().catch(() => {});
      }
      syncCanvasDimensions();
      const w = canvas.width;
      const h = canvas.height;

      if (video.readyState >= 2) {
        ctx.save();
        try {
          if ('filter' in ctx) {
            ctx.filter = activeFilter.cssFilter;
          }
          ctx.drawImage(video, 0, 0, w, h);
        } catch {
          try {
            if ('filter' in ctx) ctx.filter = 'none';
            ctx.drawImage(video, 0, 0, w, h);
          } catch {}
        } finally {
          if ('filter' in ctx) {
            try { ctx.filter = 'none'; } catch {}
          }
          ctx.restore();
        }

        if (activeFilter.tint && activeFilter.tint.opacity > 0) {
          ctx.save();
          ctx.globalAlpha = activeFilter.tint.opacity;
          ctx.fillStyle = activeFilter.tint.color;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }

        if (activeMask !== 'none') {
          try {
            if (!faceTracker) faceTracker = new FacePoseTracker();
            const now = performance.now();
            const pose = faceTracker.update(video, now);
            if (pose) {
              const vw = video.videoWidth || w;
              const vh = video.videoHeight || h;
              const box = mapPoseToCoverBox(pose, vw, vh, w, h, false);
              drawLaughsFaceMask(ctx, box, activeMask, now);
            }
          } catch {}
        }

        if (activeFilter.vignette > 0) {
          ctx.save();
          const outerR = Math.hypot(w, h) * 0.56;
          const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, outerR * 0.35, w * 0.5, h * 0.5, outerR);
          grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          grad.addColorStop(1, `rgba(0, 0, 0, ${activeFilter.vignette})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }

        if (grainPattern && activeFilter.grain && activeFilter.grain > 0) {
          ctx.save();
          ctx.globalAlpha = activeFilter.grain;
          const ox = (Math.random() * 64) | 0;
          const oy = (Math.random() * 64) | 0;
          ctx.translate(-ox, -oy);
          ctx.fillStyle = grainPattern;
          ctx.fillRect(ox, oy, w + 64, h + 64);
          ctx.restore();
        }

        if (activeFilter.letterbox) {
          const barH = Math.max(12, Math.round(h * 0.11));
          ctx.fillStyle = '#060606';
          ctx.fillRect(0, 0, w, barH);
          ctx.fillRect(0, h - barH, w, barH);
        }
      }
    } catch {}
  };

  const timerId = window.setInterval(drawFrame, 1000 / 28);
  drawFrame();

  let capturedStream: MediaStream | null = null;
  try {
    capturedStream = typeof canvas.captureStream === 'function' ? canvas.captureStream(28) : null;
  } catch {
    capturedStream = null;
  }
  const filteredTrack = capturedStream?.getVideoTracks()[0];
  if (!filteredTrack) {
    window.clearInterval(timerId);
    faceTracker?.dispose();
    faceTracker = null;
    video.srcObject = null;
    video.remove();
    return null;
  }
  filteredTrack.enabled = initialSourceTrack.enabled;

  return {
    track: filteredTrack,
    setFilter: (nextId: CameraFilterId) => {
      activeFilter = getCameraFilterPreset(nextId);
      drawFrame();
    },
    setMask: (nextMaskId: FaceMaskId) => {
      activeMask = nextMaskId;
      if (activeMask !== 'none' && !faceTracker) {
        faceTracker = new FacePoseTracker();
      }
      drawFrame();
    },
    updateSourceTrack: (nextSourceTrack: MediaStreamTrack) => {
      video.srcObject = new MediaStream([nextSourceTrack]);
      video.play().catch(() => {});
      filteredTrack.enabled = nextSourceTrack.enabled;
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      window.clearInterval(timerId);
      video.removeEventListener('loadedmetadata', syncCanvasDimensions);
      faceTracker?.dispose();
      faceTracker = null;
      video.pause();
      video.srcObject = null;
      video.remove();
      try {
        filteredTrack.stop();
      } catch {}
    },
  };
}

/**
 * Ultra-lightweight optical motion-centroid swipe detector for live webcam feeds.
 * Downsamples to a tiny 32x24 luma grid (~0.1ms CPU) and triggers horizontal (+1/-1)
 * for film looks or optional vertical (+1/-1) for Laughs face masks. Zero heavy ML downloads.
 */
export function attachHandSwipeDetector(
  getVideo: () => HTMLVideoElement | null,
  onSwipe: (direction: 1 | -1) => void,
  options?: { mirrored?: boolean; onVerticalSwipe?: (direction: 1 | -1) => void }
): { stop: () => void } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { stop: () => {} };
  }

  const mirrored = options?.mirrored ?? true;
  const onVerticalSwipe = options?.onVerticalSwipe;
  const W = 32;
  const H = 24;
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = W;
  probeCanvas.height = H;
  const pCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

  let prevLuma: Float32Array | null = null;
  const motionHistory: Array<{ t: number; cx: number; cy: number }> = [];
  let lastTriggerAt = 0;

  const tick = () => {
    const video = getVideo();
    if (!pCtx || !video || video.readyState < 2 || !video.videoWidth) return;

    pCtx.drawImage(video, 0, 0, W, H);
    const data = pCtx.getImageData(0, 0, W, H).data;
    const curr = new Float32Array(W * H);

    let totalWeight = 0;
    let weightedX = 0;
    let weightedY = 0;
    let activePixels = 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const p = idx * 4;
        const luma = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        curr[idx] = luma;

        if (prevLuma) {
          const diff = Math.abs(luma - prevLuma[idx]);
          if (diff > 24) {
            activePixels++;
            weightedX += x * diff;
            weightedY += y * diff;
            totalWeight += diff;
          }
        }
      }
    }
    prevLuma = curr;

    const now = performance.now();
    // Prune older than 520ms
    while (motionHistory.length > 0 && now - motionHistory[0].t > 520) {
      motionHistory.shift();
    }

    // Require clear localized hand motion (not tiny jitter and not full-camera shake)
    const activeRatio = activePixels / (W * H);
    if (totalWeight > 0 && activeRatio > 0.045 && activeRatio < 0.52) {
      const rawCx = weightedX / totalWeight / (W - 1);
      const cx = mirrored ? 1 - rawCx : rawCx;
      const cy = weightedY / totalWeight / (H - 1);
      motionHistory.push({ t: now, cx, cy });

      if (motionHistory.length >= 4 && now - lastTriggerAt > 950) {
        const first = motionHistory[0];
        const last = motionHistory[motionHistory.length - 1];
        const deltaX = last.cx - first.cx;
        const deltaY = last.cy - first.cy;

        if (now - first.t >= 110) {
          if (Math.abs(deltaX) >= 0.28 && Math.abs(deltaX) >= Math.abs(deltaY) * 1.2) {
            lastTriggerAt = now;
            motionHistory.length = 0;
            onSwipe(deltaX > 0 ? 1 : -1);
          } else if (
            onVerticalSwipe &&
            Math.abs(deltaY) >= 0.24 &&
            Math.abs(deltaY) > Math.abs(deltaX) * 1.25
          ) {
            lastTriggerAt = now;
            motionHistory.length = 0;
            onVerticalSwipe(deltaY < 0 ? 1 : -1);
          }
        }
      }
    }
  };

  const intervalId = window.setInterval(tick, 65);
  return {
    stop: () => window.clearInterval(intervalId),
  };
}

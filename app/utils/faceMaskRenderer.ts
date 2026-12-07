'use client';

export type FaceMaskId =
  | 'none'
  | 'mask-present'
  | 'mask-parchment'
  | 'mask-spark'
  | 'mask-ink';

export interface FaceMaskPreset {
  id: FaceMaskId;
  label: string;
  desc: string;
  swatchBg: string;
}

export const FACE_MASKS: FaceMaskPreset[] = [
  {
    id: 'none',
    label: 'No Mask',
    desc: 'Raw face · no Laughs mask',
    swatchBg: 'linear-gradient(135deg, rgba(255,255,255,0.22), rgba(255,255,255,0.06))',
  },
  {
    id: 'mask-present',
    label: '• × Mask',
    desc: 'Obsidian Laughs studio shield',
    swatchBg: 'linear-gradient(135deg, #0A0A0C 0%, #18181B 65%, #10B981 100%)',
  },
  {
    id: 'mask-parchment',
    label: '^ ^ Parchment',
    desc: 'Warm manuscript Laughs mask',
    swatchBg: 'linear-gradient(135deg, #F1EBDD 0%, #E6DECB 68%, #9D3C23 100%)',
  },
  {
    id: 'mask-spark',
    label: '✦ × Spark',
    desc: 'Lucid neon-ink studio shield',
    swatchBg: 'linear-gradient(135deg, #131316 0%, #0E1512 65%, #10B981 100%)',
  },
  {
    id: 'mask-ink',
    label: '• × Pure Ink',
    desc: 'Floating Laughs eyes & smile',
    swatchBg: 'linear-gradient(135deg, #FFFFFF 0%, #27272A 55%, #10B981 100%)',
  },
];

export const SAVED_FACE_MASK_KEY = 'supertime_face_mask';

export function getFaceMaskPreset(id?: string | null): FaceMaskPreset {
  return FACE_MASKS.find((m) => m.id === id) || FACE_MASKS[0];
}

export function stepFaceMask(currentId: FaceMaskId, direction: 1 | -1): FaceMaskId {
  const idx = FACE_MASKS.findIndex((m) => m.id === currentId);
  const baseIdx = idx >= 0 ? idx : 0;
  const nextIdx = (baseIdx + direction + FACE_MASKS.length) % FACE_MASKS.length;
  return FACE_MASKS[nextIdx].id;
}

export function readSavedFaceMask(): FaceMaskId {
  if (typeof window === 'undefined') return 'none';
  try {
    const saved = localStorage.getItem(SAVED_FACE_MASK_KEY);
    if (saved && FACE_MASKS.some((m) => m.id === saved)) {
      return saved as FaceMaskId;
    }
  } catch {}
  return 'none';
}

export function persistFaceMask(id: FaceMaskId): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SAVED_FACE_MASK_KEY, id);
  } catch {}
}

export interface NormalizedFacePose {
  /** Center X/Y in normalized [0..1] source video coordinates */
  cx: number;
  cy: number;
  /** Face width/height in normalized [0..1] source video coordinates */
  w: number;
  h: number;
  /** Roll tilt in radians (positive = clockwise in unmirrored source space) */
  angle: number;
  /** 0..1 open mouth reactivity */
  mouthOpen: number;
  /** 0..1 left eye blink/squint */
  blinkL: number;
  /** 0..1 right eye blink/squint */
  blinkR: number;
  /** 0..1 visibility alpha for smooth hold/fade */
  alpha: number;
}

interface AnyFaceLandmarker {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): {
    faceLandmarks?: Array<Array<{ x: number; y: number; z?: number }>>;
    faceBlendshapes?: Array<{ categories: Array<{ categoryName: string; score: number }> }>;
  };
}

const VISION_ESM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const VISION_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let sharedLandmarkerPromise: Promise<AnyFaceLandmarker | null> | null = null;

/**
 * Lazily loads MediaPipe FaceLandmarker once across the app only when a user
 * activates a Face-Lab mask, keeping zero initial bundle weight otherwise.
 */
async function getSharedFaceLandmarker(): Promise<AnyFaceLandmarker | null> {
  if (typeof window === 'undefined') return null;
  if (sharedLandmarkerPromise) return sharedLandmarkerPromise;

  sharedLandmarkerPromise = (async () => {
    try {
      const runtimeImport = new Function('u', 'return import(u)') as (u: string) => Promise<{
        FilesetResolver: { forVisionTasks: (wasmPath: string) => Promise<unknown> };
        FaceLandmarker: {
          createFromOptions: (fileset: unknown, opts: Record<string, unknown>) => Promise<AnyFaceLandmarker>;
        };
      }>;
      const vision = await runtimeImport(VISION_ESM);
      const fileset = await vision.FilesetResolver.forVisionTasks(VISION_WASM);
      const opts = {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      };
      try {
        return await vision.FaceLandmarker.createFromOptions(fileset, opts);
      } catch {
        // Fallback to CPU delegate if WebGL delegate fails on older GPUs
        return await vision.FaceLandmarker.createFromOptions(fileset, {
          ...opts,
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' },
        });
      }
    } catch {
      return null;
    }
  })();

  return sharedLandmarkerPromise;
}

export class FacePoseTracker {
  private landmarker: AnyFaceLandmarker | null = null;
  private loadingStarted = false;
  private lastVideoTime = -1;
  private lastDetectMs = 0;
  private lastSeenMs = 0;
  private smoothed: NormalizedFacePose | null = null;
  private disposed = false;

  warmup() {
    if (this.loadingStarted || this.disposed) return;
    this.loadingStarted = true;
    getSharedFaceLandmarker().then((lm) => {
      if (!this.disposed) this.landmarker = lm;
    });
  }

  dispose() {
    this.disposed = true;
    this.smoothed = null;
  }

  /**
   * Updates face tracking on the provided HTMLVideoElement and returns a smoothed,
   * occlusion-tolerant normalized pose (or centered studio anchor while warming up).
   */
  update(video: HTMLVideoElement, nowMs: number): NormalizedFacePose | null {
    this.warmup();

    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const canDetect =
      this.landmarker &&
      video.currentTime !== this.lastVideoTime &&
      nowMs - this.lastDetectMs >= 30;

    if (canDetect && this.landmarker) {
      this.lastVideoTime = video.currentTime;
      this.lastDetectMs = nowMs;
      try {
        const res = this.landmarker.detectForVideo(video, nowMs);
        const lm = res.faceLandmarks?.[0];
        if (lm && lm.length > 454) {
          const top = lm[10];
          const chin = lm[152];
          const leftCheek = lm[234];
          const rightCheek = lm[454];
          const noseBridge = lm[168] || lm[6];

          const rawCx = (leftCheek.x + rightCheek.x + noseBridge.x) / 3;
          const rawCy = (top.y + chin.y) * 0.5;
          const dx = rightCheek.x - leftCheek.x;
          const dy = rightCheek.y - leftCheek.y;
          const rawW = Math.hypot(dx * video.videoWidth, dy * video.videoHeight) / video.videoWidth;
          const rawH =
            Math.hypot((chin.x - top.x) * video.videoWidth, (chin.y - top.y) * video.videoHeight) /
            video.videoHeight;
          const rawAngle = Math.atan2(dy * video.videoHeight, dx * video.videoWidth);

          let mouthOpen = 0;
          let blinkL = 0;
          let blinkR = 0;
          const cats = res.faceBlendshapes?.[0]?.categories;
          if (cats) {
            for (const c of cats) {
              if (c.categoryName === 'jawOpen') mouthOpen = Math.min(1, Math.max(0, (c.score - 0.04) * 1.45));
              else if (c.categoryName === 'eyeBlinkLeft') blinkL = c.score;
              else if (c.categoryName === 'eyeBlinkRight') blinkR = c.score;
            }
          } else {
            const upperLip = lm[13];
            const lowerLip = lm[14];
            if (upperLip && lowerLip) {
              const lipGap = Math.abs(lowerLip.y - upperLip.y) / Math.max(0.05, rawH);
              mouthOpen = Math.min(1, Math.max(0, (lipGap - 0.025) * 6.5));
            }
          }

          this.lastSeenMs = nowMs;
          if (!this.smoothed) {
            this.smoothed = {
              cx: rawCx,
              cy: rawCy,
              w: rawW,
              h: rawH,
              angle: rawAngle,
              mouthOpen,
              blinkL,
              blinkR,
              alpha: 1,
            };
          } else {
            const p = 0.42;
            const m = 0.5;
            this.smoothed.cx += (rawCx - this.smoothed.cx) * p;
            this.smoothed.cy += (rawCy - this.smoothed.cy) * p;
            this.smoothed.w += (rawW - this.smoothed.w) * p;
            this.smoothed.h += (rawH - this.smoothed.h) * p;
            this.smoothed.angle += (rawAngle - this.smoothed.angle) * 0.34;
            this.smoothed.mouthOpen += (mouthOpen - this.smoothed.mouthOpen) * m;
            this.smoothed.blinkL += (blinkL - this.smoothed.blinkL) * m;
            this.smoothed.blinkR += (blinkR - this.smoothed.blinkR) * m;
            this.smoothed.alpha = 1;
          }
        }
      } catch {
        // Ignore single-frame detection errors cleanly
      }
    }

    if (this.smoothed) {
      const gap = nowMs - this.lastSeenMs;
      if (gap <= 450) {
        return this.smoothed;
      }
      if (gap <= 850) {
        return {
          ...this.smoothed,
          alpha: Math.max(0, 1 - (gap - 450) / 400),
        };
      }
      return null;
    }

    // Smooth centered studio fallback while FaceLandmarker WASM warms up (~0.5-1.5s)
    const breathe = Math.sin(nowMs * 0.0024) * 0.004;
    return {
      cx: 0.5,
      cy: 0.46 + breathe,
      w: 0.24,
      h: 0.38,
      angle: 0,
      mouthOpen: 0.1,
      blinkL: 0,
      blinkR: 0,
      alpha: 0.85,
    };
  }
}

export interface CanvasFaceBox {
  cx: number;
  cy: number;
  faceW: number;
  faceH: number;
  angle: number;
  mouthOpen: number;
  blinkL: number;
  blinkR: number;
  alpha: number;
  mirrored?: boolean;
}

/**
 * Maps a normalized [0..1] source video box onto an `object-cover` destination canvas
 * (used by LandingPageClient where <video> uses CSS object-cover and -scale-x-100).
 */
export function mapPoseToCoverBox(
  pose: NormalizedFacePose,
  vidW: number,
  vidH: number,
  boxW: number,
  boxH: number,
  mirrored = true
): CanvasFaceBox {
  const scale = Math.max(boxW / Math.max(1, vidW), boxH / Math.max(1, vidH));
  const drawnW = vidW * scale;
  const drawnH = vidH * scale;
  const offsetX = (boxW - drawnW) * 0.5;
  const offsetY = (boxH - drawnH) * 0.5;

  const nx = mirrored ? 1 - pose.cx : pose.cx;
  const angle = mirrored ? -pose.angle : pose.angle;

  return {
    cx: offsetX + nx * drawnW,
    cy: offsetY + pose.cy * drawnH,
    faceW: pose.w * drawnW,
    faceH: pose.h * drawnH,
    angle,
    mouthOpen: pose.mouthOpen,
    blinkL: mirrored ? pose.blinkR : pose.blinkL,
    blinkR: mirrored ? pose.blinkL : pose.blinkR,
    alpha: pose.alpha,
    mirrored,
  };
}

/**
 * Draws the exact Supertime Face-Lab Laughs geometry locked to a tracked human head.
 */
export function drawLaughsFaceMask(
  ctx: CanvasRenderingContext2D,
  box: CanvasFaceBox,
  maskStyle: FaceMaskId,
  timeMs: number
): void {
  if (maskStyle === 'none' || box.alpha <= 0.01) return;

  const pal =
    maskStyle === 'mask-parchment'
      ? {
          bg: '#F1EBDD',
          border: '#DBD5C7',
          fg: '#1D160B',
          accent: '#9D3C23',
          shadow: 'rgba(29, 22, 11, 0.32)',
        }
      : maskStyle === 'mask-spark'
      ? {
          bg: '#131316',
          border: 'rgba(16, 185, 129, 0.35)',
          fg: '#F4F4F0',
          accent: '#10B981',
          shadow: 'rgba(0, 0, 0, 0.52)',
        }
      : {
          bg: '#0A0A0C',
          border: 'rgba(255, 255, 255, 0.16)',
          fg: '#FFFFFF',
          accent: '#10B981',
          shadow: 'rgba(0, 0, 0, 0.55)',
        };

  const rx = Math.max(28, box.faceW * 0.62);
  const ry = Math.max(36, box.faceH * 0.64);
  const unit = Math.min(rx, ry);

  ctx.save();
  ctx.globalAlpha = box.alpha;
  ctx.translate(box.cx, box.cy);
  ctx.rotate(box.angle);

  // Full studio mask shield for anonymous modes; Pure Ink skips the shield
  if (maskStyle !== 'mask-ink') {
    ctx.save();
    ctx.shadowColor = pal.shadow;
    ctx.shadowBlur = unit * 0.34;
    ctx.shadowOffsetY = unit * 0.08;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.03, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.bg;
    ctx.fill();
    ctx.restore();

    // Subtle crisp hairline rim
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.03, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = Math.max(1.5, unit * 0.025);
    ctx.stroke();
  }

  // Facial coordinates inside mask space
  const eyeX = rx * 0.36;
  const eyeY = -ry * 0.16;
  const eyeR = unit * 0.145;
  const mouthY = ry * 0.2;

  // Left Eye
  const lSquish = Math.max(0.18, 1 - box.blinkL * 0.85);
  ctx.save();
  ctx.translate(-eyeX, eyeY);
  ctx.scale(1, lSquish);

  if (maskStyle === 'mask-parchment') {
    // Warm ^ ^ giggle squint
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(3, unit * 0.11);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeR * 1.15, eyeR * 0.35);
    ctx.quadraticCurveTo(0, -eyeR * 1.15, eyeR * 1.15, eyeR * 0.35);
    ctx.stroke();
  } else if (maskStyle === 'mask-spark') {
    // ✦ Emerald 4-point star
    const rot = Math.sin(timeMs * 0.0022) * 0.08;
    ctx.rotate(rot);
    const outer = eyeR * (1.42 + box.mouthOpen * 0.22);
    const inner = eyeR * 0.42;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = pal.accent;
    ctx.fill();
  } else {
    // Classic • circle
    ctx.beginPath();
    ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
    ctx.fillStyle = pal.fg;
    ctx.fill();
  }
  ctx.restore();

  // Right Eye
  const rSquish = Math.max(0.22, 1 - box.blinkR * 0.78);
  ctx.save();
  ctx.translate(eyeX, eyeY);
  ctx.scale(1, rSquish);

  if (maskStyle === 'mask-parchment') {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(3, unit * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeR * 1.15, eyeR * 0.35);
    ctx.quadraticCurveTo(0, -eyeR * 1.15, eyeR * 1.15, eyeR * 0.35);
    ctx.stroke();
  } else {
    // Hand-drawn Supertime × wink
    const s = eyeR * 1.12;
    ctx.strokeStyle = maskStyle === 'mask-spark' ? pal.fg : pal.accent;
    ctx.lineWidth = Math.max(3, unit * 0.105);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.85);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.05, s, s * 0.9);
    ctx.moveTo(s * 0.9, -s * 0.9);
    ctx.quadraticCurveTo(s * 0.05, -s * 0.1, -s * 0.9, s * 0.85);
    ctx.stroke();
  }
  ctx.restore();

  // Optional soft parchment cheek dots
  if (maskStyle === 'mask-parchment') {
    ctx.fillStyle = 'rgba(157, 60, 35, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.56, ry * 0.06, eyeR * 0.85, eyeR * 0.5, 0, 0, Math.PI * 2);
    ctx.ellipse(rx * 0.56, ry * 0.06, eyeR * 0.85, eyeR * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Reactive Laughs Cradle Smile (morphs smoothly when user speaks/laughs!)
  ctx.save();
  ctx.translate(0, mouthY);
  const mW = rx * 0.58;
  const openAmt = Math.min(1, Math.max(0, box.mouthOpen));

  if (openAmt > 0.22) {
    // Animated open-laugh cavity + Supertime accent tongue
    const depth = unit * (0.28 + openAmt * 0.34);
    ctx.beginPath();
    ctx.moveTo(-mW, -unit * 0.04);
    ctx.quadraticCurveTo(0, unit * 0.02, mW, -unit * 0.04);
    ctx.bezierCurveTo(mW * 0.88, depth, -mW * 0.88, depth, -mW, -unit * 0.04);
    ctx.closePath();
    ctx.fillStyle = pal.fg;
    ctx.fill();

    // Accent tongue circle inside open smile
    ctx.beginPath();
    ctx.arc(0, depth * 0.54, Math.max(3, unit * 0.12 * (0.6 + openAmt * 0.5)), 0, Math.PI * 2);
    ctx.fillStyle = pal.accent;
    ctx.fill();
  } else {
    // Classic crisp Laughs cradle arc
    const drop = unit * (0.34 + openAmt * 0.16);
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(3, unit * 0.095);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-mW * 0.92, -unit * 0.06);
    ctx.bezierCurveTo(-mW * 0.52, drop, mW * 0.52, drop, mW * 0.92, -unit * 0.06);
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

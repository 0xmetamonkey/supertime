'use client';

export type FaceMaskId =
  | 'none'
  | 'mask-present'
  | 'mask-parchment'
  | 'mask-spark'
  | 'mask-ink'
  | 'mask-halo';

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
    label: '• × Obsidian',
    desc: 'Curved studio mask · reacts live',
    swatchBg: 'linear-gradient(135deg, #0A0A0C 0%, #18181B 65%, #E4E4E7 100%)',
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
    desc: 'Darkroom crisp-star mask',
    swatchBg: 'linear-gradient(135deg, #131316 0%, #18181B 65%, #F4F4F0 100%)',
  },
  {
    id: 'mask-ink',
    label: '• × Pure Ink',
    desc: 'Clean floating eyes & mouth',
    swatchBg: 'linear-gradient(135deg, #FFFFFF 0%, #27272A 55%, #111111 100%)',
  },
  {
    id: 'mask-halo',
    label: '◌ × Halo',
    desc: 'Soft translucent contour + Laughs',
    swatchBg: 'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, #18181b 70%, #F4F4F0 100%)',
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
  /** 3D horizontal turn (-1..+1 in unmirrored source space) */
  yaw: number;
  /** 3D vertical nod (-1..+1; positive = looking down) */
  pitch: number;
  /** 0..1 open mouth reactivity */
  mouthOpen: number;
  /** 0..1 smile intensity */
  smile: number;
  /** 0..1 eyebrow raise intensity */
  browLift: number;
  /** 0..1 subject anatomical left eye blink/squint */
  blinkL: number;
  /** 0..1 subject anatomical right eye blink/squint */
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

/**
 * Lightweight 1-Euro Filter for velocity-adaptive smoothing:
 * holds still cleanly without micro-jitter, yet follows quick head turns immediately.
 */
class OneEuroScalar {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;

  constructor(
    private minCutoff: number,
    private beta: number,
    private dCutoff = 1.2
  ) {}

  private static alpha(cutoff: number, dt: number): number {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = 0;
  }

  filter(x: number, nowMs: number): number {
    if (this.xPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = nowMs;
      return x;
    }
    const dt = Math.min(0.25, Math.max(0.004, (nowMs - this.tPrev) / 1000));
    this.tPrev = nowMs;

    const dx = (x - this.xPrev) / dt;
    const edx =
      this.dxPrev + OneEuroScalar.alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    this.dxPrev = edx;

    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const a = OneEuroScalar.alpha(cutoff, dt);
    const out = this.xPrev + a * (x - this.xPrev);
    this.xPrev = out;
    return out;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class FacePoseTracker {
  private landmarker: AnyFaceLandmarker | null = null;
  private loadingStarted = false;
  private lastVideoTime = -1;
  private lastDetectMs = 0;
  private lastSeenMs = 0;
  private smoothed: NormalizedFacePose | null = null;
  private disposed = false;

  private filters = {
    cx: new OneEuroScalar(1.9, 14),
    cy: new OneEuroScalar(1.9, 14),
    w: new OneEuroScalar(1.6, 10),
    h: new OneEuroScalar(1.6, 10),
    angle: new OneEuroScalar(2.0, 10),
    yaw: new OneEuroScalar(2.2, 16),
    pitch: new OneEuroScalar(2.2, 14),
    mouthOpen: new OneEuroScalar(4.5, 24),
    smile: new OneEuroScalar(3.0, 12),
    browLift: new OneEuroScalar(3.2, 12),
    blinkL: new OneEuroScalar(5.5, 28),
    blinkR: new OneEuroScalar(5.5, 28),
  };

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
    for (const f of Object.values(this.filters)) f.reset();
  }

  /**
   * Updates face tracking on the provided HTMLVideoElement and returns a 1-Euro smoothed,
   * 3D-pose-aware normalized pose (or centered breathing studio anchor while warming up).
   */
  update(video: HTMLVideoElement, nowMs: number): NormalizedFacePose | null {
    this.warmup();

    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const canDetect =
      this.landmarker &&
      video.currentTime !== this.lastVideoTime &&
      nowMs - this.lastDetectMs >= 16;

    if (canDetect && this.landmarker) {
      this.lastVideoTime = video.currentTime;
      this.lastDetectMs = nowMs;
      try {
        const res = this.landmarker.detectForVideo(video, nowMs);
        const lm = res.faceLandmarks?.[0];
        if (lm && lm.length > 454) {
          const vw = video.videoWidth;
          const vh = video.videoHeight;

          const top = lm[10];
          const chin = lm[152];
          const leftCheek = lm[234];
          const rightCheek = lm[454];
          const noseBridge = lm[168] || lm[6];
          const noseTip = lm[1] || lm[4];
          const upperLipBase = lm[2] || noseTip;

          // Stabilized center: anchors tightly around cheek/nose bridge instead of bobbing with jaw drops
          const midCheekX = (leftCheek.x + rightCheek.x) * 0.5;
          const midCheekY = (leftCheek.y + rightCheek.y) * 0.5;
          const rawCx = midCheekX * 0.55 + noseBridge.x * 0.45;
          const rawCy = ((top.y + chin.y) * 0.5) * 0.45 + ((noseBridge.y + upperLipBase.y) * 0.5) * 0.35 + midCheekY * 0.2;

          const dxPx = (rightCheek.x - leftCheek.x) * vw;
          const dyPx = (rightCheek.y - leftCheek.y) * vh;
          const cheekSpanPx = Math.max(24, Math.hypot(dxPx, dyPx));
          const verticalSpanPx = Math.max(
            30,
            Math.hypot((chin.x - top.x) * vw, (chin.y - top.y) * vh)
          );

          // Roll angle in unmirrored source space
          const rawAngle = Math.atan2(dyPx, dxPx);

          // Estimate 3D yaw (-1..+1) from nose tip projection across cheek axis + cheek depth delta
          const ux = dxPx / cheekSpanPx;
          const uy = dyPx / cheekSpanPx;
          const noseOffsetX = (noseTip.x - midCheekX) * vw;
          const noseOffsetY = (noseTip.y - midCheekY) * vh;
          const projAlongWidth = (noseOffsetX * ux + noseOffsetY * uy) / (cheekSpanPx * 0.34);
          const zDelta = ((leftCheek.z ?? 0) - (rightCheek.z ?? 0)) * 4.2;
          const rawYaw = clamp(projAlongWidth * 0.72 + zDelta * 0.28, -0.95, 0.95);

          // Compensate apparent cheek foreshortening so the mask preserves physical head scale when turning
          const yawComp = 1 / Math.max(0.72, Math.cos(rawYaw * 0.58));
          const rawW = (cheekSpanPx / vw) * yawComp;
          const rawH = verticalSpanPx / vh;

          // Estimate 3D pitch (-1..+1; positive = looking down)
          const eyeLineY = noseBridge.y * vh;
          const tipDrop = ((noseTip.y * vh - eyeLineY) / verticalSpanPx - 0.19) * 3.1;
          const zPitch = ((top.z ?? 0) - (chin.z ?? 0)) * 2.8;
          const rawPitch = clamp(tipDrop * 0.75 + zPitch * 0.25, -0.85, 0.85);

          let mouthOpen = 0;
          let smile = 0;
          let browLift = 0;
          let blinkL = 0;
          let blinkR = 0;

          const cats = res.faceBlendshapes?.[0]?.categories;
          if (cats) {
            let smileL = 0;
            let smileR = 0;
            let browInner = 0;
            let browOuterL = 0;
            let browOuterR = 0;

            for (const c of cats) {
              switch (c.categoryName) {
                case 'jawOpen':
                  mouthOpen = clamp((c.score - 0.035) * 1.45, 0, 1);
                  break;
                case 'eyeBlinkLeft':
                  blinkL = clamp((c.score - 0.08) * 1.25, 0, 1);
                  break;
                case 'eyeBlinkRight':
                  blinkR = clamp((c.score - 0.08) * 1.25, 0, 1);
                  break;
                case 'mouthSmileLeft':
                  smileL = c.score;
                  break;
                case 'mouthSmileRight':
                  smileR = c.score;
                  break;
                case 'browInnerUp':
                  browInner = c.score;
                  break;
                case 'browOuterUpLeft':
                  browOuterL = c.score;
                  break;
                case 'browOuterUpRight':
                  browOuterR = c.score;
                  break;
              }
            }
            smile = clamp(((smileL + smileR) * 0.5 - 0.08) * 1.35, 0, 1);
            browLift = clamp(((browInner + (browOuterL + browOuterR) * 0.5) * 0.5 - 0.06) * 1.4, 0, 1);
          } else {
            const upperLip = lm[13];
            const lowerLip = lm[14];
            if (upperLip && lowerLip) {
              const lipGap = Math.abs(lowerLip.y - upperLip.y) / Math.max(0.05, rawH);
              mouthOpen = clamp((lipGap - 0.025) * 6.5, 0, 1);
            }
          }

          // Smooth roll continuously across +-PI wrap
          const prevAngle = this.smoothed?.angle ?? rawAngle;
          let wrappedAngle = rawAngle;
          while (wrappedAngle - prevAngle > Math.PI) wrappedAngle -= Math.PI * 2;
          while (wrappedAngle - prevAngle < -Math.PI) wrappedAngle += Math.PI * 2;

          this.lastSeenMs = nowMs;
          this.smoothed = {
            cx: this.filters.cx.filter(rawCx, nowMs),
            cy: this.filters.cy.filter(rawCy, nowMs),
            w: this.filters.w.filter(rawW, nowMs),
            h: this.filters.h.filter(rawH, nowMs),
            angle: this.filters.angle.filter(wrappedAngle, nowMs),
            yaw: this.filters.yaw.filter(rawYaw, nowMs),
            pitch: this.filters.pitch.filter(rawPitch, nowMs),
            mouthOpen: this.filters.mouthOpen.filter(mouthOpen, nowMs),
            smile: this.filters.smile.filter(smile, nowMs),
            browLift: this.filters.browLift.filter(browLift, nowMs),
            blinkL: this.filters.blinkL.filter(blinkL, nowMs),
            blinkR: this.filters.blinkR.filter(blinkR, nowMs),
            alpha: 1,
          };
        }
      } catch {
        // Ignore transient single-frame detection glitches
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

    // Calm centered breathing placeholder while FaceLandmarker WASM warms up
    const breathe = Math.sin(nowMs * 0.0024) * 0.004;
    return {
      cx: 0.5,
      cy: 0.46 + breathe,
      w: 0.24,
      h: 0.37,
      angle: 0,
      yaw: Math.sin(nowMs * 0.0011) * 0.06,
      pitch: 0,
      mouthOpen: 0.04,
      smile: 0.35,
      browLift: 0.05,
      blinkL: 0,
      blinkR: 0,
      alpha: 0.88,
    };
  }
}

export interface CanvasFaceBox {
  cx: number;
  cy: number;
  faceW: number;
  faceH: number;
  angle: number;
  /** Signed horizontal head turn on this canvas (-1 = toward canvas left, +1 = toward canvas right) */
  yaw?: number;
  /** Signed vertical head nod on this canvas (-1 = up, +1 = down) */
  pitch?: number;
  mouthOpen: number;
  smile?: number;
  browLift?: number;
  /** Eye squint rendered on the LEFT slot of the canvas (-eyeX) */
  blinkL: number;
  /** Eye squint rendered on the RIGHT slot of the canvas (+eyeX) */
  blinkR: number;
  alpha: number;
  mirrored?: boolean;
}

/**
 * Maps a normalized [0..1] source video pose onto an `object-cover` destination canvas.
 * Note on mirroring:
 * - When `mirrored = true` (CSS `-scale-x-100` selfie mirror with an unflipped overlay canvas),
 *   the subject's anatomical left eye lands on the viewer's LEFT (`-eyeX`), so `blinkL = pose.blinkL`.
 * - When `mirrored = false` (drawing straight into unflipped WebRTC pixels),
 *   the subject's anatomical right eye sits on canvas LEFT (`-eyeX`), so `blinkL = pose.blinkR`.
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
  const yaw = mirrored ? -pose.yaw : pose.yaw;

  return {
    cx: offsetX + nx * drawnW,
    cy: offsetY + pose.cy * drawnH,
    faceW: pose.w * drawnW,
    faceH: pose.h * drawnH,
    angle,
    yaw,
    pitch: pose.pitch,
    mouthOpen: pose.mouthOpen,
    smile: pose.smile,
    browLift: pose.browLift,
    blinkL: mirrored ? pose.blinkL : pose.blinkR,
    blinkR: mirrored ? pose.blinkR : pose.blinkL,
    alpha: pose.alpha,
    mirrored,
  };
}

/**
 * Traces a sculptural face shield contour (fuller rounded brow/cheeks, gently tapered chin)
 * that feels clean and tailored rather than a flat egg oval.
 */
function traceFaceShieldPath(ctx: CanvasRenderingContext2D, rx: number, ry: number, yaw: number) {
  const chinW = rx * 0.78;
  const browY = -ry * 0.98;
  const chinY = ry * 0.94;
  const shift = yaw * rx * 0.06;

  ctx.beginPath();
  ctx.moveTo(shift, browY);
  // Top-right forehead -> right temple/cheek -> chin
  ctx.bezierCurveTo(
    rx * 0.76 + shift * 0.5,
    browY,
    rx * 1.04,
    -ry * 0.42,
    rx * 0.98,
    ry * 0.06
  );
  ctx.bezierCurveTo(
    rx * 0.92,
    ry * 0.58,
    chinW * 0.68,
    chinY,
    shift * 0.4,
    chinY
  );
  // Chin -> left cheek/temple -> top-left forehead
  ctx.bezierCurveTo(
    -chinW * 0.68,
    chinY,
    -rx * 0.92,
    ry * 0.58,
    -rx * 0.98,
    ry * 0.06
  );
  ctx.bezierCurveTo(
    -rx * 1.04,
    -ry * 0.42,
    -rx * 0.76 + shift * 0.5,
    browY,
    shift,
    browY
  );
  ctx.closePath();
}

/**
 * Draws a crisp calibrated version of Supertime's authentic calligraphic `×` mark centered at (0, 0).
 */
function drawCalligraphicX(
  ctx: CanvasRenderingContext2D,
  radius: number,
  color: string,
  lineWidth: number
) {
  ctx.save();
  const s = radius / 44;
  ctx.scale(s, s);
  ctx.translate(-1215, -779);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(4, lineWidth / s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const p = new Path2D(
    'M1248 737.4C1247.87 739.267 1247.07 741.667 1245.6 744.6C1238.27 757.667 1229.27 771.867 1218.6 787.2C1226.47 806.267 1230.4 817.533 1230.4 821C1230.4 822.467 1230 823.8 1229.2 825C1228.4 826.067 1227.33 826.6 1226 826.6C1224.8 826.6 1223.73 826.133 1222.8 825.2C1217.87 820.4 1212.6 813.267 1207 803.8C1206.73 804.2 1206 805.2 1204.8 806.8C1203.6 808.4 1202.87 809.467 1202.6 810C1202.33 810.533 1201.87 811.467 1201.2 812.8C1200.27 814.4 1199.6 816.933 1199.2 820.4C1198.93 823.733 1198.07 825.4 1196.6 825.4C1195.13 825.4 1192.47 823.533 1188.6 819.8C1184.87 815.933 1183 812 1183 808C1183 802 1187.2 793.067 1195.6 781.2C1187.2 760.667 1183 749.6 1183 748C1183 746.267 1183.6 744.2 1184.8 741.8C1186 739.4 1187.33 738.2 1188.8 738.2C1190.27 738.2 1193.4 741.867 1198.2 749.2C1203 756.533 1206.33 762.067 1208.2 765.8C1211.93 761.8 1218.73 755.133 1228.6 745.8C1238.6 736.333 1244.4 731.6 1246 731.6C1247.33 731.6 1248 733 1248 735.8V737.4Z'
  );
  ctx.fill(p);
  ctx.stroke(p);
  ctx.restore();
}

/**
 * Draws the upgraded Supertime Face-Lab Laughs mask with 3D head parallax (yaw + pitch),
 * smooth eyebrow/smile reactivity, continuous mouth morphing, and mirror-accurate blinks.
 */
export function drawLaughsFaceMask(
  ctx: CanvasRenderingContext2D,
  box: CanvasFaceBox,
  maskStyle: FaceMaskId,
  timeMs: number
): void {
  if (maskStyle === 'none' || box.alpha <= 0.01) return;

  const yaw = clamp(box.yaw ?? 0, -0.95, 0.95);
  const pitch = clamp(box.pitch ?? 0, -0.85, 0.85);
  const smile = clamp(box.smile ?? 0, 0, 1);
  const browLift = clamp(box.browLift ?? 0, 0, 1);
  const openAmt = clamp(box.mouthOpen, 0, 1);

  const pal =
    maskStyle === 'mask-parchment'
      ? {
          bg: '#F1EBDD',
          bg2: '#E4DAC2',
          border: 'rgba(109, 101, 88, 0.42)',
          fg: '#1D160B',
          accent: '#9D3C23',
          shadow: 'rgba(29, 22, 11, 0.28)',
          rim: 'rgba(255, 255, 255, 0.55)',
        }
      : maskStyle === 'mask-spark'
      ? {
          bg: '#131316',
          bg2: '#1C1C21',
          border: 'rgba(255, 255, 255, 0.42)',
          fg: '#F4F4F0',
          accent: '#FFFFFF',
          shadow: 'rgba(0, 0, 0, 0.52)',
          rim: 'rgba(255, 255, 255, 0.32)',
        }
      : maskStyle === 'mask-halo'
      ? {
          bg: 'rgba(10, 10, 12, 0.28)',
          bg2: 'rgba(10, 10, 12, 0.42)',
          border: 'rgba(255, 255, 255, 0.65)',
          fg: '#FFFFFF',
          accent: '#FFFFFF',
          shadow: 'rgba(0, 0, 0, 0.35)',
          rim: 'rgba(255, 255, 255, 0.45)',
        }
      : {
          bg: '#0A0A0C',
          bg2: '#141418',
          border: 'rgba(255, 255, 255, 0.2)',
          fg: '#FFFFFF',
          accent: '#FFFFFF',
          shadow: 'rgba(0, 0, 0, 0.55)',
          rim: 'rgba(255, 255, 255, 0.16)',
        };

  // Gently foreshorten shield horizontally during turns so it moves with the skull instead of sticking out
  const turnSquash = 1 - Math.abs(yaw) * 0.15;
  const rx = Math.max(30, box.faceW * 0.61 * turnSquash);
  const ry = Math.max(38, box.faceH * 0.63);
  const unit = Math.min(rx / turnSquash, ry);

  ctx.save();
  ctx.globalAlpha = box.alpha;
  ctx.translate(box.cx, box.cy);
  ctx.rotate(box.angle);

  // Sculptural Face Shield (skipped for mask-ink; translucent frosted rim for mask-halo)
  if (maskStyle !== 'mask-ink') {
    ctx.save();
    ctx.shadowColor = pal.shadow;
    ctx.shadowBlur = unit * 0.32;
    ctx.shadowOffsetY = unit * 0.07;

    traceFaceShieldPath(ctx, rx, ry, yaw);
    const sheenX = -rx * 0.25 + yaw * rx * 0.45;
    const sheenY = -ry * 0.35 + pitch * ry * 0.25;
    const shieldGrad = ctx.createRadialGradient(sheenX, sheenY, unit * 0.1, 0, 0, Math.max(rx, ry) * 1.15);
    shieldGrad.addColorStop(0, pal.bg);
    shieldGrad.addColorStop(1, pal.bg2);
    ctx.fillStyle = shieldGrad;
    ctx.fill();
    ctx.restore();

    // Subtle specular rim + crisp edge hairline
    ctx.save();
    traceFaceShieldPath(ctx, rx, ry, yaw);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = Math.max(1.5, unit * (maskStyle === 'mask-halo' ? 0.032 : 0.022));
    ctx.stroke();

    // Soft inner highlight crescent shifting dynamically with head turn
    if (maskStyle !== 'mask-halo') {
      ctx.clip();
      ctx.beginPath();
      ctx.arc(yaw * rx * 0.5, -ry * 0.48 + pitch * ry * 0.2, rx * 0.85, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = Math.max(1.2, unit * 0.018);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3D Spherical Feature Projection across the face surface
  const featureShiftX = yaw * rx * 0.36;
  const featureShiftY = pitch * ry * 0.24;
  const featurePerspectiveX = Math.max(0.68, Math.cos(yaw * 0.62));

  const eyeSpread = rx * 0.36 * featurePerspectiveX;
  const eyeLiftOffset = -ry * 0.05 * browLift;
  const eyeY = -ry * 0.14 + featureShiftY + eyeLiftOffset;
  const eyeR = unit * 0.138;
  const mouthY = ry * 0.23 + featureShiftY * 1.08;

  // Ambient subtle backing shadow for Pure Ink so eyes/mouth read cleanly against bright backgrounds
  if (maskStyle === 'mask-ink') {
    const halo = ctx.createRadialGradient(
      featureShiftX,
      featureShiftY,
      unit * 0.1,
      featureShiftX,
      featureShiftY,
      unit * 1.05
    );
    halo.addColorStop(0, 'rgba(0, 0, 0, 0.26)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(featureShiftX, featureShiftY, unit * 1.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // Near/far eye perspective depth scaling during yaw turns
  const leftScaleX = clamp(featurePerspectiveX * (1 - yaw * 0.14), 0.55, 1.08);
  const rightScaleX = clamp(featurePerspectiveX * (1 + yaw * 0.14), 0.55, 1.08);

  // ── Left Eye Slot (-eyeSpread) ──────────────────────────────────────
  const lBlink = clamp(box.blinkL, 0, 1);
  const lSquish = Math.max(0.14, 1 - lBlink * 0.86);
  ctx.save();
  ctx.translate(featureShiftX - eyeSpread, eyeY);
  ctx.scale(leftScaleX, lSquish);

  if (maskStyle === 'mask-parchment') {
    const archCurve = 1.1 + smile * 0.25 - lBlink * 0.55;
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(2.6, unit * 0.1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeR * 1.12, eyeR * 0.34);
    ctx.quadraticCurveTo(0, -eyeR * archCurve, eyeR * 1.12, eyeR * 0.34);
    ctx.stroke();
  } else if (maskStyle === 'mask-spark') {
    const rot = Math.sin(timeMs * 0.0022) * 0.06 + yaw * 0.18;
    ctx.rotate(rot);
    const outer = eyeR * (1.36 + openAmt * 0.18 + browLift * 0.12);
    const inner = eyeR * 0.38;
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
    // Classic Supertime • dot eye (gently widens on browLift, squints naturally on smile/blink)
    const rDot = eyeR * (1 + browLift * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, rDot, 0, Math.PI * 2);
    ctx.fillStyle = pal.fg;
    ctx.fill();
  }
  ctx.restore();

  // ── Right Eye Slot (+eyeSpread) ─────────────────────────────────────
  const rBlink = clamp(box.blinkR, 0, 1);
  const rSquish = Math.max(0.16, 1 - rBlink * 0.84);
  ctx.save();
  ctx.translate(featureShiftX + eyeSpread, eyeY);
  ctx.scale(rightScaleX, rSquish);

  if (maskStyle === 'mask-parchment') {
    const archCurve = 1.1 + smile * 0.25 - rBlink * 0.55;
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(2.6, unit * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeR * 1.12, eyeR * 0.34);
    ctx.quadraticCurveTo(0, -eyeR * archCurve, eyeR * 1.12, eyeR * 0.34);
    ctx.stroke();
  } else {
    // Authentic Supertime calligraphic × eye
    const xColor = maskStyle === 'mask-spark' || maskStyle === 'mask-halo' ? pal.fg : pal.accent;
    drawCalligraphicX(ctx, eyeR * 1.16, xColor, Math.max(2, unit * 0.055));
  }
  ctx.restore();

  // Subtle reactive cheek warmth on Parchment & Present when smiling
  if (maskStyle === 'mask-parchment' || smile > 0.25) {
    const blushAlpha = maskStyle === 'mask-parchment' ? 0.16 + smile * 0.16 : smile * 0.16;
    ctx.fillStyle =
      maskStyle === 'mask-parchment'
        ? `rgba(157, 60, 35, ${blushAlpha})`
        : `rgba(255, 255, 255, ${blushAlpha})`;
    ctx.beginPath();
    ctx.ellipse(
      featureShiftX - rx * 0.54 * featurePerspectiveX,
      eyeY + ry * 0.22,
      eyeR * 0.8,
      eyeR * 0.44,
      0,
      0,
      Math.PI * 2
    );
    ctx.ellipse(
      featureShiftX + rx * 0.54 * featurePerspectiveX,
      eyeY + ry * 0.22,
      eyeR * 0.8,
      eyeR * 0.44,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // ── Continuous Morphing Mouth (Zero jarring jump when speaking!) ─────
  ctx.save();
  ctx.translate(featureShiftX, mouthY);
  ctx.scale(featurePerspectiveX, 1);

  const smileBoost = 1 + smile * 0.18;
  const mW = rx * 0.54 * smileBoost;
  const baseCurveDrop = unit * (0.26 + smile * 0.14);

  if (openAmt <= 0.1) {
    // Sleek Laughs crescent stroke at rest / smile
    const drop = baseCurveDrop + openAmt * unit * 0.4;
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(2.6, unit * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-mW * 0.9, -unit * 0.05);
    ctx.bezierCurveTo(-mW * 0.48, drop, mW * 0.48, drop, mW * 0.9, -unit * 0.05);
    ctx.stroke();
  } else {
    // Continuous opening: smooth rounded talk/laugh crescent aperture
    const openNormalized = (openAmt - 0.1) / 0.9; // 0..1
    const upperDrop = unit * (0.04 + smile * 0.05);
    const lowerDrop = baseCurveDrop + openNormalized * unit * 0.42;
    const widthTaper = mW * (0.86 - openNormalized * 0.08);

    ctx.beginPath();
    ctx.moveTo(-widthTaper, -unit * 0.04);
    ctx.quadraticCurveTo(0, upperDrop, widthTaper, -unit * 0.04);
    ctx.bezierCurveTo(widthTaper * 0.68, lowerDrop, -widthTaper * 0.68, lowerDrop, -widthTaper, -unit * 0.04);
    ctx.closePath();

    // Inner dark mouth cavity + crisp sculpted rim so speaking looks super clean
    ctx.fillStyle = maskStyle === 'mask-parchment' ? pal.fg : 'rgba(255, 255, 255, 0.94)';
    if (maskStyle === 'mask-ink') ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Soft Supertime accent tongue/spark fades in smoothly ONLY on expressive wide laughs
    if (openAmt > 0.45) {
      const laughAlpha = clamp((openAmt - 0.45) / 0.35, 0, 1);
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = box.alpha * laughAlpha;
      const dotR = unit * (0.09 + openNormalized * 0.07);
      ctx.beginPath();
      ctx.arc(0, lowerDrop * 0.62, dotR, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
  ctx.restore();
}

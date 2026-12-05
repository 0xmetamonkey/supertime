'use client';

import React, { useState } from 'react';

export interface LaughsAvatarProps {
  /** Real user-uploaded image URL. Empty or dummy stock URLs automatically render a Laughs DP. */
  src?: string | null;
  /** Deterministic seed (username, name, or email) so each human gets their own consistent Laughs expression. */
  seed?: string;
  alt?: string;
  className?: string;
  /** 'avatar' keeps just the clean Laughs mark + geometry; 'card' adds subtle Supertime editorial coordinates for 4:5 cards. */
  variant?: 'avatar' | 'card';
}

const DUMMY_IMAGE_HOSTS = [
  'images.unsplash.com',
  'api.dicebear.com',
  'ui-avatars.com',
  'i.pravatar.cc',
  'picsum.photos',
  'randomuser.me',
];

export function isUserUploadedAvatar(src?: string | null): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  return !DUMMY_IMAGE_HOSTS.some((host) => trimmed.includes(host));
}

export type LaughExpressionId =
  | 'wink-classic'
  | 'happy-squint'
  | 'belly-laugh'
  | 'big-grin'
  | 'maker-0x'
  | 'starry-wink'
  | 'open-laugh'
  | 'wry-studio'
  | 'dream-calm'
  | 'poet-soft';

export interface LaughPreset {
  id: LaughExpressionId;
  label: string;
  philosophy: string;
}

/**
 * Supertime "Laughs" expression family:
 * Inspired by our • × emblem & quiet-salon philosophy—heavily cheerful,
 * witty, unhurried, and creative (no gloom spirals).
 */
export const LAUGHS_EXPRESSIONS: LaughPreset[] = [
  { id: 'wink-classic', label: '• × Present', philosophy: 'Classic Laughs wink' },
  { id: 'happy-squint', label: '^ ^ Giggle', philosophy: 'Unhurried warmth' },
  { id: 'belly-laugh', label: '> < Laugh', philosophy: 'Pure good company' },
  { id: 'big-grin', label: '• • Grin', philosophy: 'Open studio energy' },
  { id: 'maker-0x', label: '0 × Maker', philosophy: 'Making things at 4AM' },
  { id: 'starry-wink', label: '✦ × Spark', philosophy: 'Lucid creative moment' },
  { id: 'open-laugh', label: '^ × Haha', philosophy: 'Save your freetime' },
  { id: 'wry-studio', label: '• — Smirk', philosophy: 'No podiums. No noise.' },
  { id: 'dream-calm', label: '◡ ◡ Calm', philosophy: 'Quietly smiling' },
  { id: 'poet-soft', label: '• • Soft', philosophy: 'Unhurried calm' },
];

export const LAUGHS_PALETTES = [
  { bg: '#0A0A0C', fg: '#FFFFFF', accent: '#10B981', ring: 'rgba(255,255,255,0.09)' },
  { bg: '#F8F8F6', fg: '#111111', accent: '#10B981', ring: 'rgba(17,17,17,0.08)' },
  { bg: '#131316', fg: '#F4F4F0', accent: '#10B981', ring: 'rgba(16,185,129,0.22)' },
  { bg: '#EFECE6', fg: '#141413', accent: '#10B981', ring: 'rgba(17,17,17,0.08)' },
  { bg: '#0E1512', fg: '#F3F6F4', accent: '#10B981', ring: 'rgba(16,185,129,0.24)' },
  { bg: '#18181B', fg: '#FAFAFA', accent: '#FFFFFF', ring: 'rgba(255,255,255,0.10)' },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getLaughsSpec(seed = 'supertime') {
  const h1 = hashSeed(seed.toLowerCase().trim() || 'supertime');
  const h2 = hashSeed(`${seed}-palette`);
  const expr = LAUGHS_EXPRESSIONS[h1 % LAUGHS_EXPRESSIONS.length];
  const palette = LAUGHS_PALETTES[h2 % LAUGHS_PALETTES.length];
  const tilt = ((h1 >> 8) % 13) - 6; // -6deg to +6deg gentle tilt
  const motif = (h1 >> 12) % 3; // 0: orbit ring, 1: clean horizon arcs, 2: dot constellation
  const hasEmeraldAccent = (h1 >> 16) % 3 === 0;
  return { expr, palette, tilt, motif, hasEmeraldAccent };
}

function renderHandWinkX(cx: number, cy: number, size: number, color: string) {
  const s = size;
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <path
        d={`M ${-s} ${-s * 0.85} Q ${-s * 0.1} ${-s * 0.05} ${s} ${s * 0.9} M ${s * 0.9} ${-s * 0.9} Q ${s * 0.05} ${-s * 0.1} ${-s * 0.9} ${s * 0.85}`}
        stroke={color}
        strokeWidth={s * 0.56}
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
}

export function LaughsGraphic({
  seed = 'supertime',
  variant = 'avatar',
}: {
  seed?: string;
  variant?: 'avatar' | 'card';
}) {
  const { expr, palette, tilt, motif, hasEmeraldAccent } = getLaughsSpec(seed);
  const accentColor = hasEmeraldAccent ? palette.accent : palette.fg;

  const renderLeftEye = () => {
    switch (expr.id) {
      case 'happy-squint':
        return (
          <path
            d="M 62 84 Q 76 66 90 84"
            stroke={palette.fg}
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'belly-laugh':
        return (
          <path
            d="M 63 67 L 89 79 L 63 91"
            stroke={palette.fg}
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'maker-0x':
        return (
          <ellipse
            cx="76"
            cy="78"
            rx="11.5"
            ry="15"
            stroke={palette.fg}
            strokeWidth="8"
            fill="none"
          />
        );
      case 'starry-wink':
        return (
          <path
            d="M 76 61 L 80 73 L 92 78 L 80 83 L 76 95 L 72 83 L 60 78 L 72 73 Z"
            fill={accentColor}
          />
        );
      case 'open-laugh':
        return (
          <path
            d="M 62 83 Q 76 65 90 83"
            stroke={palette.fg}
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'dream-calm':
        return (
          <path
            d="M 62 77 Q 76 91 90 77"
            stroke={palette.fg}
            strokeWidth="9"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'wink-classic':
      case 'big-grin':
      case 'wry-studio':
      case 'poet-soft':
      default:
        return <circle cx="76" cy="78" r="11.5" fill={palette.fg} />;
    }
  };

  const renderRightEye = () => {
    switch (expr.id) {
      case 'happy-squint':
        return (
          <path
            d="M 110 84 Q 124 66 138 84"
            stroke={palette.fg}
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'belly-laugh':
        return (
          <path
            d="M 137 67 L 111 79 L 137 91"
            stroke={palette.fg}
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'big-grin':
      case 'poet-soft':
        return <circle cx="124" cy="78" r="11.5" fill={palette.fg} />;
      case 'wry-studio':
        return (
          <line
            x1="111"
            y1="79"
            x2="137"
            y2="77"
            stroke={palette.fg}
            strokeWidth="9"
            strokeLinecap="round"
          />
        );
      case 'dream-calm':
        return (
          <path
            d="M 110 77 Q 124 91 138 77"
            stroke={palette.fg}
            strokeWidth="9"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'wink-classic':
      case 'maker-0x':
      case 'starry-wink':
      case 'open-laugh':
      default:
        return renderHandWinkX(124, 78, 12.5, accentColor);
    }
  };

  const renderMouth = () => {
    switch (expr.id) {
      case 'open-laugh':
        return (
          <g>
            <path
              d="M 60 110 Q 100 112 140 110 C 136 146 64 146 60 110 Z"
              fill={palette.fg}
            />
            <circle cx="100" cy="129" r="7" fill={palette.accent} />
          </g>
        );
      case 'poet-soft':
        return (
          <path
            d="M 68 115 Q 100 132 132 115"
            stroke={palette.fg}
            strokeWidth="8.5"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'wry-studio':
        return (
          <path
            d="M 62 113 Q 102 140 140 107"
            stroke={palette.fg}
            strokeWidth="9.5"
            strokeLinecap="round"
            fill="none"
          />
        );
      default:
        // Signature Supertime deep joyful crescent
        return (
          <path
            d="M 54 103 C 62 142, 138 142, 146 103 C 133 130, 67 130, 54 103 Z"
            fill={palette.fg}
            stroke={palette.fg}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        );
    }
  };

  return (
    <div
      className="w-full h-full relative flex items-center justify-center overflow-hidden select-none"
      style={{ backgroundColor: palette.bg, color: palette.fg }}
    >
      <svg
        viewBox="0 0 200 200"
        className="w-full h-full block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle generative background geometry */}
        {motif === 0 && (
          <circle
            cx="100"
            cy="100"
            r="74"
            fill="none"
            stroke={palette.ring}
            strokeWidth="1.5"
            strokeDasharray="4 6"
          />
        )}
        {motif === 1 && (
          <>
            <path d="M 22 148 Q 100 182 178 148" stroke={palette.ring} strokeWidth="1.5" fill="none" />
            <path d="M 32 162 Q 100 190 168 162" stroke={palette.ring} strokeWidth="1.2" fill="none" />
          </>
        )}
        {motif === 2 && (
          <>
            <circle cx="34" cy="40" r="2.2" fill={palette.ring} />
            <circle cx="166" cy="44" r="2.2" fill={palette.ring} />
            <circle cx="162" cy="160" r="2.5" fill={palette.accent} opacity="0.55" />
          </>
        )}

        {/* Expressive Laughs Mark with subtle playful tilt */}
        <g transform={`translate(100, 102) rotate(${tilt}) translate(-100, -102)`}>
          {renderLeftEye()}
          {renderRightEye()}
          {renderMouth()}
        </g>
      </svg>

      {variant === 'card' && (
        <div
          className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-mono tracking-[0.14em] uppercase pointer-events-none opacity-65"
          style={{ color: palette.fg }}
        >
          <span>{expr.label}</span>
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: palette.accent }}
          />
        </div>
      )}
    </div>
  );
}

export default function LaughsAvatar({
  src,
  seed = 'supertime',
  alt = 'Supertime artist',
  className = 'w-full h-full object-cover',
  variant = 'avatar',
}: LaughsAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const canShowUploaded = !imgFailed && isUserUploadedAvatar(src);

  if (canShowUploaded) {
    return (
      <img
        src={src as string}
        alt={alt}
        className={className}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return <LaughsGraphic seed={seed} variant={variant} />;
}

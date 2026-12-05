'use client';

import React from 'react';

interface AcousticPresenceFaceProps {
  /** Normalized audio volume (0 - 100) from Agora volume indicator */
  volume?: number;
  /** Whether the peer is currently connected or still ringing/connecting */
  status?: 'awaiting' | 'live';
  /** Optional subtitle shown subtly beneath the face */
  label?: string;
}

/**
 * Supertime living • × acoustic presence face inspired by Face Canvas Lab:
 * Deep Obsidian canvas, crisp • × eyes, and a voice-reactive crescent horizon.
 */
export default function AcousticPresenceFace({
  volume = 0,
  status = 'live',
  label,
}: AcousticPresenceFaceProps) {
  const clamped = Math.max(0, Math.min(100, volume));
  const energy = clamped / 100; // 0..1
  const isSpeaking = energy > 0.08;

  // Crescent opens subtly into an acoustic smile/wave proportional to voice energy
  const smileDepth = 152 + energy * 34;
  const ringScale = 1 + energy * 0.24;
  const outerRingScale = 1 + energy * 0.42;

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Subtle Live Presence emerald mist */}
      <div
        className="absolute w-72 h-72 rounded-full pointer-events-none transition-transform duration-150"
        style={{
          background:
            'radial-gradient(circle, rgba(16,185,129,0.16) 0%, rgba(16,185,129,0.04) 48%, rgba(6,6,6,0) 72%)',
          transform: `scale(${outerRingScale})`,
        }}
      />

      {/* Concentric hairline acoustic rings */}
      <div
        className="relative flex items-center justify-center w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-white/[0.08] bg-[#0B0B0D]/90 shadow-[0_32px_80px_rgba(0,0,0,0.8)] transition-transform duration-100"
        style={{ transform: `scale(${ringScale})` }}
      >
        <div
          className="absolute inset-3 rounded-full border transition-colors duration-200"
          style={{
            borderColor: isSpeaking
              ? 'rgba(16, 185, 129, 0.35)'
              : 'rgba(255, 255, 255, 0.06)',
          }}
        />

        {/* • × Face SVG */}
        <svg
          viewBox="0 0 240 220"
          className="w-36 h-32 sm:w-44 sm:h-40 text-white"
          fill="none"
          aria-label="Supertime Live Presence"
        >
          {/* Left eye: calm dot */}
          <circle
            cx="84"
            cy="78"
            r={status === 'awaiting' ? 11 : 12.5 + energy * 1.5}
            fill="currentColor"
          />

          {/* Right eye: expressive wink X */}
          <g
            transform={`translate(156, 78) scale(${status === 'live' && isSpeaking ? 1.06 : 1})`}
          >
            <path
              d="M -12 -10 Q -1 -1 12 11 M 11 -11 Q 1 -1 -11 10"
              stroke="currentColor"
              strokeWidth="7.5"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* Voice-reactive crescent smile */}
          <path
            d={`M 62 118 Q 120 ${smileDepth} 178 118`}
            stroke={isSpeaking ? '#10B981' : 'currentColor'}
            strokeWidth={isSpeaking ? 9 : 8}
            strokeLinecap="round"
            fill="none"
            className="transition-colors duration-150"
          />

          {/* Subtle speaking acoustic bar when energy is active */}
          {status === 'live' && (
            <path
              d={`M ${94 - energy * 18} 160 Q 120 ${160 + energy * 14} ${146 + energy * 18} 160`}
              stroke="rgba(16, 185, 129, 0.7)"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              style={{ opacity: isSpeaking ? 0.9 : 0.2 }}
            />
          )}
        </svg>
      </div>

      {/* Editorial coordinate label */}
      <div className="mt-10 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08]">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            status === 'live'
              ? 'bg-[#10B981] shadow-[0_0_8px_#10B981]'
              : 'bg-white/60 animate-pulse'
          }`}
        />
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400">
          {label || (status === 'live' ? 'Live Presence · Audio' : 'Awaiting Connection')}
        </span>
      </div>
    </div>
  );
}

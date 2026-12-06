'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { CAMERA_FILTERS, CameraFilterId } from '@/app/utils/cameraFilters';

interface CameraFilterMenuProps {
  value: CameraFilterId;
  onChange: (id: CameraFilterId) => void;
  subtitle?: string;
  handWaveEnabled?: boolean;
  onToggleHandWave?: () => void;
}

/**
 * Shared frosted dark popover menu for live camera film presets across
 * Supertalks, 1:1 SuperCalls, and Broadcast Host docks.
 */
export function CameraFilterPopover({
  value,
  onChange,
  subtitle = 'Swipe cam or pick',
  handWaveEnabled,
  onToggleHandWave,
}: CameraFilterMenuProps) {
  return (
    <div
      data-no-swipe="true"
      className="w-64 max-h-[380px] overflow-y-auto rounded-2xl bg-neutral-950/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-2 z-50"
    >
      <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-white/10 mb-1">
        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-neutral-400">
          Film &amp; Cinema
        </span>
        <span className="text-[10px] text-neutral-500">{subtitle}</span>
      </div>
      {onToggleHandWave && (
        <button
          type="button"
          onClick={onToggleHandWave}
          className="w-full mb-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-between text-[11px] text-neutral-200 cursor-pointer transition-colors"
        >
          <span>Hand Wave Swipe</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase font-semibold ${
              handWaveEnabled ? 'bg-emerald-500 text-black' : 'bg-white/10 text-neutral-400'
            }`}
          >
            {handWaveEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      )}
      <div className="space-y-1">
        {CAMERA_FILTERS.map((f) => {
          const isSelected = value === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange(f.id)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-white text-black font-semibold'
                  : 'text-neutral-200 hover:bg-white/10'
              }`}
            >
              <span
                className="w-5 h-5 rounded-full shrink-0 border border-white/25 shadow-inner"
                style={{ background: f.swatchBg }}
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs leading-tight truncate">{f.label}</div>
                <div
                  className={`text-[10px] leading-tight truncate ${
                    isSelected ? 'text-neutral-600' : 'text-neutral-400'
                  }`}
                >
                  {f.desc}
                </div>
              </div>
              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Compact horizontal film strip for the 30s Intro Video Recorder preview.
 */
export function CameraFilterBar({
  value,
  onChange,
  disabled = false,
}: {
  value: CameraFilterId;
  onChange: (id: CameraFilterId) => void;
  disabled?: boolean;
}) {
  return (
    <div
      data-no-swipe="true"
      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 py-2"
    >
      {CAMERA_FILTERS.map((f) => {
        const isSelected = value === f.id;
        return (
          <button
            key={f.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(f.id)}
            title={f.desc}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border shrink-0 transition-all cursor-pointer disabled:opacity-50 ${
              isSelected
                ? 'bg-white text-black border-white font-semibold'
                : 'bg-black/65 text-neutral-300 border-white/15 hover:bg-black/85 hover:text-white'
            }`}
          >
            <span
              className="w-3 h-3 rounded-full border border-white/25 shrink-0"
              style={{ background: f.swatchBg }}
            />
            <span>{f.label}</span>
          </button>
        );
      })}
    </div>
  );
}

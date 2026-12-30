'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, Loader2, Mic, SlidersHorizontal, Volume2, X } from 'lucide-react';
import type { CameraEffectToggles } from '@/app/utils/cameraFilters';
import GearEchoTest from './GearEchoTest';

interface CameraMicSettingsButtonProps {
  mode: 'video' | 'audio';
  videoDevices: MediaDeviceInfo[];
  audioDevices: MediaDeviceInfo[];
  speakerDevices?: MediaDeviceInfo[];
  selectedVideoId: string;
  selectedAudioId: string;
  selectedSpeakerId?: string;
  onVideoChange: (deviceId: string) => void;
  onAudioChange: (deviceId: string) => void;
  onSpeakerChange?: (deviceId: string) => void;
  onMicInteract?: () => void;
  onMenuOpen?: () => void;
  onOpenChange?: (isOpen: boolean) => void;
  isSwitchingDevice?: boolean;
  cameraFallbackLabel?: string;
  effectToggles?: CameraEffectToggles;
  onToggleEffect?: (key: keyof CameraEffectToggles) => void;
  doubleTapRecord?: boolean;
  onToggleDoubleTapRecord?: () => void;
  palmRecord?: boolean;
  palmRecordStatus?: 'idle' | 'loading' | 'ready' | 'error';
  onTogglePalmRecord?: () => void;
  buttonSizeClass?: string;
  menuPlacement?: 'top' | 'bottom';
}

const EFFECT_TOGGLE_OPTIONS: ReadonlyArray<{
  key: keyof CameraEffectToggles;
  label: string;
  desc: string;
}> = [
  { key: 'faceGestures', label: 'Face Gestures', desc: 'Face masks & up/down swipe' },
  { key: 'videoFilters', label: 'Video Filters', desc: 'Film looks & left/right swipe' },
  { key: 'handGestures', label: 'Hand Gestures', desc: 'Wave hand to switch' },
];

/**
 * Compact round icon button with a dark frosted popover for Camera, Microphone,
 * and optional gesture/filter toggles. Shared across Landing hero and active calls.
 */
export default function CameraMicSettingsButton({
  menuPlacement = 'bottom',
  mode,
  videoDevices,
  audioDevices,
  speakerDevices = [],
  selectedVideoId,
  selectedAudioId,
  selectedSpeakerId = '',
  onVideoChange,
  onAudioChange,
  onSpeakerChange,
  onMicInteract,
  onMenuOpen,
  onOpenChange,
  isSwitchingDevice = false,
  cameraFallbackLabel = 'Default Camera',
  effectToggles,
  onToggleEffect,
  doubleTapRecord,
  onToggleDoubleTapRecord,
  palmRecord,
  palmRecordStatus = 'idle',
  onTogglePalmRecord,
  buttonSizeClass = 'w-10 h-10',
}: CameraMicSettingsButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const setOpenState = (next: boolean) => {
    setIsOpen(next);
    onOpenChange?.(next);
    if (next) onMenuOpen?.();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        onOpenChange?.(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        onOpenChange?.(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onOpenChange]);

  return (
    <div
      ref={containerRef}
      data-no-swipe="true"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="relative inline-block"
    >
      <button
        type="button"
        onClick={() => setOpenState(!isOpen)}
        aria-label="Camera, mic, and gesture settings"
        aria-expanded={isOpen}
        title="Camera & Mic Settings"
        className={`${buttonSizeClass} rounded-full flex items-center justify-center backdrop-blur-xl border shadow-xl transition-all cursor-pointer active:scale-95 ${
          isOpen
            ? 'bg-white text-black border-white'
            : 'bg-black/60 hover:bg-black/80 text-white border-white/20'
        }`}
      >
        {isSwitchingDevice ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <SlidersHorizontal className="w-4 h-4" />
        )}
      </button>

      {isOpen && (
        <div className={`absolute right-0 ${menuPlacement === 'top' ? 'bottom-12' : 'top-12'} w-[min(18rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain p-3 rounded-2xl bg-neutral-950/95 backdrop-blur-2xl border border-white/15 shadow-2xl text-white space-y-2.5 z-50`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Camera &amp; Mic
            </span>
            <button
              type="button"
              onClick={() => setOpenState(false)}
              aria-label="Close device settings"
              className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {mode === 'video' && (
            <div className="space-y-1">
              <label className="text-[11px] text-neutral-400 font-medium block">Camera</label>
              <div className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors">
                <Camera className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                <select
                  value={selectedVideoId}
                  onChange={(e) => onVideoChange(e.target.value)}
                  disabled={isSwitchingDevice}
                  className="bg-transparent text-white text-xs font-medium outline-none cursor-pointer w-full truncate appearance-none pr-4 disabled:opacity-50"
                  title="Select Camera"
                >
                  {videoDevices.length > 0 ? (
                    videoDevices.map((d, i) => (
                      <option
                        key={d.deviceId || `cam-${i}`}
                        value={d.deviceId}
                        className="bg-neutral-900 text-white text-xs"
                      >
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))
                  ) : (
                    <option value="" className="bg-neutral-900 text-white text-xs">
                      {cameraFallbackLabel}
                    </option>
                  )}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 pointer-events-none shrink-0" />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] text-neutral-400 font-medium block">Microphone</label>
            <div className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors">
              <Mic className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
              <select
                value={selectedAudioId}
                onChange={(e) => onAudioChange(e.target.value)}
                onPointerDown={() => onMicInteract?.()}
                onFocus={() => onMicInteract?.()}
                disabled={isSwitchingDevice}
                className="bg-transparent text-white text-xs font-medium outline-none cursor-pointer w-full truncate appearance-none pr-4 disabled:opacity-50"
                title="Select Microphone"
              >
                {audioDevices.length > 0 ? (
                  audioDevices.map((d, i) => (
                    <option
                      key={d.deviceId || `mic-${i}`}
                      value={d.deviceId}
                      className="bg-neutral-900 text-white text-xs"
                    >
                      {d.label || `Mic ${i + 1}`}
                    </option>
                  ))
                ) : (
                  <option value="" className="bg-neutral-900 text-white text-xs">
                    Default Mic
                  </option>
                )}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 pointer-events-none shrink-0" />
            </div>
          </div>

          {onSpeakerChange && (speakerDevices.length > 1 || speakerDevices.some((d) => Boolean(d.label))) && (
            <div className="space-y-1">
              <label className="text-[11px] text-neutral-400 font-medium block">Speaker</label>
              <div className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors">
                <Volume2 className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                <select
                  value={selectedSpeakerId}
                  onChange={(e) => onSpeakerChange(e.target.value)}
                  onPointerDown={() => onMicInteract?.()}
                  onFocus={() => onMicInteract?.()}
                  disabled={isSwitchingDevice}
                  className="bg-transparent text-white text-xs font-medium outline-none cursor-pointer w-full truncate appearance-none pr-4 disabled:opacity-50"
                  title="Select Speaker / Output"
                >
                  {speakerDevices.map((d, i) => (
                    <option
                      key={d.deviceId || `spk-${i}`}
                      value={d.deviceId}
                      className="bg-neutral-900 text-white text-xs"
                    >
                      {d.label || `Speaker ${i + 1}`}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 pointer-events-none shrink-0" />
              </div>
            </div>
          )}

          {mode === 'video' && effectToggles && onToggleEffect && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
                Effects &amp; Gestures
              </span>
              <div className="space-y-1.5">
                {EFFECT_TOGGLE_OPTIONS.map((item) => {
                  const enabled = effectToggles[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => onToggleEffect(item.key)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white">{item.label}</div>
                        <div className="text-[10px] text-neutral-400 truncate">{item.desc}</div>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          enabled ? 'bg-emerald-500' : 'bg-white/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            enabled ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
                {onToggleDoubleTapRecord && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(doubleTapRecord)}
                    onClick={onToggleDoubleTapRecord}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white">Double-tap Record</div>
                      <div className="text-[10px] text-neutral-400 truncate">Double-tap mirror to record</div>
                    </div>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        doubleTapRecord ? 'bg-emerald-500' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          doubleTapRecord ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                )}
                {onTogglePalmRecord && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(palmRecord)}
                    onClick={onTogglePalmRecord}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white flex items-center gap-1.5">
                        <span>Palm to Record</span>
                        {palmRecordStatus === 'loading' && (
                          <span className="text-[9px] text-neutral-400">(loading…)</span>
                        )}
                        {palmRecordStatus === 'ready' && palmRecord && (
                          <span className="text-[9px] text-emerald-400">(ready)</span>
                        )}
                        {palmRecordStatus === 'error' && (
                          <span className="text-[9px] text-red-400">(failed)</span>
                        )}
                      </div>
                      <div className="text-[10px] text-neutral-400 truncate">Hold open palm → 3-2-1</div>
                    </div>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        palmRecord ? 'bg-emerald-500' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          palmRecord ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          <GearEchoTest
            selectedMicId={selectedAudioId}
            selectedSpeakerId={selectedSpeakerId}
          />
        </div>
      )}
    </div>
  );
}

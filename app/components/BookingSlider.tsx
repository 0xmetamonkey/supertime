'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Mic,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  BOOKING_UNITS,
  BOOKING_UNIT_CONFIGS,
  BookingUnit,
  CreatorBookingRates,
  SliderCallType,
  formatDurationLabel,
  getUnitRate,
  resolveBookingRates,
} from '@/app/lib/bookingSlider';
import { useWallet } from './WalletContext';

export interface BookingSliderSelection {
  unit: BookingUnit;
  duration: number;
  durationLabel: string;
  sessionTitle: string;
  totalPrice: number;
  unitRate: number;
  callType: SliderCallType;
}

interface BookingSliderProps {
  username: string;
  artistName?: string;
  rates?: CreatorBookingRates;
  onBook: (details: BookingSliderSelection) => void;
}

export default function BookingSlider({
  username,
  artistName,
  rates,
  onBook,
}: BookingSliderProps) {
  const { currency, formatCurrency } = useWallet();
  const [activeUnit, setActiveUnit] = useState<BookingUnit>('min');
  const [duration, setDuration] = useState<number>(BOOKING_UNIT_CONFIGS.min.defaultVal);
  const [callType, setCallType] = useState<SliderCallType>('video');

  const resolvedRates = useMemo(() => resolveBookingRates(rates), [rates]);
  const currentConfig = BOOKING_UNIT_CONFIGS[activeUnit];

  const effectiveCallType: SliderCallType = activeUnit === 'min' ? callType : 'video';
  const unitRate = getUnitRate(activeUnit, effectiveCallType, resolvedRates);
  const totalPrice = Math.round(duration * unitRate);
  const durationLabel = formatDurationLabel(activeUnit, duration);
  const sessionTitle =
    activeUnit === 'min'
      ? `${durationLabel} ${effectiveCallType === 'audio' ? 'Audio' : 'Video'} Call`
      : `${durationLabel} (${currentConfig.badge})`;

  const sliderProgress =
    ((duration - currentConfig.min) / (currentConfig.max - currentConfig.min)) * 100;

  const handleUnitChange = (unit: BookingUnit) => {
    setActiveUnit(unit);
    setDuration(BOOKING_UNIT_CONFIGS[unit].defaultVal);
  };

  const handleBookClick = () => {
    onBook({
      unit: activeUnit,
      duration,
      durationLabel,
      sessionTitle,
      totalPrice,
      unitRate,
      callType: effectiveCallType,
    });
  };

  return (
    <div className="w-full bg-surface border border-border rounded-2xl sm:rounded-3xl p-5 sm:p-7 shadow-sm transition-colors">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-5 border-b border-border">
        <div>
          <div className="flex items-center flex-wrap gap-2 mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-widest bg-foreground/10 text-foreground px-2.5 py-0.5 rounded-full">
              Custom Duration
            </span>
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {currentConfig.badge}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
            Book Time with {artistName || `@${username}`}
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Slide to pick your exact duration — from a 15-minute call to a monthly retainer.
          </p>
        </div>

        {activeUnit === 'min' && (
          <div className="flex bg-background border border-border rounded-xl p-1 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setCallType('video')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                callType === 'video'
                  ? 'bg-foreground text-background shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
            <button
              type="button"
              onClick={() => setCallType('audio')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                callType === 'audio'
                  ? 'bg-foreground text-background shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Audio</span>
            </button>
          </div>
        )}
      </div>

      {/* 5-Tier Unit Switcher */}
      <div className="mb-5">
        <div className="grid grid-cols-5 gap-1.5 bg-background border border-border p-1 rounded-2xl">
          {BOOKING_UNITS.map((unitKey) => {
            const conf = BOOKING_UNIT_CONFIGS[unitKey];
            const isSelected = activeUnit === unitKey;
            return (
              <button
                key={unitKey}
                type="button"
                onClick={() => handleUnitChange(unitKey)}
                className={`py-2.5 px-1 rounded-xl text-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-muted hover:text-foreground hover:bg-surface'
                }`}
              >
                <div className="text-xs sm:text-sm font-bold leading-tight">{conf.label}</div>
                <div
                  className={`text-[10px] hidden sm:block font-mono mt-0.5 truncate ${
                    isSelected ? 'text-background/75' : 'text-muted/80'
                  }`}
                >
                  {formatCurrency(getUnitRate(unitKey, effectiveCallType, resolvedRates))}/{conf.shortLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Duration & Slider Box */}
      <div className="bg-background border border-border rounded-2xl p-5 sm:p-6 mb-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-5">
          <div className="flex items-baseline gap-2.5">
            <span className="text-4xl sm:text-5xl font-black tracking-tight text-foreground font-mono">
              {duration}
            </span>
            <span className="text-base sm:text-xl font-bold uppercase tracking-wider text-muted">
              {duration === 1 ? currentConfig.singular : currentConfig.plural}
            </span>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-[11px] text-muted block uppercase tracking-wider font-semibold">
              Total ({formatCurrency(unitRate)} / {currentConfig.shortLabel})
            </span>
            <span className="text-2xl sm:text-3xl font-black text-foreground font-mono">
              {formatCurrency(totalPrice)}
            </span>
            {currency !== 'INR' && (
              <span className="block text-[10px] text-muted font-mono">
                Settled at ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>
        </div>

        {/* Range Slider */}
        <div className="relative mb-4">
          <input
            type="range"
            aria-label={`Select duration in ${currentConfig.plural}`}
            min={currentConfig.min}
            max={currentConfig.max}
            step={currentConfig.step}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-foreground focus:outline-none"
            style={{
              background: `linear-gradient(to right, var(--foreground, #000) 0%, var(--foreground, #000) ${sliderProgress}%, rgba(120, 120, 120, 0.22) ${sliderProgress}%, rgba(120, 120, 120, 0.22) 100%)`,
            }}
          />
          <div className="flex justify-between text-[11px] font-mono text-muted mt-2">
            <span>
              {currentConfig.min} {currentConfig.shortLabel}
            </span>
            <span>
              {currentConfig.max} {currentConfig.shortLabel}
            </span>
          </div>
        </div>

        {/* Quick Select Presets */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-border/60">
          <span className="text-[11px] text-muted font-medium mr-1">Quick:</span>
          {currentConfig.presets.map((preset) => {
            const isCurrent = duration === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setDuration(preset)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-foreground text-background shadow-sm'
                    : 'bg-surface border border-border text-muted hover:text-foreground hover:bg-foreground/5'
                }`}
              >
                {preset} {currentConfig.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Included Perks */}
      <div className="bg-background/60 border border-border/70 rounded-2xl p-4 mb-5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground uppercase tracking-wider mb-2.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>Included</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {currentConfig.perks.map((perk) => (
            <div key={perk} className="flex items-start gap-2 text-xs text-muted leading-snug">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>{perk}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Book CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-muted flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>Instant slot lock & meeting link sent on confirmation</span>
        </div>

        <button
          type="button"
          onClick={handleBookClick}
          className="w-full sm:w-auto px-6 py-3.5 bg-foreground text-background font-semibold text-sm rounded-xl hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 shadow-sm cursor-pointer shrink-0"
        >
          <span>
            Book {durationLabel} · {formatCurrency(totalPrice)}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

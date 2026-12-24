export type BookingUnit = 'min' | 'hr' | 'day' | 'week' | 'month';
export type SliderCallType = 'video' | 'audio';

export interface CreatorBookingRates {
  videoRate?: number | null;
  audioRate?: number | null;
  hourlyRate?: number | null;
  dailyRate?: number | null;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
}

export interface ResolvedBookingRates {
  videoRate: number;
  audioRate: number;
  hourlyRate: number;
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
}

export interface BookingUnitConfig {
  unit: BookingUnit;
  label: string;
  shortLabel: string;
  singular: string;
  plural: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  presets: number[];
  badge: string;
  perks: string[];
}

export const BOOKING_UNITS: BookingUnit[] = ['min', 'hr', 'day', 'week', 'month'];

export const BOOKING_UNIT_CONFIGS: Record<BookingUnit, BookingUnitConfig> = {
  min: {
    unit: 'min',
    label: 'Mins',
    shortLabel: 'min',
    singular: 'Minute',
    plural: 'Minutes',
    min: 15,
    max: 120,
    step: 15,
    defaultVal: 30,
    presets: [15, 30, 45, 60, 90, 120],
    badge: 'Instant & Live',
    perks: [
      '1:1 HD Video or Audio session',
      'Instant confirmation & calendar invite',
      'Dedicated Supertime meeting room link',
    ],
  },
  hr: {
    unit: 'hr',
    label: 'Hours',
    shortLabel: 'hr',
    singular: 'Hour',
    plural: 'Hours',
    min: 1,
    max: 12,
    step: 1,
    defaultVal: 2,
    presets: [1, 2, 3, 4, 6, 8],
    badge: 'Deep Dive Collab',
    perks: [
      'Extended working & feedback session',
      'Direct screen share & live review',
      'Calendar invite & priority room link',
    ],
  },
  day: {
    unit: 'day',
    label: 'Days',
    shortLabel: 'day',
    singular: 'Day',
    plural: 'Days',
    min: 1,
    max: 14,
    step: 1,
    defaultVal: 1,
    presets: [1, 2, 3, 5, 7, 14],
    badge: 'Studio Residency',
    perks: [
      'Full-day creative access & collaboration',
      'Scheduled kickoff session included',
      'Priority async follow-up during booking',
    ],
  },
  week: {
    unit: 'week',
    label: 'Weeks',
    shortLabel: 'wk',
    singular: 'Week',
    plural: 'Weeks',
    min: 1,
    max: 8,
    step: 1,
    defaultVal: 1,
    presets: [1, 2, 3, 4, 6, 8],
    badge: 'Project Sprint',
    perks: [
      'Multi-week creative sprint or mentorship',
      'Scheduled kickoff & checkpoint alignment',
      'Priority feedback throughout the sprint',
    ],
  },
  month: {
    unit: 'month',
    label: 'Months',
    shortLabel: 'mo',
    singular: 'Month',
    plural: 'Months',
    min: 1,
    max: 12,
    step: 1,
    defaultVal: 1,
    presets: [1, 2, 3, 6, 12],
    badge: 'Retainer',
    perks: [
      'Monthly creative partner retainer',
      'Scheduled kickoff call & ongoing access',
      'Priority turnaround & support',
    ],
  },
};

function positiveIntOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Math.round(Number(val));
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

/**
 * Resolve per-tier rates in INR from stored creator settings, filling unset
 * extended tiers with discounted multiples of the creator's video rate.
 */
export function resolveBookingRates(rates: CreatorBookingRates = {}): ResolvedBookingRates {
  const videoRate = positiveIntOrNull(rates.videoRate) ?? 100;
  const audioRate = positiveIntOrNull(rates.audioRate) ?? 50;
  const hourlyRate = positiveIntOrNull(rates.hourlyRate) ?? Math.round(videoRate * 60 * 0.85);
  const dailyRate = positiveIntOrNull(rates.dailyRate) ?? Math.round(hourlyRate * 6 * 0.8);
  const weeklyRate = positiveIntOrNull(rates.weeklyRate) ?? Math.round(dailyRate * 5 * 0.75);
  const monthlyRate = positiveIntOrNull(rates.monthlyRate) ?? Math.round(weeklyRate * 4 * 0.7);

  return {
    videoRate,
    audioRate,
    hourlyRate,
    dailyRate,
    weeklyRate,
    monthlyRate,
  };
}

export function getUnitRate(
  unit: BookingUnit,
  callType: SliderCallType,
  rates: ResolvedBookingRates
): number {
  switch (unit) {
    case 'min':
      return callType === 'audio' ? rates.audioRate : rates.videoRate;
    case 'hr':
      return rates.hourlyRate;
    case 'day':
      return rates.dailyRate;
    case 'week':
      return rates.weeklyRate;
    case 'month':
      return rates.monthlyRate;
  }
}

export function formatDurationLabel(unit: BookingUnit, duration: number): string {
  const cfg = BOOKING_UNIT_CONFIGS[unit];
  return `${duration} ${duration === 1 ? cfg.singular : cfg.plural}`;
}

export interface ComputedSliderBooking {
  unit: BookingUnit;
  duration: number;
  callType: SliderCallType;
  unitRate: number;
  totalPrice: number;
  durationLabel: string;
  sessionTitle: string;
  /** Calendar/meeting slot duration in minutes (capped for multi-day retainers). */
  kickoffMinutes: number;
}

/**
 * Validate and compute server-authoritative pricing & labels for a slider booking.
 */
export function computeSliderBooking(
  input: { unit: unknown; duration: unknown; callType?: unknown },
  ratesInput: CreatorBookingRates = {}
): ComputedSliderBooking | null {
  const unit = String(input.unit) as BookingUnit;
  if (!BOOKING_UNITS.includes(unit)) return null;

  const cfg = BOOKING_UNIT_CONFIGS[unit];
  const duration = Number(input.duration);
  if (!Number.isSafeInteger(duration) || duration < cfg.min || duration > cfg.max) {
    return null;
  }
  if ((duration - cfg.min) % cfg.step !== 0) {
    return null;
  }

  const callType: SliderCallType = unit === 'min' && input.callType === 'audio' ? 'audio' : 'video';
  const resolved = resolveBookingRates(ratesInput);
  const unitRate = getUnitRate(unit, callType, resolved);
  const totalPrice = Math.round(duration * unitRate);
  if (!Number.isSafeInteger(totalPrice) || totalPrice < 1 || totalPrice > 10_000_000) {
    return null;
  }

  const durationLabel = formatDurationLabel(unit, duration);
  const sessionTitle =
    unit === 'min'
      ? `${durationLabel} ${callType === 'audio' ? 'Audio' : 'Video'} Call`
      : `${durationLabel} (${cfg.badge})`;

  const kickoffMinutes =
    unit === 'min' ? duration : unit === 'hr' ? Math.min(duration * 60, 480) : 60;

  return {
    unit,
    duration,
    callType,
    unitRate,
    totalPrice,
    durationLabel,
    sessionTitle,
    kickoffMinutes,
  };
}

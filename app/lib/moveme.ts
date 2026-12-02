export type MoveDirection = 'inward' | 'outward';

export interface MoveMeConfig {
  direction: MoveDirection;
  destination: string;
  note?: string;
  goalAmount?: number;
  raisedAmount?: number;
  supportersCount?: number;
  updatedAt?: number;
}

export interface MoveMeSupporter {
  id: string;
  name: string;
  amount: number;
  message?: string;
  direction: MoveDirection;
  destination: string;
  timestamp: number;
}

export const INWARD_MOVE_PRESETS = [
  'Studio monitors',
  'Analog synth',
  'Acoustic treatment',
  'Silent retreat',
];

export const OUTWARD_MOVE_PRESETS = [
  'Himachal',
  'Goa',
  'Mars',
  'Tokyo residency',
];

export function sanitizeMoveMeInput(
  raw: unknown,
  existing?: Partial<MoveMeConfig> | null
): MoveMeConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;

  const direction: MoveDirection =
    input.direction === 'inward' ? 'inward' : 'outward';

  const destination =
    typeof input.destination === 'string'
      ? input.destination.trim().slice(0, 120)
      : '';

  if (!destination) return null;

  const note =
    typeof input.note === 'string'
      ? input.note.trim().slice(0, 280)
      : '';

  const parsedGoal = Number(input.goalAmount);
  const goalAmount =
    Number.isFinite(parsedGoal) && parsedGoal > 0
      ? Math.round(parsedGoal)
      : 0;

  return {
    direction,
    destination,
    note,
    goalAmount,
    raisedAmount: Number(existing?.raisedAmount) || 0,
    supportersCount: Number(existing?.supportersCount) || 0,
    updatedAt: Date.now(),
  };
}

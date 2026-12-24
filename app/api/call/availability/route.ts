import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';

export interface TimeSlot {
  time: string;
  label: string;
  available: boolean;
  reason?: 'booked' | 'unavailable';
}

const DEFAULT_START_HOUR = 10;
const DEFAULT_END_HOUR = 20;

function formatSlotLabel(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = mStr || '00';
  const isPM = h >= 12;
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${displayH}:${m} ${isPM ? 'PM' : 'AM'}`;
}

function buildHalfHourSlots(startHour: number, endHour: number): string[] {
  const out: string[] = [];
  const safeStart = Math.max(0, Math.min(23, Math.floor(startHour)));
  const safeEnd = Math.max(safeStart + 1, Math.min(24, Math.floor(endHour)));
  for (let h = safeStart; h < safeEnd; h++) {
    out.push(`${String(h).padStart(2, '0')}:00`);
    out.push(`${String(h).padStart(2, '0')}:30`);
  }
  return out;
}

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const username = searchParams.get('username')?.trim().toLowerCase() || '';
  const date = searchParams.get('date')?.trim() || '';

  if (!username || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: 'Valid username and date (YYYY-MM-DD) are required.' },
      { status: 400 }
    );
  }

  try {
    let startHour = DEFAULT_START_HOUR;
    let endHour = DEFAULT_END_HOUR;
    let dayEnabled = true;

    const ownerEmail = process.env.KV_URL
      ? await kv.get<string>(`owner:${username}`)
      : null;

    if (ownerEmail && process.env.KV_URL) {
      const saved = await kv.get<Record<string, unknown>>(`user:${ownerEmail}:availability`);
      if (saved && typeof saved === 'object') {
        const parsedDate = new Date(`${date}T12:00:00`);
        const dayKey = DAY_KEYS[parsedDate.getDay()];
        const dayCfg = saved[dayKey] as { enabled?: boolean; start?: string; end?: string } | undefined;
        if (dayCfg && typeof dayCfg === 'object') {
          if (dayCfg.enabled === false) {
            dayEnabled = false;
          }
          if (typeof dayCfg.start === 'string' && /^\d{1,2}:/.test(dayCfg.start)) {
            startHour = Number(dayCfg.start.split(':')[0]);
          }
          if (typeof dayCfg.end === 'string' && /^\d{1,2}:/.test(dayCfg.end)) {
            endHour = Number(dayCfg.end.split(':')[0]);
          }
        }
      }
    }

    const candidateTimes = dayEnabled ? buildHalfHourSlots(startHour, endHour) : [];

    // Single batched MGET for all locks on that date
    let locks: Array<unknown> = [];
    if (process.env.KV_URL && candidateTimes.length > 0) {
      const lockKeys = candidateTimes.map((t) => `booking_lock:${username}:${date}:${t}`);
      locks = (await kv.mget<unknown[]>(...lockKeys)) || [];
    }

    const slots: TimeSlot[] = candidateTimes.map((time, idx) => {
      const isBooked = Boolean(locks[idx]);
      return {
        time,
        label: formatSlotLabel(time),
        available: !isBooked,
        ...(isBooked ? { reason: 'booked' as const } : {}),
      };
    });

    return NextResponse.json({
      username,
      date,
      dayEnabled,
      startHour,
      endHour,
      bookedCount: slots.filter((s) => !s.available).length,
      slots,
    });
  } catch (error) {
    console.error('[Availability API] Error:', error);
    return NextResponse.json({ error: 'Failed to load availability' }, { status: 500 });
  }
}

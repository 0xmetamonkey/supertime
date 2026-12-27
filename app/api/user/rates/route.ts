import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { resolveBookingRates } from '@/app/lib/bookingSlider';

export async function GET(req: NextRequest) {
  const username = req.nextUrl.searchParams.get('username');
  if (!username) return NextResponse.json({ error: 'Missing username' }, { status: 400 });

  try {
    if (!process.env.KV_URL) {
      // Mock rates for local dev without KV
      return NextResponse.json({
        ...resolveBookingRates(),
        dmPolicy: 'paid',
        dmRate: 10,
      });
    }

    const ownerEmail = await kv.get(`owner:${username.toLowerCase()}`);
    if (!ownerEmail) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const [vRate, aRate, hRate, dRate, wRate, mRate, dmPolicy, dmRate] = await kv.mget<
      [number | null, number | null, number | null, number | null, number | null, number | null, string | null, number | null]
    >(
      `user:${ownerEmail}:rate:video`,
      `user:${ownerEmail}:rate:audio`,
      `user:${ownerEmail}:rate:hourly`,
      `user:${ownerEmail}:rate:daily`,
      `user:${ownerEmail}:rate:weekly`,
      `user:${ownerEmail}:rate:monthly`,
      `user:${ownerEmail}:dmPolicy`,
      `user:${ownerEmail}:dmRate`
    );

    return NextResponse.json({
      ...resolveBookingRates({
        videoRate: vRate,
        audioRate: aRate,
        hourlyRate: hRate,
        dailyRate: dRate,
        weeklyRate: wRate,
        monthlyRate: mRate,
      }),
      dmPolicy: dmPolicy === 'free' ? 'free' : 'paid',
      dmRate: typeof dmRate === 'number' && dmRate >= 1 ? Math.round(dmRate) : 10,
    });
  } catch (error) {
    console.error("Rates API Error:", error);
    return NextResponse.json({ error: 'Failed to fetch rates' }, { status: 500 });
  }
}

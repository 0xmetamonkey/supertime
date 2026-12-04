import { NextRequest, NextResponse } from 'next/server';
import { verifyNorpoSignature, getNorpoConfig } from '@/app/lib/norpo';
import { kv } from '@vercel/kv';
import { trackPlatformEvent } from '@/app/lib/analytics';

export const runtime = 'nodejs';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const config = getNorpoConfig();
  if (!config) {
    return NextResponse.json({ error: 'NORPO_API_KEY not configured' }, { status: 500 });
  }

  const signature = req.headers.get('Norpo-Signature') || '';
  const callbackSecret = req.headers.get('X-Norpo-Callback-Secret') || config.webhookSecret || '';

  const body = await req.text();

  if (!verifyNorpoSignature(body, signature, callbackSecret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { event: eventType, data } = event;

  // Idempotency: skip if we already processed this event id
  const eventId = event.id;
  if (eventId) {
    const exists = await kv.get(`norpo_event:${eventId}`);
    if (exists) {
      return NextResponse.json({ ok: true });
    }
    await kv.set(`norpo_event:${eventId}`, '1', { ex: 86400 * 7 }); // 7 days TTL
  }

  // Handle the event
  if (eventType === 'payment.paid' || eventType === 'payment.settled' || eventType === 'order.paid') {
    const { reference, amount, status } = data;

    // Store the payment record in KV
    await kv.set(`norpo_payment:${reference}`, {
      status,
      amount,
      currency: data.currency,
      coin: data.coin,
      amountReceived: data.amountReceived,
      txHash: data.txHash,
      createdAt: Date.now(),
    });

    // TODO: Fulfill the order here — grant access, create booking, etc.
    // Match by `reference` to your internal order/booking.
    console.log(`[Norpo callback] ${eventType}: reference=${reference} amount=${amount} status=${status}`);

    void trackPlatformEvent({
      type: 'payment_norpo',
      path: '/checkout',
      amount: Number(amount) || 0,
      label: `${data.coin || 'Crypto'} (${reference})`,
    });
  }

  return NextResponse.json({ ok: true });
}

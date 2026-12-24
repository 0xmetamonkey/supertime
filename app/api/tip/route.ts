import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { kv } from '@/app/lib/kv';
import { tipRatelimit, checkRateLimitStrict } from '@/app/lib/ratelimit';
import { getPublicKeyId } from '@/app/lib/razorpay';
import { recordCreatedOrder } from '@/app/lib/paymentFulfilment';

// A tip is freely choosable, but not freely unlimited: without a ceiling a single
// scripted run could open Razorpay orders for arbitrary amounts against our
// merchant account. ₹50,000 is far past anything a fan would tip by hand.
const MAX_TIP_INR = 50000;
const ALLOWED_CURRENCIES = ['INR'];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null as Record<string, unknown> | null);
    if (!body) {
      return NextResponse.json({ success: false, error: 'INVALID_PAYLOAD' }, { status: 400 });
    }
    const { creatorUsername, amount, currency = 'INR', tipperName } = body as {
      creatorUsername?: string; amount?: number; currency?: string; tipperName?: string;
    };

    if (!creatorUsername || !amount || amount < 1) {
      return NextResponse.json({ success: false, error: 'INVALID_PAYLOAD' }, { status: 400 });
    }
    if (!Number.isSafeInteger(amount) || amount > MAX_TIP_INR) {
      return NextResponse.json({ success: false, error: 'INVALID_AMOUNT' }, { status: 400 });
    }
    // Only INR is enabled on this merchant account; a foreign code here makes
    // Razorpay reject the order and the buyer sees a confusing failure.
    if (!ALLOWED_CURRENCIES.includes(String(currency))) {
      return NextResponse.json({ success: false, error: 'UNSUPPORTED_CURRENCY' }, { status: 400 });
    }

    const identifier = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous';
    if (!(await checkRateLimitStrict(tipRatelimit, identifier))) {
      return NextResponse.json({ success: false, error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    // Verify creator exists
    const creatorEmail = await kv.get<string>(`owner:${String(creatorUsername).toLowerCase()}`);
    if (!creatorEmail) {
      return NextResponse.json({ success: false, error: 'CREATOR_NOT_FOUND' }, { status: 404 });
    }

    const keyId = getPublicKeyId();
    if (!keyId || !process.env.RAZORPAY_KEY_SECRET) {
      return NextResponse.json({ success: false, error: 'PAYMENTS_UNAVAILABLE' }, { status: 503 });
    }

    const instance = new Razorpay({ key_id: keyId, key_secret: process.env.RAZORPAY_KEY_SECRET });

    const username = String(creatorUsername).toLowerCase();
    const notes = {
      creatorUsername: username,
      // Attribution stays self-declared (tips are for guests), but capped so the
      // ledger and receipts cannot carry an arbitrary payload.
      tipperName: String(tipperName || 'Anonymous').trim().slice(0, 60) || 'Anonymous',
      creatorEmail,
      type: 'tip',
    };

    const order = await instance.orders.create({
      amount: amount * 100, // paise
      currency: 'INR',
      receipt: `tip_${Date.now()}`,
      notes,
    });

    await recordCreatedOrder({
      orderId: order.id,
      amountRupees: amount,
      currency: 'INR',
      type: 'tip',
      notes,
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      key: getPublicKeyId(),
    });
  } catch (error: unknown) {
    // Logged in full, never echoed: provider error bodies are not buyer-facing text.
    console.error('Tip Initiate Error:', error);
    return NextResponse.json({ success: false, error: 'TIP_UNAVAILABLE' }, { status: 500 });
  }
}

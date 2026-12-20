import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import {
  hasWebhookSecret,
  verifyWebhookSignature,
  loadCapturedOrder,
  grantPlanForCapturedPayment,
  recordCreatedOrder,
  markOrderFailed,
} from '@/app/lib/paymentFulfilment';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Razorpay webhook — the server-side copy of the truth about a payment.
 *
 * Without this endpoint, fulfilment depends entirely on the buyer's browser
 * calling verify after checkout returns. Pay, then close the tab, and the money
 * is captured while the plan is never granted and we have no record it happened.
 *
 * Setup (one time, in the Razorpay dashboard → Webhooks):
 *   URL:      https://supertime.wtf/api/payment/webhook
 *   Secret:   any long random string, also set as RAZORPAY_WEBHOOK_SECRET
 *   Events:   payment.captured, order.paid, payment.failed
 *
 * The body is treated only as a pointer to ids. Amount, notes and capture status
 * are re-fetched from Razorpay, so a forged or replayed payload cannot credit
 * anything — and a bad signature is rejected before we read a field.
 */

interface WebhookPayload {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; status?: string } };
    order?: { entity?: { id?: string } };
  };
}

async function noteUnclaimed(paymentId: string, orderId: string, type: string, amountRupees: number) {
  if (!process.env.KV_URL) return;
  try {
    // Anything captured that our own client path did not already claim is a
    // support ticket waiting to be noticed, so keep it in a short list.
    const key = 'pay:unclaimed:list';
    const existing = (await kv.get<Array<Record<string, unknown>>>(key)) || [];
    if (existing.some((row) => row.paymentId === paymentId)) return;
    await kv.set(
      key,
      [{ paymentId, orderId, type, amountRupees, seenAt: Date.now() }, ...existing].slice(0, 200),
      { ex: 60 * 60 * 24 * 90 }
    );
  } catch (error) {
    console.error('[Webhook] unclaimed ledger write failed', error);
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature');

  if (!hasWebhookSecret()) {
    // Configured wrong, not under attack — say so loudly rather than silently
    // dropping captured payments.
    console.error('[Webhook] RAZORPAY_WEBHOOK_SECRET is not set; refusing to trust payloads');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });
  }

  if (!verifyWebhookSignature(rawBody, signature)) {
    console.warn('[Webhook] rejected: signature mismatch');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  let event: WebhookPayload;
  try {
    event = JSON.parse(rawBody) as WebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Malformed body' }, { status: 400 });
  }

  const eventName = event.event || '';
  const paymentEntity = event.payload?.payment?.entity;
  const paymentId = paymentEntity?.id || '';
  const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id || '';

  try {
    if (eventName === 'payment.failed') {
      console.warn('[Webhook] payment failed', { paymentId, orderId });
      if (orderId) await markOrderFailed(orderId, 'payment_failed');
      return NextResponse.json({ received: true });
    }

    if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
      // Acknowledge everything else so Razorpay stops retrying it at us.
      return NextResponse.json({ received: true, ignored: eventName });
    }

    // Re-read from Razorpay instead of trusting the payload.
    const captured = await loadCapturedOrder(orderId, paymentId);
    if (!captured) {
      console.error('[Webhook] captured event did not resolve to a captured order', { paymentId, orderId });
      return NextResponse.json({ received: true, ignored: 'unresolved' });
    }

    const notes = captured.order.notes || {};
    const type = notes.type || 'unknown';

    if (type === 'account_plan' && notes.email) {
      const result = await grantPlanForCapturedPayment({
        buyerEmail: notes.email,
        paymentId: captured.paymentId,
        order: captured.order,
      });
      if (result.status === 'granted') {
        console.log('[Webhook] plan granted server-side', {
          paymentId: captured.paymentId,
          plan: result.plan,
          amount: result.amountInRupees,
        });
      }
      // 'duplicate' means the browser path already did it — exactly what we want.
      if (result.status === 'rejected' && result.reason !== 'grant_failed_retryable') {
        await markOrderFailed(orderId, result.reason);
      }
      return NextResponse.json({ received: true, type, status: result.status });
    }

    // Tips, products, subscriptions and Move Me support are still fulfilled by the
    // client verify path. Record them here so a captured-but-unclaimed payment is
    // visible to support instead of invisible.
    await recordCreatedOrder({
      orderId,
      amountRupees: captured.amountRupees,
      currency: 'INR',
      type,
      notes,
    });
    const alreadyClaimed = process.env.KV_URL
      ? Boolean(await kv.get(`payment:processed:${captured.paymentId}`))
      : true;
    if (!alreadyClaimed) {
      await noteUnclaimed(captured.paymentId, orderId, type, captured.amountRupees);
    }

    return NextResponse.json({ received: true, type, tracked: true });
  } catch (error) {
    console.error('[Webhook Error]', error);
    // 500 asks Razorpay to retry, which is the correct behaviour for a transient
    // KV or Razorpay hiccup — the event is not lost.
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

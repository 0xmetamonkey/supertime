import { NextRequest, NextResponse } from 'next/server';
import { currentUser, auth } from '@clerk/nextjs/server';
import { getRazorpayInstance, getPublicKeyId, verifyRazorpayPayment } from '@/app/lib/razorpay';
import { paymentRatelimit, checkRateLimitStrict } from '@/app/lib/ratelimit';
import { getPlanOption, isAccountPlan, isBillingCycle } from '@/app/lib/plans';
import { getPlanStatus } from '@/app/lib/quotas';
import {
  grantPlanForCapturedPayment,
  recordCreatedOrder,
  markOrderFailed,
} from '@/app/lib/paymentFulfilment';

async function resolveEmail(): Promise<string | null> {
  try {
    const { sessionClaims } = await auth();
    const fromClaims = (sessionClaims as { email?: string } | null)?.email;
    if (fromClaims) return fromClaims.toLowerCase();
    const user = await currentUser();
    const fromUser = user?.emailAddresses?.[0]?.emailAddress;
    return fromUser ? fromUser.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Read the signed-in account's current plan — handy for support and self-checks. */
export async function GET() {
  const email = await resolveEmail();
  if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(await getPlanStatus(email));
}

export async function POST(req: NextRequest) {
  try {
    const email = await resolveEmail();
    if (!email) {
      return NextResponse.json({ error: 'Please sign in to upgrade your plan.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null as Record<string, unknown> | null);
    const action = (body as { action?: string } | null)?.action;

    // ─── VERIFY ───
    if (action === 'verify') {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = (body || {}) as Record<string, string>;

      // Signature + payment/order binding confirmed against Razorpay.
      const { order } = await verifyRazorpayPayment(
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
      );

      // SECURITY: the plan must land on the account that opened the checkout,
      // not whichever session happens to be active when verify is called.
      const notes: Record<string, string> = (order as { notes?: Record<string, string> }).notes || {};
      if (notes.email && notes.email.toLowerCase() !== email) {
        return NextResponse.json({ error: 'Order belongs to a different account' }, { status: 403 });
      }

      // Plan, price and idempotency are all handled in one shared place, because
      // the webhook fulfils the same order and the two must never disagree.
      const result = await grantPlanForCapturedPayment({
        buyerEmail: email,
        paymentId: razorpay_payment_id,
        order: order as { id: string; amount: number; notes?: Record<string, string> },
      });

      if (result.status === 'duplicate') {
        return NextResponse.json({ error: 'Payment already processed' }, { status: 409 });
      }
      if (result.status === 'rejected') {
        console.error('[Plan Verify Rejected]', razorpay_payment_id, result.reason);
        if (result.reason === 'grant_failed_retryable') {
          return NextResponse.json(
            { error: 'Payment captured but the plan could not be applied. Please retry once, then contact support with the payment ID.' },
            { status: 500 }
          );
        }
        await markOrderFailed(razorpay_order_id, result.reason);
        return NextResponse.json({ error: 'Order does not match a purchasable plan' }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        plan: result.plan,
        cycle: result.cycle,
        expiresAt: result.expiresAt,
        amountInr: result.amountInRupees,
      });
    }

    // ─── CREATE ORDER ───
    const { plan, cycle } = (body || {}) as Record<string, unknown>;
    if (!isAccountPlan(plan) || !isBillingCycle(cycle)) {
      return NextResponse.json({ error: 'Invalid plan or billing cycle' }, { status: 400 });
    }
    const option = getPlanOption(plan, cycle)!;

    const identifier = req.headers.get('x-forwarded-for') || email;
    if (!(await checkRateLimitStrict(paymentRatelimit, identifier))) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    const instance = getRazorpayInstance();
    const notes = {
      type: 'account_plan',
      plan: option.plan,
      cycle: option.cycle,
      email,
    };
    const order = await instance.orders.create({
      amount: option.amount * 100, // Razorpay works in paise
      currency: 'INR',
      receipt: `plan_${option.plan}_${option.cycle}_${Date.now()}`,
      notes,
    });

    // Write our own record before handing the id to a browser: this is what makes
    // an unpaid-vs-paid reconciliation possible later.
    await recordCreatedOrder({
      orderId: order.id,
      amountRupees: option.amount,
      currency: 'INR',
      type: 'account_plan',
      notes,
    });

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getPublicKeyId(),
      plan: option.plan,
      cycle: option.cycle,
      days: option.days,
      amountInr: option.amount,
    });
  } catch (error: unknown) {
    console.error('[Plan Payment Error]', error);
    // Razorpay failures can carry provider detail we should not echo to a
    // browser, and the raw SDK error is never useful to a buyer.
    return NextResponse.json({ error: 'Payment service is unavailable. Please try again.' }, { status: 500 });
  }
}

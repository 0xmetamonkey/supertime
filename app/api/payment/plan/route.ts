import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { currentUser, auth } from '@clerk/nextjs/server';
import { getRazorpayInstance, getPublicKeyId, verifyRazorpayPayment } from '@/app/lib/razorpay';
import { paymentRatelimit, checkRateLimit } from '@/app/lib/ratelimit';
import { getPlanOption, isAccountPlan, isBillingCycle } from '@/app/lib/plans';
import { getPlanStatus, setUserPlan } from '@/app/lib/quotas';
import { trackPlatformEvent } from '@/app/lib/analytics';

interface PlanSale {
  id: string;
  plan: string;
  cycle: string;
  amount: number;
  expiresAt: number;
  timestamp: number;
}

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

      // SECURITY: plan and price come from the server-created order notes only.
      const notes: Record<string, string> = (order as { notes?: Record<string, string> }).notes || {};
      if (notes.type !== 'account_plan') {
        return NextResponse.json({ error: 'Order type mismatch' }, { status: 400 });
      }
      const option = getPlanOption(notes.plan, notes.cycle);
      const paidRupees = Math.floor(Number(order.amount) / 100);
      if (!option || paidRupees < option.amount) {
        return NextResponse.json({ error: 'Order does not match plan price' }, { status: 400 });
      }
      // SECURITY: the plan must land on the account that opened the checkout,
      // not whichever session happens to be active when verify is called.
      if (notes.email && notes.email !== email) {
        return NextResponse.json({ error: 'Order belongs to a different account' }, { status: 403 });
      }

      // Atomic idempotency claim — one payment grants the plan once.
      const idempotencyKey = `payment:processed:${razorpay_payment_id}`;
      const claimed = await kv.set(idempotencyKey, `plan:${email}`, {
        nx: true,
        ex: 31536000,
      });
      if (claimed === null) {
        return NextResponse.json({ error: 'Payment already processed' }, { status: 409 });
      }

      try {
        // Renewing before expiry stacks the new days onto the remaining time.
        const current = await getPlanStatus(email);
        const base = current.expiresAt && current.expiresAt > Date.now() ? current.expiresAt : Date.now();
        const expiresAt = base + option.days * 24 * 60 * 60 * 1000;

        await setUserPlan(email, option.plan, { until: expiresAt });

        // Platform revenue from plan sales is tracked separately from creator
        // commissions so economics-style totals stay honest.
        await kv.incrby('platform:revenue:plans', paidRupees);
        const sales = (await kv.get<PlanSale[]>(`plan_sales:${email}`)) || [];
        sales.unshift({
          id: razorpay_payment_id,
          plan: option.plan,
          cycle: option.cycle,
          amount: paidRupees,
          expiresAt,
          timestamp: Date.now(),
        });
        await kv.set(`plan_sales:${email}`, sales.slice(0, 50), { ex: 31536000 * 2 });

        void trackPlatformEvent({
          type: 'plan_upgraded',
          path: '/pricing',
          actorEmail: email,
          amount: paidRupees,
          label: `${option.plan} (${option.cycle})`,
        });

        return NextResponse.json({
          success: true,
          plan: option.plan,
          cycle: option.cycle,
          expiresAt,
          amountInr: paidRupees,
        });
      } catch (grantError) {
        // Release the claim so the buyer's retry can still be fulfilled —
        // otherwise a transient KV error means "paid but got nothing".
        console.error('[Plan Grant Error]', grantError);
        await kv.del(idempotencyKey).catch(() => {});
        return NextResponse.json(
          { error: 'Payment captured but the plan could not be applied. Please retry once, then contact support with the payment ID.' },
          { status: 500 }
        );
      }
    }

    // ─── CREATE ORDER ───
    const { plan, cycle } = (body || {}) as Record<string, unknown>;
    if (!isAccountPlan(plan) || !isBillingCycle(cycle)) {
      return NextResponse.json({ error: 'Invalid plan or billing cycle' }, { status: 400 });
    }
    const option = getPlanOption(plan, cycle)!;

    const identifier = req.headers.get('x-forwarded-for') || email;
    if (!(await checkRateLimit(paymentRatelimit, identifier))) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    const instance = getRazorpayInstance();
    const order = await instance.orders.create({
      amount: option.amount * 100, // Razorpay works in paise
      currency: 'INR',
      receipt: `plan_${option.plan}_${option.cycle}_${Date.now()}`,
      notes: {
        type: 'account_plan',
        plan: option.plan,
        cycle: option.cycle,
        email,
      },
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
    // Razorpay SDK errors embed the request config (key id + secret), so the raw
    // message must never reach the browser.
    return NextResponse.json({ error: 'Payment service is unavailable. Please try again.' }, { status: 500 });
  }
}

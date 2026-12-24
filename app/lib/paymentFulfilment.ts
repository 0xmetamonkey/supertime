import { kv } from '@/app/lib/kv';
import crypto from 'crypto';
import { getRazorpayInstance } from './razorpay';
import { getPlanOption, type AccountPlan, type BillingCycle } from './plans';
import { getPlanStatus, setUserPlan } from './quotas';
import { trackPlatformEvent } from './analytics';

/**
 * One place that turns "Razorpay says this payment captured" into "the account
 * got what they paid for".
 *
 * Before this existed, fulfilment only happened when the buyer's own browser
 * called /api/payment/plan with action=verify. A buyer who paid and then closed
 * the tab left their money captured and their plan ungranted, with no record on
 * our side that the payment ever existed. Both the browser path and the new
 * webhook path go through here, so they cannot drift.
 */

interface PlanSale {
  id: string;
  plan: AccountPlan;
  cycle: BillingCycle;
  amount: number;
  expiresAt: number;
  timestamp: number;
}

/** TTL for our own record of an order we created. 90 days covers any dispute window. */
const ORDER_LEDGER_TTL_SECONDS = 60 * 60 * 24 * 90;

/**
 * Every order we create is written down first. This is what makes the money
 * endpoints auditable: /reconcile can list orders we opened, see which ones
 * Razorpay says were paid, and tell us about any payment we never saw.
 */
export async function recordCreatedOrder(params: {
  orderId: string;
  amountRupees: number;
  currency: string;
  type: string;
  notes: Record<string, string>;
}): Promise<void> {
  if (!process.env.KV_URL) return;
  try {
    await kv.set(`pay:order:${params.orderId}`, {
      id: params.orderId,
      amountRupees: params.amountRupees,
      currency: params.currency,
      type: params.type,
      notes: params.notes,
      createdAt: Date.now(),
      fulfilled: false,
    }, { ex: ORDER_LEDGER_TTL_SECONDS });
  } catch (error) {
    // Never fail a checkout because our own bookkeeping is unhappy — the payment
    // still gets verified and granted. Just make a lot of noise about it.
    console.error('[Payment Ledger] failed to record order', params.orderId, error);
  }
}

/**
 * Marks the order as fulfilled (or notes the reason it could not be). Missing
 * ledger entries are tolerated: orders created before this shipped, or during a
 * KV outage, must still be grantable.
 */
export async function markOrderFulfilled(orderId: string, paymentId: string, note?: string): Promise<void> {
  if (!process.env.KV_URL) return;
  try {
    const entry = await kv.get<Record<string, unknown>>(`pay:order:${orderId}`);
    await kv.set(`pay:order:${orderId}`, {
      ...(entry || { id: orderId }),
      fulfilled: true,
      paymentId,
      fulfilledAt: Date.now(),
      ...(note ? { note } : {}),
    }, { ex: ORDER_LEDGER_TTL_SECONDS });
  } catch (error) {
    console.error('[Payment Ledger] failed to mark fulfilled', orderId, error);
  }
}

export async function markOrderFailed(orderId: string, reason: string): Promise<void> {
  await markOrderFulfilled(orderId, '', `unfulfilled: ${reason}`);
}

export function hasWebhookSecret(): boolean {
  return Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
}

/**
 * Razorpay signs the *raw* request body with the webhook secret. Must be handed
 * the exact bytes received, before any JSON round-trip.
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface CapturedOrder {
  order: { id: string; amount: number; notes?: Record<string, string> };
  paymentId: string;
  amountRupees: number;
}

/**
 * Trusts nothing from the caller beyond the ids: re-fetches the payment and the
 * order from Razorpay and requires the capture binding, exactly like the
 * browser-side verify path. A webhook body is only ever a pointer.
 */
export async function loadCapturedOrder(orderId: string, paymentId: string): Promise<CapturedOrder | null> {
  if (!orderId || !paymentId) return null;
  const instance = getRazorpayInstance();

  const payment = await instance.payments.fetch(paymentId);
  if (!payment || payment.order_id !== orderId) return null;
  if (payment.status !== 'captured') return null;

  const order = await instance.orders.fetch(orderId);
  if (!order || order.id !== orderId) return null;

  return {
    order: order as CapturedOrder['order'],
    paymentId,
    amountRupees: Math.floor(Number(order.amount) / 100),
  };
}

export type PlanGrantOutcome =
  | { status: 'granted'; plan: AccountPlan; cycle: BillingCycle; expiresAt: number; amountInRupees: number }
  | { status: 'duplicate' }
  | { status: 'rejected'; reason: string };

/**
 * Grants (or stacks) a paid account plan for a captured order. Idempotent on the
 * payment id, so the browser path and the webhook racing each other still results
 * in exactly one grant.
 */
export async function grantPlanForCapturedPayment(params: {
  buyerEmail: string;
  paymentId: string;
  order: CapturedOrder['order'];
}): Promise<PlanGrantOutcome> {
  const email = params.buyerEmail.trim().toLowerCase();
  if (!email) return { status: 'rejected', reason: 'no_account_on_order' };

  const notes = params.order.notes || {};
  if (notes.type !== 'account_plan') return { status: 'rejected', reason: 'order_type_mismatch' };

  const option = getPlanOption(notes.plan, notes.cycle);
  const paidRupees = Math.floor(Number(params.order.amount) / 100);
  if (!option || paidRupees < option.amount) {
    return { status: 'rejected', reason: 'order_does_not_match_plan_price' };
  }

  // Atomic claim — one payment grants the plan once, whoever gets here first.
  const idempotencyKey = `payment:processed:${params.paymentId}`;
  const claimed = await kv.set(idempotencyKey, `plan:${email}`, { nx: true, ex: 31536000 });
  if (claimed === null) return { status: 'duplicate' };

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
      id: params.paymentId,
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

    await markOrderFulfilled(params.order.id, params.paymentId);

    return { status: 'granted', plan: option.plan, cycle: option.cycle, expiresAt, amountInRupees: paidRupees };
  } catch (grantError) {
    // Release the claim so a retry (browser or webhook redelivery) can still
    // fulfil it — otherwise a transient KV error means "paid but got nothing".
    console.error('[Plan Grant Error]', grantError);
    await kv.del(idempotencyKey).catch(() => {});
    return { status: 'rejected', reason: 'grant_failed_retryable' };
  }
}

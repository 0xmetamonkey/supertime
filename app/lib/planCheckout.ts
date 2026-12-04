'use client';

import { PLAN_NAMES, formatPlanPrice, type AccountPlan, type BillingCycle } from './plans';

export type PlanCheckoutResult =
  | { status: 'paid'; plan: AccountPlan; cycle: BillingCycle; expiresAt: number | null }
  | { status: 'cancelled' }
  | { status: 'failed'; error: string };

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** Shared success copy so the three upgrade entry points stay consistent. */
export function planSuccessMessage(res: Extract<PlanCheckoutResult, { status: 'paid' }>) {
  const price = formatPlanPrice(res.plan, res.cycle);
  const until = res.expiresAt
    ? new Date(res.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : null;
  return {
    title: `You're on ${PLAN_NAMES[res.plan]} 🎉`,
    message: until
      ? `Your ${price} pass is active until ${until}. Renew any time from Upgrade.`
      : `Your ${price} pass is now active.`,
  };
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Runs the whole Pro upgrade purchase: create order -> open Razorpay -> verify
 * server-side. Resolves once the flow ends; never throws.
 */
export async function startPlanUpgrade(params: {
  plan: AccountPlan;
  cycle: BillingCycle;
  prefill?: { email?: string; name?: string };
}): Promise<PlanCheckoutResult> {
  const { plan, cycle, prefill } = params;

  const scriptLoaded = await loadRazorpayScript();
  if (!scriptLoaded) {
    return {
      status: 'failed',
      error: 'Could not reach Razorpay. Check your connection or disable any ad blocker, then try again.',
    };
  }

  let created: {
    orderId?: string;
    amount?: number;
    currency?: string;
    keyId?: string;
    error?: string;
  };
  try {
    const res = await fetch('/api/payment/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'initiate', plan, cycle }),
    });
    created = await res.json();
  } catch {
    return { status: 'failed', error: 'Could not start the payment. Please try again.' };
  }
  if (!created?.orderId) {
    return { status: 'failed', error: created?.error || 'Could not create the payment order.' };
  }

  const price = formatPlanPrice(plan, cycle);

  return new Promise<PlanCheckoutResult>((resolve) => {
    let settled = false;
    const finish = (result: PlanCheckoutResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const options = {
      key: created.keyId,
      amount: created.amount,
      currency: created.currency || 'INR',
      order_id: created.orderId,
      name: 'Supertime',
      description: `${PLAN_NAMES[plan]} · ${price}`,
      prefill: {
        email: prefill?.email || '',
        name: prefill?.name || '',
      },
      theme: { color: '#000000' },
      modal: {
        ondismiss: () => finish({ status: 'cancelled' }),
      },
      handler: async (response: RazorpayResponse) => {
        try {
          const verifyRes = await fetch('/api/payment/plan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'verify',
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const data = await verifyRes.json();
          if (data?.success) {
            finish({
              status: 'paid',
              plan: data.plan ?? plan,
              cycle: data.cycle ?? cycle,
              expiresAt: Number(data.expiresAt) > 0 ? Number(data.expiresAt) : null,
            });
          } else {
            finish({
              status: 'failed',
              error: data?.error || 'Payment could not be verified. If money was deducted it will be refunded automatically.',
            });
          }
        } catch {
          finish({
            status: 'failed',
            error: 'Payment succeeded but verification failed. Please contact support with the payment ID.',
          });
        }
      },
    };

    const RazorpayCtor = (window as unknown as { Razorpay: new (opts: unknown) => {
      on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
      open: () => void;
    } }).Razorpay;

    if (!RazorpayCtor) {
      finish({ status: 'failed', error: 'Razorpay checkout is unavailable right now. Please retry.' });
      return;
    }

    const checkout = new RazorpayCtor(options);
    checkout.on('payment.failed', (res) => {
      finish({ status: 'failed', error: res?.error?.description || 'Payment failed. No money was captured.' });
    });
    checkout.open();
  });
}

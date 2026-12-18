'use client';

export type WalletTopUpResult =
  | { status: 'paid'; amountInr: number; newCreditsAdded: number }
  | { status: 'cancelled' }
  | { status: 'failed'; error: string };

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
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
 * Shared Razorpay wallet top-up flow:
 * create order -> open Razorpay modal -> verify payment server-side.
 * Broadcasts 'supertime:wallet-updated' on success.
 */
export async function startWalletTopUp(params: {
  amountInr: number;
  prefill?: { email?: string; name?: string };
}): Promise<WalletTopUpResult> {
  const { amountInr, prefill } = params;

  if (!Number.isFinite(amountInr) || amountInr < 1) {
    return { status: 'failed', error: 'Invalid top-up amount.' };
  }

  const loaded = await loadRazorpayScript();
  if (!loaded) {
    return {
      status: 'failed',
      error: 'Could not load Razorpay. Check your connection or disable any ad blocker.',
    };
  }

  let orderData: {
    orderId?: string;
    amount?: number;
    currency?: string;
    keyId?: string;
    error?: string;
  };

  try {
    const res = await fetch('/api/payment/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountInr }),
    });
    orderData = await res.json();
  } catch {
    return { status: 'failed', error: 'Could not reach payment server.' };
  }

  if (!orderData?.orderId) {
    return { status: 'failed', error: orderData?.error || 'Could not create payment order.' };
  }

  return new Promise<WalletTopUpResult>((resolve) => {
    let settled = false;
    const finish = (result: WalletTopUpResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const options = {
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency || 'INR',
      name: 'Supertime',
      description: `Add ${amountInr} Credits (₹${amountInr})`,
      order_id: orderData.orderId,
      prefill: {
        email: prefill?.email || '',
        name: prefill?.name || '',
      },
      theme: { color: '#111111' },
      modal: {
        ondismiss: () => finish({ status: 'cancelled' }),
      },
      handler: async (response: RazorpayResponse) => {
        try {
          const verifyRes = await fetch('/api/payment/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyData?.success) {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event('supertime:wallet-updated'));
            }
            finish({
              status: 'paid',
              amountInr,
              newCreditsAdded: Number(verifyData.newBalance ?? amountInr),
            });
          } else {
            finish({
              status: 'failed',
              error: verifyData?.error || 'Payment verification failed.',
            });
          }
        } catch {
          finish({ status: 'failed', error: 'Payment failed during verification.' });
        }
      },
    };

    try {
      const RazorpayCtor = (window as unknown as {
        Razorpay: new (opts: Record<string, unknown>) => {
          on: (ev: string, cb: (res: { error?: { description?: string } }) => void) => void;
          open: () => void;
        };
      }).Razorpay;
      const rzp = new RazorpayCtor(options);
      rzp.on('payment.failed', (res) => {
        finish({
          status: 'failed',
          error: res?.error?.description || 'Transaction failed.',
        });
      });
      rzp.open();
    } catch {
      finish({ status: 'failed', error: 'Unable to open Razorpay checkout.' });
    }
  });
}

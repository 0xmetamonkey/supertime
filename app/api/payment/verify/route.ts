import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser, auth } from "@clerk/nextjs/server";
import { verifyRazorpayPayment } from '@/app/lib/razorpay';
import { markOrderFulfilled } from '@/app/lib/paymentFulfilment';
import { trackPlatformEvent } from '@/app/lib/analytics';
// Fallback memory store
declare global {
  var mockWalletStore: Map<string, number>;
}
if (!global.mockWalletStore) {
  global.mockWalletStore = new Map();
}

export async function POST(req: NextRequest) {
  const { sessionClaims } = await auth();
  let email = (sessionClaims as any)?.email;
  if (!email) {
    const user = await currentUser();
    email = user?.emailAddresses?.[0]?.emailAddress;
  }

  if (!email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    const normalizedEmail = email.toLowerCase();

    // Signature + payment/order binding verified against Razorpay.
    const { order } = await verifyRazorpayPayment(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    );

    // --- IDEMPOTENCY: Prevent replay attacks ---
    // Atomically claim this payment ID. nx = only set if key does not exist.
    // TTL of 90 days is enough to cover any legitimate retry window.
    const idempotencyKey = `payment:processed:${razorpay_payment_id}`;
    const claimed = await kv.set(idempotencyKey, normalizedEmail, { nx: true, ex: 60 * 60 * 24 * 90 });
    if (claimed === null) {
      // Key already existed — this payment was already processed
      return NextResponse.json({ error: 'Payment already processed' }, { status: 409 });
    }

    // Amount is in paise. 100 paise = 1 INR.
    // 1 INR = 1 Credit — always taken from the server-side order.
    const amountInRupees = Number(order.amount) / 100;
    const creditsToAdd = amountInRupees;

    try {
      // Credit Wallet using EMAIL as identifier
      if (process.env.KV_URL) {
        await kv.incrbyfloat(`balance:${normalizedEmail}`, creditsToAdd);
        await markOrderFulfilled(razorpay_order_id, razorpay_payment_id);
      } else {
        const current = global.mockWalletStore.get(normalizedEmail) ?? 0;
        global.mockWalletStore.set(normalizedEmail, current + creditsToAdd);
      }
    } catch (creditError) {
      // Same rule as the plan grant: if the credit itself failed, give the claim
      // back. Holding it would leave the buyer charged, credits missing, and every
      // retry answered with "Payment already processed".
      console.error('[Wallet Topup] credit failed, releasing claim', creditError);
      await kv.del(idempotencyKey).catch(() => {});
      return NextResponse.json({
        error: 'Payment captured but credits could not be added. Please retry once, then contact support with the payment ID.',
      }, { status: 500 });
    }

    void trackPlatformEvent({
      type: 'payment_wallet_topup',
      path: '/wallet',
      actorEmail: normalizedEmail,
      amount: amountInRupees,
      label: `Wallet +${creditsToAdd} Credits`,
    });

    return NextResponse.json({ success: true, newBalance: creditsToAdd });
  } catch (error) {
    console.error("Payment Verification Error:", error);
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}

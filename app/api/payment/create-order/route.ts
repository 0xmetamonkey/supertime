import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { currentUser, auth } from "@clerk/nextjs/server";
import { getPublicKeyId } from '@/app/lib/razorpay';
import { recordCreatedOrder } from '@/app/lib/paymentFulfilment';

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
    const { amount } = await req.json();

    if (!Number.isSafeInteger(amount) || amount < 1) { // Minimum 1 INR
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
    }
    if (amount > 200000) {
      return NextResponse.json({ error: 'Amount is too large. Please contact support.' }, { status: 400 });
    }

    const keyId = getPublicKeyId();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';

    const options = {
      amount: amount * 100, // Razorpay takes amount in paise (1 INR = 100 paise)
      currency: 'INR',
      receipt: `receipt_${Date.now()}`,
    };

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Basic ' + btoa(`${keyId}:${keySecret}`),
      },
      body: JSON.stringify(options),
    });

    const order = await res.json();
    if (!res.ok) {
      // Razorpay's description stays in the log only — it is provider detail, not
      // something to render in a checkout dialog.
      console.error('[CreateOrder] Razorpay rejected the order', res.status, order?.error);
      throw new Error('order_rejected');
    }

    await recordCreatedOrder({
      orderId: order.id,
      amountRupees: amount,
      currency: 'INR',
      type: 'credits',
      notes: { email, type: 'credits' },
    });

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: keyId
    });
  } catch (error: unknown) {
    console.error("Razorpay Order Error:", error);
    return NextResponse.json({
      error: 'Payment service is unavailable. Please try again.'
    }, { status: 500 });
  }
}

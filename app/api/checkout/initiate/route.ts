import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { kv } from '@/app/lib/kv';
import { paymentRatelimit, checkRateLimitStrict } from '@/app/lib/ratelimit';
import { getPublicKeyId } from '@/app/lib/razorpay';
import { recordCreatedOrder } from '@/app/lib/paymentFulfilment';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null as Record<string, unknown> | null);
    const productId = typeof body?.productId === 'string' ? body.productId.slice(0, 120) : '';
    const creatorUsername = typeof body?.creatorUsername === 'string' ? body.creatorUsername.slice(0, 64) : '';
    const buyerName = typeof body?.buyerName === 'string' ? body.buyerName.slice(0, 120) : '';
    const buyerEmail = typeof body?.buyerEmail === 'string' ? body.buyerEmail.trim().toLowerCase().slice(0, 254) : '';

    if (!productId || !creatorUsername || !buyerName || !buyerEmail) {
      return NextResponse.json({ success: false, error: 'INVALID_PAYLOAD' }, { status: 400 });
    }
    if (!EMAIL_RE.test(buyerEmail)) {
      return NextResponse.json({ success: false, error: 'INVALID_EMAIL' }, { status: 400 });
    }

    // Order creation hits Razorpay with the secret key on every call, so it needs
    // the same throttle the other payment routes carry.
    const identifier = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous';
    if (!(await checkRateLimitStrict(paymentRatelimit, identifier))) {
      return NextResponse.json({ success: false, error: 'RATE_LIMITED' }, { status: 429 });
    }

    // Lookup the product
    const products = (await kv.get<any[]>(`user_products:${creatorUsername.toLowerCase()}`)) || [];
    const product = products.find((p: any) => p.id === productId);

    if (!product) {
      return NextResponse.json({ success: false, error: 'PRODUCT_NOT_FOUND' }, { status: 400 });
    }

    const amount = Number(product.price);
    if (!Number.isSafeInteger(amount) || amount < 1) {
      return NextResponse.json({ success: false, error: 'INVALID_AMOUNT' }, { status: 400 });
    }

    const instance = new Razorpay({
      key_id: getPublicKeyId(),
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });

    const orderNotes = {
      productId,
      creatorUsername,
      buyerEmail,
      buyerName,
      type: 'product',
    };

    const order = await instance.orders.create({
      amount: amount * 100, // Razorpay takes amount in paise
      currency: 'INR',
      receipt: `purchase_${Date.now()}`,
      notes: orderNotes,
    });

    await recordCreatedOrder({
      orderId: order.id,
      amountRupees: amount,
      currency: 'INR',
      type: 'product',
      notes: orderNotes,
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      key: getPublicKeyId(),
    });
  } catch (error) {
    console.error("Initiate Checkout Error:", error);
    // Never echo the error back: a buyer gets a code, the detail goes to the log.
    return NextResponse.json({
      success: false,
      error: 'CHECKOUT_UNAVAILABLE'
    }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { kv } from '@/app/lib/kv';
import { currentUser } from "@clerk/nextjs/server";
import { sendEmail } from '@/app/lib/email';
import { notifyUser } from '@/app/lib/push';
import { getPublicKeyId, verifyRazorpayPayment } from '@/app/lib/razorpay';
import { paymentRatelimit, checkRateLimitStrict } from '@/app/lib/ratelimit';
import { recordCreatedOrder, markOrderFulfilled } from '@/app/lib/paymentFulfilment';
import { escapeHtml, getCanonicalBaseUrl } from '@/app/lib/sanitize';
import { trackPlatformEvent } from '@/app/lib/analytics';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, creatorUsername: requestedCreator,
      razorpay_order_id, razorpay_payment_id, razorpay_signature,
      buyerEmail: providedBuyerEmail, buyerName: providedBuyerName } = body;

    // Authoritative subscription price from creator KV config (fallback 199 INR)
    const getCreatorSubscriptionPrice = async (creatorHandle: string): Promise<number> => {
      if (!creatorHandle || !process.env.KV_URL) return 199;
      try {
        const ownerEmail =
          (await kv.get<string>(`owner:${creatorHandle.toLowerCase()}`)) ||
          (await kv.get<string>(`owner:${creatorHandle}`));
        if (!ownerEmail) return 199;
        const customPrice = await kv.get<number>(`user:${ownerEmail}:subscriptionPrice`);
        const parsed = Number(customPrice);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 200000) {
          return Math.floor(parsed);
        }
      } catch {}
      return 199;
    };

    // ─── VERIFY PAYMENT ───
    if (action === 'verify') {
      const { order } = await verifyRazorpayPayment(
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
      );

      const claimed = await kv.set(`payment:processed:${razorpay_payment_id}`, '1', { nx: true, ex: 31536000 });
      if (!claimed) {
        return NextResponse.json({ error: 'Payment already processed' }, { status: 409 });
      }

      // SECURITY: creator and price come from the server-created subscription
      // order only — not from this request body.
      const notes: Record<string, string> = (order as any).notes || {};
      if (notes.type !== 'subscription') {
        return NextResponse.json({ error: 'Order type mismatch' }, { status: 400 });
      }
      const creatorUsername = notes.creatorUsername || '';
      const expectedAmount = await getCreatorSubscriptionPrice(creatorUsername);
      const verifiedAmount = Math.floor(Number(order.amount) / 100);
      if (!creatorUsername || verifiedAmount < expectedAmount) {
        return NextResponse.json({ error: 'Order does not match subscription plan' }, { status: 400 });
      }

      let buyerEmail = providedBuyerEmail || '';
      let buyerName = providedBuyerName || 'Guest';
      
      if (!buyerEmail) {
        try {
          const user = await currentUser();
          buyerEmail = user?.emailAddresses?.[0]?.emailAddress || '';
          buyerName = user?.firstName || user?.username || 'Guest';
        } catch (clerkErr) {}
      }

      // Credit creator's withdrawable balance (flat 20% platform commission)
      let creatorEmail = '';
      if (creatorUsername && process.env.KV_URL) {
        creatorEmail = (await kv.get<string>(`owner:${creatorUsername.toLowerCase()}`)) || '';
        if (!creatorEmail) {
          creatorEmail = (await kv.get<string>(`owner:${creatorUsername}`)) || '';
        }

        if (creatorEmail) {
          const grossAmount = verifiedAmount;
          const COMMISSION_RATE = 0.20;
          const commission = Math.round(grossAmount * COMMISSION_RATE);
          const netAmount = grossAmount - commission;

          await kv.incrby(`withdrawable:${creatorEmail}`, netAmount);
          await kv.incrby('platform:commission:total', commission);

          // Record sale
          const sales = (await kv.get<any[]>(`sales:${creatorEmail}`)) || [];
          sales.unshift({
            id: razorpay_payment_id,
            productId: 'subscription_30_day',
            amount: grossAmount,
            netAmount,
            commission,
            type: 'subscription',
            timestamp: Date.now(),
          });
          await kv.set(`sales:${creatorEmail}`, sales.slice(0, 100));
        }
      }

      // GRANT SUBSCRIPTION ACCESS (30 Days)
      if (buyerEmail && creatorUsername) {
        const expiryTimestamp = Date.now() + (30 * 24 * 60 * 60 * 1000); // 30 days from now
        await kv.set(`subscription:${creatorUsername.toLowerCase()}:${buyerEmail.toLowerCase()}`, expiryTimestamp);
      }

      // ─── SEND EMAIL NOTIFICATIONS ───
      if (process.env.RESEND_API_KEY) {
        try {
          const baseUrl = getCanonicalBaseUrl(req);
          const safeBuyerName = escapeHtml(buyerName);

          // Buyer Receipt
          if (buyerEmail) {
            await sendEmail({
              to: buyerEmail,
              subject: `Believer Circle: You're backing ${creatorUsername}`,
              html: `
                <div style="font-family: -apple-system, sans-serif; max-width: 500px; margin: 40px auto; padding: 32px; border: 1px solid #e5e7eb; border-radius: 12px;">
                  <h2 style="font-size: 18px;">Welcome to the Believer Circle!</h2>
                  <p>You now have 30 days of exclusive access to <strong>${creatorUsername}</strong>'s locked Feast posts.</p>
                  <a href="${baseUrl}/${creatorUsername}" style="display: block; text-align: center; background: #111827; color: #ffffff; text-decoration: none; padding: 12px; border-radius: 8px;">
                    Read the Feast
                  </a>
                </div>
              `
            });
          }

          // Creator Notification
          if (creatorEmail) {
            await sendEmail({
              to: creatorEmail,
              subject: `🎉 New Believer Circle Member: ${buyerName}`,
              html: `
                <div style="font-family: -apple-system, sans-serif; max-width: 500px; margin: 40px auto; padding: 32px; border: 1px solid #e5e7eb; border-radius: 12px;">
                  <h2 style="font-size: 18px;">You have a new Believer!</h2>
                  <p><strong>${safeBuyerName}</strong> (${escapeHtml(buyerEmail)}) just joined your Believer Circle.</p>
                </div>
              `
            });
          }
        } catch (e) {}
      }

      void trackPlatformEvent({
        type: 'subscription_purchased',
        path: creatorUsername ? `/${creatorUsername.toLowerCase()}` : '/',
        actorEmail: buyerEmail ? String(buyerEmail).toLowerCase() : undefined,
        targetUsername: creatorUsername ? creatorUsername.toLowerCase() : undefined,
        amount: verifiedAmount,
        label: 'Inner Circle (30d)',
      });

      // ─── SEND IN-APP & FCM PUSH NOTIFICATIONS ───
      await Promise.allSettled([
        creatorEmail || creatorUsername
          ? notifyUser({
              to: [creatorUsername, creatorEmail],
              type: 'purchase',
              title: 'New Believer Circle member',
              body: `${buyerName || 'Someone'} joined your Believer Circle (₹${verifiedAmount})`,
              url: '/dashboard?tab=wallet',
              from: buyerName || 'Supertime',
              messageId: `sub-creator-${razorpay_payment_id}`,
              actionLabel: 'View Earnings',
            })
          : Promise.resolve(),
        buyerEmail
          ? notifyUser({
              to: buyerEmail,
              type: 'purchase',
              title: `Welcome to @${creatorUsername}'s Circle`,
              body: `You now have 30 days of exclusive access`,
              url: creatorUsername ? `/${creatorUsername.toLowerCase()}` : '/dashboard',
              from: creatorUsername || 'Supertime',
              messageId: `sub-buyer-${razorpay_payment_id}`,
              actionLabel: 'View Profile',
            })
          : Promise.resolve(),
      ]);

      await markOrderFulfilled(razorpay_order_id, razorpay_payment_id);

      return NextResponse.json({ success: true, isSubscribed: true });
    }

    // ─── CREATE ORDER ───
    if (!requestedCreator) {
      return NextResponse.json({ error: 'Missing creator' }, { status: 400 });
    }

    const identifier = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous';
    if (!(await checkRateLimitStrict(paymentRatelimit, identifier))) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    const amount = await getCreatorSubscriptionPrice(requestedCreator);

    const instance = new Razorpay({
      key_id: getPublicKeyId(),
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });

    const orderNotes = {
      creatorUsername: requestedCreator,
      type: 'subscription',
    };

    const order = await instance.orders.create({
      amount: amount * 100, // paise
      currency: 'INR',
      receipt: `sub_${requestedCreator}_${Date.now()}`,
      notes: orderNotes,
    });

    await recordCreatedOrder({
      orderId: order.id,
      amountRupees: amount,
      currency: 'INR',
      type: 'subscription',
      notes: orderNotes,
    });

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getPublicKeyId(),
    });
  } catch (error: unknown) {
    console.error("Subscription Error:", error);
    return NextResponse.json({
      error: 'Subscription could not be started. Please try again.'
    }, { status: 500 });
  }
}

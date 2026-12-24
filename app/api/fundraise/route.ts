import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser } from '@clerk/nextjs/server';
import Razorpay from 'razorpay';
import { getPublicKeyId, verifyRazorpayPayment } from '@/app/lib/razorpay';
import { trackPlatformEvent } from '@/app/lib/analytics';

// GET — fetch fundraiser
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const username = searchParams.get('username');
  if (!username) return NextResponse.json({ error: 'Missing username' }, { status: 400 });

  if (!process.env.KV_URL) return NextResponse.json({ error: 'KV not configured' }, { status: 500 });

  const fundraiser = await kv.get(`fundraise:${username.toLowerCase()}`);
  if (!fundraiser) return NextResponse.json({ found: false });

  // Get supporters
  const supporters: any[] = (await kv.get(`fundraise:${username.toLowerCase()}:supporters`)) || [];

  return NextResponse.json({ found: true, fundraiser, supporters });
}

// POST — create/update fundraiser OR donate
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { action } = body;

  if (!process.env.KV_URL) return NextResponse.json({ error: 'KV not configured' }, { status: 500 });

  // CREATE / UPDATE fundraiser
  if (action === 'upsert') {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const email = user.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    if (!email) return NextResponse.json({ error: 'No email' }, { status: 400 });

    const username = await kv.get(`user:${email}:username`);
    if (!username) return NextResponse.json({ error: 'No username claimed' }, { status: 400 });

    const { title, story, videoUrl, imageUrl, goalAmount, verificationDoc, isActive } = body;
    if (!title || !goalAmount) return NextResponse.json({ error: 'Missing fields' }, { status: 400 });

    const existing: any = await kv.get(`fundraise:${username}`) || {};
    const fundraiser = {
      ...existing,
      title,
      story: story || '',
      videoUrl: videoUrl || '',
      imageUrl: imageUrl || '',
      verificationDoc: verificationDoc || existing.verificationDoc || '',
      goalAmount: Number(goalAmount),
      raisedAmount: existing.raisedAmount || 0,
      donorCount: existing.donorCount || 0,
      createdAt: existing.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ownerEmail: email,
      username: username,
      isActive: isActive !== undefined ? isActive : (existing.isActive || false),
    };

    await kv.set(`fundraise:${username}`, fundraiser);
    return NextResponse.json({ success: true, fundraiser });
  }

  // DELETE fundraiser
  if (action === 'delete') {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const email = user.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    if (!email) return NextResponse.json({ error: 'No email' }, { status: 400 });

    const username = await kv.get(`user:${email}:username`);
    if (!username) return NextResponse.json({ error: 'No username claimed' }, { status: 400 });

    await kv.del(`fundraise:${username}`);
    await kv.del(`fundraise:${username}:supporters`);
    
    return NextResponse.json({ success: true });
  }

  // DONATE — create Razorpay order
  if (action === 'create-order') {
    const { amount, username } = body;
    if (!amount || amount < 1 || !username) return NextResponse.json({ error: 'Invalid params' }, { status: 400 });

    const instance = new Razorpay({
      key_id: getPublicKeyId(),
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });

    const order = await instance.orders.create({
      amount: amount * 100,
      currency: 'INR',
      receipt: `fund_${username}_${Date.now()}`,
      notes: { type: 'fundraiser', username },
    });

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getPublicKeyId(),
    });
  }

  // VERIFY donation
  if (action === 'verify') {
    const { username, donorName, razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    if (!username || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: 'Missing payment verification fields' }, { status: 400 });
    }

    // SECURITY: confirm the donation was actually captured and belongs to a
    // server-created fundraiser order for this username; amount comes from the order.
    const { order, amountInRupees } = await verifyRazorpayPayment(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    );

    const claimed = await kv.set(`payment:processed:${razorpay_payment_id}`, '1', { nx: true, ex: 31536000 });
    if (!claimed) {
      return NextResponse.json({ error: 'Payment already processed' }, { status: 409 });
    }

    const notes: Record<string, string> = (order as any).notes || {};
    if (notes.type !== 'fundraiser' || (notes.username || '').toLowerCase() !== String(username).toLowerCase()) {
      return NextResponse.json({ error: 'Order does not match this fundraiser' }, { status: 400 });
    }
    const amount = amountInRupees;

    const key = `fundraise:${username.toLowerCase()}`;
    const fundraiser: any = await kv.get(key);
    if (!fundraiser) return NextResponse.json({ error: 'Fundraiser not found' }, { status: 404 });

    // Update raised amount
    fundraiser.raisedAmount = (fundraiser.raisedAmount || 0) + amount;
    fundraiser.donorCount = (fundraiser.donorCount || 0) + 1;
    await kv.set(key, fundraiser);

    // Add to supporters list
    const supportersKey = `fundraise:${username.toLowerCase()}:supporters`;
    const supporters: any[] = (await kv.get(supportersKey)) || [];
    supporters.unshift({
      name: donorName || 'Anonymous',
      amount,
      paymentId: razorpay_payment_id || null,
      date: new Date().toISOString(),
    });
    // Keep last 100 supporters
    if (supporters.length > 100) supporters.length = 100;
    await kv.set(supportersKey, supporters);

    void trackPlatformEvent({
      type: 'fundraise_donated',
      path: `/fundraise/${username.toLowerCase()}`,
      targetUsername: username.toLowerCase(),
      amount,
      label: donorName || 'Anonymous',
    });

    return NextResponse.json({ success: true, fundraiser });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

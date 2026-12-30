import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser, auth } from "@clerk/nextjs/server";
import {
  getDetailedWallet,
  processSplitPayment,
  recordWithdrawalRequest
} from '@/app/lib/economics';
import { getPlanStatus } from '@/app/lib/quotas';
import { trackPlatformEvent } from '@/app/lib/analytics';

// Fallback memory store for dev without KV keys
declare global {
  var mockWalletStore: Map<string, number>;
}
if (!global.mockWalletStore) {
  global.mockWalletStore = new Map();
}

async function getBalance(email: string): Promise<number> {
  if (process.env.KV_URL) {
    return (await kv.get<number>(`balance:${email}`)) ?? 0;
  }
  return global.mockWalletStore.get(email) ?? 0;
}

async function setBalance(email: string, value: number) {
  if (process.env.KV_URL) {
    await kv.set(`balance:${email}`, value);
  } else {
    global.mockWalletStore.set(email, value);
  }
}


export async function GET(req: NextRequest) {
  const { sessionClaims } = await auth();

  let email = (sessionClaims as any)?.email;
  
  if (email) {
    console.log('[Wallet API] 🎉 Success! Custom claim active. Offline resolved email:', email);
  } else {
    console.log('[Wallet API] ⚠️ Custom claim not detected in JWT yet. Falling back to currentUser() fetch...');
    try {
      const user = await currentUser();
      email = user?.primaryEmailAddress?.emailAddress || user?.emailAddresses?.[0]?.emailAddress;
    } catch (e) {
      console.error('[Wallet API] Clerk currentUser fetch failed:', e);
    }
  }

  if (!email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const normalizedEmail = email.toLowerCase();
  let balance = 0;
  let withdrawable = 0;
  let isCreator = false;
  let role: string | null = null;
  let profileImage = '';
  let videoRate = 100;

  if (process.env.KV_URL) {
    const [b, w, username, storedRole, storedImage, storedVideoRate] = await kv.mget<
      [number | null, number | null, string | null, string | null, string | null, number | null]
    >(
      `balance:${normalizedEmail}`,
      `withdrawable:${normalizedEmail}`,
      `user:${normalizedEmail}:username`,
      `user:${normalizedEmail}:role`,
      `user:${normalizedEmail}:profileImage`,
      `user:${normalizedEmail}:rate:video`
    );
    balance = b ?? 0;
    withdrawable = w ?? 0;
    role = storedRole ?? (username ? 'creator' : null);
    isCreator = role === 'creator';
    profileImage = storedImage || '';
    videoRate = typeof storedVideoRate === 'number' && storedVideoRate > 0 ? storedVideoRate : 100;
  } else {
    balance = global.mockWalletStore.get(normalizedEmail) ?? 0;
  }

  const planStatus = await getPlanStatus(normalizedEmail);

  return NextResponse.json({
    balance,
    withdrawable,
    withdrawable_inr: withdrawable, // 1:1 for INR display
    isCreator,
    role,
    profileImage,
    videoRate,
    plan: planStatus.plan,
    isPro: planStatus.isPro,
    planExpiresAt: planStatus.expiresAt
  });
}

export async function POST(req: NextRequest) {
  const { sessionClaims } = await auth();
  let email = (sessionClaims as any)?.email;

  if (!email) {
    // Fallback in case of custom claim lag/misconfiguration during transaction
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    } catch (e) {
      console.error('[Wallet API] Clerk currentUser fallback failed in POST:', e);
    }
  }

  if (!email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const { action, amount, recipientEmail } = body;
  const senderEmail = email.toLowerCase();

  if (!action) {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  // Handle Transfer / Deduct
  //
  // The old bare `deduct` action used a read-modify-write with no wallet lock and
  // credited any recipient the body named, bypassing the 20% split and the
  // withdrawable/top-up accounting entirely. Nothing in web or mobile calls it
  // (all four send sites use deduct_split, which is mutex-protected), so it is
  // closed rather than patched. Stale bundles get a pointed error.
  if (action === 'deduct') {
    return NextResponse.json(
      { error: 'This transfer method is retired. Please refresh and try again.' },
      { status: 410 }
    );
  }

  // NEW: Split Deduction (60/40)
  if (action === 'deduct_split') {
    if (typeof amount !== 'number' || !recipientEmail) {
      return NextResponse.json({ error: 'Amount and recipientEmail required' }, { status: 400 });
    }

    try {
      const result = await processSplitPayment(senderEmail, recipientEmail, amount);
      void trackPlatformEvent({
        type: 'wallet_split',
        path: '/wallet',
        actorEmail: senderEmail,
        amount,
        label: `→ ${recipientEmail}`,
      });
      return NextResponse.json(result);
    } catch (e: any) {
      const status = e.message === 'Invalid amount' ? 400 : 402;
      return NextResponse.json({ error: e.message }, { status });
    }
  }

  // NEW: Withdrawal Flow
  if (action === 'withdraw') {
    const { upiId, amount: withdrawAmount } = body;
    if (!upiId || typeof withdrawAmount !== 'number' || !Number.isSafeInteger(withdrawAmount) || withdrawAmount <= 0) {
      return NextResponse.json({ error: 'UPI ID and a positive whole-number amount are required' }, { status: 400 });
    }

    const UPI_REGEX = /^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/;
    if (!UPI_REGEX.test(upiId)) {
      return NextResponse.json({ error: 'Invalid UPI ID format (e.g. name@bankcode)' }, { status: 400 });
    }

    try {
      const request = await recordWithdrawalRequest(senderEmail, withdrawAmount, upiId);
      void trackPlatformEvent({
        type: 'withdrawal_requested',
        path: '/wallet',
        actorEmail: senderEmail,
        amount: withdrawAmount,
        label: upiId,
      });
      return NextResponse.json({ success: true, request });
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
  }

  // DEV FAUCET (Only in development)
  if (action === 'dev_faucet' && process.env.NODE_ENV === 'development') {
    let current = await getBalance(senderEmail);
    // Add 5000 tokens
    current += 5000;
    await setBalance(senderEmail, current);
    return NextResponse.json({ balance: current, message: "Dev Faucet Used: +5000 Credits" });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}

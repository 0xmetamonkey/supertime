import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { processSplitPayment, deductPlatformCredits } from '@/app/lib/economics';
import { extendRatelimit, checkRateLimit } from '@/app/lib/ratelimit';
import { kv } from '@/app/lib/kv';
import { trackPlatformEvent } from '@/app/lib/analytics';

export async function POST(req: NextRequest) {
  try {
    const { sessionClaims } = await auth();
    let callerEmail = (sessionClaims as any)?.email;

    if (!callerEmail) {
      const user = await currentUser();
      callerEmail = user?.emailAddresses?.[0]?.emailAddress;
    }

    if (!callerEmail) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const normalizedCaller = callerEmail.toLowerCase();
    const allowed = await checkRateLimit(extendRatelimit, normalizedCaller);
    if (!allowed) {
      return NextResponse.json({ error: 'Too many extension requests. Please slow down.' }, { status: 429 });
    }

    const body = await req.json();
    const { creatorEmail, creatorUsername, amount } = body;

    const creditAmount = Math.max(1, Math.round(Number(amount) || 10));

    let targetEmail = typeof creatorEmail === 'string' && creatorEmail.includes('@') ? creatorEmail.trim().toLowerCase() : '';
    if (!targetEmail && creatorUsername && process.env.KV_URL) {
      const handle = String(creatorUsername).trim();
      const resolved =
        (await kv.get<string>(`owner:${handle.toLowerCase()}`)) ||
        (await kv.get<string>(`owner:${handle}`));
      if (resolved) targetEmail = resolved.trim().toLowerCase();
    }

    if (targetEmail && targetEmail === normalizedCaller) {
      return NextResponse.json(
        { error: 'Cannot transfer credits to your own account' },
        { status: 400 }
      );
    }

    // Local dev mock store fallback
    if (!process.env.KV_URL) {
      const current = global.mockWalletStore?.get(normalizedCaller) ?? 500;
      if (current < creditAmount) {
        return NextResponse.json({ error: 'Insufficient credits in wallet' }, { status: 402 });
      }
      const newBal = current - creditAmount;
      if (!global.mockWalletStore) global.mockWalletStore = new Map();
      global.mockWalletStore.set(normalizedCaller, newBal);

      if (targetEmail) {
        const targetBal = global.mockWalletStore.get(targetEmail) ?? 0;
        global.mockWalletStore.set(targetEmail, targetBal + Math.floor(creditAmount * 0.8));
      }

      void trackPlatformEvent({
        type: 'roulette_extend',
        path: '/supertalks',
        actorEmail: normalizedCaller,
        targetUsername: creatorUsername ? String(creatorUsername).toLowerCase() : undefined,
        amount: creditAmount,
        label: '+time / credit transfer',
      });

      return NextResponse.json({
        success: true,
        amountDeducted: creditAmount,
        speakerShare: targetEmail ? Math.floor(creditAmount * 0.8) : 0,
        platformShare: targetEmail ? Math.floor(creditAmount * 0.2) : creditAmount,
        newBalance: newBal,
        recipientCredited: Boolean(targetEmail),
      });
    }

    // Production Vercel KV / Valkey mutex-protected flow
    const result = targetEmail
      ? await processSplitPayment(normalizedCaller, targetEmail, creditAmount)
      : await deductPlatformCredits(normalizedCaller, creditAmount);

    void trackPlatformEvent({
      type: 'roulette_extend',
      path: '/supertalks',
      actorEmail: normalizedCaller,
      targetUsername: creatorUsername ? String(creatorUsername).toLowerCase() : undefined,
      amount: creditAmount,
      label: '+time / credit transfer',
    });

    return NextResponse.json({
      success: true,
      amountDeducted: creditAmount,
      speakerShare: result.speakerShare,
      platformShare: result.platformShare,
      newBalance: result.balance,
      recipientCredited: Boolean(targetEmail),
    });
  } catch (error: any) {
    console.error('[Supertalks Extend API Error]:', error?.message || error);
    return NextResponse.json(
      { error: error?.message || 'Payment processing failed' },
      { status: 400 }
    );
  }
}

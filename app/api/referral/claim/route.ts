import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { applyReferralCode } from '@/app/lib/referral';
import { REFERRAL_CONSTANTS } from '@/app/lib/referralConstants';

/**
 * POST /api/referral/claim
 * Saves "this logged-in user was referred by CODE" on the server.
 * Never trusts the client for user identity or duplicate checks.
 */
export async function POST(req: NextRequest) {
  const { userId, sessionClaims } = await auth();
  let email = (sessionClaims as { email?: string } | undefined)?.email;

  if (userId && !email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    } catch (e) {
      console.error('[Referral Claim API] Clerk currentUser fallback failed:', e);
    }
  }

  if (!userId || !email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { code?: unknown };
    const bodyCode = typeof body.code === 'string' ? body.code : '';
    const cookieCode = req.cookies.get(REFERRAL_CONSTANTS.COOKIE_NAME)?.value ?? '';
    const code = bodyCode || cookieCode;

    if (!code) {
      return NextResponse.json({ applied: false, reason: 'invalid_code' });
    }

    const result = await applyReferralCode(email, code);

    const response = NextResponse.json(result);
    // Clear the referral cookie once processed so it isn't retried on every page load
    response.cookies.delete(REFERRAL_CONSTANTS.COOKIE_NAME);
    return response;
  } catch (error) {
    console.error('[Referral Claim API] Error claiming referral:', error);
    return NextResponse.json({ error: 'Failed to process referral' }, { status: 500 });
  }
}

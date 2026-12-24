import { NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { getReferralStats, isArtistAccount } from '@/app/lib/referral';

/**
 * GET /api/referral
 * Returns the logged-in user's unique referral code and invited friends stats.
 */
export async function GET() {
  const { userId, sessionClaims } = await auth();
  let email = (sessionClaims as { email?: string } | undefined)?.email;

  if (userId && !email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    } catch (e) {
      console.error('[Referral API] Clerk currentUser fallback failed:', e);
    }
  }

  if (!userId || !email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [stats, isArtist] = await Promise.all([
      getReferralStats(email),
      isArtistAccount(email),
    ]);
    return NextResponse.json({ ...stats, isArtist });
  } catch (error) {
    console.error('[Referral API] Failed to load referral stats:', error);
    return NextResponse.json({ error: 'Failed to load referral stats' }, { status: 500 });
  }
}

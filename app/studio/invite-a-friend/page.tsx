import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { getReferralStats, isArtistAccount } from '@/app/lib/referral';
import InviteAFriendClient from './InviteAFriendClient';

export const dynamic = 'force-dynamic';

export default async function InviteAFriendPage() {
  const { userId, sessionClaims } = await auth();
  let email = (sessionClaims as { email?: string } | undefined)?.email?.toLowerCase();

  if (userId && !email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    } catch (e) {
      console.error('[InviteAFriend Page] Clerk currentUser fallback failed:', e);
    }
  }

  // Server-side protection: block visitors who are not logged in
  if (!userId || !email) {
    redirect('/');
  }

  // Server-side protection: block logged-in users who are not artists
  const isArtist = await isArtistAccount(email);
  if (!isArtist) {
    redirect('/dashboard');
  }

  const stats = await getReferralStats(email);

  return (
    <InviteAFriendClient
      code={stats.code}
      invitedCount={stats.invitedCount}
      invitedFriends={stats.invitedFriends}
    />
  );
}

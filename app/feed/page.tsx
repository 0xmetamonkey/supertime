import type { Metadata } from 'next';
import { auth, currentUser } from '@clerk/nextjs/server';
import { kv } from '@/app/lib/kv';
import { resolveUsername } from '../actions';
import { getFeedPage } from '../lib/feed';
import { normalizeFeedFilter } from '../lib/feedTypes';
import FeedClient from './FeedClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Feed — Supertime',
  description:
    'Read and listen to the latest posts, audio feasts, and updates from creators across Supertime.',
  openGraph: {
    title: 'Feed — Supertime',
    description:
      'Latest posts, audio feasts, and stories from everyone on Supertime.',
    url: 'https://supertime.wtf/feed',
  },
};

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; q?: string; username?: string; post?: string }>;
}) {
  const params = await searchParams;
  const initialFilter = normalizeFeedFilter(params.filter);
  const initialQuery = (params.q || '').trim();
  const initialUsernameFilter = (params.username || '').trim().toLowerCase();
  const highlightedPostId = (params.post || '').trim() || null;

  let viewerEmail: string | null = null;
  let viewerUsername: string | null = null;
  let viewerDisplayName: string | null = null;
  let viewerProfileImage = '';
  let viewerRole = 'Creator';
  let viewerIsVerified = false;
  let isSignedIn = false;

  try {
    const { userId, sessionClaims } = await auth();
    if (userId) {
      isSignedIn = true;
      viewerEmail =
        (sessionClaims as { email?: string } | undefined)?.email?.toLowerCase().trim() || null;
      if (!viewerEmail) {
        const user = await currentUser();
        viewerEmail = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase().trim() || null;
        if (user) {
          viewerDisplayName =
            user.fullName || user.firstName || null;
        }
      }
      if (viewerEmail) {
        viewerUsername = await resolveUsername(viewerEmail);
        if (process.env.KV_URL) {
          const [dName, pImg, role, verified] = await kv.mget<
            [string | null, string | null, string | null, boolean | string | null]
          >(
            `user:${viewerEmail}:displayName`,
            `user:${viewerEmail}:profileImage`,
            `user:${viewerEmail}:role`,
            `user:${viewerEmail}:verified`
          );
          if (dName) viewerDisplayName = dName;
          if (pImg) viewerProfileImage = pImg;
          if (role) viewerRole = role;
          viewerIsVerified = verified === true || verified === 'true';
        }
      }
    }
  } catch (err) {
    console.warn('[FeedPage] Auth/viewer hydration warning:', err);
  }

  const initialPage = await getFeedPage({
    limit: 10,
    filter: initialFilter,
    query: initialQuery || null,
    username: initialUsernameFilter || null,
    viewerEmail,
    viewerUsername,
  });

  return (
    <FeedClient
      initialPage={initialPage}
      initialFilter={initialFilter}
      initialQuery={initialQuery}
      initialUsernameFilter={initialUsernameFilter}
      highlightedPostId={highlightedPostId}
      viewer={{
        isSignedIn,
        username: viewerUsername,
        displayName:
          viewerDisplayName ||
          (viewerUsername
            ? viewerUsername.charAt(0).toUpperCase() + viewerUsername.slice(1)
            : 'You'),
        profileImage: viewerProfileImage,
        role: viewerRole,
        isVerified: viewerIsVerified,
      }}
    />
  );
}

import { auth, currentUser } from "@clerk/nextjs/server";
import { kv } from "@vercel/kv";
import { notFound, redirect } from "next/navigation";
import { Metadata } from 'next';
import { getCachedCreatorProfileData, resolveUsername } from "@/app/actions";
import ArtistStudioClient from "./ArtistStudioClient";

type Props = {
  params: Promise<{ username: string }>;
};

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username: rawUsername } = await params;
  const username = rawUsername.toLowerCase();

  return {
    title: `${username}'s Studio | Supertime`,
    description: `Step inside ${username}'s creative studio. Live workspace, group chat, and believer access on Supertime.`,
    openGraph: {
      title: `${username}'s Studio`,
      description: `Hang out in ${username}'s studio sanctuary.`,
    },
  };
}

export default async function ArtistStudioPage({ params }: Props) {
  const { username: rawUsername } = await params;
  const username = rawUsername.toLowerCase();

  // Guard against static routes
  if (['privacy', 'terms', 'api', 'dashboard', 'studio'].includes(username)) {
    return notFound();
  }

  const { userId, sessionClaims } = await auth();
  let email = (sessionClaims as { email?: string } | undefined)?.email?.toLowerCase();

  if (userId && !email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    } catch (e) {
      console.error("[Artist Studio Page] Clerk currentUser fallback failed:", e);
    }
  }

  const visitorUsername = email ? await resolveUsername(email) : null;

  let ownerEmail: string | null = null;
  let isOwner = false;

  if (process.env.KV_URL) {
    ownerEmail = await kv.get<string>(`owner:${username}`);
  } else {
    // Local dev mock
    ownerEmail = 'dev@supertime.wtf';
  }

  if (!ownerEmail) {
    return notFound();
  }

  if (email && ownerEmail && ownerEmail.toLowerCase() === email) {
    isOwner = true;
  }

  // Fetch creator profile and live status
  let profileData: any = {};
  let isLive = false;
  let isBeliever = false;
  let isSubscribed = false;
  let believersCount = 0;

  if (process.env.KV_URL) {
    const [liveStatus, admirersCount, believerCheck, subExpiry, pData] = await Promise.all([
      kv.get<boolean>(`user:${ownerEmail}:isLive`),
      kv.scard(`admirers:${username}`),
      email ? kv.sismember(`admirers:${username}`, email) : 0,
      email ? kv.get<number>(`subscription:${username}:${email}`) : null,
      getCachedCreatorProfileData(ownerEmail),
    ]);

    isLive = liveStatus === null ? true : !!liveStatus;
    believersCount = admirersCount || 0;
    isBeliever = believerCheck === 1;
    isSubscribed = !!(subExpiry && Number(subExpiry) > Date.now());
    profileData = pData;
  } else {
    profileData = {
      displayName: username,
      profileImage: '',
      coverImage: '',
      bio: 'Creating sounds and vision in the studio.',
      studioAccessMode: 'believers',
      studioNowCreating: 'Mixing album stems and working on visual concepts.',
      studioVibe: 'calm',
      allowStudioChat: true,
      subscriptionPrice: 199,
      artifacts: [],
      videoRate: 100,
      audioRate: 50,
      isVerified: true,
    };
    isLive = true;
    isBeliever = true;
  }

  return (
    <ArtistStudioClient
      creatorUsername={username}
      creatorDisplayName={profileData.displayName || username}
      creatorProfileImage={profileData.profileImage || ''}
      creatorBio={profileData.bio || ''}
      isVerified={!!profileData.isVerified}
      studioAccessMode={profileData.studioAccessMode || 'believers'}
      studioNowCreating={profileData.studioNowCreating || ''}
      studioVibe={profileData.studioVibe || 'calm'}
      allowStudioChat={profileData.allowStudioChat !== false}
      subscriptionPrice={profileData.subscriptionPrice || 199}
      artifacts={profileData.artifacts || []}
      videoRate={profileData.videoRate || 100}
      audioRate={profileData.audioRate || 50}
      isLive={isLive}
      isOwner={isOwner}
      isBelieverInitial={isBeliever}
      isSubscribedInitial={isSubscribed}
      believersCountInitial={believersCount}
      visitor={{
        userId: userId || null,
        email: email || null,
        username: visitorUsername || null,
        isLoggedIn: !!userId,
      }}
    />
  );
}

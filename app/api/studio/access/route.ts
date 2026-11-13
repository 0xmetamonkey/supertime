import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { currentUser } from '@clerk/nextjs/server';
import { getCachedCreatorProfileData } from '@/app/actions';

export async function GET(req: NextRequest) {
  try {
    const username = req.nextUrl.searchParams.get('username')?.toLowerCase();
    if (!username) {
      return NextResponse.json({ error: 'Username required' }, { status: 400 });
    }

    if (!process.env.KV_URL) {
      // Mock/fallback for local dev without KV
      return NextResponse.json({
        hasAccess: true,
        accessMode: 'believers',
        isOwner: false,
        isBeliever: true,
        isSubscribed: false,
        nowCreating: 'Studio Sandbox',
        studioVibe: 'calm',
        allowChat: true,
        isLive: true,
        believersCount: 12,
        subscriptionPrice: 199,
        creator: {
          username,
          displayName: username,
          profileImage: '',
        },
      });
    }

    const ownerEmail = await kv.get<string>(`owner:${username}`);
    if (!ownerEmail) {
      return NextResponse.json({ error: 'Creator not found' }, { status: 404 });
    }

    const user = await currentUser();
    const visitorEmail = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    const visitorUsername = user?.username || visitorEmail?.split('@')[0] || 'Believer';

    const isOwner = !!(visitorEmail && ownerEmail.toLowerCase() === visitorEmail);

    // Fetch creator profile data
    const profile = await getCachedCreatorProfileData(ownerEmail);
    const [liveStatus, admirersCount, isBelieverMember, expiryTimestamp] = await Promise.all([
      kv.get<boolean>(`user:${ownerEmail}:isLive`),
      kv.scard(`admirers:${username}`),
      visitorEmail ? kv.sismember(`admirers:${username}`, visitorEmail) : 0,
      visitorEmail ? kv.get<number>(`subscription:${username}:${visitorEmail}`) : null,
    ]);

    const isBeliever = isBelieverMember === 1;
    const isSubscribed = !!(expiryTimestamp && Number(expiryTimestamp) > Date.now());
    const isLive = liveStatus === null ? true : !!liveStatus;

    const accessMode = (profile.studioAccessMode || 'believers') as 'solitude' | 'believers' | 'circle' | 'open';
    const nowCreating = profile.studioNowCreating || '';
    const studioVibe = profile.studioVibe || 'calm';
    const allowChat = profile.allowStudioChat !== false;
    const subscriptionPrice = profile.subscriptionPrice || 199;

    let hasAccess = false;
    let restrictionReason: 'none' | 'solitude' | 'believer_required' | 'circle_required' = 'none';

    if (isOwner) {
      hasAccess = true;
    } else if (accessMode === 'open') {
      hasAccess = true;
    } else if (accessMode === 'believers') {
      if (isBeliever || isSubscribed) {
        hasAccess = true;
      } else {
        restrictionReason = 'believer_required';
      }
    } else if (accessMode === 'circle') {
      if (isSubscribed) {
        hasAccess = true;
      } else {
        restrictionReason = 'circle_required';
      }
    } else if (accessMode === 'solitude') {
      restrictionReason = 'solitude';
      hasAccess = false;
    }

    const response = NextResponse.json({
      hasAccess,
      accessMode,
      restrictionReason,
      isOwner,
      isBeliever,
      isSubscribed,
      nowCreating,
      studioVibe,
      allowChat,
      isLive,
      believersCount: admirersCount || 0,
      subscriptionPrice,
      creator: {
        username,
        displayName: profile.displayName || username,
        profileImage: profile.profileImage || '',
        bio: profile.bio || '',
      },
      viewer: {
        email: visitorEmail || null,
        username: visitorUsername,
        isLoggedIn: !!visitorEmail,
      },
    });

    response.headers.set('Cache-Control', 'no-store, max-age=0');
    return response;
  } catch (error) {
    console.error('[Studio Access API] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

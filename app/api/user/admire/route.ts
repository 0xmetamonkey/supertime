import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser } from '@clerk/nextjs/server';
import { resolveUsername } from '@/app/actions';
import { sendDataPush } from '@/app/lib/push';

const hasKV = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

export async function GET(req: NextRequest) {
  const username = req.nextUrl.searchParams.get('username');
  const includeList = req.nextUrl.searchParams.get('list') === 'true';
  if (!username) return NextResponse.json({ count: 0, admirers: [] });

  let count = 0;
  let isAdmiring = false;
  let admirers: { email: string; username: string | null }[] = [];

  if (process.env.KV_URL) {
    count = await kv.scard(`admirers:${username}`);
    const user = await currentUser();
    const email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    if (email) {
      isAdmiring = (await kv.sismember(`admirers:${username}`, email)) === 1;
    }

    if (includeList) {
      const emails = await kv.smembers(`admirers:${username}`);
      admirers = await Promise.all(
        emails.map(async (email) => {
          const resolvedName = await kv.get<string>(`user:${email.toLowerCase().trim()}:username`);
          return { email, username: resolvedName };
        })
      );
    }
  }

  const response = NextResponse.json({
    count,
    isAdmiring,
    admirers,
    believersCount: count,
    isBelieving: isAdmiring,
    believers: admirers,
  });

  // Cache for 30 seconds at the edge
  response.headers.set('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');

  return response;
}

export async function POST(req: NextRequest) {
  const user = await currentUser();
  const email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();
  if (!user || !email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { username, action } = await req.json();
  if (!username || typeof username !== 'string') {
    return NextResponse.json({ error: 'Username required' }, { status: 400 });
  }

  const targetNormalized = username.trim().toLowerCase();
  const shouldAdd = action === 'admire' || action === 'believe';

  if (process.env.KV_URL || hasKV) {
    let addedCount = 0;
    if (shouldAdd) {
      addedCount = await kv.sadd(`admirers:${username}`, email);
    } else {
      await kv.srem(`admirers:${username}`, email);
    }
    const count = await kv.scard(`admirers:${username}`);

    // Notify the creator when a new believer joins (skip self-notifications)
    if (shouldAdd && addedCount > 0) {
      try {
        const claimed = await resolveUsername(email).catch(() => null);
        const believerName = claimed || user?.username || email.split('@')[0];

        if (believerName.toLowerCase() !== targetNormalized) {
          const notifId = 'believer-' + Math.random().toString(36).slice(2);
          const timestamp = Date.now();
          const profileUrl = `/${encodeURIComponent(believerName)}`;

          // 1. In-app realtime notification via Ably
          const apiKey = process.env.ABLY_API_KEY;
          if (apiKey) {
            try {
              const ably = new (await import('ably')).Rest(apiKey);
              await ably.channels.get(`user:${targetNormalized}`).publish('notification', {
                id: notifId,
                type: 'believer',
                from: believerName,
                to: targetNormalized,
                believersCount: count,
                timestamp,
              });
            } catch (ablyErr) {
              console.error('[Admire API] Ably notify failed:', ablyErr);
            }
          }

          // 2. Background Web Push notification via FCM (use `caller`, never reserved key `from`)
          try {
            const pushResult = await sendDataPush(
              targetNormalized,
              {
                type: 'believer',
                messageId: notifId,
                title: `✨ ${believerName} believed in you!`,
                body: `You now have ${count} ${count === 1 ? 'believer' : 'believers'} on Supertime.`,
                caller: String(believerName),
                to: targetNormalized,
                believersCount: String(count),
                url: profileUrl,
              },
              { ttlSeconds: 3600 }
            );
            if (pushResult.sent === 0) {
              console.warn(`[Admire API] Push not delivered to @${targetNormalized}:`, pushResult.errors);
            }
          } catch (pushErr) {
            console.error('[Admire API] FCM push failed:', pushErr);
          }
        }
      } catch (notifyErr) {
        console.error('[Admire API] Notification dispatch failed:', notifyErr);
      }
    }

    return NextResponse.json({
      success: true,
      count,
      isAdmiring: shouldAdd,
      believersCount: count,
      isBelieving: shouldAdd,
    });
  }

  return NextResponse.json({ success: true, count: 0, believersCount: 0, isBelieving: false });
}

import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { chatRatelimit } from '@/app/lib/ratelimit';
import { trackPlatformEvent } from '@/app/lib/analytics';

const MAX_MESSAGES = 200;
const TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const hasKV = !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const rawTo = typeof body?.to === 'string' ? body.to.trim() : '';
    const pingType: 'free' | 'paid' = body?.type === 'paid' ? 'paid' : 'free';
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
    const parsedDuration = Number(body?.duration);
    const duration =
      Number.isFinite(parsedDuration) && parsedDuration > 0 && parsedDuration <= 120
        ? Math.round(parsedDuration)
        : 15;

    if (!rawTo) {
      return NextResponse.json({ error: 'Missing target recipient "to"' }, { status: 400 });
    }

    const toNormalized = rawTo.toLowerCase();
    if (matchesIdentity(toNormalized, identity)) {
      return NextResponse.json({ error: "You can't ping yourself" }, { status: 400 });
    }

    const identifier = identity.email || req.headers.get('x-forwarded-for') || 'anonymous';
    const { success: withinLimit } = await chatRatelimit.limit(`ping:${identifier}`);
    if (!withinLimit) {
      return NextResponse.json({ error: 'Too many pings. Please wait a moment.' }, { status: 429 });
    }

    const from = identity.usernames[0] || identity.email.split('@')[0];
    const fromNormalized = from.toLowerCase();
    const pingId = 'ping-' + Math.random().toString(36).slice(2);
    const timestamp = Date.now();
    const typeLabel = pingType === 'paid' ? 'Paid' : 'Free';
    const summaryText = rawMessage
      ? `⚡ Ping (${typeLabel} · ${duration}m): ${rawMessage}`
      : `⚡ Pinged for a ${typeLabel} ${duration}m sesh`;

    const pingPayload = {
      id: pingId,
      type: 'ping',
      pingType,
      from,
      to: toNormalized,
      message: rawMessage || `${typeLabel} Sesh Request (${duration}m)`,
      duration,
      timestamp,
    };

    const dmMessage = {
      id: pingId,
      from,
      fromEmail: identity.email || '',
      text: summaryText,
      timestamp,
      status: 'sent' as const,
      type: 'ping' as const,
      meta: {
        pingType,
        duration,
        note: rawMessage,
      },
    };

    const participants = [fromNormalized, toNormalized].sort();
    const chatKey = `chat:dm:${participants.join(':')}`;
    const dmChannelName = `dm:${participants.join(':')}`;

    // 1. Persist ping as a structured message in the DM conversation
    if (hasKV) {
      try {
        const existing = (await kv.get<Record<string, unknown>[]>(chatKey)) || [];
        const updated = [...existing.slice(-(MAX_MESSAGES - 1)), dmMessage];
        await kv.set(chatKey, updated, { ex: TTL_SECONDS });
        // Ensure conversation reappears in recipient's inbox if previously deleted
        await kv.srem(`chat:deleted:${toNormalized}`, fromNormalized).catch(() => {});
        await kv.srem(`chat:deleted:${fromNormalized}`, toNormalized).catch(() => {});
      } catch (kvErr) {
        console.error('[Ping API] KV DM persist error:', kvErr);
      }
    }

    // 2. Send Realtime Notification + DM message via Ably
    try {
      const apiKey = process.env.ABLY_API_KEY;
      if (apiKey) {
        const ably = new (await import('ably')).Rest(apiKey);
        await Promise.allSettled([
          ably.channels.get(dmChannelName).publish('message', dmMessage),
          ably.channels.get(`user:${toNormalized}`).publish('notification', pingPayload),
        ]);
      }
    } catch (ablyErr) {
      console.error('[Ping API] Ably error:', ablyErr);
    }

    // 3. Send System Push Notification via Firebase FCM (check all token key conventions)
    if (hasKV) {
      try {
        const [directToken, userToken, ownerEmail] = await Promise.all([
          kv.get<string>(`fcm_token:${toNormalized}`),
          kv.get<string>(`user:${toNormalized}:fcm_token`),
          kv.get<string>(`owner:${toNormalized}`),
        ]);

        const emailToken = ownerEmail
          ? await kv.get<string>(`user:${ownerEmail.toLowerCase()}:fcm_token`)
          : null;

        const tokens = Array.from(
          new Set(
            [directToken, userToken, emailToken].filter(
              (t): t is string => typeof t === 'string' && t.trim().length > 0
            )
          )
        );

        if (tokens.length > 0) {
          const { messaging } = await import('@/app/lib/firebase-admin');
          if (messaging) {
            const inboxLink = `/dashboard?tab=inbox&to=${encodeURIComponent(from)}`;
            await Promise.allSettled(
              tokens.map((token) =>
                messaging.send({
                  token,
                  notification: {
                    title: `⚡ Ping from @${from}`,
                    body: rawMessage
                      ? `${typeLabel} ${duration}m sesh: "${rawMessage.slice(0, 80)}"`
                      : `Requested a ${typeLabel.toLowerCase()} ${duration}m sesh with you`,
                  },
                  data: {
                    type: 'ping',
                    from,
                    to: toNormalized,
                    pingType,
                    duration: String(duration),
                    url: inboxLink,
                  },
                  webpush: {
                    fcmOptions: {
                      link: inboxLink,
                    },
                  },
                })
              )
            );
          }
        }
      } catch (fcmErr) {
        console.error('[Ping API] FCM push error:', fcmErr);
      }
    }

    void trackPlatformEvent({
      type: 'ping_sent',
      path: `/${toNormalized}`,
      actorEmail: identity.email,
      actorUsername: from,
      targetUsername: toNormalized,
      label: `${typeLabel} · ${duration}m`,
    });

    return NextResponse.json({ success: true, ping: pingPayload, dmMessage });
  } catch (error: unknown) {
    console.error('[Ping API] Server Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to send ping';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

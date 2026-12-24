import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { trackPlatformEvent } from '@/app/lib/analytics';
import { chatRatelimit } from '@/app/lib/ratelimit';
import { sendDataPush } from '@/app/lib/push';

const MAX_MESSAGES = 200;
const TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const hasKV = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const rawTo = typeof body?.to === 'string' ? body.to.trim() : '';
    const pingType: 'free' | 'paid' = body?.type === 'paid' ? 'paid' : 'free';
    const callMode: 'audio' | 'video' = body?.callMode === 'audio' ? 'audio' : 'video';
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
      return NextResponse.json({ error: 'Too many pings. Wait a few seconds.' }, { status: 429 });
    }

    // Resolve recipient's actual per-minute rate if Paid Sesh
    let rate = 0;
    if (pingType === 'paid') {
      const defaultRate = callMode === 'video' ? 100 : 50;
      rate = defaultRate;
      if (hasKV) {
        try {
          const ownerEmail = await kv.get<string>(`owner:${toNormalized}`);
          if (ownerEmail) {
            const storedRate = await kv.get<number | string>(
              `user:${ownerEmail}:rate:${callMode}`
            );
            if (storedRate !== null && storedRate !== undefined) {
              const parsed = Number(storedRate);
              if (Number.isFinite(parsed) && parsed >= 0) rate = parsed;
            }
          }
        } catch {
          // Fallback to default rate
        }
      }
    }

    const from = identity.usernames[0] || identity.email.split('@')[0];
    const fromNormalized = from.toLowerCase();
    const pingId = 'ping-' + Math.random().toString(36).slice(2);
    const timestamp = Date.now();
    const typeLabel = pingType === 'paid' ? 'Paid' : 'Free';
    const modeLabel = callMode === 'video' ? 'Video' : 'Audio';
    const rateTag = pingType === 'paid' ? ` · ₹${rate}/m` : '';
    const summaryPrefix = `⚡ BUZZ · ${typeLabel} ${duration}m ${modeLabel} Sesh${rateTag}`;
    const summaryText = rawMessage ? `${summaryPrefix} — "${rawMessage}"` : summaryPrefix;

    const pingPayload = {
      id: pingId,
      type: 'ping',
      pingType,
      callMode,
      duration,
      rate,
      from,
      to: toNormalized,
      message: rawMessage || `${typeLabel} ${duration}m ${modeLabel} Sesh`,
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
        callMode,
        duration,
        rate,
        note: rawMessage,
        sender: from,
        recipient: toNormalized,
      },
    };

    const participants = [fromNormalized, toNormalized].sort();
    const chatKey = `chat:dm:${participants.join(':')}`;
    const dmChannelName = `dm:${participants.join(':')}`;

    // 1. Persist ping into the DM conversation so full ping details appear in Inbox / Chat
    if (hasKV) {
      try {
        const existing = (await kv.get<Record<string, unknown>[]>(chatKey)) || [];
        const updated = [...existing.slice(-(MAX_MESSAGES - 1)), dmMessage];
        await kv.set(chatKey, updated, { ex: TTL_SECONDS });
        await Promise.all([
          kv.srem(`chat:deleted:${toNormalized}`, fromNormalized).catch(() => {}),
          kv.srem(`chat:deleted:${fromNormalized}`, toNormalized).catch(() => {}),
        ]);
      } catch (kvErr) {
        console.error('[Ping API] KV DM persist error:', kvErr);
      }
    }

    // 2. Publish realtime DM message + instant Buzz notification via Ably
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

    // 3. Send high-urgency multi-device FCM data push via shared push helper
    // Note: FCM reserves the `from` data key and rejects the message if present, so pass `caller`.
    const inboxLink = `/dashboard?tab=inbox&to=${encodeURIComponent(from)}`;
    let pushResult: { sent: number; totalTokens: number; errors: string[] } = {
      sent: 0,
      totalTokens: 0,
      errors: [],
    };
    try {
      pushResult = await sendDataPush(
        toNormalized,
        {
          type: 'ping',
          messageId: pingId,
          title: `⚡ BUZZ from @${from}!`,
          body: rawMessage
            ? `${typeLabel} ${duration}m ${modeLabel} · "${rawMessage.slice(0, 80)}"`
            : `@${from} buzzed for a ${typeLabel.toLowerCase()} ${duration}m ${modeLabel.toLowerCase()} sesh`,
          caller: String(from),
          to: toNormalized,
          pingType,
          callMode,
          duration: String(duration),
          rate: String(rate),
          note: rawMessage || '',
          url: inboxLink,
        },
        { ttlSeconds: 3600 }
      );
      if (pushResult.sent === 0) {
        console.warn(`[Ping API] Push not delivered to @${toNormalized}:`, pushResult.errors);
      }
    } catch (fcmErr) {
      console.error('[Ping API] FCM push error:', fcmErr);
    }

    void trackPlatformEvent({
      type: 'ping_sent',
      path: `/${toNormalized}`,
      actorEmail: identity.email,
      actorUsername: from,
      targetUsername: toNormalized,
      label: `${pingType} · ${callMode} · ${duration}m`,
    });

    return NextResponse.json({
      success: true,
      ping: pingPayload,
      dmMessage,
      push: { sent: pushResult.sent, totalTokens: pushResult.totalTokens },
    });
  } catch (error: unknown) {
    console.error('[Ping API] Server Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to send ping';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

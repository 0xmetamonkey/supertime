import { NextRequest, NextResponse } from 'next/server';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { trackPlatformEvent } from '@/app/lib/analytics';
import { sendDataPush } from '@/app/lib/push';

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { to, type = 'free', message = '', duration = 15 } = await req.json();

    if (!to) {
      return NextResponse.json({ error: 'Missing target recipient "to"' }, { status: 400 });
    }

    const from = identity.usernames[0] || identity.email.split('@')[0];
    const toNormalized = to.toLowerCase();

    const pingPayload = {
      id: 'ping-' + Math.random().toString(36).slice(2),
      type: 'ping',
      pingType: type, // 'free' | 'paid'
      from,
      to: toNormalized,
      message: message || (type === 'paid' ? 'Paid Session Request' : 'Free Session Request'),
      duration,
      timestamp: Date.now(),
    };

    // 1. Send Realtime Notification via Ably
    try {
      const apiKey = process.env.ABLY_API_KEY;
      if (apiKey) {
        const ably = new (await import('ably')).Rest(apiKey);
        const notifyChannel = ably.channels.get(`user:${toNormalized}`);
        await notifyChannel.publish('notification', pingPayload);
      }
    } catch (ablyErr) {
      console.error('[Ping API] Ably error:', ablyErr);
    }

    // 2. Background push to every registered device for the recipient.
    // Data-only so the service worker can route the tap to the conversation.
    try {
      const pushResult = await sendDataPush(
        toNormalized,
        {
          type: 'ping',
          title: `⚡ Ping from @${from}!`,
          body: `${from} requested a ${type.toUpperCase()} session: "${message || 'Ready to talk?'}"`,
          caller: String(from),
          to: toNormalized,
          pingType: String(type),
          duration: String(duration),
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
      label: `${type} · ${duration}m`,
    });

    return NextResponse.json({ success: true, ping: pingPayload });
  } catch (error: any) {
    console.error('[Ping API] Server Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to send ping' }, { status: 500 });
  }
}

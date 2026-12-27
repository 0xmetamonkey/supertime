import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { broadcastRatelimit, broadcastReadRatelimit, checkRateLimit } from '@/app/lib/ratelimit';
import { getIdentity } from '@/app/lib/identity';
import { trackPlatformEvent } from '@/app/lib/analytics';

// Simple API-based chat for broadcast rooms
// Messages are stored in KV with TTL and polled by clients

// channelName goes straight into a KV key, so it is restricted to the shapes the
// clients actually use: room ids and `room-<username>`.
interface BroadcastChatMessage {
  id: string;
  from: string;
  text: string;
  isTip: boolean;
  tipAmount: number;
  timestamp: number;
}

const CHANNEL_RE = /^[A-Za-z0-9_.-]{1,80}$/;
const MAX_MESSAGE_CHARS = 500;
const MAX_NAME_CHARS = 40;
const MAX_TIP_AMOUNT = 1_000_000;

function clientKey(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function sanitizeName(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME_CHARS) : '';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null as Record<string, unknown> | null);
    const { id, channelName, message, from, isTip, tipAmount } = (body || {}) as Record<string, unknown>;

    if (typeof channelName !== 'string' || !CHANNEL_RE.test(channelName)) {
      return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });
    }
    if (typeof message !== 'string' || !message.trim()) {
      return NextResponse.json({ error: 'Missing channelName or message' }, { status: 400 });
    }
    if (!(await checkRateLimit(broadcastRatelimit, clientKey(req)))) {
      return NextResponse.json({ error: 'Too many messages. Please slow down.' }, { status: 429 });
    }

    let displayName = sanitizeName(from) || 'Anonymous';
    // A signed-in viewer may only speak as themselves; guests keep their
    // Guest-xxxx handle, which the client derives from their own socket uid.
    // Skipped for anonymous posts so the identity lookup (Clerk + KV) stays off
    // the hot path for the common case.
    if (displayName !== 'Anonymous') {
      const identity = await getIdentity();
      if (identity && !identity.usernames.includes(displayName.toLowerCase())) {
        displayName = identity.usernames[0];
      }
    }

    const amount = Number(tipAmount);
    const newMessage = {
      id: typeof id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? id : Math.random().toString(36).slice(2),
      from: displayName,
      text: message.slice(0, MAX_MESSAGE_CHARS),
      isTip: Boolean(isTip),
      tipAmount: isTip && Number.isFinite(amount) ? Math.max(0, Math.min(MAX_TIP_AMOUNT, Math.round(amount))) : 0,
      timestamp: Date.now()
    };

    // Store atomically in a Redis list (keep last 50) with 1 hour TTL.
    // Using a dedicated list key avoids WRONGTYPE collisions with legacy JSON string keys.
    const chatListKey = `broadcast:chat:list:${channelName}`;
    const pipe = kv.pipeline();
    pipe.lpush(chatListKey, newMessage);
    pipe.ltrim(chatListKey, 0, 49);
    pipe.expire(chatListKey, 3600);
    await pipe.exec();

    // Single server-side publish to Ably (client no longer double-publishes)
    try {
      const apiKey = process.env.ABLY_API_KEY;
      if (apiKey) {
        const ably = new (await import('ably')).Rest(apiKey);
        const channel = ably.channels.get(`broadcast:${channelName}`);
        await channel.publish('message', newMessage);
      }
    } catch (e) {
      console.error('[Chat API] Ably publish failed:', e);
    }

    void trackPlatformEvent({
      type: isTip ? 'tip_sent' : 'broadcast_chat',
      path: channelName.startsWith('room-') ? `/${channelName.replace(/^room-/, '')}` : `/live/${channelName}`,
      actorUsername: displayName,
      targetUsername: channelName.startsWith('room-') ? channelName.replace(/^room-/, '') : undefined,
      amount: newMessage.tipAmount > 0 ? newMessage.tipAmount : undefined,
      label: channelName,
    });

    return NextResponse.json({ success: true, messageId: newMessage.id });
  } catch (error) {
    console.error('[Chat API] Error:', error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const channelName = req.nextUrl.searchParams.get('channelName');
    const since = parseInt(req.nextUrl.searchParams.get('since') || '0');

    if (!channelName || !CHANNEL_RE.test(channelName)) {
      return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });
    }
    // Viewers poll this; keep a scripted client from turning KV into the bill,
    // without throttling the room's own 2-3s poll loops out of chat.
    if (!(await checkRateLimit(broadcastReadRatelimit, clientKey(req)))) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    const chatListKey = `broadcast:chat:list:${channelName}`;
    const listMessages = await kv.lrange<BroadcastChatMessage>(chatListKey, 0, 49) || [];
    // lpush stores newest first; reverse back to chronological order
    const messages = listMessages.length > 0
      ? [...listMessages].reverse()
      : (await kv.get<BroadcastChatMessage[]>(`broadcast:chat:${channelName}`) || []);

    // Filter messages newer than 'since' timestamp
    const newMessages = since ? messages.filter(m => m.timestamp > since) : messages;

    const response = NextResponse.json({ messages: newMessages });

    // Add 1-second cache to prevent massive surges from hitting KV for the same history
    response.headers.set('Cache-Control', 'public, s-maxage=1, stale-while-revalidate=5');

    return response;
  } catch (error) {
    console.error('[Chat API] Error:', error);
    return NextResponse.json({ error: 'Failed to get messages' }, { status: 500 });
  }
}

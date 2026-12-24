import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { kv } from '@/app/lib/kv';
import { chatRatelimit, checkRateLimit } from '@/app/lib/ratelimit';

const TEAM_CHAT_KEY = 'team:chat:supertime';
const MAX_MESSAGES = 200;
const MAX_MESSAGE_CHARS = 2000;
const TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function secretMatches(provided: unknown, expected: string): boolean {
  if (typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  // Equal-length compare first: timingSafeEqual throws on length mismatch, and
  // returning early on length is not a practical leak for a long random secret.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    const { message, secret } = await req.json().catch(() => ({}));

    // This endpoint writes to the shared team chat as the official "Supertime AI"
    // identity, so it must never accept a default. BOT_SECRET used to fall back to
    // 'supertime_dev_bot', which is readable in this public repository — anyone
    // could impersonate the platform. Unconfigured now means disabled.
    const botSecret = process.env.BOT_SECRET?.trim();
    if (!botSecret) {
      console.error('[Bot API] BOT_SECRET is not configured — endpoint disabled.');
      return NextResponse.json(
        { error: 'Bot endpoint is not configured on this deployment.' },
        { status: 503 }
      );
    }
    if (!secretMatches(secret, botSecret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const identifier = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'bot';
    if (!(await checkRateLimit(chatRatelimit, identifier))) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    if (typeof message !== 'string' || !message.trim()) {
      return NextResponse.json({ error: 'Missing message' }, { status: 400 });
    }

    const newMessage = {
      id: `bot-${Math.random().toString(36).slice(2)}`,
      from: 'Supertime AI',
      fromEmail: 'bot@supertime.wtf',
      text: message.slice(0, MAX_MESSAGE_CHARS),
      timestamp: Date.now(),
    };

    // 1. Persist to KV
    const existing = (await kv.get<any[]>(TEAM_CHAT_KEY)) || [];
    const updated = [...existing.slice(-(MAX_MESSAGES - 1)), newMessage];
    await kv.set(TEAM_CHAT_KEY, updated, { ex: TTL_SECONDS });

    // 2. Publish to Ably
    try {
      const apiKey = process.env.ABLY_API_KEY;
      if (apiKey) {
        const ably = new (await import('ably')).Rest(apiKey);
        const channel = ably.channels.get('team:supertime');
        await channel.publish('message', newMessage);
      }
    } catch (e) {
      console.error('[Bot API] Ably publish failed:', e);
    }

    return NextResponse.json({ success: true, messageId: newMessage.id });
  } catch (error) {
    console.error('[Bot API] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

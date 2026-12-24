import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { waitlistRatelimit, checkRateLimit } from '@/app/lib/ratelimit';
import { trackPlatformEvent } from '@/app/lib/analytics';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const MAX_WAITLIST_ENTRIES = 20000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null as Record<string, unknown> | null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';

    if (!email) {
      return NextResponse.json({ error: 'Email required' }, { status: 400 });
    }
    // Unvalidated strings here meant the list filled with junk rows that no
    // marketing send can use, and `email` is used as a set member verbatim.
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return NextResponse.json({ error: 'That email does not look right' }, { status: 400 });
    }

    const identifier =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!(await checkRateLimit(waitlistRatelimit, identifier))) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    if (process.env.KV_REST_API_URL) {
      // sadd is the dedupe signal; only append a row for a genuinely new address
      // so scripted submissions cannot grow the list without bound.
      const added = await kv.sadd('waitlist_emails', email);
      if (added > 0) {
        const timestamp = Date.now();
        const entry = { email, name, timestamp, source: 'waitlist' };
        await kv.lpush('waitlist', JSON.stringify(entry));
        await kv.ltrim('waitlist', 0, MAX_WAITLIST_ENTRIES - 1);
      }
    }

    void trackPlatformEvent({
      type: 'waitlist_join',
      path: '/',
      actorEmail: email,
      label: name || email,
    });

    return NextResponse.json({ success: true, message: 'You\'re on the list!' });
  } catch (error) {
    console.error('Waitlist error:', error);
    return NextResponse.json({ error: 'Failed to join' }, { status: 500 });
  }
}

export async function GET() {
  try {
    if (process.env.KV_REST_API_URL) {
      const count = await kv.scard('waitlist_emails');
      return NextResponse.json({ count: count || 0 });
    }
    return NextResponse.json({ count: 0 });
  } catch {
    return NextResponse.json({ count: 0 });
  }
}

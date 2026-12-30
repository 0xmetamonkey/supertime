import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { kv, hasKV } from '@/app/lib/kv';

export async function POST(req: NextRequest) {
  if (!hasKV) {
    return NextResponse.json({ ok: true, tracked: false });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const event = body?.event === 'installed' ? 'installed' : 'standalone_open';
    const rawDeviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim().slice(0, 64) : '';

    const ops: Promise<unknown>[] = [];

    if (event === 'installed') {
      ops.push(kv.incr('analytics:pwa_installs').catch(() => 0));
    }

    if (rawDeviceId) {
      ops.push(kv.sadd('analytics:pwa_devices', rawDeviceId).catch(() => 0));
    }

    const user = await currentUser().catch(() => null);
    const email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase().trim();
    if (email) {
      ops.push(kv.sadd('analytics:pwa_users', email).catch(() => 0));
    }

    await Promise.all(ops);
    return NextResponse.json({ ok: true, tracked: true });
  } catch (err) {
    console.error('[PWA Track API] Error:', err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { savePushToken } from '@/app/lib/push';

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { token, username } = await req.json();

    if (!token || !username) {
      return NextResponse.json({ error: 'Missing token or username' }, { status: 400 });
    }

    // Users may only register push tokens for themselves.
    if (!matchesIdentity(username, identity)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await savePushToken([username, identity.email, ...identity.usernames], token);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Push Register API] Error:', error);
    return NextResponse.json({ error: 'Failed to register token' }, { status: 500 });
  }
}

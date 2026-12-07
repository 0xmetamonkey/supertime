import { NextRequest, NextResponse } from 'next/server';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { getPushTokens, sendDataPush } from '@/app/lib/push';

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const requestedTarget = typeof body?.username === 'string' ? body.username : null;

    if (requestedTarget && !matchesIdentity(requestedTarget, identity)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const targets = requestedTarget
      ? [requestedTarget, identity.email, ...identity.usernames]
      : [identity.email, ...identity.usernames];

    console.log('[Test Push API] Looking up tokens for targets:', targets);
    const { tokens } = await getPushTokens(targets);
    console.log('[Test Push API] Tokens found:', tokens.length, tokens.map(t => t.substring(0, 20) + '...'));
    const channelName = `test-call-${Date.now()}`;
    const result = await sendDataPush(
      targets,
      {
        action: 'incoming-call',
        title: 'Incoming Video Call',
        body: 'Test ring from Supertime PWA',
        channelName,
        caller: identity.usernames[0] || identity.email,
        fromName: 'Supertime Test',
        to: identity.usernames[0] || identity.email,
        callType: 'video',
      },
      { ttlSeconds: 30 }
    );

    if (result.sent === 0) {
      return NextResponse.json(
        {
          error:
            result.errors[0] ||
            'No active push subscriptions found for your account on any device.',
          tokensFound: tokens.length,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      sent: result.sent,
      totalTokens: result.totalTokens,
    });
  } catch (error: unknown) {
    console.error('[Test Push API] Error:', error);
    const msg = error instanceof Error ? error.message : 'Failed to send test push';
    return NextResponse.json(
      { error: msg },
      { status: 500 }
    );
  }
}

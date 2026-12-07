import { NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { currentUser } from '@clerk/nextjs/server';
import { savePushToken } from '@/app/lib/push';

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { token } = await req.json();
    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 });
    }

    console.log('[Push-Token API] Saving token for user:', {
      userId: user.id,
      email: user.emailAddresses[0]?.emailAddress,
      username: user.username,
      tokenPrefix: token.substring(0, 20) + '...',
    });

    const email = user.emailAddresses[0]?.emailAddress?.toLowerCase();
    let resolvedUsername: string | null = null;

    if (email) {
      resolvedUsername =
        (await kv.get<string>(`user:${email}:username`)) ||
        (await kv.get<string>(`email:${email}:username`));
      console.log('[Push-Token API] Resolved username:', resolvedUsername);
    }

    const savedFor = await savePushToken(
      [user.id, email, resolvedUsername, user.username],
      token
    );

    console.log('[Push-Token API] Token saved for:', savedFor);
    return NextResponse.json({ success: true, savedFor });
  } catch (error) {
    console.error('Error saving push token:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

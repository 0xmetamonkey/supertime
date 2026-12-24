import { NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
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

    const email = user.emailAddresses[0]?.emailAddress?.toLowerCase();
    let resolvedUsername: string | null = null;

    if (email) {
      resolvedUsername =
        (await kv.get<string>(`user:${email}:username`)) ||
        (await kv.get<string>(`email:${email}:username`));
    }

    const savedFor = await savePushToken(
      [user.id, email, resolvedUsername, user.username],
      token
    );

    return NextResponse.json({ success: true, savedFor });
  } catch (error) {
    console.error('Error saving push token:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { getFeedPage } from '@/app/lib/feed';
import { resolveUsername } from '@/app/actions';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get('cursor');
    const limitParam = searchParams.get('limit');
    const filter = searchParams.get('filter');
    const query = searchParams.get('q');
    const username = searchParams.get('username');
    const sinceParam = searchParams.get('since');

    let viewerEmail: string | null = null;
    let viewerUsername: string | null = null;

    try {
      const { userId, sessionClaims } = await auth();
      if (userId) {
        viewerEmail =
          (sessionClaims as { email?: string } | undefined)?.email?.toLowerCase().trim() || null;
        if (!viewerEmail) {
          const user = await currentUser();
          viewerEmail = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase().trim() || null;
        }
        if (viewerEmail) {
          viewerUsername = await resolveUsername(viewerEmail);
        }
      }
    } catch {
      // Public feed must still work if auth lookup fails transiently
    }

    const page = await getFeedPage({
      cursor,
      limit: limitParam ? Number(limitParam) : 10,
      filter,
      query,
      username,
      since: sinceParam ? Number(sinceParam) : null,
      viewerEmail,
      viewerUsername,
    });

    return NextResponse.json(page, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[GET /api/feed] Error:', error);
    return NextResponse.json({ error: 'Failed to load feed' }, { status: 500 });
  }
}

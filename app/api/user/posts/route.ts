import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { auth, currentUser } from "@clerk/nextjs/server";
import { resolveUsername } from '@/app/actions';

async function resolveAuthenticatedUsername(): Promise<{ username: string | null; reason?: 'unauthorized' | 'no_email' | 'no_username' }> {
  const [user, authState] = await Promise.all([currentUser(), auth()]);
  if (!user && !authState?.userId) {
    return { username: null, reason: 'unauthorized' };
  }

  const candidateEmails = new Set<string>();
  const primaryEmail = user?.primaryEmailAddress?.emailAddress?.toLowerCase().trim();
  if (primaryEmail) candidateEmails.add(primaryEmail);

  for (const addr of user?.emailAddresses || []) {
    const normalized = addr?.emailAddress?.toLowerCase().trim();
    if (normalized) candidateEmails.add(normalized);
  }

  const claimsEmail = (authState?.sessionClaims?.email as string | undefined)?.toLowerCase().trim();
  if (claimsEmail) candidateEmails.add(claimsEmail);

  if (candidateEmails.size === 0) {
    return { username: null, reason: 'no_email' };
  }

  for (const email of candidateEmails) {
    const resolved = await resolveUsername(email);
    if (resolved) {
      return { username: resolved.toLowerCase() };
    }
  }

  // Fallback: verify owner:<clerk_username> matches one of the signed-in user's emails
  if (process.env.KV_URL && user?.username) {
    const handle = user.username.toLowerCase().trim();
    const ownerEmail = (await kv.get<string>(`owner:${handle}`))?.toLowerCase().trim();
    if (ownerEmail && candidateEmails.has(ownerEmail)) {
      await kv.set(`user:${ownerEmail}:username`, handle);
      return { username: handle };
    }
  }

  return { username: null, reason: 'no_username' };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get('username');
    if (!username) return NextResponse.json({ error: 'Missing username' }, { status: 400 });

    if (!process.env.KV_URL) {
      return NextResponse.json({ posts: [] });
    }

    const key = `user_posts:${username.toLowerCase()}`;
    const posts = (await kv.get<any[]>(key)) || [];

    return NextResponse.json({ posts });
  } catch (error) {
    console.error('Error fetching posts:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { username, reason } = await resolveAuthenticatedUsername();
    if (reason === 'unauthorized') {
      return NextResponse.json({ error: 'Please sign in to publish a post.' }, { status: 401 });
    }
    if (reason === 'no_email') {
      return NextResponse.json({ error: 'No verified email found for your account.' }, { status: 400 });
    }
    if (!username) {
      return NextResponse.json({ error: 'Please claim a username before publishing posts.' }, { status: 400 });
    }
    if (!process.env.KV_URL) {
      return NextResponse.json({ error: 'Post storage is not configured.' }, { status: 503 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const { action, post, postId } = body || {};
    const key = `user_posts:${username}`;
    let posts = (await kv.get<any[]>(key)) || [];

    if (action === 'upsert') {
      if (!post || typeof post !== 'object') {
        return NextResponse.json({ error: 'Invalid post payload.' }, { status: 400 });
      }

      const title = typeof post.title === 'string' ? post.title.trim() : '';
      const content = typeof post.content === 'string' ? post.content.trim() : '';
      const imageUrl = typeof post.imageUrl === 'string' ? post.imageUrl.trim() : '';
      const audioUrl = typeof post.audioUrl === 'string' ? post.audioUrl.trim() : '';
      const videoUrl = typeof post.videoUrl === 'string' ? post.videoUrl.trim() : '';

      if (!title && !content && !imageUrl && !audioUrl && !videoUrl) {
        return NextResponse.json({ error: 'Post content or media is required.' }, { status: 400 });
      }

      const normalizedId = String(post.id || Date.now());
      const now = Date.now();
      const existingIndex = posts.findIndex((p) => String(p.id) === normalizedId);

      const normalizedPost = {
        ...post,
        id: normalizedId,
        title: title || 'Untitled Post',
        content,
        imageUrl: imageUrl || undefined,
        audioUrl: audioUrl || undefined,
        videoUrl: videoUrl || undefined,
        isLocked: Boolean(post.isLocked),
      };

      if (existingIndex >= 0) {
        posts[existingIndex] = {
          ...posts[existingIndex],
          ...normalizedPost,
          createdAt: posts[existingIndex].createdAt || now,
          updatedAt: now,
        };
      } else {
        posts.unshift({
          ...normalizedPost,
          createdAt: Number(post.createdAt) || now,
        });
      }

      await kv.set(key, posts);
      const savedPost = existingIndex >= 0 ? posts[existingIndex] : posts[0];
      return NextResponse.json({ success: true, post: savedPost, posts });
    } else if (action === 'delete') {
      if (!postId) {
        return NextResponse.json({ error: 'Missing postId' }, { status: 400 });
      }
      posts = posts.filter((p) => String(p.id) !== String(postId));
      await kv.set(key, posts);
      return NextResponse.json({ success: true, posts });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('Error modifying posts:', error);
    return NextResponse.json({ error: 'Failed to save post. Please try again.' }, { status: 500 });
  }
}

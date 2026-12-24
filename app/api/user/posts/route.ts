import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { auth, currentUser } from '@clerk/nextjs/server';
import Ably from 'ably';
import { kv, hasKV } from '@/app/lib/kv';
import { resolveUsername } from '@/app/actions';
import {
  EPHEMERAL_MEDIA_TTL_MS,
  postContentHasImage,
  resolvePostMediaExpiry,
} from '@/app/lib/feedTypes';

type StoredUserPost = Record<string, unknown> & {
  id?: string | number;
  title?: string;
  content?: string;
  imageUrl?: string;
  audioUrl?: string;
  videoUrl?: string;
  isLocked?: boolean;
  isPermanent?: boolean;
  expiresAt?: number | null;
  imageExpired?: boolean;
  createdAt?: number;
  updatedAt?: number;
};

async function broadcastFeedEvent(
  event: 'post-created' | 'post-updated' | 'post-deleted',
  payload: Record<string, unknown>
) {
  const apiKey = process.env.ABLY_API_KEY;
  if (!apiKey) return;
  try {
    const rest = new Ably.Rest(apiKey);
    await rest.channels.get('global-feed').publish(event, payload);
  } catch (err) {
    console.warn('[Feed] Ably broadcast skipped:', err);
  }
}

async function resolveAuthenticatedUsername(): Promise<{
  username: string | null;
  reason?: 'unauthorized' | 'no_email' | 'no_username';
}> {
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
  if (hasKV && user?.username) {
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

    if (!hasKV) {
      return NextResponse.json({ posts: [] });
    }

    const key = `user_posts:${username.toLowerCase()}`;
    const rawPosts = (await kv.get<StoredUserPost[]>(key)) || [];
    const now = Date.now();
    const posts = rawPosts
      .map((p) => resolvePostMediaExpiry(p, now))
      .filter((p): p is StoredUserPost => p !== null);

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
    if (!hasKV) {
      return NextResponse.json({ error: 'Post storage is not configured.' }, { status: 503 });
    }

    let body: { action?: string; post?: Record<string, unknown>; postId?: string | number };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const { action, post, postId } = body || {};
    const normalizedUsername = username.toLowerCase();
    const key = `user_posts:${normalizedUsername}`;

    let posts = (await kv.get<StoredUserPost[]>(key)) || [];
    let savedPost: StoredUserPost | null = null;
    let feedEvent: 'post-created' | 'post-updated' | 'post-deleted' = 'post-updated';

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

      const now = Date.now();
      const targetId = String(post.id || now);
      const existingIndex = posts.findIndex((p) => String(p.id) === targetId);

      const normalizedPost: Partial<StoredUserPost> = {
        ...post,
        id: targetId,
        title: title || 'Untitled Post',
        content,
        imageUrl: imageUrl || undefined,
        audioUrl: audioUrl || undefined,
        videoUrl: videoUrl || undefined,
        isLocked: Boolean(post.isLocked),
      };

      if (existingIndex >= 0) {
        const existing = posts[existingIndex];
        const mergedContent =
          typeof normalizedPost.content === 'string' ? normalizedPost.content : existing.content;
        const mergedImageUrl =
          normalizedPost.imageUrl !== undefined ? normalizedPost.imageUrl : existing.imageUrl;
        const hasImage = postContentHasImage(mergedContent, mergedImageUrl);

        let nextIsPermanent = existing.isPermanent;
        let nextExpiresAt = existing.expiresAt ?? null;

        if (post.isPermanent === true) {
          nextIsPermanent = true;
          nextExpiresAt = null;
        } else if (post.isPermanent === false) {
          nextIsPermanent = false;
          if (hasImage) {
            const existingExp = typeof existing.expiresAt === 'number' ? existing.expiresAt : 0;
            nextExpiresAt = existingExp > now ? existingExp : now + EPHEMERAL_MEDIA_TTL_MS;
          } else {
            nextExpiresAt = null;
          }
        }

        const entry: StoredUserPost = {
          ...existing,
          ...normalizedPost,
          id: targetId,
          isPermanent: nextIsPermanent,
          expiresAt: nextExpiresAt,
          imageExpired: post.isPermanent === true ? false : existing.imageExpired,
          createdAt: existing.createdAt || now,
          updatedAt: now,
        };
        savedPost = entry;
        posts[existingIndex] = entry;
        feedEvent = 'post-updated';
      } else {
        const hasImage = postContentHasImage(content, imageUrl || undefined);
        const isPermanent = post.isPermanent === true;
        const expiresAt = hasImage && !isPermanent ? now + EPHEMERAL_MEDIA_TTL_MS : null;

        const entry: StoredUserPost = {
          ...normalizedPost,
          id: targetId,
          isPermanent,
          expiresAt,
          createdAt: Number(post.createdAt) || now,
        };
        savedPost = entry;
        posts.unshift(entry);
        feedEvent = 'post-created';
      }
    } else if (action === 'delete') {
      if (!postId) {
        return NextResponse.json({ error: 'Missing postId' }, { status: 400 });
      }
      posts = posts.filter((p) => String(p.id) !== String(postId));
      feedEvent = 'post-deleted';
    } else {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    await kv.set(key, posts);
    revalidateTag('global-feed', 'max');

    void broadcastFeedEvent(feedEvent, {
      username: normalizedUsername,
      postId: savedPost ? savedPost.id : String(postId || ''),
      createdAt: savedPost ? savedPost.createdAt : Date.now(),
    });

    return NextResponse.json({ success: true, post: savedPost, posts });
  } catch (error) {
    console.error('Error modifying posts:', error);
    return NextResponse.json({ error: 'Failed to save post. Please try again.' }, { status: 500 });
  }
}

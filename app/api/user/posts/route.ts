import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { revalidateTag } from 'next/cache';
import { currentUser } from "@clerk/nextjs/server";
import Ably from 'ably';
import {
  EPHEMERAL_MEDIA_TTL_MS,
  postContentHasImage,
  resolvePostMediaExpiry,
} from '@/app/lib/feedTypes';

async function broadcastFeedEvent(event: 'post-created' | 'post-updated' | 'post-deleted', payload: Record<string, unknown>) {
  const apiKey = process.env.ABLY_API_KEY;
  if (!apiKey) return;
  try {
    const rest = new Ably.Rest(apiKey);
    await rest.channels.get('global-feed').publish(event, payload);
  } catch (err) {
    console.warn('[Feed] Ably broadcast skipped:', err);
  }
}

type StoredUserPost = Record<string, unknown> & {
  id?: string | number;
  title?: string;
  content?: string;
  imageUrl?: string;
  audioUrl?: string;
  isPermanent?: boolean;
  expiresAt?: number | null;
  imageExpired?: boolean;
  createdAt?: number;
  updatedAt?: number;
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get('username');
    if (!username) return NextResponse.json({ error: 'Missing username' }, { status: 400 });

    const key = `user_posts:${username.toLowerCase()}`;
    const rawPosts = await kv.get<StoredUserPost[]>(key) || [];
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
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const email = user.emailAddresses?.[0]?.emailAddress?.toLowerCase();
    if (!email) return NextResponse.json({ error: 'No email' }, { status: 400 });

    const username = await kv.get<string>(`user:${email}:username`);
    if (!username) return NextResponse.json({ error: 'No username claimed' }, { status: 400 });

    const body = await req.json();
    const { action, post, postId } = body;
    const normalizedUsername = username.toLowerCase();
    const key = `user_posts:${normalizedUsername}`;
    
    let posts = await kv.get<StoredUserPost[]>(key) || [];
    let savedPost: StoredUserPost | null = null;
    let feedEvent: 'post-created' | 'post-updated' | 'post-deleted' = 'post-updated';

    if (action === 'upsert') {
      if (!post || typeof post !== 'object') {
        return NextResponse.json({ error: 'Invalid post payload' }, { status: 400 });
      }
      const now = Date.now();
      const targetId = String(post.id || now);
      const existingIndex = posts.findIndex(p => String(p.id) === targetId);
      if (existingIndex >= 0) {
        const existing = posts[existingIndex];
        const mergedContent = typeof post.content === 'string' ? post.content : existing.content;
        const mergedImageUrl =
          post.imageUrl !== undefined
            ? (typeof post.imageUrl === 'string' ? post.imageUrl : undefined)
            : existing.imageUrl;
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
          ...post,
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
        const hasImage = postContentHasImage(
          typeof post.content === 'string' ? post.content : '',
          typeof post.imageUrl === 'string' ? post.imageUrl : undefined
        );
        const isPermanent = post.isPermanent === true;
        const expiresAt = hasImage && !isPermanent ? now + EPHEMERAL_MEDIA_TTL_MS : null;

        const entry: StoredUserPost = {
          ...post,
          id: targetId,
          isPermanent,
          expiresAt,
          createdAt: now,
        };
        savedPost = entry;
        posts.unshift(entry);
        feedEvent = 'post-created';
      }
    } else if (action === 'delete') {
      posts = posts.filter(p => String(p.id) !== String(postId));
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

    return NextResponse.json({ success: true, post: savedPost });
  } catch (error) {
    console.error('Error modifying posts:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

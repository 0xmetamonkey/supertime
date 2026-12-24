import { kv } from '@/app/lib/kv';
import { unstable_cache } from 'next/cache';
import {
  FeedFilter,
  FeedPageResponse,
  FeedPost,
  RawFeedPost,
  buildPreviewText,
  decodeFeedCursor,
  encodeFeedCursor,
  normalizeFeedFilter,
  postContentHasImage,
  resolvePostMediaExpiry,
} from './feedTypes';

interface StoredPost {
  id?: string | number;
  title?: string;
  content?: string;
  imageUrl?: string;
  audioUrl?: string;
  isLocked?: boolean;
  isPermanent?: boolean;
  expiresAt?: number | null;
  createdAt?: number | string;
  updatedAt?: number | string;
}

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 30;
const LOCKED_TEASER_LENGTH = 110;

function parseTimestamp(post: StoredPost): number {
  const created = Number(post.createdAt);
  if (Number.isFinite(created) && created > 0) return created;

  const updated = Number(post.updatedAt);
  if (Number.isFinite(updated) && updated > 0) return updated;

  const fromId = Number(post.id);
  if (Number.isFinite(fromId) && fromId > 1_000_000_000_000) return fromId;

  return 0;
}

function compareFeedPostsDesc(a: RawFeedPost, b: RawFeedPost): number {
  if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
  if (a.author.username !== b.author.username) {
    return a.author.username.localeCompare(b.author.username);
  }
  return b.id.localeCompare(a.id);
}

/**
 * Aggregates all posts from `user_posts:*` in KV, hydrates creator metadata,
 * skips disabled users, and sorts newest first.
 */
async function fetchAllGlobalPostsFromKV(): Promise<RawFeedPost[]> {
  if (!process.env.KV_URL) return [];

  try {
    const postKeys = await kv.keys('user_posts:*');
    if (!postKeys || postKeys.length === 0) return [];

    const usernames = postKeys
      .map((key) => key.slice('user_posts:'.length).toLowerCase().trim())
      .filter(Boolean);

    if (usernames.length === 0) return [];

    const [postLists, ownerEmails] = await Promise.all([
      kv.mget<Array<StoredPost[] | null>>(...usernames.map((u) => `user_posts:${u}`)),
      kv.mget<Array<string | null>>(...usernames.map((u) => `owner:${u}`)),
    ]);

    const activeUserIndices: number[] = [];
    const profileKeys: string[] = [];

    usernames.forEach((_, idx) => {
      const posts = postLists[idx];
      if (!Array.isArray(posts) || posts.length === 0) return;
      const email = ownerEmails[idx]?.toLowerCase().trim();
      if (!email) return;
      activeUserIndices.push(idx);
      profileKeys.push(
        `user:${email}:displayName`,
        `user:${email}:profileImage`,
        `user:${email}:role`,
        `user:${email}:verified`,
        `user:${email}:disabled`
      );
    });

    const profileValues =
      profileKeys.length > 0
        ? await kv.mget<Array<string | boolean | null>>(...profileKeys)
        : [];

    const profileMap = new Map<
      number,
      {
        displayName: string;
        profileImage: string;
        role: string;
        isVerified: boolean;
        disabled: boolean;
      }
    >();

    activeUserIndices.forEach((userIdx, pos) => {
      const base = pos * 5;
      const username = usernames[userIdx];
      const displayNameRaw = profileValues[base];
      const profileImageRaw = profileValues[base + 1];
      const roleRaw = profileValues[base + 2];
      const verifiedRaw = profileValues[base + 3];
      const disabledRaw = profileValues[base + 4];

      profileMap.set(userIdx, {
        displayName:
          typeof displayNameRaw === 'string' && displayNameRaw.trim()
            ? displayNameRaw.trim()
            : username.charAt(0).toUpperCase() + username.slice(1),
        profileImage: typeof profileImageRaw === 'string' ? profileImageRaw : '',
        role: typeof roleRaw === 'string' && roleRaw.trim() ? roleRaw.trim() : 'Creator',
        isVerified: verifiedRaw === true || verifiedRaw === 'true',
        disabled: disabledRaw === true || disabledRaw === 'true',
      });
    });

    const allPosts: RawFeedPost[] = [];

    usernames.forEach((username, idx) => {
      const posts = postLists[idx];
      if (!Array.isArray(posts) || posts.length === 0) return;

      const profile = profileMap.get(idx);
      if (profile?.disabled) return;

      const author = {
        username,
        displayName:
          profile?.displayName || username.charAt(0).toUpperCase() + username.slice(1),
        profileImage: profile?.profileImage || '',
        role: profile?.role || 'Creator',
        isVerified: profile?.isVerified || false,
      };

      for (const raw of posts) {
        if (!raw || typeof raw !== 'object') continue;
        const id = String(raw.id ?? '').trim();
        const title = String(raw.title ?? '').trim();
        const content = String(raw.content ?? '');
        const imageUrl =
          typeof raw.imageUrl === 'string' && raw.imageUrl.trim() ? raw.imageUrl.trim() : undefined;
        const audioUrl =
          typeof raw.audioUrl === 'string' && raw.audioUrl.trim() ? raw.audioUrl.trim() : undefined;

        if (!id || (!title && !content.trim() && !imageUrl && !audioUrl)) continue;

        const hasAudio = Boolean(audioUrl);
        const hasMedia =
          Boolean(imageUrl) || /!\[.*?\]\(.*?\)|<video\b|<img\b/i.test(content);
        const rawExpiresAt = Number(raw.expiresAt);
        const expiresAt = Number.isFinite(rawExpiresAt) && rawExpiresAt > 0 ? rawExpiresAt : null;

        allPosts.push({
          id,
          title: title || (hasAudio ? 'Audio Feast' : 'Untitled post'),
          content,
          imageUrl,
          audioUrl,
          isLocked: Boolean(raw.isLocked),
          hasAudio,
          hasMedia,
          isPermanent: typeof raw.isPermanent === 'boolean' ? raw.isPermanent : undefined,
          expiresAt,
          createdAt: parseTimestamp(raw),
          updatedAt: Number(raw.updatedAt) || undefined,
          author,
        });
      }
    });

    allPosts.sort(compareFeedPostsDesc);
    return allPosts;
  } catch (err) {
    console.error('[Feed] Failed to aggregate global posts from KV:', err);
    throw err;
  }
}

export const getCachedGlobalPosts = unstable_cache(
  async () => fetchAllGlobalPostsFromKV(),
  ['global-feed'],
  { revalidate: 300, tags: ['global-feed'] }
);

export interface FeedQueryOptions {
  cursor?: string | null;
  limit?: number;
  filter?: FeedFilter | string | null;
  query?: string | null;
  username?: string | null;
  since?: number | null;
  viewerEmail?: string | null;
  viewerUsername?: string | null;
}

/**
 * Check which creators (from the requested locked posts) the viewer has an
 * active Inner Circle subscription for, using a single batched `mget`.
 */
async function getActiveSubscriptionsForCreators(
  viewerEmail: string | null | undefined,
  creatorUsernames: string[]
): Promise<Set<string>> {
  const result = new Set<string>();
  if (!viewerEmail || !process.env.KV_URL || creatorUsernames.length === 0) {
    return result;
  }

  const uniqueCreators = Array.from(new Set(creatorUsernames.map((u) => u.toLowerCase())));
  try {
    const expiries = await kv.mget<Array<number | null>>(
      ...uniqueCreators.map((u) => `subscription:${u}:${viewerEmail.toLowerCase()}`)
    );
    const now = Date.now();
    uniqueCreators.forEach((creator, i) => {
      const expiry = Number(expiries[i]);
      if (Number.isFinite(expiry) && expiry > now) {
        result.add(creator);
      }
    });
  } catch (err) {
    console.error('[Feed] Failed to check subscriptions:', err);
  }
  return result;
}

function isAfterCursor(
  post: RawFeedPost,
  cursor: { createdAt: number; username: string; id: string }
): boolean {
  if (post.createdAt !== cursor.createdAt) return post.createdAt < cursor.createdAt;
  if (post.author.username !== cursor.username) {
    return post.author.username.localeCompare(cursor.username) > 0;
  }
  return post.id.localeCompare(cursor.id) < 0;
}

export async function getFeedPage(options: FeedQueryOptions = {}): Promise<FeedPageResponse> {
  const filter = normalizeFeedFilter(options.filter);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.isFinite(Number(options.limit)) ? Number(options.limit) : DEFAULT_LIMIT)
  );
  const q = (options.query || '').trim().toLowerCase();
  const usernameFilter = (options.username || '').trim().toLowerCase();
  const since =
    options.since && Number.isFinite(Number(options.since)) && Number(options.since) > 0
      ? Number(options.since)
      : null;

  let allPosts: RawFeedPost[] = [];
  try {
    allPosts = await getCachedGlobalPosts();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isQuotaExceeded = /max requests limit exceeded/i.test(message);
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
      total: 0,
      latestTimestamp: 0,
      error: isQuotaExceeded
        ? 'Database request limit exceeded (Upstash Redis quota reached 500,000/500,000).'
        : 'Unable to load posts from the database right now.',
    };
  }
  const now = Date.now();
  const activePosts: RawFeedPost[] = [];
  for (const post of allPosts) {
    const resolved = resolvePostMediaExpiry(post, now);
    if (!resolved) continue;
    if (resolved.imageExpired) {
      const hasMedia = postContentHasImage(resolved.content, resolved.imageUrl) || /<video\b/i.test(resolved.content);
      activePosts.push({ ...resolved, hasMedia });
    } else {
      activePosts.push(resolved);
    }
  }
  const latestTimestamp = activePosts.length > 0 ? activePosts[0].createdAt : 0;

  let filtered = activePosts;

  if (usernameFilter) {
    filtered = filtered.filter((p) => p.author.username === usernameFilter);
  }

  if (filter === 'audio') {
    filtered = filtered.filter((p) => p.hasAudio);
  } else if (filter === 'media') {
    filtered = filtered.filter((p) => p.hasMedia);
  } else if (filter === 'exclusive') {
    filtered = filtered.filter((p) => p.isLocked);
  }

  if (q) {
    filtered = filtered.filter((p) => {
      return (
        p.title.toLowerCase().includes(q) ||
        p.author.username.includes(q) ||
        p.author.displayName.toLowerCase().includes(q) ||
        buildPreviewText(p.content, 500).toLowerCase().includes(q)
      );
    });
  }

  if (since !== null) {
    filtered = filtered.filter((p) => p.createdAt > since);
  }

  const total = filtered.length;
  const decodedCursor = decodeFeedCursor(options.cursor);
  const afterCursor = decodedCursor
    ? filtered.filter((p) => isAfterCursor(p, decodedCursor))
    : filtered;

  const slice = afterCursor.slice(0, limit);
  const hasMore = afterCursor.length > limit;

  const viewerUsernameLower = options.viewerUsername?.toLowerCase().trim() || null;
  const viewerEmailLower = options.viewerEmail?.toLowerCase().trim() || null;

  const lockedCreatorUsernames = slice
    .filter((p) => p.isLocked && p.author.username !== viewerUsernameLower)
    .map((p) => p.author.username);

  const subscribedCreators = await getActiveSubscriptionsForCreators(
    viewerEmailLower,
    lockedCreatorUsernames
  );

  const items: FeedPost[] = slice.map((post) => {
    const isOwner = Boolean(viewerUsernameLower && post.author.username === viewerUsernameLower);
    const isSubscribed = subscribedCreators.has(post.author.username);
    const isLockedForViewer = post.isLocked && !isOwner && !isSubscribed;

    const previewText = buildPreviewText(
      post.content,
      isLockedForViewer ? LOCKED_TEASER_LENGTH : 240
    );

    return {
      id: post.id,
      title: post.title,
      content: isLockedForViewer ? '' : post.content,
      previewText,
      imageUrl: post.imageUrl,
      audioUrl: post.audioUrl,
      isLocked: post.isLocked,
      isLockedForViewer,
      isOwner,
      hasAudio: post.hasAudio,
      hasMedia: post.hasMedia,
      isPermanent: post.isPermanent,
      expiresAt: post.expiresAt ?? null,
      imageExpired: Boolean(post.imageExpired),
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      author: post.author,
    };
  });

  const lastItem = slice[slice.length - 1];
  const nextCursor =
    hasMore && lastItem
      ? encodeFeedCursor(lastItem.createdAt, lastItem.author.username, lastItem.id)
      : null;

  return {
    items,
    nextCursor,
    hasMore,
    total,
    latestTimestamp,
  };
}

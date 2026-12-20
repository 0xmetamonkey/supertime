export type FeedFilter = 'all' | 'audio' | 'media' | 'exclusive';

export const EPHEMERAL_MEDIA_TTL_MS = 24 * 60 * 60 * 1000;

export interface FeedAuthor {
  username: string;
  displayName: string;
  profileImage: string;
  role: string;
  isVerified: boolean;
}

export interface FeedPost {
  id: string;
  title: string;
  content: string;
  previewText: string;
  imageUrl?: string;
  audioUrl?: string;
  isLocked: boolean;
  isLockedForViewer: boolean;
  isOwner: boolean;
  hasAudio: boolean;
  hasMedia: boolean;
  isPermanent?: boolean;
  expiresAt?: number | null;
  imageExpired?: boolean;
  createdAt: number;
  updatedAt?: number;
  author: FeedAuthor;
}

export interface FeedPageResponse {
  items: FeedPost[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
  latestTimestamp: number;
  error?: string;
}

export interface RawFeedPost {
  id: string;
  title: string;
  content: string;
  imageUrl?: string;
  audioUrl?: string;
  isLocked: boolean;
  hasAudio: boolean;
  hasMedia: boolean;
  isPermanent?: boolean;
  expiresAt?: number | null;
  imageExpired?: boolean;
  createdAt: number;
  updatedAt?: number;
  author: FeedAuthor;
}

export type FeedContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; url: string; alt: string }
  | { type: 'video'; url: string };

const SAFE_URL_RE = /^(https?:\/\/|\/)/i;

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  return SAFE_URL_RE.test(trimmed);
}

/**
 * Strip markdown image syntax, HTML tags, and formatting symbols to produce
 * a plain-text preview snippet (safe for truncation & locked teasers).
 */
export function buildPreviewText(rawContent: string, maxLength = 220): string {
  const stripped = String(rawContent || '')
    .replace(/!\[.*?\]\(.*?\)/g, ' ')
    .replace(/<video[\s\S]*?<\/video>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/[#*_`~>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped.length <= maxLength) return stripped;
  return `${stripped.slice(0, maxLength).trimEnd()}…`;
}

/**
 * Parse post content (plain text / markdown images / inline `<video>` blocks
 * emitted by GlobalStudioRecorder) into safe typed blocks without using
 * `dangerouslySetInnerHTML`.
 */
export function parseFeedContentBlocks(rawContent: string): FeedContentBlock[] {
  const input = String(rawContent || '').replace(/\r\n/g, '\n');
  if (!input.trim()) return [];

  const blocks: FeedContentBlock[] = [];
  // Matches markdown images `![alt](url)`, `<video ... src="url" ...>...</video>`, or `<img ... src="url" ...>`
  const tokenRe =
    /!\[([^\]]*)\]\(([^)\s]+)\)|<video\b[^>]*\bsrc=["']([^"']+)["'][^>]*>(?:<\/video>)?|<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const textChunk = input.slice(lastIndex, match.index).trim();
      if (textChunk) blocks.push({ type: 'text', text: textChunk });
    }

    if (match[2] !== undefined) {
      const alt = match[1] || '';
      const url = match[2];
      if (isSafeMediaUrl(url)) {
        blocks.push({ type: 'image', url, alt });
      }
    } else if (match[3] !== undefined) {
      const url = match[3];
      if (isSafeMediaUrl(url)) {
        blocks.push({ type: 'video', url });
      }
    } else if (match[4] !== undefined) {
      const url = match[4];
      if (isSafeMediaUrl(url)) {
        blocks.push({ type: 'image', url, alt: '' });
      }
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < input.length) {
    const tail = input.slice(lastIndex).trim();
    if (tail) blocks.push({ type: 'text', text: tail });
  }

  return blocks;
}

export function encodeFeedCursor(createdAt: number, username: string, id: string): string {
  return `${createdAt}|${username.toLowerCase()}|${id}`;
}

export function decodeFeedCursor(
  cursor: string | null | undefined
): { createdAt: number; username: string; id: string } | null {
  if (!cursor) return null;
  const parts = cursor.split('|');
  if (parts.length < 3) return null;
  const createdAt = Number(parts[0]);
  const username = parts[1].toLowerCase();
  const id = parts.slice(2).join('|');
  if (!Number.isFinite(createdAt) || !username || !id) return null;
  return { createdAt, username, id };
}

export function formatRelativeTime(timestamp: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return '';
  const diff = Date.now() - timestamp;
  if (diff < 0) return 'upcoming';
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

export function normalizeFeedFilter(value: string | null | undefined): FeedFilter {
  if (value === 'audio' || value === 'media' || value === 'exclusive') return value;
  return 'all';
}

const INLINE_IMAGE_RE = /!\[[^\]]*\]\([^)\s]+\)|<img\b[^>]*>/gi;

/** Detect whether a post contains a cover image or inline markdown/HTML image. */
export function postContentHasImage(content?: string, imageUrl?: string): boolean {
  if (typeof imageUrl === 'string' && imageUrl.trim().length > 0) return true;
  if (typeof content !== 'string' || !content) return false;
  INLINE_IMAGE_RE.lastIndex = 0;
  return INLINE_IMAGE_RE.test(content);
}

/** Strip inline markdown/HTML images from content while keeping text and videos. */
export function stripImagesFromContent(content: string): string {
  return String(content || '')
    .replace(INLINE_IMAGE_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatTimeRemaining(expiresAt: number, now = Date.now()): string {
  const remaining = expiresAt - now;
  if (remaining <= 0) return 'expired';
  if (remaining < 60_000) return '<1m left';
  if (remaining < 3_600_000) return `${Math.ceil(remaining / 60_000)}m left`;
  const hours = Math.ceil(remaining / 3_600_000);
  return `${hours}h left`;
}

export interface ExpirablePostShape {
  title?: string;
  content?: string;
  imageUrl?: string;
  audioUrl?: string;
  isPermanent?: boolean;
  expiresAt?: number | null;
  imageExpired?: boolean;
}

/**
 * Applies 24-hour picture expiration to a post at read time.
 * - Permanent posts and legacy posts without `expiresAt` pass through untouched.
 * - If a temporary picture post has expired:
 *   - Picture-only posts (no remaining text/video/audio) return `null` (removed).
 *   - Posts with remaining text, video, or audio keep their content with images
 *     stripped and `imageExpired: true`.
 */
export function resolvePostMediaExpiry<T extends ExpirablePostShape>(
  post: T,
  now = Date.now()
): T | null {
  if (post.isPermanent === true) return post;
  const expiresAt = typeof post.expiresAt === 'number' ? post.expiresAt : Number(post.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return post;
  if (now < expiresAt) return post;

  const hadImage = postContentHasImage(post.content, post.imageUrl);
  if (!hadImage) return post;

  const strippedContent = stripImagesFromContent(post.content || '');
  const hasAudio = typeof post.audioUrl === 'string' && post.audioUrl.trim().length > 0;
  const hasVideo = /<video\b/i.test(strippedContent);
  const hasText = strippedContent.trim().length > 0;

  if (!hasText && !hasAudio && !hasVideo) {
    return null;
  }

  return {
    ...post,
    content: strippedContent,
    imageUrl: undefined,
    imageExpired: true,
  };
}

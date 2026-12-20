import { Ratelimit } from '@upstash/ratelimit';
import { kv as vercelKv } from '@vercel/kv';
import { hasKV, isUsingTcpRedis, kv } from './kv';

export interface RateLimitDescriptor {
  prefix: string;
  maxRequests: number;
  windowSeconds: number;
  upstash: Ratelimit;
  limit: (key: string) => Promise<{ success: boolean }>;
}

async function limitViaDescriptor(
  prefix: string,
  maxRequests: number,
  windowSeconds: number,
  upstash: Ratelimit,
  key: string
): Promise<boolean> {
  if (!isUsingTcpRedis) {
    const { success } = await upstash.limit(key);
    return success;
  }

  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const redisKey = `${prefix}:${key}:${bucket}`;
  const count = await kv.incr(redisKey);
  if (count === 1) {
    await kv.expire(redisKey, windowSeconds + 2);
  }
  return count <= maxRequests;
}

function makeLimiter(
  maxRequests: number,
  windowStr: '60 s' | '10 m',
  windowSeconds: number,
  prefix: string
): RateLimitDescriptor {
  const upstash = new Ratelimit({
    redis: vercelKv,
    limiter: Ratelimit.slidingWindow(maxRequests, windowStr),
    prefix,
  });

  return {
    prefix,
    maxRequests,
    windowSeconds,
    upstash,
    async limit(key: string) {
      if (!hasKV) return { success: true };
      try {
        const success = await limitViaDescriptor(prefix, maxRequests, windowSeconds, upstash, key);
        return { success };
      } catch {
        return { success: true };
      }
    },
  };
}

export const chatRatelimit = makeLimiter(30, '60 s', 60, 'rl:chat');
export const tipRatelimit = makeLimiter(10, '60 s', 60, 'rl:tip');
export const paymentRatelimit = makeLimiter(10, '60 s', 60, 'rl:payment');
export const extendRatelimit = makeLimiter(20, '60 s', 60, 'rl:extend');
export const turnRatelimit = makeLimiter(30, '60 s', 60, 'rl:turn');
export const uploadRatelimit = makeLimiter(15, '60 s', 60, 'rl:upload');

// Paid upstream keys (Groq STT, Gemini voice, Google TTS).
export const aiRatelimit = makeLimiter(12, '60 s', 60, 'rl:ai');
export const broadcastRatelimit = makeLimiter(20, '60 s', 60, 'rl:broadcast');
export const broadcastReadRatelimit = makeLimiter(150, '60 s', 60, 'rl:broadcast-read');
export const waitlistRatelimit = makeLimiter(5, '10 m', 600, 'rl:waitlist');

async function limitViaActiveStore(limiter: RateLimitDescriptor, key: string): Promise<boolean> {
  return limitViaDescriptor(
    limiter.prefix,
    limiter.maxRequests,
    limiter.windowSeconds,
    limiter.upstash,
    key
  );
}

/**
 * Safely enforce rate limits across Valkey/Redis or Upstash; fails open if unconfigured or unreachable.
 */
export async function checkRateLimit(limiter: RateLimitDescriptor, key: string): Promise<boolean> {
  if (!hasKV) return true;
  try {
    return await limitViaActiveStore(limiter, key);
  } catch {
    return true;
  }
}

/**
 * Same as checkRateLimit, but fails closed if the store errors on money/AI routes.
 */
export async function checkRateLimitStrict(limiter: RateLimitDescriptor, key: string): Promise<boolean> {
  if (!hasKV) return true;
  try {
    return await limitViaActiveStore(limiter, key);
  } catch (error) {
    console.error('[Ratelimit] fail-closed: limiter unavailable, denying request', error);
    return false;
  }
}

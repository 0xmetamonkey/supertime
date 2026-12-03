import { Ratelimit } from '@upstash/ratelimit';
import { kv } from '@vercel/kv';

export const chatRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(30, '60 s'),
  prefix: 'rl:chat',
});

export const tipRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(10, '60 s'),
  prefix: 'rl:tip',
});

export const paymentRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(10, '60 s'),
  prefix: 'rl:payment',
});

export const extendRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(20, '60 s'),
  prefix: 'rl:extend',
});

export const turnRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(30, '60 s'),
  prefix: 'rl:turn',
});

export const uploadRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(15, '60 s'),
  prefix: 'rl:upload',
});

/**
 * Safely enforce an Upstash rate limit when KV is configured; fails open cleanly in local dev.
 */
export async function checkRateLimit(limiter: Ratelimit, key: string): Promise<boolean> {
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    return true;
  }
  try {
    const { success } = await limiter.limit(key);
    return success;
  } catch {
    return true;
  }
}

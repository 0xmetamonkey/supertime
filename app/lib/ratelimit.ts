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

// Paid upstream keys (Groq STT, Gemini voice, Google TTS). These routes used to
// be wide open, so any visitor could drain the account balance by scripting them.
export const aiRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(12, '60 s'),
  prefix: 'rl:ai',
});

// Live-room chat is polled by viewers and posted by fans; keep floods away
// without breaking a busy room.
export const broadcastRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(20, '60 s'),
  prefix: 'rl:broadcast',
});

// Separate from the send limit: the room polls for history (SuperCall every 2s,
// the Ably fallback every 3s), so a viewer can legitimately make ~50 reads a
// minute. Throttling reads at the send rate would silence the chat for anyone
// on a shared/carrier IP, so this only has to stop a scripted KV drain.
export const broadcastReadRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(150, '60 s'),
  prefix: 'rl:broadcast-read',
});

export const waitlistRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(5, '10 m'),
  prefix: 'rl:waitlist',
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

/**
 * Same as checkRateLimit, but an Upstash error means "denied" instead of "allowed".
 *
 * checkRateLimit fails open on purpose: a Redis blip should not lock a signed-in
 * user out of the app. That is the wrong trade for endpoints that create Razorpay
 * orders or spend paid inference keys, where the limiter is the only thing in front
 * of the endpoint. There, an unavailable limiter means unlimited, and unlimited on
 * a money or AI route is the incident.
 *
 * Still fails open when KV is simply not configured, so local dev works.
 */
export async function checkRateLimitStrict(limiter: Ratelimit, key: string): Promise<boolean> {
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    return true;
  }
  try {
    const { success } = await limiter.limit(key);
    return success;
  } catch (error) {
    console.error('[Ratelimit] fail-closed: limiter unavailable, denying request', error);
    return false;
  }
}

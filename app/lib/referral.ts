import crypto from 'crypto';
import { kv } from '@vercel/kv';

/**
 * Shape of a single "who referred whom" record.
 * Stored in one place (`user:[email]:referredBy`) so rewards can be attached later.
 */
export interface ReferralRecord {
  code: string;
  referrerEmail: string;
  createdAt: number;
}

/**
 * Summary of one friend who joined using a user's referral code.
 */
export interface InvitedFriend {
  email: string;
  joinedAt: number;
}

// In-memory fallback store for local dev when KV_URL is not configured
declare global {
  var mockReferralStore: {
    userCode: Map<string, string>;
    codeOwner: Map<string, string>;
    referredBy: Map<string, ReferralRecord>;
    invitedList: Map<string, InvitedFriend[]>;
  };
}

if (!global.mockReferralStore) {
  global.mockReferralStore = {
    userCode: new Map(),
    codeOwner: new Map(),
    referredBy: new Map(),
    invitedList: new Map(),
  };
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

export function normalizeReferralCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
}

function buildCodePrefix(email: string, username?: string | null): string {
  const raw = username || email.split('@')[0] || 'USER';
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const slice = cleaned.slice(0, 5);
  return slice.length >= 2 ? slice : 'USER';
}

function randomSuffix(length = 3): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

/**
 * Returns true if the user is an artist/creator (has role 'creator' or a claimed username).
 */
export async function isArtistAccount(emailRaw: string): Promise<boolean> {
  const email = normalizeEmail(emailRaw);
  if (!process.env.KV_URL) {
    return true; // Allow local dev testing without KV
  }

  const [role, username] = await kv.mget<[string | null, string | null]>(
    `user:${email}:role`,
    `user:${email}:username`
  );

  return role === 'creator' || Boolean(username);
}

/**
 * Gets the user's existing referral code, or generates and stores a new unique one.
 * Every user gets ONE code and keeps it permanently.
 */
export async function getOrCreateReferralCode(emailRaw: string): Promise<string> {
  const email = normalizeEmail(emailRaw);

  if (!process.env.KV_URL) {
    const existing = global.mockReferralStore.userCode.get(email);
    if (existing) return existing;

    const prefix = buildCodePrefix(email);
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = `${prefix}${randomSuffix(3)}`;
      if (!global.mockReferralStore.codeOwner.has(candidate)) {
        global.mockReferralStore.codeOwner.set(candidate, email);
        global.mockReferralStore.userCode.set(email, candidate);
        return candidate;
      }
    }
    throw new Error('Could not generate a unique referral code');
  }

  const existingCode = await kv.get<string>(`user:${email}:referralCode`);
  if (existingCode) {
    return existingCode;
  }

  const username = await kv.get<string>(`user:${email}:username`);
  const prefix = buildCodePrefix(email, username);

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `${prefix}${randomSuffix(3)}`;
    // Claim the code atomically so two users can never get the same code
    const claimed = await kv.set(`referral:code:${candidate}`, email, { nx: true });
    if (claimed) {
      await kv.set(`user:${email}:referralCode`, candidate);
      return candidate;
    }
  }

  throw new Error('Could not generate a unique referral code');
}

/**
 * Returns the user's referral code along with how many friends joined using it.
 */
export async function getReferralStats(emailRaw: string): Promise<{
  code: string;
  invitedCount: number;
  invitedFriends: InvitedFriend[];
}> {
  const email = normalizeEmail(emailRaw);
  const code = await getOrCreateReferralCode(email);

  if (!process.env.KV_URL) {
    const invitedFriends = global.mockReferralStore.invitedList.get(email) ?? [];
    return {
      code,
      invitedCount: invitedFriends.length,
      invitedFriends,
    };
  }

  const invitedFriends = (await kv.get<InvitedFriend[]>(`referral:invited:${email}`)) ?? [];
  return {
    code,
    invitedCount: invitedFriends.length,
    invitedFriends,
  };
}

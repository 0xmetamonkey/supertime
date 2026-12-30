import { kv } from '@/app/lib/kv';
import { ADMIN_EMAILS, TEAM_EMAILS } from '@/app/config';

export type PlanTier = 'free' | 'pro' | 'pro_plus' | 'enterprise';

const FOUNDER_TEAM_SET = new Set(
  [...ADMIN_EMAILS, ...TEAM_EMAILS].map((e) => e.toLowerCase().trim())
);

export function isFounderOrTeamEmail(email: string): boolean {
  return FOUNDER_TEAM_SET.has(email.toLowerCase().trim());
}

// The take rate is flat across every tier today (all five payment routes hardcode
// 20%), so platformFee is the same number everywhere and is kept only so the day a
// plan-based rate ships it is changed in one place. Plans buy queue priority, reach
// and limits — not a fee discount.
export const TIER_LIMITS = {
  free: {
    callMinutes: 60,
    broadcastMins: 30,
    maxProducts: 1,
    maxVault: 2,
    platformFee: 0.20
  },
  pro: {
    callMinutes: 500,
    broadcastMins: 120,
    maxProducts: 5,
    maxVault: 20,
    platformFee: 0.20
  },
  pro_plus: {
    callMinutes: 1500,
    broadcastMins: 240,
    maxProducts: Infinity,
    maxVault: Infinity,
    platformFee: 0.20
  },
  enterprise: {
    callMinutes: Infinity,
    broadcastMins: Infinity,
    maxProducts: Infinity,
    maxVault: Infinity,
    platformFee: 0.20
  }
};

export type QuotaLimitKey = keyof typeof TIER_LIMITS['free'];
export type TierFeature = 'feed' | 'priorityQueue';

export const TIER_FEATURES: Record<PlanTier, Record<TierFeature, boolean>> = {
  free: {
    feed: false,
    priorityQueue: false,
  },
  pro: {
    feed: true,
    priorityQueue: true,
  },
  pro_plus: {
    feed: true,
    priorityQueue: true,
  },
  enterprise: {
    feed: true,
    priorityQueue: true,
  },
};

export interface UserOverrides {
  features?: Partial<Record<TierFeature, boolean>>;
  limits?: Partial<Record<QuotaLimitKey, number>>;
}

export interface UserEntitlements extends PlanStatus {
  features: Record<TierFeature, boolean>;
  limits: Record<QuotaLimitKey, number>;
  overrides: UserOverrides;
}

const VALID_PAID_TIERS = ['pro', 'pro_plus', 'enterprise'] as const;

export interface PlanStatus {
  plan: PlanTier;
  /** Millisecond epoch when the paid tier lapses, or null when it never expires. */
  expiresAt: number | null;
  isPro: boolean;
}

async function readPlanRecord(email: string): Promise<{ plan: string | null; expiresAt: number | null }> {
  if (!process.env.KV_URL) return { plan: null, expiresAt: null };
  const normalized = email.toLowerCase();
  const [plan, expiresAt] = await kv.mget<[string | null, number | null]>(
    `user:${normalized}:plan`,
    `user:${normalized}:plan:expires_at`
  );
  return { plan, expiresAt: typeof expiresAt === 'number' ? expiresAt : null };
}

export async function getPlanStatus(email: string): Promise<PlanStatus> {
  const { plan, expiresAt } = await readPlanRecord(email);
  const isPaidTier = Boolean(plan && (VALID_PAID_TIERS as readonly string[]).includes(plan));
  const expired = Boolean(expiresAt && expiresAt <= Date.now());
  const active = isPaidTier && !expired;

  if (active) {
    return {
      plan: plan as PlanTier,
      expiresAt,
      isPro: true,
    };
  }

  // Explicitly downgraded founders/team members stay on 'free' for testing;
  // otherwise founders & core team default to Pro Plus automatically.
  if (plan !== 'free' && isFounderOrTeamEmail(email)) {
    return {
      plan: 'pro_plus',
      expiresAt: null,
      isPro: true,
    };
  }

  return {
    plan: 'free',
    expiresAt: null,
    isPro: false,
  };
}

export async function getUserPlan(email: string): Promise<PlanTier> {
  return (await getPlanStatus(email)).plan;
}

/**
 * Grants a tier. Pass `days` or an absolute `until` timestamp to make the grant
 * expire; a paid tier without either never expires (legacy/manual admin grants).
 */
export async function setUserPlan(
  email: string,
  plan: PlanTier,
  opts: { days?: number; until?: number } = {}
) {
  if (!process.env.KV_URL) return;
  const normalized = email.toLowerCase();
  await kv.set(`user:${normalized}:plan`, plan);

  let until = opts.until ?? null;
  if (until === null && typeof opts.days === 'number' && opts.days > 0) {
    until = Date.now() + opts.days * 24 * 60 * 60 * 1000;
  }

  if (plan === 'free' || until === null) {
    await kv.del(`user:${normalized}:plan:expires_at`);
  } else {
    await kv.set(`user:${normalized}:plan:expires_at`, until);
  }
}

export async function getUserOverrides(email: string): Promise<UserOverrides> {
  if (!process.env.KV_URL) return {};
  const normalized = email.toLowerCase().trim();
  const raw = await kv.get<UserOverrides>(`user:${normalized}:overrides`);
  return raw && typeof raw === 'object' ? raw : {};
}

export async function setUserOverrides(email: string, overrides: UserOverrides): Promise<void> {
  if (!process.env.KV_URL) return;
  const normalized = email.toLowerCase().trim();
  const hasFeatures = overrides.features && Object.keys(overrides.features).length > 0;
  const hasLimits = overrides.limits && Object.keys(overrides.limits).length > 0;
  if (!hasFeatures && !hasLimits) {
    await kv.del(`user:${normalized}:overrides`);
    return;
  }
  await kv.set(`user:${normalized}:overrides`, overrides);
}

export async function getEntitlements(email: string): Promise<UserEntitlements> {
  const [status, overrides] = await Promise.all([
    getPlanStatus(email),
    getUserOverrides(email),
  ]);
  return {
    ...status,
    features: {
      ...TIER_FEATURES[status.plan],
      ...(overrides.features ?? {}),
    },
    limits: {
      ...TIER_LIMITS[status.plan],
      ...(overrides.limits ?? {}),
    },
    overrides,
  };
}

export async function hasFeature(email: string, feature: TierFeature): Promise<boolean> {
  const entitlements = await getEntitlements(email);
  return Boolean(entitlements.features[feature]);
}

/**
 * Checks if a user has exceeded the limit for a specific feature.
 * Returns { allowed: boolean, limit: number, current: number }
 */
export async function checkQuota(email: string, feature: QuotaLimitKey) {
  const entitlements = await getEntitlements(email);
  const limit = entitlements.limits[feature];

  if (limit === Infinity) {
    return { allowed: true, limit, current: 0 };
  }

  // Local dev without KV: no usage store to read, so never block the developer.
  if (!process.env.KV_URL) {
    return { allowed: true, limit, current: 0 };
  }

  // Monthly resets for time-based quotas
  const date = new Date();
  const monthKey = `${date.getFullYear()}-${date.getMonth() + 1}`;
  
  let key = `user:${email.toLowerCase()}:usage:${feature}`;
  if (feature === 'callMinutes' || feature === 'broadcastMins') {
    key = `${key}:${monthKey}`;
  }

  const currentUsage = (await kv.get<number>(key)) ?? 0;
  
  return {
    allowed: currentUsage < limit,
    limit,
    current: currentUsage
  };
}

/**
 * Increments the usage for a specific feature.
 */
export async function incrementUsage(email: string, feature: keyof typeof TIER_LIMITS['free'], amount: number = 1) {
  const date = new Date();
  const monthKey = `${date.getFullYear()}-${date.getMonth() + 1}`;

  let key = `user:${email.toLowerCase()}:usage:${feature}`;
  if (feature === 'callMinutes' || feature === 'broadcastMins') {
    key = `${key}:${monthKey}`;
  }

  // Atomic: two concurrent call-ends used to read the same value and write back
  // only one increment, silently gifting minutes. incrby can't lose a write.
  const next = await kv.incrby(key, amount);

  // Only the first write in a window needs a ceiling; the monthly key suffix
  // already isolates periods, so this is cleanup rather than correctness.
  if (next === amount) {
    await kv.expire(key, 60 * 60 * 24 * 40);
  }

  return next;
}

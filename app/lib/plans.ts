// Single source of truth for the account-level paid plans (Pro / Pro Plus).
// Safe to import from both server routes and client components: no runtime deps.

export type AccountPlan = 'pro' | 'pro_plus';
export type BillingCycle = 'weekly' | 'monthly';

export interface PlanOption {
  plan: AccountPlan;
  cycle: BillingCycle;
  /** Price in whole INR. Charge is always recomputed server-side from this table. */
  amount: number;
  /** How many days the plan stays active after purchase. */
  days: number;
  /** Label used for the Razorpay order description / receipt. */
  label: string;
}

export const PLAN_NAMES: Record<AccountPlan, string> = {
  pro: 'Pro',
  pro_plus: 'Pro Plus',
};

export const PLAN_CATALOG: Record<AccountPlan, Record<BillingCycle, { amount: number; days: number }>> = {
  pro: {
    weekly: { amount: 199, days: 7 },
    monthly: { amount: 499, days: 30 },
  },
  pro_plus: {
    weekly: { amount: 349, days: 7 },
    monthly: { amount: 899, days: 30 },
  },
};

export function isAccountPlan(value: unknown): value is AccountPlan {
  return value === 'pro' || value === 'pro_plus';
}

export function isBillingCycle(value: unknown): value is BillingCycle {
  return value === 'weekly' || value === 'monthly';
}

export function getPlanOption(plan: unknown, cycle: unknown): PlanOption | null {
  if (!isAccountPlan(plan) || !isBillingCycle(cycle)) return null;
  const entry = PLAN_CATALOG[plan][cycle];
  return {
    plan,
    cycle,
    amount: entry.amount,
    days: entry.days,
    label: `${PLAN_NAMES[plan]} · ${cycle === 'weekly' ? 'Weekly' : 'Monthly'} pass`,
  };
}

/** "₹499/mo" — for buttons and receipts. */
export function formatPlanPrice(plan: AccountPlan, cycle: BillingCycle): string {
  const entry = PLAN_CATALOG[plan]?.[cycle];
  if (!entry) return '';
  return `₹${entry.amount}/${cycle === 'weekly' ? 'wk' : 'mo'}`;
}

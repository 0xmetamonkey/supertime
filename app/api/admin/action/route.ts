import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { kv } from '@/app/lib/kv';
import { ADMIN_EMAILS } from '../../../config';
import { WithdrawalRequest } from '@/app/lib/economics';
import { setUserPlan, setUserOverrides, type PlanTier, type UserOverrides } from '@/app/lib/quotas';

export async function POST(req: NextRequest) {
  const user = await currentUser();
  const emails = (user?.emailAddresses || [])
    .map((e) => e.emailAddress?.toLowerCase().trim())
    .filter(Boolean);

  if (!emails.some((e) => ADMIN_EMAILS.includes(e))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const { action, email, amount, withdrawalId, plan, days, overrides } = await req.json();

  if (!action) {
    return NextResponse.json({ error: 'Invalid arguments' }, { status: 400 });
  }

  if (action === 'mark_withdrawal_paid' || action === 'reject_withdrawal') {
    if (!withdrawalId) {
      return NextResponse.json({ error: 'Missing withdrawalId' }, { status: 400 });
    }
    try {
      const currentList = (await kv.get<WithdrawalRequest[]>('withdrawals:list')) || [];
      const target = currentList.find((w) => w.id === withdrawalId);
      if (!target) {
        return NextResponse.json({ error: 'Withdrawal not found' }, { status: 404 });
      }
      if (target.status !== 'PENDING') {
        return NextResponse.json({ error: 'Withdrawal already processed' }, { status: 400 });
      }

      const nextStatus = action === 'mark_withdrawal_paid' ? 'COMPLETED' : 'REJECTED';
      const updatedList = currentList.map((w) =>
        w.id === withdrawalId ? { ...w, status: nextStatus, processedAt: Date.now() } : w
      );
      await kv.set('withdrawals:list', updatedList);

      if (action === 'reject_withdrawal') {
        const targetEmail = target.email.toLowerCase();
        await kv.incrby(`withdrawable:${targetEmail}`, target.amount);
        await kv.incrby(`balance:${targetEmail}`, target.amount);
      }

      return NextResponse.json({ success: true });
    } catch (e) {
      console.error('[Admin Action] Withdrawal error:', e);
      return NextResponse.json({ error: 'Withdrawal action failed' }, { status: 500 });
    }
  }

  if (!email) {
    return NextResponse.json({ error: 'Invalid arguments' }, { status: 400 });
  }

  try {
    if (action === 'verify') {
      await kv.set(`user:${email}:verified`, true);
    } else if (action === 'unverify') {
      await kv.del(`user:${email}:verified`);
    } else if (action === 'disable') {
      await kv.set(`user:${email}:disabled`, true);
    } else if (action === 'enable') {
      await kv.del(`user:${email}:disabled`);
    } else if (action === 'give') {
      const amt = parseInt(amount);
      if (isNaN(amt)) return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
      const current = (await kv.get<number>(`balance:${email}`)) || 0;
      await kv.set(`balance:${email}`, current + amt);
    } else if (action === 'set_plan') {
      const normalizedPlan = typeof plan === 'string' ? plan.trim().toLowerCase() : '';
      if (!['free', 'pro', 'pro_plus', 'enterprise', 'default'].includes(normalizedPlan)) {
        return NextResponse.json({ error: 'Invalid plan tier' }, { status: 400 });
      }
      if (normalizedPlan === 'default') {
        await kv.del(`user:${email.toLowerCase()}:plan`);
        await kv.del(`user:${email.toLowerCase()}:plan:expires_at`);
      } else {
        const grantDays = typeof days === 'number' && days > 0 ? days : undefined;
        await setUserPlan(email.toLowerCase(), normalizedPlan as PlanTier, { days: grantDays });
      }
    } else if (action === 'set_overrides') {
      await setUserOverrides(email.toLowerCase(), (overrides || {}) as UserOverrides);
    } else if (action === 'delete') {
      const username = await kv.get<string>(`user:${email}:username`);
      if (username) {
        await kv.del(`owner:${username.toLowerCase()}`);
      }

      const userKeys = await kv.keys(`user:${email}:*`);
      for (const key of userKeys) {
        await kv.del(key);
      }

      await kv.del(`balance:${email}`);
      await kv.del(`withdrawable:${email}`);
      await kv.del(`email:${email}:username`);

      console.log(`[Admin] Deleted user ${email} and all associated data.`);
    } else {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Action failed' }, { status: 500 });
  }
}

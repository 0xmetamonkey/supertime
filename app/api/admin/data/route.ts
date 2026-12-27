import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { kv, hasKV } from '@/app/lib/kv';
import { ADMIN_EMAILS } from '../../../config';
import { WithdrawalRequest } from '@/app/lib/economics';
import { isFounderOrTeamEmail, type PlanTier } from '@/app/lib/quotas';

export const dynamic = 'force-dynamic';

const ADMIN_DATA_CACHE_TTL_MS = 30_000;
let adminDataCache: { payload: Record<string, unknown>; expiresAt: number } | null = null;

export async function GET(req: NextRequest) {
  const user = await currentUser();
  const emails = (user?.emailAddresses || [])
    .map((e) => e.emailAddress?.toLowerCase().trim())
    .filter(Boolean);

  if (!emails.some((e) => ADMIN_EMAILS.includes(e))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  if (!hasKV) {
    return NextResponse.json({
      users: [],
      withdrawals: [],
      config: {
        agoraAppId: process.env.NEXT_PUBLIC_AGORA_APP_ID ? 'Configured' : 'MISSING',
        agoraCert: process.env.AGORA_APP_CERTIFICATE ? 'Configured' : 'MISSING',
        kvConnected: false,
      },
    });
  }

  const { searchParams } = new URL(req.url);
  const forceFresh = searchParams.get('fresh') === '1';
  const now = Date.now();
  if (!forceFresh && adminDataCache && adminDataCache.expiresAt > now) {
    return NextResponse.json(adminDataCache.payload);
  }

  const [ownerKeys, balanceKeys, withdrawableKeys, verifiedKeys, disabledKeys, liveKeys, planKeys, withdrawals] =
    await Promise.all([
      kv.keys('owner:*'),
      kv.keys('balance:*'),
      kv.keys('withdrawable:*'),
      kv.keys('user:*:verified'),
      kv.keys('user:*:disabled'),
      kv.keys('user:*:isLive'),
      kv.keys('user:*:plan'),
      kv.get<WithdrawalRequest[]>('withdrawals:list'),
    ]);

  const users = new Map<
    string,
    {
      email: string;
      username: string;
      role: string;
      plan: PlanTier;
      balance: number;
      withdrawable: number;
      isVerified: boolean;
      isDisabled: boolean;
      isLive: boolean;
      lastSeenAt?: number;
      lastPath?: string;
      lastEvent?: string;
      device?: string;
      country?: string;
    }
  >();

  const getUser = (userEmail: string) => {
    const normalized = userEmail.toLowerCase();
    if (!users.has(normalized)) {
      users.set(normalized, {
        email: normalized,
        username: 'N/A',
        role: 'Caller',
        plan: isFounderOrTeamEmail(normalized) ? 'pro_plus' : 'free',
        balance: 0,
        withdrawable: 0,
        isVerified: false,
        isDisabled: false,
        isLive: false,
      });
    }
    return users.get(normalized)!;
  };

  // Batch all mgets in parallel instead of sequential loops
  const [ownerEmails, balances, withdrawables, verifiedVals, disabledVals, liveVals, planVals] = await Promise.all([
    ownerKeys.length > 0 ? kv.mget<(string | null)[]>(...ownerKeys) : Promise.resolve([]),
    balanceKeys.length > 0 ? kv.mget<(number | null)[]>(...balanceKeys) : Promise.resolve([]),
    withdrawableKeys.length > 0 ? kv.mget<(number | null)[]>(...withdrawableKeys) : Promise.resolve([]),
    verifiedKeys.length > 0 ? kv.mget<unknown[]>(...verifiedKeys) : Promise.resolve([]),
    disabledKeys.length > 0 ? kv.mget<unknown[]>(...disabledKeys) : Promise.resolve([]),
    liveKeys.length > 0 ? kv.mget<unknown[]>(...liveKeys) : Promise.resolve([]),
    planKeys.length > 0 ? kv.mget<unknown[]>(...planKeys) : Promise.resolve([]),
  ]);

  ownerKeys.forEach((key, idx) => {
    const ownerEmail = ownerEmails[idx];
    const username = key.replace('owner:', '');
    if (ownerEmail) {
      const u = getUser(ownerEmail);
      u.username = username;
      u.role = 'Creator';
    }
  });

  balanceKeys.forEach((key, idx) => {
    const balanceEmail = key.replace('balance:', '');
    const balance = balances[idx];
    getUser(balanceEmail).balance = typeof balance === 'number' ? balance : 0;
  });

  withdrawableKeys.forEach((key, idx) => {
    const wEmail = key.replace('withdrawable:', '');
    const val = withdrawables[idx];
    getUser(wEmail).withdrawable = typeof val === 'number' ? val : 0;
  });

  verifiedKeys.forEach((key, idx) => {
    if (verifiedVals[idx]) {
      const verifiedEmail = key.replace('user:', '').replace(':verified', '');
      getUser(verifiedEmail).isVerified = true;
    }
  });

  disabledKeys.forEach((key, idx) => {
    if (disabledVals[idx]) {
      const disabledEmail = key.replace('user:', '').replace(':disabled', '');
      getUser(disabledEmail).isDisabled = true;
    }
  });

  liveKeys.forEach((key, idx) => {
    if (liveVals[idx]) {
      const liveEmail = key.replace('user:', '').replace(':isLive', '');
      getUser(liveEmail).isLive = true;
    }
  });

  planKeys.forEach((key, idx) => {
    const val = planVals[idx];
    if (val === 'free' || val === 'pro' || val === 'pro_plus' || val === 'enterprise') {
      const planEmail = key.replace('user:', '').replace(':plan', '');
      getUser(planEmail).plan = val;
    }
  });

  const allEmails = Array.from(users.keys());
  if (allEmails.length > 0) {
    const metaResults = await kv.mget<
      Array<{
        lastSeenAt?: number;
        lastPath?: string;
        lastEvent?: string;
        device?: string;
        country?: string;
      } | null>
    >(...allEmails.map((em) => `analytics:user:meta:${em}`));

    allEmails.forEach((em, idx) => {
      const meta = metaResults[idx];
      if (meta) {
        const u = users.get(em)!;
        u.lastSeenAt = meta.lastSeenAt;
        u.lastPath = meta.lastPath;
        u.lastEvent = meta.lastEvent;
        u.device = meta.device;
        u.country = meta.country;
      }
    });
  }

  const config = {
    agoraAppId: process.env.NEXT_PUBLIC_AGORA_APP_ID
      ? `${process.env.NEXT_PUBLIC_AGORA_APP_ID.substring(0, 5)}...${process.env.NEXT_PUBLIC_AGORA_APP_ID.slice(-4)}`
      : 'MISSING',
    agoraCert: process.env.AGORA_APP_CERTIFICATE
      ? `${process.env.AGORA_APP_CERTIFICATE.substring(0, 5)}...${process.env.AGORA_APP_CERTIFICATE.slice(-4)}`
      : 'MISSING (Check Vercel)',
    kvConnected: true,
    ablyConfigured: Boolean(process.env.ABLY_API_KEY),
    razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_SECRET),
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
  };

  const userList = Array.from(users.values()).sort(
    (a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0) || b.balance - a.balance
  );

  const payload = {
    users: userList,
    withdrawals: withdrawals || [],
    config,
  };
  adminDataCache = { payload, expiresAt: now + ADMIN_DATA_CACHE_TTL_MS };
  return NextResponse.json(payload);
}

import { NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { kv, hasKV } from '@/app/lib/kv';
import { ADMIN_EMAILS } from '@/app/config';

export const dynamic = 'force-dynamic';

function isSendableFcmToken(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  const clean = token.trim();
  if (!clean) return false;
  if (/^https?:\/\//i.test(clean)) return false;
  return true;
}

export async function GET() {
  try {
    const user = await currentUser();
    const emails = (user?.emailAddresses || [])
      .map((e) => e.emailAddress?.toLowerCase().trim())
      .filter(Boolean);

    if (!emails.some((e) => ADMIN_EMAILS.includes(e))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    if (!hasKV) {
      return NextResponse.json({
        usersWithAlerts: 0,
        totalDevices: 0,
        pwaUsers: 0,
        pwaDevices: 0,
        pwaInstalls: 0,
      });
    }

    const [
      ownerKeys,
      fcmTokenListKeys,
      fcmTokenSingleKeys,
      pwaUsersCount,
      pwaDevicesCount,
      pwaInstallsCount,
    ] = await Promise.all([
      kv.keys('owner:*'),
      kv.keys('user:*:fcm_tokens'),
      kv.keys('user:*:fcm_token'),
      kv.scard('analytics:pwa_users').catch(() => 0),
      kv.scard('analytics:pwa_devices').catch(() => 0),
      kv.get<number>('analytics:pwa_installs').catch(() => 0),
    ]);

    const usernameToEmail = new Map<string, string>();
    if (ownerKeys.length > 0) {
      const ownerEmails = await kv.mget<(string | null)[]>(...ownerKeys);
      ownerKeys.forEach((key, idx) => {
        const email = ownerEmails[idx];
        const username = key.replace(/^owner:/, '').toLowerCase().trim();
        if (email) {
          usernameToEmail.set(username, email.toLowerCase().trim());
        }
      });
    }

    const [listVals, singleVals] = await Promise.all([
      fcmTokenListKeys.length > 0 ? kv.mget<unknown[]>(...fcmTokenListKeys) : Promise.resolve([]),
      fcmTokenSingleKeys.length > 0 ? kv.mget<unknown[]>(...fcmTokenSingleKeys) : Promise.resolve([]),
    ]);

    const uniqueTokens = new Set<string>();
    const usersWithValidToken = new Set<string>();

    fcmTokenListKeys.forEach((key, idx) => {
      const val = listVals[idx];
      if (!Array.isArray(val)) return;
      const valid = val.filter(isSendableFcmToken);
      if (valid.length === 0) return;
      valid.forEach((t) => uniqueTokens.add(t.trim()));
      const rawId = key.replace(/^user:/, '').replace(/:fcm_tokens$/, '').toLowerCase().trim();
      usersWithValidToken.add(usernameToEmail.get(rawId) || rawId);
    });

    fcmTokenSingleKeys.forEach((key, idx) => {
      const val = singleVals[idx];
      if (!isSendableFcmToken(val)) return;
      uniqueTokens.add(val.trim());
      const rawId = key.replace(/^user:/, '').replace(/:fcm_token$/, '').toLowerCase().trim();
      usersWithValidToken.add(usernameToEmail.get(rawId) || rawId);
    });

    return NextResponse.json({
      usersWithAlerts: usersWithValidToken.size,
      totalDevices: uniqueTokens.size,
      pwaUsers: Number(pwaUsersCount) || 0,
      pwaDevices: Number(pwaDevicesCount) || 0,
      pwaInstalls: Number(pwaInstallsCount) || 0,
    });
  } catch (err) {
    console.error('[Admin Push Stats API] Error:', err);
    return NextResponse.json({ error: 'Failed to load reach stats' }, { status: 500 });
  }
}

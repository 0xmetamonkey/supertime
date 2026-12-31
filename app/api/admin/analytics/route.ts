import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { kv, hasKV } from '@/app/lib/kv';
import { ADMIN_EMAILS } from '@/app/config';
import {
  getDevAnalyticsStore,
  LiveSession,
  StreamEventRecord,
} from '@/app/lib/analytics';
import { WithdrawalRequest } from '@/app/lib/economics';

export const dynamic = 'force-dynamic';

const ANALYTICS_CACHE_TTL_MS = 30_000;
const analyticsCache = new Map<number, { payload: Record<string, unknown>; expiresAt: number }>();

function parseZRangeWithScores(raw: unknown): Array<{ name: string; count: number }> {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const items: Array<{ name: string; count: number }> = [];
  for (let i = 0; i < raw.length; i += 2) {
    const member = raw[i];
    const score = raw[i + 1];
    if (member !== undefined && score !== undefined) {
      items.push({ name: String(member), count: Number(score) || 0 });
    }
  }
  return items;
}

function parseDailyHash(hash: Record<string, unknown> | null | undefined) {
  const h = hash || {};
  const num = (k: string) => Number(h[k] || 0);
  const pageViews = num('type:page_view') + num('type:profile_view');
  const clicks = num('type:ui_click');
  const errors = num('type:client_error') + num('cat:error');
  const calls = num('cat:call');
  const streams = num('cat:stream');
  const chats = num('cat:chat');
  const payments = num('cat:revenue');
  const signups = num('type:user_onboarded') + num('type:waitlist_join');
  const revenueInr = num('revenue_inr');
  const totalEvents = num('total');
  return {
    totalEvents,
    pageViews,
    clicks,
    errors,
    calls,
    streams,
    chats,
    payments,
    signups,
    revenueInr,
  };
}

function topFromMap(m: Map<string, number> | undefined, limit = 12) {
  if (!m) return [];
  return Array.from(m.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

export async function GET(req: NextRequest) {
  const user = await currentUser();
  const emails = (user?.emailAddresses || [])
    .map((e) => e.emailAddress?.toLowerCase().trim())
    .filter(Boolean);

  if (!emails.some((e) => ADMIN_EMAILS.includes(e))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const rangeParam = searchParams.get('range') === '30d' ? 30 : 7;
  const userEmailParam = searchParams.get('userEmail')?.toLowerCase().trim();
  const forceFresh = searchParams.get('fresh') === '1';

  const now = Date.now();
  if (!userEmailParam && !forceFresh) {
    const cached = analyticsCache.get(rangeParam);
    if (cached && cached.expiresAt > now) {
      return NextResponse.json(cached.payload);
    }
  }
  const todayKey = new Date(now).toISOString().slice(0, 10);
  const yesterdayKey = new Date(now - 86400_000).toISOString().slice(0, 10);

  const dateKeys: string[] = [];
  for (let i = rangeParam - 1; i >= 0; i--) {
    dateKeys.push(new Date(now - i * 86400_000).toISOString().slice(0, 10));
  }

  const hourKeys: Array<{ key: string; label: string }> = [];
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now - i * 3600_000);
    hourKeys.push({
      key: d.toISOString().slice(0, 13),
      label: d.toISOString().slice(11, 13) + ':00',
    });
  }

  if (userEmailParam) {
    if (!hasKV) {
      const store = getDevAnalyticsStore();
      return NextResponse.json({
        userTimeline: store.userFeed.get(userEmailParam) || [],
        userMeta: store.userMeta.get(userEmailParam) || null,
      });
    }
    const [feedRaw, meta] = await Promise.all([
      kv.lrange<string | StreamEventRecord>(`analytics:user:feed:${userEmailParam}`, 0, 49),
      kv.get<Record<string, unknown>>(`analytics:user:meta:${userEmailParam}`),
    ]);
    const userTimeline = (feedRaw || [])
      .map((item) => {
        if (typeof item === 'string') {
          try {
            return JSON.parse(item) as StreamEventRecord;
          } catch {
            return null;
          }
        }
        return item;
      })
      .filter(Boolean);
    return NextResponse.json({ userTimeline, userMeta: meta || null });
  }

  if (!hasKV) {
    const store = getDevAnalyticsStore();
    const activeSessions = Array.from(store.liveSessions.values())
      .filter((s) => now - s.lastSeenAt <= 5 * 60 * 1000)
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt);

    const activeNowCount = activeSessions.filter((s) => now - s.lastSeenAt <= 60_000).length;
    const todaySummary = parseDailyHash(store.daily.get(todayKey));
    const yesterdaySummary = parseDailyHash(store.daily.get(yesterdayKey));

    const dailySeries = dateKeys.map((dk) => ({
      date: dk,
      ...parseDailyHash(store.daily.get(dk)),
      uniqueVisitors: store.uv.get(dk)?.size || 0,
      dau: store.dau.get(dk)?.size || 0,
    }));

    const hourly24h = hourKeys.map(({ key, label }) => {
      const h = store.hourly.get(key) || {};
      return {
        hour: label,
        key,
        events: Number(h.total || 0),
        pageViews: Number(h['cat:navigation'] || 0),
        calls: Number(h['cat:call'] || 0),
        payments: Number(h['cat:revenue'] || 0),
        revenueInr: Number(h.revenue_inr || 0),
        errors: Number(h['cat:error'] || 0),
      };
    });

    return NextResponse.json({
      source: 'memory',
      timestamp: now,
      live: {
        activeNowCount,
        active5mCount: activeSessions.length,
        liveSessions: activeSessions.slice(0, 50),
        liveBroadcasts: [],
      },
      summary: {
        today: {
          ...todaySummary,
          uniqueVisitors: store.uv.get(todayKey)?.size || 0,
          dau: store.dau.get(todayKey)?.size || 0,
        },
        yesterday: {
          ...yesterdaySummary,
          uniqueVisitors: store.uv.get(yesterdayKey)?.size || 0,
          dau: store.dau.get(yesterdayKey)?.size || 0,
        },
        platform: {
          totalRevenue: 0,
          totalCommission: 0,
          planRevenue: 0,
          pendingWithdrawalsCount: 0,
          pendingWithdrawalsInr: 0,
          totalUsers: 0,
          totalCreators: 0,
          waitlistCount: 0,
        },
      },
      timeseries: {
        hourly24h,
        daily: dailySeries,
      },
      breakdowns: {
        topPages: topFromMap(store.pages.get(todayKey), 12),
        topEvents: topFromMap(store.events.get(todayKey), 15),
        topClicks: topFromMap(store.clicks.get(todayKey), 12),
        topCreators: topFromMap(store.creators.get(todayKey), 10),
        devices: topFromMap(store.devices.get(todayKey), 6),
        countries: topFromMap(store.countries.get(todayKey), 10),
        referrers: topFromMap(store.referrers.get(todayKey), 10),
      },
      recentEvents: store.recentEvents.slice(0, 120),
    });
  }

  try {
    const liveIds =
      (await kv.zrange<string[]>('analytics:live:zset', now - 5 * 60 * 1000, '+inf', {
        byScore: true,
      })) || [];

    const pipe = kv.pipeline();
    pipe.lrange('analytics:stream:recent', 0, 119);
    pipe.zrange(`analytics:pages:${todayKey}`, 0, 11, { rev: true, withScores: true });
    pipe.zrange(`analytics:events:${todayKey}`, 0, 14, { rev: true, withScores: true });
    pipe.zrange(`analytics:clicks:${todayKey}`, 0, 11, { rev: true, withScores: true });
    pipe.zrange(`analytics:creators:${todayKey}`, 0, 9, { rev: true, withScores: true });
    pipe.zrange(`analytics:devices:${todayKey}`, 0, 5, { rev: true, withScores: true });
    pipe.zrange(`analytics:countries:${todayKey}`, 0, 9, { rev: true, withScores: true });
    pipe.zrange(`analytics:referrers:${todayKey}`, 0, 9, { rev: true, withScores: true });

    pipe.get('platform:revenue');
    pipe.get('platform:commission:total');
    pipe.get('platform:revenue:plans');
    pipe.get('withdrawals:list');
    pipe.scard('waitlist_emails');

    const allDates = Array.from(new Set([...dateKeys, yesterdayKey]));
    for (const dk of allDates) {
      pipe.hgetall(`analytics:daily:${dk}`);
      pipe.scard(`analytics:uv:${dk}`);
      pipe.scard(`analytics:dau:${dk}`);
    }

    for (const { key } of hourKeys) {
      pipe.hgetall(`analytics:hourly:${key}`);
    }

    const [results, ownerKeys, balanceKeys, liveFlagKeys] = await Promise.all([
      pipe.exec(),
      kv.keys('owner:*'),
      kv.keys('balance:*'),
      kv.keys('user:*:isLive'),
    ]);

    let idx = 0;
    const recentRaw = (results[idx++] as Array<string | StreamEventRecord>) || [];
    const topPages = parseZRangeWithScores(results[idx++]);
    const topEvents = parseZRangeWithScores(results[idx++]);
    const topClicks = parseZRangeWithScores(results[idx++]);
    const topCreators = parseZRangeWithScores(results[idx++]);
    const devices = parseZRangeWithScores(results[idx++]);
    const countries = parseZRangeWithScores(results[idx++]);
    const referrers = parseZRangeWithScores(results[idx++]);

    const totalRevenue = Number(results[idx++] || 0);
    const totalCommission = Number(results[idx++] || 0);
    const planRevenue = Number(results[idx++] || 0);
    const withdrawalsList = (results[idx++] as WithdrawalRequest[]) || [];
    const waitlistCount = Number(results[idx++] || 0);

    const dailyMap = new Map<
      string,
      ReturnType<typeof parseDailyHash> & { uniqueVisitors: number; dau: number }
    >();
    for (const dk of allDates) {
      const h = results[idx++] as Record<string, unknown> | null;
      const uv = Number(results[idx++] || 0);
      const dau = Number(results[idx++] || 0);
      dailyMap.set(dk, { ...parseDailyHash(h), uniqueVisitors: uv, dau });
    }

    const hourly24h = hourKeys.map(({ key, label }) => {
      const h = (results[idx++] as Record<string, unknown> | null) || {};
      return {
        hour: label,
        key,
        events: Number(h.total || 0),
        pageViews: Number(h['cat:navigation'] || 0),
        calls: Number(h['cat:call'] || 0),
        payments: Number(h['cat:revenue'] || 0),
        revenueInr: Number(h.revenue_inr || 0),
        errors: Number(h['cat:error'] || 0),
      };
    });

    let liveSessions: LiveSession[] = [];
    if (liveIds.length > 0) {
      const rawSessions = await kv.mget<(LiveSession | null)[]>(
        ...liveIds.slice(0, 100).map((id) => `analytics:live:sess:${id}`)
      );
      liveSessions = rawSessions
        .filter((s): s is LiveSession => Boolean(s && s.sessionId))
        .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
    }

    const activeSessionEmails = new Set(
      liveSessions.map((s) => s.email?.toLowerCase().trim()).filter((e): e is string => Boolean(e))
    );
    const activeSessionUsernames = new Set(
      liveSessions.map((s) => s.username?.toLowerCase().trim()).filter((u): u is string => Boolean(u))
    );

    const liveBroadcasts: Array<{ email: string; username?: string }> = [];
    if (liveFlagKeys.length > 0) {
      const liveValues = await kv.mget<boolean[]>(...liveFlagKeys);
      const liveEmails = liveFlagKeys
        .map((k, i) => (liveValues[i] ? k.replace('user:', '').replace(':isLive', '') : null))
        .filter((e): e is string => Boolean(e));

      if (liveEmails.length > 0) {
        const usernames = await kv.mget<(string | null)[]>(
          ...liveEmails.map((em) => `user:${em}:username`)
        );
        const staleKeys: string[] = [];
        liveEmails.forEach((em, i) => {
          const uname = usernames[i] || undefined;
          const isActuallyOnline =
            activeSessionEmails.has(em.toLowerCase()) ||
            Boolean(uname && activeSessionUsernames.has(uname.toLowerCase()));
          if (isActuallyOnline) {
            liveBroadcasts.push({ email: em, username: uname });
          } else {
            staleKeys.push(`user:${em}:isLive`);
          }
        });
        if (staleKeys.length > 0) {
          void Promise.allSettled(staleKeys.map((k) => kv.del(k)));
        }
      }
    }

    const activeNowCount = liveSessions.filter((s) => now - s.lastSeenAt <= 90_000).length;
    const recentEvents = recentRaw
      .map((item) => {
        if (typeof item === 'string') {
          try {
            return JSON.parse(item) as StreamEventRecord;
          } catch {
            return null;
          }
        }
        return item;
      })
      .filter((e): e is StreamEventRecord => Boolean(e));

    const pendingWithdrawals = withdrawalsList.filter((w) => w.status === 'PENDING');
    const pendingWithdrawalsInr = pendingWithdrawals.reduce((acc, w) => acc + (Number(w.amount) || 0), 0);

    const todaySummary = dailyMap.get(todayKey) || {
      ...parseDailyHash(null),
      uniqueVisitors: 0,
      dau: 0,
    };
    const yesterdaySummary = dailyMap.get(yesterdayKey) || {
      ...parseDailyHash(null),
      uniqueVisitors: 0,
      dau: 0,
    };

    const dailySeries = dateKeys.map((dk) => ({
      date: dk,
      ...(dailyMap.get(dk) || { ...parseDailyHash(null), uniqueVisitors: 0, dau: 0 }),
    }));

    const payload = {
      source: 'kv',
      timestamp: now,
      live: {
        activeNowCount,
        active5mCount: liveSessions.length,
        liveSessions: liveSessions.slice(0, 60),
        liveBroadcasts,
      },
      summary: {
        today: todaySummary,
        yesterday: yesterdaySummary,
        platform: {
          totalRevenue,
          totalCommission,
          planRevenue,
          pendingWithdrawalsCount: pendingWithdrawals.length,
          pendingWithdrawalsInr,
          totalUsers: Math.max(ownerKeys.length, balanceKeys.length),
          totalCreators: ownerKeys.length,
          waitlistCount,
        },
      },
      timeseries: {
        hourly24h,
        daily: dailySeries,
      },
      breakdowns: {
        topPages,
        topEvents,
        topClicks,
        topCreators,
        devices,
        countries,
        referrers,
      },
      recentEvents,
    };

    analyticsCache.set(rangeParam, { payload, expiresAt: now + ANALYTICS_CACHE_TTL_MS });
    return NextResponse.json(payload);
  } catch (error) {
    console.error('[Admin Analytics API] Error:', error);
    return NextResponse.json({ error: 'Failed to load analytics' }, { status: 500 });
  }
}

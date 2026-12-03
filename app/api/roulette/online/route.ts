import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const ONLINE_CACHE_TTL_MS = 5000;
type CachedStats = { count: number; activeMatches: number; queued: number; timestamp: number };
let cachedOnlineStats: (CachedStats & { expiresAt: number }) | null = null;
let inflightStats: Promise<CachedStats> | null = null;

export async function GET() {
  const now = Date.now();
  if (cachedOnlineStats && now < cachedOnlineStats.expiresAt) {
    return NextResponse.json({
      count: cachedOnlineStats.count,
      activeMatches: cachedOnlineStats.activeMatches,
      queued: cachedOnlineStats.queued,
      timestamp: cachedOnlineStats.timestamp,
    });
  }

  if (!inflightStats) {
    inflightStats = (async () => {
      const memQueue = globalThis.__rouletteMemoryQueue?.size || 0;
      const memSessions = globalThis.__rouletteSessions?.size || 0;
      const localCount = memQueue + memSessions * 2;

      const fallbackSignalingUrl =
        process.env.NODE_ENV === 'production'
          ? 'https://roulette-signaling-production.up.railway.app'
          : 'http://127.0.0.1:3001';
      const socketUrl = (
        process.env.ROULETTE_SOCKET_URL ||
        process.env.NEXT_PUBLIC_ROULETTE_SOCKET_URL ||
        fallbackSignalingUrl
      ).replace(/\/$/, '');

      try {
        const res = await fetch(`${socketUrl}/health`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(1500),
        });
        if (res.ok) {
          const health = await res.json();
          const stats: CachedStats = {
            count: typeof health?.connections === 'number' ? health.connections : localCount,
            activeMatches: typeof health?.activeMatches === 'number' ? health.activeMatches : memSessions,
            queued: typeof health?.queued === 'number' ? health.queued : memQueue,
            timestamp: Date.now(),
          };
          cachedOnlineStats = { ...stats, expiresAt: Date.now() + ONLINE_CACHE_TTL_MS };
          return stats;
        }
      } catch {
        // Fallback cleanly if signaling health endpoint is unreachable
      }

      const fallback: CachedStats = {
        count: localCount,
        activeMatches: memSessions,
        queued: memQueue,
        timestamp: Date.now(),
      };
      cachedOnlineStats = { ...fallback, expiresAt: Date.now() + ONLINE_CACHE_TTL_MS };
      return fallback;
    })().finally(() => {
      inflightStats = null;
    });
  }

  const data = await inflightStats;
  return NextResponse.json(data);
}

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const now = Date.now();
  const memQueue = globalThis.__rouletteMemoryQueue?.size || 0;
  const memSessions = globalThis.__rouletteSessions?.size || 0;
  const localCount = memQueue + memSessions * 2;

  const socketUrl = (
    process.env.ROULETTE_SOCKET_URL ||
    process.env.NEXT_PUBLIC_ROULETTE_SOCKET_URL ||
    'http://127.0.0.1:3001'
  ).replace(/\/$/, '');

  try {
    const res = await fetch(`${socketUrl}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const health = await res.json();
      const count = typeof health?.connections === 'number' ? health.connections : localCount;
      return NextResponse.json({
        count,
        activeMatches: typeof health?.activeMatches === 'number' ? health.activeMatches : memSessions,
        queued: typeof health?.queued === 'number' ? health.queued : memQueue,
        timestamp: now,
      });
    }
  } catch {
    // Fallback to in-memory counts if signaling server health endpoint is unreachable
  }

  return NextResponse.json({
    count: localCount,
    activeMatches: memSessions,
    queued: memQueue,
    timestamp: now,
  });
}

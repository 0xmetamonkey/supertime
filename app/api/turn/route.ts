import { NextRequest, NextResponse } from 'next/server';
import { turnRatelimit, checkRateLimitStrict } from '@/app/lib/ratelimit';

export const dynamic = 'force-dynamic';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const TURN_CACHE_TTL_MS = 10 * 60 * 1000; // 10-minute server cache (credentials themselves have 24h TTL)
type CachedTurnResult = { iceServers: IceServerEntry[]; providers: string[]; ttl: number; expiresAt: number };
const turnCache = new Map<string, CachedTurnResult>();
const turnInflight = new Map<string, Promise<CachedTurnResult>>();

const BASE_STUN_SERVERS: IceServerEntry[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store, max-age=0',
};

async function fetchCloudflareTurn(ttl = 86400): Promise<IceServerEntry[] | null> {
  const tokenId = process.env.CLOUDFLARE_TURN_TOKEN_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (!tokenId || !apiToken) return null;

  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${tokenId}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl }),
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      console.warn(`[TURN Pool] Cloudflare returned HTTP ${res.status}`);
      return null;
    }

    const data = await res.json();
    const servers: IceServerEntry[] = Array.isArray(data?.iceServers)
      ? data.iceServers
      : data?.iceServers
      ? [data.iceServers]
      : [];

    return servers.length > 0 ? servers : null;
  } catch (err) {
    console.warn('[TURN Pool] Cloudflare fetch failed:', err);
    return null;
  }
}

async function fetchMeteredTurn(): Promise<IceServerEntry[] | null> {
  const domain = process.env.METERED_TURN_DOMAIN?.trim();
  const apiKey = process.env.METERED_TURN_API_KEY?.trim();
  if (!domain || !apiKey) return null;

  const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  try {
    const res = await fetch(
      `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`,
      {
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      }
    );
    if (!res.ok) {
      console.warn(`[TURN Pool] Metered returned HTTP ${res.status}`);
      return null;
    }
    const data = await res.json();
    const servers: IceServerEntry[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.iceServers)
      ? data.iceServers
      : [];
    return servers.length > 0 ? servers : null;
  } catch (err) {
    console.warn('[TURN Pool] Metered fetch failed:', err);
    return null;
  }
}

function getOciTurn(): IceServerEntry[] | null {
  const rawUrls = process.env.OCI_TURN_URLS?.trim();
  const username = process.env.OCI_TURN_USERNAME?.trim();
  const credential = process.env.OCI_TURN_CREDENTIAL?.trim();
  if (!rawUrls || !username || !credential) return null;

  const urls = rawUrls
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (urls.length === 0) return null;

  return [{ urls, username, credential }];
}

function deduplicateIceServers(entries: IceServerEntry[]): IceServerEntry[] {
  const seen = new Set<string>();
  const result: IceServerEntry[] = [];
  for (const entry of entries) {
    const key = `${JSON.stringify(entry.urls)}|${entry.username || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(entry);
    }
  }
  return result;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const clientIp =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const allowed = await checkRateLimitStrict(turnRatelimit, clientIp);
  if (!allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429, headers: CORS_HEADERS });
  }

  const includeBackups = req.nextUrl.searchParams.get('includeBackups') === '1';
  const cacheKey = includeBackups ? 'with-backups' : 'primary';
  const now = Date.now();
  const cached = turnCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return NextResponse.json(
      { iceServers: cached.iceServers, providers: cached.providers, ttl: cached.ttl },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const ttl = 86400;
  let pending = turnInflight.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const providersUsed: string[] = [];
      const collected: IceServerEntry[] = [...BASE_STUN_SERVERS];

      // Priority 1: Cloudflare Realtime TURN
      const cfServers = await fetchCloudflareTurn(ttl);
      if (cfServers) {
        collected.push(...cfServers);
        providersUsed.push('cloudflare');
      }

      // Priority 2: Metered Open Relay (used on failover or if includeBackups=1)
      if (!cfServers || includeBackups) {
        const meteredServers = await fetchMeteredTurn();
        if (meteredServers) {
          collected.push(...meteredServers);
          providersUsed.push('metered');
        }
      }

      // Priority 3: Self-hosted OCI Coturn (used on failover or if includeBackups=1)
      if ((!cfServers && providersUsed.length === 0) || includeBackups) {
        const ociServers = getOciTurn();
        if (ociServers) {
          collected.push(...ociServers);
          providersUsed.push('oci');
        }
      }

      // Priority 4: Railway Signaling TURN relay fallback (if Vercel env vars aren't configured yet)
      if (providersUsed.length === 0 || includeBackups) {
        try {
          const signalingUrl = (
            process.env.ROULETTE_SOCKET_URL ||
            process.env.NEXT_PUBLIC_ROULETTE_SOCKET_URL ||
            (process.env.NODE_ENV === 'production'
              ? 'https://roulette-signaling-production.up.railway.app'
              : '')
          ).replace(/\/$/, '');
          if (signalingUrl) {
            const rwRes = await fetch(`${signalingUrl}/turn`, {
              signal: AbortSignal.timeout(4000),
              cache: 'no-store',
            });
            if (rwRes.ok) {
              const rwData = await rwRes.json();
              if (Array.isArray(rwData?.iceServers) && rwData.iceServers.length > 0) {
                collected.push(...rwData.iceServers);
                if (Array.isArray(rwData.providers)) {
                  for (const p of rwData.providers) {
                    if (p && p !== 'stun-only' && !providersUsed.includes(p)) {
                      providersUsed.push(p);
                    }
                  }
                }
              }
            }
          }
        } catch (err) {
          console.warn('[TURN Pool] Signaling TURN fallback failed:', err);
        }
      }

      if (providersUsed.length === 0) {
        providersUsed.push('stun-only');
      }

      const result: CachedTurnResult = {
        iceServers: deduplicateIceServers(collected),
        providers: providersUsed,
        ttl,
        expiresAt: Date.now() + TURN_CACHE_TTL_MS,
      };
      // Only cache real TURN credentials; don't pin transient stun-only failures for 10 mins
      if (providersUsed.some((p) => p !== 'stun-only')) {
        turnCache.set(cacheKey, result);
      }
      return result;
    })().finally(() => {
      turnInflight.delete(cacheKey);
    });
    turnInflight.set(cacheKey, pending);
  }

  const payload = await pending;
  return NextResponse.json(
    {
      iceServers: payload.iceServers,
      providers: payload.providers,
      ttl: payload.ttl,
    },
    { status: 200, headers: CORS_HEADERS }
  );
}

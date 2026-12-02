import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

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
  const includeBackups = req.nextUrl.searchParams.get('includeBackups') === '1';
  const ttl = 86400;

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

  if (providersUsed.length === 0) {
    providersUsed.push('stun-only');
  }

  return NextResponse.json(
    {
      iceServers: deduplicateIceServers(collected),
      providers: providersUsed,
      ttl,
    },
    { status: 200, headers: CORS_HEADERS }
  );
}

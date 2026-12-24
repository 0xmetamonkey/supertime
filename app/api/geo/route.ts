import { NextRequest, NextResponse } from 'next/server';

const regionFormatter =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function cleanHeaderValue(raw: string | null): string {
  if (!raw) return '';
  const normalized = raw.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(normalized).trim();
  } catch {
    return normalized.trim();
  }
}

function extractClientIp(req: NextRequest): string {
  const forwardedFor = req.headers.get('x-forwarded-for');
  const rawIp =
    forwardedFor?.split(',')[0]?.trim() ||
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    '';
  if (!rawIp) return '';
  return rawIp.replace(/^::ffff:/i, '');
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.toLowerCase().startsWith('fc') || ip.toLowerCase().startsWith('fd') || ip.toLowerCase().startsWith('fe80:')) return true;
  return false;
}

interface IpGeoFallback {
  city: string;
  region: string;
  country: string;
  countryCode: string;
}

async function fetchIpGeoFallback(clientIp: string): Promise<IpGeoFallback | null> {
  const isLocal = isPrivateOrLocalIp(clientIp);
  // In local development, querying without an explicit IP resolves the machine's public egress IP;
  // in production we must only look up a real public client IP so we never attribute a server IP.
  if (isLocal && process.env.NODE_ENV === 'production') return null;

  const targetUrl = isLocal
    ? 'https://ipwho.is/?fields=success,city,region,country,country_code'
    : `https://ipwho.is/${encodeURIComponent(clientIp)}?fields=success,city,region,country,country_code`;

  try {
    const res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(1600),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
    };
    if (!data?.success) return null;
    return {
      city: typeof data.city === 'string' ? data.city.trim() : '',
      region: typeof data.region === 'string' ? data.region.trim() : '',
      country: typeof data.country === 'string' ? data.country.trim() : '',
      countryCode: typeof data.country_code === 'string' ? data.country_code.trim().toUpperCase() : '',
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  let city = cleanHeaderValue(
    req.headers.get('x-vercel-ip-city') || req.headers.get('cf-ipcity')
  );
  let region = cleanHeaderValue(
    req.headers.get('x-vercel-ip-country-region') || req.headers.get('cf-region')
  );
  let countryCode = cleanHeaderValue(
    req.headers.get('x-vercel-ip-country') || req.headers.get('cf-ipcountry')
  ).toUpperCase();

  let country = '';
  if (countryCode && countryCode !== 'XX' && countryCode !== 'T1') {
    try {
      country = regionFormatter?.of(countryCode) || countryCode;
    } catch {
      country = countryCode;
    }
  }

  // Fallback to IP lookup whenever edge city is missing so other parties get an accurate city/country
  if (!city) {
    const fallback = await fetchIpGeoFallback(extractClientIp(req));
    if (fallback) {
      if (!city && fallback.city) city = fallback.city;
      if (!region && fallback.region) region = fallback.region;
      if (!countryCode && fallback.countryCode) countryCode = fallback.countryCode;
      if (!country && (fallback.country || countryCode)) {
        country = fallback.country || regionFormatter?.of(countryCode) || countryCode;
      }
    }
  }

  const place = city || region;
  const parts = [place, country].filter(Boolean);
  const label =
    parts.length === 2 && parts[0].toLowerCase() === parts[1].toLowerCase()
      ? parts[1]
      : parts.join(', ');

  return NextResponse.json(
    { city, region, country, countryCode, label },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

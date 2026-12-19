import { NextRequest, NextResponse } from 'next/server';

const regionFormatter =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function cleanHeaderValue(raw: string | null): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export async function GET(req: NextRequest) {
  const city = cleanHeaderValue(
    req.headers.get('x-vercel-ip-city') || req.headers.get('cf-ipcity')
  );
  const countryCode = cleanHeaderValue(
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

  const label = [city, country].filter(Boolean).join(', ');

  return NextResponse.json(
    { city, country, countryCode, label },
    { headers: { 'Cache-Control': 'private, max-age=300' } }
  );
}

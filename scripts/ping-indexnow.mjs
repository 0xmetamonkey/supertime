#!/usr/bin/env node
/**
 * Ping IndexNow (Bing, ChatGPT Search ecosystem, DuckDuckGo, Yandex)
 * with Supertime's live sitemap URLs or explicitly passed URLs.
 *
 * Usage:
 *   npm run seo:indexnow
 *   npm run seo:indexnow -- https://supertime.wtf/supertalk https://supertime.wtf/notes/omegle-alternatives
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const HOST = 'supertime.wtf';
const PUBLIC_DIR = path.join(ROOT, 'public');

function resolveIndexNowKey() {
  const fromEnv = process.env.INDEXNOW_KEY?.trim();
  if (fromEnv && /^[0-9a-zA-Z-]{8,128}$/.test(fromEnv)) {
    return fromEnv;
  }
  const files = existsSync(PUBLIC_DIR) ? readdirSync(PUBLIC_DIR) : [];
  const keyFile = files.find((f) => /^[0-9a-f]{32}\.txt$/i.test(f));
  if (!keyFile) {
    throw new Error('No 32-char hex IndexNow key file (<key>.txt) found in public/.');
  }
  return readFileSync(path.join(PUBLIC_DIR, keyFile), 'utf8').trim();
}

async function fetchSitemapUrls() {
  const res = await fetch(`https://${HOST}/sitemap.xml`, {
    headers: { 'User-Agent': 'Supertime-IndexNow/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch sitemap.xml: HTTP ${res.status}`);
  }
  const xml = await res.text();
  const urls = [];
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const loc = match[1].trim();
    if (loc.startsWith(`https://${HOST}`)) {
      urls.push(loc);
    }
  }
  return Array.from(new Set(urls));
}

async function main() {
  const key = resolveIndexNowKey();
  const keyLocation = `https://${HOST}/${key}.txt`;

  const cliUrls = process.argv.slice(2).filter((u) => u.startsWith('http'));
  const urlList = cliUrls.length > 0 ? cliUrls : await fetchSitemapUrls();

  if (urlList.length === 0) {
    console.log('[IndexNow] No URLs found to submit.');
    return;
  }

  console.log(`[IndexNow] Submitting ${urlList.length} URL(s) via ${keyLocation}...`);

  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: HOST,
      key,
      keyLocation,
      urlList: urlList.slice(0, 10000),
    }),
  });

  const body = await response.text().catch(() => '');
  console.log(`[IndexNow] Response HTTP ${response.status}${body ? `: ${body}` : ''}`);
  if (!response.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[IndexNow] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});

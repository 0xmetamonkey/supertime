/**
 * Safe idempotent launch credit grant + Resend notification script.
 *
 * Defaults to DRY RUN (`--dry-run`). Pass `--execute` ONLY after explicit founder approval.
 *
 * Usage:
 *   node scripts/grant-500-and-email.mjs --dry-run --source=clerk
 *   node scripts/grant-500-and-email.mjs --execute --source=clerk
 *   node scripts/grant-500-and-email.mjs --execute --source=union
 *
 * --source=clerk : Only active Clerk Production users (recommended: real verified accounts)
 * --source=union : Union of Clerk Production users + Redis owner/balance/meta emails
 */

import fs from 'fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
const Redis = require('ioredis');

dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env.vercel.local' });

const args = new Set(process.argv.slice(2));
const EXECUTE = args.has('--execute');
const SKIP_EMAIL = args.has('--skip-email');
const SOURCE = args.has('--source=union') ? 'union' : 'clerk';
const TARGET_FLOOR = 500;

const REDIS_URL = process.env.VALKEY_URL || process.env.REDIS_URL || process.env.KV_URL;
if (!REDIS_URL) {
  console.error('Missing VALKEY_URL / REDIS_URL / KV_URL');
  process.exit(1);
}

const RESEND_API_KEY = process.env.RESEND_API_KEY;
if (EXECUTE && !SKIP_EMAIL && !RESEND_API_KEY) {
  console.error('Missing RESEND_API_KEY for live email delivery (or pass --skip-email).');
  process.exit(1);
}

const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY;

async function fetchClerkEmails() {
  if (!CLERK_SECRET_KEY || !CLERK_SECRET_KEY.startsWith('sk_live_')) {
    const cachedPath = 'scripts/clerk-prod-emails.secret.json';
    if (fs.existsSync(cachedPath)) {
      const list = JSON.parse(fs.readFileSync(cachedPath, 'utf-8'));
      return Array.isArray(list) ? list.map((e) => String(e).trim().toLowerCase()).filter(Boolean) : [];
    }
    console.warn('WARN: Production CLERK_SECRET_KEY (sk_live_*) not found in local env.');
    return [];
  }
  const emails = new Set();
  let offset = 0;
  while (true) {
    const res = await fetch(`https://api.clerk.com/v1/users?limit=100&offset=${offset}`, {
      headers: { Authorization: `Bearer ${CLERK_SECRET_KEY}` },
    });
    if (!res.ok) break;
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const u of batch) {
      const addr = u.email_addresses?.[0]?.email_address?.trim().toLowerCase();
      if (addr) emails.add(addr);
    }
    if (batch.length < 100) break;
    offset += 100;
  }
  return [...emails];
}

function buildEmailHtml(delta, newBalance) {
  return `
    <div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111;line-height:1.6;">
      <p style="font-size:12px;text-transform:uppercase;letter-spacing:0.1em;color:#666;">Supertime Launch Credit</p>
      <h2 style="font-size:22px;margin:8px 0 12px;">You have ${newBalance} credits live on Supertime.</h2>
      <p>We topped up your Supertime wallet (+${delta} credits) so everyone starts on equal footing for launch week.</p>
      <p>Use your credits to join live calls, extend 30-second Supertalks (+time), book 1:1 sessions, or test your own creator link right now:</p>
      <p style="margin:20px 0;">
        <a href="https://supertime.wtf" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;">Open Supertime →</a>
        &nbsp;
        <a href="https://supertime.wtf/download" style="display:inline-block;border:1px solid #ddd;color:#111;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:600;">Install App</a>
      </p>
      <p style="font-size:12px;color:#666;">See you live tonight.<br/>— Aman, Supertime (hello@supertime.wtf)</p>
    </div>
  `;
}

async function sendBatchEmail(recipientsWithDelta) {
  const chunkSize = 100;
  let sent = 0;
  for (let i = 0; i < recipientsWithDelta.length; i += chunkSize) {
    const chunk = recipientsWithDelta.slice(i, i + chunkSize);
    const payload = chunk.map(({ email, delta, next }) => ({
      from: 'Supertime <hello@supertime.wtf>',
      to: [email],
      subject: `You now have ${next} Supertime credits live`,
      html: buildEmailHtml(delta, next),
    }));
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend batch failed (${res.status}): ${errText}`);
    }
    sent += chunk.length;
  }
  return sent;
}

(async () => {
  const r = new Redis(REDIS_URL, { enableReadyCheck: false });
  const emailSet = new Set(await fetchClerkEmails());

  if (SOURCE === 'union' || emailSet.size === 0) {
    const [owners, bals, metas] = await Promise.all([
      r.keys('owner:*'),
      r.keys('balance:*'),
      r.keys('analytics:user:meta:*'),
    ]);
    const ownerVals = owners.length ? await r.mget(...owners) : [];
    ownerVals.forEach((v) => {
      if (!v) return;
      const e = String(v).replace(/^"|"$/g, '').trim().toLowerCase();
      if (e.includes('@')) emailSet.add(e);
    });
    bals.forEach((k) => {
      const e = k.replace('balance:', '').trim().toLowerCase();
      if (e.includes('@')) emailSet.add(e);
    });
    metas.forEach((k) => {
      const e = k.replace('analytics:user:meta:', '').trim().toLowerCase();
      if (e.includes('@')) emailSet.add(e);
    });
  }

  const emails = [...emailSet].sort();
  const balVals = emails.length ? await r.mget(...emails.map((e) => `balance:${e}`)) : [];
  const grantFlags = emails.length ? await r.mget(...emails.map((e) => `promo:launch_500:${e}`)) : [];

  const toGrant = [];
  let alreadyEligible = 0;

  emails.forEach((email, idx) => {
    let bal = 0;
    if (balVals[idx] !== null && balVals[idx] !== undefined) {
      try { bal = Number(JSON.parse(balVals[idx])) || 0; } catch { bal = Number(balVals[idx]) || 0; }
    }
    if (grantFlags[idx] || bal >= TARGET_FLOOR) {
      alreadyEligible++;
      return;
    }
    toGrant.push({ email, current: bal, delta: TARGET_FLOOR - bal, next: TARGET_FLOOR });
  });

  const totalCreditsToMint = toGrant.reduce((acc, row) => acc + row.delta, 0);

  console.log(JSON.stringify({
    mode: EXECUTE ? 'EXECUTE' : 'DRY_RUN',
    source: SOURCE,
    totalScanned: emails.length,
    alreadyAtOrOver500: alreadyEligible,
    usersToTopUp: toGrant.length,
    totalCreditsToMint,
    estimatedMaxWithdrawableLiabilityInr: Math.floor(totalCreditsToMint * 0.8),
  }, null, 2));

  if (!EXECUTE) {
    console.log('Dry-run complete. No DB writes or emails were sent. Pass --execute after approval.');
    process.exit(0);
  }

  for (const item of toGrant) {
    await r.set(`balance:${item.email}`, String(item.next));
    await r.set(`promo:launch_500:${item.email}`, String(Date.now()));
  }
  console.log(`Updated ${toGrant.length} user balances to ${TARGET_FLOOR}.`);

  if (!SKIP_EMAIL && toGrant.length > 0) {
    const sent = await sendBatchEmail(toGrant);
    console.log(`Sent ${sent} Resend notifications.`);
  }

  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Payment reconciliation — read-only.
 *
 * Answers one question the app currently cannot answer on its own: is there money
 * Razorpay captured that we never delivered? Before the /api/payment/webhook route
 * existed, fulfilment only happened if the buyer's browser came back and called
 * verify, so a closed tab meant a captured payment with no plan and no trace.
 *
 * Every order the app opens is now written to `pay:order:<id>`. This script walks
 * that ledger, asks Razorpay what really happened to each one, and prints the
 * diff. Run it weekly, or after any payment support ticket.
 *
 *   node scripts/reconcile-payments.js            # unpaid, paid-but-unfulfilled
 *   node scripts/reconcile-payments.js --days 14  # only orders from the last 14 days
 *
 * Nothing here writes. To fix a hit, the buyer's plan can be granted with
 * scripts/fix-user.js (or by asking them to open /pricing and re-run checkout).
 */
require('dotenv').config({ path: '.env.local' });
const { kv } = require('@vercel/kv');
const Razorpay = require('razorpay');

const args = process.argv.slice(2);
const daysIndex = args.indexOf('--days');
const WINDOW_DAYS = daysIndex !== -1 ? Number(args[daysIndex + 1]) || 30 : 30;

function rupees(paise) {
  return Math.floor(Number(paise || 0) / 100);
}

async function main() {
  if (!process.env.KV_URL) {
    console.error('KV_URL is not set — nothing to reconcile against.');
    process.exit(1);
  }
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    console.error('Razorpay keys are not configured in .env.local.');
    process.exit(1);
  }

  const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const cutoff = Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000;

  const keys = await kv.keys('pay:order:*');
  console.log(`\n=== PAYMENT RECONCILIATION (last ${WINDOW_DAYS} days) ===`);
  console.log(`${keys.length} orders recorded in the ledger.`);

  const problems = [];
  let checked = 0;
  let fulfilled = 0;
  let stillOpen = 0;

  for (const key of keys) {
    const entry = await kv.get(key);
    if (!entry || entry.createdAt < cutoff) continue;
    checked++;

    if (entry.fulfilled) { fulfilled++; continue; }

    let order;
    try {
      order = await razorpay.orders.fetch(entry.id);
    } catch (error) {
      problems.push({ order: entry.id, type: entry.type, issue: `could not fetch: ${error.message}` });
      continue;
    }

    if (order.status !== 'paid') {
      stillOpen++;
      continue;
    }

    // Razorpay says this order is paid and our ledger says nothing was delivered.
    const paymentId = (order.payments && order.payments[0]) || entry.paymentId || '';
    const claim = paymentId ? await kv.get(`payment:processed:${paymentId}`) : null;
    const buyer = entry.notes && (entry.notes.email || entry.notes.buyerEmail);

    if (entry.type === 'account_plan') {
      const expiresRaw = buyer ? await kv.get(`user:${String(buyer).toLowerCase()}:plan:expires_at`) : null;
      const active = typeof expiresRaw === 'number' && expiresRaw > Date.now();
      problems.push({
        order: entry.id,
        type: 'account_plan',
        amount: rupees(order.amount),
        buyer,
        issue: active
          ? `paid, plan already active (claim=${claim ? 'yes' : 'no'}) — ledger row stale, no action`
          : `PAID ${rupees(order.amount)} INR, PLAN NOT GRANTED — support needs to fix this`,
      });
    } else {
      problems.push({
        order: entry.id,
        type: entry.type || 'unknown',
        amount: rupees(order.amount),
        buyer,
        issue: claim
          ? `paid and claimed by the client path — ledger row stale, no action`
          : `PAID ${rupees(order.amount)} INR, NEVER FULFILLED (${entry.type || 'unknown'}) — creator not credited`,
      });
    }
  }

  console.log(`\nScanned ${checked} ledger orders: ${fulfilled} fulfilled, ${stillOpen} still awaiting payment.`);

  const unclaimed = (await kv.get('pay:unclaimed:list')) || [];
  if (unclaimed.length) {
    console.log(`\n=== WEBHOOK SAW CAPTURED, CLIENT NEVER CLAIMED (${unclaimed.length}) ===`);
    for (const row of unclaimed.slice(0, 25)) {
      console.log(`  ${row.orderId}  ${row.type}  ₹${row.amountRupees}  ${new Date(row.seenAt).toISOString()}`);
    }
  }

  const real = problems.filter((p) => /PAID/.test(p.issue));
  const stale = problems.filter((p) => !/PAID/.test(p.issue));

  if (stale.length) {
    console.log(`\n=== COSMETIC (${stale.length}) — paid, delivered, ledger row not updated ===`);
    for (const p of stale) console.log(`  ${p.order} ${p.type || ''}: ${p.issue}`);
  }

  if (real.length) {
    console.log(`\n!! ACTION NEEDED — ${real.length} captured payment(s) with nothing delivered:`);
    for (const p of real) {
      console.log(`  ${p.order}  ${p.type}  ₹${p.amount}  ${p.buyer || 'no email on order'}`);
      console.log(`     ${p.issue}`);
    }
    console.log('\nEnable the Razorpay webhook (see app/api/payment/webhook/route.ts) so this');
    console.log('cannot happen again; the webhook grants plan orders server-side on its own.');
    process.exitCode = 1;
  } else {
    console.log('\nOK — no captured payment is missing fulfilment.');
  }
}

main().catch((error) => {
  console.error('Reconcile failed:', error);
  process.exit(1);
});

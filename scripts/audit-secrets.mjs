#!/usr/bin/env node
/**
 * Secret scanner for tracked files.
 *
 * The repo is public and MIT-licensed, so a single committed credential is a
 * live incident, not a cleanup task. This is a cheap, dependency-free gate that
 * runs in CI (and locally before a commit) and fails on anything that looks like
 * a real key, using the shapes this stack actually issues: Razorpay, Clerk,
 * Upstash, Stripe, Groq, Google, Cloudflare, Solana/ETH private keys, and the
 * Supertime signaling bearer token.
 *
 * Usage:
 *   node scripts/audit-secrets.mjs              # scan tracked files
 *   node scripts/audit-secrets.mjs --staged     # scan only staged changes
 *   node scripts/audit-secrets.mjs --all        # tracked + untracked (respects .gitignore)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const MODE = args.includes('--staged') ? 'staged' : args.includes('--all') ? 'all' : 'tracked';
const AS_JSON = args.includes('--json');

// High-signal patterns. Ordered most specific first so a line reports once.
const RULES = [
  { id: 'razorpay-secret', re: /\bsk_(live|test)_[0-9A-Za-z]{8,}\b/ },
  { id: 'stripe-secret', re: /\brk_live_[0-9A-Za-z]{8,}\b/ },
  { id: 'clerk-secret-key', re: /\bsk_live_[0-9a-zA-Z]{20,}\b/ },
  { id: 'clerk-oauth-secret', re: /\bsk_(live|test)_oidc\.[0-9A-Za-z._-]{10,}\b/ },
  { id: 'webhook-secret', re: /\b(whsec|sigsec)_[0-9A-Za-z]{16,}\b/ },
  { id: 'upstash-redis-url', re: /\bhttps:\/\/[a-z0-9]+:[a-z0-9-]{12,}@[^/\s]*upstash\.io\b/i },
  { id: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'slack-token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
  { id: 'github-token', re: /\b(ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/ },
  { id: 'gitlab-token', re: /\bglpat-[0-9A-Za-z_-]{16,}\b/ },
  { id: 'openai-key', re: /\bsk-proj-[0-9A-Za-z_-]{16,}\b/ },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  // Cloudflare tokens are ~37 chars; the left boundary keeps npm's
  // "sha512-CFjzYY..." integrity hashes from reading as one.
  { id: 'cloudflare-api-token', re: /(?<![A-Za-z0-9_-])CF[0-9A-Za-z_-]{35,}(?![0-9A-Za-z_-])/ },
  { id: 'sendgrid-key', re: /\bSG\.[0-9A-Za-z_-]{16,}\.[0-9A-Za-z_-]{16,}\b/ },
  { id: 'private-key-block', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  // Supertime signaling bearer tokens: st_ac_1_<base64url payload>.
  { id: 'supertime-signaling-token', re: /\bst_ac_1_[0-9A-Za-z_-]{24,}\.[0-9A-Za-z_-]{16,}\b/ },
  // Ethereum/Solana style 32-byte hex private keys written out in full.
  { id: 'raw-hex-private-key', re: /(?<![0-9a-fA-F])0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/ },
  {
    id: 'generic-assignment',
    re: /\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSPHRASE|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY)[A-Z0-9_]*\s*[:=]\s*['"`]([^'"\s]{12,})['"`]/,
  },
];

// Values that are public by design, plus obvious placeholders and env lookups.
const SAFE_VALUE_FRAGMENTS = [
  'process.env.',
  'import.meta.env',
  'NEXT_PUBLIC_',
  'your-',
  'your_',
  'example',
  'placeholder',
  'changeme',
  'change-me',
  '<',
  'xxx',
  'redacted',
  'null',
  'undefined',
  'sk_live_your',
];

// Public-by-design keys: Clerk/Stripe publishable and Razorpay's public id are
// meant to ship in client bundles, so flagging them only creates noise.
const ALLOW_IDS = [/\bpk_(live|test)_[0-9A-Za-z]+/, /\brzp_[a-z]{2,4}_[0-9A-Za-z]+/, /st_ac_1_[0-9A-Za-z_-]{20,}\.dev\b/];

const SKIP_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.svg', '.pdf', '.zip', '.gz', '.mp3',
  '.mp4', '.webm', '.woff', '.woff2', '.ttf', '.eot', '.jar', '.so', '.dll', '.node', '.lockb',
]);
const SKIP_BASENAME = new Set([
  'package-lock.json',
  'bun.lock',
  'bun.lockb',
  'yarn.lock',
  'pnpm-lock.yaml',
  'Cargo.lock',
  'composer.lock',
]);
const MAX_LINE_LEN = 400;

function listFiles() {
  const run = (cmdArgs) =>
    execFileSync('git', cmdArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  if (MODE === 'staged') {
    // Only added lines, so pre-existing content in a touched file is not blamed.
    return run(['diff', '--cached', '--name-only', '--diff-filter=ACM']);
  }
  if (MODE === 'all') {
    const tracked = run(['ls-files']);
    const ignoredOrUntracked = run(['ls-files', '--others', '--exclude-standard']);
    return [...new Set([...tracked, ...ignoredOrUntracked])];
  }
  return run(['ls-files']);
}

function isSkipped(rel) {
  const ext = path.extname(rel).toLowerCase();
  if (SKIP_EXT.has(ext)) return true;
  if (SKIP_BASENAME.has(path.basename(rel))) return true;
  if (/(^|\/)(node_modules|\.next|\.expo|dist|build)\//.test(rel)) return true;
  return false;
}

function addedLinesFromStaged(rel) {
  const raw = execFileSync('git', ['diff', '--cached', '-U0', '--', rel], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const lines = new Map();
  let lineNo = 0;
  for (const line of raw.split('\n')) {
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      lineNo = Number(hunk[1]);
      continue;
    }
    if (line.startsWith('+++')) continue;
    if (line.startsWith('+')) lines.set(lineNo, line.slice(1));
    else if (!line.startsWith('-')) lineNo += 1;
  }
  return lines;
}

function lineIsSafe(line) {
  const lower = line.toLowerCase();
  if (SAFE_VALUE_FRAGMENTS.some((f) => lower.includes(f.toLowerCase()))) return true;
  return ALLOW_IDS.some((re) => re.test(line));
}

// The generic NAME: "value" rule is the only heuristic one, so it needs its own
// veto: route paths ('/api/user/push-token') and env-var *names*
// ('RAZORPAY_KEY_ID') legitimately appear in assignments and are not secrets.
function genericValueIsSafe(line) {
  const m = line.match(RULES.find((r) => r.id === 'generic-assignment').re);
  const value = m?.[1];
  if (!value) return true;
  if (/^\/[\w./-]+$/.test(value)) return true;
  if (/^[A-Z0-9_]{3,}$/.test(value)) return true;
  if (/^(?:true|false|null|undefined|\d+)$/i.test(value)) return true;
  return false;
}

// A Firebase *web* config ships its apiKey to every browser on purpose - it
// identifies the project, it does not authorize anything (that is what
// messagingSenderId + FCM and Firestore rules are for). Flagging it trains
// people to ignore the scanner. It should still be referrer-restricted in the
// Google console, which is a setup task, not a commit blocker.
function isPublicFirebaseConfig(fileText) {
  return /firebase\.initializeApp\s*\(/.test(fileText) && /messagingSenderId|projectId/.test(fileText);
}

const findings = [];
const scanned = [];

for (const rel of listFiles()) {
  if (isSkipped(rel)) continue;
  const abs = path.join(ROOT, rel);
  let text;
  try {
    if (!statSync(abs).isFile()) continue;
    text = readFileSync(abs, 'utf8');
  } catch {
    continue; // binary/missing/unreadable
  }
  if (text.includes('\u0000')) continue;
  scanned.push(rel);
  const publicFirebase = isPublicFirebaseConfig(text);

  const stagedLines = MODE === 'staged' ? addedLinesFromStaged(rel) : null;
  const candidates = stagedLines
    ? [...stagedLines.entries()]
    : text.split('\n').map((l, i) => [i + 1, l]);

  for (const [lineNo, line] of candidates) {
    if (line.length > MAX_LINE_LEN) continue; // minified/bundled blobs are not readable evidence
    if (lineIsSafe(line)) continue;
    const rule = RULES.find((r) => r.re.test(line));
    if (!rule) continue;
    if (rule.id === 'generic-assignment' && genericValueIsSafe(line)) continue;
    if (rule.id === 'google-api-key' && publicFirebase) continue;
    findings.push({
      file: rel,
      line: lineNo,
      rule: rule.id,
      excerpt: line.trim().slice(0, 120),
    });
  }
}

if (AS_JSON) {
  console.log(JSON.stringify({ mode: MODE, filesScanned: scanned.length, findings }, null, 2));
} else {
  console.log(`[audit-secrets] mode=${MODE} filesScanned=${scanned.length} findings=${findings.length}`);
  for (const f of findings) {
    console.log(`  ${f.file}:${f.line}  ${f.rule}  ${f.excerpt}`);
  }
  if (findings.length) {
    console.log('\nRemove the value, rotate it at the provider, and add it to Vercel env vars instead.');
    console.log('If a hit is intentional (a public key or a test fixture), make the line obviously');
    console.log('placeholder-like or list it in ALLOW_IDS/SAFE_VALUE_FRAGMENTS in this script.');
  }
}

process.exit(findings.length ? 1 : 0);

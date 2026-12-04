# Production fix — Supertalks on supertime.wtf

**Status: diagnosed. Not a code bug — three environment/config gaps.**
Every step below is yours to execute; nothing here needs a code change or a deploy of new code.

---

## 0. Diagnosis in one minute

| # | Gap | Evidence today | User impact |
|---|---|---|---|
| A | Vercel Production has **no TURN relay** credentials | `GET /api/turn` → `"providers":["stun-only"]` | Calls fail for anyone behind symmetric NAT / mobile CGNAT. UI loops on *"Connection lost. Finding next peer…"* |
| B | Vercel Production runs against a **Clerk DEVELOPMENT instance** (`pk_test_…`) | Browser console prints Clerk's dev-keys warning on every load | Dev instance caps at 100 users, sign-up needs an email-verification round trip, and **every new-device sign-in demands an emailed code** |
| C | Production user pool is cold | `/api/roulette/online` → `count: 2, queued: 1` | Most visitors queue with nobody to match — reads as "broken" even when A and B are fixed |

**What is already fine — do not touch it:**
- The Railway signaling server is healthy: `/health` → `{"status":"ok","connections":2,"queued":1,"uptime":2345}`. Matching, SDP relay, chat and reactions were all verified PASS with two real clients.
- `useWebRTC.ts` (ICE, getUserMedia retry ladder, localhost virtual-camera fallback) is correct.
- `app/api/roulette/*`, `app/lib/ratelimit.ts` (fails open when KV is unset), `app/lib/economics.ts` (wallet locks, integer-only amounts) are correct.
- The Clerk **production** instance already exists and already trusts your domain: `GET https://clerk.supertime.wtf/v1/client` with `Origin: https://supertime.wtf` → **HTTP 200 + `access-control-allow-origin: https://supertime.wtf`**; a foreign origin → HTTP 400. No origin/allowlist change needed.

---

## Step 1 — Push the production environment variables

### 1a. Create a Vercel token (one time)

<https://vercel.com/account/tokens> → **Create Token** → give it a scope of `supertime` → copy the string.

### 1b. Run the helper script

The repo already contains everything needed: `scripts/setup-vercel-prod-env.sh` (project is linked via `.vercel/project.json` → `projectName: supertime`).

```bash
cd /c/Users/journ/supertime
export VERCEL_TOKEN=<paste-your-token>
bash scripts/setup-vercel-prod-env.sh
```

Useful flags:

```bash
bash scripts/setup-vercel-prod-env.sh --dry-run   # show what would be set, change nothing
bash scripts/setup-vercel-prod-env.sh --print     # print resolved values to YOUR terminal
```

The script reads the values out of `.env.local` (it understands the **commented-out** `pk_live_` / `sk_live_` lines), validates that the Clerk keys really are `pk_live_` / `sk_live_`, and pushes each one to the **Production** environment with `vercel env add … production --force --yes`, marking the secrets as *Sensitive*.

### 1c. What it sets (the data)

| Variable | Value | Sensitive | Why |
|---|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_live_Y2xlcmsuc3VwZXJ0aW1lLnd0ZiQ` | no | Clerk **production** publishable key (decodes to `clerk.supertime.wtf`) |
| `CLERK_SECRET_KEY` | `.env.local`, line 6 (commented) — value deliberately not transcribed | **yes** | Clerk **production** secret key — server-side only |
| `CLOUDFLARE_TURN_TOKEN_ID` | `.env.local`, line 91 (active) — value deliberately not transcribed | **yes** | Cloudflare Realtime TURN key id |
| `CLOUDFLARE_TURN_API_TOKEN` | 64-char token, `.env.local` line 92, active | **yes** | Cloudflare Realtime TURN API token |
| `NEXT_PUBLIC_ROULETTE_SOCKET_URL` | `https://roulette-signaling-production.up.railway.app` | no | Socket.IO signalling endpoint (client) |
| `ROULETTE_SOCKET_URL` | `https://roulette-signaling-production.up.railway.app` | no | Same endpoint for the server route `/api/roulette/online` |

The two secret values are deliberately **not** printed into this chat log. If you prefer the dashboard instead of the CLI:

```bash
bash scripts/setup-vercel-prod-env.sh --print
```

then paste each `NAME=value` line into **Vercel → project `supertime` → Settings → Environment Variables → Production**, ticking *Sensitive* for `CLERK_SECRET_KEY`, `CLOUDFLARE_TURN_TOKEN_ID`, `CLOUDFLARE_TURN_API_TOKEN`.

---

## Step 2 — Rebuild (do not skip)

`NEXT_PUBLIC_*` variables are **inlined at build time**. Pushing env vars does **not** change the running app until it is rebuilt.

```bash
cd /c/Users/journ/supertime
npx vercel --prod
```

…or trigger a redeploy from the Vercel dashboard (**Deployments → ⋯ → Redeploy**). Make sure the new deployment's environment scope is **Production**.

---

## Step 3 — Verify (expect these exact outputs)

```bash
# 1. TURN relay present  → expect providers: ["cloudflare"]
curl -s https://supertime.wtf/api/turn | jq '.providers'

# 2. Signalling reachable → expect count > 0
curl -s https://supertime.wtf/api/roulette/online | jq '{count,queued,activeMatches}'

# 3. Signalling server healthy
curl -s https://roulette-signaling-production.up.railway.app/health | jq '{status,connections,queued}'

# 4. Clerk prod keys live → expect pk_live_ in the served bundle
curl -s https://supertime.wtf/ | grep -o 'pk_live_[A-Za-z0-9]*' | head -1
```

Then open `https://supertime.wtf/supertalks` in a **hard-reload** (Ctrl+Shift+R) and check:

- The Clerk "development keys" console warning is **gone**.
- Sign-up with Google completes **without** an email-verification round trip and **without** the *"You're signing in from a new device"* code prompt.
- Two browser profiles (or one normal + one incognito) can match and see each other's video.

### Before → after reference (captured today)

```
BEFORE                                    AFTER (expected)
/api/turn providers : ["stun-only"]       ["cloudflare"]
/api/roulette/online: count=2 queued=1    unchanged (cold start — see step 5)
railway health      : status=ok conns=2  status=ok
```

---

## Step 4 — Clerk production-instance dashboard checklist

Go to <https://dashboard.clerk.com> → switch to the **Production** instance (`ins_3ABQzYW0GXEKInGtJ4qPcSFKLvU`, FAPI `clerk.supertime.wtf`).

1. **Social connections.** Production instances are required to provision their **own** OAuth credentials — the dev instance's shared Google/Facebook apps will not carry over. Add **Google** (and **Facebook** if you want it) with your own client ID/secret. Until this is done, "Continue with Google" on production will fail.
2. **New-device verification / re-verification.** In *Settings → Attack protection*, either disable **"New device verification"** or set it to a non-blocking strategy, otherwise every new browser/device signs in triggers an email code round trip — the exact complaint users are reporting.
3. **Origin allowlist.** Already correct — `https://supertime.wtf` returns HTTP 200 from `clerk.supertime.wtf`. Nothing to change.
4. **Sign-up mode.** Decide: *Open* (anyone can register) vs *Invitation only*. For the launch targets (1,000 paying / 10,000 free) it must be **Open**.

### The user-migration decision (32 real accounts)

The dev instance currently holds **32 users**, and they look like real people — **30 distinct `@gmail.com` addresses** (plus `testuser@supertime.app` and `zoomreviewer@supertime.wtf`), every one verified. Two options:

- **Option 1 — Fresh start (recommended).** Point production at the empty live instance and let people re-register. Fastest, zero risk of a botched half-migration, and it makes you own the OAuth credentials anyway. Cost: 30 people must sign up again.
- **Option 2 — Migrate the 32 accounts.** Clerk's [Migrate between Clerk instances](https://clerk.com/docs/guides/migrate-between-clerk-instances) guide (Backend API `POST /v1/users` per user, preserving `email_address` / `password` / `external_id`). Slower, and password hashes do not always survive a migration — you may end up emailing reset links to 30 people regardless.

Pick one explicitly. Do not leave the production instance with 0 users while the 32 sit on a dev instance that will be switched off.

---

## Step 5 — After the fix: the cold-start problem

With TURN and Clerk fixed, the remaining complaint will be **"I wait and nobody comes"**. Right now the live pool is **2 connections, 1 queued, 0 matches**.

- Verify mechanics with two profiles; expect a match in a few seconds.
- Consider seeding the queue with a small always-on bot peer so a lone visitor gets an immediate match (common for this class of feature).
- Check `/api/roulette/online` over a day to see the real concurrency curve before sizing anything.

---

## Step 6 — Optional code hygiene (not blockers)

1. **Surface TURN degradation in the UI.** `app/api/turn/route.ts` correctly returns `stun-only` when Cloudflare is unreachable, but `RouletteStage.tsx` then loops silently on *"Connection lost. Finding next peer…"*. A user on a CGNAT network should see *"Your network is blocking the call — TURN relay unavailable"*, not an infinite re-queue.
2. **Add the deployment-critical vars to `.env.local.example`.** The six variables in Step 1 are not documented anywhere; that is the reason nobody added them. `.env*` is already gitignored (`.gitignore` lines 35, 45, 53), so the example file must be named `.env.local.example` and explicitly un-ignored.
3. **Optional local prod build parity.** Create a gitignored `.env.production.local` holding the `pk_live_`/`sk_live_` pair so `next build` locally matches production. Keep `.env.local` on `pk_test_` for day-to-day development.

---

## Where things live

| Thing | Location |
|---|---|
| Clerk prod keys | `.env.local` lines 5–6 (**commented out**) |
| Clerk dev keys (current, active) | `.env.local` lines 9–10 |
| Cloudflare TURN id + token | `.env.local` lines 91–92 (**active**) |
| Helper script | `scripts/setup-vercel-prod-env.sh` |
| Vercel link | `.vercel/project.json` → `projectName: supertime`, `prj_i0mxr9Am4q0b0lWycp66RXwrUYnO` |
| Clerk dev instance | `ins_38fYqzgK09dmIkESsplmuZ6tID4` (dev, 32 users, max 100) |
| Clerk prod instance | `ins_3ABQzYW0GXEKInGtJ4qPcSFKLvU` (production, 0 users) |
| Signalisation server | `https://roulette-signaling-production.up.railway.app` (Railway, Docker, healthy) |

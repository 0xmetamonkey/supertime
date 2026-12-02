<div align="center">
  <br />
  <a href="https://supertime.wtf">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="public/brand/supertime-dark-512x512.png" />
      <source media="(prefers-color-scheme: light)" srcset="public/brand/supertime-light-512x512.png" />
      <img src="public/brand/supertime-dark-512x512.png" alt="Supertime" width="112" />
    </picture>
  </a>
  <h1>supertime.</h1>
  <p><strong>Monetize your existence, and make art.</strong></p>
  <p>
    Live peer-to-peer Supertalks, a monochrome creator marketplace, and the open self-custody ST ID identity &amp; treasury layer.
  </p>
  <p>
    <a href="https://supertime.wtf">supertime.wtf</a> ·
    <a href="https://supertime.wtf/supertalks">Supertalks</a> ·
    <a href="https://supertime.wtf/explore">Explore</a> ·
    <a href="https://supertime.wtf/protocol">ST ID Protocol</a> ·
    <a href="docs/design_system.md">Design System</a>
  </p>
  <br />
</div>

---

Supertime is an open-source protocol and product built on one thesis: **time is the fundamental human asset**. Anyone can talk live face-to-face, earn for the time they share — billed per minute or extended in real time — and carry a non-custodial identity across networks.

The code is open. The hosted service is how the project sustains itself.

## Core Surfaces

- **Supertalks (`/supertalks`)** — Spontaneous 1-on-1 peer-to-peer WebRTC video & audio calls backed by Cloudflare TURN relay, custom Socket.IO signaling (`server/roulette-server.js`), flexible extensions (`+30s` to `+30m`, custom minutes, or `Open ∞` untimed sessions), `Auto-accept`, Pro rewind (`←`), live in-call chat, and custom `-ing` activity statuses.
- **Creator Storefronts & Paid Calls (`/[username]`)** — Custom links, instant & scheduled 1-on-1 video sessions, digital products, and Razorpay / wallet payouts.
- **ST ID Protocol (`/protocol`)** — Non-custodial identity, `.st` namespace resolution, EIP-191 wallet verification, and a public multi-chain treasury monitor.
- **Mobile Client (`mobile/`)** — Expo / React Native companion app with native WebRTC video & audio output switching.

## Repository Map

| Path | What it holds |
| :--- | :--- |
| `app/` | Next.js App Router application (landing, `/supertalks`, `/explore`, `/dashboard`, `/studio`, `/[username]`, `/protocol`) |
| `server/` | Standalone Socket.IO signaling server (`roulette-server.js`), `Dockerfile`, and OCI deployment guide |
| `app/hooks/` | `useWebRTC.ts` (peer connection + virtual test fallback + TURN pooling) & `useRouletteSocket.ts` |
| `app/lib/protocol/` | ST ID identity, `.st` namespace, EIP-191 signature verification, multi-chain resolver |
| `app/api/` | Serverless endpoints including `/api/turn`, `/api/roulette/*`, `/api/st/*`, `/api/wallet`, `/api/upload`, and Razorpay checkouts |
| `mobile/` | React Native / Expo client (separate package) |
| `scripts/` | Protocol verification (`test-protocol.ts`) and treasury monitor (`treasury-monitor.mts`) |
| `docs/` | Monograph design system (`docs/design_system.md`), ST ID specs, and launch checklist |
| `research_docs/` | Funding stack, treasury briefs, and protocol research (no secrets) |

## Running Locally

Requirements: **Node.js 20+** (22+ recommended) and **npm**.

```bash
npm ci
cp .env.local.example .env.local   # fill in the keys you need
```

Start the Next.js app and the Roulette Socket.IO signaling server in two terminals:

```bash
# Terminal 1 — Next.js app (http://localhost:3000)
npm run dev

# Terminal 2 — Socket.IO signaling server (http://localhost:3001)
npm run roulette:server
```

`.env.local.example` covers TURN fallback, Agora, Vercel KV, PostHog, treasury addresses, and runway inputs. Full product flows also use Clerk (`pk_*`/`sk_*`), Cloudflare TURN (`CLOUDFLARE_TURN_*`), Vercel Blob / Firebase Storage, Razorpay, and Resend credentials in `.env.local`.

### Useful Commands

```bash
npx tsc --noEmit                   # TypeScript check
npm run lint                       # ESLint
npm run build                      # Production Next.js build
npm run treasury:update            # Refresh live treasury snapshot
npx tsx scripts/test-protocol.ts   # ST ID protocol test suite (9 checks)
```

For production signaling deployment on Oracle Cloud Always-Free ARM (or Docker), see [server/README-OCI.md](server/README-OCI.md) and [server/Dockerfile](server/Dockerfile).

## Open Source, For Profit

Both parts are intentional:

- The protocol, the specifications in `docs/protocol/`, and the application source are MIT-licensed in [LICENSE](LICENSE). Anyone may read, fork, and build on them.
- Revenue comes from operating the hosted service — live calls, creator storefronts, Pro subscriptions, and payouts — not from locking down the source.
- Identity is non-custodial by design. Supertime never holds, derives, or receives private keys, and protocol treasury addresses are receive-only.
- Public code and specs also support open-source grants and retro-funding tracked in [research_docs/funding-stack.md](research_docs/funding-stack.md).

Security reports are handled privately; see [SECURITY.md](SECURITY.md).

## Protocol Documentation

- [ST ID Specification](docs/protocol/st-id-specification.md)
- [Protocol API Reference](docs/protocol/api-reference.md)
- [Security & Self-Custody](docs/protocol/security-and-self-custody.md)

Try it: create an identity, claim a `.st` name, link a self-custody wallet with an EIP-191 signature, then resolve `name.st` per network (`NO_WALLET_FOR_NETWORK` is returned instead of cross-chain substitution).

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md). Keep secrets out of the repository, include verification with protocol changes, and open an issue before large architectural changes.

MIT — see [LICENSE](LICENSE).

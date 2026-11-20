# Supertime

Supertime is an open-source protocol and product built on one thesis: **time is the fundamental
human asset**. People earn for the time they give — creators are paid per minute or per 30 seconds
inside live calls — and the protocol keeps a public, self-custody identity and treasury layer around
that activity.

The code is open. The hosted service is how the project sustains itself.

## What is in this repository

| Path | What it holds |
| :--- | :--- |
| `app/` | Next.js App Router application (product, dashboard, calls, `/protocol`) |
| `app/lib/protocol/` | ST ID identity, `.st` namespace, wallet verification, resolver |
| `app/api/st/` | Protocol HTTP API (identity, name claim, wallet challenge/verify, resolve) |
| `app/lib/treasury.ts` | Live multi-chain treasury reader used by `/protocol` and the monitor |
| `scripts/` | Protocol test suite and the treasury monitor |
| `docs/protocol/` | ST ID specification, API reference, security and self-custody notes |
| `mobile/` | React Native / Expo client (separate package) |
| `research_docs/` | Funding stack, treasury briefs, protocol research (no secrets) |

## Open source, for profit

This is an open-source project run by a for-profit team. Both are intentional:

- The protocol, the specifications in `docs/protocol/`, and the application source are published
  under the MIT license in [LICENSE](LICENSE). Anyone may read, fork, and build on them.
- Revenue comes from operating the hosted service — live calls, the marketplace, and paid product
  features — not from restricting the source.
- The identity layer is non-custodial by design. Supertime never holds, derives, or receives private
  keys, and the treasury addresses are receive-only.
- Open source is also part of how the project is funded: public code and public specs are a
  prerequisite for the grants and retro-funding programs listed in
  [research_docs/funding-stack.md](research_docs/funding-stack.md).

Protocol changes are proposed in public. Security reports are handled privately; see
[SECURITY.md](SECURITY.md).

## Running locally

Requirements: Node.js 22+ and npm.

```bash
npm ci
cp .env.local.example .env.local   # then fill in the values you need
npm run dev                        # http://localhost:3000
```

`.env.local.example` covers the minimum for the protocol and treasury surfaces (Vercel KV, Agora,
PostHog, treasury addresses, runway inputs). The full product also needs Clerk, Ably, Firebase,
Razorpay, and Resend credentials; add those to `.env.local` as you exercise those features.

Useful commands:

```bash
npm run lint                 # ESLint
npm run treasury:update      # fetch live treasury state, write research_docs/chief/*
npx tsx scripts/test-protocol.ts   # ST ID protocol test suite (9 checks)
```

## Protocol documentation

- [ST ID specification](docs/protocol/st-id-specification.md)
- [Protocol API reference](docs/protocol/api-reference.md)
- [Security and self-custody](docs/protocol/security-and-self-custody.md)

Try it: create an identity, claim a `.st` name, link a self-custody wallet with an EIP-191
signature, then resolve `name.st` per network. The resolver never substitutes an address from a
different chain; unsupported networks return `NO_WALLET_FOR_NETWORK`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Keep secrets out of the repository, keep protocol changes
accompanied by tests, and open an issue before large rewrites.

## License

MIT — see [LICENSE](LICENSE).

# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's private vulnerability
reporting for this repository:

<https://github.com/0xmetamonkey/supertime/security/advisories/new>

Include what you found, how to reproduce it, and the impact you believe it has. If the report
involves a leaked credential, say so in the first line so it can be rotated immediately.

There is no paid bug bounty at this time. Reports are acknowledged as soon as possible, and
credited in the fix unless you ask otherwise.

## Scope

In scope:

- ST ID identity, name claiming, and the `.st` resolver (`app/lib/protocol/`, `app/api/st/`).
- Wallet challenge and signature verification, including replay protection and nonce handling.
- The treasury reader and `/api/treasury` (`app/lib/treasury.ts`, `app/api/treasury/`).
- Authentication and authorization boundaries around user data and payments.
- Any path that could expose a private key, session, or payment credential.

Out of scope for this repository: vulnerabilities in third-party services (Vercel, Clerk, Ably,
Agora, Razorpay, Firebase), and issues that require a compromised device or wallet.

## Design commitments

These are invariants, and a report that shows one of them broken is a valid security report:

- **Zero custody.** The protocol never receives, derives, stores, or transmits private keys.
- **Signature-only wallet linking.** Wallets are associated through EIP-191 challenges with
  single-use nonces that are burned on verification.
- **Zero substitution.** The resolver never returns an address from a different network than the
  one requested. Unsupported networks fail with `NO_WALLET_FOR_NETWORK`.
- **Receive-only treasury.** Treasury addresses are public and never used to sign transactions on
  behalf of the project.
- **Rail separation.** Protocol crypto funds and product/fiat payments (Razorpay) are never mixed.

## Secrets in this repository

No secret is committed. Environment files and the generated key file are ignored:

- `.env.local`
- `research_docs/monkey-keys.secret.json`

If you find any credential in the git history, report it privately; do not paste it into an issue.

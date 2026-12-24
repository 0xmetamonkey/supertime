# Supertime Glossary & Voice Guide

*A living dictionary of the words, metaphors, and tone that make Supertime sound like Supertime.*

Related docs: [`headlines_and_copy.md`](./headlines_and_copy.md) · [`product_direction.md`](./product_direction.md) · [`design_system.md`](./design_system.md) · [`pricing_strategy.md`](./pricing_strategy.md)

---

## 1. The Two Voices of Supertime

Supertime intentionally speaks in two complementary registers — choose the right one for the surface:

| Voice | Where to use it | Feel | Examples |
| :--- | :--- | :--- | :--- |
| **Calm Sanctuary** | Landing philosophy, `/about`, `/explore`, onboarding, empty states, legal/pricing explanations | Quiet, unhurried, human, grounded | *"Our thoughts on time & presence."*, *"Make your time matter."*, *"Discover humans."* |
| **Internet-Native / Fearless** | Real-time alerts, chat cards, micro-actions, footer easter eggs, brand tagline | Playful, early-internet, direct, punchy | *"BUZZ"*, *"Free Sesh"*, *"fearless."*, *"Monetize your existence, and make art."* |

**Rule of thumb:** Use **Internet-Native** words for buttons, badges, and live moments (short, memorable, alive). Use **Calm Sanctuary** sentences for explanations, pricing, and trust surfaces (clear, honest, zero hype).

---

## 2. Canonical Lexicon (Use This, Not That)

| Preferred Term | Meaning in Supertime | Where It Lives | Avoid / Legacy Drift |
| :--- | :--- | :--- | :--- |
| **Human** | Any person on Supertime — avoids reducing people to metrics or roles | `/explore`, `titles.md` | *user*, *account* (except in auth/security prose) |
| **Artist** / **Creator** | Someone sharing their presence, craft, or time directly | `/about`, `/dashboard`, `/[username]` | Keep consistent within a single screen; prefer *Artist* for emotional/community copy and *Creator* for billing/infrastructure copy |
| **Believer** | Someone who follows, backs, or believes in an artist | Profile button (`Believe` / `Believing`), `/dashboard`, emails, push notifications | *fan*, *follower*, *admirer* (internal KV keys/props like `admirers:*` remain for compatibility) |
| **Believer Circle** | 30-day paid backing tier unlocking locked Feast posts & priority access | Profile card, checkout, `StorefrontTab`, subscription emails | *Inner Circle*, *Subscriber Exclusive*, *Membership* |
| **Buzz** | Instant Yahoo-style screen-shake + sound alert requesting a live sesh or attention | Buttons (`Buzz`), `PingModal`, in-chat `BUZZ` card, popups, push notifications | Mixing *Ping* and *Buzz* in UI labels *(internal API `/api/ping` and `PingModal` filenames remain untouched)* |
| **Sesh** | Casual shorthand for a live 1:1 session (tabs, badges, quick chips) | Profile tab (`Seshes`), `Buzz` card (`Free Sesh` / `Paid Sesh`), quick chips | Don't use *sesh* in legal, receipt, or pricing-table prose — use **session** there |
| **SuperCalls** | Native WebRTC 1:1 paid audio/video calls | `CallStage`, `/[username]` booking flow | *Zoom clone*, *meeting* |
| **Supertalks** | Spontaneous 30-second 1:1 live video rounds with `+time` extensions | `/supertalks` (`/hourglass` redirects here) | *roulette* (legacy route/component name) |
| **TalkTime** | Instant private room with guest link + **SharedOmniPad** | `/talktime/[roomId]`, `/studio` | — |
| **OmniPad** | Rich-media capture pad in Studio (text, camera, drops) | `/studio` | — |
| **The Feast** | An artist's published posts, notes, and locked audio/text pieces | Dashboard tab (`Feast`), `FeastTab`, profile tab | *Posts*, *Editorials*, *Feed* |
| **Artifacts** / **Vault** | Saved session recordings treated as lasting creative masters | Studio Highlights Vault, Net Worth modal | *cloud recordings* |
| **Laughs** | Default minimalist `• ×` avatars with cheerful micro-philosophies | `LaughsAvatar.tsx` | *placeholder avatar*, *default DP* |
| **Move Me** | Direct support framed around movement — **inward** (gear, craft, retreat) or **outward** (Himachal, Goa, Mars, residency) | `MoveMeModal.tsx`, ProfileEditor, profile action row | *tip jar*, *donate* |
| **Faith** / **Net Worth** | Time-as-Asset creative wealth framing (`Genesis Spark` → `Conviction` → `Ascent` → `Sovereign Icon`) | `networth.ts`, `NetWorthModal.tsx` | *follower value*, *clout score* |
| **Sovereign Treasury** | Transparent on-chain & runway view | `/protocol` | — |
| **Storefront** vs **Studio** | `/[username]` (public face) vs `/studio` (live cockpit) | Routing & internal docs | Don't add "Go Live" outside `/studio` |

---

## 3. Anatomy of Key UI Copy

### The Buzz Card (`MessageBubble.tsx` & `PingModal.tsx`)
- **Action button:** `Buzz` (`title="Buzz for Sesh"`)
- **Modal header:** `Buzz @{username}` — *"Shakes their screen & drops into chat"*
- **Quick chips:** `Got a min?` · `Free sesh?` · `Paid sesh?` · `Check DM!`
- **Confirmation:** `Buzzed!` · button: `View Buzz in Chat`
- **In-chat badge:** `BUZZ` paired with `Free Sesh` or `Paid Sesh · ₹{rate}/m`
- **Notification popup badge:** `Buzz · Paid` / `Buzz · Free`
- **Fallback text:** `"Requested a paid sesh right now."` / `"Buzzed to grab your attention!"`
- **Quick reply button:** `I'm Ready` → `Replied ✓`

### Philosophy Anchors
- Tagline: *"Monetize your existence, and make art."*
- Founder ethos: *"Samay ka Mahatva"* — *"Nothing belongs to us. We only pass things through."*
- Hidden DAO easter egg (4 clicks on `Terms` in `Footer.tsx`): *"Soon, $TIME will not just be spent; it will be owned."* → `Return to Reality`

---

## 4. Verified Numbers & Hard Rules

> Source of truth: `PLATFORM_FEE_PERCENT = 0.2` and `SPEAKER_SHARE_PERCENT = 0.8` in [`app/lib/economics.ts`](../app/lib/economics.ts). See also the AS BUILT banner in [`pricing_strategy.md`](./pricing_strategy.md).

- **Platform fee:** Flat **20%** on every plan — creators keep **80%**.
- **Never** quote `10%`, `15%`, `keep 85%`, or `keep 90%` in any user-facing UI, SEO metadata, email, or published note.
- Pro / Pro Plus passes unlock queue priority, DM reach, and higher limits — **not** a lower take rate.

---

## 5. Copy Alignment History (2026-12-21)

Cleaned up in this pass:
- Fixed remaining `10%` / `90%` fee drift in `app/layout.tsx` (JSON-LD FAQ), `app/components/LanguageContext.tsx` (`pricingProPrice` across all 6 locales), `content/notes/why-30-seconds-beats-free-30-minute-calls.md`, `CLAUDE.md`, and `SUPERTIME_FEATURES.md`.
- Unified `Ping` → **`Buzz`** in user-facing labels (`ChatHeader.tsx`, `CreatorClient.tsx`, `PingModal.tsx`, `MessageBubble.tsx`, `GlobalChatListener.tsx`, `PushNotificationManager.tsx`, and `/api/ping` fallback push text). Kept internal `/api/ping` route and `PingModal` component names unchanged.
- Unified `Fan` / `Inner Circle` / `Subscriber Exclusive` / `Posts` / `Editorials` → **`Believer`**, **`Believer Circle`**, **`Believer Exclusive`**, and **`Feast`** across `CreatorClient.tsx`, `DashboardClient.tsx`, `SetupChecklist.tsx`, `ProfileEditor.tsx`, `StorefrontTab.tsx`, and `app/api/payment/subscribe/route.ts`.

### Open Decisions for the Team
These were left untouched intentionally because they affect product voice or dynamic behavior:
- **`app/studio/StudioClient.tsx:471`** — `"Step 1 of your 10-year Empire"` (loud startup/hustle voice vs Calm Sanctuary).
- **`app/studio/StudioClient.tsx:505,971`** — `"Energy Wallet"` (decide whether to keep as poetic term or align with `Wallet`).
- **`app/studio/StudioClient.tsx:693`** — Hardcoded `"Good evening"` regardless of user's local time.
- **`app/studio/StudioClient.tsx:912`** — `"in-app ping"` for TalkTime invite (decide whether to keep `ping` for non-shaking TalkTime invites vs `buzz` for screen-shaking alerts).
- **`app/roadmap/page.tsx:52`** — Historical roadmap entry `"Inner Circle Subscriptions"` (keep as historical or rename to `Believer Circle`).
- **`app/LandingPageClient.tsx:723`** — `"clients, fans, and peers"` (intentional broader marketing phrase, or align to `clients, believers, and peers`).
- **`app/components/landing/HowItWorks.tsx:67-69`** — `Platform Take Rate` comparison row currently describes payouts qualitatively rather than stating the flat 20% fee directly.

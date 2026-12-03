# Supertime Hero `<h1>` Headings & Manifesto Openers Archive

A complete record of every main `<h1>` hero heading, tagline, and About manifesto opener written across Supertime (verified from current source and Git history).

---

## Core Tagline & About Openers

- **Global Brand Title / Tagline (`app/layout.tsx`, `README.md`):**
  > `Monetize your existence, and make art.`
- **Meta Description (`app/layout.tsx`):**
  > `A marketplace where anyone can monetize their existence, and make art.`
- **Earliest Meta Description (`git` history):**
  > `Monetize your time instantly.`
- **About Page Hero `<h1>` (`app/about/page.tsx`):**
  > `Our thoughts on time & presence.`
- **About Page First Line (`app/about/page.tsx`):**
  > `The modern internet was built to hijack attention. We are building the opposite: a digital space designed for focus, value, and true human connection.`

---

## Evolution of Homepage Hero `<h1>` Headings (Oldest → Current)

1. **First Brand Headings** *(early commits in `LandingPageClient.tsx`)*
   - `Supertime`
   - `SuperTime`
2. **Exclusivity / Neo Era**
   - `Your time is exclusive.`
3. **Monochrome Monograph Era**
   - `Intentional time with humans.`
4. **Homepage Hero Variants Experiment** *(commits `d21eecff6`, `3dfd34f86`)*
   - **`bold`:** `fuck time. its supertime.`
   - **`calm`:** `Make your time matter.`
   - **`monetize`:** `Your time has value. Stop giving it away for free.`
   - **`direct`:** `Stop scrolling. Start speaking.`
5. **Current Signed-Out Landing Hero (`app/LandingPageClient.tsx`)**
   - Badge above `<h1>`: `Monetize your time & presence directly`
   - Main `<h1>`: `Your presence has value. Get paid to talk live.`
6. **Current Signed-In Landing Hero (`app/LandingPageClient.tsx`)**
   - Main `<h1>`: `Talk live in Supertime.`

---

## Current Main `<h1>` Headings Across App Screens

| Route / Screen | Source File | Main `<h1>` Heading |
| :--- | :--- | :--- |
| `/` (Signed-out) | `app/LandingPageClient.tsx` | `Your presence has value. Get paid to talk live.` |
| `/` (Signed-in) | `app/LandingPageClient.tsx` | `Talk live in Supertime.` |
| `/about` | `app/about/page.tsx` | `Our thoughts on time & presence.` |
| `/explore` | `app/explore/ExploreClient.tsx` | `Discover humans.` |
| `/protocol` | `app/protocol/ProtocolClient.tsx` | `Capitalize human time. Not ad impressions.` |
| `/roadmap` | `app/roadmap/page.tsx` | `Our roadmap.` |
| `/pricing` | `app/pricing/PricingClient.tsx` | `Upgrade Plan` |
| `/supertalks` (Gate) | `app/supertalks/SupertalksClient.tsx` | `Sign in for Supertalks` / `Before you go live` |
| `/dashboard` | `app/dashboard/OverviewTab.tsx` | `Welcome, {username || 'Explorer'}.` |
| `/studio` | `app/studio/StudioClient.tsx` | `Studio` / `Good evening` |
| `/[username]` | `app/[username]/CreatorClient.tsx` | `{username}` |
| `/fundraise/[username]` | `app/fundraise/[username]/FundraiserClient.tsx` | `{fundraiser.title}` |
| `/talktime/[roomId]` | `app/talktime/[roomId]/TalkTimeClient.tsx` | `{sessionTitle}` |
| `/privacy` | `app/privacy/page.tsx` | `Privacy Policy` |
| `/terms` | `app/terms/page.tsx` | `Terms of Use` |
| `/admin` | `app/admin/page.tsx` | `🛠️ Supertime Admin` |
| `/local-rtc` | `app/local-rtc/LocalRTCClient.tsx` | `Local WebRTC Test Bench` |

---

## Evolution of Hero Subtitles / Lead Copy & Section `<h2>` Headings

### Homepage Hero Subtitles (Oldest → Current)
1. **First Launch Waitlist / Splash**
   - `Claim your link. Share it. Start earning.`
2. **Noise vs. Currency Monograph Era**
   - `In a world of noise, a focused moment is the rarest currency. Supertime transforms your presence into a tradeable asset, ensuring every exchange is intentional, beautiful, and deeply valued.`
   - `In a world of infinite noise, your focused attention is the most valuable asset you own. Supertime builds the elegant infrastructure that lets you charge for access to your brain seamlessly.`
3. **Hero Variants Era (`VARIANTS`)**
   - **`bold`:** `Turn your minutes into money. No feed algorithms, no endless scroll traps. Set your rate, share your link, and get paid for real 1:1 human conversations.`
   - **`calm`:** `Supertime is a calm space to connect with creators, thinkers, artists and experts. Real conversations. Not endless content.`
   - **`monetize`:** `The live monetization engine for creators, consultants, and specialists. Book paid 1:1 sessions without the administrative headache or algorithm traps.`
   - **`direct`:** `The antidote to superficial social feeds. Get unhurried, focused 1:1 face time with the people whose work and insights you admire.`
4. **Current Signed-Out Landing Subcopy (`app/LandingPageClient.tsx`)**
   - `Claim your custom link, set your rate per minute or session, and host 1:1 video calls with clients, fans, and peers. Direct browser HD calls, upfront payments, and instant payouts.`
5. **Signed-In Supertalks Hero Subcopy (Current + Full-Screen Experiment)**
   - **Current (`app/LandingPageClient.tsx`):** `Spontaneous 1-on-1 video conversations with real people. 30-second rounds. No awkward silences, just pure human presence.`
   - **Full-Screen Experiment variant:** `Spontaneous 1-on-1 conversations with real people. Pure human presence, full frame.`

### Section `<h2>` Headings Across Screens
| Page / Component | `<h2>` Heading |
| :--- | :--- |
| `/` (`app/LandingPageClient.tsx`) | `Your link is waiting for you.` |
| `/` (`HowItWorks.tsx`) | `How it works` |
| `/` (`EarningsCalculator.tsx`) | `Estimate Your Earnings` |
| `/pricing` (`PricingClient.tsx`) | `Plan Comparison` |
| `/roadmap` (`app/roadmap/page.tsx`) | `{group.phase}` (Phase titles) |
| `/protocol` (`ProtocolClient.tsx`) | Multi-chain Time / Self-Custody section headers |

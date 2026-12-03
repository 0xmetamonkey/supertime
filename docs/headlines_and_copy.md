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

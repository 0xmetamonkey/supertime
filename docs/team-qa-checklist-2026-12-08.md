# Supertime Team QA Testing Checklist (`feat/supertalks-screenshare`)

> **Release status:** Ready for team testing on preview/staging (`feat/supertalks-screenshare`). **Do not merge to `master` until every Critical check below passes.**

---

## 0. Before You Start (Setup Rules)

1. **Test URL / Branch:** Test against the Vercel preview URL for `feat/supertalks-screenshare` (or local `dev` running that branch). Verify you are **not** testing old production (`supertime.wtf`).
2. **Use two real devices (or two separate machines/phones):** Never test WebRTC audio/video using two tabs on the same computer — Chrome/OS locks the physical mic/camera to one tab and triggers local fallbacks.
3. **Keep Console open on Desktop (`F12` -> `Console`):** Capture any `[WebRTC]`, `[Signal]`, `[Caller]`, or `[Webhook]` errors alongside screenshots.
4. **Ops / Pre-flight Env Checks (DevOps / Founder):**
   - `RAZORPAY_WEBHOOK_SECRET` set in Vercel environment variables AND webhook configured in Razorpay Dashboard -> Webhooks -> `https://<host>/api/payment/webhook` (`payment.captured`, `order.paid`, `payment.failed`).
   - `KV_REST_API_URL` & `KV_REST_API_TOKEN` present in staging/prod so strict fail-closed rate limiters (`checkRateLimitStrict`) allow normal requests and enforce limits.

---

## 1. Supertalks: Video, Screen Share & Post-Screen-Share Audio

**Goal:** Verify screen sharing, optional tab audio mixing, Face-Lab masks, and **confirm microphone audio works reliably during and after screen sharing for both peers**.

- [ ] **Landing Pre-Call Preview & Gestures (`/`):**
  - [ ] Switch **Video** vs **Audio** mode; confirm camera preview works in Video mode and stays off in Audio mode.
  - [ ] Swipe horizontally (or hand-gesture left/right) to cycle film filters; toast label appears.
  - [ ] Swipe vertically (or hand-gesture up/down) to cycle Face-Lab masks (`faceMaskRenderer`); verify mask tracks face cleanly without freezing video.
- [ ] **Screen Share During Call (`ScreenSharePanel`):**
  - [ ] User A clicks **Screen Share** inside an active Supertalks video call and picks a **Chrome Tab** (check **"Also share tab audio"**).
  - [ ] Verify User B sees User A's shared screen clearly.
  - [ ] **Critical Audio Check #1 (During Share):** User A speaks while sharing tab audio + sharing screen without tab audio. Confirm User B clearly hears User A's voice in **both** modes (no muted mic).
  - [ ] **Critical Audio Check #2 (Echo/Feedback):** With tab audio enabled, confirm User B hears the tab audio + User A's voice without harsh echo loops.
  - [ ] **Critical Audio Check #3 (After Stop Share):** User A clicks **Stop Sharing**. Confirm camera video returns cleanly AND **both User A and User B continue hearing each other's microphone audio** immediately without refreshing or re-matching.
- [ ] **Mid-Call Device Switching:**
  - [ ] Switch camera and microphone via the video tile pill dropdowns mid-call; confirm stream swaps cleanly without dropping audio or video.
- [ ] **Next / Re-match:** Click **Next** twice and confirm subsequent matches connect audio & video cleanly with no lingering screen-share tracks or muted audio.

---

## 2. Supertalks: Incoming `+time` Extension Banner

**Goal:** Ensure incoming time extension requests are unmissable when manual approval is required.

- [ ] **Manual Approval (Auto-Accept OFF):**
  - [ ] Peer B has auto-accept OFF. Peer A taps `+time` to request extending the session.
  - [ ] Verify Peer B sees a **prominent centered overlay card** in the middle of the screen with **Accept** and **Dismiss** buttons (not clipped or tucked into a corner).
  - [ ] Tap **Accept** -> verify extension applies and both timers update.
  - [ ] Repeat and tap **Dismiss** -> verify card closes cleanly without extending time.
- [ ] **Auto-Accept ON:**
  - [ ] Enable Auto-Accept on Peer B; Peer A requests `+time` -> verify time extends smoothly without blocking the video stage.

---

## 3. Direct 1:1 Calls: Calling Sound & Reliable Cancellation

**Goal:** Confirm caller devices hear a calling/ringback tone, receiver devices ring immediately, and **hanging up or backing out immediately stops the receiver's phone from ringing**.

### A. Ringing Audio (Desktop + iOS Safari / Android Chrome)
- [ ] **Creator Profile Call (`/[username]`):**
  - [ ] Tap Audio or Video Call -> **Caller immediately hears the dual-tone telephone calling sound** (`tuuut... tuuut...`), even on slow mobile networks before `Aura_Call` buffers.
  - [ ] Receiver (open on `/studio`, `/dashboard`, or any logged-in page) **immediately sees `IncomingCallRing` and hears the ringtone** (+ vibration on Android).
  - [ ] If browser autoplay blocks audio before interaction, verify **Unmute** pill is shown and tapping anywhere / clicking **Unmute** starts the ringtone.
- [ ] **Inbox Chat Call (`/dashboard?tab=inbox` or `/chat`):**
  - [ ] Initiate an Audio/Video call from Inbox Chat -> **Caller hears the telephone calling sound** (previously silent) and receiver starts ringing.

### B. Caller Cuts / Abandons Call (Receiver Must Stop Ringing)
- [ ] **Case 1 — Caller cuts mid-ring (Creator Page):** Let receiver ring 2–3 times, then Caller clicks Hang Up. Receiver's ring screen & ringtone must stop within **< 2 seconds**.
- [ ] **Case 2 — Caller cuts mid-ring (Inbox Chat):** Same test initiating from Inbox Chat -> Receiver stops ringing cleanly within **< 2 seconds**.
- [ ] **Case 3 — Caller closes tab / hits Back while ringing:** Caller starts call, waits 2s, closes tab or navigates away (`pagehide`). Receiver's ring stops cleanly within **2–3 seconds**.
- [ ] **Case 4 — Receiver declines from Creator/Studio/Inbox:** Receiver taps **Decline**. Caller's ringback stops immediately (including Inbox Chat caller showing `"declined the call"`).
- [ ] **Case 5 — 45-Second No-Answer Timeout:** Start a call and touch nothing on both devices. Confirm both caller and receiver automatically stop ringing at ~45 seconds (never rings forever).
- [ ] **Case 6 — Background / Push Notification Sync:** Lock/background Receiver's PWA -> Caller calls -> system push notification appears -> Caller cuts call -> verify OS notification is dismissed (`cancel-call`) and opening the app does **not** display a stuck incoming call screen.

---

## 4. Payments, Razorpay Webhook & Storefront Quotas

**Goal:** Guarantee paid plans/products cannot be lost on tab close and free tier caps/pricing copy are enforced honestly.

- [ ] **Normal Checkout Paths (Staging / Razorpay Test Mode):**
  - [ ] **Upgrade Plan (`UpgradeModal` -> `Pro` / `Pro+`):** Payment completes, badge & quota update once (refresh page -> persists).
  - [ ] **Credit Top-up (`WalletManager` / `/api/wallet`):** Credits added accurately; 20% platform split applied consistently.
  - [ ] **Storefront Digital Product / Tip (`/api/payment/purchase`, `/api/tip`):** Succeeds and records sale; test submitting tip > ₹50,000 or non-INR returns `400`.
- [ ] **Tab-Close Webhook Recovery (`/api/payment/webhook`):**
  - [ ] Complete Razorpay payment popup and **immediately close the tab** before `/verify` runs.
  - [ ] Confirm webhook receives `payment.captured` / `order.paid`, verifies signature + re-fetches payment from Razorpay, and grants the plan idempotently without double-granting.
- [ ] **Reconciliation Script:**
  - [ ] Run `npm run payments:reconcile` against staging KV + Razorpay test keys; verify clean report with zero unfulfilled captured orders.
- [ ] **Product Limit Enforcement (`StorefrontTab` + `/api/user/products`):**
  - [ ] On a **Free** plan account with 1 product already saved, try adding a 2nd product.
  - [ ] Verify UI shows `"Product limit reached"`, rolls back the optimistic card immediately, and does not lose/corrupt the first product.
- [ ] **Pricing Copy Consistency:**
  - [ ] Inspect `UpgradeModal` and landing pricing section (`EN` + other languages in `LanguageContext`): verify platform fee/creator split messaging matches the actual 20% fee (check localized titles/descriptions don't say `10%` while copy says `80%`).

---

## 5. Auth & Security Smoke Checks (API / Dev)

- [ ] Unauthenticated `GET /api/call/signal?username=someone` returns `403`.
- [ ] Calling retired wallet `POST /api/wallet` with `{ action: 'deduct' }` returns `410`.
- [ ] Burst requests against `/api/turn` or `/api/ai/{live-voice,stt,tts}` trigger `429` cleanly when Upstash Redis KV is configured.
- [ ] Unauthenticated `POST /api/payment/webhook` with bad or missing `X-Razorpay-Signature` returns `400` (or `503` if secret unset).

---

## 6. How to Report Any Failed Check

Post in team chat with:
1. **Test ID & Step** (e.g., `Section 3B - Case 2 Inbox Chat cancel`).
2. **Tester Devices / Browsers / OS** (e.g., `Caller: Chrome macOS, Receiver: Safari iOS 18 PWA`).
3. **Timestamps (IST)** + screenshot / screen recording.
4. **Full console log lines** starting with `[WebRTC]`, `[Signal]`, `[Caller]`, `[Webhook]`, or `[sw.js]`.

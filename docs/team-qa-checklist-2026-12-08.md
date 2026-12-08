# Supertime Testing Checklist & 50-Tester Guide

> **Rule for everyone:** Test on the **preview link** shared with you (not the old live site). Always test live calls with **2 real people / 2 real phones** (never 2 tabs on the same phone/laptop).

---

# Part 1 — Simple Checklist for Testers (Plain English)

Pick your assigned section(s) below (or run through all of them on your phone first, then laptop if you have one).

## 1. Supertalks — Video, Filters & Screen Share
1. Open **Supertalks** in **Video** mode. Check that your camera looks clear.
2. Swipe **left / right** on your video — film filters should change.
3. Swipe **up / down** on your video — face masks should change without freezing your video.
4. Match with a tester buddy and confirm you can **see and hear each other**.
5. Tap **Share Screen** and share a tab/screen (**try with tab sound ON, and also OFF**):
   - [ ] Does the other person see your shared screen clearly?
   - [ ] Can the other person **still hear your voice** while you are sharing your screen?
   - [ ] With tab sound ON, can they hear the video/tab sound without bad echo?
6. Tap **Stop Sharing**:
   - [ ] Does your camera come back right away?
   - [ ] **Check sound again:** Can BOTH people still hear each other talking normally right after stopping screen share? *(Most important check!)*
7. Tap **Next** to match with someone else and check that audio & video still work normally.

---

## 2. Supertalks — "+Time" Request Popup
1. Turn **Auto-accept OFF** on one phone.
2. Have the other person tap **+Time** to ask for extra time.
3. On the receiver's phone:
   - [ ] Does a **clear popup appear right in the center of the screen** with **Accept** and **Dismiss** buttons?
   - [ ] Does tapping **Accept** add the extra time for both people?
   - [ ] Does tapping **Dismiss** close the popup cleanly without adding time?

---

## 3. Normal 1-on-1 Calls — Ringing, Hang Up & Phone Behavior
Test calling from **both** a creator's profile page **and** Inbox / Chat.

1. **Calling sound on caller's phone:**
   - [ ] When you tap Call (Audio or Video), do **you** immediately hear a phone calling sound while waiting? *(Check both Creator Profile & Inbox Chat.)*
2. **Ringtone on receiver's phone:**
   - [ ] Does the receiver's screen pop up and start ringing/vibrating right away?
   - [ ] If the browser blocks sound at first, does tapping **Unmute** (or anywhere on the screen) start the ringtone?
3. **Hanging up before they answer *(Very Important)*:**
   - [ ] Let the receiver's phone ring 2–3 times, then **hang up on the caller's phone**.
   - [ ] Does the **receiver's phone stop ringing within 1–2 seconds**?
4. **Closing the page while ringing:**
   - [ ] Start a call, wait 2 seconds, then **close the tab or press Back** on the caller's phone.
   - [ ] Does the **receiver's phone stop ringing** right away?
5. **Decline & No Answer:**
   - [ ] If the receiver taps **Decline**, does the caller stop ringing and see it was declined?
   - [ ] If nobody picks up, does ringing stop by itself after ~45 seconds?
6. **During a live 1-on-1 call on a phone:**
   - [ ] Test **Allow / Block** camera & mic permissions (if blocked, does a helpful message appear?).
   - [ ] Turn your phone sideways (**landscape**) and back upright (**portrait**): do the buttons stay easy to tap without falling off screen?
   - [ ] Test **Mute**, **Camera Off**, **Flip Camera**, and **Speaker / Audio output** controls.
7. **Lock screen / switching apps during a call:**
   - [ ] Lock the receiver's phone -> have buddy call -> check if a call notification shows up; have buddy hang up -> check notification disappears.
   - [ ] Switch to another app for 10 seconds during a call and switch back -> note whether the call stays alive or needs a reconnect.

---

## 4. Creator Profile Pages (`/[username]`)
1. Open a creator's profile link on your phone.
2. Check layout & buttons:
   - [ ] Nothing cuts off sideways (no accidental left-right scrolling).
   - [ ] Bio, links, posts, FAQ, and store items fit nicely on phone screens and open cleanly when tapped.
   - [ ] Audio Call, Video Call, Tip, Book, and Inner Circle Subscribe buttons are easy to tap with one thumb.

---

## 5. Login, Sign-Up & First-Time Setup (`/sign-in`, `/sign-up`, `/setup`)
1. Open Sign-Up / Sign-In on a phone (try Google login and/or email code).
   - [ ] Does the login screen fit nicely without zooming or side-scrolling?
   - [ ] After signing in, does it take you back to the page you came from cleanly?
2. Open `/setup` (first-time profile setup):
   - [ ] Pick a username (try an already-taken name -> should show a clear error).
   - [ ] Upload and crop a profile photo using your phone touchscreen (drag & pinch/zoom).
   - [ ] Confirm the **Save / Next** button isn't hidden behind your phone's keyboard.

---

## 6. Home, Navigation & Creator Dashboard (`/`, `/explore`, `/dashboard`, `/studio`, `/studio/settings`, `/history`)
1. On phones, use the **bottom bar** (`Home`, `Inbox`, `Studio/Dashboard`):
   - [ ] Can you tap every bottom icon comfortably without overlapping text/buttons behind it?
   - [ ] Does the bottom bar properly disappear when you open a full-screen call or an active chat?
2. Open `/dashboard` and `/studio` -> switch between tabs, open forms/modals, scroll down:
   - [ ] No text overlaps, no broken tables cutting off the right side of the screen.
   - [ ] Check `/explore`, `/about`, `/pricing`, `/roadmap`, `/protocol`, `/notes`, and `/history` on a phone screen: every page reads cleanly without sideways scroll.
   - [ ] Turn phone sideways (**landscape**) -> confirm menus & modals still scroll and can be closed easily (`X` button stays visible).

---

## 7. Wallet, Credits, Payments & Storefront (`/wallet`, `/pricing`, Storefront)
1. Open `/wallet` on mobile: balance, transactions, and withdrawal/add-credits inputs fit without horizontal scrolling, and the mobile keyboard doesn't cover the confirm button.
2. **Free-plan product limit:** On a Free account with 1 saved product, try adding a 2nd product in Dashboard Storefront.
   - [ ] Does it stop you with **"Product limit reached"** instead of pretending to save?
3. **Pricing text consistency:** On `/pricing` and the Upgrade popup, check fee text says **20% platform fee / keep 80%**.
4. **Checkout / Tips / Plans (if test payments enabled):**
   - [ ] Open Razorpay checkout popup on phone (UPI / card / netbanking screen) -> complete or cancel -> does it bring you cleanly back to Supertime without breaking?
   - [ ] **Early tab close check:** Close the tab right after completing payment -> check with Jourun that your plan/credits still unlock after ~10 seconds.

---

## 8. Bookings, Talktime Links, Google Meet & Zoom (`/talktime/[roomId]`, `/studio/settings`)
1. Go to `/studio/settings` on phone:
   - [ ] Connect / disconnect **Google Calendar (Meet)** and **Zoom** (if enabled for testing); verify the sign-in flow returns cleanly back to settings.
   - [ ] Set video/audio per-minute rates and toggle **Accepting Calls** -> tap Save -> reload page and confirm settings stayed saved.
2. Open a booking checkout on a creator profile -> pick date/time -> confirm calendar details fit on a small phone screen.
3. Open a `/talktime/[roomId]` link on a phone -> check permissions, joining, and meeting/call UI work smoothly.

---

## 9. Group Live Rooms, Hourglass & Fundraising (`/live/[roomId]`, `/hourglass`, `/fundraise/[username]`)
1. Open a live broadcast link (`/live/[roomId]`) as host or viewer on phone:
   - [ ] Video, chat box, and tip alerts fit cleanly without blocking controls; typing a message with the mobile keyboard still lets you see what you're typing and hit Send.
2. Check `/hourglass` and a `/fundraise/[username]` page on mobile portrait and landscape — no overlapping buttons or clipped text.

---

## 10. Notifications, "Add to Home Screen" & Opening Links
1. **Install as App (PWA):**
   - **Android Chrome:** Menu -> **Add to Home screen / Install app**.
   - **iPhone Safari:** Share -> **Add to Home Screen**.
   - [ ] Opens cleanly in full screen without broken notch/bottom-bar cutoffs.
2. **Notifications & Deep Links:**
   - [ ] Accept notifications when prompted.
   - [ ] Have your buddy send a DM or call you while the app is minimized/locked.
   - [ ] Tap the notification -> does it open directly into the right Chat or Call screen cleanly?

---

## How Testers Report a Result (Quick Form / WhatsApp Format)
Whenever you finish a section — or find ANY bug — send this:

- **Your Name + Buddy's Name:**
- **Phone / Browser used:** *(e.g. `iPhone 14 Safari` or `Pixel 7 Chrome`)*
- **Section & Step #:** *(e.g. `Section 3, Step 3 - Receiver kept ringing`)*
- **Result:** `PASS` / `FAIL` / `COULDN'T TEST`
- **What happened + Screenshot / Screen Recording:** *(1 short line + attach video/photo)*
- **Exact Time (IST):** *(helps us match server logs)*

---

# Part 2 — Team Operations: Onboarding 50 Testers & Structured Triage

## A. How to Run 50 Testers This Week (Without Inbox Chaos)

Don't manage 50 testers over messy 1-to-1 email threads — use **Email for onboarding + Google Play opt-in**, and **one Chat Group + one Form/Sheet** for day-to-day testing:

1. **Wave 1 Seed Leads (Day 1 — 4 people):** Start with **Hariraman**, **Ayin**, **Nishant**, and **Madhu** paired into 2 call-buddy pairs (`Hariraman <-> Ayin`, `Nishant <-> Madhu`) to clear any blockers in Sections 1–3 before inviting all 50.
2. **Collect Gmail Addresses First (Crucial Dual Purpose):** Ask every tester for their **Gmail address** and **Phone Model (Android vs iOS)** when inviting them.
   - **Why Gmail?** Google Play Console Closed Testing for the upcoming Android app **requires at least 20 testers opted in via Gmail / Google Group for 14 continuous days**. Building that Gmail list now saves 2 weeks later!
3. **One Email Blast + One Tester Group + One Tracker:**
   - **Step 1 (Welcome Email from `extsystudios@gmail.com`):** Send one clean invite with:
     1. Preview/Test URL
     2. Their **Buddy's name/handle** (nobody can test calling alone)
     3. Only **2–3 assigned sections** from Part 1 (split your 50 testers into 4 squads of ~12: *Squad A: Calls & Supertalks*, *Squad B: Auth, Profile & Mobile UI*, *Squad C: Bookings, Meet/Zoom & Live*, *Squad D: Payments, Wallet & Notifications*)
     4. Link to join your **Tester WhatsApp / Telegram / Discord group** + link to your **1-minute Bug/Pass Form** (Google Form / Tally -> writes straight into Google Sheets).
   - **Step 2 (Cohort Tracker Sheet Columns):**
     `Name | Gmail | Device / OS | Squad (Sections) | Call Buddy | Invite Sent | Started Testing | Checklist Done | Bugs Reported | Play Closed-Test Opted In`
   - **Step 3 (In-App Quick Fallback):** Signed-in testers can also submit quick notes via Supertime's feedback endpoint (`/api/feedback`), which logs into `global_feedback`.

### Ready-to-Send Invite Email Template
> **Subject:** Help test Supertime this week (10 mins — your spot + buddy inside)
>
> Hey [Name],
>
> Thanks for joining the Supertime test group! We're testing the mobile experience right before widening access.
>
> **Your 3-minute setup:**
> 1. Open **[TEST_URL]** on your phone (Chrome on Android / Safari on iPhone).
> 2. Allow Camera, Microphone, and Notifications if asked.
> 3. Join our quick tester group here so you can ping your call buddy: **[GROUP_LINK]**
>
> **Your test buddy:** [Buddy Name / Handle]
> **Your assigned sections (takes ~10 mins total):** **Section [X] & Section [Y]** from the checklist: **[CHECKLIST_LINK]**
>
> After testing (or if anything breaks), submit a 30-second report here with a screenshot: **[BUG_FORM_LINK]**
> *(Please reply if your primary Gmail for Google Play testing is different from this email — we'll also send early Play Store app access next!)*
>
> Thanks!
> — Jourun & Supertime Team

---

## B. Structured Bug & Audit Triage Sheet (For Founders / Devs / QA Leads)

Record every failure or audit finding using all 9 fields and 1 category tag below:

| ID | Feature / Route | Device & Viewport | Steps to Reproduce | Expected Behaviour | Actual Behaviour | Status (`Pass`/`Fail`/`Blocked`) | Category | Severity / Priority | Screenshots / Logs | Fix & Retest Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MOB-001` | `/dashboard?tab=inbox` | `iPhone 13 / 390x844 Safari` | Tap Inbox -> open DM -> type message | Input stays above mobile keyboard & Send visible | Keyboard covers input bar | `Fail` | `Responsive Layout` | `High / P1` | `[link]` | `Open` |

**Bug Category Tags (always classify):**
- `Responsive Layout` (overflow, clipped buttons, keyboard covering inputs, safe-area/notch overlap, broken landscape view)
- `Functional Bug` (broken flow, missing ringtone, failed state sync, bad quota error, payment failure)
- `Browser Compatibility` (iOS Safari vs Android Chrome vs In-App WebView differences)
- `Native Platform Limitation` (OS throttling background WebRTC on lock screen, Android Chrome `setSinkId` limits, iOS push constraints — cannot be fixed by CSS)
- `Distribution / Store Compliance` (TWA/Play Store & PWA requirements: `assetlinks.json`, maskable icon, manifest, OAuth return-to-app behavior, Lighthouse PWA pass)

---

## C. Engineering & TWA Store-Readiness Audit Gates (Internal)

Before packaging for Google Play via Bubblewrap (TWA), engineering must verify:
- [ ] **Safe-Area Support:** Add `viewportFit: 'cover'` in `app/layout.tsx` so `env(safe-area-inset-*)` works on notched Android/iOS screens and standalone PWAs.
- [ ] **TWA Domain Verification:** Add `public/.well-known/assetlinks.json` matching Play Console app signing SHA-256 fingerprint (note `public/sw.js` already bypasses `/.well-known/`).
- [ ] **Maskable Icon & Single Canonical Manifest:** Add `purpose: 'maskable'` 192/512 icon in `app/manifest.ts` and align `manifest: '/manifest.webmanifest'` vs `public/manifest.json` in `app/layout.tsx`.
- [ ] **Agora 1:1 Speaker Routing:** Wire speaker/earpiece output control in `app/components/SuperCall/CallStage.tsx` (currently `isSpeakerOff` state is declared without a UI/device router toggle, unlike `RouletteStage.tsx`).
- [ ] **OAuth & Checkout Return in TWA Custom Tabs:** Verify Clerk sign-in, Google Calendar/Meet OAuth (`/api/auth/google`), Zoom OAuth (`/api/auth/zoom`), and Razorpay UPI intents return cleanly back into the TWA instead of dropping the user into external Chrome.
- [ ] **Legacy APK Cleanup:** Review/remove `public/Supertime.apk` (95 MB legacy Expo build) before store launch.
- [ ] **Automated Checks:** Expand `tests/launch-specs.spec.ts` Playwright mobile viewport sweep (`375x812`, `390x844`, landscape) across all routes + run `npx lighthouse` PWA/mobile checks + verify on physical Android via `android-cli` / `adb`.

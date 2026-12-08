# Supertime Test Checklist (Share with Testers)

**Important before testing:**
- Use the **test link** Jourun sends you (not the old live site).
- Test with **2 different devices** (or 2 different people). Don't open 2 tabs on the same phone/laptop to test a call with yourself.
- Allow **Camera, Microphone, and Notifications** when asked.

---

## 1. Supertalks — Video, Filters & Screen Share
1. Open Supertalks in **Video** mode. Check that your camera preview looks clear.
2. Swipe **left / right** on your video — film filters should change.
3. Swipe **up / down** on your video — face masks should change without freezing your camera.
4. Match with a tester and confirm you can **see and hear each other**.
5. Tap **Share Screen** and share a browser tab (try **with tab sound turned ON**, and also **OFF**):
   - [ ] Does the other person see your shared screen clearly?
   - [ ] Can the other person **still hear your voice** while you are sharing your screen?
   - [ ] If you shared tab sound, can they hear the video/tab sound without annoying echo?
6. Tap **Stop Sharing**:
   - [ ] Does your camera come back cleanly?
   - [ ] **Check audio again:** Can BOTH people still hear each other talking normally right after stopping screen share? *(Most important check!)*
7. Tap **Next** to match again and check that audio & video still work normally.

---

## 2. Supertalks — "+Time" Request Popup
1. Make sure **Auto-accept** is turned **OFF** on one phone.
2. Have the other person tap **+Time** to ask for extra time.
3. Check the receiver's screen:
   - [ ] Does a **clear popup appear right in the center of the screen** with **Accept** and **Dismiss** buttons?
   - [ ] Does tapping **Accept** add the extra time?
   - [ ] Does tapping **Dismiss** close it without adding time?

---

## 3. Normal 1-on-1 Calls — Ringing Sound & Hang Up Fix
Test both ways: calling from a **creator's profile page** AND calling from **Inbox / Chat**.

1. **Calling sound on caller's phone:**
   - [ ] When you tap Call (Audio or Video), do **you** immediately hear a normal phone ringing/calling sound while waiting?
   - [ ] Check this from **both** a creator's profile page **and** from Inbox Chat.
2. **Ringtone on receiver's phone:**
   - [ ] Does the receiver's screen pop up and start ringing/vibrating right away?
   - [ ] If the browser muted it at first, does tapping **Unmute** (or anywhere on the screen) play the ringtone?
3. **Cutting the call before they pick up (Very Important):**
   - [ ] Start a call, let the other phone ring 2–3 times, then **hang up on the caller's side**.
   - [ ] Does the **receiver's phone stop ringing within 1–2 seconds**?
4. **Closing the page while ringing:**
   - [ ] Start a call, wait 2 seconds, then **close the tab or press Back** on the caller's phone.
   - [ ] Does the **receiver's phone stop ringing** right away?
5. **Declining & No Answer:**
   - [ ] If receiver taps **Decline**, does the caller stop ringing and see that it was declined?
   - [ ] If nobody picks up or declines, does ringing stop by itself after about **45 seconds**?
6. **When the receiver's phone is locked / app in background:**
   - [ ] Caller calls -> receiver gets a call notification -> caller hangs up -> notification disappears and opening the app does **not** keep ringing.

---

## 4. Payments, Plans & Storefront (Only if testing money/plans)
1. **Free plan product limit:** On a Free account that already has 1 product saved, try adding a 2nd product.
   - [ ] Does it stop you with a **"Product limit reached"** message instead of pretending to save?
2. **Pricing text:** On the pricing / upgrade screen, check that creator fee numbers look consistent (20% platform fee / keep 80%).
3. **Paying & closing the tab early:** Complete a test payment (if enabled) and close the tab right after paying — check with Jourun that your plan/credits still show up when you open the app again.

---

## If Something Fails — Send These 4 Things
1. **Which test number failed** (for example: `Section 1, Step 6 - no sound after stopping screen share`).
2. **Phone / Laptop used** (for example: `iPhone Safari` or `Windows Chrome`).
3. **What happened** (1 simple line + screenshot or quick screen recording).
4. **Exact time** it happened (so we can check server logs).

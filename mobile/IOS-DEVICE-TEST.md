# Supertime iOS — device test runbook (free Apple ID, no $99 account)

Goal: get the real native shell onto your own iPhone and prove the earpiece / speaker
bridge actually works. Costs nothing. Certificate expires after 7 days, after which you
re-run step 5 to reinstall.

## Why this needs the Mac

`mobile/.gitignore` excludes `/ios`, so the Xcode project is generated, not committed.
`/android` is excluded too — do not copy the Windows `mobile/android` folder over. Only
source crosses machines; native projects get rebuilt on each.

## Prerequisites on the Mac

- Xcode 16 or newer, with command line tools selected (`xcode-select -p`).
- CocoaPods (`brew install cocoapods`).
- Node 20 or 22 (`node -v`).
- Roughly 15 GB free. `node_modules` + pods + DerivedData get large fast.
- Your iPhone on the same Wi-Fi as the Mac, or a cable.
- No secrets. The mobile shell reads only optional `EXPO_PUBLIC_APP_URL`
  ([App.tsx:28](./App.tsx), defaults to `https://supertime.wtf`). Clerk is a dependency but
  unused in the shell — auth happens inside the WebView against the live site.

## 1. Get the source onto the Mac

```bash
git clone https://github.com/0xmetamonkey/supertime.git supertime && cd supertime/mobile
```

**Verify the native module actually arrived before going further:**

```bash
ls modules/supertime-audio/ios modules/supertime-audio/android/src/main/java/expo/modules/supertimeaudio
```

You must see `SupertimeAudioModule.swift`, `SupertimeAudio.podspec`, and
`SupertimeAudioModule.kt`. Until 2026-12-12 the root `.gitignore` had unanchored `ios/`
and `android/` patterns that excluded these four files, so any clone older than that fix
builds an app with **no audio bridge** and no error. If the listing is empty, you cloned a
stale commit — `git log --oneline -1 -- modules/` and confirm the native source is tracked.

```bash
npm install
```

## 2. Generate the Xcode project

```bash
npx expo prebuild --platform ios --clean
```

Expect it to print the `ios/` tree and run `pod install` itself. If it stops before pods:

```bash
npx pod-install
```

First `pod install` takes several minutes. That is normal, not a hang.

**Pre-flight that saves the whole session — the module must be in the pod graph:**

```bash
grep -n "SupertimeAudio" ios/Podfile.lock
```

Two or more matches means it linked. Zero matches means you are about to spend an hour
debugging a silent no-op; re-run `npx expo prebuild --platform ios --clean` and confirm
step 1's file listing again.

## 3. Signing (Xcode GUI, needed once)

```bash
open ios/Supertime.xcworkspace
```

Open the **workspace**, never `.xcodeproj` — pods only attach to the workspace.

In Xcode: target **Supertime** → *Signing & Capabilities*.

- **Team**: pick your personal team (your Apple ID, marked "Personal Team").
- **Bundle Identifier**: keep `com.supertime.app`. If Xcode says the identifier is
  already taken globally, change it to `com.<yourname>.supertime.test` — this is only a
  local test build, so the id does not have to match production.
- **Minimum deployment target**: the audio module's podspec requires iOS 16.4.

Do not hand-edit anything else in the generated `ios/` folder — `--clean` wipes it on the
next prebuild. Settings belong in `mobile/app.json`.

## 4. Run it on the phone

Unlock the iPhone, keep it on the same Wi-Fi as the Mac (or plug it in), and accept the
"Trust this computer" prompt. Then either:

```bash
npx expo run:ios --device
```

which builds, installs and launches in one command (add `--device "iPhone name"` when
several are attached), or select your iPhone in Xcode's device dropdown and press Run.

On the phone, if the app says it can't be opened: *Settings → General → VPN & Device
Management* → tap your developer app → **Trust**.

First build takes 5–20 minutes. Later edits are much faster.

## 5. The actual acceptance test

The web layer and native layer are wired platform-neutrally, so this exercises the same
code path as production:

| Step | Expected |
|---|---|
| Start a Supertalks or 1:1 call inside the app | Camera + mic prompt appears once, then works |
| Hold the phone to your ear during the call | Remote voice comes out the **top earpiece**, quiet, normal phone-call level |
| Tap the speaker toggle | Sound jumps to the **bottom loudspeaker** at full volume |
| Toggle back to earpiece, then lock the screen | Audio keeps playing — this is `UIBackgroundModes: ["audio"]` + `.voiceChat` |
| Connect Bluetooth headphones | Audio follows the headphones instead of the speaker |
| End the call | Call ends quietly, other apps' audio resumes (`notifyOthersOnDeactivation`) |

## 6. What a failure looks like, and what it means

Read `app/utils/audioRouting.ts:107-108` before trusting the on-screen toast.

- Toast says **"Audio: Earpiece"** — the message reached the native shell.
- Toast says **"Quiet Speaker (browser locks top earpiece — use headphones or Supertime
  app)"** — `isNativeWebView()` was false, so you are testing in Safari, not the app.
- Toast says "Audio: Earpiece" **but the sound still comes out the loudspeaker** — this is
  the case that fools you. `notifyNativeAudioRoute()` returns `true` as long as
  `window.ReactNativeWebView.postMessage` exists, which says nothing about whether the
  `SupertimeAudio` module registered. Meanwhile `App.tsx:177` discards the return value of
  `setNativeAudioRoute()`, so a missing module fails silently. If you hit this, check that
  `modules/supertime-audio/` was picked up: the module should appear in
  `ios/Podfile.lock` as `SupertimeAudio`. If it is absent, prebuild did not link it and
  you need `npx expo prebuild --platform ios --clean` again.
- Call connects with no mic at all — iOS granted the WebView origin but not the media
  device. `mobile/App.tsx:34` uses `mediaCapturePermissionGrantType=
  "grantIfSameHostElsePrompt"`, which is correct; confirm `EXPO_PUBLIC_APP_URL` is not
  pointing somewhere off `supertime.wtf`.

## 7. One known risk to watch

WKWebView runs its own audio session for the WebRTC stream. The Swift module sets
`.playAndRecord` / `.voiceChat` on the shared `AVAudioSession`, which normally wins, but
WebKit can re-configure it when a track starts. If the earpiece works on first answer and
then reverts to speaker after a few seconds, that conflict is the cause — not your build.
The fix is to re-apply the route on `AVAudioSession.routeChangeNotification` rather than
only on the message from JS.

## 8. After it works

Decide whether the native audio behavior is worth $99/year to put in front of other
people. It is the only thing this test can give you that
supertime.wtf → Share → Add to Home Screen cannot.

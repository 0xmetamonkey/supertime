# Supertalks camera + device test — for Hari

## Status first (read this before anything else)

The camera fix and the new in-call camera/mic dropdowns are written but **not live yet**. They
exist only in the local working copy, not on `supertime.wtf`. So if you open the site right now
you are testing the *old* build where the camera bug is still there.

Wait for Jourun to send you a URL. It will be either `https://supertime.wtf` (after a deploy) or
a Vercel preview link. Until then there is nothing new to test.

One more thing worth knowing: the talk queue runs on a shared signaling server. If you and Jourun
are the only two people waiting, you will match each other. If other people are in the queue you
may get matched with a stranger instead. Just re-enter the queue if that happens.

## 1. Setup (30 seconds)

1. Chrome or Edge on a laptop/desktop. Not a phone, not incognito.
2. Close every other app that can touch the camera: Zoom, Teams, Google Meet, OBS, Instagram
   desktop, phone-as-webcam apps.
3. Open DevTools with `F12` and click the **Console** tab. Leave it open the entire test. This is
   the single most useful thing you can do — the app logs exactly what happens.
4. When the browser asks for camera and microphone permission, click **Allow**.

## 2. The landing page (before you enter a talk)

1. Pick **Video** or **Audio**. Important: in Audio mode the camera is switched off on purpose.
   That is a feature, not the bug.
2. Use the camera and microphone selectors and confirm your self-preview is actually moving, and
   that it is the camera you expect (webcam vs phone vs a virtual camera).
3. Tick both boxes (18+, code of conduct) and sign in.
4. Look at the URL bar once you are in. It should read something like:
   `/supertalks?mode=video&cam=xxxx&mic=yyyy`
   If `cam=` is missing or empty, your camera choice never travelled into the talk. Screenshot the
   URL. That is a real bug report on its own.

## 3. Inside the talk

Top-right corner of **your own** video tile there are now two small pill dropdowns:

- one with a camera icon — switch camera mid-call
- one with a microphone icon — switch microphone mid-call

Try them **while connected**. Switching device should not drop the call and should not need a
reload. The other person should simply see your new camera. A small spinner appears in the pill
while it swaps.

If the device you pick is busy, you get a plain-English message across the top of the screen
instead of silence.

## 4. What success looks like

All four of these:

1. Your self-preview shows the camera you picked on the landing page, not the browser default.
2. You see and hear the other person a couple of seconds after matching.
3. These lines appear in the console:
   - `[WebRTC] Pre-warmed peer connection (ICE gathering started)`
   - `[WebRTC] Created and set local offer` (or `local answer`)
   - `[WebRTC] Active ICE Route: local=... <-> remote=...`
4. Pressing **Next** and matching again connects noticeably faster than the first match.

## 5. If the camera still does not open

Do not describe it in words. Copy these three things exactly as they appear:

1. The text inside the **`Diag:`** box on the "Camera Access Required" card.
2. The full console line that starts with `[WebRTC] Error acquiring media stream:`
3. Whether the camera name shown in the top-right dropdown matches the camera you selected.

What the error names mean, so you can tell immediately:

| Error name | What it actually is | Fix |
| --- | --- | --- |
| `NotAllowedError` | Permission is blocked | Click the lock/tune icon in the address bar, set Camera to **Allow**, reload |
| `NotReadableError` or `TrackStartError` | Another app is holding the camera | Close that app, then press the retry button or pick another camera in the dropdown |
| `NotFoundError` | The browser cannot see any camera | Windows Settings, Privacy & Security, Camera: allow desktop apps. Also check the laptop's camera disable key (often Fn + F8) and any physical shutter |
| `OverconstrainedError` | The saved camera no longer exists (unplugged webcam) | Pick a different camera in the top-right dropdown |
| `SecurityError` | Insecure origin | You are on plain `http://` to a non-localhost address. Camera needs `https://` or `localhost` |

## 6. Two traps that will give you a false result

**A fake camera tile.** If your own tile shows a colourful animated card that says
`Virtual Cam Feed (Hardware Cam Locked)`, your real camera never opened. On localhost the app
substitutes a virtual camera so multi-tab testing still works. That means the test *did not*
validate the camera. Report it as a failure, with the error name from the console. This one only
appears when testing on `localhost`, so if you are on the deployed site or a preview URL and your
tile is black, that is the real failure and worth a screenshot.

**Two tabs on one machine.** Do not open the site in two localhost tabs to simulate two people. One
browser locks the camera to one tab, so you will just trigger that virtual camera fallback and learn
nothing.

## 7. Also worth timing while you are in there

- Roughly how long between "Matched!" and seeing the other person's face.
- Whether the second and third matches feel faster than the first.
- If it ever sits on `Connection lost. Finding next peer…` and loops forever, note whether the
  console has a line starting `[WebRTC] ICE candidate error:`. That case means the TURN relay is
  not reachable from your network, which is a known separate issue.

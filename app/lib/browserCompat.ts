'use client';

/**
 * Browser capability preflight for the live-call surfaces.
 *
 * Why this exists: on a phone, most "the camera never opened" reports are not
 * getUserMedia failures at all — they are the page running inside a social
 * app's built-in browser (Instagram, Facebook, WhatsApp…), where media capture
 * is blocked and there is no address bar to grant permission from. The old copy
 * told those users to "allow camera in your address bar", which they could not
 * do, so they gave up. Detect the situation and tell them the one action that
 * actually works: open the link in Chrome or Safari.
 *
 * Every helper is SSR-safe: on the server, or in a browser this code cannot
 * classify, it reports "nothing wrong found" rather than guessing.
 */

export type BrowserName =
  | 'Instagram'
  | 'Facebook'
  | 'Messenger'
  | 'WhatsApp'
  | 'Telegram'
  | 'LinkedIn'
  | 'Snapchat'
  | 'TikTok'
  | 'X (Twitter)'
  | 'WeChat'
  | 'in-app browser';

export interface MediaCapability {
  /** Page is on https / localhost, which Chrome and Safari require for capture. */
  secureContext: boolean;
  /** navigator.mediaDevices.getUserMedia exists at all. */
  hasGetUserMedia: boolean;
  /** RTCPeerConnection exists (no WebRTC = no call, ever). */
  hasWebRTC: boolean;
  /** Running inside another app's webview, where capture is usually blocked. */
  inAppBrowser: BrowserName | null;
  /** iOS Safari below 14.3, where media capture is unreliable. */
  legacyIOS: boolean;
  /** Overall: can this page realistically start a call? */
  canCaptureMedia: boolean;
  /** One-sentence reason, or null when everything looks fine. */
  blocker: string | null;
  /** The single action that fixes it, or null. */
  recovery: string | null;
}

const IN_APP_MARKERS: Array<[BrowserName, RegExp]> = [
  ['Instagram', /Instagram/i],
  ['Messenger', /\b(MESSENGERINTEROP|FB_IAB|MessengerForiPhone|Orca)\b/i],
  ['Facebook', /\b(FB_IAB|FBAV)\b/i],
  ['WhatsApp', /(WhatsApp|WAUI)/i],
  ['Telegram', /(Telegram|tdata)/i],
  ['LinkedIn', /LinkedInApp/i],
  ['Snapchat', /Snapchat/i],
  ['TikTok', /(TikTok|BytedanceWebview)/i],
  ['X (Twitter)', /(TwitterAndroid|com\.twitter\.iphone)/i],
  ['WeChat', /MicroMessenger/i],
];

/**
 * Our own Expo companion app embeds web content through react-native-webview,
 * which injects window.ReactNativeWebView. Never nag that container: it is us.
 */
function isOwnNativeContainer(): boolean {
  if (typeof window === 'undefined') return true;
  const w = window as unknown as { ReactNativeWebView?: unknown };
  return Boolean(w.ReactNativeWebView) || /SupertimeApp/i.test(navigator.userAgent || '');
}

function detectInAppBrowser(ua: string): BrowserName | null {
  if (isOwnNativeContainer()) return null;
  for (const [name, re] of IN_APP_MARKERS) {
    if (re.test(ua)) return name;
  }
  // Android's system webview reports "wv)"; iOS in-app browsers report the
  // host app above. Nothing left that still looks like a stripped webview.
  if (/\bwv\)/.test(ua)) return 'in-app browser';
  return null;
}

function detectLegacyIOS(ua: string): boolean {
  const match = ua.match(/(?:iPhone|iPad|iPod).*?OS (\d+)(?:_(\d+))?/);
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2] ?? 0);
  // getUserMedia only became dependable in Safari 14.3 (iOS 14.3).
  return major < 14 || (major === 14 && minor < 3);
}

export function probeMediaSupport(): MediaCapability {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      secureContext: true,
      hasGetUserMedia: true,
      hasWebRTC: true,
      inAppBrowser: null,
      legacyIOS: false,
      canCaptureMedia: true,
      blocker: null,
      recovery: null,
    };
  }

  const ua = navigator.userAgent || '';
  const secureContext = window.isSecureContext !== false;
  const hasGetUserMedia = Boolean(navigator.mediaDevices?.getUserMedia);
  const hasWebRTC =
    'RTCPeerConnection' in window || 'webkitRTCPeerConnection' in window;
  const inAppBrowser = detectInAppBrowser(ua);
  const legacyIOS = detectLegacyIOS(ua);

  let blocker: string | null = null;
  let recovery: string | null = null;

  if (!hasWebRTC) {
    blocker = 'This browser cannot start a video call at all.';
    recovery = 'Open Supertime in Chrome, Safari, or Brave instead.';
  } else if (inAppBrowser) {
    blocker = `${inAppBrowser}'s built-in browser blocks camera and microphone access, so a call can never start here.`;
    recovery = `Tap the ${inAppBrowser === 'Instagram' || inAppBrowser === 'Facebook' || inAppBrowser === 'Messenger' ? '⋮ or the link arrow' : 'share'} icon and choose "Open in browser" — then allow camera access.`;
  } else if (!secureContext) {
    blocker = 'The page is not loaded over HTTPS, so the browser refuses to hand out the camera.';
    recovery = 'Use the https://supertime.wtf address rather than an IP address or http link.';
  } else if (!hasGetUserMedia) {
    blocker = 'This browser view does not expose camera or microphone access.';
    recovery = 'Open the link in Chrome or Safari, or update the browser.';
  } else if (legacyIOS) {
    blocker = 'This iOS version has unreliable in-browser camera access.';
    recovery = 'Update to iOS 14.3 or newer, or install Supertime from the share sheet ("Add to Home Screen").';
  }

  return {
    secureContext,
    hasGetUserMedia,
    hasWebRTC,
    inAppBrowser,
    legacyIOS,
    canCaptureMedia:
      hasWebRTC && hasGetUserMedia && secureContext && !inAppBrowser && !legacyIOS,
    blocker,
    recovery,
  };
}

/**
 * Turns a getUserMedia / deviceerror name into copy a non-technical caller can
 * act on. The raw DOMException message is often empty or platform-specific, so
 * branch on the name and keep the message only as a trailing detail.
 */
export function describeMediaError(
  err: unknown
): { title: string; advice: string; retryMayHelp: boolean } {
  const name = (err as { name?: string } | null)?.name ?? '';
  const message = (err as { message?: string } | null)?.message ?? '';
  const cap = probeMediaSupport();

  if (cap.inAppBrowser) {
    return {
      title: `${cap.inAppBrowser} blocks the camera`,
      advice: cap.recovery ?? 'Open this link in your normal browser.',
      retryMayHelp: false,
    };
  }
  if (!cap.secureContext) {
    return {
      title: 'Needs a secure (https) address',
      advice: cap.recovery ?? 'Reopen the page over https.',
      retryMayHelp: false,
    };
  }
  if (!cap.hasGetUserMedia) {
    return {
      title: 'This browser cannot share the camera',
      advice: 'Open the call in Chrome, Safari, or Brave.',
      retryMayHelp: false,
    };
  }

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        title: 'Camera and microphone are blocked',
        advice:
          'Tap the lock / settings icon next to the address, set Camera to "Allow", then retry. ' +
          'If it was set to "Block" once, iOS and Android hide the prompt, so the site setting has to be reset.',
        retryMayHelp: true,
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        title: 'Another app is holding the camera',
        advice:
          'Close Zoom, Google Meet, Instagram, or any other tab using the camera, then retry. ' +
          'On Android, backgrounding the camera app is often enough to free it.',
        retryMayHelp: true,
      };
    case 'OverconstrainedError':
    case 'OverconstrainedErrorEvent':
      return {
        title: 'The requested camera is not on this device',
        advice: 'Switch between front and rear camera, or pick a different device in the camera list.',
        retryMayHelp: true,
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        title: 'No camera or microphone found',
        advice: 'Plug in or enable a camera, or continue with audio only.',
        retryMayHelp: false,
      };
    case 'SecurityError':
      return {
        title: 'The browser blocked access for security reasons',
        advice: 'Reload the page over https, or try a different browser.',
        retryMayHelp: true,
      };
    case 'AbortError':
      return {
        title: 'Camera startup was interrupted',
        advice: 'Usually a device was unplugged mid-start. Retry, and pick another camera if it happens again.',
        retryMayHelp: true,
      };
    default:
      return {
        title: 'Could not open the camera or microphone',
        advice: message ? `Details: ${message}` : 'Retry, or continue with audio only.',
        retryMayHelp: true,
      };
  }
}

/**
 * Copy-link helper for the "open this in a real browser" path: in-app browsers
 * rarely hand the URL over cleanly, so offering the raw link to paste is the
 * fallback that always works.
 */
export async function copyCurrentLink(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = url;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

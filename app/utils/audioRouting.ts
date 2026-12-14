export type AudioOutputRoute = 'speaker' | 'earpiece';

export interface AudioRouteApplyResult {
  route: AudioOutputRoute;
  hardwareSwitched: boolean;
  nativeBridged: boolean;
  label: string;
}

const EARPIECE_HINTS = ['earpiece', 'receiver', 'handset', 'phone', 'internal'];
const SPEAKER_HINTS = ['speaker', 'loudspeaker'];
export const SELECTED_SPEAKER_STORAGE_KEY = 'supertime_selected_speaker';

export function getSavedSpeakerDeviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(SELECTED_SPEAKER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSpeakerDeviceId(deviceId: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (deviceId) {
      localStorage.setItem(SELECTED_SPEAKER_STORAGE_KEY, deviceId);
    } else {
      localStorage.removeItem(SELECTED_SPEAKER_STORAGE_KEY);
    }
  } catch {}
}

export function isNativeWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage?: unknown } })
    .ReactNativeWebView;
  return typeof rn?.postMessage === 'function';
}

export function isPhoneDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPod|Windows Phone|Mobile/i.test(ua) && !/iPad/i.test(ua)) {
    return true;
  }
  try {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches &&
      window.innerWidth < 768
    );
  } catch {
    return false;
  }
}

export function getDefaultAudioOutputRoute(): AudioOutputRoute {
  // Inside our native Android/iOS APK shell we control AudioManager / AVAudioSession
  // directly, so calls on phones automatically start in the top earpiece.
  // Mobile browsers (Chrome Android / Safari iOS) lock hardware output to speakerphone,
  // so default web to 'speaker' rather than falsely playing quiet loudspeaker audio.
  return isPhoneDevice() && isNativeWebView() ? 'earpiece' : 'speaker';
}

function findMatchingOutputDevice<T extends { deviceId: string; label?: string }>(
  devices: T[],
  route: AudioOutputRoute,
  preferredSpeakerId?: string
): T | undefined {
  if (route === 'earpiece') {
    return (
      devices.find((d) => {
        const label = (d.label || '').toLowerCase();
        return EARPIECE_HINTS.some((hint) => label.includes(hint)) || d.deviceId === 'communications';
      }) || (devices.length > 1 ? devices.find((d) => d.deviceId !== 'default') : undefined)
    );
  }
  const preferredId = preferredSpeakerId || getSavedSpeakerDeviceId();
  if (preferredId) {
    const preferred = devices.find((d) => d.deviceId === preferredId);
    if (preferred) return preferred;
  }
  return devices.find((d) => {
    const label = (d.label || '').toLowerCase();
    return SPEAKER_HINTS.some((hint) => label.includes(hint));
  });
}

function getCalibratedGain(
  route: AudioOutputRoute,
  hardwareSwitched: boolean,
  nativeBridged: boolean
): number {
  if (route === 'speaker') return 1.0;
  if (nativeBridged) return 0.92;
  // Mobile browsers hide internal earpiece sinks in enumerateDevices(); when stuck
  // sharing the bottom speaker sink, lower gain cleanly instead of blasting 100%.
  return hardwareSwitched ? 0.72 : 0.15;
}

export function notifyNativeAudioRoute(route: AudioOutputRoute): boolean {
  if (typeof window === 'undefined') return false;
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } })
    .ReactNativeWebView;
  if (rn?.postMessage) {
    try {
      rn.postMessage(JSON.stringify({ type: 'SET_AUDIO_OUTPUT', route }));
      return true;
    } catch {}
  }
  return false;
}

export function notifyNativeCallState(active: boolean, isVideo: boolean): boolean {
  if (typeof window === 'undefined') return false;
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } })
    .ReactNativeWebView;
  if (rn?.postMessage) {
    try {
      rn.postMessage(JSON.stringify({ type: 'SET_CALL_STATE', active, isVideo }));
      return true;
    } catch {}
  }
  return false;
}

export function notifyNativeBluetoothWarmup(): boolean {
  if (typeof window === 'undefined') return false;
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } })
    .ReactNativeWebView;
  if (rn?.postMessage) {
    try {
      rn.postMessage(JSON.stringify({ type: 'WARMUP_BLUETOOTH' }));
      return true;
    } catch {}
  }
  return false;
}

function formatRouteToast(
  route: AudioOutputRoute,
  hardwareSwitched: boolean,
  nativeBridged: boolean
): string {
  if (route === 'speaker') return 'Audio: Speaker';
  if (nativeBridged || hardwareSwitched || !isPhoneDevice()) return 'Audio: Earpiece';
  return 'Quiet Speaker (browser locks top earpiece — use headphones or Supertime app)';
}

type MediaElementWithSink = HTMLMediaElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

export async function applyHtmlMediaAudioRoute(
  route: AudioOutputRoute,
  elements: Array<HTMLMediaElement | null | undefined>,
  preferredSpeakerId?: string
): Promise<AudioRouteApplyResult> {
  const validEls = elements.filter(Boolean) as MediaElementWithSink[];
  const nativeBridged = notifyNativeAudioRoute(route);
  let hardwareSwitched = nativeBridged;

  if (!nativeBridged) {
    try {
      const sinkHost = validEls.find((el) => typeof el.setSinkId === 'function');
      if (sinkHost && typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        const matched = findMatchingOutputDevice(outputs, route, preferredSpeakerId);
        const targetId = matched ? matched.deviceId : route === 'speaker' ? '' : null;

        if (targetId !== null) {
          await Promise.all(
            validEls.map(async (el) => {
              if (typeof el.setSinkId === 'function') {
                await el.setSinkId(targetId);
              }
            })
          );
          hardwareSwitched = Boolean(matched);
        }
      }
    } catch (err) {
      console.warn('[AudioRoute] HTMLMediaElement setSinkId failed:', err);
    }
  }

  const volume = getCalibratedGain(route, hardwareSwitched, nativeBridged);
  validEls.forEach((el) => {
    try {
      el.volume = volume;
    } catch {}
  });

  return {
    route,
    hardwareSwitched,
    nativeBridged,
    label: formatRouteToast(route, hardwareSwitched, nativeBridged),
  };
}

interface AgoraAudioTrackLike {
  setPlaybackDevice?: (deviceId: string) => Promise<void>;
  setVolume?: (volume: number) => void;
}

export async function applyAgoraAudioRoute(
  route: AudioOutputRoute,
  tracks: Array<AgoraAudioTrackLike | null | undefined>,
  getPlaybackDevices: () => Promise<Array<{ deviceId: string; label?: string }>>,
  preferredSpeakerId?: string
): Promise<AudioRouteApplyResult> {
  const validTracks = tracks.filter(Boolean) as AgoraAudioTrackLike[];
  const nativeBridged = notifyNativeAudioRoute(route);
  let hardwareSwitched = nativeBridged;

  if (!nativeBridged) {
    try {
      const devices = await getPlaybackDevices();
      const matched = findMatchingOutputDevice(devices, route, preferredSpeakerId);
      const targetId = matched ? matched.deviceId : route === 'speaker' ? '' : null;

      if (targetId !== null) {
        await Promise.all(
          validTracks.map(async (track) => {
            if (typeof track.setPlaybackDevice === 'function') {
              await track.setPlaybackDevice(targetId);
            }
          })
        );
        hardwareSwitched = Boolean(matched);
      }
    } catch (err) {
      console.warn('[AudioRoute] Agora setPlaybackDevice failed:', err);
    }
  }

  const volume = Math.round(getCalibratedGain(route, hardwareSwitched, nativeBridged) * 100);
  validTracks.forEach((track) => {
    try {
      track.setVolume?.(volume);
    } catch {}
  });

  return {
    route,
    hardwareSwitched,
    nativeBridged,
    label: formatRouteToast(route, hardwareSwitched, nativeBridged),
  };
}

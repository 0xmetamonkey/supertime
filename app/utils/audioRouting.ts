export type AudioOutputRoute = 'speaker' | 'earpiece';

export interface AudioRouteApplyResult {
  route: AudioOutputRoute;
  hardwareSwitched: boolean;
  label: string;
}

const EARPIECE_HINTS = ['earpiece', 'receiver', 'handset', 'phone', 'internal'];
const SPEAKER_HINTS = ['speaker', 'loudspeaker'];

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
  return isPhoneDevice() ? 'earpiece' : 'speaker';
}

function findMatchingOutputDevice<T extends { deviceId: string; label?: string }>(
  devices: T[],
  route: AudioOutputRoute
): T | undefined {
  if (route === 'earpiece') {
    return (
      devices.find((d) => {
        const label = (d.label || '').toLowerCase();
        return EARPIECE_HINTS.some((hint) => label.includes(hint)) || d.deviceId === 'communications';
      }) || (devices.length > 1 ? devices.find((d) => d.deviceId !== 'default') : undefined)
    );
  }
  return devices.find((d) => {
    const label = (d.label || '').toLowerCase();
    return SPEAKER_HINTS.some((hint) => label.includes(hint));
  });
}

function getCalibratedGain(route: AudioOutputRoute, hardwareSwitched: boolean): number {
  if (route === 'speaker') return 1.0;
  // Mobile browsers rarely expose hardware earpiece in enumerateDevices(); when stuck
  // sharing the bottom speaker sink, step down closer to ear-level volume (~0.18).
  return hardwareSwitched ? 0.72 : 0.18;
}

function notifyNativeAudioRoute(route: AudioOutputRoute): void {
  if (typeof window === 'undefined') return;
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } })
    .ReactNativeWebView;
  if (rn?.postMessage) {
    try {
      rn.postMessage(JSON.stringify({ type: 'SET_AUDIO_OUTPUT', route }));
    } catch {}
  }
}

function formatRouteToast(route: AudioOutputRoute, hardwareSwitched: boolean): string {
  if (route === 'speaker') return 'Audio: Speaker';
  return hardwareSwitched || !isPhoneDevice()
    ? 'Audio: Earpiece'
    : 'Earpiece Mode (reduced speaker level)';
}

type MediaElementWithSink = HTMLMediaElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

export async function applyHtmlMediaAudioRoute(
  route: AudioOutputRoute,
  elements: Array<HTMLMediaElement | null | undefined>
): Promise<AudioRouteApplyResult> {
  const validEls = elements.filter(Boolean) as MediaElementWithSink[];
  let hardwareSwitched = false;

  try {
    const sinkHost = validEls.find((el) => typeof el.setSinkId === 'function');
    if (sinkHost && typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      const matched = findMatchingOutputDevice(outputs, route);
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

  const volume = getCalibratedGain(route, hardwareSwitched);
  validEls.forEach((el) => {
    try {
      el.volume = volume;
    } catch {}
  });

  notifyNativeAudioRoute(route);

  return {
    route,
    hardwareSwitched,
    label: formatRouteToast(route, hardwareSwitched),
  };
}

interface AgoraAudioTrackLike {
  setPlaybackDevice?: (deviceId: string) => Promise<void>;
  setVolume?: (volume: number) => void;
}

export async function applyAgoraAudioRoute(
  route: AudioOutputRoute,
  tracks: Array<AgoraAudioTrackLike | null | undefined>,
  getPlaybackDevices: () => Promise<Array<{ deviceId: string; label?: string }>>
): Promise<AudioRouteApplyResult> {
  const validTracks = tracks.filter(Boolean) as AgoraAudioTrackLike[];
  let hardwareSwitched = false;

  try {
    const devices = await getPlaybackDevices();
    const matched = findMatchingOutputDevice(devices, route);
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

  const volume = Math.round(getCalibratedGain(route, hardwareSwitched) * 100);
  validTracks.forEach((track) => {
    try {
      track.setVolume?.(volume);
    } catch {}
  });

  notifyNativeAudioRoute(route);

  return {
    route,
    hardwareSwitched,
    label: formatRouteToast(route, hardwareSwitched),
  };
}

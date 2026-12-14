import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type NativeAudioRoute = 'speaker' | 'earpiece';

interface SupertimeAudioNativeModule {
  setAudioRouteAsync(route: NativeAudioRoute): Promise<boolean>;
  setCallStateAsync(active: boolean, isVideo: boolean): Promise<boolean>;
  warmUpBluetoothAsync?(): Promise<boolean>;
}

const NativeAudio = requireOptionalNativeModule<SupertimeAudioNativeModule>('SupertimeAudio');

export async function setNativeAudioRoute(route: NativeAudioRoute): Promise<boolean> {
  if (!NativeAudio?.setAudioRouteAsync || Platform.OS === 'web') return false;
  try {
    return await NativeAudio.setAudioRouteAsync(route);
  } catch (err) {
    console.warn('[SupertimeAudio] Failed to set native audio route:', err);
    return false;
  }
}

export async function setNativeCallState(active: boolean, isVideo: boolean): Promise<boolean> {
  if (!NativeAudio?.setCallStateAsync || Platform.OS === 'web') return false;
  try {
    return await NativeAudio.setCallStateAsync(active, isVideo);
  } catch (err) {
    console.warn('[SupertimeAudio] Failed to set native call state:', err);
    return false;
  }
}

export async function warmUpNativeBluetooth(): Promise<boolean> {
  if (!NativeAudio?.warmUpBluetoothAsync || Platform.OS === 'web') return false;
  try {
    return await NativeAudio.warmUpBluetoothAsync();
  } catch {
    return false;
  }
}

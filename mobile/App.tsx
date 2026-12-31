import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Camera } from 'expo-camera';
import WebView, { type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import {
  type NativeAudioRoute,
  setNativeAudioRoute,
  setNativeCallState,
  warmUpNativeBluetooth,
} from './modules/supertime-audio/src';

const SupertimeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

const BASE_APP_URL = (process.env.EXPO_PUBLIC_APP_URL || 'https://supertime.wtf').replace(/\/+$/, '');

// Strip Android WebView's "; wv" token so OAuth providers (Google/Clerk) treat this shell normally.
const CLEAN_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const CLEAN_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const IN_APP_HOST_SUFFIXES = [
  'supertime.wtf',
  'clerk.accounts.dev',
  'clerk.accounts.com',
  'accounts.google.com',
  'appleid.apple.com',
  'challenges.cloudflare.com',
  'checkout.razorpay.com',
  'api.razorpay.com',
  'localhost',
  '127.0.0.1',
];

function isAllowedInWebView(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return IN_APP_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

function mapDeepLinkToWebUrl(incomingUrl: string): string | null {
  try {
    if (incomingUrl.startsWith('supertime://')) {
      const pathAndQuery = incomingUrl.slice('supertime://'.length).replace(/^\/+/, '');
      return `${BASE_APP_URL}/${pathAndQuery}`;
    }
    if (incomingUrl.startsWith('https://supertime.wtf') || incomingUrl.startsWith('http://supertime.wtf')) {
      return incomingUrl;
    }
  } catch {}
  return null;
}

export default function App() {
  const webViewRef = useRef<WebView>(null);
  const hasBootstrappedRef = useRef(false);
  const [targetUrl, setTargetUrl] = useState<string>(BASE_APP_URL);
  const [canGoBack, setCanGoBack] = useState(false);
  const [showInitialSplash, setShowInitialSplash] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Never let the initial cold-boot splash linger beyond 4 seconds even if an async script is slow
  useEffect(() => {
    const timer = setTimeout(() => {
      hasBootstrappedRef.current = true;
      setShowInitialSplash(false);
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  const userAgent = useMemo(
    () => (Platform.OS === 'android' ? CLEAN_ANDROID_UA : CLEAN_IOS_UA),
    []
  );

  // Request camera, mic, Bluetooth, and notification permissions upfront so WebRTC works on first call.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (Platform.OS === 'android') {
          const candidates: Array<
            (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS]
          > = [
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          ];
          const apiLevel = typeof Platform.Version === 'number' ? Platform.Version : 33;
          if (apiLevel >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
            candidates.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
          }
          if (apiLevel >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
            candidates.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
          }
          const checks = await Promise.all(
            candidates.map(async (perm) => ({ perm, granted: await PermissionsAndroid.check(perm) }))
          );
          const missing = checks.filter((c) => !c.granted).map((c) => c.perm);
          if (missing.length > 0) {
            await PermissionsAndroid.requestMultiple(missing);
          }
        } else if (active) {
          const [cam, mic] = await Promise.all([
            Camera.getCameraPermissionsAsync().catch(() => ({ granted: false })),
            Camera.getMicrophonePermissionsAsync().catch(() => ({ granted: false })),
          ]);
          if (!cam.granted) await Camera.requestCameraPermissionsAsync().catch(() => {});
          if (!mic.granted) await Camera.requestMicrophonePermissionsAsync().catch(() => {});
        }
      } catch (err) {
        console.warn('[SupertimeShell] Permission request error:', err);
      }
    })();

    return () => {
      active = false;
      void setNativeCallState(false, false);
    };
  }, []);

  // Handle supertime:// or universal deep links while closed or running.
  useEffect(() => {
    Linking.getInitialURL()
      .then((initial) => {
        if (!initial) return;
        const mapped = mapDeepLinkToWebUrl(initial);
        if (mapped) setTargetUrl(mapped);
      })
      .catch(() => {});

    const sub = Linking.addEventListener('url', ({ url }) => {
      const mapped = mapDeepLinkToWebUrl(url);
      if (mapped) {
        setTargetUrl(mapped);
      }
    });

    return () => sub.remove();
  }, []);

  // Support Android hardware back button inside the WebView history.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        route?: NativeAudioRoute;
        active?: boolean;
        isVideo?: boolean;
      };

      if (payload.type === 'SET_AUDIO_OUTPUT' && (payload.route === 'earpiece' || payload.route === 'speaker')) {
        void setNativeAudioRoute(payload.route);
      } else if (payload.type === 'SET_CALL_STATE') {
        void setNativeCallState(Boolean(payload.active), Boolean(payload.isVideo));
      } else if (payload.type === 'WARMUP_BLUETOOTH') {
        void warmUpNativeBluetooth();
      }
    } catch {
      // Ignore non-JSON messages posted by embedded widgets
    }
  }, []);

  const handleShouldStartLoad = useCallback((request: ShouldStartLoadRequest) => {
    const url = request.url || '';
    if (!url || url === 'about:blank' || url.startsWith('data:') || url.startsWith('blob:')) {
      return true;
    }

    if (url.startsWith('supertime://')) {
      const mapped = mapDeepLinkToWebUrl(url);
      if (mapped) setTargetUrl(mapped);
      return false;
    }

    // Never hijack embedded subframes (Clerk, Turnstile, Razorpay, embeds) into an external browser
    if (request.isTopFrame === false) {
      return true;
    }

    if (isAllowedInWebView(url)) {
      return true;
    }

    Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  const handleNavigationChange = useCallback((navState: WebViewNavigation) => {
    setCanGoBack(Boolean(navState.canGoBack));
  }, []);

  const dismissInitialSplash = useCallback(() => {
    hasBootstrappedRef.current = true;
    setShowInitialSplash(false);
  }, []);

  const handleReload = useCallback(() => {
    setLoadError(null);
    hasBootstrappedRef.current = false;
    setShowInitialSplash(true);
    webViewRef.current?.reload();
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {loadError ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorTitle}>Connection paused</Text>
            <Text style={styles.errorBody}>{loadError}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={handleReload} activeOpacity={0.85}>
              <Text style={styles.retryLabel}>Reconnect</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <SupertimeWebView
            ref={webViewRef}
            source={{ uri: targetUrl }}
            style={styles.webview}
            userAgent={userAgent}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
            setSupportMultipleWindows={false}
            overScrollMode="never"
            bounces={false}
            onMessage={handleMessage}
            onNavigationStateChange={handleNavigationChange}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            onLoad={dismissInitialSplash}
            onLoadEnd={dismissInitialSplash}
            onLoadProgress={(e: { nativeEvent?: { progress?: number } }) => {
              if ((e.nativeEvent?.progress ?? 0) >= 0.7) {
                dismissInitialSplash();
              }
            }}
            onError={(e: { nativeEvent?: { code?: number; description?: string } }) => {
              dismissInitialSplash();
              // Ignore cancelled/subresource aborts once the app shell is already active
              if (hasBootstrappedRef.current || e.nativeEvent?.code === -1) {
                return;
              }
              setLoadError(e.nativeEvent?.description || 'Could not reach Supertime.');
            }}
          />
        )}

        {showInitialSplash && !loadError && (
          <View style={styles.loaderOverlay} pointerEvents="none">
            <ActivityIndicator size="small" color="#ffffff" />
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060606',
  },
  webview: {
    flex: 1,
    backgroundColor: '#060606',
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#060606',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#060606',
  },
  errorTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  errorBody: {
    color: '#a1a1aa',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
  },
  retryLabel: {
    color: '#060606',
    fontSize: 13,
    fontWeight: '700',
  },
});

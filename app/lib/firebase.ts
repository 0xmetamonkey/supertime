import { initializeApp, getApps, getApp } from "firebase/app";
import { getMessaging, getToken, onMessage, Messaging } from "firebase/messaging";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const hasFirebaseConfig = !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

let app;
let messaging: Messaging | null = null;

if (hasFirebaseConfig) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    if (typeof window !== "undefined") {
      messaging = getMessaging(app);
    }
  } catch (err) {
    console.error("Firebase initialization failed:", err);
  }
}

export { app, messaging };

export const requestForToken = async () => {
  try {
    if (typeof window !== "undefined" && "Notification" in window) {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      if (permission !== "granted") {
        console.log("[Firebase] Notification permission not granted:", permission);
        return null;
      }
    }

    if (!messaging) {
      console.warn("[Firebase] Firebase messaging is not initialized (missing config).");
      return null;
    }

    let serviceWorkerRegistration: ServiceWorkerRegistration | undefined;
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        console.log("[Firebase] Service worker registered:", reg.scope);
        serviceWorkerRegistration = await navigator.serviceWorker.ready;
        console.log("[Firebase] Service worker ready:", serviceWorkerRegistration.active?.scriptURL);
      } catch (swErr) {
        console.warn("[Firebase] Service worker registration failed:", swErr);
      }
    }

    // 1. Try Firebase FCM token
    try {
      const currentToken = await getToken(messaging, {
        vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
        serviceWorkerRegistration,
      });

      if (currentToken) {
        console.log("[Firebase] FCM token generated:", currentToken.substring(0, 20) + "...");
        return currentToken;
      }
    } catch (fcmErr: unknown) {
      const msg = fcmErr instanceof Error ? fcmErr.message : String(fcmErr);
      console.error(
        "[Firebase] FCM token failed:",
        msg,
        "— check that the browser's push service is connected (gcm-internals) and that NEXT_PUBLIC_FIREBASE_VAPID_KEY matches the Firebase console."
      );
      return null;
    }

    console.log('[Firebase] No registration token available.');
    return null;
  } catch (err: unknown) {
    console.log('[Firebase] Error retrieving token:', err);
    return null;
  }
};

export const onMessageListener = () =>
  new Promise((resolve) => {
    if (!messaging) return;
    onMessage(messaging, (payload) => {
      resolve(payload);
    });
  });

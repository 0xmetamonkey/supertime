import { initializeApp, getApps, getApp } from "firebase/app";
import { getMessaging, getToken, onMessage, Messaging, MessagePayload } from "firebase/messaging";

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
        return null;
      }
    }

    if (!messaging) {
      console.warn("[Firebase] Messaging is not initialized (missing config).");
      return null;
    }

    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return null;
    }

    let serviceWorkerRegistration: ServiceWorkerRegistration;
    try {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      serviceWorkerRegistration = await navigator.serviceWorker.ready;
    } catch (swErr) {
      console.warn("[Firebase] Service worker registration failed:", swErr);
      return null;
    }

    return await getToken(messaging, {
      vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration,
    });
  } catch (err: unknown) {
    console.warn("[Firebase] Could not obtain an FCM token:", err);
    return null;
  }
};

export const subscribeForegroundMessages = (
  callback: (payload: MessagePayload) => void
): (() => void) => {
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
};

export const onMessageListener = () =>
  new Promise((resolve) => {
    if (!messaging) return;
    onMessage(messaging, (payload) => {
      resolve(payload);
    });
  });

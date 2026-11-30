// firebase.js
// Connects to Firebase Cloud Firestore (bonus task: score history).
//
// The keys come from a .env file (see .env.example). Expo makes any variable
// that starts with EXPO_PUBLIC_ available in the app. If the keys are missing
// the app still works – history is then kept only on the device.

import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeFirestore } from 'firebase/firestore';

// process.env.* values come from the .env file when Expo starts.
// Restart "npx expo start" after changing .env.
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Boolean(...) is true only if both values exist.
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

// db stays null when Firebase is not set up. history.js checks for that.
let db = null;
if (isFirebaseConfigured) {
  try {
    // Reuse the app if it already exists (Fast Refresh runs this file again).
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    // Long polling is more reliable than WebChannel streaming on React Native.
    db = initializeFirestore(app, { experimentalForceLongPolling: true });
  } catch (e) {
    console.warn('Firebase could not start, using local history only:', e?.message);
    db = null;
  }
}

export { db };

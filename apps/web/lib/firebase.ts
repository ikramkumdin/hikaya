'use client';
/**
 * Your Hikaya account (Firebase, the same project as MIZAN and Lifolio).
 * Used only when the NEXT_PUBLIC_FIREBASE_* settings exist (set them in Vercel). Without them Hikaya keeps everything on this device.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserPopupRedirectResolver, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore';

function onSite() {
  if (typeof location === 'undefined') return false;
  return location.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
}
// written out in full so Next.js puts the values into the page
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  // on the live site, sign-in runs through this site's own /__/auth (next.config.ts forwards it to Firebase): iPhones need this
  authDomain: onSite() ? location.host : process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const hasFirebase = !!(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | undefined, auth: Auth | undefined, fs: Firestore | undefined;
if (hasFirebase && typeof window !== 'undefined') {
  app = initializeApp(config);
  auth = initializeAuth(app, { persistence: indexedDBLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  fs = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
}
export { app, auth, fs };
export const google = new GoogleAuthProvider();

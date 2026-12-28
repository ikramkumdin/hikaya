'use client';
/**
 * Your Hikaya account (Firebase, the same project as MIZAN and Lifolio).
 * The settings come from the NEXT_PUBLIC_FIREBASE_* variables in Vercel when they're set. Without them, Hikaya asks Firebase
 * for the project's public web settings (/__/firebase/init.json, forwarded to Firebase by next.config.ts), so sign-in works
 * with nothing to copy. If neither is there, Hikaya keeps everything on this device.
 */
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { browserPopupRedirectResolver, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore';

function onSite() {
  return location.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
}
// written out in full so Next.js puts the values into the page
const fromEnv: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const complete = (c?: FirebaseOptions) => !!(c?.apiKey && c.projectId && c.appId);

export type Fb = { auth: Auth; fs: Firestore };
let loading: Promise<Fb | undefined> | undefined;
export let why = '';

export function loadFirebase(): Promise<Fb | undefined> {
  if (loading) return loading;
  loading = (async () => {
    let config: FirebaseOptions | undefined = complete(fromEnv) ? fromEnv : undefined;
    if (!config) {
      try {
        const r = await fetch('/__/firebase/init.json', { cache: 'no-store' });
        const c = r.ok ? ((await r.json()) as FirebaseOptions) : undefined;
        if (complete(c)) config = c;
        else why = `Firebase settings not found (${r.status})`;
      } catch (e) {
        why = `Couldn't reach Firebase (${(e as Error).message})`;
      }
    }
    if (!config) return undefined;
    // on the live site, sign-in runs through this site's own /__/auth (next.config.ts forwards it to Firebase): iPhones need this
    const app = initializeApp({ ...config, authDomain: onSite() ? location.host : config.authDomain });
    return {
      auth: initializeAuth(app, { persistence: indexedDBLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver }),
      fs: initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }),
    };
  })();
  return loading;
}
export const google = new GoogleAuthProvider();

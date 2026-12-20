import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function getMissingFirebaseConfigKeys(): string[] {
  const missing: string[] = [];
  if (!firebaseConfig.apiKey?.trim()) missing.push('VITE_FIREBASE_API_KEY');
  if (!firebaseConfig.authDomain?.trim()) missing.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!firebaseConfig.projectId?.trim()) missing.push('VITE_FIREBASE_PROJECT_ID');
  if (!firebaseConfig.appId?.trim()) missing.push('VITE_FIREBASE_APP_ID');
  return missing;
}

export function isFirebaseConfigured(): boolean {
  return getMissingFirebaseConfigKeys().length === 0;
}

export async function signInWithFirebaseGoogle(): Promise<string> {
  const missing = getMissingFirebaseConfigKeys();
  if (missing.length > 0) {
    throw new Error(
      `Firebase Google Sign-In is not configured. Add ${missing.join(', ')} to frontend/.env.`
    );
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  return result.user.getIdToken();
}

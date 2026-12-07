import { initializeApp, type FirebaseOptions } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";

const emulator = import.meta.env.DEV ? import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL : undefined;
const config: FirebaseOptions = emulator ? {
  apiKey: "demo-firstreach",
  authDomain: "demo-firstreach.firebaseapp.com",
  projectId: "demo-firstreach",
  appId: "demo-firstreach",
} : {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseAuth = import.meta.env.MODE !== "reviewer" && config.apiKey && config.authDomain && config.projectId && config.appId
  ? getAuth(initializeApp(config))
  : null;

if (emulator && firebaseAuth && !firebaseAuth.emulatorConfig) connectAuthEmulator(firebaseAuth, emulator);

export function authErrorMessage(error: unknown): string {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Check your email and password, then try again.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/weak-password":
    case "auth/password-does-not-meet-requirements":
      return "Choose a stronger password and try again.";
    case "auth/email-already-in-use":
    case "auth/account-exists-with-different-credential":
      return "Try signing in with the method you used to create your account.";
    case "auth/popup-blocked":
      return "Allow pop-ups for FirstReach, then try again.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Google sign-in was closed. You can try again.";
    case "auth/unauthorized-domain":
      return "Google sign-in is unavailable on this address.";
    case "auth/operation-not-allowed":
      return "This sign-in method is currently unavailable.";
    case "auth/network-request-failed":
      return "Check your connection and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a few minutes and try again.";
    default:
      return "Something went wrong. Try again.";
  }
}

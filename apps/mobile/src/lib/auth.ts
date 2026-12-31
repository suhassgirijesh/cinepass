import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { isSupabaseConfigured, supabase } from "./supabase";

type GoogleSignInModule = typeof import("@react-native-google-signin/google-signin");

let googleConfigured = false;

function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

function loadGoogleSignIn(): GoogleSignInModule | null {
  if (Platform.OS === "web" || isExpoGo()) return null;
  try {
    // Lazy-loaded so Expo Go (which does not bundle RNGoogleSignin) never crashes on launch.
    return require("@react-native-google-signin/google-signin") as GoogleSignInModule;
  } catch {
    return null;
  }
}

export function configureGoogleSignIn(): void {
  if (googleConfigured || Platform.OS === "web") return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!webClientId) return;

  const google = loadGoogleSignIn();
  if (!google) return;

  google.GoogleSignin.configure({
    webClientId,
    iosClientId: iosClientId || undefined,
    offlineAccess: false,
  });
  googleConfigured = true;
}

export async function signInWithGoogle(): Promise<{ cancelled?: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return { error: "Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY first." };
  }
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) {
    return { error: "Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in your .env file to enable native Google Sign-In." };
  }

  const google = loadGoogleSignIn();
  if (!google) {
    return {
      error: isExpoGo()
        ? "Native Google Sign-In requires a CinePass EAS build (Android APK or iOS TestFlight). On iPhone in Expo Go you can preview all screens and use Sign in with Apple."
        : "Google Sign-In is unavailable in this build.",
    };
  }

  try {
    configureGoogleSignIn();
    if (Platform.OS === "android") {
      await google.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const response = await google.GoogleSignin.signIn();
    const idToken = response.data?.idToken;
    if (!idToken) {
      return { cancelled: true };
    }
    const { error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken,
    });
    if (error) return { error: error.message };
    return {};
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === google.statusCodes.SIGN_IN_CANCELLED) {
      return { cancelled: true };
    }
    if (code === google.statusCodes.IN_PROGRESS) {
      return { cancelled: true };
    }
    if (code === google.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return { error: "Google Play Services is not available on this device." };
    }
    return { error: error instanceof Error ? error.message : "Could not sign in with Google." };
  }
}

export async function signInWithApple(): Promise<{ cancelled?: boolean; error?: string }> {
  if (Platform.OS !== "ios") {
    return { error: "Sign in with Apple is only available on iOS devices." };
  }
  if (!isSupabaseConfigured) {
    return { error: "Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY first." };
  }

  try {
    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce,
    );

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });

    if (!credential.identityToken) {
      return { error: "Apple did not return an identity token." };
    }

    const { error } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error) return { error: error.message };

    // Apple only provides the user's full name on the very first sign-in.
    if (credential.fullName?.givenName || credential.fullName?.familyName) {
      const fullName = [credential.fullName.givenName, credential.fullName.familyName]
        .filter(Boolean)
        .join(" ");
      if (fullName) {
        await supabase.auth.updateUser({ data: { full_name: fullName } });
      }
    }
    return {};
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === "ERR_REQUEST_CANCELED") {
      return { cancelled: true };
    }
    return { error: error instanceof Error ? error.message : "Could not sign in with Apple." };
  }
}

export async function signOutEverywhere(): Promise<void> {
  try {
    const google = loadGoogleSignIn();
    if (google && googleConfigured && Platform.OS !== "web") {
      await google.GoogleSignin.signOut();
    }
  } catch {
    // Best-effort Google sign-out.
  }
  await supabase.auth.signOut();
}

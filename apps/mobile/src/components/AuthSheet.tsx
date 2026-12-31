import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import { Clapperboard, X } from "lucide-react-native";
import { useAuth } from "../context/AuthContext";
import { signInWithApple, signInWithGoogle } from "../lib/auth";
import { COLORS, WEB_ORIGIN } from "../theme";

export function AuthSheet() {
  const { authSheetOpen, closeAuthSheet } = useAuth();
  const [loadingProvider, setLoadingProvider] = useState<"google" | "apple" | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleClose = () => {
    if (loadingProvider) return;
    setErrorMsg("");
    closeAuthSheet();
  };

  const handleGoogle = async () => {
    setErrorMsg("");
    setLoadingProvider("google");
    const result = await signInWithGoogle();
    setLoadingProvider(null);
    if (result.error) setErrorMsg(result.error);
  };

  const handleApple = async () => {
    setErrorMsg("");
    setLoadingProvider("apple");
    const result = await signInWithApple();
    setLoadingProvider(null);
    if (result.error) setErrorMsg(result.error);
  };

  return (
    <Modal
      visible={authSheetOpen}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={10}>
            <X size={20} color={COLORS.textMuted} />
          </Pressable>

          <View style={styles.brandRow}>
            <View style={styles.brandBox}>
              <Clapperboard size={18} color={COLORS.primarySoft} />
            </View>
            <Text style={styles.brandText}>
              CINE<Text style={styles.brandAccent}>PASS</Text>
            </Text>
          </View>

          <Text style={styles.title}>Get Started</Text>
          <Text style={styles.subtitle}>
            Sign in to reserve seats and keep your M-Tickets synced across web and mobile.
          </Text>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <View style={styles.buttons}>
            <Pressable
              onPress={handleGoogle}
              disabled={loadingProvider !== null}
              style={({ pressed }) => [
                styles.googleBtn,
                pressed && styles.pressed,
                loadingProvider !== null && styles.disabled,
              ]}
            >
              {loadingProvider === "google" ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.googleGlyph}>G</Text>
              )}
              <Text style={styles.googleText}>
                {loadingProvider === "google" ? "Connecting to Google…" : "Continue with Google"}
              </Text>
            </Pressable>

            {Platform.OS === "ios" ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={12}
                style={styles.appleBtn}
                onPress={handleApple}
              />
            ) : null}
          </View>

          <Text style={styles.footer}>
            By continuing, you agree to the CinePass{" "}
            <Text
              style={styles.footerLink}
              onPress={() => void WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/terms`)}
            >
              Terms &amp; Conditions
            </Text>{" "}
            and{" "}
            <Text
              style={styles.footerLink}
              onPress={() => void WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/privacy`)}
            >
              Privacy Policy
            </Text>
            .
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.82)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  sheet: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 24,
  },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    padding: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 18,
  },
  brandBox: {
    width: 34,
    height: 34,
    borderWidth: 1,
    borderColor: "rgba(255,23,54,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 3,
  },
  brandAccent: {
    color: COLORS.primaryNeon,
  },
  title: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 20,
  },
  errorBox: {
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: "#FCA5A5",
    fontSize: 12,
    lineHeight: 17,
  },
  buttons: {
    gap: 12,
  },
  googleBtn: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3F3F46",
    backgroundColor: COLORS.surfaceAlt,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleGlyph: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },
  googleText: {
    color: "#F4F4F5",
    fontSize: 15,
    fontWeight: "600",
  },
  appleBtn: {
    width: "100%",
    height: 48,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.55,
  },
  footer: {
    color: COLORS.textDim,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 22,
  },
  footerLink: {
    color: COLORS.textSecondary,
    textDecorationLine: "underline",
  },
});

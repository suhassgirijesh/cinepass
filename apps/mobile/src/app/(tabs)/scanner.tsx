import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { CheckCircle2, Clock, RefreshCw, ShieldCheck, XCircle } from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../lib/supabase";
import { NativeTicketScanner } from "../../components/NativeTicketScanner";
import { formatScheduleTime } from "../../lib/shared";
import { COLORS } from "../../theme";
import type { ScanResult } from "../../types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function ScannerScreen() {
  const {
    user,
    isAdmin,
    isScanner,
    canScan,
    scannerExpiresAt,
    scannerLabel,
    checkingScannerAccess,
    refreshScannerAccess,
  } = useAuth();
  const [scanInput, setScanInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [screenFocused, setScreenFocused] = useState(false);
  const inFlightRef = useRef(false);

  // Stop the camera whenever the user leaves the Scan tab so Android doesn't drop frames
  // across the rest of the app, and re-check temporary scanner permissions on focus.
  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      void refreshScannerAccess();
      return () => {
        setScreenFocused(false);
      };
    }, [refreshScannerAccess]),
  );

  const runScan = useCallback(async (rawCode: string) => {
    if (inFlightRef.current) return;
    const raw = rawCode.trim();
    let ticketToken = raw;
    try {
      if (raw.startsWith("http")) {
        const segments = new URL(raw).pathname.split("/").filter(Boolean);
        ticketToken = segments[segments.length - 1] || raw;
      }
    } catch {
      ticketToken = raw;
    }

    if (!UUID_REGEX.test(ticketToken)) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setScanResult({ status: "invalid" });
      return;
    }

    inFlightRef.current = true;
    setScanning(true);
    setScanResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("scan-ticket", {
        body: { ticketToken },
      });
      if (error) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        const message = error.message || "Could not verify ticket.";
        setScanResult({ status: "error", message });
        if (/expired|required|403/i.test(message)) {
          void refreshScannerAccess();
        }
      } else {
        const result = data as ScanResult;
        setScanResult(result);
        if (result.status === "valid") {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (result.status === "already_scanned") {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } else {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      }
    } finally {
      setScanInput("");
      setScanning(false);
      inFlightRef.current = false;
    }
  }, [refreshScannerAccess]);

  if (!user || !canScan) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <View style={styles.iconBox}>
          <ShieldCheck size={28} color={COLORS.primarySoft} />
        </View>
        <Text style={styles.restrictedTitle}>Scanner access required</Text>
        <Text style={styles.restrictedText}>
          Sign in with an admin account or a Google account with active temporary scanner permission.
        </Text>
        {user ? (
          <Pressable
            disabled={checkingScannerAccess}
            onPress={() => void refreshScannerAccess()}
            style={styles.retryBtn}
          >
            {checkingScannerAccess ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <RefreshCw size={15} color="#FFFFFF" />
            )}
            <Text style={styles.retryBtnText}>
              {checkingScannerAccess ? "Checking…" : "Check scanner access"}
            </Text>
          </Pressable>
        ) : null}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.kicker}>
          {isAdmin ? "ADMIN GATE ENTRY" : "TEMPORARY GATE SCANNER"}
        </Text>
        <Text style={styles.title}>Ticket Scanner</Text>

        {!isAdmin && isScanner ? (
          <View style={styles.tempBadge}>
            <Clock size={14} color={COLORS.amber} />
            <Text style={styles.tempBadgeText}>
              {scannerLabel ? `${scannerLabel} · ` : ""}
              {scannerExpiresAt
                ? `Active until ${formatScheduleTime(scannerExpiresAt, true)}`
                : "Temporary scanner access active"}
            </Text>
          </View>
        ) : null}

        <Text style={styles.subtitle}>
          Point the back camera at the customer’s M-Ticket QR code. Each QR covers all seats in the booking and scans once.
        </Text>

        <View style={styles.scannerSection}>
          {screenFocused ? (
            <NativeTicketScanner
              paused={cameraPaused || scanning}
              onScan={(value) => {
                setCameraPaused(true);
                void runScan(value);
              }}
            />
          ) : (
            <View style={styles.pausedPlaceholder}>
              <Text style={styles.pausedText}>Camera paused</Text>
            </View>
          )}

          <Pressable
            onPress={() => {
              setCameraPaused((prev) => !prev);
              if (cameraPaused) setScanResult(null);
            }}
            style={styles.toggleBtn}
          >
            <Text style={styles.toggleBtnText}>
              {cameraPaused ? "Scan next ticket" : "Pause camera"}
            </Text>
          </Pressable>
        </View>

        {scanning ? (
          <View style={styles.resultCard}>
            <ActivityIndicator size="small" color={COLORS.primaryNeon} />
            <Text style={styles.resultTitle}>Validating ticket…</Text>
          </View>
        ) : scanResult ? (
          <View
            style={[
              styles.resultCard,
              scanResult.status === "valid" && styles.resultValid,
              scanResult.status === "already_scanned" && styles.resultWarn,
              (scanResult.status === "invalid" ||
                scanResult.status === "not_confirmed" ||
                scanResult.status === "error") &&
                styles.resultError,
            ]}
          >
            {scanResult.status === "valid" ? (
              <CheckCircle2 size={32} color={COLORS.emerald} />
            ) : (
              <XCircle
                size={32}
                color={scanResult.status === "already_scanned" ? COLORS.amber : COLORS.primaryBright}
              />
            )}

            <Text style={styles.resultTitle}>
              {scanResult.status === "valid"
                ? `Valid — Admit ${scanResult.member_count || 1}`
                : scanResult.status === "already_scanned"
                  ? "Already scanned"
                  : scanResult.status === "not_confirmed"
                    ? "Booking not confirmed"
                    : scanResult.status === "error"
                      ? "Scan failed"
                      : "Invalid ticket code"}
            </Text>

            {scanResult.movie_title ? (
              <Text style={styles.resultDetail}>
                {scanResult.movie_title} · {scanResult.show_date} · {scanResult.show_time}
              </Text>
            ) : null}
            {scanResult.seat ? (
              <Text style={styles.resultSeats}>Seats: {scanResult.seat}</Text>
            ) : null}
            {scanResult.customer_name ? (
              <Text style={styles.resultDetail}>Attendee: {scanResult.customer_name}</Text>
            ) : null}
            {scanResult.status === "already_scanned" && scanResult.scanned_at ? (
              <Text style={styles.resultDetail}>
                Scanned at {formatScheduleTime(scanResult.scanned_at, true)}
              </Text>
            ) : null}
            {scanResult.message ? (
              <Text style={styles.resultDetail}>{scanResult.message}</Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.manualCard}>
          <Text style={styles.manualLabel}>Manual token entry</Text>
          <View style={styles.manualRow}>
            <TextInput
              value={scanInput}
              onChangeText={setScanInput}
              placeholder="Paste ticket UUID"
              placeholderTextColor={COLORS.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <Pressable
              disabled={scanning || !scanInput.trim()}
              onPress={() => void runScan(scanInput)}
              style={[
                styles.checkBtn,
                (scanning || !scanInput.trim()) && styles.disabled,
              ]}
            >
              <Text style={styles.checkBtnText}>Verify</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  centerScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    gap: 10,
  },
  iconBox: {
    width: 58,
    height: 58,
    borderRadius: 16,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  restrictedTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  restrictedText: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: "center",
    maxWidth: 290,
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 14,
  },
  kicker: {
    color: COLORS.primaryNeon,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "900",
  },
  tempBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  tempBadgeText: {
    color: "#FDE68A",
    fontSize: 12,
    fontWeight: "600",
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  scannerSection: {
    gap: 12,
    alignItems: "center",
    marginTop: 6,
  },
  pausedPlaceholder: {
    width: "100%",
    aspectRatio: 1,
    maxHeight: 360,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  pausedText: {
    color: COLORS.textDim,
    fontSize: 13,
  },
  toggleBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 12,
  },
  toggleBtnText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
  },
  resultCard: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    gap: 6,
  },
  resultValid: {
    backgroundColor: COLORS.emeraldBg,
    borderColor: COLORS.emeraldBorder,
  },
  resultWarn: {
    backgroundColor: COLORS.amberBg,
    borderColor: COLORS.amberBorder,
  },
  resultError: {
    backgroundColor: COLORS.roseBg,
    borderColor: COLORS.roseBorder,
  },
  resultTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center",
  },
  resultSeats: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
  },
  resultDetail: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: "center",
  },
  manualCard: {
    marginTop: 6,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 10,
  },
  manualLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  manualRow: {
    flexDirection: "row",
    gap: 10,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 12,
    color: COLORS.text,
    fontSize: 13,
  },
  checkBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  disabled: {
    opacity: 0.45,
  },
});

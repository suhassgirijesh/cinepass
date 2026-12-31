import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { Image } from "expo-image";
import {
  ExternalLink,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from "lucide-react-native";
import { router } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../lib/supabase";
import { clearCachedTickets } from "../../lib/ticketCache";
import { clearPendingCheckout } from "../../lib/pendingCheckout";
import { formatScheduleTime } from "../../lib/shared";
import { STRIEVE_GRID_LOGO } from "../../data/movieEditorial";
import { COLORS, SUPPORT_CONTACTS, SUPPORT_EMAIL, WEB_ORIGIN } from "../../theme";

export default function AccountScreen() {
  const {
    user,
    isAdmin,
    isScanner,
    canScan,
    scannerExpiresAt,
    checkingScannerAccess,
    refreshScannerAccess,
    openAuthSheet,
    signOut,
  } = useAuth();
  const [deleting, setDeleting] = useState(false);

  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Moviegoer";

  const handleDeleteAccount = () => {
    if (!user || deleting) return;
    Alert.alert(
      "Delete account?",
      "This permanently deletes your CinePass login and removes pending holds. Past confirmed box-office records are anonymized. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete permanently",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              const { data, error } = await supabase.functions.invoke("delete-account", {
                body: {},
              });
              if (error || !data?.deleted) {
                Alert.alert(
                  "Could not delete account",
                  data?.error || error?.message || "Please try again or contact CinePass support.",
                );
                return;
              }
              await clearCachedTickets(user.id);
              await clearPendingCheckout();
              await signOut();
              Alert.alert("Account deleted", "Your CinePass account has been removed.");
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>ACCOUNT</Text>
        <Text style={styles.title}>Profile & Support</Text>

        {user ? (
          <View style={styles.card}>
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <UserIcon size={24} color={COLORS.primarySoft} />
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.name}>{displayName}</Text>
                <Text style={styles.email} numberOfLines={1}>
                  {user.email}
                </Text>
                {isAdmin ? (
                  <View style={styles.adminPill}>
                    <ShieldCheck size={12} color={COLORS.emerald} />
                    <Text style={styles.adminPillText}>Admin access</Text>
                  </View>
                ) : isScanner ? (
                  <View style={styles.scannerPill}>
                    <ScanLine size={12} color={COLORS.amber} />
                    <Text style={styles.scannerPillText}>
                      {scannerExpiresAt
                        ? `Scanner · until ${formatScheduleTime(scannerExpiresAt, true)}`
                        : "Temporary scanner access"}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {canScan ? (
              <Pressable
                onPress={() => router.push("/scanner")}
                style={styles.rowBtn}
              >
                <ScanLine size={16} color={COLORS.emerald} />
                <Text style={styles.rowBtnText}>Open Ticket Scanner</Text>
              </Pressable>
            ) : (
              <Pressable
                disabled={checkingScannerAccess}
                onPress={() => void refreshScannerAccess()}
                style={styles.rowBtn}
              >
                {checkingScannerAccess ? (
                  <ActivityIndicator size="small" color={COLORS.textSecondary} />
                ) : (
                  <RefreshCw size={16} color={COLORS.textSecondary} />
                )}
                <Text style={styles.rowBtnText}>
                  {checkingScannerAccess ? "Checking scanner access…" : "Refresh Scanner Access"}
                </Text>
              </Pressable>
            )}

            {isAdmin ? (
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/admin`)}
                style={styles.rowBtn}
              >
                <ExternalLink size={16} color={COLORS.primarySoft} />
                <Text style={styles.rowBtnText}>Open Full Web Admin Dashboard</Text>
              </Pressable>
            ) : null}

            <Pressable onPress={() => void signOut()} style={styles.rowBtn}>
              <LogOut size={16} color={COLORS.textSecondary} />
              <Text style={styles.rowBtnText}>Sign Out</Text>
            </Pressable>

            <Pressable
              disabled={deleting}
              onPress={handleDeleteAccount}
              style={[styles.rowBtn, styles.deleteBtn]}
            >
              {deleting ? (
                <ActivityIndicator size="small" color={COLORS.primaryBright} />
              ) : (
                <Trash2 size={16} color={COLORS.primaryBright} />
              )}
              <Text style={styles.deleteBtnText}>
                {deleting ? "Deleting account…" : "Delete Account"}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.guestTitle}>Not signed in</Text>
            <Text style={styles.guestSubtitle}>
              Sign in with Google or Apple to reserve seats and access your M-Tickets on every device.
            </Text>
            <Pressable onPress={openAuthSheet} style={styles.signInBtn}>
              <Text style={styles.signInBtnText}>Sign In</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contact CinePass Support</Text>
          <Pressable
            onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
            style={styles.contactCard}
          >
            <Mail size={18} color={COLORS.primaryNeon} />
            <View style={styles.contactInfo}>
              <Text style={styles.contactLabel}>EMAIL</Text>
              <Text style={styles.contactValue}>{SUPPORT_EMAIL}</Text>
            </View>
          </Pressable>

          {SUPPORT_CONTACTS.map((contact) => (
            <Pressable
              key={contact.phone}
              onPress={() => void Linking.openURL(`tel:${contact.phone}`)}
              style={styles.contactCard}
            >
              <Phone size={18} color={COLORS.primaryNeon} />
              <View style={styles.contactInfo}>
                <Text style={styles.contactLabel}>{contact.name.toUpperCase()}</Text>
                <Text style={styles.contactValue}>{contact.displayPhone}</Text>
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Legal</Text>
          <Pressable
            onPress={() => void WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/privacy`)}
            style={styles.contactCard}
          >
            <ExternalLink size={16} color={COLORS.textSecondary} />
            <View style={styles.contactInfo}>
              <Text style={styles.contactValue}>Privacy Policy</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => void WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/terms`)}
            style={styles.contactCard}
          >
            <ExternalLink size={16} color={COLORS.textSecondary} />
            <View style={styles.contactInfo}>
              <Text style={styles.contactValue}>Terms &amp; Conditions</Text>
            </View>
          </Pressable>
        </View>

        <View style={styles.brandFooter}>
          <Text style={styles.brandFooterLabel}>A STRIEVE GRID PRODUCT</Text>
          <Image
            source={STRIEVE_GRID_LOGO}
            style={styles.logo}
            contentFit="contain"
            cachePolicy="memory-disk"
            allowDownscaling
          />
          <Text style={styles.credit}>CREATED BY EDITH</Text>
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
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 16,
  },
  kicker: {
    color: COLORS.primaryNeon,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
  },
  title: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: "900",
    marginBottom: 4,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 18,
    gap: 12,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 6,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "800",
  },
  email: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  adminPill: {
    marginTop: 4,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.emeraldBg,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
  },
  adminPillText: {
    color: COLORS.emerald,
    fontSize: 11,
    fontWeight: "700",
  },
  scannerPill: {
    marginTop: 4,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  scannerPillText: {
    color: "#FDE68A",
    fontSize: 11,
    fontWeight: "700",
  },
  rowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  deleteBtn: {
    backgroundColor: COLORS.roseBg,
    borderColor: COLORS.roseBorder,
  },
  deleteBtnText: {
    color: "#FCA5A5",
    fontSize: 14,
    fontWeight: "700",
  },
  guestTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "800",
  },
  guestSubtitle: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  signInBtn: {
    marginTop: 4,
    alignSelf: "flex-start",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  signInBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  section: {
    marginTop: 8,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 2,
  },
  contactCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  contactInfo: {
    flex: 1,
    gap: 2,
  },
  contactLabel: {
    color: COLORS.textDim,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  contactValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "700",
  },
  brandFooter: {
    marginTop: 22,
    alignItems: "center",
    gap: 10,
  },
  brandFooterLabel: {
    color: COLORS.textDim,
    fontSize: 10,
    letterSpacing: 2,
  },
  logo: {
    width: 96,
    height: 32,
  },
  credit: {
    color: COLORS.textDim,
    fontSize: 10,
    letterSpacing: 2,
  },
});

import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import { CheckSquare, ShieldCheck, Square, Ticket, X } from "lucide-react-native";
import { supabase } from "../lib/supabase";
import { savePendingCheckout } from "../lib/pendingCheckout";
import { COLORS } from "../theme";

export interface BookingSummary {
  movieTitle: string;
  theaterName: string;
  date: string;
  dateLabel: string;
  time: string;
  showId: string;
  seats: string[];
  baseAmount: number;
  customerName: string;
}

interface PaymentSheetProps {
  visible: boolean;
  onClose: () => void;
  bookingSummary: BookingSummary | null;
  onCheckoutLaunched: (bookingId: string) => void;
}

export function PaymentSheet({
  visible,
  onClose,
  bookingSummary,
  onCheckoutLaunched,
}: PaymentSheetProps) {
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!bookingSummary) return null;

  const handleClose = () => {
    if (loading) return;
    setTermsAccepted(false);
    setShowTerms(false);
    onClose();
  };

  const startCheckout = async () => {
    if (!termsAccepted) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-booking", {
        body: {
          movieTitle: bookingSummary.movieTitle,
          theaterName: bookingSummary.theaterName,
          showDate: bookingSummary.date,
          showTime: bookingSummary.time,
          showId: bookingSummary.showId,
          seats: bookingSummary.seats,
          customerName: bookingSummary.customerName,
        },
      });

      if (error || !data?.shortUrl || !data?.bookingId) {
        Alert.alert(
          "Checkout unavailable",
          data?.error || error?.message || "Could not start a secure checkout.",
        );
        setLoading(false);
        return;
      }

      await savePendingCheckout(data.bookingId);
      setTermsAccepted(false);
      setShowTerms(false);
      setLoading(false);
      onCheckoutLaunched(data.bookingId);

      // Uses the existing Razorpay Payment Link checkout (keeps live webhook + verification untouched).
      // Universal Links / App Links return /bookings?booking_id=... back into the app automatically.
      await WebBrowser.openBrowserAsync(data.shortUrl, {
        controlsColor: COLORS.primaryNeon,
        toolbarColor: COLORS.bg,
      });
    } catch (err) {
      setLoading(false);
      Alert.alert(
        "Checkout error",
        err instanceof Error ? err.message : "Could not open payment checkout.",
      );
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ticket size={18} color={COLORS.primary} />
              <Text style={styles.headerTitle}>Confirm Booking</Text>
            </View>
            <Pressable onPress={handleClose} disabled={loading} hitSlop={10}>
              <X size={20} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.summaryRow}>
              <Text style={styles.label}>Movie</Text>
              <Text style={styles.value}>{bookingSummary.movieTitle}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.label}>Venue</Text>
              <Text style={[styles.value, styles.valueRight]}>{bookingSummary.theaterName}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.label}>Showtime</Text>
              <Text style={styles.value}>
                {bookingSummary.dateLabel} • {bookingSummary.time}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.label}>Seats ({bookingSummary.seats.length})</Text>
              <Text style={[styles.value, styles.accentText]}>
                {bookingSummary.seats.join(", ")}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.label}>Attendee</Text>
              <Text style={styles.value}>{bookingSummary.customerName}</Text>
            </View>

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Payable</Text>
              <Text style={styles.totalValue}>₹{bookingSummary.baseAmount}</Text>
            </View>

            <View style={styles.termsCard}>
              <Pressable
                onPress={() => setTermsAccepted((prev) => !prev)}
                style={styles.checkboxRow}
              >
                {termsAccepted ? (
                  <CheckSquare size={20} color={COLORS.primary} />
                ) : (
                  <Square size={20} color={COLORS.textMuted} />
                )}
                <Text style={styles.checkboxLabel}>
                  I have read and agree to the booking terms and refund policy.
                </Text>
              </Pressable>

              <Pressable onPress={() => setShowTerms((prev) => !prev)} style={styles.termsToggle}>
                <Text style={styles.termsToggleText}>
                  {showTerms ? "Hide terms and conditions" : "Read terms and conditions"}
                </Text>
              </Pressable>

              {showTerms ? (
                <View style={styles.termsList}>
                  <Text style={styles.termItem}>
                    • Tickets are non-refundable for customer cancellations, incorrect selections, late arrival, or no-shows, except where required by law or announced by the organiser.
                  </Text>
                  <Text style={styles.termItem}>
                    • Your M-Ticket QR code is valid for one entry only (covering all seats in this booking).
                  </Text>
                  <Text style={styles.termItem}>
                    • Bookings confirm only after payment verification. Keep your Razorpay payment reference if money is deducted without a ticket.
                  </Text>
                </View>
              ) : null}
            </View>
          </ScrollView>

          <Pressable
            onPress={startCheckout}
            disabled={loading || !termsAccepted}
            style={({ pressed }) => [
              styles.payBtn,
              (!termsAccepted || loading) && styles.payBtnDisabled,
              pressed && termsAccepted && !loading && styles.pressed,
            ]}
          >
            {loading ? (
              <>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.payBtnText}>Securing seats…</Text>
              </>
            ) : (
              <>
                <ShieldCheck size={18} color="#FFFFFF" />
                <Text style={styles.payBtnText}>Continue to secure payment</Text>
              </>
            )}
          </Pressable>

          <Text style={styles.holdNote}>
            Your seats are held for 25 minutes after checkout starts.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.82)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 20,
    paddingBottom: 28,
    maxHeight: "88%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "800",
  },
  body: {
    marginVertical: 16,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  label: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  value: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
  },
  valueRight: {
    textAlign: "right",
  },
  accentText: {
    color: COLORS.primaryBright,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 14,
    marginTop: 4,
    marginBottom: 18,
  },
  totalLabel: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
  },
  totalValue: {
    color: COLORS.primaryBright,
    fontSize: 20,
    fontWeight: "900",
  },
  termsCard: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  checkboxLabel: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  termsToggle: {
    marginTop: 10,
    marginLeft: 30,
  },
  termsToggleText: {
    color: COLORS.primarySoft,
    fontSize: 12,
    textDecorationLine: "underline",
  },
  termsList: {
    marginTop: 10,
    marginLeft: 30,
    gap: 6,
  },
  termItem: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  payBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  payBtnDisabled: {
    opacity: 0.45,
  },
  payBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.85,
  },
  holdNote: {
    color: COLORS.textDim,
    fontSize: 11,
    textAlign: "center",
    marginTop: 10,
  },
});

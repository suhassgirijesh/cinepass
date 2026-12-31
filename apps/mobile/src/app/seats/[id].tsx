import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import { getPendingCheckout } from "../../lib/pendingCheckout";
import { formatScheduleTime, formatShowDateLong, showBookingStatus, sortSeats } from "../../lib/shared";
import { SeatGrid } from "../../components/SeatGrid";
import { PaymentSheet } from "../../components/PaymentSheet";
import { COLORS, TOTAL_AUDITORIUM_SEATS } from "../../theme";
import type { BookedSeatRow, ShowRow } from "../../types";

export default function SeatSelectionScreen() {
  const params = useLocalSearchParams<{
    showId?: string;
    movieTitle?: string;
    theaterName?: string;
    date?: string;
    time?: string;
    bookingOpensAt?: string;
    bookingClosesAt?: string;
  }>();

  const { user, openAuthSheet, lastCheckoutEvent } = useAuth();
  const movieTitle = String(params.movieTitle || "");
  const theaterName = String(params.theaterName || "");
  const date = String(params.date || "");
  const time = String(params.time || "");
  const showId = String(params.showId || "");
  const dateLabel = formatShowDateLong(date) || date;

  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const selectedSeatsRef = useRef<string[]>([]);
  selectedSeatsRef.current = selectedSeats;
  const [bookedSeats, setBookedSeats] = useState<string[]>([]);
  const bookedSeatsRef = useRef<string[]>([]);
  bookedSeatsRef.current = bookedSeats;
  const [availabilityStatus, setAvailabilityStatus] = useState<"loading" | "ready" | "error">("loading");
  const [pricePaise, setPricePaise] = useState(0);
  const [customerName, setCustomerName] = useState(
    (user?.user_metadata?.full_name as string | undefined) || "",
  );
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [hasPendingCheckout, setHasPendingCheckout] = useState(false);
  const [currentShow, setCurrentShow] = useState<Pick<ShowRow, "id" | "is_active" | "booking_opens_at" | "booking_closes_at"> | null>(null);
  const [scheduleMissing, setScheduleMissing] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());

  useEffect(() => {
    if (user?.user_metadata?.full_name && !customerName) {
      setCustomerName(String(user.user_metadata.full_name));
    }
  }, [user, customerName]);

  useEffect(() => {
    if (!showId) return undefined;
    let active = true;

    const fetchShow = async () => {
      const { data, error } = await supabase
        .from("shows")
        .select("id,is_active,booking_opens_at,booking_closes_at")
        .eq("id", showId)
        .maybeSingle();
      if (!active) return;
      if (error || !data) setScheduleMissing(true);
      else {
        setScheduleMissing(false);
        setCurrentShow(data);
      }
    };
    void fetchShow();

    const channel = supabase
      .channel(`mobile-seat-show-${showId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shows", filter: `id=eq.${showId}` },
        (payload) => {
          if (!active) return;
          if (payload.eventType === "DELETE") setScheduleMissing(true);
          else if (payload.new) {
            setScheduleMissing(false);
            setCurrentShow(payload.new as ShowRow);
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [showId]);

  const activeOpensAt = currentShow?.booking_opens_at || params.bookingOpensAt || "";
  const activeClosesAt = currentShow?.booking_closes_at || params.bookingClosesAt || "";
  useEffect(() => {
    if (!activeOpensAt && !activeClosesAt) return undefined;
    const clock = setInterval(() => setClockNow(Date.now()), 15000);
    return () => clearInterval(clock);
  }, [activeOpensAt, activeClosesAt]);

  useEffect(() => {
    let active = true;
    const fetchPrice = async () => {
      const { data } = await supabase
        .from("ticket_pricing")
        .select("price_paise")
        .eq("singleton", true)
        .maybeSingle();
      if (active && data && Number.isSafeInteger(Number(data.price_paise))) {
        setPricePaise(Number(data.price_paise));
      }
    };
    void fetchPrice();

    const priceChannel = supabase
      .channel("mobile-seat-ticket-price")
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_pricing" }, (payload) => {
        const nextPaise = Number((payload.new as { price_paise?: number } | undefined)?.price_paise);
        if (active && Number.isSafeInteger(nextPaise)) {
          setPricePaise(nextPaise);
        }
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(priceChannel);
    };
  }, []);

  const fetchBookedSeats = useCallback(async () => {
    if (!movieTitle || !theaterName || !date || !time) return;
    try {
      const { data, error } = await supabase.rpc("get_show_booked_seats", {
        p_movie_title: movieTitle,
        p_theater_name: theaterName,
        p_show_date: date,
        p_show_time: time,
      });
      if (error || !data) {
        setAvailabilityStatus("error");
        setSelectedSeats([]);
        return;
      }
      const nowMs = Date.now();
      const occupied = (data as BookedSeatRow[])
        .filter(
          (row) =>
            !row.reservation_expires_at ||
            new Date(row.reservation_expires_at).getTime() > nowMs,
        )
        .map((row) => row.seat);
      setBookedSeats(occupied);
      setSelectedSeats((prev) => prev.filter((seat) => !occupied.includes(seat)));
      setAvailabilityStatus("ready");
    } catch {
      setAvailabilityStatus("error");
      setSelectedSeats([]);
    }
  }, [movieTitle, theaterName, date, time]);

  useEffect(() => {
    void fetchBookedSeats();
    const interval = setInterval(() => void fetchBookedSeats(), 15000);
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void fetchBookedSeats();
        void getPendingCheckout().then((pending) => setHasPendingCheckout(Boolean(pending)));
      }
    });
    void getPendingCheckout().then((pending) => setHasPendingCheckout(Boolean(pending)));

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [fetchBookedSeats]);

  useEffect(() => {
    if (!lastCheckoutEvent) return;
    if (lastCheckoutEvent.status === "released") {
      setHasPendingCheckout(false);
      void fetchBookedSeats();
    } else if (lastCheckoutEvent.status === "paid") {
      router.replace("/bookings");
    }
  }, [lastCheckoutEvent, fetchBookedSeats]);

  const activeShow =
    currentShow ||
    (showId
      ? {
          id: showId,
          is_active: !scheduleMissing,
          booking_opens_at: params.bookingOpensAt || null,
          booking_closes_at: params.bookingClosesAt || null,
        }
      : null);

  const bookingStatus = showBookingStatus(activeShow, clockNow);
  const canBook = Boolean(showId) && bookingStatus === "open";
  const canSelectSeats = canBook && pricePaise > 0 && availabilityStatus === "ready";
  const effectivePrice = pricePaise / 100;
  const baseAmount = Number((selectedSeats.length * effectivePrice).toFixed(2));
  const availableCount = Math.max(0, TOTAL_AUDITORIUM_SEATS - bookedSeats.length);

  const toggleSeat = useCallback(
    (seatId: string) => {
      if (!canSelectSeats || bookedSeatsRef.current.includes(seatId)) return;
      const current = selectedSeatsRef.current;
      if (current.includes(seatId)) {
        setSelectedSeats((prev) => prev.filter((item) => item !== seatId));
        return;
      }
      if (current.length >= 10) {
        Alert.alert("Limit reached", "You can book up to 10 seats per checkout.");
        return;
      }
      setSelectedSeats((prev) => (prev.includes(seatId) ? prev : [...prev, seatId]));
    },
    [canSelectSeats],
  );

  const handleProceed = () => {
    if (!canBook) {
      Alert.alert("Booking unavailable", "This show is not currently open for booking.");
      return;
    }
    if (!user) {
      openAuthSheet();
      return;
    }
    if (!customerName.trim() || selectedSeats.length === 0) {
      Alert.alert("Missing details", "Enter your full name and select at least one seat.");
      return;
    }
    setPaymentOpen(true);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <Stack.Screen options={{ title: movieTitle || "Select Seats" }} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={90}
      >
        <View style={styles.showBar}>
          <View style={styles.showBarText}>
            <Text style={styles.venueTitle} numberOfLines={1}>
              {theaterName}
            </Text>
            <Text style={styles.showMeta}>
              {dateLabel} • {time}
            </Text>
          </View>
          <View style={styles.chips}>
            <View style={styles.leftChip}>
              <Text style={styles.leftChipText}>
                {availabilityStatus === "ready" ? availableCount : "—"} / {TOTAL_AUDITORIUM_SEATS}
              </Text>
            </View>
            <View style={styles.priceChip}>
              <Text style={styles.priceChipText}>
                {pricePaise > 0 ? `₹${effectivePrice}` : "…"}
              </Text>
            </View>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {hasPendingCheckout ? (
            <View style={styles.amberBanner}>
              <Text style={styles.amberText}>
                Checking your previous checkout. Unpaid holds are cancelled and released automatically.
              </Text>
            </View>
          ) : null}

          {!canBook ? (
            <View style={styles.amberBanner}>
              <Text style={styles.amberText}>
                {bookingStatus === "upcoming"
                  ? `Bookings open ${formatScheduleTime(activeShow?.booking_opens_at, true)}.`
                  : bookingStatus === "inactive"
                    ? "This show is no longer available for booking."
                    : "Bookings for this show are closed."}
              </Text>
            </View>
          ) : null}

          {availabilityStatus === "error" ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>
                Couldn’t verify seat availability. Booking is paused while we reconnect.
              </Text>
            </View>
          ) : null}

          {availabilityStatus === "loading" ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={COLORS.primaryNeon} />
              <Text style={styles.loadingText}>Checking live seat availability…</Text>
            </View>
          ) : (
            <SeatGrid
              bookedSeats={bookedSeats}
              selectedSeats={selectedSeats}
              disabled={!canSelectSeats}
              onToggleSeat={toggleSeat}
            />
          )}
        </ScrollView>

        {selectedSeats.length > 0 && canBook ? (
          <View style={styles.checkoutBar}>
            <TextInput
              value={customerName}
              onChangeText={setCustomerName}
              placeholder="Your Full Name"
              placeholderTextColor={COLORS.textDim}
              style={styles.nameInput}
            />
            <View style={styles.checkoutRow}>
              <View style={styles.checkoutSummary}>
                <Text style={styles.selectedSeatsText} numberOfLines={1}>
                  Seats: {sortSeats(selectedSeats).join(", ")}
                </Text>
                <Text style={styles.totalText}>Total: ₹{baseAmount}</Text>
              </View>
              <Pressable onPress={handleProceed} style={styles.proceedBtn}>
                <Text style={styles.proceedBtnText}>
                  {user ? "Proceed to Pay" : "Sign in & Pay"}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <PaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        bookingSummary={
          showId
            ? {
                movieTitle,
                theaterName,
                date,
                dateLabel,
                time,
                showId,
                seats: sortSeats(selectedSeats),
                baseAmount,
                customerName: customerName.trim(),
              }
            : null
        }
        onCheckoutLaunched={(bookingId) => {
          setPaymentOpen(false);
          setHasPendingCheckout(true);
          router.replace({ pathname: "/bookings", params: { booking_id: bookingId } });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: {
    flex: 1,
  },
  showBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.bgElevated,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  showBarText: {
    flex: 1,
    gap: 2,
  },
  venueTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },
  showMeta: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  chips: {
    flexDirection: "row",
    gap: 6,
  },
  leftChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: COLORS.emeraldBg,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
  },
  leftChipText: {
    color: COLORS.emerald,
    fontSize: 11,
    fontWeight: "700",
  },
  priceChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
  },
  priceChipText: {
    color: COLORS.primaryBright,
    fontSize: 11,
    fontWeight: "700",
  },
  scrollContent: {
    paddingVertical: 22,
    paddingHorizontal: 10,
    gap: 16,
  },
  amberBanner: {
    marginHorizontal: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  amberText: {
    color: "#FDE68A",
    fontSize: 12,
    lineHeight: 17,
  },
  errorBanner: {
    marginHorizontal: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
  },
  errorText: {
    color: "#FCA5A5",
    fontSize: 12,
    lineHeight: 17,
  },
  loadingWrap: {
    paddingVertical: 72,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  checkoutBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderStrong,
    padding: 14,
    gap: 10,
  },
  nameInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 12,
    color: COLORS.text,
    fontSize: 14,
  },
  checkoutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  checkoutSummary: {
    flex: 1,
    gap: 2,
  },
  selectedSeatsText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  totalText: {
    color: COLORS.primaryBright,
    fontSize: 17,
    fontWeight: "900",
  },
  proceedBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 12,
  },
  proceedBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
});

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import QRCode from "react-native-qrcode-svg";
import {
  AlertCircle,
  Calendar,
  Clock,
  Lock,
  MapPin,
  Maximize2,
  QrCode,
  Ticket,
} from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import { getMovieEditorial } from "../../data/movieEditorial";
import { compareSeats } from "../../lib/shared";
import { clearPendingCheckout, getPendingCheckout } from "../../lib/pendingCheckout";
import { getCachedTickets, saveCachedTickets } from "../../lib/ticketCache";
import { TicketQrModal } from "../../components/TicketQrModal";
import { COLORS } from "../../theme";
import type { BookingRow, GroupedTicket } from "../../types";

const BOOKING_TICKET_COLUMNS =
  "booking_id,movie_title,theater_name,show_date,show_time,seat,price,customer_name,payment_id,payment_method,ticket_token,scanned_at";

function groupTickets(rows: BookingRow[], fallbackName: string): GroupedTicket[] {
  const map = new Map<string, GroupedTicket>();
  for (const row of rows) {
    let entry = map.get(row.booking_id);
    if (!entry) {
      entry = {
        id: row.booking_id,
        movieTitle: row.movie_title,
        theaterName: row.theater_name,
        date: row.show_date,
        time: row.show_time,
        ticketToken: row.ticket_token || null,
        seats: [],
        totalAmount: 0,
        customerName: row.customer_name || fallbackName,
        paymentId: row.payment_id,
        paymentMethod: row.payment_method || "razorpay",
        allScanned: false,
      };
      map.set(row.booking_id, entry);
    }
    if (!entry.ticketToken && row.ticket_token) {
      entry.ticketToken = row.ticket_token;
    }
    entry.seats.push({
      label: row.seat,
      token: row.ticket_token,
      scannedAt: row.scanned_at,
    });
    entry.totalAmount += Number(row.price || 0);
  }

  return Array.from(map.values()).map((ticket) => {
    const sorted = [...ticket.seats].sort((a, b) => compareSeats(a.label, b.label));
    return {
      ...ticket,
      seats: sorted,
      allScanned: sorted.length > 0 && sorted.every((seat) => Boolean(seat.scannedAt)),
    };
  });
}

export default function MyBookingsScreen() {
  const { user, authReady, openAuthSheet, lastCheckoutEvent } = useAuth();
  const params = useLocalSearchParams<{ booking_id?: string }>();
  const [tickets, setTickets] = useState<GroupedTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [usingCache, setUsingCache] = useState(false);
  const [expandedTicket, setExpandedTicket] = useState<GroupedTicket | null>(null);
  const [paymentBookingId, setPaymentBookingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "pending" | "success" | "cancelled"; message: string } | null>(null);
  const lastVerifyRef = useRef<Map<string, number>>(new Map());
  const fetchingRef = useRef(false);

  useEffect(() => {
    const syncPending = async () => {
      const callbackId = typeof params.booking_id === "string" ? params.booking_id : null;
      const pending = await getPendingCheckout();
      const targetId = callbackId || pending?.bookingId || null;
      if (targetId) {
        setPaymentBookingId(targetId);
        setBanner({
          type: "pending",
          message: "Checking payment status. If it wasn’t completed, held seats are released automatically.",
        });
      }
    };
    void syncPending();
  }, [params.booking_id]);

  useEffect(() => {
    if (!lastCheckoutEvent || lastCheckoutEvent.bookingId !== paymentBookingId) return;
    if (lastCheckoutEvent.status === "released") {
      setBanner({
        type: "cancelled",
        message: "Payment wasn’t completed. Checkout was cancelled and your seats were released.",
      });
      setPaymentBookingId(null);
    } else {
      setBanner({
        type: "pending",
        message: "Razorpay reports payment completed. Your M-Ticket is being confirmed.",
      });
    }
  }, [lastCheckoutEvent, paymentBookingId]);

  const fetchTickets = useCallback(async (showSpinner = false) => {
    if (!user || !isSupabaseConfigured) {
      setTickets([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    if (showSpinner) setLoading(true);

    try {
      const recentCutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      const { data: pendingRows } = await supabase
        .from("bookings")
        .select("booking_id")
        .eq("user_id", user.id)
        .eq("status", "pending")
        .gte("created_at", recentCutoff)
        .order("created_at", { ascending: false })
        .limit(5);

      const pendingIds = [
        ...new Set(
          [paymentBookingId, ...(pendingRows || []).map((row) => row.booking_id)].filter(
            Boolean,
          ) as string[],
        ),
      ];

      const toVerify = pendingIds.filter(
        (id) => Date.now() - (lastVerifyRef.current.get(id) || 0) >= 25000,
      );
      const verificationResults = await Promise.all(
        toVerify.map(async (bookingId) => {
          lastVerifyRef.current.set(bookingId, Date.now());
          const { data, error } = await supabase.functions.invoke("verify-payment", {
            body: { bookingId },
          });
          return { bookingId, status: error ? null : (data?.status as string | undefined) };
        }),
      );

      const confirmedByCheck = verificationResults.find((res) => res.status === "confirmed");
      const releasedByCheck = verificationResults.find((res) =>
        ["released", "expired", "cancelled"].includes(res.status || ""),
      );

      const { data, error } = await supabase
        .from("bookings")
        .select(BOOKING_TICKET_COLUMNS)
        .eq("status", "confirmed")
        .order("created_at", { ascending: false });

      if (error || !data) {
        // Offline lobby fallback: show cached confirmed M-Tickets so QR codes remain accessible.
        const cached = await getCachedTickets(user.id);
        if (cached.length > 0) {
          setTickets(cached);
          setUsingCache(true);
        }
      } else {
        const grouped = groupTickets(data as BookingRow[], user.email || "Guest");
        setTickets(grouped);
        setUsingCache(false);
        void saveCachedTickets(user.id, grouped);

        const callbackConfirmed =
          paymentBookingId && data.some((row) => row.booking_id === paymentBookingId);
        if (confirmedByCheck || callbackConfirmed) {
          const confirmedId = confirmedByCheck?.bookingId || paymentBookingId;
          setBanner({ type: "success", message: "Payment confirmed. Your M-Ticket is ready." });
          if (confirmedId && paymentBookingId === confirmedId) {
            await clearPendingCheckout(confirmedId);
            setPaymentBookingId(null);
          }
        } else if (releasedByCheck && paymentBookingId === releasedByCheck.bookingId) {
          setBanner({
            type: "cancelled",
            message:
              releasedByCheck.status === "expired"
                ? "The payment link expired. Your held seats have been released."
                : "Checkout was cancelled. Your held seats have been released.",
          });
          await clearPendingCheckout(releasedByCheck.bookingId);
          setPaymentBookingId(null);
        }
      }
    } catch {
      const cached = await getCachedTickets(user.id);
      if (cached.length > 0) {
        setTickets(cached);
        setUsingCache(true);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      fetchingRef.current = false;
    }
  }, [user, paymentBookingId]);

  useEffect(() => {
    if (!authReady) return undefined;
    if (!user) {
      setTickets([]);
      setLoading(false);
      return undefined;
    }

    // Hydrate cached M-Tickets immediately for instant opening inside theatres.
    void getCachedTickets(user.id).then((cached) => {
      if (cached.length > 0) {
        setTickets((current) => (current.length === 0 ? cached : current));
      }
    });

    void fetchTickets(true);

    const channel = supabase
      .channel(`mobile-my-bookings-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings", filter: `user_id=eq.${user.id}` },
        () => void fetchTickets(false),
      )
      .subscribe();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") void fetchTickets(false);
    });

    return () => {
      appStateSub.remove();
      void supabase.removeChannel(channel);
    };
  }, [authReady, user, fetchTickets]);

  const activeExpanded = expandedTicket
    ? tickets.find((item) => item.id === expandedTicket.id) || expandedTicket
    : null;

  if (!authReady) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <ActivityIndicator size="large" color={COLORS.primaryNeon} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <View style={styles.lockIconBox}>
          <Lock size={28} color={COLORS.primarySoft} />
        </View>
        <Text style={styles.lockTitle}>Sign in to view your tickets</Text>
        <Text style={styles.lockSubtitle}>
          Your M-Tickets stay synced securely across CinePass web, iOS, and Android.
        </Text>
        <Pressable onPress={openAuthSheet} style={styles.signInBtn}>
          <Text style={styles.signInBtnText}>Sign In</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchTickets(false);
            }}
            tintColor={COLORS.primaryNeon}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTextWrap}>
            <View style={styles.titleRow}>
              <Ticket size={22} color={COLORS.primarySoft} />
              <Text style={styles.title}>My M-Tickets</Text>
            </View>
            <Text style={styles.subtitle} numberOfLines={1}>
              {user.email}
            </Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countText}>
              {tickets.length} {tickets.length === 1 ? "Booking" : "Bookings"}
            </Text>
          </View>
        </View>

        {usingCache ? (
          <View style={styles.cacheBanner}>
            <AlertCircle size={16} color={COLORS.amber} />
            <Text style={styles.cacheBannerText}>
              Offline mode: showing your last synced M-Tickets.
            </Text>
          </View>
        ) : null}

        {banner ? (
          <View
            style={[
              styles.banner,
              banner.type === "success" && styles.bannerSuccess,
              banner.type === "cancelled" && styles.bannerNeutral,
              banner.type === "pending" && styles.bannerPending,
            ]}
          >
            <AlertCircle
              size={18}
              color={
                banner.type === "success"
                  ? COLORS.emerald
                  : banner.type === "pending"
                    ? COLORS.amber
                    : COLORS.textMuted
              }
            />
            <Text style={styles.bannerText}>{banner.message}</Text>
          </View>
        ) : null}

        {loading && tickets.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.primaryNeon} />
          </View>
        ) : tickets.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No tickets booked yet.</Text>
            <Text style={styles.emptySubtitle}>
              Pick a showtime from Home to reserve seats and get your M-Ticket QR code.
            </Text>
          </View>
        ) : (
          <View style={styles.ticketList}>
            {tickets.map((ticket) => {
              const editorial = getMovieEditorial(ticket.movieTitle);
              return (
                <View key={ticket.id} style={styles.ticketCard}>
                  <View style={styles.ticketTopRow}>
                    {editorial.poster ? (
                      <Image source={editorial.poster} style={styles.thumb} contentFit="cover" />
                    ) : (
                      <View style={[styles.thumb, styles.thumbFallback]}>
                        <Text style={styles.thumbFallbackText}>{ticket.movieTitle}</Text>
                      </View>
                    )}

                    <View style={styles.ticketInfo}>
                      <Text style={styles.ticketStatus}>CONFIRMED M-TICKET</Text>
                      <Text style={styles.movieTitle}>{ticket.movieTitle}</Text>
                      <View style={styles.venueRow}>
                        <MapPin size={12} color={COLORS.primarySoft} />
                        <Text style={styles.venueText} numberOfLines={2}>
                          {ticket.theaterName}
                        </Text>
                      </View>
                      <Text style={styles.bookingIdText} numberOfLines={1}>
                        ID: {ticket.id}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaGrid}>
                    <View style={styles.metaCell}>
                      <View style={styles.metaLabelRow}>
                        <Calendar size={11} color={COLORS.textDim} />
                        <Text style={styles.metaLabel}>Date</Text>
                      </View>
                      <Text style={styles.metaValue}>{ticket.date}</Text>
                    </View>
                    <View style={styles.metaCell}>
                      <View style={styles.metaLabelRow}>
                        <Clock size={11} color={COLORS.textDim} />
                        <Text style={styles.metaLabel}>Showtime</Text>
                      </View>
                      <Text style={styles.metaValue}>{ticket.time}</Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>Seats ({ticket.seats.length})</Text>
                      <Text style={styles.seatsValue}>
                        {ticket.seats.map((seat) => seat.label).join(", ")}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    disabled={!ticket.ticketToken}
                    onPress={() => ticket.ticketToken && setExpandedTicket(ticket)}
                    style={({ pressed }) => [styles.qrStrip, pressed && styles.pressed]}
                  >
                    {ticket.ticketToken ? (
                      <QRCode value={ticket.ticketToken} size={82} backgroundColor="#FFFFFF" color="#09090B" />
                    ) : (
                      <QrCode size={42} color="#18181B" />
                    )}
                    <View style={styles.qrDetails}>
                      <View style={styles.admitPill}>
                        <Text style={styles.admitPillText}>
                          ADMITS {ticket.seats.length} {ticket.seats.length === 1 ? "MEMBER" : "MEMBERS"}
                        </Text>
                      </View>
                      <Text style={styles.qrSeats}>
                        Seats: {ticket.seats.map((seat) => seat.label).join(", ")}
                      </Text>
                      <Text style={styles.qrNote}>
                        {ticket.allScanned
                          ? "Checked in · Already scanned"
                          : "Tap to expand & boost brightness"}
                      </Text>
                    </View>
                    {ticket.ticketToken ? <Maximize2 size={18} color="#52525B" /> : null}
                  </Pressable>

                  <View style={styles.ticketFooter}>
                    <Text style={styles.attendeeText} numberOfLines={1}>
                      Attendee: <Text style={styles.attendeeStrong}>{ticket.customerName}</Text>
                    </Text>
                    <Text style={styles.paidText}>
                      {ticket.paymentMethod === "cash" ? "Cash" : "Online"} · ₹{ticket.totalAmount}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <TicketQrModal ticket={activeExpanded} onClose={() => setExpandedTicket(null)} />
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
    gap: 12,
  },
  lockIconBox: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  lockTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  lockSubtitle: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    maxWidth: 300,
  },
  signInBtn: {
    marginTop: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 12,
  },
  signInBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 18,
  },
  headerTextWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "900",
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  countBadge: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  countText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  cacheBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    marginBottom: 14,
  },
  cacheBannerText: {
    color: "#FDE68A",
    fontSize: 12,
    flex: 1,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  bannerSuccess: {
    backgroundColor: COLORS.emeraldBg,
    borderColor: COLORS.emeraldBorder,
  },
  bannerPending: {
    backgroundColor: COLORS.amberBg,
    borderColor: COLORS.amberBorder,
  },
  bannerNeutral: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
  },
  bannerText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  loadingWrap: {
    paddingVertical: 80,
    alignItems: "center",
  },
  emptyCard: {
    padding: 32,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: {
    color: COLORS.textSecondary,
    fontSize: 15,
    fontWeight: "700",
  },
  emptySubtitle: {
    color: COLORS.textDim,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  ticketList: {
    gap: 18,
  },
  ticketCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 16,
    gap: 14,
  },
  ticketTopRow: {
    flexDirection: "row",
    gap: 12,
  },
  thumb: {
    width: 70,
    height: 104,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
  },
  thumbFallback: {
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  thumbFallbackText: {
    color: COLORS.textDim,
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  ticketInfo: {
    flex: 1,
    justifyContent: "center",
    gap: 4,
  },
  ticketStatus: {
    color: COLORS.primarySoft,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  movieTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "900",
  },
  venueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  venueText: {
    color: COLORS.textMuted,
    fontSize: 12,
    flexShrink: 1,
  },
  bookingIdText: {
    color: COLORS.textDim,
    fontSize: 10,
    marginTop: 2,
  },
  metaGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaCell: {
    flex: 1,
    gap: 3,
  },
  metaLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaLabel: {
    color: COLORS.textDim,
    fontSize: 10,
  },
  metaValue: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  seatsValue: {
    color: COLORS.primarySoft,
    fontSize: 12,
    fontWeight: "800",
  },
  qrStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
  },
  qrDetails: {
    flex: 1,
    gap: 4,
  },
  admitPill: {
    alignSelf: "flex-start",
    backgroundColor: "#18181B",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  admitPillText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  qrSeats: {
    color: "#09090B",
    fontSize: 12,
    fontWeight: "800",
  },
  qrNote: {
    color: "#52525B",
    fontSize: 11,
  },
  ticketFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  attendeeText: {
    color: COLORS.textMuted,
    fontSize: 12,
    flex: 1,
  },
  attendeeStrong: {
    color: COLORS.textSecondary,
    fontWeight: "700",
  },
  paidText: {
    color: COLORS.emerald,
    fontSize: 12,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.85,
  },
});

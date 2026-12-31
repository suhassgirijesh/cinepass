import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { Calendar, Clock, MapPin, Play, Sparkles, Ticket } from "lucide-react-native";
import { supabase } from "../../lib/supabase";
import { getMovieEditorial } from "../../data/movieEditorial";
import {
  formatScheduleTime,
  formatShowDate,
  formatShowTime,
  showBookingStatus,
} from "../../lib/shared";
import { COLORS, TOTAL_AUDITORIUM_SEATS } from "../../theme";
import type { ShowRow } from "../../types";

export default function MovieDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const movieTitle = decodeURIComponent(id || "");
  const editorial = getMovieEditorial(movieTitle);

  const [selectedDate, setSelectedDate] = useState("");
  const [ticketPrice, setTicketPrice] = useState<number | null>(null);
  const [showSchedule, setShowSchedule] = useState<ShowRow[]>([]);
  const [showAvailability, setShowAvailability] = useState<Record<string, number>>({});
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());

  useEffect(() => {
    let active = true;
    const fetchSchedule = async () => {
      const { data, error } = await supabase
        .from("shows")
        .select("id,movie_title,theater_name,show_date,show_time,format,is_active,booking_opens_at,booking_closes_at")
        .eq("movie_title", movieTitle)
        .eq("is_active", true)
        .order("show_date")
        .order("show_time");
      if (!active) return;
      if (!error && data) setShowSchedule(data as ShowRow[]);
      setScheduleLoaded(true);
    };
    void fetchSchedule();

    const channel = supabase
      .channel(`mobile-movie-shows-${encodeURIComponent(movieTitle)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "shows" }, () => {
        void fetchSchedule();
      })
      .subscribe();

    const priceChannel = supabase
      .channel("mobile-movie-price")
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_pricing" }, (payload) => {
        const nextPaise = Number((payload.new as { price_paise?: number } | undefined)?.price_paise);
        if (active && Number.isSafeInteger(nextPaise)) {
          setTicketPrice(nextPaise / 100);
        }
      })
      .subscribe();

    const fetchPrice = async () => {
      const { data } = await supabase
        .from("ticket_pricing")
        .select("price_paise")
        .eq("singleton", true)
        .maybeSingle();
      if (active && data && Number.isSafeInteger(Number(data.price_paise))) {
        setTicketPrice(Number(data.price_paise) / 100);
      }
    };
    void fetchPrice();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
      void supabase.removeChannel(priceChannel);
    };
  }, [movieTitle]);

  // Only tick clockNow when at least one show has a booking open/close window.
  useEffect(() => {
    const hasWindow = showSchedule.some(
      (show) => Boolean(show.booking_opens_at || show.booking_closes_at),
    );
    if (!hasWindow) return undefined;
    const clock = setInterval(() => setClockNow(Date.now()), 15000);
    return () => clearInterval(clock);
  }, [showSchedule]);

  const showDates = useMemo(
    () => [...new Set(showSchedule.map((show) => show.show_date))].sort(),
    [showSchedule],
  );
  const effectiveDate = showDates.includes(selectedDate) ? selectedDate : showDates[0] || "";

  useEffect(() => {
    if (!scheduleLoaded || !effectiveDate) return undefined;
    let active = true;
    const showsForDate = showSchedule.filter((show) => show.show_date === effectiveDate);

    const refreshAvailability = async () => {
      try {
        const entries = await Promise.all(
          showsForDate.map(async (show) => {
            const { data, error } = await supabase.rpc("get_show_booked_seats", {
              p_movie_title: show.movie_title,
              p_theater_name: show.theater_name,
              p_show_date: show.show_date,
              p_show_time: show.show_time,
            });
            if (error) throw error;
            const count = new Set(((data || []) as { seat: string }[]).map((row) => row.seat)).size;
            return [show.id, count] as const;
          }),
        );
        if (active) setShowAvailability(Object.fromEntries(entries));
      } catch {
        // Keep previous counts on transient network issues.
      }
    };

    void refreshAvailability();
    const interval = setInterval(() => void refreshAvailability(), 45000);
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshAvailability();
    });

    return () => {
      active = false;
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [effectiveDate, scheduleLoaded, showSchedule]);

  const theaters = useMemo(() => {
    const names = [
      ...new Set(
        showSchedule
          .filter((show) => show.show_date === effectiveDate)
          .map((show) => show.theater_name),
      ),
    ];
    return names.map((name) => ({
      name,
      shows: showSchedule.filter(
        (show) => show.show_date === effectiveDate && show.theater_name === name,
      ),
    }));
  }, [showSchedule, effectiveDate]);

  const openShow = (show: ShowRow) => {
    if (showBookingStatus(show, clockNow) !== "open") return;
    router.push({
      pathname: "/seats/[id]",
      params: {
        id: encodeURIComponent(show.movie_title),
        showId: show.id,
        movieTitle: show.movie_title,
        theaterName: show.theater_name,
        date: show.show_date,
        time: show.show_time,
        bookingOpensAt: show.booking_opens_at || "",
        bookingClosesAt: show.booking_closes_at || "",
      },
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: movieTitle || "Movie" }} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {editorial.banner ? (
          <Image
            source={editorial.banner}
            style={styles.banner}
            contentFit="cover"
            cachePolicy="memory-disk"
            allowDownscaling
            priority="high"
          />
        ) : null}

        <View style={styles.heroBody}>
          <View style={styles.heroTopRow}>
            {editorial.poster ? (
              <Image
                source={editorial.poster}
                style={styles.poster}
                contentFit="cover"
                cachePolicy="memory-disk"
                allowDownscaling
                priority="high"
              />
            ) : null}

            <View style={styles.heroMetaCol}>
              <View style={styles.badge}>
                <Sparkles size={12} color={COLORS.primaryBright} />
                <Text style={styles.badgeText}>THEATRICAL</Text>
              </View>
              <Text style={styles.title}>{movieTitle}</Text>
              <View style={styles.pills}>
                <Text style={styles.pill}>2D</Text>
                {editorial.language ? <Text style={styles.pill}>{editorial.language}</Text> : null}
                {editorial.certificate ? (
                  <Text style={[styles.pill, styles.pillAccent]}>{editorial.certificate}</Text>
                ) : null}
              </View>
              {editorial.duration ? (
                <View style={styles.infoRow}>
                  <Clock size={14} color={COLORS.primary} />
                  <Text style={styles.infoText}>{editorial.duration}</Text>
                </View>
              ) : null}
              {showDates[0] ? (
                <View style={styles.infoRow}>
                  <Calendar size={14} color={COLORS.primary} />
                  <Text style={styles.infoText}>{formatShowDate(showDates[0])}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {editorial.synopsis ? <Text style={styles.synopsis}>{editorial.synopsis}</Text> : null}

          <View style={styles.ctaRow}>
            {editorial.trailerUrl ? (
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(editorial.trailerUrl!)}
                style={styles.trailerBtn}
              >
                <Play size={15} color={COLORS.primary} />
                <Text style={styles.trailerBtnText}>Watch Teaser</Text>
              </Pressable>
            ) : null}
            <View style={styles.priceChip}>
              <Ticket size={14} color={COLORS.primarySoft} />
              <Text style={styles.priceChipText}>
                {ticketPrice === null ? "Loading price…" : `₹${ticketPrice} / ticket`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Select Date & Showtime</Text>

          {!scheduleLoaded ? (
            <ActivityIndicator size="large" color={COLORS.primaryNeon} style={styles.loader} />
          ) : theaters.length === 0 ? (
            <Text style={styles.emptyText}>No showtimes are currently listed.</Text>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dateRow}
              >
                {showDates.map((date) => {
                  const active = effectiveDate === date;
                  return (
                    <Pressable
                      key={date}
                      onPress={() => setSelectedDate(date)}
                      style={[styles.datePill, active && styles.datePillActive]}
                    >
                      <Text style={[styles.datePillText, active && styles.datePillTextActive]}>
                        {formatShowDate(date)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.theaterList}>
                {theaters.map((theater) => (
                  <View key={theater.name} style={styles.theaterCard}>
                    <Text style={styles.theaterName}>{theater.name}</Text>
                    <Pressable
                      onPress={() =>
                        void Linking.openURL(
                          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(theater.name)}`,
                        )
                      }
                      style={styles.mapRow}
                    >
                      <MapPin size={14} color={COLORS.primary} />
                      <Text style={styles.mapText}>View on Google Maps</Text>
                    </Pressable>
                    <Text style={styles.mticketText}>
                      ● M-Ticket Available • {ticketPrice === null ? "Loading…" : `₹${ticketPrice}`}
                    </Text>

                    <View style={styles.showtimeWrap}>
                      {theater.shows.map((show) => {
                        const status = showBookingStatus(show, clockNow);
                        const occupied = showAvailability[show.id] || 0;
                        const soldOut = occupied >= TOTAL_AUDITORIUM_SEATS;
                        const fillingFast = occupied > TOTAL_AUDITORIUM_SEATS / 2;
                        const disabled = status !== "open" || soldOut;

                        return (
                          <Pressable
                            key={show.id}
                            disabled={disabled}
                            onPress={() => openShow(show)}
                            style={({ pressed }) => [
                              styles.showBtn,
                              soldOut && styles.showBtnSoldOut,
                              !soldOut && fillingFast && styles.showBtnFilling,
                              disabled && styles.showBtnDisabled,
                              pressed && !disabled && styles.pressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.showTime,
                                soldOut && styles.showTimeMuted,
                                !soldOut && fillingFast && styles.showTimeAmber,
                                !soldOut && !fillingFast && status === "open" && styles.showTimeOpen,
                              ]}
                            >
                              {formatShowTime(show.show_time)}
                            </Text>
                            <Text style={styles.showSub}>
                              {soldOut
                                ? "Sold out"
                                : status === "open"
                                  ? `${fillingFast ? "Filling fast · " : ""}${show.format || "2D"}`
                                  : status === "upcoming"
                                    ? `Opens ${formatScheduleTime(show.booking_opens_at, true)}`
                                    : "Closed"}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        {editorial.cast?.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cast</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peopleRow}>
              {editorial.cast.map((person, index) => (
                <View key={`${person.name}-${index}`} style={styles.personCard}>
                  <Image
                    source={person.image}
                    style={styles.avatar}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    allowDownscaling
                  />
                  <Text style={styles.personName} numberOfLines={1}>
                    {person.name}
                  </Text>
                  <Text style={styles.personRole}>{person.role}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {editorial.crew?.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Crew</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peopleRow}>
              {editorial.crew.map((member, index) => (
                <View key={`${member.name}-${index}`} style={styles.personCard}>
                  <Image
                    source={member.image}
                    style={styles.avatar}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    allowDownscaling
                  />
                  <Text style={styles.personName} numberOfLines={1}>
                    {member.name}
                  </Text>
                  <Text style={[styles.personRole, styles.crewRole]}>{member.role}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    paddingBottom: 40,
  },
  banner: {
    width: "100%",
    height: 185,
    backgroundColor: COLORS.surface,
  },
  heroBody: {
    padding: 18,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  heroTopRow: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-end",
  },
  poster: {
    width: 112,
    height: 168,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    backgroundColor: COLORS.surface,
  },
  heroMetaCol: {
    flex: 1,
    gap: 7,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
  },
  badgeText: {
    color: COLORS.primaryBright,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "900",
  },
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  pill: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: "700",
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pillAccent: {
    backgroundColor: COLORS.roseBg,
    borderColor: COLORS.roseBorder,
    color: COLORS.primaryBright,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  synopsis: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  trailerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  trailerBtnText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
  },
  priceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
  },
  priceChipText: {
    color: COLORS.primarySoft,
    fontSize: 13,
    fontWeight: "800",
  },
  section: {
    paddingHorizontal: 18,
    paddingTop: 24,
    gap: 14,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "900",
  },
  loader: {
    marginVertical: 24,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  dateRow: {
    gap: 8,
  },
  datePill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  datePillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  datePillText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  datePillTextActive: {
    color: "#FFFFFF",
  },
  theaterList: {
    gap: 14,
  },
  theaterCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    gap: 8,
  },
  theaterName: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "800",
  },
  mapRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  mapText: {
    color: COLORS.primarySoft,
    fontSize: 12,
    fontWeight: "600",
  },
  mticketText: {
    color: COLORS.emerald,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  showtimeWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  showBtn: {
    minWidth: 120,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(220,28,36,0.65)",
    backgroundColor: COLORS.bg,
    alignItems: "center",
    gap: 2,
  },
  showBtnFilling: {
    borderColor: COLORS.amberBorder,
    backgroundColor: COLORS.amberBg,
  },
  showBtnSoldOut: {
    borderColor: "#3F3F46",
    backgroundColor: COLORS.surfaceAlt,
  },
  showBtnDisabled: {
    opacity: 0.55,
  },
  showTime: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.textMuted,
  },
  showTimeOpen: {
    color: COLORS.emerald,
  },
  showTimeAmber: {
    color: COLORS.amber,
  },
  showTimeMuted: {
    color: COLORS.textDim,
  },
  showSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  peopleRow: {
    gap: 12,
  },
  personCard: {
    width: 100,
    alignItems: "center",
    gap: 6,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1.5,
    borderColor: COLORS.roseBorder,
    backgroundColor: COLORS.surface,
  },
  personName: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  personRole: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  crewRole: {
    color: COLORS.primarySoft,
  },
  pressed: {
    opacity: 0.82,
  },
});

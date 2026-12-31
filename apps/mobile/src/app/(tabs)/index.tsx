import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Dimensions,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image, type ImageProps } from "expo-image";
import {
  ArrowUpRight,
  CalendarDays,
  Clapperboard,
  Clock3,
  MapPin,
  Ticket,
} from "lucide-react-native";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import { getMovieEditorial } from "../../data/movieEditorial";
import { formatShowDateLong, formatShowTime } from "../../lib/shared";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../theme";
import type { ShowRow } from "../../types";

const SCREEN_WIDTH = Dimensions.get("window").width;
const POSTER_CARD_WIDTH = Math.min(SCREEN_WIDTH - 64, 260);
const POSTER_CARD_HEIGHT = Math.round(POSTER_CARD_WIDTH * 1.48);
const POSTER_GAP = 14;
const POSTER_STRIDE = POSTER_CARD_WIDTH + POSTER_GAP;

type PosterSource = NonNullable<ImageProps["source"]>;

const PosterCarousel = memo(function PosterCarousel({
  movieId,
  posters,
  onOpenMovie,
}: {
  movieId: string;
  posters: PosterSource[];
  onOpenMovie: () => void;
}) {
  const [activePoster, setActivePoster] = useState(0);

  const renderPoster = useCallback(
    ({ item, index }: { item: PosterSource; index: number }) => (
      <Pressable onPress={onOpenMovie} style={styles.posterCard}>
        <Image
          source={item}
          style={styles.posterImage}
          contentFit="cover"
          cachePolicy="memory-disk"
          allowDownscaling
          priority={index < 2 ? "high" : "low"}
          recyclingKey={`${movieId}-${index}`}
        />
      </Pressable>
    ),
    [movieId, onOpenMovie],
  );

  const keyExtractor = useCallback(
    (_item: PosterSource, index: number) => `${movieId}-poster-${index}`,
    [movieId],
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<PosterSource> | null | undefined, index: number) => ({
      length: POSTER_STRIDE,
      offset: POSTER_STRIDE * index,
      index,
    }),
    [],
  );

  return (
    <View style={styles.gallerySection}>
      <View style={styles.galleryHeader}>
        <Text style={styles.sectionKickerMuted}>POSTERS FROM THE FILM</Text>
        <Text style={styles.counterText}>
          <Text style={styles.counterAccent}>{String(activePoster + 1).padStart(2, "0")}</Text>
          {" / "}
          {String(posters.length).padStart(2, "0")}
        </Text>
      </View>

      <FlatList
        data={posters}
        keyExtractor={keyExtractor}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={POSTER_STRIDE}
        decelerationRate="fast"
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={5}
        removeClippedSubviews={Platform.OS === "android"}
        getItemLayout={getItemLayout}
        contentContainerStyle={styles.posterListContent}
        onMomentumScrollEnd={(event) => {
          const nextIdx = Math.round(event.nativeEvent.contentOffset.x / POSTER_STRIDE);
          setActivePoster(Math.max(0, Math.min(posters.length - 1, nextIdx)));
        }}
        renderItem={renderPoster}
      />
    </View>
  );
});

export default function HomeScreen() {
  const { user, openAuthSheet } = useAuth();
  const [showSchedule, setShowSchedule] = useState<Pick<ShowRow, "movie_title" | "theater_name" | "show_date" | "show_time">[]>([]);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const lastFetchedRef = useRef(0);

  const fetchSchedule = useCallback(async (force = false) => {
    if (!isSupabaseConfigured) {
      setLoadError("Configure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env.");
      setScheduleLoaded(true);
      setRefreshing(false);
      return;
    }
    const now = Date.now();
    if (!force && now - lastFetchedRef.current < 15000) return;
    lastFetchedRef.current = now;

    const { data, error } = await supabase
      .from("shows")
      .select("movie_title,theater_name,show_date,show_time")
      .eq("is_active", true)
      .order("show_date")
      .order("show_time");

    if (error) {
      setLoadError("Could not load the current show schedule.");
      setShowSchedule([]);
    } else {
      setLoadError("");
      setShowSchedule(data || []);
    }
    setScheduleLoaded(true);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void fetchSchedule(true);
    if (!isSupabaseConfigured) return undefined;

    const channel = supabase
      .channel("mobile-home-live-show-schedule")
      .on("postgres_changes", { event: "*", schema: "public", table: "shows" }, () => {
        void fetchSchedule(true);
      })
      .subscribe();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") void fetchSchedule(false);
    });

    return () => {
      appStateSub.remove();
      void supabase.removeChannel(channel);
    };
  }, [fetchSchedule]);

  const liveMovies = useMemo(() => {
    const titles = [...new Set(showSchedule.map((show) => show.movie_title))];
    return titles.map((title) => ({
      ...getMovieEditorial(title),
      id: encodeURIComponent(title),
      title,
    }));
  }, [showSchedule]);

  const featuredMovie = liveMovies[0];
  const posters = useMemo(() => {
    if (featuredMovie?.gallery?.length) return featuredMovie.gallery;
    if (featuredMovie?.poster) return [featuredMovie.poster];
    return [];
  }, [featuredMovie]);

  const featuredShows = useMemo(
    () => showSchedule.filter((show) => show.movie_title === featuredMovie?.title),
    [showSchedule, featuredMovie?.title],
  );
  const firstShow = featuredShows[0];
  const theaterName = firstShow?.theater_name;
  const theaterTimes = useMemo(
    () =>
      featuredShows
        .filter((show) => show.theater_name === theaterName && show.show_date === firstShow?.show_date)
        .map((show) => formatShowTime(show.show_time)),
    [featuredShows, theaterName, firstShow?.show_date],
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void fetchSchedule(true);
  }, [fetchSchedule]);

  const openFeaturedMovie = useCallback(() => {
    if (featuredMovie?.id) {
      router.push(`/movie/${featuredMovie.id}`);
    }
  }, [featuredMovie?.id]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandBox}>
            <Clapperboard size={16} color={COLORS.primarySoft} />
          </View>
          <Text style={styles.brandText}>
            CINE<Text style={styles.brandAccent}>PASS</Text>
          </Text>
        </View>

        <View style={styles.headerRight}>
          <View style={styles.cityPill}>
            <MapPin size={12} color={COLORS.primaryNeon} />
            <Text style={styles.cityText}>Bengaluru</Text>
          </View>
          {!user ? (
            <Pressable onPress={openAuthSheet} style={styles.signInBtn}>
              <Text style={styles.signInBtnText}>Sign In</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primaryNeon}
          />
        }
      >
        {!scheduleLoaded ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.primaryNeon} />
            <Text style={styles.loadingText}>Loading live showtimes…</Text>
          </View>
        ) : loadError ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>Setup needed</Text>
            <Text style={styles.noticeText}>{loadError}</Text>
          </View>
        ) : !featuredMovie ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>No active screenings</Text>
            <Text style={styles.noticeText}>Pull down to refresh when new showtimes are published.</Text>
          </View>
        ) : (
          <>
            {posters.length > 0 ? (
              <PosterCarousel
                movieId={featuredMovie.id}
                posters={posters}
                onOpenMovie={openFeaturedMovie}
              />
            ) : null}

            <View style={styles.heroContent}>
              <View style={styles.nowShowingRow}>
                <View style={styles.nowShowingBar} />
                <Text style={styles.nowShowingLabel}>NOW SHOWING · BENGALURU</Text>
              </View>

              <Text style={styles.heroTitle}>{featuredMovie.title}</Text>

              {featuredMovie.language || featuredMovie.certificate || featuredMovie.duration ? (
                <Text style={styles.heroMeta}>
                  {[
                    featuredMovie.language,
                    featuredMovie.certificate,
                    featuredMovie.duration,
                    featuredMovie.genre?.join(" · "),
                  ]
                    .filter(Boolean)
                    .join("  /  ")}
                </Text>
              ) : null}

              {featuredMovie.synopsis ? (
                <Text style={styles.heroSynopsis}>{featuredMovie.synopsis}</Text>
              ) : null}

              <View style={styles.infoList}>
                <View style={styles.infoItem}>
                  <CalendarDays size={16} color={COLORS.primaryNeon} />
                  <Text style={styles.infoText}>
                    {firstShow ? formatShowDateLong(firstShow.show_date) : "Showtimes coming soon"}
                  </Text>
                </View>
                {theaterName ? (
                  <View style={styles.infoItem}>
                    <MapPin size={16} color={COLORS.primaryNeon} />
                    <Text style={styles.infoText}>{theaterName}</Text>
                  </View>
                ) : null}
              </View>

              <Pressable
                onPress={() => router.push(`/movie/${featuredMovie.id}`)}
                style={({ pressed }) => [styles.primaryCta, pressed && styles.pressed]}
              >
                <Ticket size={18} color="#FFFFFF" />
                <Text style={styles.primaryCtaText}>Choose a show</Text>
                <ArrowUpRight size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            <View style={styles.programmeSection}>
              <View style={styles.programmeHeader}>
                <View>
                  <Text style={styles.sectionKicker}>THE PROGRAMME</Text>
                  <Text style={styles.programmeTitle}>Now showing</Text>
                </View>
                <Text style={styles.filmCount}>
                  {liveMovies.length} {liveMovies.length === 1 ? "film" : "films"}
                </Text>
              </View>

              <View style={styles.movieGrid}>
                {liveMovies.map((movie) => (
                  <Pressable
                    key={movie.id}
                    onPress={() => router.push(`/movie/${movie.id}`)}
                    style={({ pressed }) => [styles.movieCard, pressed && styles.pressed]}
                  >
                    <View style={styles.moviePosterWrap}>
                      {movie.poster ? (
                        <Image
                          source={movie.poster}
                          style={styles.moviePoster}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          allowDownscaling
                        />
                      ) : (
                        <View style={styles.moviePosterFallback}>
                          <Text style={styles.moviePosterFallbackText}>{movie.title}</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.movieFooter}>
                      <View style={styles.movieFooterText}>
                        <Text style={styles.movieTitle} numberOfLines={1}>
                          {movie.title}
                        </Text>
                        <Text style={styles.movieMeta} numberOfLines={1}>
                          {[movie.language, movie.genre?.[0], movie.duration].filter(Boolean).join(" · ")}
                        </Text>
                      </View>
                      <ArrowUpRight size={16} color={COLORS.textDim} />
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>

            {theaterName ? (
              <View style={styles.visitCard}>
                <Text style={styles.sectionKicker}>PLAN YOUR VISIT</Text>
                <Text style={styles.visitTitle}>A seat for the story.</Text>
                <View style={styles.visitMetaRow}>
                  <MapPin size={15} color={COLORS.primaryNeon} />
                  <Text style={styles.visitVenue}>{theaterName}</Text>
                </View>
                {theaterTimes.length > 0 ? (
                  <View style={styles.visitMetaRow}>
                    <Clock3 size={15} color={COLORS.primaryNeon} />
                    <Text style={styles.visitTimes}>{theaterTimes.join(" · ")}</Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => router.push(`/movie/${featuredMovie.id}`)}
                  style={styles.secondaryCta}
                >
                  <Text style={styles.secondaryCtaText}>See showtimes</Text>
                  <ArrowUpRight size={15} color={COLORS.text} />
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bgElevated,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandBox: {
    width: 30,
    height: 30,
    borderWidth: 1,
    borderColor: "rgba(255,23,54,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 2.5,
  },
  brandAccent: {
    color: COLORS.primaryNeon,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cityPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cityText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  signInBtn: {
    borderWidth: 1,
    borderColor: COLORS.primaryNeon,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  signInBtnText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  loadingWrap: {
    paddingVertical: 96,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  noticeCard: {
    margin: 20,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 6,
  },
  noticeTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
  },
  noticeText: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  gallerySection: {
    paddingTop: 18,
  },
  galleryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionKickerMuted: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
  },
  counterText: {
    color: COLORS.textDim,
    fontSize: 12,
    fontWeight: "600",
  },
  counterAccent: {
    color: COLORS.primaryNeon,
  },
  posterListContent: {
    paddingHorizontal: 20,
    gap: 14,
  },
  posterCard: {
    width: POSTER_CARD_WIDTH,
    height: POSTER_CARD_HEIGHT,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  posterImage: {
    width: "100%",
    height: "100%",
  },
  heroContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 28,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  nowShowingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  nowShowingBar: {
    width: 26,
    height: 2,
    backgroundColor: COLORS.primaryNeon,
  },
  nowShowingLabel: {
    color: COLORS.primaryNeon,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 2.2,
  },
  heroTitle: {
    color: COLORS.text,
    fontSize: 48,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  heroMeta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 8,
  },
  heroSynopsis: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 23,
    marginTop: 14,
  },
  infoList: {
    marginTop: 18,
    gap: 10,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infoText: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  primaryCta: {
    marginTop: 24,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.primaryNeon,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 4,
  },
  primaryCtaText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  programmeSection: {
    paddingHorizontal: 20,
    paddingTop: 28,
  },
  programmeHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 18,
  },
  sectionKicker: {
    color: COLORS.primaryNeon,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2.2,
  },
  programmeTitle: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "800",
    marginTop: 4,
  },
  filmCount: {
    color: COLORS.textDim,
    fontSize: 12,
  },
  movieGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
  },
  movieCard: {
    width: "47%",
    minWidth: 145,
  },
  moviePosterWrap: {
    aspectRatio: 2 / 3,
    width: "100%",
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    overflow: "hidden",
  },
  moviePoster: {
    width: "100%",
    height: "100%",
  },
  moviePosterFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  moviePosterFallbackText: {
    color: COLORS.textSecondary,
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  movieFooter: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  movieFooterText: {
    flex: 1,
  },
  movieTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "700",
  },
  movieMeta: {
    color: COLORS.textDim,
    fontSize: 11,
    marginTop: 2,
  },
  visitCard: {
    marginHorizontal: 20,
    marginTop: 28,
    paddingVertical: 24,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  visitTitle: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: "800",
    marginBottom: 4,
  },
  visitMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  visitVenue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "600",
  },
  visitTimes: {
    color: COLORS.textMuted,
    fontSize: 13,
    flexShrink: 1,
  },
  secondaryCta: {
    marginTop: 8,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  secondaryCtaText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});

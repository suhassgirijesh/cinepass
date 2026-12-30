import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Ticket,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { MOVIE_EDITORIAL } from "../data/mockdata";
import { supabase } from "../supabaseClient";
import { formatShowDate, formatShowTime, formatScheduleTime, showBookingStatus } from "../utils/showSchedule";
import LazyImage from "../components/LazyImage";
import { ShowtimesSkeleton, SkeletonBlock } from "../components/Skeletons";

export default function MovieDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const movieTitle = id === "0" ? MOVIE_EDITORIAL.title : id || "";
  const movieDetails = movieTitle === MOVIE_EDITORIAL.title ? MOVIE_EDITORIAL : {};
  const movie = { ...movieDetails, id: encodeURIComponent(movieTitle), title: movieTitle, genre: movieDetails.genre || [] };
  const [selectedDate, setSelectedDate] = useState("");
  const [isTeaserOpen, setIsTeaserOpen] = useState(false);
  const [ticketPrice, setTicketPrice] = useState(null);
  const [showSchedule, setShowSchedule] = useState([]);
  const [showAvailability, setShowAvailability] = useState({});
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [scheduleNow, setScheduleNow] = useState(0);

  useEffect(() => {
    let active = true;
    let lastFetchedAt = 0;
    const fetchSchedule = async (force = false) => {
      if (!force && document.visibilityState === "hidden") return;
      const now = Date.now();
      if (!force && now - lastFetchedAt < 15000) return;
      lastFetchedAt = now;
      const { data, error } = await supabase
        .from("shows")
        .select("id,movie_title,theater_name,show_date,show_time,format,is_active,booking_opens_at,booking_closes_at")
        .eq("movie_title", movie.title)
        .eq("is_active", true)
        .order("show_date")
        .order("show_time");
      if (!active) return;
      if (error) {
        console.error("Could not load current showtimes", error);
        setShowSchedule([]);
      } else {
        setShowSchedule(data || []);
      }
      setScheduleLoaded(true);
    };
    fetchSchedule(true);
    const channel = supabase
      .channel(`movie-show-schedule-${encodeURIComponent(movie.title)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "shows" }, (payload) => {
        if (!active) return;
        const row = payload.new;
        const oldId = payload.old?.id;
        setShowSchedule((prev) => {
          if (payload.eventType === "DELETE" || !row?.is_active || row?.movie_title !== movie.title) {
            return prev.filter((item) => item.id !== (oldId || row?.id));
          }
          const next = [row, ...prev.filter((item) => item.id !== row.id)];
          return next.sort((a, b) => `${a.show_date} ${a.show_time}`.localeCompare(`${b.show_date} ${b.show_time}`));
        });
      })
      .subscribe();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") fetchSchedule();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const clock = window.setInterval(() => setScheduleNow(Date.now()), 15000);
    const clockStart = window.setTimeout(() => setScheduleNow(Date.now()), 0);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      supabase.removeChannel(channel);
      window.clearInterval(clock);
      window.clearTimeout(clockStart);
    };
  }, [movie.title]);

  const showDates = [...new Set(showSchedule.map((show) => show.show_date))].sort();
  const effectiveSelectedDate = showDates.includes(selectedDate) ? selectedDate : showDates[0] || "";

  useEffect(() => {
    if (!scheduleLoaded || !effectiveSelectedDate) return undefined;
    let active = true;
    let loading = false;
    let lastFetchedAt = 0;
    const showsForDate = showSchedule.filter((show) => show.show_date === effectiveSelectedDate);

    const refreshAvailability = async (force = false) => {
      if (!active || loading || document.visibilityState === "hidden") return;
      const now = Date.now();
      if (!force && now - lastFetchedAt < 10000) return;
      loading = true;
      lastFetchedAt = now;
      try {
        const results = await Promise.all(showsForDate.map(async (show) => {
          const { data, error } = await supabase.rpc("get_show_booked_seats", {
            p_movie_title: show.movie_title,
            p_theater_name: show.theater_name,
            p_show_date: show.show_date,
            p_show_time: show.show_time,
          });
          if (error) throw error;
          return [show.id, new Set((data || []).map((row) => row.seat)).size];
        }));
        if (active) setShowAvailability(Object.fromEntries(results));
      } catch (error) {
        console.error("Could not refresh show seat availability", error);
      } finally {
        loading = false;
      }
    };

    refreshAvailability(true);
    const interval = window.setInterval(() => refreshAvailability(), 45000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshAvailability();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [effectiveSelectedDate, scheduleLoaded, showSchedule]);

  useEffect(() => {
    let active = true;
    let fetching = false;

    const fetchTicketPrice = async () => {
      if (!active || fetching) return;
      fetching = true;
      try {
        const { data, error } = await supabase
          .from("ticket_pricing")
          .select("price_paise")
          .eq("singleton", true)
          .maybeSingle();
        if (active && !error && data && Number.isSafeInteger(Number(data.price_paise))) {
          setTicketPrice(Number(data.price_paise) / 100);
        }
      } catch (error) {
        console.error("Could not refresh ticket price", error);
      } finally {
        fetching = false;
      }
    };

    fetchTicketPrice();
    const channel = supabase
      .channel("movie-details-ticket-price")
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_pricing" }, (payload) => {
        if (active && payload.new && Number.isSafeInteger(Number(payload.new.price_paise))) {
          setTicketPrice(Number(payload.new.price_paise) / 100);
        }
      })
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const theatersToShow = [...new Set(showSchedule.filter((show) => show.show_date === effectiveSelectedDate).map((show) => show.theater_name))]
    .map((name) => ({
      name,
      location: name,
      shows: showSchedule.filter((show) => show.show_date === effectiveSelectedDate && show.theater_name === name),
    }));

  const handleSelectTime = (theater, show) => {
    if (showBookingStatus(show) !== "open") return;
    navigate(`/seats/${movie.id}`, {
      state: {
        movie,
        theater,
        time: show.show_time,
        date: show.show_date,
        price: ticketPrice,
        showId: show.id,
        bookingOpensAt: show.booking_opens_at,
        bookingClosesAt: show.booking_closes_at,
        showFormat: show.format,
      },
    });
  };

  if (!movie.title) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <p className="text-zinc-400">Movie not found.</p>
      </div>
    );
  }

  const autoplayTrailerUrl = movie.trailerUrl
    ? `${movie.trailerUrl}${movie.trailerUrl.includes("?") ? "&" : "?"}autoplay=1`
    : "";
  const firstBookableShow = theatersToShow
    .flatMap((theater) => theater.shows.map((show) => ({ theater, show })))
    .find(({ show }) => showBookingStatus(show) === "open");

  return (
    <div className="min-h-screen bg-black text-white pb-20 overflow-x-hidden">
      {/* Uncropped 16:9 Widescreen Banner Aligned Right, Dissolved on Left Into Center */}
      <section className="relative w-full bg-black overflow-hidden">
        {/* Right-Corner Natural 16:9 Banner Container (No Cropping / No Hard Edge Line) */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-end bg-black">
          <div
            className="relative w-full md:w-[68%] lg:w-[60%] xl:w-[56%] aspect-video"
            style={{
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 28%, #000000 62%), linear-gradient(to bottom, transparent 0%, #000000 18%, #000000 82%, transparent 100%)",
              WebkitMaskComposite: "source-in",
              maskImage:
                "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 28%, #000000 62%), linear-gradient(to bottom, transparent 0%, #000000 18%, #000000 82%, transparent 100%)",
              maskComposite: "intersect",
            }}
          >
            <LazyImage
              src={movie.banner}
              alt={`${movie.title} Banner`}
              loading="eager"
              fetchPriority="low"
              decoding="async"
              wrapperClassName="w-full h-full"
              className="w-full h-full object-contain object-right opacity-90"
            />
            {/* Extra Soft Left & Bottom Feathering */}
            <div className="absolute inset-0 bg-gradient-to-r from-black via-black/40 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/50" />
          </div>
        </div>

        {/* Hero Foreground Content */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 pt-8 pb-12 sm:pt-12 sm:pb-16">
          {/* Back Button */}
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-zinc-300 hover:text-white bg-black/75 hover:bg-[#DC1C24]/20 border border-white/15 hover:border-[#DC1C24]/50 px-3.5 py-2 rounded-full transition mb-8 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#DC1C24]" />
            <span>Back to Home</span>
          </button>

          <div className="flex flex-col md:flex-row items-center md:items-end gap-8">
            {/* Keep the poster's original proportions and show the complete artwork. */}
            <div className="relative flex min-h-80 w-72 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#DC1C24]/50 bg-zinc-950 p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.95)] sm:w-80 md:min-h-[28rem] md:w-[420px]">
              {movie.poster ? <LazyImage src={movie.poster} alt={movie.title} loading="eager" fetchPriority="high" decoding="async" wrapperClassName="absolute inset-0 h-full w-full" className="block h-full w-full object-contain" /> : <h2 className="break-words text-3xl font-black text-white">{movie.title}</h2>}
              <button
                type="button"
                disabled={!firstBookableShow || ticketPrice === null}
                onClick={() => firstBookableShow && handleSelectTime(firstBookableShow.theater, firstBookableShow.show)}
                className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-[#DC1C24] px-3 py-1.5 text-[11px] font-bold text-white shadow-lg shadow-black/80 transition hover:bg-[#EF232C] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Ticket className="w-3 h-3" />
                <span>Book Now</span>
              </button>
            </div>

            {/* Movie Title & Core Metadata */}
            <div className="flex-1 space-y-4 text-center md:text-left">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#EF232C] bg-[#DC1C24]/15 border border-[#DC1C24]/40 px-3 py-1 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Exclusive Theatrical Screening</span>
              </div>

              <h1 className="break-words text-3xl sm:text-5xl font-extrabold tracking-wide text-white">
                {movie.title}
              </h1>

              {/* Format, Language, Certificate & Genre Pills */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs sm:text-sm">
                <span className="px-2.5 py-1 rounded bg-white/10 border border-white/15 font-semibold text-white">
                  2D
                </span>
                <span className="px-2.5 py-1 rounded bg-white/10 border border-white/15 font-semibold text-white">
                  {movie.language}
                </span>
                <span className="px-2.5 py-1 rounded bg-[#DC1C24]/20 border border-[#DC1C24]/50 font-bold text-[#EF232C]">
                  {movie.certificate}
                </span>
                {movie.genre?.map((g) => (
                  <span
                    key={g}
                    className="px-2.5 py-1 rounded bg-zinc-900 border border-white/10 text-zinc-300"
                  >
                    {g}
                  </span>
                ))}
              </div>

              {/* Duration & Release Date + Clickable Venue Map Trigger */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-5 text-xs sm:text-sm text-zinc-300 pt-1">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#DC1C24]" />
                  {movie.duration}
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#DC1C24]" />
                  {showDates.length ? formatShowDate(showDates[0]) : scheduleLoaded ? "Showtimes coming soon" : "Loading showtimes…"}
                </span>
                {theatersToShow[0] && (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(theatersToShow[0].name)}`} target="_blank" rel="noopener noreferrer" title="View theatre on Google Maps" className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white transition group">
                    <MapPin className="w-4 h-4 text-[#DC1C24]" />
                    <span className="group-hover:underline underline-offset-4">
                      {theatersToShow[0].name}
                    </span>
                  </a>
                )}
              </div>

              {/* Primary CTAs: Book Tickets + Watch Teaser Button */}
              <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-3">
                <a
                  href="#showtimes"
                  className="bg-[#DC1C24] hover:bg-[#EF232C] text-white font-bold text-sm px-7 py-3.5 rounded-xl shadow-lg shadow-[#DC1C24]/30 inline-flex items-center gap-2 transition"
                >
                  <Ticket className="w-4 h-4" />
                  <span>{ticketPrice === null ? "Loading ticket price…" : `Book Tickets • ₹${ticketPrice}`}</span>
                </a>

                {movie.trailerUrl && (
                  <button
                    type="button"
                    onClick={() => setIsTeaserOpen(true)}
                    className="bg-zinc-900 hover:bg-zinc-800 border border-white/15 hover:border-[#DC1C24]/60 text-white font-semibold text-sm px-6 py-3.5 rounded-xl inline-flex items-center gap-2 transition cursor-pointer shadow-lg"
                  >
                    <Play className="w-4 h-4 text-[#DC1C24] fill-[#DC1C24]" />
                    <span>Watch Teaser</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 mt-8 space-y-12">
        {/* About the Movie */}
        {movie.synopsis && <section className="space-y-3">
          <h2 className="text-xl font-extrabold tracking-wide text-white flex items-center gap-2.5">
            <span className="w-1.5 h-6 rounded-full bg-[#DC1C24]" />
            <span>About the Movie</span>
          </h2>
          <p className="text-zinc-300 text-sm sm:text-base leading-relaxed max-w-4xl">
            {movie.synopsis}
          </p>
        </section>}

        {/* Showtimes & Theatre Selection */}
        <section
          id="showtimes"
          className="space-y-6 pt-8 border-t border-white/10"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-wide text-white flex items-center gap-2.5">
                <span className="w-1.5 h-6 rounded-full bg-[#DC1C24]" />
                <span>Select Date &amp; Showtime</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Tap a showtime below to choose your seats
              </p>
            </div>

            {/* Date Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {!scheduleLoaded && (
                <>
                  <SkeletonBlock className="h-9 w-28 rounded-xl" />
                  <SkeletonBlock className="h-9 w-28 rounded-xl" />
                </>
              )}
              {showDates.map((showDate) => {
                const isActive = effectiveSelectedDate === showDate;
                return (
                  <button
                    key={showDate}
                    type="button"
                    onClick={() => setSelectedDate(showDate)}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                      isActive
                        ? "bg-[#DC1C24] border-[#DC1C24] text-white shadow-lg shadow-[#DC1C24]/30"
                        : "bg-zinc-950 border-white/15 text-zinc-300 hover:border-[#DC1C24]/50"
                    }`}
                  >
                    {formatShowDate(showDate)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Theater Cards */}
          <div className="space-y-4">
            {!scheduleLoaded && <ShowtimesSkeleton />}
            {scheduleLoaded && !theatersToShow.length && <p className="border border-white/10 bg-zinc-950 p-5 text-sm text-zinc-400">No showtimes are currently listed. Please check back later.</p>}
            {theatersToShow.map((theater) => (
              <div
                key={theater.name}
                className="rounded-2xl bg-zinc-950 border border-white/10 hover:border-[#DC1C24]/40 p-5 sm:p-6 transition flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-1.5">
                  {/* Theater Name + Circular Map Info Icon (Just like BookMyShow) */}
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-lg font-extrabold text-white">
                      {theater.name}
                    </h3>
                  </div>

                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(theater.name)}`} target="_blank" rel="noopener noreferrer" className="text-xs sm:text-sm text-zinc-400 hover:text-zinc-200 flex items-center gap-1.5 transition">
                    <MapPin className="w-4 h-4 text-[#DC1C24]" />
                    <span>{theater.location}</span>
                    <span className="text-[11px] text-[#EF232C] font-semibold ml-1">• View Map</span>
                  </a>

                  <p className="text-xs text-emerald-400 font-medium pt-0.5">
                    ● M-Ticket Available • {ticketPrice === null ? "Loading price…" : `₹${ticketPrice} per ticket`}
                  </p>
                </div>

                {/* Showtime Buttons */}
                <div className="flex flex-wrap items-center gap-3">
                  {theater.shows.map((show) => {
                    const bookingStatus = showBookingStatus(show, scheduleNow || undefined);
                    const occupiedSeats = showAvailability[show.id] || 0;
                    const isSoldOut = occupiedSeats >= 86;
                    const isFillingFast = occupiedSeats > 43;
                    const availabilityTone = isSoldOut
                      ? "border-zinc-700 bg-zinc-900 text-zinc-400"
                      : isFillingFast
                        ? "border-amber-400/70 bg-amber-400/10 text-amber-300"
                        : "border-[#DC1C24]/60 bg-black text-white";
                    return <button
                      key={show.id}
                      type="button"
                      disabled={bookingStatus !== "open" || isSoldOut}
                      onClick={() => handleSelectTime(theater, show)}
                      className={`group px-5 py-3 rounded-xl border transition text-center shadow-md ${availabilityTone} ${bookingStatus === "open" && !isSoldOut ? "cursor-pointer hover:bg-[#DC1C24]" : "cursor-not-allowed shadow-none"}`}
                    >
                      <span className={`block text-sm font-extrabold tracking-wide ${isSoldOut ? "text-zinc-400" : isFillingFast ? "text-amber-300 group-hover:text-white" : bookingStatus === "open" ? "text-emerald-400 group-hover:text-white" : "text-zinc-500"}`}>
                        {formatShowTime(show.show_time)}
                      </span>
                      <span className={`block text-[10px] uppercase tracking-wider mt-0.5 ${isSoldOut ? "text-zinc-500" : isFillingFast ? "text-amber-200 group-hover:text-white" : "text-zinc-400 group-hover:text-white/90"}`}>
                      {isSoldOut ? "Sold out" : bookingStatus === "open" ? `${isFillingFast ? "Filling fast • " : ""}${show.format} • ${ticketPrice === null ? "Loading price…" : `₹${ticketPrice}`}` : bookingStatus === "upcoming" ? `Bookings open ${formatScheduleTime(show.booking_opens_at, true)}` : "Bookings closed"}
                      </span>
                    </button>;
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Cast Section */}
        {movie.cast?.length > 0 && (
          <section className="space-y-5 pt-8 border-t border-white/10">
            <h2 className="text-xl font-extrabold tracking-wide text-white flex items-center gap-2.5">
              <span className="w-1.5 h-6 rounded-full bg-[#DC1C24]" />
              <span>Cast</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {movie.cast.map((person, index) => (
                <div
                  key={`${person.name}-${index}`}
                  className="rounded-xl bg-zinc-950 border border-white/10 p-4 text-center space-y-2.5"
                >
                  <div className="w-20 h-20 mx-auto rounded-full overflow-hidden border-2 border-[#DC1C24]/50 bg-black">
                    <LazyImage
                      src={person.image}
                      alt={person.name}
                      loading="lazy"
                      decoding="async"
                      wrapperClassName="w-full h-full rounded-full"
                      skeletonClassName="rounded-full"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {person.name}
                    </h3>
                    <p className="text-xs text-zinc-400">{person.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Crew Section */}
        {movie.crew?.length > 0 && (
          <section className="space-y-5 pt-8 border-t border-white/10">
            <h2 className="text-xl font-extrabold tracking-wide text-white flex items-center gap-2.5">
              <span className="w-1.5 h-6 rounded-full bg-[#DC1C24]" />
              <span>Crew</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {movie.crew.map((member, index) => (
                <div
                  key={`${member.name}-${index}`}
                  className="rounded-xl bg-zinc-950 border border-white/10 p-4 text-center space-y-2.5"
                >
                  <div className="w-20 h-20 mx-auto rounded-full overflow-hidden border-2 border-white/15 bg-black">
                    <LazyImage
                      src={member.image}
                      alt={member.name}
                      loading="lazy"
                      decoding="async"
                      wrapperClassName="w-full h-full rounded-full"
                      skeletonClassName="rounded-full"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {member.name}
                    </h3>
                    <p className="text-xs text-[#EF232C] font-medium">
                      {member.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Watch Teaser Popup Modal */}
      {isTeaserOpen && movie.trailerUrl && (
        <div
          onClick={() => setIsTeaserOpen(false)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-2xl overflow-hidden bg-zinc-950 border border-[#DC1C24]/50 shadow-[0_25px_80px_rgba(220,28,36,0.35)]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#DC1C24]" />
                <h3 className="text-sm font-bold text-white">
                  {movie.title} — Official Teaser
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTeaserOpen(false)}
                aria-label="Close teaser"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#DC1C24] text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 16:9 YouTube Player */}
            <div className="relative w-full aspect-video bg-black">
              <iframe
                className="w-full h-full"
                src={autoplayTrailerUrl}
                title={`${movie.title} Official Teaser`}
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

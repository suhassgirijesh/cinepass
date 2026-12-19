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
  ExternalLink,
} from "lucide-react";
import { MOVIES, THEATERS } from "../data/mockdata";
import { supabase } from "../supabaseClient";
import { formatShowDate, formatShowTime, formatScheduleTime, showBookingStatus } from "../utils/showSchedule";

export default function MovieDetails({ selectedCity }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const movie = MOVIES.find((m) => m.id === id) || MOVIES[0];
  const [selectedDate, setSelectedDate] = useState("");
  const [isTeaserOpen, setIsTeaserOpen] = useState(false);
  const [activeMapTheater, setActiveMapTheater] = useState(null);
  const [ticketPrice, setTicketPrice] = useState(THEATERS[0]?.price || 150);
  const [showSchedule, setShowSchedule] = useState([]);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [scheduleNow, setScheduleNow] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchSchedule = async () => {
      const { data, error } = await supabase.from("shows").select("*").eq("movie_title", movie.title).eq("is_active", true).order("show_date").order("show_time");
      if (!active) return;
      if (error) {
        console.error("Could not load current showtimes", error);
        setShowSchedule([]);
      } else {
        setShowSchedule(data || []);
      }
      setScheduleLoaded(true);
    };
    fetchSchedule();
    const timer = window.setInterval(fetchSchedule, 30000);
    const clock = window.setInterval(() => setScheduleNow(Date.now()), 15000);
    const clockStart = window.setTimeout(() => setScheduleNow(Date.now()), 0);
    return () => { active = false; window.clearInterval(timer); window.clearInterval(clock); window.clearTimeout(clockStart); };
  }, [movie.title]);

  const showDates = [...new Set(showSchedule.map((show) => show.show_date))].sort();
  const effectiveSelectedDate = showDates.includes(selectedDate) ? selectedDate : showDates[0] || "";

  useEffect(() => {
    let active = true;
    let fetching = false;

    const fetchTicketPrice = async () => {
      if (!active || fetching || document.visibilityState === "hidden") return;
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

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") fetchTicketPrice();
    };

    fetchTicketPrice();
    const priceRefreshTimer = window.setInterval(fetchTicketPrice, 15000);
    window.addEventListener("focus", fetchTicketPrice);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      active = false;
      window.clearInterval(priceRefreshTimer);
      window.removeEventListener("focus", fetchTicketPrice);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  const cityTheaters = THEATERS.filter(
    (t) => !selectedCity || t.city.toLowerCase() === selectedCity.toLowerCase()
  );
  const availableTheaters = cityTheaters.length > 0 ? cityTheaters : THEATERS;
  const theatersToShow = [...new Set(showSchedule.filter((show) => show.show_date === effectiveSelectedDate).map((show) => show.theater_name))]
    .map((name) => ({
      ...(availableTheaters.find((theater) => theater.name === name) || { name, location: name }),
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

  if (!movie) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <p className="text-zinc-400">Movie not found.</p>
      </div>
    );
  }

  const autoplayTrailerUrl = movie.trailerUrl
    ? `${movie.trailerUrl}${movie.trailerUrl.includes("?") ? "&" : "?"}autoplay=1`
    : "";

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
            <img
              src={movie.banner}
              alt={`${movie.title} Banner`}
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
            <div className="relative w-72 sm:w-80 md:w-[420px] shrink-0 self-center overflow-hidden rounded-2xl border-2 border-[#DC1C24]/50 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.95)]">
              <img
                src={movie.poster}
                alt={movie.title}
                className="block h-auto w-full"
              />
              <button
                type="button"
                onClick={() =>
                  handleSelectTime(
                    theatersToShow[0],
                    theatersToShow[0]?.timings?.[0] || "02:10 PM"
                  )
                }
                className="absolute top-2.5 right-2.5 bg-[#DC1C24] hover:bg-[#EF232C] text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-lg shadow-black/80 flex items-center gap-1 transition cursor-pointer"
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
                  <button
                    type="button"
                    onClick={() => setActiveMapTheater(theatersToShow[0])}
                    title="View theatre on Google Maps"
                    className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white transition cursor-pointer group"
                  >
                    <MapPin className="w-4 h-4 text-[#DC1C24]" />
                    <span className="group-hover:underline underline-offset-4">
                      {theatersToShow[0].name}
                    </span>
                    <span className="w-5 h-5 rounded-full border border-white/25 group-hover:border-[#DC1C24] group-hover:bg-[#DC1C24]/20 flex items-center justify-center text-[10px] font-bold text-zinc-300 group-hover:text-white transition">
                      i
                    </span>
                  </button>
                )}
              </div>

              {/* Primary CTAs: Book Tickets + Watch Teaser Button */}
              <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-3">
                <a
                  href="#showtimes"
                  className="bg-[#DC1C24] hover:bg-[#EF232C] text-white font-bold text-sm px-7 py-3.5 rounded-xl shadow-lg shadow-[#DC1C24]/30 inline-flex items-center gap-2 transition"
                >
                  <Ticket className="w-4 h-4" />
                  <span>
                    Book Tickets • ₹{ticketPrice}
                  </span>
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
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold tracking-wide text-white flex items-center gap-2.5">
            <span className="w-1.5 h-6 rounded-full bg-[#DC1C24]" />
            <span>About the Movie</span>
          </h2>
          <p className="text-zinc-300 text-sm sm:text-base leading-relaxed max-w-4xl">
            {movie.synopsis}
          </p>
        </section>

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
              {!scheduleLoaded && <span className="text-xs text-zinc-500">Loading show dates…</span>}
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
            {scheduleLoaded && !showSchedule.length && <p className="border border-white/10 bg-zinc-950 p-5 text-sm text-zinc-400">No showtimes are currently listed. Please check back later.</p>}
            {theatersToShow.map((theater) => (
              <div
                key={theater.id}
                className="rounded-2xl bg-zinc-950 border border-white/10 hover:border-[#DC1C24]/40 p-5 sm:p-6 transition flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-1.5">
                  {/* Theater Name + Circular Map Info Icon (Just like BookMyShow) */}
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-lg font-extrabold text-white">
                      {theater.name}
                    </h3>
                    {theater.mapEmbedUrl && (
                      <button
                        type="button"
                        onClick={() => setActiveMapTheater(theater)}
                        title="View Theatre Location on Google Maps"
                        aria-label={`View ${theater.name} on Google Maps`}
                        className="w-6 h-6 rounded-full border border-white/25 hover:border-[#DC1C24] bg-black hover:bg-[#DC1C24]/20 text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#DC1C24]" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      theater.mapEmbedUrl && setActiveMapTheater(theater)
                    }
                    className="text-xs sm:text-sm text-zinc-400 hover:text-zinc-200 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-[#DC1C24]" />
                    <span>{theater.location}</span>
                    {theater.mapEmbedUrl && (
                      <span className="text-[11px] text-[#EF232C] font-semibold ml-1">
                        • View Map
                      </span>
                    )}
                  </button>

                  <p className="text-xs text-emerald-400 font-medium pt-0.5">
                    ● M-Ticket Available • ₹{ticketPrice} per ticket
                  </p>
                </div>

                {/* Showtime Buttons */}
                <div className="flex flex-wrap items-center gap-3">
                  {theater.shows.map((show) => {
                    const bookingStatus = showBookingStatus(show, scheduleNow || undefined);
                    return <button
                      key={show.id}
                      type="button"
                      disabled={bookingStatus !== "open"}
                      onClick={() => handleSelectTime(theater, show)}
                      className="group px-5 py-3 rounded-xl bg-black hover:bg-[#DC1C24] border border-[#DC1C24]/60 text-white transition text-center cursor-pointer shadow-md disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-500 disabled:shadow-none disabled:hover:bg-black"
                    >
                      <span className={`block text-sm font-extrabold tracking-wide ${bookingStatus === "open" ? "text-emerald-400 group-hover:text-white" : "text-zinc-500"}`}>
                        {formatShowTime(show.show_time)}
                      </span>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-400 group-hover:text-white/90 mt-0.5">
                        {bookingStatus === "open" ? `${show.format} • ₹${ticketPrice}` : bookingStatus === "upcoming" ? `Bookings open ${formatScheduleTime(show.booking_opens_at, true)}` : "Bookings closed"}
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
                    <img
                      src={person.image}
                      alt={person.name}
                      loading="lazy"
                      decoding="async"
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
                    <img
                      src={member.image}
                      alt={member.name}
                      loading="lazy"
                      decoding="async"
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

      {/* Theatre Location Google Map Popup Modal */}
      {activeMapTheater && activeMapTheater.mapEmbedUrl && (
        <div
          onClick={() => setActiveMapTheater(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-2xl overflow-hidden bg-zinc-950 border border-[#DC1C24]/50 shadow-[0_25px_80px_rgba(220,28,36,0.35)]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-black">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-[#DC1C24] shrink-0" />
                <div className="truncate">
                  <h3 className="text-sm font-bold text-white truncate">
                    {activeMapTheater.name}
                  </h3>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {activeMapTheater.location}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeMapTheater.mapLink && (
                  <a
                    href={activeMapTheater.mapLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-[#DC1C24] hover:bg-[#EF232C] px-3 py-1.5 rounded-full transition"
                  >
                    <span>Directions</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setActiveMapTheater(null)}
                  aria-label="Close map"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#DC1C24] text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Embedded Google Map */}
            <div className="relative w-full aspect-[4/3] sm:aspect-video bg-black">
              <iframe
                src={activeMapTheater.mapEmbedUrl}
                title={`${activeMapTheater.name} Location Map`}
                className="w-full h-full border-0"
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

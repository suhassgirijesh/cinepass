import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Clock3, MapPin, Ticket } from "lucide-react";
import { MOVIE_EDITORIAL } from "../data/mockdata";
import { supabase } from "../supabaseClient";
import { formatShowDateLong, formatShowTime } from "../utils/showSchedule";
import LazyImage from "../components/LazyImage";
import { HomeHeroSkeleton, HomeGridSkeleton } from "../components/Skeletons";

export default function Home({ selectedCity }) {
  const navigate = useNavigate();
  const [posterSelection, setPosterSelection] = useState({ movieTitle: "", index: 0 });
  const [showSchedule, setShowSchedule] = useState([]);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const activePosterRef = useRef(0);
  const liveMovies = useMemo(() => [...new Set(showSchedule.map((show) => show.movie_title))].map((title) => ({
    ...(title === MOVIE_EDITORIAL.title ? MOVIE_EDITORIAL : {}),
    id: encodeURIComponent(title),
    title,
  })), [showSchedule]);
  const featuredMovie = liveMovies[0];
  const activePoster = posterSelection.movieTitle === featuredMovie?.title ? posterSelection.index : 0;
  const posters = useMemo(() => featuredMovie?.gallery?.length
    ? featuredMovie.gallery
    : featuredMovie?.poster ? [featuredMovie.poster] : [], [featuredMovie]);
  const featuredShows = showSchedule.filter((show) => show.movie_title === featuredMovie?.title);
  const showDate = featuredShows[0];
  const theaterName = featuredShows[0]?.theater_name;
  const theaterTimes = featuredShows.filter((show) => show.theater_name === theaterName && show.show_date === showDate?.show_date).map((show) => formatShowTime(show.show_time));
  const theater = theaterName ? { name: theaterName, location: theaterName } : null;

  useEffect(() => {
    let active = true;
    let lastFetchedAt = 0;
    const fetchSchedule = async (force = false) => {
      if (!force && document.visibilityState === "hidden") return;
      const now = Date.now();
      if (!force && now - lastFetchedAt < 15000) return;
      lastFetchedAt = now;
      const { data, error } = await supabase.from("shows").select("movie_title,theater_name,show_date,show_time").eq("is_active", true).order("show_date").order("show_time");
      if (!active) return;
      if (error) {
        console.error("Could not load the current show schedule", error);
        setShowSchedule([]);
      } else {
        setShowSchedule(data || []);
      }
      setScheduleLoaded(true);
    };
    fetchSchedule(true);
    const channel = supabase
      .channel("home-live-show-schedule")
      .on("postgres_changes", { event: "*", schema: "public", table: "shows" }, () => fetchSchedule(true))
      .subscribe();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") fetchSchedule();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      supabase.removeChannel(channel);
    };
  }, []);

  const selectPoster = useCallback((index) => {
    const current = activePosterRef.current;
    if (current === index || index < 0 || index >= posters.length) return;
    activePosterRef.current = index;
    setPosterSelection({ movieTitle: featuredMovie?.title || "", index });
  }, [featuredMovie?.title, posters.length]);

  useEffect(() => {
    activePosterRef.current = 0;
  }, [featuredMovie?.title]);

  useEffect(() => {
    if (posters.length < 2) return undefined;
    const timer = window.setInterval(() => selectPoster((activePosterRef.current + 1) % posters.length), 4500);
    return () => window.clearInterval(timer);
  }, [posters.length, selectPoster]);

  useEffect(() => {
    if (posters.length < 2) return;
    const nextPoster = new Image();
    nextPoster.src = posters[(activePoster + 1) % posters.length];
  }, [activePoster, posters]);

  const movePoster = (direction) => selectPoster((activePosterRef.current + direction + posters.length) % posters.length);

  return (
    <main className="min-h-screen bg-black text-white">
      {!scheduleLoaded && <HomeHeroSkeleton />}
      {scheduleLoaded && !featuredMovie && <section className="flex min-h-[50vh] items-center justify-center border-b border-white/10 px-5 text-center text-sm text-zinc-400">No active screenings are available right now.</section>}
      {featuredMovie && (
        <section className="relative overflow-hidden border-b border-white/10 bg-black">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12 lg:px-10 lg:py-16">
            <div className="order-2 lg:order-1">
              <p className="mb-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#ff233d]"><span className="h-px w-8 bg-[#ff1736]" />Now showing · {selectedCity || "Bengaluru"}</p>
              <h1 className="break-words text-5xl font-black leading-[0.9] tracking-tight sm:text-7xl lg:text-8xl">{featuredMovie.title}</h1>
              {(featuredMovie.language || featuredMovie.certificate || featuredMovie.duration || featuredMovie.genre?.length > 0) && <p className="mt-5 text-sm tracking-wide text-zinc-300 sm:text-base">
                {featuredMovie.language} <span className="mx-2 text-[#ff233d]">/</span>
                {featuredMovie.certificate} <span className="mx-2 text-[#ff233d]">/</span>
                {featuredMovie.duration} <span className="mx-2 text-[#ff233d]">/</span>
                {featuredMovie.genre?.join(" · ")}
              </p>}
              {featuredMovie.synopsis && <p className="mt-6 max-w-lg text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">{featuredMovie.synopsis}</p>}
              <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4 text-sm text-zinc-400">
                <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[#ff233d]" />{showDate ? formatShowDateLong(showDate.show_date) : scheduleLoaded ? "Showtimes coming soon" : "Loading showtimes…"}</span>
                {theater && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-[#ff233d]" />{theater.name}</span>}
              </div>
              <button type="button" onClick={() => navigate(`/movie/${featuredMovie.id}`)} className="mt-9 inline-flex items-center gap-3 bg-[#ff1736] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#d90024] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ff5368]">
                <Ticket className="h-4 w-4" /> Choose a show <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>

            <div className="order-1 min-w-0 lg:order-2">
              {posters.length ? <>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-400">Posters from the film</p>
                <span className="text-xs tabular-nums text-zinc-500"><span className="text-[#ff233d]">{String(activePoster + 1).padStart(2, "0")}</span> / {String(posters.length).padStart(2, "0")}</span>
              </div>
              <div className="relative flex h-[320px] items-center justify-center overflow-hidden sm:h-[410px] lg:h-[470px]">
                {posters.map((poster, index) => {
                  const offset = (index - activePoster + posters.length) % posters.length;
                  const relative = offset > posters.length / 2 ? offset - posters.length : offset;
                  const distance = Math.abs(relative);
                  if (distance > 2) return null;
                  const isActive = distance === 0;
                  const scale = isActive ? 1 : distance === 1 ? 0.82 : 0.68;
                  const opacity = isActive ? 1 : distance === 1 ? 0.82 : 0.52;
                  return (
                    <button
                      key={`${featuredMovie.id}-${index}`}
                      type="button"
                      onClick={() => isActive ? navigate(`/movie/${featuredMovie.id}`) : selectPoster(index)}
                      aria-label={isActive ? `View ${featuredMovie.title} showtimes` : `Bring poster ${index + 1} forward`}
                      aria-current={isActive ? "true" : undefined}
                      className={`poster-card absolute left-1/2 top-1/2 flex w-fit items-center justify-center border border-white/15 bg-zinc-950 shadow-[0_18px_50px_rgba(0,0,0,0.65)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff1736] ${distance === 2 ? "hidden sm:flex" : ""}`}
                      style={{
                        "--mobile-poster-offset": `${relative * 112}px`,
                        "--desktop-poster-offset": `${relative * 172}px`,
                        "--poster-scale": scale,
                        opacity,
                        zIndex: 10 - distance,
                      }}
                    >
                      <LazyImage
                        src={poster}
                        alt={isActive ? `${featuredMovie.title} poster ${index + 1}` : ""}
                        loading={isActive ? "eager" : "lazy"}
                        fetchPriority={isActive && activePoster === 0 ? "high" : "auto"}
                        decoding="async"
                        wrapperClassName="h-[250px] w-[167px] bg-zinc-950 sm:h-[320px] sm:w-[214px] lg:h-[370px] lg:w-[247px]"
                        className="block h-full w-full object-contain"
                      />
                    </button>
                  );
                })}
                {posters.length > 1 && <>
                  <button type="button" onClick={() => movePoster(-1)} aria-label="Previous poster" className="absolute left-1 top-1/2 z-20 -translate-y-1/2 border border-white/20 bg-black/80 p-2.5 text-white transition hover:border-[#ff1736] hover:text-[#ff5368] sm:left-3"><ArrowLeft className="h-4 w-4" /></button>
                  <button type="button" onClick={() => movePoster(1)} aria-label="Next poster" className="absolute right-1 top-1/2 z-20 -translate-y-1/2 border border-white/20 bg-black/80 p-2.5 text-white transition hover:border-[#ff1736] hover:text-[#ff5368] sm:right-3"><ArrowRight className="h-4 w-4" /></button>
                </>}
              </div>
              <div className="mt-2 flex justify-center gap-1.5" aria-label="Choose poster">
                {posters.map((_, index) => <button key={index} type="button" onClick={() => selectPoster(index)} aria-label={`Go to poster ${index + 1}`} aria-current={activePoster === index ? "true" : undefined} className={`h-1 transition-all ${activePoster === index ? "w-7 bg-[#ff1736]" : "w-2 bg-zinc-700 hover:bg-zinc-400"}`} />)}
              </div>
              </> : <div className="flex h-[320px] items-center justify-center border border-white/10 bg-zinc-950 px-6 text-center text-3xl font-black text-zinc-500 sm:h-[410px] lg:h-[470px]">{featuredMovie.title}</div>}
            </div>
          </div>
        </section>
      )}

      <section id="movies" className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
        <div className="mb-7 flex items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#ff233d]">The programme</p><h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Now showing</h2></div>
          <span className="pb-1 text-xs text-zinc-500">{liveMovies.length} {liveMovies.length === 1 ? "film" : "films"}</span>
        </div>
        {!scheduleLoaded ? <HomeGridSkeleton /> : liveMovies.length ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 sm:gap-x-7 lg:grid-cols-3 lg:gap-x-9">
            {liveMovies.map((movie) => (
              <button key={movie.id} type="button" onClick={() => navigate(`/movie/${movie.id}`)} className="group min-w-0 text-left">
                <div className="relative overflow-hidden border border-white/10 bg-zinc-950">
                  {movie.poster ? <LazyImage src={movie.poster} alt={`${movie.title} film poster`} loading="lazy" decoding="async" wrapperClassName="aspect-[2/3] w-full bg-zinc-950" className="block h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]" /> : <div className="flex min-h-40 items-center justify-center px-3 text-center text-2xl font-bold text-zinc-300">{movie.title}</div>}
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-black/90 px-2.5 py-1.5 text-[10px] uppercase tracking-wider text-white opacity-0 transition group-hover:opacity-100"><Ticket className="h-3 w-3 text-[#ff233d]" /> Book</span>
                </div>
                <div className="flex items-start justify-between gap-2 border-b border-white/10 py-3">
                  <div className="min-w-0"><h3 className="truncate text-xl font-semibold text-white transition group-hover:text-[#ff5368] sm:text-2xl">{movie.title}</h3><p className="mt-1 truncate text-xs text-zinc-500">{[movie.language, movie.genre?.[0], movie.duration].filter(Boolean).join(" · ")}</p></div>
                  <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-zinc-500 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#ff233d]" />
                </div>
              </button>
            ))}
          </div>
        ) : <p className="py-10 text-sm text-zinc-400">No active films are listed right now.</p>}
      </section>

      {theater && <section className="mx-auto max-w-7xl px-5 pb-12 sm:px-8 sm:pb-16 lg:px-10"><div className="grid gap-6 border-y border-white/10 py-7 sm:grid-cols-[0.8fr_1.2fr] sm:items-center sm:gap-12"><div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#ff233d]">Plan your visit</p><h2 className="mt-3 text-3xl font-bold sm:text-4xl">A seat for the story.</h2></div><div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"><div className="space-y-2 text-sm text-zinc-400"><p className="flex items-center gap-2 text-white"><MapPin className="h-4 w-4 text-[#ff233d]" />{theater.name}</p>{theaterTimes.length > 0 && <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#ff233d]" />{theaterTimes.join(" · ")}</p>}</div>{featuredMovie && <button type="button" onClick={() => navigate(`/movie/${featuredMovie.id}`)} className="inline-flex shrink-0 items-center gap-2 border border-white/20 px-5 py-3 text-sm text-white transition hover:border-[#ff1736] hover:text-[#ff5368]">See showtimes <ArrowUpRight className="h-4 w-4" /></button>}</div></div></section>}
    </main>
  );
}

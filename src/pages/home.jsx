import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Ticket,
  Calendar,
  Clock,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Globe,
  TrendingUp,
} from "lucide-react";
import { MOVIES, THEATERS } from "../data/mockdata";

function CountryFlag({ code }) {
  if (code === "UK") {
    return (
      <svg
        viewBox="0 0 60 30"
        className="w-7 h-5 rounded-[3px] shadow-sm border border-white/15 shrink-0"
        aria-label="United Kingdom Flag"
      >
        <rect width="60" height="30" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#FFFFFF" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="3.5" />
        <path d="M30,0 V30 M0,15 H60" stroke="#FFFFFF" strokeWidth="10" />
        <path d="M30,0 V30 M0,15 H60" stroke="#C8102E" strokeWidth="6" />
      </svg>
    );
  }

  if (code === "USA") {
    return (
      <svg
        viewBox="0 0 60 32"
        className="w-7 h-5 rounded-[3px] shadow-sm border border-white/15 shrink-0"
        aria-label="United States Flag"
      >
        <rect width="60" height="32" fill="#B22234" />
        <path
          d="M0,4.9 H60 M0,9.8 H60 M0,14.7 H60 M0,19.6 H60 M0,24.5 H60 M0,29.4 H60"
          stroke="#FFFFFF"
          strokeWidth="2.4"
        />
        <rect width="26" height="17.2" fill="#3C3B6E" />
        <circle cx="5" cy="4" r="1" fill="#FFFFFF" />
        <circle cx="10" cy="4" r="1" fill="#FFFFFF" />
        <circle cx="15" cy="4" r="1" fill="#FFFFFF" />
        <circle cx="20" cy="4" r="1" fill="#FFFFFF" />
        <circle cx="7.5" cy="8.5" r="1" fill="#FFFFFF" />
        <circle cx="12.5" cy="8.5" r="1" fill="#FFFFFF" />
        <circle cx="17.5" cy="8.5" r="1" fill="#FFFFFF" />
        <circle cx="5" cy="13" r="1" fill="#FFFFFF" />
        <circle cx="10" cy="13" r="1" fill="#FFFFFF" />
        <circle cx="15" cy="13" r="1" fill="#FFFFFF" />
        <circle cx="20" cy="13" r="1" fill="#FFFFFF" />
      </svg>
    );
  }

  if (code === "JPN") {
    return (
      <svg
        viewBox="0 0 60 40"
        className="w-7 h-5 rounded-[3px] shadow-sm border border-white/15 shrink-0"
        aria-label="Japan Flag"
      >
        <rect width="60" height="40" fill="#FFFFFF" />
        <circle cx="30" cy="20" r="11" fill="#BC002D" />
      </svg>
    );
  }

  // UAE / Dubai Flag
  return (
    <svg
      viewBox="0 0 60 30"
      className="w-7 h-5 rounded-[3px] shadow-sm border border-white/15 shrink-0"
      aria-label="UAE Dubai Flag"
    >
      <rect x="15" y="0" width="45" height="10" fill="#00732F" />
      <rect x="15" y="10" width="45" height="10" fill="#FFFFFF" />
      <rect x="15" y="20" width="45" height="10" fill="#000000" />
      <rect x="0" y="0" width="15" height="30" fill="#FF0000" />
    </svg>
  );
}

export default function Home({ selectedCity }) {
  const navigate = useNavigate();
  const featuredMovie = MOVIES[0];
  const primaryTheater = THEATERS[0];

  // Use only the 14 Instagram Portrait (4:5) posters from gallery
  const rawPosters = (
    featuredMovie?.gallery?.length
      ? featuredMovie.gallery
      : [featuredMovie?.poster]
  ).filter(Boolean);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const totalSlides = rawPosters.length;

  useEffect(() => {
    if (totalSlides <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 3200);
    return () => clearInterval(timer);
  }, [totalSlides, isPaused]);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  };

  const getRelativeOffset = (index) => {
    let diff = index - activeIndex;
    if (diff > totalSlides / 2) diff -= totalSlides;
    if (diff < -totalSlides / 2) diff += totalSlides;
    return diff;
  };

  const globalMarkets = [
    {
      region: "United Kingdom",
      code: "UK",
      platform: "Amazon Prime Video",
      cities: "London • Birmingham",
      status: "Strong International Streaming & Response",
    },
    {
      region: "United States",
      code: "USA",
      platform: "Amazon Prime Video",
      cities: "Dallas • Bay Area",
      status: "Rave Overseas Audience Reception",
    },
    {
      region: "Japan",
      code: "JPN",
      platform: "Amazon Prime Video",
      cities: "Tokyo • Yokohama",
      status: "Trending Across International Viewers",
    },
    {
      region: "Dubai, UAE",
      code: "DXB",
      platform: "Amazon Prime Video",
      cities: "Dubai • Abu Dhabi",
      status: "Rave Response & Strong Streaming Viewership",
    },
  ];

  return (
    <div className="min-h-screen bg-black text-white pb-20 overflow-x-hidden">
      {/* Edge-to-Edge Center-Scale Instagram Portrait (4:5) Poster Carousel */}
      <section
        className="relative w-full pt-8 pb-12 sm:pt-12 sm:pb-16 bg-black border-b border-white/10 overflow-hidden"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Subtle Crimson Ambient Glow Behind Active Poster */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-[340px] sm:w-[520px] h-[340px] sm:h-[520px] rounded-full bg-[#DC1C24]/15 blur-[130px]" />
        </div>

        {/* Left & Right Edge Black Vignettes */}
        <div className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-28 lg:w-48 bg-gradient-to-r from-black via-black/75 to-transparent z-20" />
        <div className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-28 lg:w-48 bg-gradient-to-l from-black via-black/75 to-transparent z-20" />

        {/* Carousel Track */}
        <div className="relative h-[380px] sm:h-[460px] md:h-[520px] flex items-center justify-center select-none">
          {rawPosters.map((poster, index) => {
            const offset = getRelativeOffset(index);
            const absOffset = Math.abs(offset);

            if (absOffset > 2) return null;

            const isCenter = offset === 0;
            const scale = isCenter ? 1 : absOffset === 1 ? 0.82 : 0.66;
            const opacity = isCenter ? 1 : absOffset === 1 ? 0.55 : 0.25;
            const zIndex = 30 - absOffset * 10;
            const translateX = offset * 68;

            return (
              <div
                key={index}
                onClick={() =>
                  isCenter
                    ? navigate(`/movie/${featuredMovie.id}`)
                    : setActiveIndex(index)
                }
                style={{
                  transform: `translateX(${translateX}%) scale(${scale})`,
                  opacity,
                  zIndex,
                }}
                className={`absolute aspect-[4/5] w-60 sm:w-72 md:w-80 rounded-2xl overflow-hidden bg-black transition-all duration-500 ease-out cursor-pointer ${
                  isCenter
                    ? "border-2 border-[#DC1C24]/70 shadow-[0_25px_70px_rgba(220,28,36,0.28)]"
                    : "border border-white/10 shadow-2xl"
                }`}
              >
                <img
                  src={poster}
                  alt={`${featuredMovie?.title || "C.O.D.E"} slide ${index + 1}`}
                  className="w-full h-full object-cover object-center"
                />

                {/* Center Slide Subtle Bottom CTA Overlay */}
                {isCenter && (
                  <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black via-black/70 to-transparent flex items-center justify-between">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-[#EF232C] font-bold">
                        Worldwide Sensation
                      </p>
                      <h2 className="text-lg font-extrabold tracking-wide text-white">
                        {featuredMovie.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/movie/${featuredMovie.id}`);
                      }}
                      className="bg-[#DC1C24] hover:bg-[#EF232C] text-white text-xs font-bold px-3.5 py-2 rounded-full shadow-lg shadow-black/80 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Book</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Prev / Next Navigation Arrows */}
          {totalSlides > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous poster"
                className="absolute left-3 sm:left-8 z-40 w-10 h-10 rounded-full bg-black/80 hover:bg-[#DC1C24] border border-white/15 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next poster"
                className="absolute right-3 sm:right-8 z-40 w-10 h-10 rounded-full bg-black/80 hover:bg-[#DC1C24] border border-white/15 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Slide Indicator Dots */}
        {totalSlides > 1 && (
          <div className="mt-5 flex items-center justify-center gap-1.5 z-30 relative">
            {rawPosters.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex
                    ? "w-6 bg-[#DC1C24]"
                    : "w-1.5 bg-zinc-700 hover:bg-zinc-500"
                }`}
              />
            ))}
          </div>
        )}
      </section>

      {/* Now Showing Featured Card */}
      <section className="max-w-7xl mx-auto px-4 mt-12">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#DC1C24]" />
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-wide">
              Now Showing in {selectedCity}
            </h2>
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#EF232C] bg-[#DC1C24]/15 border border-[#DC1C24]/40 px-3 py-1 rounded-full">
            Special Premiere
          </span>
        </div>

        <div
          onClick={() => navigate(`/movie/${featuredMovie.id}`)}
          className="group relative rounded-2xl overflow-hidden border border-white/10 hover:border-[#DC1C24]/60 bg-zinc-950 transition cursor-pointer shadow-2xl"
        >
          {/* Blurred Widescreen Backdrop using code 2.jpg */}
          <div
            className="absolute inset-0 bg-cover bg-center opacity-35 group-hover:opacity-45 group-hover:scale-105 transition duration-500"
            style={{
              backgroundImage: `url(${
                featuredMovie.nowShowingBanner || featuredMovie.banner
              })`,
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-black/45" />

          <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row gap-6 sm:gap-8 items-center sm:items-start">
            {/* 4:5 Portrait Poster Thumbnail */}
            <div className="w-40 sm:w-48 aspect-[4/5] shrink-0 rounded-xl overflow-hidden border border-[#DC1C24]/40 shadow-2xl bg-black">
              <img
                src={featuredMovie.poster}
                alt={featuredMovie.title}
                className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
              />
            </div>

            {/* Movie & Screening Details */}
            <div className="flex-1 space-y-4 text-center sm:text-left">
              <div className="space-y-1">
                <h3 className="text-2xl sm:text-3xl font-extrabold tracking-wide group-hover:text-[#EF232C] transition">
                  {featuredMovie.title}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400">
                  {featuredMovie.language} • {featuredMovie.certificate} •{" "}
                  {featuredMovie.genre.join(", ")}
                </p>
              </div>

              <p className="text-zinc-300 text-sm max-w-2xl leading-relaxed">
                {featuredMovie.synopsis}
              </p>

              <div className="flex flex-wrap justify-center sm:justify-start gap-4 text-xs sm:text-sm text-zinc-300 pt-1">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#DC1C24]" />
                  {featuredMovie.duration}
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#DC1C24]" />
                  {featuredMovie.releaseDate}
                </span>
                {primaryTheater && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#DC1C24]" />
                    {primaryTheater.name}
                  </span>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-4">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/movie/${featuredMovie.id}`);
                  }}
                  className="bg-[#DC1C24] hover:bg-[#EF232C] text-white font-bold text-sm px-6 py-3 rounded-xl shadow-lg shadow-[#DC1C24]/30 flex items-center gap-2 transition cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Book Tickets • ₹{primaryTheater?.price || 150}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* International Release & Amazon Prime Video Showcase (Centered Poster + Flags Below) */}
      <section className="max-w-7xl mx-auto px-4 mt-14">
        <div className="relative rounded-2xl overflow-hidden border border-[#DC1C24]/30 bg-zinc-950 p-6 sm:p-10 shadow-2xl">
          {/* Subtle Crimson Glow */}
          <div className="pointer-events-none absolute top-10 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-[#DC1C24]/15 blur-3xl" />

          {/* Centered International Prime Video Poster + Centered Copy */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-2xl mx-auto pb-8 border-b border-white/10">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#EF232C] bg-[#DC1C24]/15 border border-[#DC1C24]/40 px-3.5 py-1 rounded-full mb-6">
              <Globe className="w-3.5 h-3.5" />
              <span>International Release • Amazon Prime Video</span>
            </div>

            {featuredMovie?.internationalPoster && (
              <div className="w-44 sm:w-52 aspect-[3/4] mx-auto rounded-2xl overflow-hidden border-2 border-[#DC1C24]/50 shadow-[0_20px_50px_rgba(220,28,36,0.3)] bg-black mb-6">
                <img
                  src={featuredMovie.internationalPoster}
                  alt="C.O.D.E Now Streaming on Amazon Prime Video in USA, UK & Japan"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <h2 className="text-xl sm:text-2xl font-extrabold tracking-wide text-white">
              Making Waves Across UK, USA, Japan &amp; Dubai
            </h2>

            <p className="text-sm text-zinc-400 leading-relaxed mt-2.5">
              After earning tremendous international response across the{" "}
              <span className="text-white font-semibold">
                UK, USA, Japan, and Dubai
              </span>{" "}
              on{" "}
              <span className="text-white font-semibold">
                Amazon Prime Video
              </span>
              ,
              <br />
              <span className="text-white font-semibold">C.O.D.E</span> now
              arrives for its exclusive Bengaluru theatre experience.
            </p>

            <div className="mt-4 inline-flex items-center gap-2.5 bg-black/80 border border-white/10 rounded-xl px-4 py-2.5">
              <TrendingUp className="w-4 h-4 text-[#DC1C24]" />
              <span className="text-xs font-bold text-white">
                4 Countries • Overwhelming Worldwide Reception
              </span>
            </div>
          </div>

          {/* Below Centered Poster: 4 International Country Cards with Flags */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            {globalMarkets.map((market) => (
              <div
                key={market.code}
                className="rounded-xl bg-black/85 border border-white/10 hover:border-[#DC1C24]/60 p-4 transition flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CountryFlag code={market.code} />
                    <span className="text-xs font-extrabold tracking-widest uppercase text-[#EF232C]">
                      {market.code}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-400">
                    ● Doing Great
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-white">
                    {market.region}
                  </h3>
                  <p className="text-xs text-zinc-300 font-medium mt-1">
                    {market.platform}
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">{market.cities}</p>
                </div>

                <p className="text-xs font-semibold text-zinc-300 pt-2 border-t border-white/10">
                  {market.status}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
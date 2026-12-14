import { useNavigate } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Clock3, MapPin, Ticket } from "lucide-react";
import { MOVIES, SHOW_DATES, THEATERS } from "../data/mockdata";

export default function Home({ selectedCity }) {
  const navigate = useNavigate();
  const featuredMovie = MOVIES[0];
  const theater = THEATERS.find(
    (item) => !selectedCity || item.city.toLowerCase() === selectedCity.toLowerCase()
  ) || THEATERS[0];
  const showDate = SHOW_DATES[0];

  return (
    <main className="min-h-screen bg-[#12110f] text-[#f3eee6]">
      {featuredMovie && (
        <section className="relative isolate overflow-hidden border-b border-white/10">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_42%,rgba(153,58,41,0.18),transparent_44%)]" />
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1fr_0.85fr] lg:gap-16 lg:px-10 lg:py-20">
            <div className="order-2 max-w-2xl lg:order-1">
              <p className="mb-7 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#d4a18e]">
                <span className="h-px w-8 bg-[#b84a34]" />
                In theatres · {selectedCity || theater?.city || "Bengaluru"}
              </p>
              <h1 className="font-serif text-6xl leading-[0.92] tracking-tight sm:text-7xl lg:text-8xl">{featuredMovie.title}</h1>
              <p className="mt-6 text-sm tracking-wide text-[#c1b9ae] sm:text-base">
                {featuredMovie.language} <span className="mx-2 text-[#8c8177]">/</span>
                {featuredMovie.certificate} <span className="mx-2 text-[#8c8177]">/</span>
                {featuredMovie.duration} <span className="mx-2 text-[#8c8177]">/</span>
                {featuredMovie.genre?.join(" · ")}
              </p>
              <p className="mt-7 max-w-lg text-base leading-7 text-[#c7c0b6] sm:text-lg sm:leading-8">{featuredMovie.synopsis}</p>
              <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4 text-sm text-[#b8afa5]">
                <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[#c66a51]" />{showDate?.fullDate || featuredMovie.releaseDate}</span>
                {theater && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-[#c66a51]" />{theater.name}</span>}
              </div>
              <button type="button" onClick={() => navigate(`/movie/${featuredMovie.id}`)} className="mt-10 inline-flex items-center gap-3 bg-[#a94632] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#bd5840] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d28a74]">
                <Ticket className="h-4 w-4" /> Choose a show <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>

            <button type="button" onClick={() => navigate(`/movie/${featuredMovie.id}`)} aria-label={`View showtimes for ${featuredMovie.title}`} className="group order-1 mx-auto w-full max-w-[430px] text-left lg:order-2 lg:max-w-none">
              <div className="relative overflow-hidden bg-[#201c19] shadow-[0_28px_70px_rgba(0,0,0,0.4)]">
                <img src={featuredMovie.poster} alt={`${featuredMovie.title} film poster`} className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.025]" />
                <span className="absolute bottom-4 left-4 bg-[#12110f]/85 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-[#efe6dc] backdrop-blur-sm">Featured film</span>
              </div>
              <div className="mt-3 flex items-center justify-between border-b border-white/15 pb-3 text-xs tracking-wide text-[#a79d92]">
                <span>Film poster</span><span className="transition group-hover:text-[#e2a08d]">View film <span aria-hidden="true">↗</span></span>
              </div>
            </button>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
        <div className="mb-7 flex items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-[#c66a51]">The programme</p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl">Now showing</h2>
          </div>
          <span className="pb-1 text-xs text-[#91877d]">{MOVIES.length} {MOVIES.length === 1 ? "film" : "films"}</span>
        </div>

        {MOVIES.length ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 sm:gap-x-7 lg:grid-cols-4">
            {MOVIES.map((movie) => (
              <button key={movie.id} type="button" onClick={() => navigate(`/movie/${movie.id}`)} className="group min-w-0 text-left">
                <div className="relative overflow-hidden bg-[#201c19]">
                  {movie.poster ? (
                    <img src={movie.poster} alt={`${movie.title} film poster`} loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="flex aspect-[4/5] items-center justify-center bg-[#29231f] px-3 text-center font-serif text-2xl text-[#d3c2b5]">{movie.title}</div>
                  )}
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-[#12110f]/90 px-2.5 py-1.5 text-[10px] uppercase tracking-wider text-[#f0e8df] opacity-0 transition group-hover:opacity-100"><Ticket className="h-3 w-3" /> Book</span>
                </div>
                <div className="flex items-start justify-between gap-2 border-b border-white/10 py-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-serif text-xl text-[#f3eee6] transition group-hover:text-[#e2a08d] sm:text-2xl">{movie.title}</h3>
                    <p className="mt-1 truncate text-xs text-[#9f958b]">{[movie.language, movie.genre?.[0], movie.duration].filter(Boolean).join(" · ")}</p>
                  </div>
                  <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#a89b8e] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#d08770]" />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="py-10 text-sm text-[#b8afa5]">No films are listed yet.</p>
        )}
      </section>

      {theater && (
        <section className="mx-auto max-w-7xl px-5 pb-12 sm:px-8 sm:pb-16 lg:px-10">
          <div className="grid gap-6 border-y border-white/10 py-7 sm:grid-cols-[0.8fr_1.2fr] sm:items-center sm:gap-12">
            <div>
              <p className="text-[10px] uppercase tracking-[0.24em] text-[#c66a51]">Plan your visit</p>
              <h2 className="mt-3 font-serif text-3xl sm:text-4xl">A seat for the story.</h2>
            </div>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2 text-sm text-[#b8afa5]">
                <p className="flex items-center gap-2 text-[#eee7de]"><MapPin className="h-4 w-4 text-[#c66a51]" />{theater.name}</p>
                <p className="pl-6">{theater.location}</p>
                {theater.timings?.length > 0 && <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#c66a51]" />{theater.timings.join(" · ")}</p>}
              </div>
              {featuredMovie && <button type="button" onClick={() => navigate(`/movie/${featuredMovie.id}`)} className="inline-flex shrink-0 items-center gap-2 border border-white/20 px-5 py-3 text-sm text-[#f0e8df] transition hover:border-[#c66a51] hover:text-white">See showtimes <ArrowUpRight className="h-4 w-4" /></button>}
            </div>
          </div>
        </section>
      )}
      <footer className="mx-auto max-w-7xl px-5 pb-10 text-xs text-[#756e66] sm:px-8 lg:px-10">Cinepass <span className="mx-2">·</span>{selectedCity || theater?.city || "Bengaluru"}</footer>
    </main>
  );
}

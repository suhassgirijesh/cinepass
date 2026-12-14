import { useNavigate } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Clock3, MapPin, Ticket } from "lucide-react";
import { MOVIES, SHOW_DATES, THEATERS } from "../data/mockdata";

export default function Home({ selectedCity }) {
  const navigate = useNavigate();
  const movie = MOVIES[0];
  const theater = THEATERS.find(
    (item) => !selectedCity || item.city.toLowerCase() === selectedCity.toLowerCase()
  ) || THEATERS[0];
  const showDate = SHOW_DATES[0];

  if (!movie) return null;

  return (
    <main className="min-h-screen bg-[#12110f] text-[#f3eee6]">
      <section className="relative isolate overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_42%,rgba(153,58,41,0.18),transparent_44%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1fr_0.85fr] lg:gap-16 lg:px-10 lg:py-20">
          <div className="order-2 max-w-2xl lg:order-1">
            <p className="mb-7 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#d4a18e]">
              <span className="h-px w-8 bg-[#b84a34]" />
              In theatres · {selectedCity || theater?.city || "Bengaluru"}
            </p>
            <h1 className="font-serif text-6xl leading-[0.92] tracking-tight sm:text-7xl lg:text-8xl">
              {movie.title}
            </h1>
            <p className="mt-6 text-sm tracking-wide text-[#c1b9ae] sm:text-base">
              {movie.language} <span className="mx-2 text-[#8c8177]">/</span>
              {movie.certificate} <span className="mx-2 text-[#8c8177]">/</span>
              {movie.duration} <span className="mx-2 text-[#8c8177]">/</span>
              {movie.genre?.join(" · ")}
            </p>
            <p className="mt-7 max-w-lg text-base leading-7 text-[#c7c0b6] sm:text-lg sm:leading-8">
              {movie.synopsis}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4 text-sm text-[#b8afa5]">
              <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[#c66a51]" />{showDate?.fullDate || movie.releaseDate}</span>
              {theater && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-[#c66a51]" />{theater.name}</span>}
            </div>
            <button
              type="button"
              onClick={() => navigate(`/movie/${movie.id}`)}
              className="mt-10 inline-flex items-center gap-3 bg-[#a94632] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#bd5840] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d28a74]"
            >
              <Ticket className="h-4 w-4" /> Choose a show <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate(`/movie/${movie.id}`)}
            aria-label={`View showtimes for ${movie.title}`}
            className="group order-1 mx-auto w-full max-w-[430px] text-left lg:order-2 lg:max-w-none"
          >
            <div className="relative overflow-hidden bg-[#201c19] shadow-[0_28px_70px_rgba(0,0,0,0.4)]">
              <img src={movie.poster} alt={`${movie.title} film poster`} className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.025]" />
              <span className="absolute bottom-4 left-4 bg-[#12110f]/85 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-[#efe6dc] backdrop-blur-sm">Now showing</span>
            </div>
            <div className="mt-3 flex items-center justify-between border-b border-white/15 pb-3 text-xs tracking-wide text-[#a79d92]">
              <span>Film poster</span><span className="transition group-hover:text-[#e2a08d]">View film <span aria-hidden="true">↗</span></span>
            </div>
          </button>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
        <div className="grid gap-8 border-y border-white/10 py-8 sm:grid-cols-[0.8fr_1.2fr] sm:items-center sm:gap-12">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-[#c66a51]">Plan your visit</p>
            <h2 className="mt-3 font-serif text-3xl sm:text-4xl">A seat for the story.</h2>
          </div>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 text-sm text-[#b8afa5]">
              <p className="flex items-center gap-2 text-[#eee7de]"><MapPin className="h-4 w-4 text-[#c66a51]" />{theater?.name || "Theatre details"}</p>
              <p className="pl-6">{theater?.location || selectedCity}</p>
              {theater?.timings?.length > 0 && <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#c66a51]" />{theater.timings.join(" · ")}</p>}
            </div>
            <button type="button" onClick={() => navigate(`/movie/${movie.id}`)} className="inline-flex shrink-0 items-center gap-2 border border-white/20 px-5 py-3 text-sm text-[#f0e8df] transition hover:border-[#c66a51] hover:text-white">
              See showtimes <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
      <footer className="mx-auto max-w-7xl px-5 pb-10 text-xs text-[#756e66] sm:px-8 lg:px-10">
        <span>Cinepass</span><span className="mx-2">·</span><span>{selectedCity || theater?.city || "Bengaluru"}</span>
      </footer>
    </main>
  );
}

import { useEffect, useState } from "react";
import { CheckCircle2, Clapperboard, Send, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { formatShowDateLong, formatShowTime } from "../utils/showSchedule";
import StrieveGridBadge from "../components/StrieveGridBadge";

const RATING_LABELS = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Loved it",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Feedback({ user }) {
  const [name, setName] = useState(() => user?.user_metadata?.full_name || "");
  const [email, setEmail] = useState(() => user?.email || "");
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [showLabel, setShowLabel] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [showOptions, setShowOptions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    supabase
      .from("shows")
      .select("id,movie_title,show_date,show_time")
      .eq("is_active", true)
      .order("show_date")
      .order("show_time")
      .then(({ data }) => {
        if (!active || !data?.length) return;
        setShowOptions(
          data.map((show) => ({
            id: show.id,
            label: `${show.movie_title} · ${formatShowDateLong(show.show_date)} · ${formatShowTime(show.show_time)}`,
          }))
        );
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMsg("");

    // Silent honeypot drop for simple bots.
    if (honeypot.trim()) {
      setSubmitted(true);
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedMessage = message.trim();
    const trimmedShow = showLabel.trim();

    if (!trimmedName || trimmedName.length > 120) {
      setErrorMsg("Please enter your name (up to 120 characters).");
      return;
    }
    if (trimmedEmail && (!EMAIL_PATTERN.test(trimmedEmail) || trimmedEmail.length > 254)) {
      setErrorMsg("Please enter a valid email address, or leave it blank.");
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setErrorMsg("Please select a rating between 1 and 5 stars.");
      return;
    }
    if (!trimmedMessage || trimmedMessage.length > 2000) {
      setErrorMsg("Please write your feedback (up to 2,000 characters).");
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from("feedbacks").insert({
      name: trimmedName,
      email: trimmedEmail || null,
      rating,
      show_label: trimmedShow || null,
      message: trimmedMessage,
      user_id: user?.id || null,
      is_reviewed: false,
    });
    setSubmitting(false);

    if (error) {
      setErrorMsg("Could not submit your feedback right now. Please try again.");
      return;
    }

    setSubmitted(true);
    setMessage("");
  };

  const resetForm = () => {
    setSubmitted(false);
    setRating(5);
    setHoverRating(0);
    setShowLabel("");
    setMessage("");
    setErrorMsg("");
  };

  const activeStars = hoverRating || rating;

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#08080a] px-4 py-8 text-white sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-xl flex-1">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center border border-[#ff1736]/70 text-[#ff5368]">
              <Clapperboard className="h-4 w-4" />
            </div>
            <span className="text-lg font-semibold tracking-[0.16em]">
              <span className="text-white">CINE</span>
              <span className="text-[#ff233d]">PASS</span>
            </span>
          </div>
          <span className="rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            Feedback
          </span>
        </div>

        {submitted ? (
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-7 text-center shadow-2xl sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="mt-5 text-2xl font-black tracking-tight sm:text-3xl">
              Thank you for your feedback!
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-400">
              Your response has been saved securely and shared with the CinePass team.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
              >
                Submit another response
              </button>
              <Link
                to="/"
                className="rounded-lg bg-[#ff1736] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#d90024]"
              >
                Visit CinePass
              </Link>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl sm:p-8">
            <header className="border-b border-zinc-800/80 pb-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff233d]">
                Share your experience
              </p>
              <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                Audience Feedback
              </h1>
              <p className="mt-2 text-xs leading-5 text-zinc-400 sm:text-sm">
                Tell us what you loved about the screening, booking experience, or anything we can improve.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {/* Honeypot field for simple automated spam */}
              <div className="hidden" aria-hidden="true">
                <label>
                  Company
                  <input
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(event) => setHoneypot(event.target.value)}
                  />
                </label>
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-300">
                  Overall rating *
                </span>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Overall rating">
                    {[1, 2, 3, 4, 5].map((value) => {
                      const filled = value <= activeStars;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={rating === value}
                          aria-label={`${value} ${value === 1 ? "star" : "stars"} - ${RATING_LABELS[value]}`}
                          onMouseEnter={() => setHoverRating(value)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => setRating(value)}
                          className="rounded-lg p-1.5 transition hover:bg-zinc-900 cursor-pointer"
                        >
                          <Star
                            className={`h-7 w-7 transition ${
                              filled
                                ? "fill-amber-400 text-amber-400"
                                : "text-zinc-600"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-semibold text-amber-300">
                    {RATING_LABELS[activeStars]} ({activeStars}/5)
                  </span>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-zinc-300">
                  Your name *
                  <input
                    required
                    type="text"
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Enter your name"
                    className="mt-1.5 block w-full rounded-lg border border-zinc-800 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]"
                  />
                </label>

                <label className="block text-xs font-semibold text-zinc-300">
                  Email <span className="font-normal text-zinc-500">(optional)</span>
                  <input
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 block w-full rounded-lg border border-zinc-800 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]"
                  />
                </label>
              </div>

              {showOptions.length > 0 && (
                <label className="block text-xs font-semibold text-zinc-300">
                  Which show did you attend? <span className="font-normal text-zinc-500">(optional)</span>
                  <select
                    value={showLabel}
                    onChange={(event) => setShowLabel(event.target.value)}
                    className="mt-1.5 block w-full rounded-lg border border-zinc-800 bg-black px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff1736]"
                  >
                    <option value="">General feedback</option>
                    {showOptions.map((option) => (
                      <option key={option.id} value={option.label}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block text-xs font-semibold text-zinc-300">
                Your feedback *
                <textarea
                  required
                  rows={5}
                  maxLength={2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Share your thoughts on the movie, sound, booking process, or venue…"
                  className="mt-1.5 block w-full resize-y rounded-lg border border-zinc-800 bg-black px-3.5 py-2.5 text-sm leading-6 text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]"
                />
                <span className="mt-1 block text-right text-[11px] font-normal text-zinc-500">
                  {message.length}/2000
                </span>
              </label>

              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#ff1736] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#d90024] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Submitting…" : "Submit Feedback"}
              </button>
            </form>
          </section>
        )}
      </div>

      <footer className="mt-10 flex flex-col items-center gap-3 text-center">
        <StrieveGridBadge compact />
        <Link to="/" className="text-[11px] text-zinc-500 transition hover:text-zinc-300">
          Back to cinepass.shop
        </Link>
      </footer>
    </div>
  );
}

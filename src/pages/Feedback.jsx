import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  Clapperboard,
  Film,
  Send,
  Star,
  Volume2,
  VolumeX,
  X,
  CheckCircle2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { formatShowDateLong, formatShowTime } from "../utils/showSchedule";
import "./feedback.css";

const DRAFT_KEY = "cinepass_feedback_draft_v1";
const SOUND_KEY = "cinepass_feedback_sound_v1";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const STEPS = [
  { id: "vibe", label: "Vibe" },
  { id: "moments", label: "Moments" },
  { id: "you", label: "You" },
  { id: "note", label: "Note" },
];

const RATING_META = {
  1: { word: "Rough", sub: "Tell us what went wrong so we fix it fast." },
  2: { word: "Okay", sub: "Room to make this screening way better." },
  3: { word: "Good", sub: "Solid night — let us know what to sharpen." },
  4: { word: "Great", sub: "Glad you had a strong time at CinePass!" },
  5: { word: "Fire!", sub: "Full house energy. Thanks for coming!" },
};

const LOVE_TAGS = [
  "Story & twists",
  "Sound & BGM",
  "Visuals & camera",
  "Acting",
  "Pacing",
  "Seat comfort",
  "Smooth booking",
  "Fast QR check-in",
];

const FIX_TAGS = [
  "Sound / volume",
  "Screen / brightness",
  "Seat comfort",
  "Story & pacing",
  "Booking flow",
  "Entry queue",
  "AC / venue",
  "Show timing",
];

const HEARD_OPTIONS = ["Instagram", "A friend", "WhatsApp", "Other"];

const NOTE_STARTERS = [
  "Best scene was ",
  "Sound & visuals felt ",
  "Booking & check-in was ",
  "One thing to improve: ",
];

function playRetroSound(type, enabled) {
  if (!enabled || typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq, duration, wave = "square", startOffset = 0, gainVal = 0.04) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(gainVal, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    if (type === "tick") playTone(520, 0.045, "square", 0, 0.03);
    else if (type === "pick") playTone(680, 0.055, "square", 0, 0.03);
    else if (type === "error") {
      playTone(210, 0.09, "sawtooth", 0, 0.045);
      playTone(160, 0.12, "sawtooth", 0.08, 0.045);
      navigator.vibrate?.([30, 50, 30]);
    } else if (type === "win") {
      playTone(523.25, 0.09, "square", 0, 0.04);
      playTone(659.25, 0.09, "square", 0.08, 0.04);
      playTone(783.99, 0.09, "square", 0.16, 0.04);
      playTone(1046.5, 0.24, "square", 0.24, 0.045);
      navigator.vibrate?.([20, 40, 60]);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio errors on locked browsers.
  }
}

function readDraft() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

function TicketPreview({ rating, showLabel, tags, name, heardFrom, message, isPrinted, refCode }) {
  const meta = RATING_META[rating] || RATING_META[5];
  const shortShow = showLabel ? showLabel.split(" · ")[0] : "C.O.D.E Screening";
  const showDatePart = showLabel ? showLabel.split(" · ").slice(1).join(" · ") : "CinePass Bengaluru";

  return (
    <div className="fb-tkt">
      <div className="fb-tkt-header">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#ff5368]">
              <Clapperboard className="h-3 w-3" />
              CinePass · Feedback Stub
            </p>
            <p className="mt-2 truncate text-xl font-black leading-tight text-white">
              {shortShow}
            </p>
            <p className="mt-1 text-xs text-zinc-400">{showDatePart}</p>
          </div>
          <div className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-center">
            <span className="block text-2xl font-black leading-none tabular-nums text-amber-300">{rating}</span>
            <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-amber-200/80">/ 5</span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`h-4 w-4 ${
                  n <= rating ? "fill-amber-400 text-amber-400" : "text-zinc-600"
                }`}
              />
            ))}
          </div>
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-200">
            {meta.word}
          </span>
        </div>
      </div>

      <div className="fb-tkt-perf" aria-hidden="true" />

      <div className="fb-tkt-body space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Audience Voice
            </span>
            <p className="mt-0.5 truncate text-base font-bold text-white">
              {name.trim() || "Your Name"}
            </p>
          </div>
          {isPrinted && (
            <span className="fb-tkt-stamp shrink-0">
              <CheckCircle2 className="h-3 w-3" />
              Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-xs">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Highlights
            </span>
            <strong className="mt-0.5 block font-semibold text-zinc-200">
              {tags.length ? `${tags.length} selected` : "Optional"}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Found via
            </span>
            <strong className="mt-0.5 block font-semibold text-zinc-200">
              {heardFrom || "—"}
            </strong>
          </div>
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
            {tags.slice(0, 6).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-[#ff1736]/35 bg-[#ff1736]/12 px-2.5 py-0.5 text-[10px] font-semibold text-rose-200"
              >
                {tag}
              </span>
            ))}
            {tags.length > 6 && (
              <span className="px-1 py-0.5 text-[10px] font-semibold text-zinc-500">
                +{tags.length - 6}
              </span>
            )}
          </div>
        )}

        <div className="border-t border-white/10 pt-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            Note preview
          </span>
          <p className="mt-1 line-clamp-3 min-h-[3.2rem] text-xs leading-5 text-zinc-300">
            {message.trim() || "Your message will appear live on this stub as you write…"}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-dashed border-white/15 pt-3 font-mono text-[10px] uppercase text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <Film className="h-3 w-3 text-[#ff5368]" />
            {refCode || "PREVIEW"}
          </span>
          <span>CINEPASS.SHOP</span>
        </div>
      </div>
    </div>
  );
}

export default function Feedback({ user }) {
  const initialDraft = useMemo(() => readDraft(), []);
  const [step, setStep] = useState(() =>
    typeof initialDraft?.step === "number" && initialDraft.step >= 0 && initialDraft.step < STEPS.length
      ? initialDraft.step
      : 0
  );
  const [rating, setRating] = useState(() =>
    Number.isInteger(initialDraft?.rating) && initialDraft.rating >= 1 && initialDraft.rating <= 5
      ? initialDraft.rating
      : 5
  );
  const [showLabel, setShowLabel] = useState(() =>
    typeof initialDraft?.showLabel === "string" ? initialDraft.showLabel : ""
  );
  const [tagTab, setTagTab] = useState(() =>
    typeof initialDraft?.rating === "number" && initialDraft.rating <= 3 ? "fix" : "love"
  );
  const [tags, setTags] = useState(() =>
    Array.isArray(initialDraft?.tags) ? initialDraft.tags.slice(0, 8) : []
  );
  const [name, setName] = useState(
    () => (typeof initialDraft?.name === "string" && initialDraft.name) || user?.user_metadata?.full_name || ""
  );
  const [email, setEmail] = useState(
    () => (typeof initialDraft?.email === "string" && initialDraft.email) || user?.email || ""
  );
  const [heardFrom, setHeardFrom] = useState(() =>
    typeof initialDraft?.heardFrom === "string" ? initialDraft.heardFrom : ""
  );
  const [message, setMessage] = useState(() =>
    typeof initialDraft?.message === "string" ? initialDraft.message : ""
  );
  const [honeypot, setHoneypot] = useState("");
  const [showOptions, setShowOptions] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState("");
  const [nudgeToggle, setNudgeToggle] = useState(0);
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return sessionStorage.getItem(SOUND_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const formRef = useRef(null);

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

  useEffect(() => {
    if (submittedRef) return;
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ step, rating, showLabel, tags, name, email, heardFrom, message })
      );
    } catch {
      // Storage may be unavailable.
    }
  }, [step, rating, showLabel, tags, name, email, heardFrom, message, submittedRef]);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem(SOUND_KEY, next ? "on" : "off");
      } catch {
        // Ignore.
      }
      if (next) playRetroSound("tick", true);
      return next;
    });
  };

  const triggerNudge = useCallback(() => {
    setNudgeToggle((n) => (n === 1 ? 2 : 1));
    playRetroSound("error", soundOn);
  }, [soundOn]);

  const setSafeRating = useCallback(
    (next) => {
      if (next < 1 || next > 5) {
        triggerNudge();
        return;
      }
      setRating(next);
      setTagTab(next <= 3 ? "fix" : "love");
      playRetroSound("tick", soundOn);
    },
    [soundOn, triggerNudge]
  );

  // Keyboard arrow adjustment on Step 1 (rating)
  useEffect(() => {
    if (submittedRef || step !== 0) return undefined;
    const handleKey = (event) => {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") {
        event.preventDefault();
        setSafeRating(rating + 1);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
        event.preventDefault();
        setSafeRating(rating - 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [step, rating, submittedRef, setSafeRating]);

  const toggleTag = (tag) => {
    playRetroSound("pick", soundOn);
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag);
      if (prev.length >= 8) {
        triggerNudge();
        return prev;
      }
      return [...prev, tag];
    });
  };

  const appendStarter = (starter) => {
    playRetroSound("pick", soundOn);
    setErrors((prev) => ({ ...prev, message: "" }));
    setMessage((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return starter;
      if (trimmed.length + starter.length + 2 > 2000) return prev;
      return `${trimmed}\n${starter}`;
    });
  };

  const validateStep = (targetStep) => {
    const nextErrors = {};
    if (targetStep === 2) {
      const trimmedName = name.trim();
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedName || trimmedName.length > 120) {
        nextErrors.name = "Tell us your name (up to 120 characters).";
      }
      if (trimmedEmail && (!EMAIL_PATTERN.test(trimmedEmail) || trimmedEmail.length > 254)) {
        nextErrors.email = "That email doesn't look right.";
      }
    }
    if (targetStep === 3) {
      const trimmedMessage = message.trim();
      if (!trimmedMessage || trimmedMessage.length > 2000) {
        nextErrors.message = "Write at least a short note before sending.";
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) {
      triggerNudge();
      return;
    }
    if (step < STEPS.length - 1) {
      playRetroSound("tick", soundOn);
      setStep((s) => s + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const goBack = () => {
    if (step === 0) return;
    playRetroSound("tick", soundOn);
    setErrors({});
    setStep((s) => s - 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (step < STEPS.length - 1) {
      goNext();
      return;
    }
    if (!validateStep(2)) {
      setStep(2);
      triggerNudge();
      return;
    }
    if (!validateStep(3)) {
      triggerNudge();
      return;
    }

    if (honeypot.trim()) {
      setSubmittedRef("CP-NOTE");
      return;
    }

    setSubmitting(true);
    setErrors({});
    const { error } = await supabase.from("feedbacks").insert({
      name: name.trim(),
      email: email.trim().toLowerCase() || null,
      rating,
      show_label: showLabel.trim() || null,
      tags: tags.slice(0, 8),
      heard_from: heardFrom.trim() || null,
      message: message.trim(),
      user_id: user?.id || null,
      is_reviewed: false,
    });
    setSubmitting(false);

    if (error) {
      setErrors({ submit: "Could not save your feedback right now. Please try again." });
      triggerNudge();
      return;
    }

    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Ignore.
    }
    const stamp = `CP-${String(Date.now()).slice(-5)}`;
    setSubmittedRef(stamp);
    playRetroSound("win", soundOn);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetAll = () => {
    playRetroSound("tick", soundOn);
    setSubmittedRef("");
    setStep(0);
    setRating(5);
    setTagTab("love");
    setTags([]);
    setShowLabel("");
    setHeardFrom("");
    setMessage("");
    setErrors({});
  };

  const nudgeClass = nudgeToggle === 1 ? "fb-nudge-a" : nudgeToggle === 2 ? "fb-nudge-b" : "";
  const ratingMeta = RATING_META[rating] || RATING_META[5];
  const activeTagList = tagTab === "fix" ? FIX_TAGS : LOVE_TAGS;
  const firstName = name.trim().split(/\s+/)[0] || "friend";
  const summaryLine =
    step === 0
      ? `${rating}/5 · ${ratingMeta.word}`
      : step === 1
        ? `${tags.length} ${tags.length === 1 ? "tag" : "tags"} picked`
        : step === 2
          ? name.trim() || "Add your name"
          : `${message.length}/2000 chars`;

  return (
    <div className="fb-shell">
      <header className="fb-top">
        {step > 0 && !submittedRef ? (
          <button type="button" onClick={goBack} className="fb-icon-btn" aria-label="Previous step">
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : (
          <Link to="/" className="fb-icon-btn" aria-label="Back to CinePass">
            <ChevronLeft className="h-5 w-5" />
          </Link>
        )}

        <nav aria-label="Feedback progress" className="fb-steps">
          {STEPS.map((item, idx) => {
            const state = submittedRef
              ? "done"
              : idx === step
                ? "active"
                : idx < step
                  ? "done"
                  : "todo";
            const clickable = !submittedRef && idx < step;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!clickable}
                data-state={state}
                aria-label={`Step ${idx + 1}: ${item.label}`}
                aria-current={state === "active" ? "step" : undefined}
                onClick={() => {
                  if (clickable) {
                    playRetroSound("tick", soundOn);
                    setErrors({});
                    setStep(idx);
                  }
                }}
                className="fb-step-dot-btn"
              >
                <span className="fb-step-dot" aria-hidden="true" />
                <span className="fb-step-label">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Mute sound effects" : "Enable sound effects"}
            className="fb-icon-btn"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">{soundOn ? "Sound on" : "Muted"}</span>
          </button>
          <Link to="/" className="fb-icon-btn" aria-label="Exit feedback">
            <X className="h-5 w-5" />
          </Link>
        </div>
      </header>

      <main className="fb-stage">
        {submittedRef ? (
          <>
            <div className="fb-print-reveal">
              <TicketPreview
                rating={rating}
                showLabel={showLabel}
                tags={tags}
                name={name}
                heardFrom={heardFrom}
                message={message}
                isPrinted
                refCode={submittedRef}
              />
            </div>

            <div className="fb-step-enter space-y-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                  Feedback saved · {submittedRef}
                </p>
                <h1 className="fb-step-title mt-2.5">
                  Thanks, {firstName}.
                </h1>
                <p className="mt-3 max-w-lg text-sm leading-6 text-zinc-400 sm:text-base">
                  Your review is locked in and sent directly to the CinePass team.
                </p>
              </div>

              <ol className="fb-after-list">
                <li>
                  <p className="text-sm text-zinc-400">
                    <strong className="block text-white">Team reads every note</strong>
                    Ratings, tags, and messages go straight to the CinePass dashboard.
                  </p>
                </li>
                <li>
                  <p className="text-sm text-zinc-400">
                    <strong className="block text-white">Next screenings get sharper</strong>
                    Sound, seating, and entry feedback helps us improve every show.
                  </p>
                </li>
                <li>
                  <p className="text-sm text-zinc-400">
                    <strong className="block text-white">Watched with friends?</strong>
                    Share <span className="font-mono text-[#ff5368]">cinepass.shop/feedback</span> so their take counts too.
                  </p>
                </li>
              </ol>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button type="button" onClick={resetAll} className="fb-btn fb-btn-main">
                  Send another note
                </button>
                <Link to="/" className="fb-btn">
                  Back to CinePass
                </Link>
              </div>
            </div>
          </>
        ) : (
          <>
            <aside className="fb-preview-col" aria-label="Live review stub preview">
              <TicketPreview
                rating={rating}
                showLabel={showLabel}
                tags={tags}
                name={name}
                heardFrom={heardFrom}
                message={message}
                isPrinted={false}
              />
              <p className="mt-3 text-center text-[11px] font-medium text-zinc-500">
                Updates live as you answer
              </p>
            </aside>

            <form ref={formRef} onSubmit={handleSubmit} noValidate className="min-w-0">
              {/* Honeypot */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="fb-company">
                  Company
                  <input
                    id="fb-company"
                    name="company"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(event) => setHoneypot(event.target.value)}
                  />
                </label>
              </div>

              {step === 0 && (
                <section key="step-0" className="fb-step-enter space-y-7">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff5368]">
                      Step 1 of 4 · CinePass Screening
                    </p>
                    <h1 className="fb-step-title mt-2.5">
                      How was the show?
                    </h1>
                    <p className="mt-2.5 text-sm text-zinc-400 sm:text-base">
                      {ratingMeta.sub} Use the buttons or arrow keys.
                    </p>
                  </div>

                  <div className={`flex flex-wrap items-center gap-6 ${nudgeClass}`}>
                    <button
                      type="button"
                      onClick={() => setSafeRating(rating - 1)}
                      disabled={rating <= 1}
                      aria-label="Decrease rating"
                      className="fb-btn fb-btn-round"
                    >
                      −
                    </button>

                    <div className="min-w-[116px] text-center">
                      <output aria-live="polite" className="fb-digit block">
                        {rating}
                      </output>
                      <span className="mt-3 inline-flex items-center rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-0.5 text-xs font-bold uppercase tracking-[0.12em] text-amber-300">
                        {ratingMeta.word}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSafeRating(rating + 1)}
                      disabled={rating >= 5}
                      aria-label="Increase rating"
                      className="fb-btn fb-btn-round fb-btn-main"
                    >
                      +
                    </button>
                  </div>

                  <div className="grid grid-cols-5 gap-2 sm:gap-3" role="radiogroup" aria-label="Select rating from 1 to 5">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={rating === value}
                        data-filled={value <= rating}
                        data-active={value === rating}
                        onClick={() => setSafeRating(value)}
                        className="fb-pip"
                      >
                        <Star className={`h-4 w-4 ${value <= rating ? "fill-current" : ""}`} />
                        <span>{value}</span>
                      </button>
                    ))}
                  </div>

                  {showOptions.length > 0 && (
                    <div className="space-y-2.5 border-t border-white/10 pt-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">
                        Which screening? <span className="font-normal text-zinc-500">(optional)</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          aria-pressed={showLabel === ""}
                          onClick={() => {
                            playRetroSound("pick", soundOn);
                            setShowLabel("");
                          }}
                          className="fb-pick"
                        >
                          General
                        </button>
                        {showOptions.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={showLabel === opt.label}
                            onClick={() => {
                              playRetroSound("pick", soundOn);
                              setShowLabel(opt.label);
                            }}
                            className="fb-pick text-left"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {step === 1 && (
                <section key="step-1" className={`fb-step-enter space-y-6 ${nudgeClass}`}>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff5368]">
                      Step 2 of 4 · Pick up to 8 tags
                    </p>
                    <h1 className="fb-step-title mt-2.5">
                      {rating >= 4
                        ? "What hit the hardest?"
                        : rating === 3
                          ? "What stood out?"
                          : "What should we fix first?"}
                    </h1>
                    <p className="mt-2.5 text-sm text-zinc-400 sm:text-base">
                      Tap every moment that fits — or skip straight ahead.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
                    <button
                      type="button"
                      aria-pressed={tagTab === "love"}
                      data-selected={tagTab === "love"}
                      onClick={() => {
                        playRetroSound("tick", soundOn);
                        setTagTab("love");
                      }}
                      className="fb-pick"
                    >
                      Loved it
                    </button>
                    <button
                      type="button"
                      aria-pressed={tagTab === "fix"}
                      data-selected={tagTab === "fix"}
                      onClick={() => {
                        playRetroSound("tick", soundOn);
                        setTagTab("fix");
                      }}
                      className="fb-pick"
                    >
                      Needs work
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {activeTagList.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={tags.includes(tag)}
                        onClick={() => toggleTag(tag)}
                        className="fb-pick"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                  {tags.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-zinc-400">
                      <span>
                        Selected: <strong className="text-white">{tags.join(" · ")}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playRetroSound("tick", soundOn);
                          setTags([]);
                        }}
                        className="font-semibold text-zinc-400 underline hover:text-white cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </section>
              )}

              {step === 2 && (
                <section key="step-2" className={`fb-step-enter space-y-6 ${nudgeClass}`}>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff5368]">
                      Step 3 of 4 · About you
                    </p>
                    <h1 className="fb-step-title mt-2.5">
                      Who&rsquo;s talking?
                    </h1>
                    <p className="mt-2.5 text-sm text-zinc-400 sm:text-base">
                      Your name shows on the review card. Email stays strictly private to the team.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label htmlFor="fb-name" className="mb-2 block text-xs font-semibold text-zinc-300">
                        Your name *
                      </label>
                      <input
                        id="fb-name"
                        type="text"
                        maxLength={120}
                        autoComplete="name"
                        value={name}
                        aria-invalid={Boolean(errors.name)}
                        onChange={(event) => {
                          setName(event.target.value);
                          if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
                        }}
                        placeholder="e.g. Arjun Rao"
                        className="fb-input"
                      />
                      {errors.name && (
                        <p role="alert" className="fb-err">
                          {errors.name}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="fb-email" className="mb-2 block text-xs font-semibold text-zinc-300">
                        Email <span className="font-normal text-zinc-500">(optional)</span>
                      </label>
                      <input
                        id="fb-email"
                        type="email"
                        maxLength={254}
                        autoComplete="email"
                        value={email}
                        aria-invalid={Boolean(errors.email)}
                        onChange={(event) => {
                          setEmail(event.target.value);
                          if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                        }}
                        placeholder="you@example.com"
                        className="fb-input"
                      />
                      {errors.email && (
                        <p role="alert" className="fb-err">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <span className="block text-xs font-semibold text-zinc-300">
                        Where did you hear about us? <span className="font-normal text-zinc-500">(optional)</span>
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {HEARD_OPTIONS.map((option) => (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={heardFrom === option}
                            onClick={() => {
                              playRetroSound("pick", soundOn);
                              setHeardFrom((prev) => (prev === option ? "" : option));
                            }}
                            className="fb-pick"
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {step === 3 && (
                <section key="step-3" className={`fb-step-enter space-y-6 ${nudgeClass}`}>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff5368]">
                      Step 4 of 4 · Final take
                    </p>
                    <h1 className="fb-step-title mt-2.5">
                      Drop your note.
                    </h1>
                    <p className="mt-2.5 text-sm text-zinc-400 sm:text-base">
                      Honest takes help most — tap a starter below or write freely.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {NOTE_STARTERS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => appendStarter(starter)}
                        className="fb-pick text-xs"
                      >
                        + {starter.trim()}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label htmlFor="fb-message" className="mb-2 block text-xs font-semibold text-zinc-300">
                      Your feedback *
                    </label>
                    <textarea
                      id="fb-message"
                      rows={5}
                      maxLength={2000}
                      value={message}
                      aria-invalid={Boolean(errors.message)}
                      onChange={(event) => {
                        setMessage(event.target.value);
                        if (errors.message) setErrors((prev) => ({ ...prev, message: "" }));
                      }}
                      placeholder="Write anything about the film, sound, seats, booking, or venue…"
                      className="fb-input resize-y leading-6"
                    />
                    <div className="mt-2 flex items-start justify-between gap-2">
                      <div>
                        {errors.message && (
                          <p role="alert" className="fb-err mt-0">
                            {errors.message}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-xs text-zinc-500">
                        {message.length}/2000
                      </span>
                    </div>
                  </div>

                  {errors.submit && (
                    <p role="alert" className="fb-err">
                      {errors.submit}
                    </p>
                  )}
                </section>
              )}

              <div className="fb-bar">
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                    {STEPS[step].label} · {step + 1}/4
                  </span>
                  <strong className="block truncate text-sm font-bold text-white sm:text-base">
                    {summaryLine}
                  </strong>
                </div>

                {step < STEPS.length - 1 ? (
                  <button
                    key="fb-btn-continue"
                    type="button"
                    onClick={goNext}
                    className="fb-btn fb-btn-main shrink-0"
                  >
                    Continue
                  </button>
                ) : (
                  <button
                    key="fb-btn-submit"
                    type="submit"
                    disabled={submitting}
                    className="fb-btn fb-btn-main shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? "Printing…" : "Send feedback"}
                  </button>
                )}
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

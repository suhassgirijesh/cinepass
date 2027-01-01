import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Mail,
  MessageSquare,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { formatScheduleTime } from "../utils/showSchedule";

const FEEDBACK_ADMIN_COLUMNS =
  "id,name,email,rating,show_label,tags,heard_from,message,is_reviewed,created_at";

export default function AdminFeedbackSection({ feedbacks, onFeedbacksChange }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [busyId, setBusyId] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const feedbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/feedback`
      : "https://cinepass.shop/feedback";

  const stats = useMemo(() => {
    const total = feedbacks.length;
    const unread = feedbacks.filter((item) => !item.is_reviewed).length;
    const averageRating = total
      ? feedbacks.reduce((sum, item) => sum + Number(item.rating || 0), 0) / total
      : 0;
    return { total, unread, reviewed: total - unread, averageRating };
  }, [feedbacks]);

  const filteredFeedbacks = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return feedbacks.filter((item) => {
      if (statusFilter === "unread" && item.is_reviewed) return false;
      if (statusFilter === "reviewed" && !item.is_reviewed) return false;
      if (!term) return true;
                      return (
                        String(item.name || "").toLowerCase().includes(term) ||
                        String(item.email || "").toLowerCase().includes(term) ||
                        String(item.message || "").toLowerCase().includes(term) ||
                        String(item.show_label || "").toLowerCase().includes(term) ||
                        String(item.heard_from || "").toLowerCase().includes(term) ||
                        (Array.isArray(item.tags) && item.tags.some((t) => String(t).toLowerCase().includes(term)))
                      );
    });
  }, [feedbacks, searchTerm, statusFilter]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(feedbackUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      window.prompt("Copy feedback page link:", feedbackUrl);
    }
  };

  const handleToggleReviewed = async (item) => {
    setBusyId(item.id);
    const nextReviewed = !item.is_reviewed;
    const { data, error } = await supabase
      .from("feedbacks")
      .update({ is_reviewed: nextReviewed })
      .eq("id", item.id)
      .select(FEEDBACK_ADMIN_COLUMNS)
      .single();
    setBusyId(null);

    if (error) {
      alert(`Could not update feedback status: ${error.message}`);
      return;
    }
    onFeedbacksChange((prev) =>
      prev.map((row) => (row.id === item.id ? data : row))
    );
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete feedback from ${item.name}?`)) return;
    setBusyId(item.id);
    const { error } = await supabase.from("feedbacks").delete().eq("id", item.id);
    setBusyId(null);

    if (error) {
      alert(`Could not delete feedback: ${error.message}`);
      return;
    }
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.delete(item.id);
      return next;
    });
    onFeedbacksChange((prev) => prev.filter((row) => row.id !== item.id));
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#ff233d]" />
            <div>
              <h2 className="text-sm font-bold">Audience Feedback</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Click any name below to expand and read the full feedback. Share the standalone form link after screenings.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#ff5368]" />
            )}
            {copiedLink ? "Link copied" : "Copy feedback link"}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800 bg-black/50 p-4">
            <span className="text-[11px] text-zinc-500">Total Responses</span>
            <p className="mt-1 text-2xl font-black text-white">{stats.total}</p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-black/50 p-4">
            <span className="text-[11px] text-zinc-500">Average Rating</span>
            <p className="mt-1 flex items-center gap-1.5 text-2xl font-black text-amber-300">
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
              {stats.total ? stats.averageRating.toFixed(1) : "—"}
              {stats.total > 0 && <span className="text-xs font-semibold text-zinc-500">/ 5</span>}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-black/50 p-4">
            <span className="text-[11px] text-zinc-500">Unread</span>
            <p className="mt-1 text-2xl font-black text-[#ff5368]">{stats.unread}</p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {[
              ["all", `All (${stats.total})`],
              ["unread", `Unread (${stats.unread})`],
              ["reviewed", `Reviewed (${stats.reviewed})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  statusFilter === key
                    ? "border-[#ff1736] bg-[#ff1736]/20 text-white"
                    : "border-zinc-800 bg-black text-zinc-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex w-full items-center rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 sm:w-64">
            <Search className="mr-1.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search name or message…"
              aria-label="Search feedback"
              className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 outline-none"
            />
          </div>
        </div>

        {filteredFeedbacks.length === 0 ? (
          <div className="px-4 py-12 text-center sm:px-6">
            <MessageSquare className="mx-auto h-7 w-7 text-zinc-600" />
            <p className="mt-2 text-xs font-semibold text-zinc-300">
              {feedbacks.length === 0 ? "No feedback received yet" : "No feedback matches this filter"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Share <span className="font-mono text-zinc-400">{feedbackUrl}</span> with your audience to collect feedback.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {filteredFeedbacks.map((item) => {
              const isExpanded = expandedIds.has(item.id);
              const isBusy = busyId === item.id;
              return (
                <article key={item.id} className="bg-zinc-950">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`feedback-body-${item.id}`}
                    onClick={() => toggleExpand(item.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-zinc-900/70 sm:px-5 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          item.is_reviewed ? "bg-zinc-700" : "bg-[#ff233d]"
                        }`}
                        aria-hidden="true"
                      />
                      <span className={`truncate text-sm ${item.is_reviewed ? "font-semibold text-zinc-200" : "font-extrabold text-white"}`}>
                        {item.name}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                        {item.rating}/5
                      </span>
                      {!item.is_reviewed && (
                        <span className="hidden rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-[#ff5368] sm:inline">
                          New
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-[11px] text-zinc-500">
                      <span className="hidden sm:inline">{formatScheduleTime(item.created_at, true)}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-zinc-400 transition-transform ${
                          isExpanded ? "rotate-180 text-white" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div
                      id={`feedback-body-${item.id}`}
                      className="space-y-4 border-t border-zinc-800/70 bg-black/50 px-4 py-4 text-xs sm:px-5"
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-zinc-400">
                        <span className="sm:hidden">{formatScheduleTime(item.created_at, true)}</span>
                        {item.email && (
                          <a
                            href={`mailto:${item.email}`}
                            className="inline-flex items-center gap-1 text-zinc-300 hover:text-[#ff5368]"
                          >
                            <Mail className="h-3 w-3" />
                            {item.email}
                          </a>
                        )}
                        {item.show_label && (
                          <span className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-zinc-300">
                            {item.show_label}
                          </span>
                        )}
                        {item.heard_from && (
                          <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-200">
                            Via: {item.heard_from}
                          </span>
                        )}
                      </div>

                      {Array.isArray(item.tags) && item.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="whitespace-pre-wrap break-words rounded-xl border border-zinc-800/90 bg-zinc-950 p-3.5 text-sm leading-6 text-zinc-100">
                        {item.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleReviewed(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className={`h-3.5 w-3.5 ${item.is_reviewed ? "text-emerald-400" : "text-zinc-400"}`} />
                          {item.is_reviewed ? "Mark unread" : "Mark reviewed"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-950/60 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

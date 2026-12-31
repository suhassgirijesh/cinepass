import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  Check,
  Clock,
  Copy,
  Pencil,
  QrCode,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { dateTimeInputToIso, dateTimeInputValue, formatScheduleTime } from "../utils/showSchedule";
import {
  formatRemainingTime,
  getScannerGrantStatus,
  SCANNER_ADMIN_COLUMNS,
} from "../utils/scannerAccess";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function addHoursInputValue(hours) {
  return dateTimeInputValue(new Date(Date.now() + hours * 3600_000).toISOString());
}

function endOfDayInputValue(now = Date.now()) {
  const target = new Date(now);
  target.setHours(23, 59, 0, 0);
  if (target.getTime() <= now + 5 * 60_000) {
    target.setDate(target.getDate() + 1);
    return { value: dateTimeInputValue(target.toISOString()), label: "Tomorrow 11:59 PM" };
  }
  return { value: dateTimeInputValue(target.toISOString()), label: "Tonight 11:59 PM" };
}

export default function AdminScannersSection({
  user,
  scanners,
  onScannersChange,
}) {
  const [email, setEmail] = useState("");
  const [label, setLabel] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState(() => addHoursInputValue(6));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [editLabel, setEditLabel] = useState("");
  const [editExpiresAtInput, setEditExpiresAtInput] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const scannerUrl = typeof window !== "undefined" ? `${window.location.origin}/admin` : "https://cinepass.shop/admin";
  const endOfDayPreset = useMemo(() => endOfDayInputValue(nowMs), [nowMs]);

  const sortedScanners = useMemo(() => {
    return [...scanners].sort((a, b) => {
      const statusA = getScannerGrantStatus(a, nowMs);
      const statusB = getScannerGrantStatus(b, nowMs);
      if ((statusA === "active") !== (statusB === "active")) {
        return statusA === "active" ? -1 : 1;
      }
      if (statusA === "active") {
        return new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime();
      }
      return new Date(b.updated_at || b.expires_at).getTime() - new Date(a.updated_at || a.expires_at).getTime();
    });
  }, [scanners, nowMs]);

  const activeCount = useMemo(
    () => scanners.filter((item) => getScannerGrantStatus(item, nowMs) === "active").length,
    [scanners, nowMs]
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(scannerUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setFeedback({ type: "error", message: `Copy manually: ${scannerUrl}` });
    }
  };

  const handleGrant = async (event) => {
    event.preventDefault();
    setFeedback(null);

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedLabel = label.trim();
    if (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > 254) {
      setFeedback({ type: "error", message: "Enter a valid Google email address." });
      return;
    }
    if (user?.email && normalizedEmail === user.email.trim().toLowerCase()) {
      setFeedback({ type: "error", message: "This email is already a permanent admin account." });
      return;
    }
    if (trimmedLabel.length > 120) {
      setFeedback({ type: "error", message: "Name / gate note must be 120 characters or fewer." });
      return;
    }

    const expiresIso = dateTimeInputToIso(expiresAtInput);
    if (!expiresIso || new Date(expiresIso).getTime() <= Date.now()) {
      setFeedback({ type: "error", message: "Choose a future date and time for when access should end." });
      return;
    }

    const existing = scanners.find((item) => item.email === normalizedEmail);
    const nowIso = new Date().toISOString();

    setSaving(true);
    const { data, error } = await supabase
      .from("temporary_scanners")
      .upsert(
        {
          email: normalizedEmail,
          label: trimmedLabel || null,
          expires_at: expiresIso,
          revoked_at: null,
          granted_by: user.id,
          updated_at: nowIso,
        },
        { onConflict: "email" }
      )
      .select(SCANNER_ADMIN_COLUMNS)
      .single();
    setSaving(false);

    if (error) {
      setFeedback({ type: "error", message: `Could not grant scanner access: ${error.message}` });
      return;
    }

    onScannersChange((prev) => [data, ...prev.filter((item) => item.id !== data.id)]);
    setEmail("");
    setLabel("");
    setExpiresAtInput(addHoursInputValue(6));
    setFeedback({
      type: "success",
      message: `${existing ? "Updated" : "Granted"} ticket scanner access for ${data.email} until ${formatScheduleTime(data.expires_at, true)}.`,
    });
  };

  const startEdit = (scanner, status) => {
    setFeedback(null);
    setEditingId(scanner.id);
    setEditLabel(scanner.label || "");
    setEditExpiresAtInput(status === "active" ? dateTimeInputValue(scanner.expires_at) : addHoursInputValue(6));
  };

  const handleSaveEdit = async (scanner) => {
    setFeedback(null);
    const trimmedLabel = editLabel.trim();
    if (trimmedLabel.length > 120) {
      setFeedback({ type: "error", message: "Name / gate note must be 120 characters or fewer." });
      return;
    }
    const expiresIso = dateTimeInputToIso(editExpiresAtInput);
    if (!expiresIso || new Date(expiresIso).getTime() <= Date.now()) {
      setFeedback({ type: "error", message: "Choose a future expiry date and time." });
      return;
    }

    setSavingEdit(true);
    const { data, error } = await supabase
      .from("temporary_scanners")
      .update({
        label: trimmedLabel || null,
        expires_at: expiresIso,
        revoked_at: null,
        granted_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", scanner.id)
      .select(SCANNER_ADMIN_COLUMNS)
      .single();
    setSavingEdit(false);

    if (error) {
      setFeedback({ type: "error", message: `Could not update scanner access: ${error.message}` });
      return;
    }

    setEditingId(null);
    onScannersChange((prev) => [data, ...prev.filter((item) => item.id !== data.id)]);
    setFeedback({
      type: "success",
      message: `Updated ${data.email} — scanner access active until ${formatScheduleTime(data.expires_at, true)}.`,
    });
  };

  const handleRevoke = async (scanner) => {
    if (!window.confirm(`Revoke scanner access for ${scanner.email} now? They will immediately return to a normal user.`)) {
      return;
    }
    setFeedback(null);
    setBusyId(scanner.id);
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from("temporary_scanners")
      .update({ revoked_at: nowIso, updated_at: nowIso })
      .eq("id", scanner.id)
      .select(SCANNER_ADMIN_COLUMNS)
      .single();
    setBusyId(null);

    if (error) {
      setFeedback({ type: "error", message: `Could not revoke access: ${error.message}` });
      return;
    }

    onScannersChange((prev) => [data, ...prev.filter((item) => item.id !== data.id)]);
    setFeedback({
      type: "success",
      message: `Revoked ${data.email}. They are now a normal user again.`,
    });
  };

  const handleDelete = async (scanner) => {
    if (!window.confirm(`Remove ${scanner.email} from the temporary scanner list?`)) {
      return;
    }
    setFeedback(null);
    setBusyId(scanner.id);
    const { error } = await supabase.from("temporary_scanners").delete().eq("id", scanner.id);
    setBusyId(null);

    if (error) {
      setFeedback({ type: "error", message: `Could not remove scanner entry: ${error.message}` });
      return;
    }

    onScannersChange((prev) => prev.filter((item) => item.id !== scanner.id));
    if (editingId === scanner.id) setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#ff233d]" />
            <div>
              <h2 className="text-sm font-bold">Temporary ticket scanner access</h2>
              <p className="mt-1 max-w-2xl text-xs text-zinc-400">
                Grant a Google user temporary super-user access to <strong className="text-zinc-200">only scan and validate tickets</strong>.
                They cannot view bookings, revenue, VIP guests, pricing, or shows. When the expiry time is reached, they automatically return to a normal user.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-[#ff5368]" />}
            {copiedLink ? "Link copied" : "Copy scanner link"}
          </button>
        </div>

        <form onSubmit={handleGrant} className="space-y-3 rounded-xl border border-zinc-800 bg-black/50 p-3.5 sm:p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,1fr)]">
            <label className="block text-[11px] font-medium text-zinc-400">
              Google email *
              <input
                required
                type="email"
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="volunteer@gmail.com"
                className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]"
              />
            </label>

            <label className="block text-[11px] font-medium text-zinc-400">
              Name / gate note (optional)
              <input
                type="text"
                maxLength={120}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="e.g. Rahul — Gate 1"
                className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]"
              />
            </label>

            <label className="block text-[11px] font-medium text-zinc-400 sm:col-span-2 lg:col-span-1">
              Super user until *
              <input
                required
                type="datetime-local"
                value={expiresAtInput}
                onChange={(event) => setExpiresAtInput(event.target.value)}
                min={dateTimeInputValue(new Date(nowMs).toISOString())}
                className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-xs text-white outline-none focus:border-[#ff1736]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] text-zinc-500">Quick duration:</span>
              {[
                { label: "+2h", apply: () => setExpiresAtInput(addHoursInputValue(2)) },
                { label: "+6h", apply: () => setExpiresAtInput(addHoursInputValue(6)) },
                { label: "+12h", apply: () => setExpiresAtInput(addHoursInputValue(12)) },
                { label: "+1 day", apply: () => setExpiresAtInput(addHoursInputValue(24)) },
                { label: "+3 days", apply: () => setExpiresAtInput(addHoursInputValue(72)) },
                { label: endOfDayPreset.label, apply: () => setExpiresAtInput(endOfDayPreset.value) },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={preset.apply}
                  className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-9 items-center gap-1.5 bg-[#ff1736] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {saving ? "Saving…" : "Grant scanner access"}
            </button>
          </div>

          <p className="text-[11px] text-zinc-500">
            They sign in with Google using this email and click <strong className="text-zinc-300">Scan Tickets</strong> in the top bar (or open{" "}
            <span className="font-mono text-zinc-400">{scannerUrl}</span>). Works even if they have not signed in yet. Expiry uses your device timezone and is enforced on the server.
          </p>
        </form>

        {feedback && (
          <p
            role="status"
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              feedback.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            {feedback.message}
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3 sm:px-5">
          <div>
            <h3 className="text-sm font-bold">Temporary scanners</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              {activeCount} active · {scanners.length - activeCount} expired or revoked · {scanners.length} total
            </p>
          </div>
          {activeCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <QrCode className="h-3 w-3" />
              {activeCount} can scan now
            </span>
          )}
        </div>

        {sortedScanners.length === 0 ? (
          <div className="px-4 py-10 text-center sm:px-6">
            <UserCheck className="mx-auto h-7 w-7 text-zinc-600" />
            <p className="mt-2 text-xs font-semibold text-zinc-300">No temporary scanners added yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              Add a Google email above and choose how long they should be able to scan tickets.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {sortedScanners.map((scanner) => {
              const status = getScannerGrantStatus(scanner, nowMs);
              const isActive = status === "active";
              const isRevoked = status === "revoked";
              const remainingText = isActive ? formatRemainingTime(scanner.expires_at, nowMs) : "";
              const isExpiringSoon = isActive && new Date(scanner.expires_at).getTime() - nowMs < 30 * 60_000;
              const isEditing = editingId === scanner.id;
              const isBusy = busyId === scanner.id;

              return (
                <div key={scanner.id} className="space-y-3 px-4 py-3.5 text-xs sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-all font-bold text-white">{scanner.email}</span>
                        {scanner.label && (
                          <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-200">
                            {scanner.label}
                          </span>
                        )}
                        {isActive ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              isExpiringSoon
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            Active · {remainingText}
                          </span>
                        ) : isRevoked ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                            Revoked · normal user
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                            Expired · normal user
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-zinc-400">
                        {isActive
                          ? `Super user (scan only) until ${formatScheduleTime(scanner.expires_at, true)}`
                          : isRevoked
                            ? `Revoked on ${formatScheduleTime(scanner.revoked_at, true)} (was until ${formatScheduleTime(scanner.expires_at, true)})`
                            : `Ended on ${formatScheduleTime(scanner.expires_at, true)} — reverted to normal user`}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEdit(scanner, status)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        {isActive ? "Extend / edit" : "Re-grant"}
                      </button>

                      {isActive && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRevoke(scanner)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-950/60 disabled:opacity-50 cursor-pointer"
                        >
                          <Ban className="h-3 w-3" />
                          Revoke now
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(scanner)}
                        title={`Remove ${scanner.email}`}
                        aria-label={`Remove ${scanner.email}`}
                        className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-400 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-black p-3">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-[10px] text-zinc-500">
                          Name / gate note
                          <input
                            type="text"
                            maxLength={120}
                            value={editLabel}
                            onChange={(event) => setEditLabel(event.target.value)}
                            placeholder="Optional note"
                            className="mt-1 block w-full border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                          />
                        </label>
                        <label className="block text-[10px] text-zinc-500">
                          Super user until
                          <input
                            type="datetime-local"
                            value={editExpiresAtInput}
                            onChange={(event) => setEditExpiresAtInput(event.target.value)}
                            min={dateTimeInputValue(new Date(nowMs).toISOString())}
                            className="mt-1 block w-full border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: "+1h", hours: 1 },
                            { label: "+6h", hours: 6 },
                            { label: "+24h", hours: 24 },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setEditExpiresAtInput(addHoursInputValue(preset.hours))}
                              className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 rounded border border-zinc-700 px-3 py-1.5 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(scanner)}
                            className="inline-flex items-center gap-1 rounded bg-[#ff1736] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#d90024] disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            {savingEdit ? "Saving…" : "Save access"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

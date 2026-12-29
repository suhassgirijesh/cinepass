import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { formatScheduleTime, formatShowDateLong, formatShowTime } from "../utils/showSchedule";
import AdminSeatMapPicker from "./AdminSeatMapPicker";
import {
  buildVipCheckInText,
  compareSeats,
  csvEscape,
  formatShowSlot,
  getSeatInputDiagnostics,
  groupVipBlocks,
  makeShowSlotKey,
  parseSeatList,
  sortSeats,
} from "../utils/seatBlocks";

export default function AdminVipSection({
  userId,
  showSchedules,
  showOptions,
  seatBlocks,
  allBookings,
  pendingHolds,
  onBlockSeats,
  onBulkUnblockRows,
  onRefreshSeatBlocks,
}) {
  const [selectedShowKey, setSelectedShowKey] = useState("");
  const [vipName, setVipName] = useState("");
  const [selectedMapSeats, setSelectedMapSeats] = useState([]);
  const [vipQuickInput, setVipQuickInput] = useState("");
  const [vipNotes, setVipNotes] = useState("");
  const [savingVip, setSavingVip] = useState(false);
  const [unblockingSelected, setUnblockingSelected] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [showFilter, setShowFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");

  const [editingGroupKey, setEditingGroupKey] = useState(null);
  const [editName, setEditName] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyKey, setBusyKey] = useState(null);
  const [copied, setCopied] = useState(false);

  const effectiveShowKey = useMemo(() => {
    if (selectedShowKey && showOptions.some((s) => s.key === selectedShowKey)) {
      return selectedShowKey;
    }
    return showOptions[0]?.key || "";
  }, [selectedShowKey, showOptions]);

  const inputDiagnostics = useMemo(
    () => getSeatInputDiagnostics(selectedMapSeats, effectiveShowKey, allBookings, seatBlocks),
    [effectiveShowKey, selectedMapSeats, allBookings, seatBlocks]
  );

  const selectedBlockedRows = useMemo(() => {
    if (!effectiveShowKey || !selectedMapSeats.length) return [];
    const selectedSet = new Set(selectedMapSeats);
    return seatBlocks.filter(
      (block) => makeShowSlotKey(block) === effectiveShowKey && selectedSet.has(block.seat)
    );
  }, [effectiveShowKey, selectedMapSeats, seatBlocks]);

  const assignableSeatsForVip = useMemo(() => {
    const blockedVipSet = new Set(
      seatBlocks
        .filter((b) => makeShowSlotKey(b) === effectiveShowKey && b.block_type === "vip")
        .map((b) => b.seat)
    );
    const soldSet = new Set(inputDiagnostics.soldSeats);
    return selectedMapSeats.filter((seat) => !blockedVipSet.has(seat) && !soldSet.has(seat));
  }, [selectedMapSeats, seatBlocks, effectiveShowKey, inputDiagnostics.soldSeats]);

  const allVipGroups = useMemo(() => groupVipBlocks(seatBlocks), [seatBlocks]);

  const showFilterOptions = useMemo(() => {
    const map = new Map();
    for (const show of showSchedules) {
      map.set(makeShowSlotKey(show), {
        key: makeShowSlotKey(show),
        label: formatShowSlot(show),
      });
    }
    for (const group of allVipGroups) {
      if (!map.has(group.showSlotKey)) {
        map.set(group.showSlotKey, {
          key: group.showSlotKey,
          label: `${group.movieTitle} · ${group.theaterName} · ${formatShowDateLong(group.showDate)} · ${formatShowTime(group.showTime)}`,
        });
      }
    }
    return Array.from(map.values());
  }, [showSchedules, allVipGroups]);

  const filteredGroups = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const filtered = allVipGroups.filter((group) => {
      if (showFilter !== "all" && group.showSlotKey !== showFilter) return false;
      if (statusFilter === "checked_in" && !group.allCheckedIn) return false;
      if (statusFilter === "pending" && group.allCheckedIn) return false;
      if (!query) return true;
      return (
        group.vipName.toLowerCase().includes(query) ||
        group.vipNotes.toLowerCase().includes(query) ||
        group.seatLabels.some((seat) => seat.toLowerCase().includes(query)) ||
        group.movieTitle.toLowerCase().includes(query) ||
        group.theaterName.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "seat") {
        const showCmp = `${a.showDate} ${a.showTime}`.localeCompare(`${b.showDate} ${b.showTime}`);
        if (showCmp !== 0) return showCmp;
        return compareSeats(a.seatLabels[0] || "", b.seatLabels[0] || "");
      }
      if (sortBy === "recent") {
        return String(b.earliestCreatedAt || "").localeCompare(String(a.earliestCreatedAt || ""));
      }
      const nameCmp = a.vipName.localeCompare(b.vipName);
      if (nameCmp !== 0) return nameCmp;
      return `${a.showDate} ${a.showTime}`.localeCompare(`${b.showDate} ${b.showTime}`);
    });
  }, [allVipGroups, searchTerm, showFilter, statusFilter, sortBy]);

  const filteredSeatCount = filteredGroups.reduce((sum, g) => sum + g.seats.length, 0);
  const filteredCheckedInCount = filteredGroups.reduce((sum, g) => sum + g.checkedInCount, 0);
  const filteredPendingCount = filteredSeatCount - filteredCheckedInCount;

  const activeShowFilterLabel =
    showFilter === "all"
      ? "All shows"
      : showFilterOptions.find((opt) => opt.key === showFilter)?.label || "Selected show";

  const handleApplyQuickSeats = () => {
    const { seats, invalidSeats } = parseSeatList(vipQuickInput);
    if (invalidSeats.length > 0) {
      alert(`Invalid auditorium seat(s): ${invalidSeats.join(", ")}. Rows A–C have 1–12; rows D–H have 1–10.`);
      return;
    }
    if (!seats.length) return;
    setSelectedMapSeats(sortSeats([...new Set([...selectedMapSeats, ...seats])]));
    setVipQuickInput("");
  };

  const handleSubmitVipBlock = async (event) => {
    event.preventDefault();
    const targetShow = showOptions.find((s) => s.key === effectiveShowKey);
    if (!targetShow) {
      alert("Add and activate a show first before blocking VIP seats.");
      return;
    }

    setSavingVip(true);
    const result = await onBlockSeats({
      movieTitle: targetShow.movie_title,
      theaterName: targetShow.theater_name,
      showDate: targetShow.show_date,
      showTime: targetShow.show_time,
      rawSeats: assignableSeatsForVip.join(","),
      blockType: "vip",
      vipName,
      vipNotes,
    });
    setSavingVip(false);

    if (result?.ok) {
      setVipName("");
      setSelectedMapSeats([]);
      setVipQuickInput("");
      setVipNotes("");
    }
  };

  const handleUnblockSelectedFromVipMap = async () => {
    if (!selectedBlockedRows.length) return;
    setUnblockingSelected(true);
    const ok = await onBulkUnblockRows(selectedBlockedRows);
    setUnblockingSelected(false);
    if (ok) {
      const removedSet = new Set(selectedBlockedRows.map((row) => row.seat));
      setSelectedMapSeats((prev) => prev.filter((seat) => !removedSet.has(seat)));
    }
  };

  const toggleGroupCheckIn = async (group, checkIn) => {
    setBusyKey(`checkin:${group.key}`);
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from("seat_blocks")
      .update({
        checked_in_at: checkIn ? nowIso : null,
        checked_in_by: checkIn ? userId : null,
      })
      .eq("movie_title", group.movieTitle)
      .eq("theater_name", group.theaterName)
      .eq("show_date", group.showDate)
      .eq("show_time", group.showTime)
      .in("seat", group.seatLabels);

    setBusyKey(null);
    if (error) {
      alert(`Could not update VIP check-in: ${error.message}`);
      return;
    }
    await onRefreshSeatBlocks();
  };

  const toggleSingleSeatCheckIn = async (group, seatItem) => {
    const checkIn = !seatItem.checkedInAt;
    setBusyKey(`seat:${group.key}:${seatItem.seat}`);
    const { error } = await supabase
      .from("seat_blocks")
      .update({
        checked_in_at: checkIn ? new Date().toISOString() : null,
        checked_in_by: checkIn ? userId : null,
      })
      .eq("movie_title", group.movieTitle)
      .eq("theater_name", group.theaterName)
      .eq("show_date", group.showDate)
      .eq("show_time", group.showTime)
      .eq("seat", seatItem.seat);

    setBusyKey(null);
    if (error) {
      alert(`Could not update seat ${seatItem.seat}: ${error.message}`);
      return;
    }
    await onRefreshSeatBlocks();
  };

  const startEditing = (group) => {
    setEditingGroupKey(group.key);
    setEditName(group.vipName);
    setEditNotes(group.vipNotes);
  };

  const saveGroupEdit = async (group) => {
    const trimmedName = editName.trim();
    const trimmedNotes = editNotes.trim();
    if (!trimmedName || trimmedName.length > 120) {
      alert("Enter a VIP name between 1 and 120 characters.");
      return;
    }
    if (trimmedNotes.length > 200) {
      alert("Notes must be 200 characters or fewer.");
      return;
    }

    setSavingEdit(true);
    const { error } = await supabase
      .from("seat_blocks")
      .update({
        vip_name: trimmedName,
        vip_notes: trimmedNotes || null,
      })
      .eq("movie_title", group.movieTitle)
      .eq("theater_name", group.theaterName)
      .eq("show_date", group.showDate)
      .eq("show_time", group.showTime)
      .in("seat", group.seatLabels);

    setSavingEdit(false);
    if (error) {
      alert(`Could not update VIP details: ${error.message}`);
      return;
    }
    setEditingGroupKey(null);
    await onRefreshSeatBlocks();
  };

  const releaseVipSeats = async (group, singleSeat = null) => {
    const seatsToRelease = singleSeat ? [singleSeat] : group.seatLabels;
    const confirmLabel = singleSeat
      ? `Release VIP seat ${singleSeat} for ${group.vipName}? It will become available for public booking.`
      : `Release ${seatsToRelease.length} VIP seat(s) (${seatsToRelease.join(", ")}) for ${group.vipName}? They will become available for public booking.`;
    if (!window.confirm(confirmLabel)) return;

    setBusyKey(`release:${group.key}:${singleSeat || "all"}`);
    const { error } = await supabase
      .from("seat_blocks")
      .delete()
      .eq("movie_title", group.movieTitle)
      .eq("theater_name", group.theaterName)
      .eq("show_date", group.showDate)
      .eq("show_time", group.showTime)
      .in("seat", seatsToRelease);

    setBusyKey(null);
    if (error) {
      alert(`Could not release VIP seat(s): ${error.message}`);
      return;
    }
    await onRefreshSeatBlocks();
  };

  const handleExportVipCsv = () => {
    if (!filteredGroups.length) {
      alert("No VIP guests in the current list to export.");
      return;
    }
    const headers = [
      "VIP Name",
      "Seat(s)",
      "Seat Count",
      "Movie",
      "Theater",
      "Date",
      "Showtime",
      "Notes",
      "Check-In Status",
      "Checked In At",
    ];
    const rows = filteredGroups.map((group) => [
      csvEscape(group.vipName),
      csvEscape(group.seatLabels.join(", ")),
      group.seats.length,
      csvEscape(group.movieTitle),
      csvEscape(group.theaterName),
      csvEscape(group.showDate),
      csvEscape(group.showTime),
      csvEscape(group.vipNotes),
      csvEscape(
        group.allCheckedIn
          ? "Checked In"
          : group.checkedInCount > 0
            ? `${group.checkedInCount}/${group.seats.length} Checked In`
            : "Pending"
      ),
      csvEscape(group.latestCheckInAt ? formatScheduleTime(group.latestCheckInAt, true) : ""),
    ]);

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `CinePass_VIP_List_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyVipList = async () => {
    if (!filteredGroups.length) {
      alert("No VIP guests in the current list to copy.");
      return;
    }
    const text = buildVipCheckInText(filteredGroups, activeShowFilterLabel);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Could not copy automatically. Use Export CSV or Print VIP list instead.");
    }
  };

  const handlePrintVipList = () => {
    if (!filteredGroups.length) {
      alert("No VIP guests in the current list to print.");
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Screen-only interactive UI */}
      <div className="space-y-5 print:hidden">
        {/* Block VIP Seat(s) with Interactive Seat Map */}
        <form onSubmit={handleSubmitVipBlock} className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex items-start gap-2.5">
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-300">
              <Crown className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-white">Block complimentary VIP seats</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Choose a show, click seats or entire rows on the map below, and enter the VIP guest&apos;s name. You can also select blocked seats on the map to unblock them.
              </p>
            </div>
          </div>

          <AdminSeatMapPicker
            showOptions={showOptions}
            selectedShowKey={effectiveShowKey}
            onSelectShowKey={setSelectedShowKey}
            allBookings={allBookings}
            pendingHolds={pendingHolds}
            seatBlocks={seatBlocks}
            selectedSeats={selectedMapSeats}
            onChangeSelectedSeats={setSelectedMapSeats}
          />

          <div className="grid gap-3 border-t border-zinc-800 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <input
              required
              maxLength={120}
              value={vipName}
              onChange={(event) => setVipName(event.target.value)}
              placeholder="VIP Guest Name *"
              aria-label="VIP Guest Name"
              className="min-w-0 border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
            />

            <input
              maxLength={200}
              value={vipNotes}
              onChange={(event) => setVipNotes(event.target.value)}
              placeholder="Notes (role, phone — optional)"
              aria-label="VIP notes"
              className="min-w-0 border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
            />

            <div className="flex gap-2">
              <input
                value={vipQuickInput}
                onChange={(event) => setVipQuickInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleApplyQuickSeats();
                  }
                }}
                placeholder="Quick select (e.g. D1-D4)"
                aria-label="Quick type seats or range"
                className="min-w-0 flex-1 border border-zinc-700 bg-black px-3 py-2 text-xs uppercase text-white placeholder:normal-case placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
              />
              <button
                type="button"
                disabled={!vipQuickInput.trim()}
                onClick={handleApplyQuickSeats}
                className="border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                Select
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={
                  savingVip ||
                  !effectiveShowKey ||
                  !vipName.trim() ||
                  assignableSeatsForVip.length === 0 ||
                  inputDiagnostics.existingVipSeats.length > 0
                }
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 bg-[#ff1736] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Crown className="h-4 w-4" />
                {savingVip
                  ? "Saving VIP…"
                  : `Block ${assignableSeatsForVip.length || ""} VIP seat${assignableSeatsForVip.length === 1 ? "" : "s"}`}
              </button>

              {selectedBlockedRows.length > 0 && (
                <button
                  type="button"
                  disabled={unblockingSelected}
                  onClick={handleUnblockSelectedFromVipMap}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 border border-rose-500/50 bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-950/60 disabled:opacity-50 cursor-pointer"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  {unblockingSelected ? "Unblocking…" : `Unblock (${selectedBlockedRows.length})`}
                </button>
              )}
            </div>
          </div>

          {selectedMapSeats.length > 0 && (
            <div className="space-y-1 text-xs">
              {inputDiagnostics.existingVipSeats.length > 0 && (
                <p className="text-rose-400">
                  Already assigned to a VIP: {inputDiagnostics.existingVipSeats.join(", ")}. Deselect them to assign new VIP seats, or click Unblock.
                </p>
              )}
              {inputDiagnostics.promotableManualSeats.length > 0 && (
                <p className="text-amber-300">
                  Already manually blocked ({inputDiagnostics.promotableManualSeats.join(", ")}): submitting will assign them to this VIP without releasing them.
                </p>
              )}
            </div>
          )}
        </form>

        {/* VIP Check-In List & Generator */}
        <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="border-b border-zinc-800 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-white">
                  <Crown className="h-4 w-4 text-amber-300" />
                  VIP Check-In Guest List
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Look up a VIP by name at the entrance to read out their seat number(s), mark them checked in, or generate a printable/CSV list.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintVipList}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#ff1736] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF list
                </button>
                <button
                  type="button"
                  onClick={handleExportVipCsv}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#ff5368]" />
                  Export VIP CSV
                </button>
                <button
                  type="button"
                  onClick={handleCopyVipList}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-zinc-400" />}
                  {copied ? "Copied!" : "Copy list"}
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
                <Search className="mr-2 h-4 w-4 shrink-0 text-zinc-500" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search VIP name or seat…"
                  className="w-full bg-transparent text-xs text-white outline-none placeholder:text-zinc-500"
                />
              </div>

              <select
                value={showFilter}
                onChange={(event) => setShowFilter(event.target.value)}
                aria-label="Filter VIP list by show"
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-[#ff1736]"
              >
                <option value="all">All shows</option>
                {showFilterOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter VIP list by check-in status"
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-[#ff1736]"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending arrival</option>
                <option value="checked_in">Checked in</option>
              </select>

              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort VIP list"
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-[#ff1736]"
              >
                <option value="name">Sort: Name (A–Z)</option>
                <option value="seat">Sort: Seat number</option>
                <option value="recent">Sort: Recently added</option>
              </select>
            </div>

            {/* Summary badges */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-semibold text-amber-300">
                {filteredGroups.length} VIP {filteredGroups.length === 1 ? "Guest" : "Guests"}
              </span>
              <span className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 font-semibold text-zinc-200">
                {filteredSeatCount} VIP {filteredSeatCount === 1 ? "Seat" : "Seats"}
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-semibold text-emerald-300">
                {filteredCheckedInCount} Checked in
              </span>
              <span className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-zinc-400">
                {filteredPendingCount} Pending
              </span>
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400 uppercase">
                <tr>
                  <th className="px-4 py-3">VIP Guest</th>
                  <th className="px-4 py-3">Seat(s)</th>
                  <th className="px-4 py-3">Show &amp; Venue</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {filteredGroups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                      {allVipGroups.length === 0
                        ? "No VIP seats blocked yet. Use the form above to reserve complimentary VIP seats."
                        : "No VIP guests match your search or filters."}
                    </td>
                  </tr>
                ) : (
                  filteredGroups.map((group) => {
                    const isEditing = editingGroupKey === group.key;
                    const isChecking = busyKey === `checkin:${group.key}`;
                    return (
                      <tr key={group.key} className="hover:bg-zinc-800/40">
                        <td className="px-4 py-3.5 align-top">
                          {isEditing ? (
                            <div className="space-y-2 max-w-xs">
                              <input
                                value={editName}
                                maxLength={120}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full rounded border border-zinc-600 bg-black px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                                placeholder="VIP name"
                              />
                              <input
                                value={editNotes}
                                maxLength={200}
                                onChange={(e) => setEditNotes(e.target.value)}
                                className="w-full rounded border border-zinc-600 bg-black px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                                placeholder="Notes (optional)"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={savingEdit}
                                  onClick={() => saveGroupEdit(group)}
                                  className="rounded bg-[#ff1736] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#d90024] disabled:opacity-50"
                                >
                                  {savingEdit ? "Saving…" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingGroupKey(null)}
                                  className="rounded border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <p className="text-sm font-bold text-white">{group.vipName}</p>
                              {group.vipNotes && (
                                <p className="mt-0.5 text-xs text-zinc-400">{group.vipNotes}</p>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap gap-1.5">
                            {group.seats.map((seatItem) => (
                              <span
                                key={seatItem.seat}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold tracking-wide ${
                                  seatItem.checkedInAt
                                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                    : "border-rose-500/40 bg-rose-500/15 text-white"
                                }`}
                              >
                                {group.seats.length > 1 ? (
                                  <button
                                    type="button"
                                    disabled={busyKey === `seat:${group.key}:${seatItem.seat}`}
                                    onClick={() => toggleSingleSeatCheckIn(group, seatItem)}
                                    title={seatItem.checkedInAt ? `Undo check-in for ${seatItem.seat}` : `Check in seat ${seatItem.seat}`}
                                    className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                                  >
                                    {seatItem.seat}
                                    {seatItem.checkedInAt && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                                  </button>
                                ) : (
                                  <>
                                    {seatItem.seat}
                                    {seatItem.checkedInAt && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                                  </>
                                )}
                                {group.seats.length > 1 && (
                                  <button
                                    type="button"
                                    disabled={busyKey === `release:${group.key}:${seatItem.seat}`}
                                    onClick={() => releaseVipSeats(group, seatItem.seat)}
                                    title={`Release seat ${seatItem.seat}`}
                                    aria-label={`Release seat ${seatItem.seat}`}
                                    className="ml-0.5 text-zinc-400 hover:text-rose-300 cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                )}
                              </span>
                            ))}
                          </div>
                          <p className="mt-1 text-[11px] text-zinc-500">
                            {group.seats.length} {group.seats.length === 1 ? "seat" : "seats"} · Free VIP
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top text-zinc-300">
                          <p className="font-semibold text-white">{group.movieTitle}</p>
                          <p className="mt-0.5 text-zinc-400">{group.theaterName}</p>
                          <p className="mt-0.5 text-zinc-400">
                            {formatShowDateLong(group.showDate)} · {formatShowTime(group.showTime)}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {group.allCheckedIn ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Checked in
                            </span>
                          ) : group.checkedInCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                              {group.checkedInCount}/{group.seats.length} Checked in
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-400">
                              Pending arrival
                            </span>
                          )}
                          {group.latestCheckInAt && (
                            <p className="mt-1 text-[10px] text-zinc-500">
                              {formatScheduleTime(group.latestCheckInAt, true)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isChecking}
                              onClick={() => toggleGroupCheckIn(group, !group.allCheckedIn)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                group.allCheckedIn
                                  ? "border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                                  : "bg-emerald-600 text-white hover:bg-emerald-500"
                              } disabled:opacity-50`}
                            >
                              {group.allCheckedIn ? (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Undo
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Check in
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditing(group)}
                              title="Edit VIP details"
                              className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `release:${group.key}:all`}
                              onClick={() => releaseVipSeats(group)}
                              title="Release VIP seats"
                              className="rounded-lg border border-rose-900/60 p-1.5 text-rose-400 transition hover:bg-rose-950/50 hover:text-rose-300 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="divide-y divide-zinc-800 md:hidden">
            {filteredGroups.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-zinc-500">
                {allVipGroups.length === 0
                  ? "No VIP seats blocked yet."
                  : "No VIP guests match your search or filters."}
              </p>
            ) : (
              filteredGroups.map((group) => {
                const isEditing = editingGroupKey === group.key;
                const isChecking = busyKey === `checkin:${group.key}`;
                return (
                  <article key={`mobile-${group.key}`} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-white">{group.vipName}</p>
                        {group.vipNotes && <p className="mt-0.5 text-xs text-zinc-400">{group.vipNotes}</p>}
                        <p className="mt-1 text-xs text-zinc-400">
                          {group.movieTitle} · {formatShowDateLong(group.showDate)} · {formatShowTime(group.showTime)}
                        </p>
                        <p className="text-[11px] text-zinc-500">{group.theaterName}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                          group.allCheckedIn
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-zinc-700 bg-zinc-950 text-zinc-400"
                        }`}
                      >
                        {group.allCheckedIn ? "Checked in" : group.checkedInCount > 0 ? `${group.checkedInCount}/${group.seats.length}` : "Pending"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 rounded-xl bg-black/50 p-3">
                      <span className="mr-1 text-xs text-zinc-400 self-center">Seat(s):</span>
                      {group.seats.map((seatItem) => (
                        <span
                          key={seatItem.seat}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                            seatItem.checkedInAt
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                              : "border-rose-500/40 bg-rose-500/15 text-white"
                          }`}
                        >
                          {seatItem.seat}
                          {seatItem.checkedInAt && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                        </span>
                      ))}
                    </div>

                    {isEditing && (
                      <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                        <input
                          value={editName}
                          maxLength={120}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full rounded border border-zinc-700 bg-black px-3 py-2 text-xs text-white"
                          placeholder="VIP name"
                        />
                        <input
                          value={editNotes}
                          maxLength={200}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full rounded border border-zinc-700 bg-black px-3 py-2 text-xs text-white"
                          placeholder="Notes (optional)"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => saveGroupEdit(group)}
                            className="flex-1 rounded-lg bg-[#ff1736] py-2 text-xs font-bold text-white"
                          >
                            {savingEdit ? "Saving…" : "Save changes"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGroupKey(null)}
                            className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={isChecking}
                        onClick={() => toggleGroupCheckIn(group, !group.allCheckedIn)}
                        className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold ${
                          group.allCheckedIn
                            ? "border border-zinc-700 bg-zinc-950 text-zinc-300"
                            : "bg-emerald-600 text-white"
                        }`}
                      >
                        {group.allCheckedIn ? <RotateCcw className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        {group.allCheckedIn ? "Undo" : "Check in"}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(group)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 text-xs font-semibold text-zinc-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `release:${group.key}:all`}
                        onClick={() => releaseVipSeats(group)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-900/70 px-3 text-xs font-semibold text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Release
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Printable Check-In Sheet (only rendered when printing from VIP list tab) */}
      <section className="hidden bg-white text-black print:block">
        <div className="border-b-2 border-black pb-3">
          <h1 className="text-xl font-bold">CinePass — VIP Guest Check-In List</h1>
          <p className="mt-1 text-xs text-zinc-700">
            Show: {activeShowFilterLabel} · Guests: {filteredGroups.length} · Total VIP Seats: {filteredSeatCount} · Printed:{" "}
            {formatScheduleTime(new Date().toISOString(), true)}
          </p>
        </div>

        <table className="mt-4 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-black bg-zinc-100">
              <th className="border border-zinc-400 px-2 py-1.5">#</th>
              <th className="border border-zinc-400 px-2 py-1.5">VIP Guest Name</th>
              <th className="border border-zinc-400 px-2 py-1.5">Seat No(s)</th>
              <th className="border border-zinc-400 px-2 py-1.5">Qty</th>
              <th className="border border-zinc-400 px-2 py-1.5">Show &amp; Theatre</th>
              <th className="border border-zinc-400 px-2 py-1.5">Notes</th>
              <th className="border border-zinc-400 px-2 py-1.5">Check-In</th>
            </tr>
          </thead>
          <tbody>
            {filteredGroups.map((group, index) => (
              <tr key={`print-${group.key}`} className="break-inside-avoid">
                <td className="border border-zinc-400 px-2 py-1.5">{index + 1}</td>
                <td className="border border-zinc-400 px-2 py-1.5 font-bold">{group.vipName}</td>
                <td className="border border-zinc-400 px-2 py-1.5 font-bold">{group.seatLabels.join(", ")}</td>
                <td className="border border-zinc-400 px-2 py-1.5">{group.seats.length}</td>
                <td className="border border-zinc-400 px-2 py-1.5">
                  {group.movieTitle} · {formatShowDateLong(group.showDate)} {formatShowTime(group.showTime)} ({group.theaterName})
                </td>
                <td className="border border-zinc-400 px-2 py-1.5">{group.vipNotes || "—"}</td>
                <td className="border border-zinc-400 px-2 py-1.5">
                  {group.allCheckedIn ? "✓ Checked in" : "[  ] Arrived"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

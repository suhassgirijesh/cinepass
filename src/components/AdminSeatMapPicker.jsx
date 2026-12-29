import { useEffect, useMemo, useState } from "react";
import { Check, Crown, Lock, RotateCcw } from "lucide-react";
import { getRowSeats, makeShowSlotKey, sortSeats, SRV_SEAT_LAYOUT } from "../utils/seatBlocks";

export default function AdminSeatMapPicker({
  showOptions,
  selectedShowKey,
  onSelectShowKey,
  allBookings,
  pendingHolds,
  seatBlocks,
  selectedSeats,
  onChangeSelectedSeats,
  allowBlockedSelection = true,
  hideShowSelect = false,
  maxSeats = null,
}) {
  const hasPendingHolds = (pendingHolds || []).length > 0;
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    if (!hasPendingHolds) return undefined;
    const startTimer = window.setTimeout(() => setNowMs(Date.now()), 0);
    const interval = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(interval);
    };
  }, [hasPendingHolds]);

  const seatStatusMap = useMemo(() => {
    const map = new Map();
    if (!selectedShowKey) return map;

    for (const booking of allBookings) {
      if (makeShowSlotKey(booking) !== selectedShowKey) continue;
      map.set(booking.seat, {
        kind: "sold",
        label: booking.customer_name || "Sold",
      });
    }

    for (const hold of pendingHolds || []) {
      if (makeShowSlotKey(hold) !== selectedShowKey) continue;
      if (nowMs > 0 && hold.reservation_expires_at && new Date(hold.reservation_expires_at).getTime() <= nowMs) continue;
      if (!map.has(hold.seat)) {
        map.set(hold.seat, {
          kind: "held",
          label: hold.customer_name || "Checkout hold",
        });
      }
    }

    for (const block of seatBlocks) {
      if (makeShowSlotKey(block) !== selectedShowKey) continue;
      if (!map.has(block.seat)) {
        map.set(block.seat, {
          kind: block.block_type === "vip" ? "vip" : "manual",
          label:
            block.block_type === "vip"
              ? block.vip_name
              : block.block_reference || "",
          block,
        });
      }
    }

    return map;
  }, [selectedShowKey, allBookings, pendingHolds, seatBlocks, nowMs]);

  const counts = useMemo(() => {
    let sold = 0;
    let held = 0;
    let manual = 0;
    let vip = 0;
    for (const status of seatStatusMap.values()) {
      if (status.kind === "sold") sold += 1;
      else if (status.kind === "held") held += 1;
      else if (status.kind === "vip") vip += 1;
      else if (status.kind === "manual") manual += 1;
    }
    const available = Math.max(0, 86 - sold - held - manual - vip);
    return { available, sold, held, manual, vip, blocked: manual + vip };
  }, [seatStatusMap]);

  const selectedSet = useMemo(() => new Set(selectedSeats), [selectedSeats]);

  const blockedSeatsInShow = useMemo(() => {
    const list = [];
    for (const [seat, info] of seatStatusMap.entries()) {
      if (info.kind === "manual" || info.kind === "vip") list.push(seat);
    }
    return sortSeats(list);
  }, [seatStatusMap]);

  const toggleSeat = (seatId) => {
    const info = seatStatusMap.get(seatId);
    if (selectedSet.has(seatId)) {
      onChangeSelectedSeats(selectedSeats.filter((seat) => seat !== seatId));
      return;
    }
    if (info?.kind === "sold" || info?.kind === "held") return;
    if (!allowBlockedSelection && (info?.kind === "vip" || info?.kind === "manual")) return;
    if (maxSeats && selectedSeats.length >= maxSeats) {
      alert(`You can select up to ${maxSeats} seats at a time.`);
      return;
    }
    onChangeSelectedSeats(sortSeats([...selectedSeats, seatId]));
  };

  const toggleRow = (rowConfig) => {
    const rowSeats = getRowSeats(rowConfig);
    const availableInRow = rowSeats.filter((seat) => !seatStatusMap.has(seat));
    const blockedInRow = allowBlockedSelection
      ? rowSeats.filter((seat) => {
          const kind = seatStatusMap.get(seat)?.kind;
          return kind === "manual" || kind === "vip";
        })
      : [];

    // Prefer available seats when a row has unselected available seats; otherwise toggle blocked seats in the row.
    const targetSeats = availableInRow.some((seat) => !selectedSet.has(seat))
      ? availableInRow
      : blockedInRow.length > 0
        ? blockedInRow
        : availableInRow;

    if (!targetSeats.length) return;

    const allTargetSelected = targetSeats.every((seat) => selectedSet.has(seat));
    if (allTargetSelected) {
      const removeSet = new Set(targetSeats);
      onChangeSelectedSeats(selectedSeats.filter((seat) => !removeSet.has(seat)));
    } else {
      const nextSeats = sortSeats([...new Set([...selectedSeats, ...targetSeats])]);
      if (maxSeats && nextSeats.length > maxSeats) {
        alert(`You can select up to ${maxSeats} seats at a time.`);
        return;
      }
      onChangeSelectedSeats(nextSeats);
    }
  };

  const selectAllBlocked = () => {
    if (!blockedSeatsInShow.length) return;
    const allSelected = blockedSeatsInShow.every((seat) => selectedSet.has(seat));
    if (allSelected) {
      const blockedSet = new Set(blockedSeatsInShow);
      onChangeSelectedSeats(selectedSeats.filter((seat) => !blockedSet.has(seat)));
    } else {
      onChangeSelectedSeats(sortSeats([...new Set([...selectedSeats, ...blockedSeatsInShow])]));
    }
  };

  const renderSeatButton = (rowLetter, col) => {
    const seatId = `${rowLetter}${col}`;
    const info = seatStatusMap.get(seatId);
    const kind = info?.kind || "available";
    const isBlockedUnavailable = !allowBlockedSelection && (kind === "vip" || kind === "manual");
    const isLocked = kind === "sold" || kind === "held" || isBlockedUnavailable;
    const isSelected = selectedSet.has(seatId);

    const vipExtra = info?.block?.block_reference || info?.block?.vip_notes;
    const selectHint = allowBlockedSelection ? " (click to select)" : "";
    const title =
      kind === "sold"
        ? `Seat ${seatId} · Sold (${info.label})`
        : kind === "held"
          ? `Seat ${seatId} · Held in checkout (${info.label})`
          : kind === "vip"
            ? `Seat ${seatId} · VIP: ${info.label}${vipExtra ? ` (${vipExtra})` : ""}${selectHint}`
            : kind === "manual"
              ? `Seat ${seatId} · ${info.label ? `Blocked for: ${info.label}` : "Manually blocked"}${selectHint}`
              : `Seat ${seatId} · Available (click to select)`;

    let colorClass = "border border-[#DC1C24]/70 text-[#EF232C] hover:bg-[#DC1C24]/20 cursor-pointer";
    if (kind === "sold" || kind === "held") {
      colorClass = "bg-zinc-800 text-zinc-600 cursor-not-allowed";
    } else if (kind === "vip") {
      colorClass = isBlockedUnavailable
        ? "border border-amber-400/50 bg-amber-500/15 text-amber-200/75 cursor-not-allowed"
        : isSelected
          ? "border-2 border-white bg-amber-500 text-black font-black shadow-md cursor-pointer"
          : "border border-amber-400/80 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35 cursor-pointer";
    } else if (kind === "manual") {
      colorClass = isBlockedUnavailable
        ? "border border-sky-400/50 bg-sky-500/15 text-sky-200/75 cursor-not-allowed"
        : isSelected
          ? "border-2 border-white bg-sky-500 text-black font-black shadow-md cursor-pointer"
          : "border border-sky-400/80 bg-sky-500/20 text-sky-200 hover:bg-sky-500/35 cursor-pointer";
    } else if (isSelected) {
      colorClass = "border-2 border-white bg-[#DC1C24] text-white font-black shadow-md shadow-[#DC1C24]/30 cursor-pointer";
    }

    return (
      <button
        key={seatId}
        type="button"
        disabled={isLocked}
        onClick={() => toggleSeat(seatId)}
        title={title}
        aria-label={title}
        aria-pressed={isSelected}
        className={`relative h-8 w-8 rounded text-[11px] font-semibold transition touch-manipulation ${colorClass}`}
      >
        {col}
        {kind === "vip" && !isSelected && (
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
        )}
        {isSelected && (
          <span className="sr-only">Selected</span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Show picker + summary counts */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {!hideShowSelect && (
          <select
            value={selectedShowKey}
            onChange={(event) => {
              onSelectShowKey(event.target.value);
              onChangeSelectedSeats([]);
            }}
            aria-label="Choose show for seat map"
            className="min-w-0 flex-1 border border-zinc-700 bg-black px-3 py-2.5 text-xs text-white outline-none focus:border-[#ff1736]"
          >
            {showOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}{!opt.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </select>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-300">
            {counts.available} free
          </span>
          <span className="rounded-full border border-zinc-700 bg-black px-2.5 py-1 text-zinc-300">
            {counts.sold} sold{counts.held > 0 ? ` · ${counts.held} held` : ""}
          </span>
          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-semibold text-sky-300">
            {counts.manual} general blocked
          </span>
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-300">
            {counts.vip} VIP
          </span>
          {maxSeats && (
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-400">
              Max {maxSeats} per ticket
            </span>
          )}
        </div>
      </div>

      {/* Legend + Quick selection toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-black/60 px-3.5 py-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-4 text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded border border-[#DC1C24]/80" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded border border-sky-400 bg-sky-500/25" />
            General blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded border border-amber-400 bg-amber-500/25" />
            VIP blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded border-2 border-white bg-[#DC1C24]" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded bg-zinc-800" />
            Sold / Held
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allowBlockedSelection && blockedSeatsInShow.length > 0 && (
            <button
              type="button"
              onClick={selectAllBlocked}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/20 cursor-pointer"
            >
              <Lock className="h-3 w-3" />
              {blockedSeatsInShow.every((seat) => selectedSet.has(seat))
                ? `Deselect blocked (${blockedSeatsInShow.length})`
                : `Select all blocked (${blockedSeatsInShow.length})`}
            </button>
          )}
          {selectedSeats.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeSelectedSeats([])}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 transition hover:bg-zinc-800 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Clear ({selectedSeats.length})
            </button>
          )}
        </div>
      </div>

      {/* 86-Seat Auditorium Grid */}
      <div className="rounded-xl border border-zinc-800 bg-black p-4">
        <p className="mb-3 text-center text-[11px] text-zinc-500">
          {allowBlockedSelection ? (
            <>
              Tap seats or click a <strong className="text-zinc-300">Row</strong> button to select/unselect an entire row. Click blocked seats (blue/gold) to unblock or reassign.
            </>
          ) : (
            <>
              Tap available seats or click a <strong className="text-zinc-300">Row</strong> button to select seats for this booking. Blocked (blue/gold) and sold seats cannot be booked for cash.
            </>
          )}
        </p>

        <div className="w-full max-w-full overflow-x-auto pb-2">
          <div className="mx-auto min-w-max space-y-2">
            {SRV_SEAT_LAYOUT.map((rowConfig) => {
              const rowSeats = getRowSeats(rowConfig);
              const rowSelectableCount = rowSeats.filter((seat) => {
                const kind = seatStatusMap.get(seat)?.kind;
                if (kind === "sold" || kind === "held") return false;
                if (!allowBlockedSelection && (kind === "manual" || kind === "vip")) return false;
                return true;
              }).length;
              const rowSelectedCount = rowSeats.filter((seat) => selectedSet.has(seat)).length;

              return (
                <div key={rowConfig.row} className="mx-auto flex w-max items-center gap-2">
                  <button
                    type="button"
                    disabled={rowSelectableCount === 0}
                    onClick={() => toggleRow(rowConfig)}
                    title={`Select or deselect Row ${rowConfig.row}`}
                    className={`w-11 rounded border px-1.5 py-1 text-[10px] font-bold transition ${
                      rowSelectableCount === 0
                        ? "border-zinc-800 text-zinc-600 cursor-not-allowed"
                        : rowSelectedCount > 0
                          ? "border-[#ff1736] bg-[#ff1736]/20 text-white cursor-pointer"
                          : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                    }`}
                  >
                    Row {rowConfig.row}
                  </button>

                  {rowConfig.full ? (
                    <div className="flex gap-1.5">
                      {rowConfig.full.map((col) => renderSeatButton(rowConfig.row, col))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      {rowConfig.left.map((col) => renderSeatButton(rowConfig.row, col))}
                      <div className="mx-0.5 flex h-8 w-14 select-none items-center justify-center rounded border border-white/10 bg-zinc-950 text-[9px] uppercase tracking-wider text-zinc-500">
                        {rowConfig.row === "F" ? "Booth" : ""}
                      </div>
                      {rowConfig.right.map((col) => renderSeatButton(rowConfig.row, col))}
                    </div>
                  )}

                  <span className="w-5 text-left text-xs font-bold text-zinc-500">{rowConfig.row}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mx-auto mt-5 w-[min(85vw,28rem)] text-center">
          <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-[#DC1C24] to-transparent shadow-lg shadow-[#DC1C24]/40" />
          <p className="mt-1.5 text-[10px] uppercase tracking-widest text-zinc-500">Screen This Way</p>
        </div>
      </div>

      {/* Selected seats breakdown */}
      {selectedSeats.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-white">
            <Check className="h-3.5 w-3.5 text-[#ff5368]" />
            Selected ({selectedSeats.length}):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {selectedSeats.map((seat) => {
              const info = seatStatusMap.get(seat);
              const kind = info?.kind || "available";
              return (
                <button
                  key={`chip-${seat}`}
                  type="button"
                  onClick={() => toggleSeat(seat)}
                  title="Click to remove from selection"
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                    kind === "vip"
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                      : kind === "manual"
                        ? "border-sky-500/40 bg-sky-500/15 text-sky-200"
                        : "border-rose-500/40 bg-rose-500/15 text-rose-200"
                  }`}
                >
                  {kind === "vip" && <Crown className="h-2.5 w-2.5" />}
                  {seat}
                  <span className="text-zinc-400">×</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

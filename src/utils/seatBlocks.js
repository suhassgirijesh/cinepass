import { formatShowDateLong, formatShowTime } from "./showSchedule.js";

// Exact 86-seater layout for SRV Theatre, Malleshwaram (8 rows: A-H)
// Front 3 rows (A-C): 12 seats each = 36 seats
// Rear 5 rows (D-H): 5 left + 5 right around central booth = 50 seats
export const SRV_SEAT_LAYOUT = [
  { row: "H", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "G", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "F", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "E", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "D", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "C", full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { row: "B", full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { row: "A", full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
];

export function getRowSeats(rowConfig) {
  const cols = rowConfig.full || [...rowConfig.left, ...rowConfig.right];
  return cols.map((col) => `${rowConfig.row}${col}`);
}

export function isValidAuditoriumSeat(seat) {
  const match = /^([A-H])([1-9]|1[0-2])$/.exec(String(seat || "").trim().toUpperCase());
  if (!match) return false;
  const row = match[1];
  const col = Number(match[2]);
  if (["A", "B", "C"].includes(row)) return col >= 1 && col <= 12;
  return col >= 1 && col <= 10;
}

export function parseSeatList(rawInput) {
  const tokens = String(rawInput || "")
    .split(/[\s,;]+/)
    .map((token) => token.trim().toUpperCase())
    .filter(Boolean);

  const expanded = [];
  const invalidSeats = [];

  for (const token of tokens) {
    const rangeMatch = /^([A-H])([1-9]|1[0-2])-([A-H]?)([1-9]|1[0-2])$/.exec(token);
    if (rangeMatch) {
      const startRow = rangeMatch[1];
      const startCol = Number(rangeMatch[2]);
      const endRow = rangeMatch[3] || startRow;
      const endCol = Number(rangeMatch[4]);
      if (startRow !== endRow) {
        invalidSeats.push(token);
        continue;
      }
      const from = Math.min(startCol, endCol);
      const to = Math.max(startCol, endCol);
      let rangeInvalid = false;
      const rowExpanded = [];
      for (let col = from; col <= to; col += 1) {
        const seat = `${startRow}${col}`;
        if (!isValidAuditoriumSeat(seat)) {
          rangeInvalid = true;
          break;
        }
        rowExpanded.push(seat);
      }
      if (rangeInvalid) invalidSeats.push(token);
      else expanded.push(...rowExpanded);
      continue;
    }

    if (isValidAuditoriumSeat(token)) expanded.push(token);
    else invalidSeats.push(token);
  }

  return { seats: sortSeats([...new Set(expanded)]), invalidSeats: [...new Set(invalidSeats)] };
}

export function compareSeats(a, b) {
  if (a === b) return 0;
  const rowCompare = a[0].localeCompare(b[0]);
  if (rowCompare !== 0) return rowCompare;
  return Number(a.slice(1)) - Number(b.slice(1));
}

export function sortSeats(seats) {
  return [...seats].sort(compareSeats);
}

export function getSeatInputDiagnostics(seats, slotKey, allBookings, seatBlocks) {
  if (!slotKey || !seats.length) {
    return { soldSeats: [], existingVipSeats: [], promotableManualSeats: [] };
  }

  const soldSet = new Set(
    allBookings
      .filter((booking) => makeShowSlotKey(booking) === slotKey)
      .map((booking) => booking.seat)
  );
  const blockMap = new Map(
    seatBlocks
      .filter((block) => makeShowSlotKey(block) === slotKey)
      .map((block) => [block.seat, block])
  );

  const soldSeats = [];
  const existingVipSeats = [];
  const promotableManualSeats = [];

  for (const seat of seats) {
    if (soldSet.has(seat)) {
      soldSeats.push(seat);
      continue;
    }
    const existing = blockMap.get(seat);
    if (existing) {
      if (existing.block_type === "vip") {
        existingVipSeats.push(`${seat} (${existing.vip_name})`);
      } else {
        promotableManualSeats.push(seat);
      }
    }
  }

  return { soldSeats, existingVipSeats, promotableManualSeats };
}

export function makeBlockKey(block) {
  return `${block.movie_title}|${block.theater_name}|${block.show_date}|${block.show_time}|${block.seat}`;
}

export function makeShowSlotKey(item) {
  return `${item.movie_title}|${item.theater_name}|${item.show_date}|${item.show_time}`;
}

export function formatShowSlot(item) {
  return `${item.movie_title} · ${item.theater_name} · ${formatShowDateLong(item.show_date)} · ${formatShowTime(item.show_time)}`;
}

export function groupVipBlocks(seatBlocks) {
  const groups = new Map();

  for (const block of seatBlocks) {
    if (block.block_type !== "vip" || !block.vip_name) continue;
    const normalizedName = block.vip_name.trim().toLowerCase();
    const key = `${normalizedName}|${makeShowSlotKey(block)}`;
    let entry = groups.get(key);
    if (!entry) {
      entry = {
        key,
        vipName: block.vip_name.trim(),
        notesSet: new Set(),
        movieTitle: block.movie_title,
        theaterName: block.theater_name,
        showDate: block.show_date,
        showTime: block.show_time,
        showSlotKey: makeShowSlotKey(block),
        seats: [],
        earliestCreatedAt: block.created_at,
        latestCheckInAt: null,
      };
      groups.set(key, entry);
    }

    if (block.vip_notes?.trim()) entry.notesSet.add(block.vip_notes.trim());
    if (block.created_at && (!entry.earliestCreatedAt || block.created_at < entry.earliestCreatedAt)) {
      entry.earliestCreatedAt = block.created_at;
    }
    if (block.checked_in_at && (!entry.latestCheckInAt || block.checked_in_at > entry.latestCheckInAt)) {
      entry.latestCheckInAt = block.checked_in_at;
    }

    entry.seats.push({
      seat: block.seat,
      checkedInAt: block.checked_in_at || null,
      checkedInBy: block.checked_in_by || null,
      createdAt: block.created_at || null,
      row: block,
    });
  }

  return Array.from(groups.values()).map((entry) => {
    const seats = [...entry.seats].sort((a, b) => compareSeats(a.seat, b.seat));
    const checkedInCount = seats.filter((item) => Boolean(item.checkedInAt)).length;
    return {
      key: entry.key,
      vipName: entry.vipName,
      vipNotes: Array.from(entry.notesSet).join(" · "),
      movieTitle: entry.movieTitle,
      theaterName: entry.theaterName,
      showDate: entry.showDate,
      showTime: entry.showTime,
      showSlotKey: entry.showSlotKey,
      seats,
      seatLabels: seats.map((item) => item.seat),
      checkedInCount,
      allCheckedIn: seats.length > 0 && checkedInCount === seats.length,
      earliestCreatedAt: entry.earliestCreatedAt,
      latestCheckInAt: entry.latestCheckInAt,
    };
  });
}

export function csvEscape(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildVipCheckInText(vipGroups, showLabel) {
  const totalSeats = vipGroups.reduce((sum, group) => sum + group.seats.length, 0);
  const header = [
    `CinePass VIP Guest List${showLabel ? ` — ${showLabel}` : ""}`,
    `Guests: ${vipGroups.length} | Total VIP Seats: ${totalSeats}`,
    "",
  ];
  const lines = vipGroups.map((group, index) => {
    const status = group.allCheckedIn
      ? "Checked in"
      : group.checkedInCount > 0
        ? `${group.checkedInCount}/${group.seats.length} checked in`
        : "Pending";
    const notesPart = group.vipNotes ? ` (${group.vipNotes})` : "";
    return `${index + 1}. ${group.vipName}${notesPart} — Seat${group.seats.length > 1 ? "s" : ""}: ${group.seatLabels.join(", ")} | ${formatShowDateLong(group.showDate)} ${formatShowTime(group.showTime)} [${status}]`;
  });
  return [...header, ...lines].join("\n");
}

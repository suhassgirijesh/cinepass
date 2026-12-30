import { makeShowSlotKey } from "./seatBlocks.js";

export function toPaise(rupees) {
  const numeric = Number(rupees || 0);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function formatInrFromPaise(paise) {
  const normalized = Math.round(Number(paise || 0));
  const hasFraction = normalized % 100 !== 0;
  return `₹${(normalized / 100).toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  })}`;
}

export function summarizeRevenueByShow(allBookings, showSchedules) {
  const slotMap = new Map();

  for (const show of showSchedules) {
    const key = makeShowSlotKey(show);
    if (!slotMap.has(key)) {
      slotMap.set(key, {
        key,
        id: show.id,
        movieTitle: show.movie_title,
        theaterName: show.theater_name,
        showDate: show.show_date,
        showTime: show.show_time,
        isActive: Boolean(show.is_active),
        soldCount: 0,
        orderIds: new Set(),
        onlineSeats: 0,
        onlinePaise: 0,
        cashSeats: 0,
        cashPaise: 0,
        totalPaise: 0,
      });
    }
  }

  for (const booking of allBookings) {
    const key = makeShowSlotKey(booking);
    let entry = slotMap.get(key);
    if (!entry) {
      entry = {
        key,
        id: key,
        movieTitle: booking.movie_title,
        theaterName: booking.theater_name,
        showDate: booking.show_date,
        showTime: booking.show_time,
        isActive: false,
        soldCount: 0,
        orderIds: new Set(),
        onlineSeats: 0,
        onlinePaise: 0,
        cashSeats: 0,
        cashPaise: 0,
        totalPaise: 0,
      };
      slotMap.set(key, entry);
    }

    const amountPaise = toPaise(booking.price);
    entry.soldCount += 1;
    if (booking.booking_id) entry.orderIds.add(booking.booking_id);
    entry.totalPaise += amountPaise;

    if (booking.payment_method === "cash") {
      entry.cashSeats += 1;
      entry.cashPaise += amountPaise;
    } else {
      entry.onlineSeats += 1;
      entry.onlinePaise += amountPaise;
    }
  }

  const shows = Array.from(slotMap.values())
    .filter((entry) => entry.isActive || entry.soldCount > 0)
    .map((entry) => ({
      key: entry.key,
      id: entry.id,
      movieTitle: entry.movieTitle,
      theaterName: entry.theaterName,
      showDate: entry.showDate,
      showTime: entry.showTime,
      isActive: entry.isActive,
      soldCount: entry.soldCount,
      ordersCount: entry.orderIds.size,
      onlineSeats: entry.onlineSeats,
      onlinePaise: entry.onlinePaise,
      cashSeats: entry.cashSeats,
      cashPaise: entry.cashPaise,
      totalPaise: entry.totalPaise,
    }))
    .sort((a, b) => {
      const dateCmp = String(a.showDate || "").localeCompare(String(b.showDate || ""));
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = String(a.showTime || "").localeCompare(String(b.showTime || ""));
      if (timeCmp !== 0) return timeCmp;
      const movieCmp = String(a.movieTitle || "").localeCompare(String(b.movieTitle || ""));
      if (movieCmp !== 0) return movieCmp;
      return String(a.theaterName || "").localeCompare(String(b.theaterName || ""));
    });

  const allOrderIds = new Set();
  for (const booking of allBookings) {
    if (booking.booking_id) allOrderIds.add(booking.booking_id);
  }

  const totals = shows.reduce(
    (acc, show) => {
      acc.soldCount += show.soldCount;
      acc.onlineSeats += show.onlineSeats;
      acc.onlinePaise += show.onlinePaise;
      acc.cashSeats += show.cashSeats;
      acc.cashPaise += show.cashPaise;
      acc.totalPaise += show.totalPaise;
      return acc;
    },
    {
      soldCount: 0,
      ordersCount: allOrderIds.size,
      onlineSeats: 0,
      onlinePaise: 0,
      cashSeats: 0,
      cashPaise: 0,
      totalPaise: 0,
    }
  );

  return { shows, totals };
}

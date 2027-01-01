import { makeShowSlotKey } from "./seatBlocks.js";

export const DEFAULT_ESTIMATED_FEE_PER_SEAT_PAISE = 450; // ~₹4.50 fallback per online ticket when not yet synced from Razorpay.

export function toPaise(rupees) {
  const numeric = Number(rupees || 0);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function formatInrFromPaise(paise, { forceDecimals = false } = {}) {
  const normalized = Math.round(Number(paise || 0));
  const hasFraction = forceDecimals || normalized % 100 !== 0;
  const sign = normalized < 0 ? "-" : "";
  const abs = Math.abs(normalized);
  return `${sign}₹${(abs / 100).toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  })}`;
}

export function summarizeRevenueByShow(
  allBookings,
  showSchedules,
  paymentFees = [],
  estimatedFeePerSeatPaise = DEFAULT_ESTIMATED_FEE_PER_SEAT_PAISE
) {
  const feeByPaymentId = new Map();
  for (const fee of paymentFees || []) {
    if (fee?.payment_id) feeByPaymentId.set(String(fee.payment_id), fee);
  }

  const slotMap = new Map();

  const ensureSlot = (source, isActive = false) => {
    const key = makeShowSlotKey(source);
    let entry = slotMap.get(key);
    if (!entry) {
      entry = {
        key,
        id: source.id || key,
        movieTitle: source.movie_title,
        theaterName: source.theater_name,
        showDate: source.show_date,
        showTime: source.show_time,
        isActive,
        soldCount: 0,
        orderIds: new Set(),
        onlineSeats: 0,
        onlinePaise: 0,
        cashSeats: 0,
        cashPaise: 0,
        totalPaise: 0,
        onlinePaymentSeats: new Map(), // payment_id -> seat count in this show
        unlinkedOnlineSeats: 0,
      };
      slotMap.set(key, entry);
    }
    return entry;
  };

  for (const show of showSchedules || []) {
    ensureSlot(show, Boolean(show.is_active));
  }

  for (const booking of allBookings || []) {
    const entry = ensureSlot(booking, false);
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
      const paymentId = typeof booking.payment_id === "string" ? booking.payment_id.trim() : "";
      if (paymentId) {
        entry.onlinePaymentSeats.set(paymentId, (entry.onlinePaymentSeats.get(paymentId) || 0) + 1);
      } else {
        entry.unlinkedOnlineSeats += 1;
      }
    }
  }

  const shows = Array.from(slotMap.values())
    .filter((entry) => entry.isActive || entry.soldCount > 0)
    .map((entry) => {
      let exactFeePaise = 0;
      let taxPaise = 0;
      let estimatedFeePaise = entry.unlinkedOnlineSeats * estimatedFeePerSeatPaise;
      let syncedPaymentsCount = 0;
      let estimatedPaymentsCount = 0;

      for (const [paymentId, seatCount] of entry.onlinePaymentSeats.entries()) {
        const feeRow = feeByPaymentId.get(paymentId);
        if (feeRow) {
          exactFeePaise += Math.round(Number(feeRow.fee_paise || 0));
          taxPaise += Math.round(Number(feeRow.tax_paise || 0));
          syncedPaymentsCount += 1;
        } else {
          estimatedFeePaise += seatCount * estimatedFeePerSeatPaise;
          estimatedPaymentsCount += 1;
        }
      }

      const razorpayFeePaise = exactFeePaise + estimatedFeePaise;
      const razorpayBaseFeePaise = Math.max(0, exactFeePaise - taxPaise);
      const netOnlinePaise = Math.max(0, entry.onlinePaise - razorpayFeePaise);
      const netTotalPaise = netOnlinePaise + entry.cashPaise;

      return {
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
        razorpayFeePaise,
        razorpayExactFeePaise: exactFeePaise,
        razorpayTaxPaise: taxPaise,
        razorpayBaseFeePaise,
        razorpayEstimatedFeePaise: estimatedFeePaise,
        netOnlinePaise,
        netTotalPaise,
        totalOnlinePaymentsCount: entry.onlinePaymentSeats.size,
        syncedPaymentsCount,
        estimatedPaymentsCount,
        hasEstimatedFees: estimatedFeePaise > 0,
      };
    })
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
  const seenPaymentIds = new Map();
  let unlinkedOnlineSeatsTotal = 0;

  for (const booking of allBookings || []) {
    if (booking.booking_id) allOrderIds.add(booking.booking_id);
    if (booking.payment_method !== "cash") {
      const paymentId = typeof booking.payment_id === "string" ? booking.payment_id.trim() : "";
      if (paymentId) {
        seenPaymentIds.set(paymentId, (seenPaymentIds.get(paymentId) || 0) + 1);
      } else {
        unlinkedOnlineSeatsTotal += 1;
      }
    }
  }

  let totalExactFeePaise = 0;
  let totalTaxPaise = 0;
  let totalEstimatedFeePaise = unlinkedOnlineSeatsTotal * estimatedFeePerSeatPaise;
  let totalSyncedPayments = 0;
  let totalEstimatedPayments = 0;

  for (const [paymentId, seatCount] of seenPaymentIds.entries()) {
    const feeRow = feeByPaymentId.get(paymentId);
    if (feeRow) {
      totalExactFeePaise += Math.round(Number(feeRow.fee_paise || 0));
      totalTaxPaise += Math.round(Number(feeRow.tax_paise || 0));
      totalSyncedPayments += 1;
    } else {
      totalEstimatedFeePaise += seatCount * estimatedFeePerSeatPaise;
      totalEstimatedPayments += 1;
    }
  }

  const baseTotals = shows.reduce(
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

  const razorpayFeePaise = totalExactFeePaise + totalEstimatedFeePaise;
  const razorpayBaseFeePaise = Math.max(0, totalExactFeePaise - totalTaxPaise);
  const netOnlinePaise = Math.max(0, baseTotals.onlinePaise - razorpayFeePaise);
  const netTotalPaise = netOnlinePaise + baseTotals.cashPaise;

  return {
    shows,
    totals: {
      ...baseTotals,
      razorpayFeePaise,
      razorpayExactFeePaise: totalExactFeePaise,
      razorpayTaxPaise: totalTaxPaise,
      razorpayBaseFeePaise,
      razorpayEstimatedFeePaise: totalEstimatedFeePaise,
      netOnlinePaise,
      netTotalPaise,
      totalOnlinePaymentsCount: seenPaymentIds.size,
      syncedPaymentsCount: totalSyncedPayments,
      estimatedPaymentsCount: totalEstimatedPayments,
      hasEstimatedFees: totalEstimatedFeePaise > 0,
    },
  };
}

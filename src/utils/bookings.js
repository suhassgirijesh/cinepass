import { compareSeats } from "./seatBlocks.js";
import { toPaise } from "./revenue.js";

/**
 * Group seat-level confirmed booking rows into one consolidated order per booking_id.
 */
export function groupBookingsByOrder(bookings) {
  const orderMap = new Map();

  for (const row of bookings || []) {
    if (!row?.booking_id) continue;
    let order = orderMap.get(row.booking_id);
    if (!order) {
      order = {
        bookingId: row.booking_id,
        customerName: row.customer_name || "Guest",
        customerEmail: row.customer_email || "",
        movieTitle: row.movie_title || "",
        theaterName: row.theater_name || "",
        showDate: row.show_date || "",
        showTime: row.show_time || "",
        paymentMethod: row.payment_method || "razorpay",
        paymentId: row.payment_id || "",
        ticketToken: row.ticket_token || "",
        createdAt: row.created_at || "",
        seats: [],
        seatLabels: [],
        memberCount: 0,
        totalPaise: 0,
        scannedCount: 0,
        allScanned: false,
        latestScannedAt: null,
      };
      orderMap.set(row.booking_id, order);
    }

    if (!order.ticketToken && row.ticket_token) {
      order.ticketToken = row.ticket_token;
    }

    const pricePaise = toPaise(row.price);
    order.seats.push({
      id: row.id,
      seat: row.seat,
      pricePaise,
      scannedAt: row.scanned_at || null,
    });
    order.totalPaise += pricePaise;

    if (row.scanned_at) {
      order.scannedCount += 1;
      if (!order.latestScannedAt || String(row.scanned_at) > String(order.latestScannedAt)) {
        order.latestScannedAt = row.scanned_at;
      }
    }
    if (row.created_at && (!order.createdAt || String(row.created_at) > String(order.createdAt))) {
      order.createdAt = row.created_at;
    }
  }

  return Array.from(orderMap.values()).map((order) => {
    const sortedSeats = [...order.seats].sort((a, b) => compareSeats(a.seat, b.seat));
    return {
      ...order,
      seats: sortedSeats,
      seatLabels: sortedSeats.map((item) => item.seat),
      memberCount: sortedSeats.length,
      allScanned: sortedSeats.length > 0 && order.scannedCount === sortedSeats.length,
    };
  });
}

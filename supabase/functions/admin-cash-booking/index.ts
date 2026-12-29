import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readJsonBody, RequestBodyError } from "../_shared/http.ts";

const appOrigin = "https://cinepass.shop";
const allowedOrigins = new Set([appOrigin, "https://www.cinepass.shop", "https://cinepass-code.vercel.app"]);

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : appOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

async function sendCashTicketEmail(rows: Record<string, unknown>[], bookingId: string, attemptId: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");

  const recipient = String(rows[0]?.customer_email || "");
  if (!recipient || rows.some((row) => row.customer_email !== recipient)) {
    throw new Error("Cash booking has no consistent customer email");
  }

  const first = rows[0];
  const seats = rows.map((row) => String(row.seat));
  const total = rows.reduce((sum, row) => sum + Number(row.price || 0), 0);
  const ticketUrl = "https://cinepass.shop/bookings";
  const from = Deno.env.get("RESEND_FROM_EMAIL") || "CinePass Tickets <tickets@cinepass.shop>";
  const safeName = escapeHtml(first.customer_name || "Moviegoer");
  const safeTitle = escapeHtml(first.movie_title);
  const safeTheater = escapeHtml(first.theater_name);
  const safeDate = escapeHtml(first.show_date);
  const safeTime = escapeHtml(first.show_time);
  const safeSeats = escapeHtml(seats.join(", "));
  const memberLabel = `${seats.length} ${seats.length === 1 ? "member" : "members"}`;
  const safeBookingId = escapeHtml(bookingId);
  const html = `<!doctype html><html><body style="margin:0;background:#090909;color:#f4f4f5;font-family:Arial,sans-serif;padding:32px 16px"><main style="max-width:560px;margin:auto;border:1px solid #27272a;border-radius:16px;background:#111;padding:28px"><p style="color:#ef233c;font-weight:bold;letter-spacing:3px">CINEPASS</p><h1 style="font-size:24px">Your cash booking is confirmed</h1><p>Hi ${safeName}, your cash payment was recorded and your M-Ticket is ready.</p><div style="background:#090909;border:1px solid #27272a;border-radius:12px;padding:18px;line-height:1.8"><strong>${safeTitle}</strong><br>${safeTheater}<br>${safeDate} · ${safeTime}<br>Seats (${memberLabel}): <strong>${safeSeats}</strong><br>Paid by cash: <strong>₹${total.toFixed(2)}</strong><br><span style="color:#a1a1aa;font-size:12px">Booking ID: ${safeBookingId}</span></div><p style="margin:24px 0"><a href="${ticketUrl}" style="display:inline-block;background:#ef233c;color:#fff;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold">Open My M-Tickets</a></p><p style="color:#a1a1aa;font-size:13px">Sign in with Google using this email address to view your single M-Ticket QR code covering all ${memberLabel}; show it once at entry.</p></main></body></html>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `cinepass-cash-ticket-${bookingId}-${attemptId}`,
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: `CinePass cash ticket confirmed: ${first.movie_title}`,
      html,
      text: `Your CinePass cash booking is confirmed. ${first.movie_title} at ${first.theater_name}, ${first.show_date} ${first.show_time}. Seats (${memberLabel}): ${seats.join(", ")}. Paid by cash: ₹${total.toFixed(2)}. Sign in to https://cinepass.shop/bookings with this Google email to view your single M-Ticket QR code and show it once at entry. Booking ID: ${bookingId}`,
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    console.error("Resend rejected cash ticket email", response.status);
    throw new Error(`Email delivery failed (${response.status})`);
  }
  const result = await response.json();
  console.info("Cash ticket email accepted by Resend", { bookingId, emailId: result.id });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  const headers = corsHeaders(origin);
  const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers });

  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed." }, 403);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: "Booking service is not configured." }, 503);

    const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);
    const auth = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await auth.auth.getUser();
    if (authError || !user) return json({ error: "Your session is invalid. Sign in again." }, 401);
    if (user.app_metadata?.role !== "admin") return json({ error: "Admin access is required." }, 403);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const body = await readJsonBody(request, 8 * 1024);

    if (body.action === "resend") {
      const bookingId = String(body.bookingId || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
        return json({ error: "Invalid booking ID." }, 400);
      }
      const { data: rows, error } = await admin.from("bookings")
        .select("booking_id,customer_email,customer_name,movie_title,theater_name,show_date,show_time,seat,price")
        .eq("booking_id", bookingId)
        .eq("status", "confirmed")
        .eq("payment_method", "cash")
        .order("seat");
      if (error) throw error;
      if (!rows?.length) return json({ error: "Confirmed cash booking not found." }, 404);
      await sendCashTicketEmail(rows, bookingId, crypto.randomUUID());
      return json({ emailSent: true, bookingId });
    }

    const bookingId = String(body.bookingId || "");
    const showId = String(body.showId || "");
    const customerName = String(body.customerName || "").trim();
    const customerEmail = String(body.customerEmail || "").trim();
    const seats = Array.isArray(body.seats) ? body.seats.map((seat: unknown) => String(seat).trim().toUpperCase()) : [];
    const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    if (!isUuid(bookingId) || !isUuid(showId) || customerName.length < 1 || customerName.length > 120
      || customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
      || seats.length < 1 || seats.length > 10 || new Set(seats).size !== seats.length
      || seats.some((seat: string) => !/^[A-H](?:[1-9]|1[0-2])$/.test(seat))
      || body.cashCollected !== true) {
      return json({ error: "Enter a valid customer, show, seats, and confirm cash was collected." }, 400);
    }

    const { error: bookingError } = await admin.rpc("create_admin_cash_booking", {
      p_booking_id: bookingId,
      p_show_id: showId,
      p_customer_name: customerName,
      p_customer_email: customerEmail,
      p_seats: seats,
    });
    if (bookingError) {
      const message = bookingError.message || "Could not create cash booking.";
      if (message.includes("SEAT_UNAVAILABLE")) return json({ error: "One or more selected seats are already booked, held, or manually blocked." }, 409);
      if (message.includes("SHOW_UNAVAILABLE")) return json({ error: "That show is inactive or no longer available." }, 409);
      if (message.includes("TICKET_PRICE_NOT_CONFIGURED")) return json({ error: "Ticket price is not configured." }, 503);
      if (message.includes("INVALID_CASH_BOOKING") || message.includes("INVALID_SEAT")) return json({ error: "Cash booking details are invalid." }, 400);
      throw bookingError;
    }

    const { data: rows, error: rowsError } = await admin.from("bookings")
      .select("booking_id,customer_email,customer_name,movie_title,theater_name,show_date,show_time,seat,price")
      .eq("booking_id", bookingId)
      .eq("status", "confirmed")
      .eq("payment_method", "cash")
      .order("seat");
    if (rowsError) throw rowsError;

    try {
      await sendCashTicketEmail(rows || [], bookingId, crypto.randomUUID());
      return json({ bookingId, emailSent: true, totalAmount: (rows || []).reduce((sum, row) => sum + Number(row.price || 0), 0) });
    } catch (emailError) {
      console.error("Cash booking is saved but the ticket email failed", { bookingId, error: String(emailError) });
      return json({ bookingId, emailSent: false, totalAmount: (rows || []).reduce((sum, row) => sum + Number(row.price || 0), 0), message: "Cash booking was saved. Use Resend ticket in the admin bookings table to retry the email." });
    }
  } catch (error) {
    if (error instanceof RequestBodyError) return json({ error: error.message }, error.status);
    console.error("Admin cash booking failed", error);
    return json({ error: "Could not complete cash booking. Please refresh and check the booking list before retrying." }, 500);
  }
});

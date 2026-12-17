import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const appOrigin = "https://cinepass.shop";
const allowedOrigins = new Set([appOrigin, "https://www.cinepass.shop", "https://cinepass-code.vercel.app"]);
function getCorsHeaders(origin: string | null) {
  return {
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : appOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("Origin");
  const corsHeaders = getCorsHeaders(requestOrigin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  if (requestOrigin && !allowedOrigins.has(requestOrigin)) return Response.json({ error: "Origin not allowed." }, { status: 403, headers: corsHeaders });
  let reservationId: string | null = null;
  let adminClient: ReturnType<typeof createClient> | null = null;
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return Response.json({ error: "Sign in is required." }, { status: 401, headers: corsHeaders });

    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user || !user.email) return Response.json({ error: "Valid Google sign in is required." }, { status: 401, headers: corsHeaders });
    if (user.app_metadata?.provider !== "google" && !user.app_metadata?.providers?.includes("google")) {
      return Response.json({ error: "Sign in with Google to book." }, { status: 403, headers: corsHeaders });
    }

    const { movieTitle, theaterName, showDate, showTime, showId, seats, customerName } = await req.json();
    if (typeof movieTitle !== "string" || movieTitle.length > 160 || typeof theaterName !== "string" || theaterName.length > 160 || typeof customerName !== "string" || !customerName.trim() || customerName.length > 120 || typeof showDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(showDate) || typeof showTime !== "string" || showTime.length > 40 || typeof showId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(showId) || !Array.isArray(seats) || seats.length < 1 || seats.length > 10 || seats.some((seat) => typeof seat !== "string" || !/^[A-H](?:[1-9]|1[0-2])$/.test(seat)) || new Set(seats).size !== seats.length) {
      return Response.json({ error: "Invalid booking details." }, { status: 400, headers: corsHeaders });
    }

    const secretKey = Deno.env.get("RAZORPAY_KEY_SECRET");
    const publicKey = Deno.env.get("RAZORPAY_KEY_ID");
    if (!secretKey || !publicKey) return Response.json({ error: "Payments are not configured." }, { status: 503, headers: corsHeaders });

    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceRoleKey) return Response.json({ error: "Booking service is not configured." }, { status: 503, headers: corsHeaders });
    const admin = createClient(supabaseUrl, serviceRoleKey);
    adminClient = admin;
    const { data: show, error: showError } = await admin.from("shows")
      .select("id,booking_opens_at,booking_closes_at")
      .eq("id", showId)
      .eq("movie_title", movieTitle)
      .eq("theater_name", theaterName)
      .eq("show_date", showDate)
      .eq("show_time", showTime)
      .eq("is_active", true)
      .maybeSingle();
    if (showError) {
      console.error("Could not verify show schedule", showError);
      return Response.json({ error: "Could not verify this show. Please try again." }, { status: 500, headers: corsHeaders });
    }
    if (!show) return Response.json({ error: "This show is no longer available for booking." }, { status: 409, headers: corsHeaders });
    const now = Date.now();
    if (show.booking_opens_at && now < new Date(show.booking_opens_at).getTime()) {
      return Response.json({ error: "Bookings for this show have not opened yet." }, { status: 409, headers: corsHeaders });
    }
    if (show.booking_closes_at && now >= new Date(show.booking_closes_at).getTime()) {
      return Response.json({ error: "Bookings for this show are closed." }, { status: 409, headers: corsHeaders });
    }
    const bookingId = crypto.randomUUID();
    const { data: reservation, error: reserveError } = await admin.rpc("reserve_booking_seats_v2", {
      p_booking_id: bookingId,
      p_user_id: user.id,
      p_movie_title: movieTitle,
      p_theater_name: theaterName,
      p_show_date: showDate,
      p_show_time: showTime,
      p_seats: seats,
      p_customer_name: customerName.trim(),
    });
    if (reserveError) {
      const conflict = reserveError.message.includes("SEAT_UNAVAILABLE");
      return Response.json({ error: conflict ? "One or more selected seats are no longer available." : "Could not reserve seats." }, { status: conflict ? 409 : 500, headers: corsHeaders });
    }
    reservationId = bookingId;
    const reservationPrice = Array.isArray(reservation) ? reservation[0] : reservation;
    const amount = Number(reservationPrice?.total_amount_paise);
    if (!Number.isSafeInteger(amount) || amount < 100) {
      await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      console.error("Reservation returned an invalid database price", reservation);
      return Response.json({ error: "Ticket pricing is not configured correctly." }, { status: 500, headers: corsHeaders });
    }

    const response = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${publicKey}:${secretKey}`)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount,
        currency: "INR",
        accept_partial: false,
        expire_by: Math.floor(Date.now() / 1000) + 1200,
        reference_id: bookingId,
        description: `CinePass ${movieTitle} (${seats.join(", ")})`,
        callback_url: `${appOrigin}/bookings?booking_id=${encodeURIComponent(bookingId)}`,
        callback_method: "get",
        customer: { name: customerName.trim(), email: user.email },
        notify: { sms: false, email: false },
        notes: { booking_id: bookingId, user_id: user.id },
        reminder_enable: false,
      }),
    });
    const paymentLink = await response.json();
    if (!response.ok || !paymentLink.id || !paymentLink.short_url) {
      await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      console.error("Razorpay payment link creation failed", JSON.stringify({
        httpStatus: response.status,
        code: paymentLink.error?.code,
        description: paymentLink.error?.description,
        field: paymentLink.error?.field,
        reason: paymentLink.error?.reason,
      }));
      return Response.json({ error: "Could not create a payment link." }, { status: 502, headers: corsHeaders });
    }

    let razorpayOrderId = paymentLink.order_id;
    if (typeof razorpayOrderId !== "string" || !razorpayOrderId) {
      const detailResponse = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLink.id)}`, {
        headers: { Authorization: `Basic ${btoa(`${publicKey}:${secretKey}`)}` },
      });
      const linkDetails = await detailResponse.json().catch(() => ({}));
      if (!detailResponse.ok || linkDetails.id !== paymentLink.id || linkDetails.reference_id !== bookingId
        || typeof linkDetails.order_id !== "string" || !linkDetails.order_id) {
        await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLink.id)}/cancel`, {
          method: "POST",
          headers: { Authorization: `Basic ${btoa(`${publicKey}:${secretKey}`)}` },
        }).catch(() => {});
        await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
        reservationId = null;
        console.error("Could not resolve Razorpay order ID for booking", JSON.stringify({
          httpStatus: detailResponse.status,
          paymentLinkId: paymentLink.id,
          referenceMatches: linkDetails.reference_id === bookingId,
          hasOrderId: Boolean(linkDetails.order_id),
        }));
        return Response.json({ error: "Could not verify the payment link. The seat hold was released; please try again." }, { status: 502, headers: corsHeaders });
      }
      razorpayOrderId = linkDetails.order_id;
    }

    const { error: linkError } = await admin.rpc("set_booking_payment_link_details", {
      p_booking_id: bookingId,
      p_payment_link_id: paymentLink.id,
      p_razorpay_order_id: razorpayOrderId,
    });
    if (linkError) {
      await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLink.id)}/cancel`, {
        method: "POST",
        headers: { Authorization: `Basic ${btoa(`${publicKey}:${secretKey}`)}` },
      }).catch(() => {});
      await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      reservationId = null;
      console.error("Could not attach payment link to reservation", linkError);
      return Response.json({ error: "Could not prepare the reservation." }, { status: 500, headers: corsHeaders });
    }
    reservationId = null;
    return Response.json({ shortUrl: paymentLink.short_url, bookingId }, { headers: corsHeaders });
  } catch (error) {
    if (adminClient && reservationId) {
      try { await adminClient.rpc("release_booking_reservation", { p_booking_id: reservationId }); } catch { /* best-effort release */ }
    }
    console.error("Booking creation failed", error);
    return Response.json({ error: "Could not start booking." }, { status: 500, headers: corsHeaders });
  }
});

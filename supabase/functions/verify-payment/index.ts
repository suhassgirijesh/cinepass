import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readJsonBody, RequestBodyError } from "../_shared/http.ts";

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
  const json = (body: Record<string, unknown>, status = 200) =>
    Response.json(body, { status, headers: corsHeaders });

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

async function sendBookingConfirmation(rows: any[], bookingId: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.warn("RESEND_API_KEY is not configured; booking email was skipped", bookingId);
    return;
  }
  const recipient = rows[0]?.customer_email;
  if (!recipient || rows.some((row) => row.customer_email !== recipient)) {
    throw new Error("Confirmed booking has no consistent customer email");
  }

  const first = rows[0];
  const seatLabels = rows.map((row) => String(row.seat));
  const total = rows.reduce((sum, row) => sum + Number(row.price || 0), 0);
  const ticketUrl = `https://cinepass.shop/bookings?booking_id=${encodeURIComponent(bookingId)}`;
  const from = Deno.env.get("RESEND_FROM_EMAIL") || "CinePass Tickets <tickets@cinepass.shop>";
  const memberLabel = `${seatLabels.length} ${seatLabels.length === 1 ? "member" : "members"}`;
  const html = `<!doctype html><html><body style="margin:0;background:#090909;color:#f4f4f5;font-family:Arial,sans-serif;padding:32px 16px"><main style="max-width:560px;margin:auto;border:1px solid #27272a;border-radius:16px;background:#111;padding:28px"><p style="color:#ef233c;font-weight:bold;letter-spacing:3px">CINEPASS</p><h1 style="font-size:24px">Your booking is confirmed</h1><p>Hi ${escapeHtml(first.customer_name || "Moviegoer")}, your payment was received and your M-Ticket is ready.</p><div style="background:#090909;border:1px solid #27272a;border-radius:12px;padding:18px;line-height:1.8"><strong>${escapeHtml(first.movie_title)}</strong><br>${escapeHtml(first.theater_name)}<br>${escapeHtml(first.show_date)} · ${escapeHtml(first.show_time)}<br>Seats (${memberLabel}): <strong>${escapeHtml(seatLabels.join(", "))}</strong><br>Total paid: <strong>₹${total.toFixed(2)}</strong><br><span style="color:#a1a1aa;font-size:12px">Booking ID: ${escapeHtml(bookingId)}</span></div><p style="margin:24px 0"><a href="${ticketUrl}" style="display:inline-block;background:#ef233c;color:#fff;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold">Open My M-Tickets</a></p><p style="color:#a1a1aa;font-size:13px">Sign in with the same Google account used to book. Your single M-Ticket QR code in My M-Tickets covers all ${memberLabel}; show it once at entry.</p></main></body></html>`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `cinepass-ticket-${bookingId}`,
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: `CinePass ticket confirmed: ${first.movie_title}`,
      html,
      text: `Your CinePass booking is confirmed. ${first.movie_title} at ${first.theater_name}, ${first.show_date} ${first.show_time}. Seats (${memberLabel}): ${seatLabels.join(", ")}. Total paid: ₹${total.toFixed(2)}. Open your M-Tickets: ${ticketUrl} (sign in with the same Google account) and show your single M-Ticket QR code once at entry. Booking ID: ${bookingId}`,
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    console.error("Resend rejected the booking confirmation", response.status);
    throw new Error(`Resend request failed with status ${response.status}`);
  }
  const result = await response.json();
  console.info("Booking confirmation email accepted by Resend", { bookingId, emailId: result.id });
}
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (requestOrigin && !allowedOrigins.has(requestOrigin)) return json({ error: "Origin not allowed." }, 403);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID");
    const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !razorpayKeyId || !razorpayKeySecret) {
      return json({ error: "Payment verification is not configured." }, 503);
    }

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user || !user.email) return json({ error: "Valid sign in is required." }, 401);
    if (user.app_metadata?.provider !== "google" && !user.app_metadata?.providers?.includes("google")) {
      return json({ error: "Sign in with Google to view tickets." }, 403);
    }

    const body = await readJsonBody(req);
    const bookingId = body?.bookingId;
    if (typeof bookingId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
      return json({ error: "Invalid booking reference." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: rows, error: bookingError } = await admin
      .from("bookings")
      .select("booking_id,user_id,status,payment_link_id,price,customer_email,customer_name,movie_title,theater_name,show_date,show_time,seat")
      .eq("booking_id", bookingId)
      .eq("user_id", user.id);
    if (bookingError) throw bookingError;
    if (!rows?.length) return json({ status: "released" });
    if (rows.every((row) => row.status === "confirmed")) {
      try { await sendBookingConfirmation(rows, bookingId); }
      catch (emailError) { console.error("Booking email delivery failed; a later verification can retry", emailError); }
      return json({ status: "confirmed" });
    }

    const paymentLinkId = rows[0].payment_link_id;
    if (!paymentLinkId || rows.some((row) => row.payment_link_id !== paymentLinkId)) {
      return json({ status: "pending" });
    }
    const expectedAmount = Math.round(rows.reduce((sum, row) => sum + Number(row.price || 0), 0) * 100);
    if (!Number.isSafeInteger(expectedAmount) || expectedAmount < 100) throw new Error("Invalid stored booking total");

    const razorpayResponse = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}`, {
      headers: { Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}` },
    });
    const paymentLink = await razorpayResponse.json();
    if (!razorpayResponse.ok) {
      console.error("Razorpay payment-link verification failed", JSON.stringify({ status: razorpayResponse.status, code: paymentLink.error?.code }));
      return json({ error: "Could not verify the payment yet." }, 502);
    }

    if (paymentLink.id !== paymentLinkId || paymentLink.reference_id !== bookingId
      || paymentLink.currency !== "INR" || Number(paymentLink.amount) !== expectedAmount) {
      console.error("Payment link does not match booking", bookingId);
      return json({ error: "Payment details do not match this booking." }, 409);
    }
    if (paymentLink.status === "expired" || paymentLink.status === "cancelled") {
      const { error: releaseError } = await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      if (releaseError) throw releaseError;
      return json({ status: paymentLink.status });
    }
    if (paymentLink.status !== "paid" || Number(paymentLink.amount_paid) !== expectedAmount) {
      return json({ status: "pending" });
    }

    const payments = Array.isArray(paymentLink.payments) ? paymentLink.payments : [];
    let payment = payments.find((item: any) => item.status === "captured" && Number(item.amount) === expectedAmount);
    if (!payment && typeof paymentLink.payment_id === "string") {
      const paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentLink.payment_id)}`, {
        headers: { Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}` },
      });
      if (paymentResponse.ok) {
        const paymentDetails = await paymentResponse.json();
        if (paymentDetails.status === "captured" && Number(paymentDetails.amount) === expectedAmount) payment = paymentDetails;
      }
    }
    const paymentId = payment?.payment_id || payment?.id;
    if (typeof paymentId !== "string") return json({ status: "pending" });

    const { error: confirmError } = await admin.rpc("confirm_booking_payment", {
      p_booking_id: bookingId,
      p_payment_link_id: paymentLinkId,
      p_payment_id: paymentId,
      p_amount: expectedAmount,
    });
    if (confirmError) {
      console.error("Verified payment could not confirm booking", JSON.stringify({ bookingId, code: confirmError.code, message: confirmError.message }));
      return json({ error: "Payment was verified, but ticket confirmation needs attention." }, 409);
    }

    // Best-effort capture of exact Razorpay commission (never blocks confirmation).
    try {
      let feeSource = payment;
      if (typeof feeSource?.fee !== "number") {
        const feeResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
          headers: { Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}` },
        });
        if (feeResponse.ok) feeSource = await feeResponse.json();
        else await feeResponse.body?.cancel();
      }
      if (typeof feeSource?.fee === "number" && Number.isFinite(feeSource.fee)) {
        const feePaise = Math.max(0, Math.round(feeSource.fee));
        const taxPaise = typeof feeSource?.tax === "number" && Number.isFinite(feeSource.tax)
          ? Math.max(0, Math.round(feeSource.tax))
          : 0;
        const { error: feeError } = await admin.from("payment_fees").upsert({
          payment_id: paymentId,
          booking_id: bookingId,
          amount_paise: expectedAmount,
          fee_paise: feePaise,
          tax_paise: taxPaise,
          net_paise: Math.max(0, expectedAmount - feePaise),
          method: typeof feeSource?.method === "string" ? feeSource.method.slice(0, 40) : null,
          fetched_at: new Date().toISOString(),
        }, { onConflict: "payment_id" });
        if (feeError) console.error("Could not save payment fee during verification", { bookingId, error: feeError.message });
      }
    } catch (feeErr) {
      console.error("Payment fee capture failed during verification", { bookingId, error: String(feeErr) });
    }

    try { await sendBookingConfirmation(rows, bookingId); }
    catch (emailError) { console.error("Booking email delivery failed; a later verification can retry", emailError); }
    return json({ status: "confirmed" });
  } catch (error) {
    if (error instanceof RequestBodyError) return json({ error: error.message }, error.status);
    console.error("Payment verification failed", error);
    return json({ error: "Could not verify the payment." }, 500);
  }
});

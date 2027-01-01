import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readLimitedBody, RequestBodyError } from "../_shared/http.ts";

const ticketPageUrl = "https://cinepass.shop/bookings";

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

async function sendBookingConfirmation(supabaseAdmin: ReturnType<typeof createClient>, bookingId: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.warn("RESEND_API_KEY is not configured; booking email was skipped", bookingId);
    return;
  }

  const { data: seats, error } = await supabaseAdmin.from("bookings")
    .select("booking_id,customer_email,customer_name,movie_title,theater_name,show_date,show_time,seat,price")
    .eq("booking_id", bookingId)
    .eq("status", "confirmed")
    .order("seat");
  if (error) throw error;
  if (!seats?.length) throw new Error("Confirmed booking rows not found for email");

  const recipient = seats[0].customer_email;
  if (!recipient || seats.some((seat) => seat.customer_email !== recipient)) {
    throw new Error("Confirmed booking has no consistent customer email");
  }

  const first = seats[0];
  const seatLabels = seats.map((seat) => String(seat.seat));
  const total = seats.reduce((sum, seat) => sum + Number(seat.price || 0), 0);
  const from = Deno.env.get("RESEND_FROM_EMAIL") || "CinePass Tickets <tickets@cinepass.shop>";
  const safeName = escapeHtml(first.customer_name || "Moviegoer");
  const safeTitle = escapeHtml(first.movie_title);
  const safeTheater = escapeHtml(first.theater_name);
  const safeDate = escapeHtml(first.show_date);
  const safeTime = escapeHtml(first.show_time);
  const safeSeats = escapeHtml(seatLabels.join(", "));
  const safeBookingId = escapeHtml(bookingId);
  const memberLabel = `${seatLabels.length} ${seatLabels.length === 1 ? "member" : "members"}`;
  const html = `<!doctype html><html><body style="margin:0;background:#090909;color:#f4f4f5;font-family:Arial,sans-serif;padding:32px 16px"><main style="max-width:560px;margin:auto;border:1px solid #27272a;border-radius:16px;background:#111;padding:28px"><p style="color:#ef233c;font-weight:bold;letter-spacing:3px">CINEPASS</p><h1 style="font-size:24px">Your booking is confirmed</h1><p>Hi ${safeName}, your payment was received and your M-Ticket is ready.</p><div style="background:#090909;border:1px solid #27272a;border-radius:12px;padding:18px;line-height:1.8"><strong>${safeTitle}</strong><br>${safeTheater}<br>${safeDate} · ${safeTime}<br>Seats (${memberLabel}): <strong>${safeSeats}</strong><br>Total paid: <strong>₹${total.toFixed(2)}</strong><br><span style="color:#a1a1aa;font-size:12px">Booking ID: ${safeBookingId}</span></div><p style="margin:24px 0"><a href="${ticketPageUrl}" style="display:inline-block;background:#ef233c;color:#fff;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold">Open My M-Tickets</a></p><p style="color:#a1a1aa;font-size:13px">Sign in with the same Google account used to book. Your single M-Ticket QR code in My M-Tickets covers all ${memberLabel}; show it once at entry.</p></main></body></html>`;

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
      text: `Your CinePass booking is confirmed. ${first.movie_title} at ${first.theater_name}, ${first.show_date} ${first.show_time}. Seats (${memberLabel}): ${seatLabels.join(", ")}. Total paid: ₹${total.toFixed(2)}. Open your M-Tickets: ${ticketPageUrl} (sign in with the same Google account) and show your single M-Ticket QR code once at entry. Booking ID: ${bookingId}`,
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

async function verifySignature(body: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  const expected = Array.from(result, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (signature.length !== expected.length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) mismatch |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  return mismatch === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  try {
    const rawBody = new TextDecoder().decode(await readLimitedBody(req, 256 * 1024));
    const secret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
    const signature = req.headers.get("x-razorpay-signature") || "";
    if (!secret || !(await verifySignature(rawBody, signature, secret))) return new Response("Invalid signature", { status: 401 });

    const event = JSON.parse(rawBody);
    console.info("Razorpay webhook event received", event.event || "unknown");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) throw new Error("Webhook database configuration is missing");
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    if (event.event === "payment.failed") {
      const payment = event.payload?.payment?.entity;
      if (payment?.status !== "failed" || typeof payment.order_id !== "string" || !payment.order_id) {
        return Response.json({ ignored: true, reason: "Payment failure has no usable order reference." });
      }
      const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID");
      const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
      if (!razorpayKeyId || !razorpayKeySecret) throw new Error("Razorpay API credentials are missing");

      const { data: matchingRows, error: lookupError } = await supabaseAdmin.from("bookings")
        .select("booking_id,status,payment_link_id,razorpay_order_id")
        .eq("razorpay_order_id", payment.order_id);
      if (lookupError) throw lookupError;
      let rows = matchingRows || [];

      // Razorpay may not attach an order ID to a new payment link until a
      // customer starts a payment attempt. Resolve older/new links against
      // recent pending link records using the failed payment ID or order ID.
      if (!rows.length) {
        const recentCutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        const { data: pendingRows, error: pendingError } = await supabaseAdmin.from("bookings")
          .select("booking_id,status,payment_link_id,razorpay_order_id")
          .eq("status", "pending")
          .is("razorpay_order_id", null)
          .not("payment_link_id", "is", null)
          .gt("reservation_expires_at", new Date().toISOString())
          .gte("created_at", recentCutoff)
          .order("created_at", { ascending: false })
          .limit(500);
        if (pendingError) throw pendingError;

        const candidateLinks = [...new Map((pendingRows || []).map((row) => [row.payment_link_id, row])).values()];
        let lookupFailed = false;
        const matchedCandidate = (await Promise.all(candidateLinks.map(async (candidate) => {
          try {
            const response = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(candidate.payment_link_id)}`, {
              headers: { Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}` },
            });
            if (!response.ok) {
              lookupFailed = true;
              return null;
            }
            const linkDetails = await response.json();
            if (linkDetails.id !== candidate.payment_link_id || linkDetails.reference_id !== candidate.booking_id) return null;
            const paymentIsOnLink = Array.isArray(linkDetails.payments)
              && linkDetails.payments.some((linkPayment: any) => linkPayment.id === payment.id);
            return linkDetails.order_id === payment.order_id || paymentIsOnLink ? candidate : null;
          } catch (error) {
            lookupFailed = true;
            console.error("Could not inspect a pending payment link after failure", String(error));
            return null;
          }
        }))).find(Boolean);

        if (!matchedCandidate) {
          if (lookupFailed) throw new Error("Could not match failed payment to a pending booking; Razorpay should retry the webhook");
          return Response.json({ received: true, matched: false });
        }

        rows = (pendingRows || []).filter((row) =>
          row.booking_id === matchedCandidate.booking_id && row.payment_link_id === matchedCandidate.payment_link_id
        );
        const { error: orderUpdateError } = await supabaseAdmin.from("bookings")
          .update({ razorpay_order_id: payment.order_id })
          .eq("booking_id", matchedCandidate.booking_id)
          .eq("payment_link_id", matchedCandidate.payment_link_id)
          .eq("status", "pending");
        if (orderUpdateError) throw orderUpdateError;
      }

      const bookingId = rows[0].booking_id;
      const paymentLinkId = rows[0].payment_link_id;
      if (rows.some((row) => row.booking_id !== bookingId || row.payment_link_id !== paymentLinkId)) {
        throw new Error("Payment order maps to inconsistent booking rows");
      }
      if (rows.every((row) => row.status !== "pending")) return Response.json({ received: true, released: false });
      if (!paymentLinkId) throw new Error("Pending booking has no payment link");

      const authorization = `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`;
      const fetchLink = async () => fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}`, {
        headers: { Authorization: authorization },
      });

      let linkResponse = await fetchLink();
      let link = await linkResponse.json();
      if (!linkResponse.ok) throw new Error(`Could not verify failed payment link (${linkResponse.status})`);
      if (link.id !== paymentLinkId || link.reference_id !== bookingId) throw new Error("Payment link does not match booking");
      if (link.status === "paid" || Number(link.amount_paid) > 0) {
        return Response.json({ received: true, released: false, status: "paid" });
      }

      if (link.status !== "expired" && link.status !== "cancelled") {
        const cancelResponse = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}/cancel`, {
          method: "POST",
          headers: { Authorization: authorization },
        });
        link = await cancelResponse.json();
        if (!cancelResponse.ok && link.status !== "cancelled") {
          linkResponse = await fetchLink();
          const latest = await linkResponse.json();
          if (!linkResponse.ok) throw new Error("Could not confirm payment link cancellation");
          if (latest.status === "paid" || Number(latest.amount_paid) > 0) {
            return Response.json({ received: true, released: false, status: "paid" });
          }
          if (!["expired", "cancelled"].includes(latest.status)) throw new Error("Payment link remains active after failed payment");
          link = latest;
        }
      }

      if (!["expired", "cancelled"].includes(link.status)) {
        linkResponse = await fetchLink();
        const latest = await linkResponse.json();
        if (!linkResponse.ok) throw new Error("Could not verify payment link after cancellation");
        if (latest.status === "paid" || Number(latest.amount_paid) > 0) {
          return Response.json({ received: true, released: false, status: "paid" });
        }
        if (!["expired", "cancelled"].includes(latest.status)) throw new Error("Payment link was not cancelled");
        link = latest;
      }

      const { error: releaseError } = await supabaseAdmin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      if (releaseError) throw releaseError;
      console.info("Released booking after failed payment and cancelled link", { bookingId, paymentId: payment.id });
      return Response.json({ received: true, released: true });
    }

    if (!["payment_link.paid", "payment_link.expired", "payment_link.cancelled"].includes(event.event)) {
      console.info("Razorpay webhook event ignored", event.event || "unknown");
      return Response.json({ ignored: true });
    }
    const link = event.payload?.payment_link?.entity;
    if (!link?.id) return new Response("Invalid payment link payload", { status: 400 });
    if (event.event === "payment_link.expired" || event.event === "payment_link.cancelled") {
      if (link.status !== (event.event === "payment_link.expired" ? "expired" : "cancelled")) {
        return new Response("Payment link status did not match event", { status: 400 });
      }
      const bookingId = link.notes?.booking_id || link.reference_id;
      if (typeof bookingId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
        return new Response("Invalid booking reference", { status: 400 });
      }
      const { data: rows, error: lookupError } = await supabaseAdmin.from("bookings")
        .select("booking_id,status,payment_link_id")
        .eq("booking_id", bookingId)
        .eq("payment_link_id", link.id);
      if (lookupError) throw lookupError;
      if (!rows?.length || rows.every((row) => row.status !== "pending")) return Response.json({ received: true });
      const { error: releaseError } = await supabaseAdmin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      if (releaseError) throw releaseError;
      return Response.json({ received: true, released: true });
    }

    const payment = event.payload?.payment?.entity;
    const order = link?.notes || {};
    if (!link?.id || !payment?.id || payment.status !== "captured") return new Response("Invalid captured payment payload", { status: 400 });

    const { error } = await supabaseAdmin.rpc("confirm_booking_payment", {
      p_booking_id: order.booking_id,
      p_payment_link_id: link.id,
      p_payment_id: payment.id,
      p_amount: payment.amount,
    });
    if (error) throw error;

    // Best-effort capture of exact Razorpay commission (never blocks webhook success).
    if (typeof payment.fee === "number" && Number.isFinite(payment.fee)) {
      try {
        const amountPaise = Math.max(0, Math.round(Number(payment.amount || 0)));
        const feePaise = Math.max(0, Math.round(payment.fee));
        const taxPaise = typeof payment.tax === "number" && Number.isFinite(payment.tax)
          ? Math.max(0, Math.round(payment.tax))
          : 0;
        const { error: feeError } = await supabaseAdmin.from("payment_fees").upsert({
          payment_id: String(payment.id),
          booking_id: String(order.booking_id),
          amount_paise: amountPaise,
          fee_paise: feePaise,
          tax_paise: taxPaise,
          net_paise: Math.max(0, amountPaise - feePaise),
          method: typeof payment.method === "string" ? payment.method.slice(0, 40) : null,
          fetched_at: new Date().toISOString(),
        }, { onConflict: "payment_id" });
        if (feeError) console.error("Could not save payment fee from webhook", { bookingId: order.booking_id, error: feeError.message });
      } catch (feeErr) {
        console.error("Payment fee capture failed in webhook", { bookingId: order.booking_id, error: String(feeErr) });
      }
    }

    await sendBookingConfirmation(supabaseAdmin, order.booking_id);
    return Response.json({ received: true });
  } catch (error) {
    if (error instanceof RequestBodyError) return new Response(error.message, { status: error.status });
    console.error("Razorpay webhook failed", error);
    return Response.json({ error: "Webhook processing failed" }, { status: 500 });
  }
});

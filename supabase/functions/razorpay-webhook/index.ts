import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function verifyWebhookSignature(body: string, signature: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const expected = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return expected === signature;
}

serve(async (req) => {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET")!;

    const isValid = await verifyWebhookSignature(rawBody, signature, webhookSecret);
    if (!isValid) return new Response("Invalid signature", { status: 401 });

    const event = JSON.parse(rawBody);
    if (event.event !== "payment.captured") {
      return new Response(JSON.stringify({ ignored: true }), { status: 200 });
    }

    const payment = event.payload.payment.entity;
    const notes = payment.notes || {};
    const parts = (notes.booking_ref || "").split("|");

    const bookingRef = parts[0] || `CP${Date.now()}`;
    const userId = parts[1] || null;
    const movieTitle = parts[2] || "C.O.D.E";
    const theaterName = parts[3] || "SRV Theatre Malleshwaram";
    const showDate = parts[4] || (notes.showtime || "").split(" ")[0] || "";
    const showTime = parts[5] || (notes.showtime || "").split(" ").slice(1).join(" ") || "";
    const seats = (parts[6] || notes.seat_numbers || "")
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const perSeatPrice = Math.round(payment.amount / 100 / Math.max(seats.length, 1));

    const rows = seats.map((seat: string) => ({
      ...(userId ? { user_id: userId } : {}),
      movie_title: movieTitle,
      theater_name: theaterName,
      show_date: showDate,
      show_time: showTime,
      seat,
      price: perSeatPrice,
      payment_id: payment.id,
      booking_id: bookingRef,
      status: "confirmed",
    }));

    if (rows.length > 0) {
      const { error } = await supabaseAdmin.from("bookings").insert(rows);
      if (error) throw error;
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400 });
  }
});

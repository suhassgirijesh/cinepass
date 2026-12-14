import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    const rawBody = await req.text();
    const secret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
    const signature = req.headers.get("x-razorpay-signature") || "";
    if (!secret || !(await verifySignature(rawBody, signature, secret))) return new Response("Invalid signature", { status: 401 });

    const event = JSON.parse(rawBody);
    console.info("Razorpay webhook event received", event.event || "unknown");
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
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!supabaseUrl || !serviceRoleKey) throw new Error("Webhook database configuration is missing");
      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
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

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) throw new Error("Webhook database configuration is missing");
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { error } = await supabaseAdmin.rpc("confirm_booking_payment", {
      p_booking_id: order.booking_id,
      p_payment_link_id: link.id,
      p_payment_id: payment.id,
      p_amount: payment.amount,
    });
    if (error) throw error;
    return Response.json({ received: true });
  } catch (error) {
    console.error("Razorpay webhook failed", error);
    return Response.json({ error: "Webhook processing failed" }, { status: 500 });
  }
});

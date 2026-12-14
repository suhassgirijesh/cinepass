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
    if (event.event !== "payment_link.paid") {
      console.info("Razorpay webhook event ignored", event.event || "unknown");
      return Response.json({ ignored: true });
    }
    const link = event.payload?.payment_link?.entity;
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

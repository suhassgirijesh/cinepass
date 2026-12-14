import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const configuredAppOrigin = Deno.env.get("APP_ORIGIN")?.trim();
const appOrigin = configuredAppOrigin && configuredAppOrigin !== "*"
  ? configuredAppOrigin
  : "https://cinepass-theta-three.vercel.app";
const corsHeaders = {
  "Access-Control-Allow-Origin": appOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const requestOrigin = req.headers.get("Origin");
  if (requestOrigin && requestOrigin !== appOrigin) return json({ error: "Origin not allowed." }, 403);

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

    const body = await req.json();
    const bookingId = body?.bookingId;
    if (typeof bookingId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
      return json({ error: "Invalid booking reference." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: rows, error: bookingError } = await admin
      .from("bookings")
      .select("booking_id,user_id,status,payment_link_id,price")
      .eq("booking_id", bookingId)
      .eq("user_id", user.id);
    if (bookingError) throw bookingError;
    if (!rows?.length) return json({ status: "released" });
    if (rows.every((row) => row.status === "confirmed")) return json({ status: "confirmed" });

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
    return json({ status: "confirmed" });
  } catch (error) {
    console.error("Payment verification failed", error);
    return json({ error: "Could not verify the payment." }, 500);
  }
});

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readJsonBody, RequestBodyError } from "../_shared/http.ts";
import { hasAllowedAuthProvider } from "../_shared/auth.ts";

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
      return json({ error: "Checkout cancellation is not configured." }, 503);
    }

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return json({ error: "Valid sign in is required." }, 401);
    if (!hasAllowedAuthProvider(user)) {
      return json({ error: "Sign in with Google or Apple to manage this checkout." }, 403);
    }

    const body = await readJsonBody(req);
    const bookingId = body?.bookingId;
    if (typeof bookingId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
      return json({ error: "Invalid booking reference." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: rows, error: lookupError } = await admin.from("bookings")
      .select("booking_id,status,payment_link_id")
      .eq("booking_id", bookingId)
      .eq("user_id", user.id);
    if (lookupError) throw lookupError;
    if (!rows?.length) return json({ status: "released" });
    if (rows.some((row) => row.status === "confirmed")) return json({ status: "paid" });
    if (rows.some((row) => row.status !== "pending")) return json({ status: "released" });

    const paymentLinkId = rows[0].payment_link_id;
    if (!paymentLinkId || rows.some((row) => row.payment_link_id !== paymentLinkId)) {
      const { error } = await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      if (error) throw error;
      return json({ status: "released" });
    }

    const authorization = `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`;
    const fetchLink = async () => fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}`, {
      headers: { Authorization: authorization },
    });
    let linkResponse = await fetchLink();
    let link = await linkResponse.json();
    if (!linkResponse.ok) {
      console.error("Could not inspect payment link before cancellation", JSON.stringify({ status: linkResponse.status, code: link.error?.code }));
      return json({ error: "Could not confirm payment status. Seats remain held for safety." }, 502);
    }
    if (link.reference_id !== bookingId || link.id !== paymentLinkId) return json({ error: "Payment link does not match this booking." }, 409);

    if (link.status === "paid" || Number(link.amount_paid) > 0) return json({ status: "paid" });
    if (link.status === "expired" || link.status === "cancelled") {
      const { error } = await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
      if (error) throw error;
      return json({ status: "released" });
    }

    const cancelResponse = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}/cancel`, {
      method: "POST",
      headers: { Authorization: authorization },
    });
    link = await cancelResponse.json();
    if (!cancelResponse.ok && link.status !== "cancelled") {
      // Resolve a possible race where payment completed while cancellation was requested.
      linkResponse = await fetchLink();
      const latest = await linkResponse.json();
      if (linkResponse.ok && latest.status === "paid") return json({ status: "paid" });
      if (linkResponse.ok && ["expired", "cancelled"].includes(latest.status)) link = latest;
      else {
        console.error("Razorpay payment link cancellation failed", JSON.stringify({ status: cancelResponse.status, code: link.error?.code }));
        return json({ error: "Could not cancel checkout. Seats remain held for safety." }, 502);
      }
    }

    if (link.status !== "cancelled" && link.status !== "expired") {
      linkResponse = await fetchLink();
      const latest = await linkResponse.json();
      if (linkResponse.ok && latest.status === "paid") return json({ status: "paid" });
      if (!linkResponse.ok || !["cancelled", "expired"].includes(latest.status)) {
        return json({ error: "Checkout is not confirmed cancelled. Seats remain held for safety." }, 502);
      }
    }

    const { error: releaseError } = await admin.rpc("release_booking_reservation", { p_booking_id: bookingId });
    if (releaseError) throw releaseError;
    return json({ status: "released" });
  } catch (error) {
    if (error instanceof RequestBodyError) return json({ error: error.message }, error.status);
    console.error("Checkout cancellation failed", error);
    return json({ error: "Could not cancel checkout." }, 500);
  }
});

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://cinepass.shop",
  "https://www.cinepass.shop",
  "https://cinepass-code.vercel.app",
]);

function getCorsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://cinepass.shop",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const headers = getCorsHeaders(origin);
  const json = (body: Record<string, unknown>, status = 200) =>
    Response.json(body, { status, headers });

  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed" }, 403);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID");
    const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!accessToken || !supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Unauthorized" }, 401);
    }
    if (!razorpayKeyId || !razorpayKeySecret) {
      return json({ error: "Razorpay API credentials are not configured." }, 503);
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);
    if (user.app_metadata?.role !== "admin") return json({ error: "Admin access required" }, 403);

    let force = false;
    try {
      const contentType = req.headers.get("content-type") || "";
      if (contentType.toLowerCase().includes("application/json")) {
        const body = await req.json();
        force = body?.force === true;
      }
    } catch {
      force = false;
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [{ data: bookingRows, error: bookingsError }, { data: existingRows, error: existingError }] =
      await Promise.all([
        admin
          .from("bookings")
          .select("booking_id,payment_id,payment_method")
          .eq("status", "confirmed")
          .neq("payment_method", "cash")
          .not("payment_id", "is", null),
        admin.from("payment_fees").select("payment_id"),
      ]);
    if (bookingsError) throw bookingsError;
    if (existingError) throw existingError;

    const paymentToBooking = new Map<string, string>();
    for (const row of bookingRows || []) {
      const paymentId = typeof row.payment_id === "string" ? row.payment_id.trim() : "";
      if (!paymentId || !row.booking_id) continue;
      if (!paymentToBooking.has(paymentId)) {
        paymentToBooking.set(paymentId, String(row.booking_id));
      }
    }

    const existingIds = new Set((existingRows || []).map((row) => String(row.payment_id)));
    const targets = Array.from(paymentToBooking.entries())
      .filter(([paymentId]) => force || !existingIds.has(paymentId))
      .slice(0, 50);

    const basicAuth = `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`;
    let synced = 0;
    let pendingFees = 0;
    let failed = 0;
    const syncedRows: Array<Record<string, unknown>> = [];

    for (const [paymentId, bookingId] of targets) {
      try {
        const response = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
          { headers: { Authorization: basicAuth } }
        );
        if (!response.ok) {
          await response.body?.cancel();
          failed += 1;
          continue;
        }
        const payment = await response.json();
        const amountPaise = Number(payment?.amount);
        const feePaise = payment?.fee;
        const taxPaise = payment?.tax ?? 0;

        if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
          failed += 1;
          continue;
        }
        if (typeof feePaise !== "number" || !Number.isFinite(feePaise)) {
          pendingFees += 1;
          continue;
        }

        const safeFee = Math.max(0, Math.round(feePaise));
        const safeTax = typeof taxPaise === "number" && Number.isFinite(taxPaise)
          ? Math.max(0, Math.round(taxPaise))
          : 0;
        const record = {
          payment_id: paymentId,
          booking_id: bookingId,
          amount_paise: amountPaise,
          fee_paise: safeFee,
          tax_paise: safeTax,
          net_paise: Math.max(0, amountPaise - safeFee),
          method: typeof payment?.method === "string" ? payment.method.slice(0, 40) : null,
          fetched_at: new Date().toISOString(),
        };

        const { error: upsertError } = await admin
          .from("payment_fees")
          .upsert(record, { onConflict: "payment_id" });
        if (upsertError) {
          console.error("Could not upsert payment fee", { paymentId, error: upsertError.message });
          failed += 1;
          continue;
        }
        synced += 1;
        syncedRows.push(record);
      } catch (error) {
        console.error("Razorpay payment fee fetch failed", { paymentId, error: String(error) });
        failed += 1;
      }
    }

    return json({
      synced,
      alreadySynced: existingIds.size,
      totalPayments: paymentToBooking.size,
      pendingFees,
      failed,
      remaining: Math.max(0, paymentToBooking.size - existingIds.size - (force ? 0 : synced)),
      rows: syncedRows,
    });
  } catch (error) {
    console.error("sync-razorpay-fees failed", error);
    return json({ error: "Could not sync Razorpay commission fees." }, 500);
  }
});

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
  const json = (body: Record<string, unknown>, status = 200) =>
    Response.json(body, { status, headers: corsHeaders });

  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (requestOrigin && !allowedOrigins.has(requestOrigin)) {
    return json({ error: "Origin not allowed." }, 403);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Account deletion is not configured." }, 503);
    }

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return json({ error: "Valid sign in is required." }, 401);

    if (user.app_metadata?.role === "admin") {
      return json(
        { error: "Admin accounts cannot be deleted from the mobile app. Remove the admin role first." },
        403,
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 1. Delete active/expired pending holds belonging to this user.
    const { error: pendingError } = await admin
      .from("bookings")
      .delete()
      .eq("user_id", user.id)
      .eq("status", "pending");
    if (pendingError) throw pendingError;

    // 2. Anonymize and detach confirmed bookings so box-office seat/revenue totals stay intact
    //    and a future signup with the same email cannot inherit deleted history.
    const deletedPlaceholderEmail = `deleted+${user.id}@deleted.cinepass.local`;
    const { error: anonymizeError } = await admin
      .from("bookings")
      .update({
        user_id: null,
        customer_name: "Deleted user",
        customer_email: deletedPlaceholderEmail,
      })
      .eq("user_id", user.id)
      .eq("status", "confirmed");
    if (anonymizeError) throw anonymizeError;

    // 3. Delete the auth account (note: for Sign in with Apple in production, also revoke
    //    the Apple refresh token via https://appleid.apple.com/auth/revoke if stored).
    const { error: deleteUserError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteUserError) throw deleteUserError;

    console.info("Deleted user account and anonymized booking PII", { userId: user.id });
    return json({ deleted: true });
  } catch (error) {
    console.error("Account deletion failed", error);
    return json({ error: "Could not delete your account right now. Please try again or contact support." }, 500);
  }
});

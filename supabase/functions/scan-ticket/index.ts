import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readJsonBody, RequestBodyError } from "../_shared/http.ts";

const allowedOrigins = new Set(["https://cinepass.shop", "https://www.cinepass.shop", "https://cinepass-code.vercel.app"]);
function getCorsHeaders(origin: string | null) {
  return {
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://cinepass.shop",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("Origin");
  const corsHeaders = getCorsHeaders(requestOrigin);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (requestOrigin && !allowedOrigins.has(requestOrigin)) return json({ error: "Origin not allowed" }, 403);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!accessToken || !supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Unauthorized" }, 401);
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const isAdmin = user.app_metadata?.role === "admin";
    if (!isAdmin) {
      const { data: canScan, error: accessError } = await adminClient.rpc("can_scan_cinepass_tickets", {
        p_user_id: user.id,
      });
      if (accessError) throw accessError;
      if (!canScan) return json({ error: "Scanner access required or expired" }, 403);
    }

    const { ticketToken } = await readJsonBody(req, 2 * 1024);
    if (typeof ticketToken !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ticketToken)) {
      return json({ error: "Invalid ticket code" }, 400);
    }

    const { data, error } = await adminClient.rpc("scan_cinepass_ticket", {
      p_ticket_token: ticketToken,
      p_scanned_by: user.id,
    });
    if (error) throw error;
    return json(data);
  } catch (error) {
    if (error instanceof RequestBodyError) return json({ error: error.message }, error.status);
    console.error("Ticket scan failed", error);
    return json({ error: "Ticket scan could not be completed" }, 500);
  }
});

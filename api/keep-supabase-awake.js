import { createClient } from "@supabase/supabase-js";

export default async function handler(request, response) {
  const env = globalThis.process?.env ?? {};
  const expectedSecret = env.CRON_SECRET;

  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed" });
  }

  if (!expectedSecret || request.headers.authorization !== `Bearer ${expectedSecret}`) {
    return response.status(401).json({ error: "Unauthorized" });
  }

  const supabaseUrl = env.VITE_SUPABASE_URL;
  const supabaseKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return response.status(500).json({ error: "Supabase environment is not configured" });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from("shows").select("id").eq("is_active", true).limit(1);

  if (error) {
    return response.status(502).json({ error: "Supabase health read failed" });
  }

  return response.status(200).json({ ok: true });
}

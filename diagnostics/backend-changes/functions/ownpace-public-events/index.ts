import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { sanitizePublicEvents } from "./response.mjs";

// Dedicated GET-only public projection. Existing LINE-authenticated functions
// and table policies are untouched. All credentials stay in Edge secrets.
Deno.serve(async (req: Request) => {
  const allowedOrigin = Deno.env.get("ALLOWED_ORIGIN") || "";
  const requestOrigin = req.headers.get("Origin");
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Cache-Control": "no-store",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (!allowedOrigin) return json({ success: false, error: "Configuration error" }, 500);
  if (requestOrigin && requestOrigin !== allowedOrigin) return json({ success: false, error: "Origin not allowed" }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return json({ success: false, error: "Method not allowed" }, 405);
  const url = new URL(req.url);
  if (url.search) return json({ success: false, error: "Query parameters are not supported" }, 400);
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) return json({ success: false, error: "Configuration error" }, 500);
  try {
    // One SQL aggregate call avoids PostgREST's normal row limit truncating
    // reservation counts. No member or reservation records cross this boundary.
    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/ownpace_public_events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      body: "{}", cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return json({ success: false, error: "Public events unavailable" }, 503);
    return json(sanitizePublicEvents(await response.json()));
  } catch {
    // Never echo DB errors, token values or raw upstream responses.
    return json({ success: false, error: "Public events unavailable" }, 503);
  }
});

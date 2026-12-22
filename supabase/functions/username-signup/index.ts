import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const allowedOrigins = new Set([
  "https://nodemia-yh0s.onrender.com",
  "https://nodemia-yhos.com",
  "https://www.nodemia-yhos.com",
  "http://localhost:3000",
]);
function readKeyMap(name: string): Record<string, string> {
  const raw = Deno.env.get(name);
  if (!raw) return {};
  try { const parsed = JSON.parse(raw); return parsed && typeof parsed === "object" ? parsed : {}; }
  catch { return {}; }
}
function headers(origin: string | null, type = "application/json") {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://nodemia-yh0s.onrender.com",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": type,
    "Vary": "Origin",
  };
}
function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") return new Response("ok", { status: 204, headers: headers(origin, "text/plain") });
  if (request.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ success: false, error: "Origin not allowed." }, 403, origin);

  const requestKey = request.headers.get("apikey") || "";
  const allowedKeys = Object.values(readKeyMap("SUPABASE_PUBLISHABLE_KEYS"));
  const legacyKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!allowedKeys.includes(requestKey) && !(legacyKey && requestKey === legacyKey)) return json({ success: false, error: "Unauthorized application." }, 401, origin);

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const secretMap = readKeyMap("SUPABASE_SECRET_KEYS");
  const serviceKey = secretMap.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !serviceKey) {
    console.error("Username signup is missing required server configuration.");
    return json({ success: false, error: "Account creation is temporarily unavailable." }, 500, origin);
  }
  let body: { username?: unknown; email?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return json({ success: false, error: "Invalid request." }, 400, origin); }
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ success: false, error: "Use 3–24 characters: lowercase letters, numbers, or underscores." }, 400, origin);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ success: false, error: "Enter a valid email address." }, 400, origin);
  if (password.length < 8) return json({ success: false, error: "Your password must contain at least 8 characters." }, 400, origin);

  try {
    const lookup = new URL("/rest/v1/profiles", projectUrl);
    lookup.searchParams.set("select", "id");
    lookup.searchParams.set("username", "eq." + username);
    lookup.searchParams.set("limit", "1");
    const lookupResponse = await fetch(lookup, {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, Accept: "application/json" },
    });
    if (!lookupResponse.ok) {
      console.error("Username availability lookup failed with status:", lookupResponse.status);
      return json({ success: false, error: "Account creation is temporarily unavailable." }, 500, origin);
    }
    const matches = await lookupResponse.json();
    if (Array.isArray(matches) && matches.length) return json({ success: false, error: "That username is already taken." }, 409, origin);

    const signup = await fetch(new URL("/auth/v1/signup", projectUrl), {
      method: "POST",
      headers: { apikey: requestKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, data: { username } }),
    });
    const payload = await signup.json().catch(() => ({}));
    if (!signup.ok) {
      const message = String(payload?.msg || payload?.message || payload?.error_description || "");
      const duplicate = signup.status === 422 || /already registered|already exists/i.test(message);
      return json({ success: false, error: duplicate ? "An account with this email already exists." : message || "Account creation failed." }, signup.status, origin);
    }
    return json({ success: true, user: payload.user || null }, 200, origin);
  } catch (error) {
    console.error("Username signup failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ success: false, error: "Account creation is temporarily unavailable." }, 500, origin);
  }
});

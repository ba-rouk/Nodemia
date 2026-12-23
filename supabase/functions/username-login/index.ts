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
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function responseHeaders(origin: string | null, contentType = "application/json") {
  const allowedOrigin = origin && allowedOrigins.has(origin)
    ? origin
    : "https://nodemia-yh0s.onrender.com";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": contentType,
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: responseHeaders(origin),
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: responseHeaders(origin, "text/plain") });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405, origin);
  }
  if (origin && !allowedOrigins.has(origin)) {
    return json({ error: "Origin not allowed." }, 403, origin);
  }

  const requestApiKey = request.headers.get("apikey") ?? "";
  const publishableKeys = readKeyMap("SUPABASE_PUBLISHABLE_KEYS");
  const allowedPublishableKeys = Object.values(publishableKeys);
  const legacyAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const validApplicationKey = allowedPublishableKeys.includes(requestApiKey) ||
    (!!legacyAnonKey && requestApiKey === legacyAnonKey);

  if (!validApplicationKey) {
    return json({ error: "Unauthorized application." }, 401, origin);
  }

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const secretKeys = readKeyMap("SUPABASE_SECRET_KEYS");
  const adminKey = secretKeys["default"] ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!projectUrl || !adminKey) {
    console.error("Username login is missing required Supabase server configuration.");
    return json({ error: "Sign-in is temporarily unavailable." }, 500, origin);
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400, origin);
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[a-z0-9_]{3,24}$/.test(username) || password.length < 1) {
    return json({ error: "Incorrect username or password." }, 401, origin);
  }

  try {
    const profileUrl = new URL("/rest/v1/profiles", projectUrl);
    profileUrl.searchParams.set("select", "email");
    profileUrl.searchParams.set("username", "eq." + username);
    profileUrl.searchParams.set("limit", "1");

    const profileResponse = await fetch(profileUrl, {
      headers: { apikey: adminKey, Accept: "application/json" },
    });
    if (!profileResponse.ok) {
      console.error("Username profile lookup failed with status:", profileResponse.status);
      return json({ error: "Sign-in is temporarily unavailable." }, 500, origin);
    }

    const profiles = await profileResponse.json();
    const email = Array.isArray(profiles) && profiles.length > 0 ? profiles[0]?.email : null;
    if (typeof email !== "string" || !email) {
      return json({ error: "Incorrect username or password." }, 401, origin);
    }

    const authResponse = await fetch(new URL("/auth/v1/token?grant_type=password", projectUrl), {
      method: "POST",
      headers: { apikey: requestApiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const authPayload = await authResponse.json();
    if (!authResponse.ok) {
      return json({ error: "Incorrect username or password." }, 401, origin);
    }

    return json({
      access_token: authPayload.access_token,
      refresh_token: authPayload.refresh_token,
      expires_in: authPayload.expires_in,
      token_type: authPayload.token_type,
      user: authPayload.user,
    }, 200, origin);
  } catch (error) {
    console.error("Username login failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "Sign-in is temporarily unavailable." }, 500, origin);
  }
});

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const allowedOrigins = new Set([
  "https://nodemia.vercel.app",
  "https://nodemia-yh0s.onrender.com",
  "http://localhost:3000",
]);

function originAllowed(origin: string | null) {
  if (!origin) return true;
  return allowedOrigins.has(origin) ||
    /^https:\/\/nodemia-[a-z0-9-]+-rukundobarouk33-5650s-projects\.vercel\.app$/.test(origin);
}

function readKeyMap(name: string): Record<string, string> {
  try {
    const value = JSON.parse(Deno.env.get(name) || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function headers(origin: string | null) {
  return {
    ...(origin && originAllowed(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (!originAllowed(origin)) return json({ error: "Origin not allowed." }, 403, origin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);

  const requestKey = request.headers.get("apikey") || "";
  const publishableKeys = Object.values(readKeyMap("SUPABASE_PUBLISHABLE_KEYS"));
  const legacyAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!publishableKeys.includes(requestKey) && (!legacyAnonKey || requestKey !== legacyAnonKey)) {
    return json({ error: "Unauthorized application." }, 401, origin);
  }

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const secretKeys = readKeyMap("SUPABASE_SECRET_KEYS");
  const adminKey = secretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !adminKey) return json({ error: "Password reset is temporarily unavailable." }, 500, origin);

  let body: { username?: unknown; email?: unknown };
  try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400, origin); }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{3,24}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return json({ error: "Enter a valid username and email address." }, 400, origin);
  }

  try {
    const profileUrl = new URL("/rest/v1/profiles", projectUrl);
    profileUrl.searchParams.set("select", "id,email,username");
    profileUrl.searchParams.set("username", "eq." + username);
    profileUrl.searchParams.set("email", "eq." + email);
    profileUrl.searchParams.set("limit", "1");

    const profileResponse = await fetch(profileUrl, {
      headers: { apikey: adminKey, Authorization: "Bearer " + adminKey, Accept: "application/json" },
    });
    if (!profileResponse.ok) {
      console.error("Password recovery profile lookup failed:", profileResponse.status);
      return json({ error: "Password reset is temporarily unavailable." }, 503, origin);
    }

    const profiles = await profileResponse.json();
    const profile = Array.isArray(profiles) ? profiles[0] : null;
    const matched = Boolean(profile &&
      String(profile.username || "").toLowerCase() === username &&
      String(profile.email || "").toLowerCase() === email);
    if (matched) {
      const recoverUrl = new URL("/auth/v1/recover", projectUrl);
      recoverUrl.searchParams.set("redirect_to", "https://nodemia.vercel.app/reset-password");
      const recoverResponse = await fetch(recoverUrl, {
        method: "POST",
        headers: { apikey: requestKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!recoverResponse.ok) {
        const details = await recoverResponse.text();
        console.error("Supabase recovery email request failed:", recoverResponse.status, details.slice(0, 300));
        return json({ error: "Password reset email could not be sent. Try again later." }, 503, origin);
      }
    }

    // The UI intentionally distinguishes a match from a non-match, as requested.
    // Do not return profile identifiers or any additional account information.
    return json({ success: true, matched }, 200, origin);
  } catch (error) {
    console.error("Password recovery request failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "Password reset is temporarily unavailable." }, 503, origin);
  }
});

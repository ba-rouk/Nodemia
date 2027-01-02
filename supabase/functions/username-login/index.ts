import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const LOCAL_PART_PATTERN = /^[a-z0-9.!#$%&'*+/=?^`{|}~\-]+$/i;
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

function normalizeEmailAddress(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function isValidEmailAddress(value: unknown) {
  const email = normalizeEmailAddress(value);
  if (!email || email.length > 254 || /\s/.test(email)) return false;
  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;
  const local = email.slice(0, at), domain = email.slice(at + 1);
  if (!local || local.length > 64 || !LOCAL_PART_PATTERN.test(local)) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (!domain || domain.length > 253 || !domain.includes(".")) return false;
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label => !label || label.length > 63 || !DOMAIN_LABEL_PATTERN.test(label))) return false;
  return labels[labels.length - 1].length >= 2;
}
function normalizeLoginIdentifier(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function isValidLoginIdentifier(value: unknown) {
  const identifier = normalizeLoginIdentifier(value);
  if (!identifier) return false;
  return identifier.includes("@") ? isValidEmailAddress(identifier) : USERNAME_PATTERN.test(identifier);
}


const allowedOrigins = new Set([
  "https://nodemia.vercel.app",
  "https://nodemia-yh0s.onrender.com",
  "http://localhost:3000",
]);

function originAllowed(origin: string | null) {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  return /^https:\/\/nodemia-[a-z0-9-]+-rukundobarouk33-5650s-projects\.vercel\.app$/.test(origin);
}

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
  return {
    ...(origin && originAllowed(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-request-id",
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

async function identityKey(identity: string, secret: string): Promise<string> {
  const bytes = new TextEncoder().encode(secret + ":" + identity.trim().toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}

async function consumeLoginRateLimit(projectUrl: string, adminKey: string, userId: string, requestId: string): Promise<boolean> {
  const keyHash = await identityKey("login:" + userId, adminKey);
  const requestHash = await identityKey("request:" + requestId, adminKey);
  const response = await fetch(new URL("/rest/v1/rpc/consume_app_auth_rate_limit", projectUrl), {
    method: "POST",
    headers: { apikey: adminKey, Authorization: "Bearer " + adminKey, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key_hash: keyHash, p_max_attempts: 30, p_window_seconds: 900, p_request_hash: requestHash })
  });
  if (!response.ok) throw new Error("Authentication rate limiter returned HTTP " + response.status);
  return response.json() === true;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");

  if (!originAllowed(origin)) {
    return new Response("Origin not allowed.", {
      status: 403,
      headers: { "Vary": "Origin", "Cache-Control": "no-store" },
    });
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: responseHeaders(origin, "text/plain") });
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405, origin);
  }
  const requestId = String(request.headers.get("x-request-id") || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || crypto.randomUUID();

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

  const identifier = normalizeLoginIdentifier(body.username);
  const isEmailIdentifier = identifier.includes("@");
  const password = typeof body.password === "string" ? body.password : "";
  if (!isValidLoginIdentifier(identifier) || password.length < 1) {
    return json({ error: "Enter a valid email address or username and password." }, 400, origin);
  }

  try {
    const profileUrl = new URL("/rest/v1/profiles", projectUrl);
    profileUrl.searchParams.set("select", "id,email");
    profileUrl.searchParams.set(isEmailIdentifier ? "email" : "username", "eq." + identifier);
    profileUrl.searchParams.set("limit", "1");

    const profileResponse = await fetch(profileUrl, {
      headers: { apikey: adminKey, Accept: "application/json" },
    });
    if (!profileResponse.ok) {
      console.error("Username profile lookup failed with status:", profileResponse.status);
      return json({ error: "Sign-in is temporarily unavailable." }, 500, origin);
    }

    const profiles = await profileResponse.json();
    const profile = Array.isArray(profiles) && profiles.length > 0 ? profiles[0] : null;
    const email = typeof profile?.email === "string" ? profile.email : "";
    const userId = typeof profile?.id === "string" ? profile.id : "";
    if (!email || !userId) {
      return json({ error: "Incorrect email or username or password." }, 401, origin);
    }

    // A username lookup yields the stable account UUID before password verification.
    // This limiter is durable and account-scoped; it never keys attempts to VPN IPs.
    let allowed = false;
    try {
      allowed = await consumeLoginRateLimit(projectUrl, adminKey, userId, requestId);
    } catch (error) {
      console.error("Login rate limiter unavailable:", error instanceof Error ? error.message : "Unknown error");
      return json({ error: "Sign-in is temporarily unavailable. Please try again." }, 503, origin);
    }
    if (!allowed) {
      return json({ error: "Too many sign-in attempts for this account. Wait and try again." }, 429, origin);
    }

    const authResponse = await fetch(new URL("/auth/v1/token?grant_type=password", projectUrl), {
      method: "POST",
      headers: { apikey: requestApiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const authPayload = await authResponse.json();
    if (!authResponse.ok) {
      return json({ error: "Incorrect email or username or password." }, 401, origin);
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

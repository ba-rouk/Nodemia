import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { isValidEmailAddress, normalizeEmailAddress } from "../_shared/email-validation.mjs";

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

async function consumeIdentityRateLimit(projectUrl: string, adminKey: string, identity: string, requestId: string, maxAttempts: number, windowSeconds: number): Promise<boolean> {
  const keyHash = await identityKey(identity, adminKey);
  const requestHash = await identityKey("request:" + requestId, adminKey);
  const response = await fetch(new URL("/rest/v1/rpc/consume_app_auth_rate_limit", projectUrl), {
    method: "POST",
    headers: adminHeaders(adminKey, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      p_key_hash: keyHash,
      p_max_attempts: maxAttempts,
      p_window_seconds: windowSeconds,
      p_request_hash: requestHash
    })
  });
  if (!response.ok) throw new Error("Authentication rate limiter returned HTTP " + response.status);
  const result: unknown = await response.json();
  // PostgREST may serialize scalar RPC results as a boolean or a one-row
  // representation. Only an explicit false should deny signup.
  if (result === true || result === "true") return true;
  if (result === false || result === "false") return false;
  const candidates = Array.isArray(result) && result.length === 1
    ? [result[0]]
    : result && typeof result === "object"
      ? [result]
      : [];
  for (const candidate of candidates) {
    if (candidate === true || candidate === "true") return true;
    if (candidate === false || candidate === "false") return false;
    if (candidate && typeof candidate === "object") {
      const values = Object.values(candidate);
      if (values.length === 1 && (values[0] === true || values[0] === "true")) return true;
      if (values.length === 1 && (values[0] === false || values[0] === "false")) return false;
    }
  }
  throw new Error("Authentication rate limiter returned an unexpected response.");
}

function adminHeaders(adminKey: string, extra: Record<string, string> = {}) {
  return {
    apikey: adminKey,
    Authorization: `Bearer ${adminKey}`,
    ...extra,
  };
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
  const validApplicationKey =
    allowedPublishableKeys.includes(requestApiKey) ||
    (!!legacyAnonKey && requestApiKey === legacyAnonKey);

  if (!validApplicationKey) {
    return json({ error: "Unauthorized application." }, 401, origin);
  }

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const secretKeys = readKeyMap("SUPABASE_SECRET_KEYS");
  const adminKey = secretKeys["default"] ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!projectUrl || !adminKey) {
    console.error("Username signup is missing required Supabase server configuration.");
    return json({ error: "Account creation is temporarily unavailable." }, 500, origin);
  }

  let body: { username?: unknown; email?: unknown; password?: unknown };

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400, origin);
  }

  const username = typeof body.username === "string"
    ? body.username.trim().toLowerCase()
    : "";
  const email = normalizeEmailAddress(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return json({ error: "Use 3–24 characters for your username: lowercase letters, numbers, or underscores." }, 400, origin);
  }

  if (!isValidEmailAddress(email)) {
    return json({ error: "Enter a valid email address." }, 400, origin);
  }

  if (password.length < 8 || password.length > 72) {
    return json({ error: "Your password must contain between 8 and 72 characters." }, 400, origin);
  }

  try {
    const profileUrl = new URL("/rest/v1/profiles", projectUrl);
    profileUrl.searchParams.set("select", "id,email,username");
    profileUrl.searchParams.set("username", `eq.${username}`);
    profileUrl.searchParams.set("limit", "1");

    const lookupResponse = await fetch(profileUrl, {
      headers: adminHeaders(adminKey, { Accept: "application/json" }),
    });

    if (!lookupResponse.ok) {
      console.error("Username availability lookup failed with status:", lookupResponse.status);
      return json({ error: "Account creation is temporarily unavailable." }, 500, origin);
    }

    const existingProfiles = await lookupResponse.json();
    if (Array.isArray(existingProfiles) && existingProfiles.length > 0) {
      const existing = existingProfiles[0];
      if (String(existing?.email || "").toLowerCase() === email
          && String(existing?.username || "").toLowerCase() === username) {
        return json({
          success: true,
          message: "Account created. Log in with your username and password.",
          requestId
        }, 200, origin);
      }
      return json({ error: "That username is already taken. Choose another one.", requestId }, 409, origin);
    }

    // Count only valid, unique account-creation attempts. Invalid form submissions
    // and username conflicts must not consume the email's signup allowance.
    try {
      const allowed = await consumeIdentityRateLimit(projectUrl, adminKey, "signup:v3:" + email, requestId, 8, 900);
      if (!allowed) return json({ error: "Too many account-creation attempts for this email. Try again in 15 minutes." }, 429, origin);
    } catch (error) {
      console.error("Signup rate limiter unavailable:", error instanceof Error ? error.message : "Unknown error");
      return json({ error: "Account creation is temporarily unavailable. Please try again." }, 503, origin);
    }

    const createResponse = await fetch(new URL("/auth/v1/admin/users", projectUrl), {
      method: "POST",
      headers: adminHeaders(adminKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { username },
      }),
    });

    const createdPayload = await createResponse.json().catch(() => ({}));
    const createdUser = createdPayload?.user ?? createdPayload;

    if (!createResponse.ok || typeof createdUser?.id !== "string") {
      const status = createResponse.status;
      if (status === 422 || status === 409) {
        return json({ error: "An account with that email may already exist. Try logging in or use another email." }, 409, origin);
      }
      console.error("Admin account creation failed with status:", status);
      return json({ error: "Your account could not be created. Please try again." }, 400, origin);
    }

    // The database trigger on auth.users creates public.profiles atomically.
    // Do not insert a second profile row here: it violates profiles_pkey.
    const verifyProfileUrl = new URL("/rest/v1/profiles", projectUrl);
    verifyProfileUrl.searchParams.set("select", "id,username,email");
    verifyProfileUrl.searchParams.set("id", "eq." + createdUser.id);
    verifyProfileUrl.searchParams.set("limit", "1");
    const verifyProfileResponse = await fetch(verifyProfileUrl, {
      headers: adminHeaders(adminKey, { Accept: "application/json" }),
    });
    const verifiedProfiles = verifyProfileResponse.ok ? await verifyProfileResponse.json() : [];
    const verifiedProfile = Array.isArray(verifiedProfiles) ? verifiedProfiles[0] : null;

    if (!verifiedProfile ||
        String(verifiedProfile.username || "").toLowerCase() !== username ||
        String(verifiedProfile.email || "").toLowerCase() !== email) {
      console.error("Auth user was created but its profile trigger did not create the expected profile. Status:", verifyProfileResponse.status);
      await fetch(new URL(`/auth/v1/admin/users/${createdUser.id}`, projectUrl), {
        method: "DELETE",
        headers: adminHeaders(adminKey),
      }).catch(() => undefined);
      return json({ error: "Your account profile could not be created. Please try again." }, 500, origin);
    }

    return json({
      success: true,
      message: "Account created. Log in with your username and password.",
    }, 201, origin);
  } catch (error) {
    console.error("Username signup failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "Account creation is temporarily unavailable. Please try again." }, 500, origin);
  }
});

import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};

function unavailable(status = 503) {
  return new Response("Media is temporarily unavailable.", { status, headers: JSON_HEADERS });
}

function validPublicMediaKey(value) {
  const key = String(value || "");
  const parts = key.split("/");
  if (!key || key.length > 1024 || parts.length < 3 || parts[0] !== "media"
      || !UUID_PATTERN.test(parts[1])
      || parts.some(part => !part || part === "." || part === "..")) {
    return "";
  }
  return key;
}

async function redirectToR2(request, action) {
  const requestId = request.headers.get("x-request-id") || randomUUID();
  const key = validPublicMediaKey(new URL(request.url).searchParams.get("key"));
  if (!key) return unavailable(404);

  const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!supabaseUrl || !publishableKey) return unavailable();

  try {
    const response = await fetch(supabaseUrl + "/functions/v1/cloudflare-r2-media", {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
        "X-Request-Id": requestId
      },
      body: JSON.stringify({ action, key })
    });
    if (!response.ok) return unavailable(response.status === 404 ? 404 : 503);
    const result = await response.json();
    const signedUrl = new URL(String(result?.url || ""));
    if (signedUrl.protocol !== "https:" || !signedUrl.hostname.endsWith(".r2.cloudflarestorage.com")) return unavailable();
    return new Response(null, {
      status: 302,
      headers: {
        Location: signedUrl.toString(),
        "Cache-Control": "public, max-age=30",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": requestId
      }
    });
  } catch {
    return unavailable();
  }
}

export async function GET(request) {
  return redirectToR2(request, "sign-public-get");
}

export async function HEAD(request) {
  return redirectToR2(request, "sign-public-head");
}

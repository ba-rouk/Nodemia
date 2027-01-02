import { NextResponse } from "next/server";

function createNonce() {
  return crypto.randomUUID().replace(/-/g, "");
}

function withPageSecurity(request, rewrite = null) {
  const nonce = createNonce();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const configuredSupabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  let supabaseOrigin = "https://kyiurasswfqwiorhvbwi.supabase.co";
  let supabaseStorageOrigin = "https://kyiurasswfqwiorhvbwi.storage.supabase.co";
  let supabaseWebsocketOrigin = "wss://kyiurasswfqwiorhvbwi.supabase.co";
  try {
    const configuredUrl = new URL(configuredSupabaseUrl);
    if (configuredUrl.protocol === "https:" && !configuredUrl.username && !configuredUrl.password) {
      supabaseOrigin = configuredUrl.origin;
      const projectRef = configuredUrl.hostname.split(".")[0];
      if (configuredUrl.hostname.endsWith(".supabase.co")) {
        supabaseStorageOrigin = "https://" + projectRef + ".storage.supabase.co";
      }
      supabaseWebsocketOrigin = "wss://" + configuredUrl.host;
    }
  } catch (error) {
    // Keep the production origin when a deployment is missing its public Supabase URL.
  }
  const policy = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' https: data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' " + supabaseOrigin + " " + supabaseStorageOrigin + " " + supabaseWebsocketOrigin,
    "worker-src 'self'",
    "frame-src 'self' https:",
    "upgrade-insecure-requests"
  ].join("; ");

  // Next.js reads the request CSP nonce when authoring its own script tags.
  requestHeaders.set("Content-Security-Policy", policy);
  const response = rewrite
    ? NextResponse.rewrite(rewrite, { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } });

  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self)");
  // A nonce is generated per page response. Do not cache HTML/RSC with a reused nonce.
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function proxy(request) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return withPageSecurity(request);
  }

  const host = String(request.headers.get("host") || request.nextUrl.hostname).split(":")[0].toLowerCase();
  const appHost = String(process.env.APP_HOST || process.env.RENDER_EXTERNAL_HOSTNAME || process.env.VERCEL_URL || "")
    .replace(/^https?:\/\//, "").split("/")[0].split(":")[0].toLowerCase();
  const base = String(process.env.PUBLIC_BASE_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase();
  const onSiteSubdomain = !!base && host.endsWith("." + base) && host !== base;
  const onCustomDomain = !!appHost && host !== appHost && !host.endsWith(".localhost");

  if (!onSiteSubdomain && !onCustomDomain) return withPageSecurity(request);

  const destination = request.nextUrl.clone();
  destination.pathname = "/api/sites/hosted";
  destination.search = "";
  return withPageSecurity(request, destination);
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"]
};

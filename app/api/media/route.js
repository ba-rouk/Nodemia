export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function respond(payload, status = 200) {
  return Response.json(payload, { status, headers: JSON_HEADERS });
}

async function callMediaHealth(request) {
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return respond({ error: "Sign in to check media storage." }, 401);
  const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!supabaseUrl || !publishableKey) return respond({ error: "Media storage is not configured." }, 503);

  try {
    const response = await fetch(supabaseUrl + "/functions/v1/cloudflare-r2-media", {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: publishableKey,
        Authorization: authorization,
        "Content-Type": "application/json",
        "X-Request-Id": request.headers.get("x-request-id") || ""
      },
      body: JSON.stringify({ action: "health" })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return respond({ error: payload?.error || "Cloudflare R2 is unavailable.", provider: "cloudflare-r2" }, response.status);
    return respond({ ...payload, provider: "cloudflare-r2" });
  } catch {
    return respond({ error: "Cloudflare R2 health check failed.", provider: "cloudflare-r2" }, 503);
  }
}

export async function GET(request) {
  return callMediaHealth(request);
}

export async function POST() {
  return respond({ error: "This media endpoint is retired. Uploads use the authenticated Cloudflare R2 flow." }, 410);
}
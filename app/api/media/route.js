import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function respond(payload, status = 200, requestId = "") {
  const headers = { ...JSON_HEADERS };
  if (requestId) headers["X-Request-Id"] = requestId;
  return Response.json({ ...payload, ...(requestId ? { requestId } : {}) }, { status, headers });
}

async function callMediaHealth(request) {
  const requestId = String(request.headers.get("x-request-id") || randomUUID()).slice(0, 120);
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) {
    return respond({ error: "Sign in to check media storage.", code: "R2_AUTH_REQUIRED", stage: "media_health_auth" }, 401, requestId);
  }
  const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!supabaseUrl || !publishableKey) {
    return respond({ error: "Media storage is not configured.", code: "R2_HEALTH_NOT_CONFIGURED", stage: "media_health_config" }, 503, requestId);
  }

  try {
    const response = await fetch(supabaseUrl + "/functions/v1/cloudflare-r2-media", {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: publishableKey,
        Authorization: authorization,
        "Content-Type": "application/json",
        "X-Request-Id": requestId
      },
      body: JSON.stringify({ action: "health" })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return respond({
        error: payload?.error || "Cloudflare R2 is unavailable.",
        code: payload?.code || "R2_HEALTH_FAILED",
        stage: payload?.stage || "r2_health",
        errorName: payload?.errorName,
        upstreamStatus: payload?.upstreamStatus,
        endpointEnvironmentVariableNames: payload?.environmentVariableNames || payload?.endpointConfiguration,
        configurationEnvironmentVariableNames: payload?.configurationEnvironmentVariableNames,
        provider: "cloudflare-r2"
      }, response.status, requestId);
    }
    return respond({ ...payload, provider: "cloudflare-r2" }, 200, requestId);
  } catch (error) {
    console.error("[media health] R2 diagnostic request failed:", {
      requestId,
      errorName: String(error?.name || "Error"),
      message: String(error?.message || "Network failure").slice(0, 180)
    });
    return respond({
      error: "Could not contact the Cloudflare R2 health function.",
      code: "R2_HEALTH_FUNCTION_UNREACHABLE",
      stage: "media_health_transport",
      provider: "cloudflare-r2"
    }, 503, requestId);
  }
}

export async function GET(request) {
  return callMediaHealth(request);
}

export async function POST() {
  return respond({ error: "This media endpoint is retired. Uploads use the authenticated Cloudflare R2 flow.", code: "R2_LEGACY_ROUTE_RETIRED" }, 410);
}

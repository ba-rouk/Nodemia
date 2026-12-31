import { SiteError, requireUser } from "../../../../lib/sites/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin"
};

export async function GET(request) {
  if (process.env.FEATURE_AI_AGENT !== "true") {
    return Response.json({ ready: false, error: "Nodemia AI is not enabled on this deployment." }, { status: 404, headers: HEADERS });
  }

  try {
    await requireUser(request, "ai.health", 8, 60);
    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\\/+$/, "");
    const publishableKey = String(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();
    const authorization = request.headers.get("authorization") || "";
    if (!supabaseUrl || !publishableKey || !authorization.startsWith("Bearer ")) {
      throw new SiteError("Nodemia AI connection is not configured.", 503, {
        publicMessage: "Nodemia AI is not connected to its server. Check the Supabase URL and publishable key in Render."
      });
    }

    const upstream = await fetch(supabaseUrl + "/functions/v1/nodemia-ai", {
      method: "POST",
      headers: {
        Authorization: authorization,
        apikey: publishableKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        action: "health",
        provider: process.env.NODEMIA_AI_PROVIDER === "groq" ? "groq" : "gemini"
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000)
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const detail = String(payload?.error || payload?.message || "AI health check failed").slice(0, 180);
      console.error("[Nodemia AI] Health endpoint failed:", {
        status: upstream.status,
        code: String(payload?.code || "").slice(0, 60),
        detail
      });
      const message = upstream.status === 401 || upstream.status === 403
        ? "Your session could not be validated by the AI service. Sign in again."
        : upstream.status === 503
          ? "Nodemia AI is not configured or its provider is unavailable. Check the provider API key and model in Supabase Edge Function secrets."
          : "Nodemia AI health check could not reach the provider service.";
      return Response.json({ ready: false, error: message, status: upstream.status }, { status: upstream.status, headers: HEADERS });
    }

    return Response.json({
      ready: payload?.ready === true,
      provider: payload?.requestedProvider || (process.env.NODEMIA_AI_PROVIDER === "groq" ? "groq" : "gemini"),
      providers: payload?.providers || {}
    }, { status: payload?.ready === true ? 200 : 503, headers: HEADERS });
  } catch (error) {
    const status = Number(error?.status) || 503;
    console.error("[Nodemia AI] Health API failed:", {
      status,
      code: String(error?.code || "").slice(0, 60),
      detail: String(error?.message || "unknown error").replace(/Bearer\\s+[^\\s]+/gi, "Bearer [redacted]").slice(0, 180)
    });
    const message = error?.extra?.publicMessage || (status === 401
      ? "Sign in again to check Nodemia AI."
      : "Nodemia AI health check is temporarily unavailable.");
    return Response.json({ ready: false, error: message }, { status, headers: HEADERS });
  }
}

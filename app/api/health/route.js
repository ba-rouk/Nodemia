const WINDOW_MS = 60_000;
const MAX_REQUESTS = 60;
const requests = new Map();

function allowed(request) {
  const address = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (requests.get(address) || []).filter(timestamp => now - timestamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    requests.set(address, recent);
    return false;
  }
  recent.push(now);
  requests.set(address, recent);
  if (requests.size > 5000) {
    for (const [key, timestamps] of requests) {
      if (!timestamps.some(timestamp => now - timestamp < WINDOW_MS)) requests.delete(key);
    }
  }
  return true;
}

export async function GET(request) {
  if (!allowed(request)) {
    return Response.json({ error: "Rate limit exceeded." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  return Response.json({
    ok: true,
    flags: {
      createFlow: process.env.FEATURE_CREATE_FLOW !== "false",
      audio: process.env.FEATURE_AUDIO === "true",
      publishSite: process.env.FEATURE_PUBLISH_SITE === "true",
      calls: process.env.FEATURE_CALLS === "true",
      aiAgent: process.env.FEATURE_AI_AGENT === "true"
    }
  }, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

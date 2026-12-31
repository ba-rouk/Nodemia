import { AiInputError, SYSTEM_INSTRUCTIONS, extractAiResponseText, normalizeAiMessages } from "../../../lib/ai/agent";
import { SiteError, jsonBody, requireUser } from "../../../lib/sites/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(payload, status = 200) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin"
    }
  });
}

export async function POST(request) {
  if (process.env.FEATURE_AI_AGENT !== "true") {
    return json({ error: "Nodemia AI is not enabled on this deployment." }, 404);
  }

  try {
    await requireUser(request, "ai.chat", 12, 60);
    const body = await jsonBody(request, 64 * 1024);
    const messages = normalizeAiMessages(body.messages);
    const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
    if (!apiKey) {
      return json({ error: "Nodemia AI is not configured on this deployment." }, 503);
    }

    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6.3-astra",
        instructions: SYSTEM_INSTRUCTIONS,
        input: messages,
        max_output_tokens: 900,
        store: false
      }),
      signal: AbortSignal.timeout(30000)
    });

    if (!upstream.ok) {
      return json({ error: "Nodemia AI is temporarily unavailable. Try again." }, 503);
    }
    const payload = await upstream.json().catch(() => null);
    const reply = extractAiResponseText(payload);
    if (!reply) return json({ error: "Nodemia AI did not return a usable response. Try again." }, 502);
    return json({ reply });
  } catch (error) {
    const status = error instanceof SiteError || error instanceof AiInputError ? error.status : 500;
    const message = status < 500 ? error.message : "Nodemia AI is temporarily unavailable. Try again.";
    return json({ error: message }, status);
  }
}

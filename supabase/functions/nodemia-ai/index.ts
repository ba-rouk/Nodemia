import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const SYSTEM_INSTRUCTION = [
  "You are Nodemia AI, an assistant inside a social network.",
  "Help users write, plan, understand content, and customize their feed or profile.",
  "Be direct, safe, and concise. Never claim to publish, send, purchase, or change account settings.",
  "The user must approve actions in the app before any external change occurs.",
].join(" ");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function extractGrokText(payload: any): string {
  if (typeof payload?.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const output = Array.isArray(payload?.output) ? payload.output : [];
  return output.flatMap((item: any) => Array.isArray(item?.content) ? item.content : [])
    .filter((part: any) => part?.type === "output_text" || typeof part?.text === "string")
    .map((part: any) => String(part.text || ""))
    .join("\n").trim();
}

function extractGeminiText(payload: any): string {
  if (typeof payload?.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const steps = Array.isArray(payload?.steps) ? payload.steps : [];
  const textFromSteps = steps.flatMap((step: any) => {
    const content = step?.model_output?.content || step?.content || [];
    return Array.isArray(content) ? content : [];
  }).filter((part: any) => typeof part?.text === "string")
    .map((part: any) => String(part.text)).join("\n").trim();
  return textFromSteps;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Use POST for assistant messages." }, 405);
  }

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return json({ error: "Sign in before using Nodemia AI." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publicKey = req.headers.get("apikey")
      || Deno.env.get("SUPABASE_ANON_KEY")
      || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!supabaseUrl || !publicKey) {
      return json({ error: "Supabase authentication is not configured for this function." }, 500);
    }

    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      method: "GET",
      headers: { "apikey": publicKey, "Authorization": "Bearer " + token },
    });
    if (!authResponse.ok) {
      return json({ error: "Your session has expired. Sign in again." }, 401);
    }
    const user = await authResponse.json().catch(() => null);
    if (!user?.id) {
      return json({ error: "Your session is not valid. Sign in again." }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const provider = body?.provider === "xai" ? "xai" : "gemini";
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const messages = rawMessages.slice(-24).map((item: any) => ({
      role: item?.role === "assistant" ? "assistant" : "user",
      content: String(item?.content || "").trim().slice(0, 8000),
    })).filter((item: any) => item.content);
    if (!messages.length) {
      return json({ error: "Write a message before sending." }, 400);
    }
    const totalCharacters = messages.reduce((total: number, item: any) => total + item.content.length, 0);
    if (totalCharacters > 24000) {
      return json({ error: "This conversation is too long. Start a new chat." }, 413);
    }

    if (provider === "xai") {
      const apiKey = Deno.env.get("XAI_API_KEY");
      if (!apiKey) {
        return json({ error: "Grok is not connected yet. Add XAI_API_KEY in Supabase Edge Function Secrets." }, 503);
      }
      const model = Deno.env.get("XAI_MODEL") || "grok-4.7";
      const input = [
        { role: "system", content: SYSTEM_INSTRUCTION },
        ...messages.map((item: any) => ({ role: item.role, content: item.content })),
      ];
      const response = await fetch("https://api.x.ai/v1/responses", {
        method: "POST",
        headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input, store: false }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = payload?.error?.message || payload?.message || ("Grok API returned HTTP " + response.status + ".");
        return json({ error: String(detail).slice(0, 600) }, 502);
      }
      const reply = extractGrokText(payload);
      if (!reply) {
        return json({ error: "Grok returned no text. Try again or choose Gemini." }, 502);
      }
      return json({ reply, provider: "xai", model });
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return json({ error: "Gemini is not connected yet. Add GEMINI_API_KEY in Supabase Edge Function Secrets." }, 503);
    }
    const model = Deno.env.get("GEMINI_MODEL") || "gemini-4-neon";
    const prompt = messages.map((item: any) => (item.role === "assistant" ? "Assistant: " : "User: ") + item.content).join("\n\n");
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input: prompt,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = payload?.error?.message || ("Gemini API returned HTTP " + response.status + ".");
      return json({ error: String(detail).slice(0, 600) }, 502);
    }
    const reply = extractGeminiText(payload);
    if (!reply) {
      return json({ error: "Gemini returned no text. Try again or choose Grok." }, 502);
    }
    return json({ reply, provider: "gemini", model });
  } catch (error) {
    return json({ error: String((error as Error)?.message || "Unexpected Nodemia AI error.").slice(0, 600) }, 500);
  }
});

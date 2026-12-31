import { randomUUID } from "node:crypto";
import { AI_PROPOSAL_TOOLS, SYSTEM_INSTRUCTIONS, AiInputError, normalizeAiMessages, normalizeAiProposal } from "../../../lib/ai/agent.js";
import { SiteError, jsonBody, requireUser } from "../../../lib/sites/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin"
};
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(payload, status = 200, requestId = "") {
  const headers = requestId ? { ...JSON_HEADERS, "X-Request-Id": requestId } : JSON_HEADERS;
  return Response.json(payload, { status, headers });
}

function errorJson(error, requestId = "") {
  const status = Number(error?.status) || 500;
  const message = status >= 500
    ? String(error?.extra?.publicMessage || "Nodemia AI is temporarily unavailable. Try again.")
    : String(error?.message || "The request could not be completed.");
  return json({ error: message, code: String(error?.code || "AI_REQUEST_FAILED").slice(0, 40) }, status, requestId);
}

function cleanMessage(value) {
  return String(value ?? "")
    .replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]/g, "")
    .trim();
}
async function findAssistantReply(client, userMessageId) {
  const { data, error } = await client
    .from("ai_messages")
    .select("id,role,content,proposal,created_at")
    .eq("reply_to_message_id", userMessageId)
    .eq("role", "assistant")
    .maybeSingle();
  if (error) throw new SiteError("Could not load the saved AI reply.", 503);
  return data;
}

export async function GET(request) {
  if (process.env.FEATURE_AI_AGENT !== "true") {
    return json({ error: "Nodemia AI is not enabled on this deployment." }, 404);
  }

  try {
    const { client, user } = await requireUser(request, "ai.history", 30, 60);
    const url = new URL(request.url);
    const conversationId = String(url.searchParams.get("conversationId") || "").trim();

    if (!conversationId) {
      const { data, error } = await client
        .from("ai_conversations")
        .select("id,title,created_at,updated_at")
        .eq("owner_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(30);
      if (error) throw new SiteError("Could not load AI conversations.", 503);
      return json({ conversations: data || [] });
    }

    if (!UUID_PATTERN.test(conversationId)) {
      throw new AiInputError("Choose a valid conversation.", 422);
    }
    const { data: conversation, error: conversationError } = await client
      .from("ai_conversations")
      .select("id,title,created_at,updated_at")
      .eq("id", conversationId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (conversationError) throw new SiteError("Could not load that conversation.", 503);
    if (!conversation) throw new SiteError("Conversation not found.", 404);

    const { data: messages, error: messagesError } = await client
      .from("ai_messages")
      .select("id,role,content,status,proposal,created_at,reply_to_message_id")
      .eq("conversation_id", conversationId)
      .eq("owner_id", user.id)
      .eq("status", "complete")
      .order("created_at", { ascending: true })
      .limit(100);
    if (messagesError) throw new SiteError("Could not load conversation messages.", 503);
    return json({ conversation, messages: messages || [] });
  } catch (error) {
    return errorJson(error);
  }
}

export async function DELETE(request) {
  if (process.env.FEATURE_AI_AGENT !== "true") {
    return json({ error: "Nodemia AI is not enabled on this deployment." }, 404);
  }
  try {
    const { client, user } = await requireUser(request, "ai.history.clear", 3, 60);
    const { count, error } = await client
      .from("ai_conversations")
      .delete({ count: "exact" })
      .eq("owner_id", user.id);
    if (error) throw new SiteError("Could not clear the demo AI chats.", 503);
    return json({ deletedCount: Number(count) || 0 });
  } catch (error) {
    return errorJson(error);
  }
}

export async function POST(request) {
  const requestId = String(request.headers.get("x-request-id") || randomUUID())
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .slice(0, 80) || randomUUID();
  const startedAt = Date.now();
  let stage = "authenticate";
  if (process.env.FEATURE_AI_AGENT !== "true") {
    return json({ error: "Nodemia AI is not enabled on this deployment." }, 404, requestId);
  }

  console.info("[Nodemia AI API] Request received:", { requestId });
  let client = null;
  let userMessageId = null;
  try {
    const { client: adminClient, user } = await requireUser(request, "ai.chat", 12, 60);
    client = adminClient;
    stage = "validate_message";
    const body = await jsonBody(request, 64 * 1024);
    const message = normalizeAiMessages([{ role: "user", content: cleanMessage(body.message) }])[0].content;
    const clientMessageId = String(body.clientMessageId || "").trim();
    const requestedConversationId = String(body.conversationId || "").trim();

    if (!message) throw new AiInputError("Write a message before asking nodemia AI.");
    if (message.length > 4000) throw new AiInputError("Messages must be 4,000 characters or fewer.", 413);
    if (!UUID_PATTERN.test(clientMessageId)) throw new AiInputError("A valid message id is required.", 422);
    if (requestedConversationId && !UUID_PATTERN.test(requestedConversationId)) {
      throw new AiInputError("Choose a valid conversation.", 422);
    }

    const { data: previousMessage, error: previousError } = await client
      .from("ai_messages")
      .select("id,conversation_id,content,status,processing_until")
      .eq("owner_id", user.id)
      .eq("client_message_id", clientMessageId)
      .maybeSingle();
    if (previousError) throw new SiteError("Could not verify the message retry.", 503);

    let conversationId = previousMessage?.conversation_id || requestedConversationId;
    let conversation = null;
    if (previousMessage && requestedConversationId && previousMessage.conversation_id !== requestedConversationId) {
      throw new SiteError("That message id already belongs to another conversation.", 409);
    }
    if (previousMessage && previousMessage.content !== message) {
      throw new SiteError("A retry must use the original message text.", 409);
    }

    if (conversationId) {
      const { data, error } = await client
        .from("ai_conversations")
        .select("id,title")
        .eq("id", conversationId)
        .eq("owner_id", user.id)
        .maybeSingle();
      if (error) throw new SiteError("Could not load the conversation.", 503);
      if (!data) throw new SiteError("Conversation not found.", 404);
      conversation = data;
    } else {
      conversationId = randomUUID();
      const { data, error } = await client
        .from("ai_conversations")
        .insert({ id: conversationId, owner_id: user.id, title: message.slice(0, 80) || "New chat" })
        .select("id,title")
        .single();
      if (error) throw new SiteError("Could not create a conversation.", 503);
      conversation = data;
    }

    let userMessage = previousMessage;
    if (userMessage) {
      const savedReply = await findAssistantReply(client, userMessage.id);
      if (savedReply) {
        return json({
          conversationId,
          userMessage: { id: userMessage.id },
          assistantMessage: savedReply,
          reply: savedReply.content,
          proposal: savedReply.proposal || null,
          duplicate: true
        }, 200, requestId);
      }
      const leaseActive = userMessage.status === "pending"
        && userMessage.processing_until
        && new Date(userMessage.processing_until).getTime() > Date.now();
      if (leaseActive) throw new SiteError("That message is still being processed. Retry in a moment.", 409);
      const claimed = await client
        .from("ai_messages")
        .update({ status: "pending", processing_until: new Date(Date.now() + 60000).toISOString() })
        .eq("id", userMessage.id)
        .eq("owner_id", user.id)
        .select("id,conversation_id,content,status,processing_until")
        .single();
      if (claimed.error) throw new SiteError("Could not retry that AI message.", 503);
      userMessage = claimed.data;
    } else {
      const inserted = await client
        .from("ai_messages")
        .insert({
          id: randomUUID(),
          conversation_id: conversationId,
          owner_id: user.id,
          client_message_id: clientMessageId,
          role: "user",
          content: message,
          status: "pending",
          processing_until: new Date(Date.now() + 60000).toISOString()
        })
        .select("id,conversation_id,content,status,processing_until")
        .single();
      if (inserted.error) {
        if (inserted.error.code === "23505") throw new SiteError("This message was already submitted. Refresh the conversation.", 409);
        throw new SiteError("Could not save your message.", 503);
      }
      userMessage = inserted.data;
    }
    userMessageId = userMessage.id;

    const { data: previousMessages, error: historyError } = await client
      .from("ai_messages")
      .select("role,content")
      .eq("conversation_id", conversationId)
      .eq("owner_id", user.id)
      .eq("status", "complete")
      .order("created_at", { ascending: false })
      .limit(11);
    if (historyError) throw new SiteError("Could not load conversation context.", 503);

    const messages = [
      ...(previousMessages || []).reverse().map(item => ({ role: item.role, content: item.content })),
      { role: "user", content: message }
    ];
    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const publishableKey = String(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();
    const authorization = request.headers.get("authorization") || "";
    if (!supabaseUrl || !publishableKey || !authorization.startsWith("Bearer ")) {
      throw new SiteError("Nodemia AI is not connected to its provider service.", 503);
    }

    let providerPayload = null;
    const requestedProvider = process.env.NODEMIA_AI_PROVIDER === "groq" ? "groq" : "gemini";
    stage = "provider";
    const providerStartedAt = Date.now();
    try {
      const upstream = await fetch(supabaseUrl + "/functions/v1/nodemia-ai", {
        method: "POST",
        headers: {
          Authorization: authorization,
          apikey: publishableKey,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({ messages, provider: requestedProvider }),
        signal: AbortSignal.timeout(45000),
        cache: "no-store"
      });
      const payload = await upstream.json().catch(() => null);
      if (upstream.ok) {
        providerPayload = payload;
      } else {
        const providerError = String(payload?.error || payload?.message || "Provider returned no error detail").slice(0, 220);
        console.error("[Nodemia AI] Supabase provider rejected the request:", {
          status: upstream.status,
          provider: requestedProvider,
          code: String(payload?.code || payload?.error?.code || "").slice(0, 60),
          detail: providerError,
          elapsedMs: Date.now() - providerStartedAt
        });
        if (upstream.status === 401 || upstream.status === 403) {
          throw new SiteError("Nodemia AI authorization failed. Refresh your session and sign in again.", upstream.status);
        }
        if (upstream.status === 429) {
          throw new SiteError("Nodemia AI is busy right now. Please try again shortly.", 429);
        }
        if (/configure (?:gemini|groq)_api_key|api key missing|not configured/i.test(providerError)) {
          throw new SiteError("Nodemia AI is not configured. The provider API key or model is missing on the AI service.", 503, {
            publicMessage: "Nodemia AI is not configured on the server. Check its provider API key and model settings."
          });
        }
        if (upstream.status >= 500) {
          throw new SiteError("Nodemia AI provider service returned HTTP " + upstream.status + ".", 503, {
            publicMessage: "Nodemia AI is temporarily busy. Please try again shortly."
          });
        }
        throw new SiteError("Nodemia AI provider rejected the request with HTTP " + upstream.status + ".", 502);
      }
    } catch (error) {
      if (error instanceof SiteError) throw error;
      const detail = String(error?.message || error?.name || "network error").replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]").slice(0, 180);
      console.error("[Nodemia AI] Supabase provider request failed:", {
        provider: requestedProvider,
        name: String(error?.name || "Error").slice(0, 60),
        code: String(error?.code || "").slice(0, 40),
        detail,
        elapsedMs: Date.now() - providerStartedAt
      });
      const timedOut = error?.name === "TimeoutError" || /timeout|timed out/i.test(detail);
      throw new SiteError(
        timedOut ? "Nodemia AI provider request timed out." : "Nodemia AI provider connection failed.",
        timedOut ? 504 : 503,
        { publicMessage: timedOut ? "Nodemia AI is taking too long to respond. Please try again." : "Nodemia AI could not reach its provider service. Please try again." }
      );
    }

    stage = "persist_reply";
    let proposal = normalizeAiProposal(providerPayload?.proposalCall);
    let reply = String(providerPayload?.reply || "").trim();
    let model = String(
      [providerPayload?.provider, providerPayload?.model].filter(Boolean).join(":") || ""
    ).slice(0, 120);
    let inputTokens = Math.max(0, Number(providerPayload?.usage?.input_tokens) || 0);
    let outputTokens = Math.max(0, Number(providerPayload?.usage?.output_tokens) || 0);

    if (!reply && process.env.NODEMIA_OPENAI_FALLBACK === "true" && String(process.env.OPENAI_API_KEY || "").trim()) {
      const openAiModel = String(process.env.NODEMIA_OPENAI_MODEL || "gpt-6-luna").trim();
      try {
        const openAiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + String(process.env.OPENAI_API_KEY).trim(),
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            model: openAiModel,
            messages: [
              { role: "system", content: SYSTEM_INSTRUCTIONS },
              ...messages.map(item => ({ role: item.role, content: item.content }))
            ],
            tools: AI_PROPOSAL_TOOLS.map(tool => ({
              type: "function",
              function: { name: tool.name, description: tool.description, parameters: tool.parameters }
            })),
            tool_choice: "auto",
            parallel_tool_calls: false,
            reasoning_effort: "none",
            max_completion_tokens: 900
          }),
          signal: AbortSignal.timeout(14000),
          cache: "no-store"
        });
        const openAiPayload = await openAiResponse.json().catch(() => null);
        if (openAiResponse.ok) {
          const message = openAiPayload?.choices?.[0]?.message;
          const toolCall = Array.isArray(message?.tool_calls)
            ? message.tool_calls.find(call => call?.type === "function" && AI_PROPOSAL_TOOLS.some(tool => tool.name === call?.function?.name))
            : null;
          providerPayload = {
            provider: "openai",
            model: String(openAiPayload?.model || openAiModel),
            reply: typeof message?.content === "string" ? message.content.trim() : "",
            proposalCall: toolCall && typeof toolCall.function?.arguments === "string"
              ? { name: toolCall.function.name, arguments: toolCall.function.arguments }
              : null,
            usage: {
              input_tokens: openAiPayload?.usage?.prompt_tokens || 0,
              output_tokens: openAiPayload?.usage?.completion_tokens || 0
            }
          };
          proposal = normalizeAiProposal(providerPayload.proposalCall);
          reply = providerPayload.reply || (proposal ? "I prepared a proposal for you to review. Nothing has been changed." : "");
          model = String([providerPayload.provider, providerPayload.model].filter(Boolean).join(":")).slice(0, 120);
          inputTokens = Math.max(0, Number(providerPayload.usage.input_tokens) || 0);
          outputTokens = Math.max(0, Number(providerPayload.usage.output_tokens) || 0);
        } else {
          console.error("[Nodemia AI] OpenAI fallback failed:", {
            status: openAiResponse.status,
            error: String(openAiPayload?.error?.code || openAiPayload?.error?.type || "provider_error").slice(0, 120)
          });
        }
      } catch (error) {
        console.error("[Nodemia AI] OpenAI fallback request failed:", error?.name || "network error");
      }
    }

    if (!reply) {
      if (proposal) reply = "I prepared a proposal for you to review. Nothing has been changed.";
      else throw new SiteError("Nodemia AI providers are unavailable. Please retry shortly.", 503);
    }
    if (!model) model = "supabase-nodemia-ai";
    const assistantId = randomUUID();
    const assistantInsert = await client
      .from("ai_messages")
      .insert({
        id: assistantId,
        conversation_id: conversationId,
        owner_id: user.id,
        client_message_id: "reply:" + clientMessageId,
        role: "assistant",
        content: reply.slice(0, 8000),
        status: "complete",
        reply_to_message_id: userMessage.id,
        proposal,
        model,
        input_tokens: inputTokens,
        output_tokens: outputTokens
      })
      .select("id,role,content,proposal,created_at")
      .single();

    let assistantMessage = assistantInsert.data;
    if (assistantInsert.error) {
      if (assistantInsert.error.code !== "23505") throw new SiteError("Could not save the AI reply.", 503);
      assistantMessage = await findAssistantReply(client, userMessage.id);
      if (!assistantMessage) throw new SiteError("Could not recover the saved AI reply.", 503);
    }

    await client.from("ai_usage_events").upsert({
      owner_id: user.id,
      conversation_id: conversationId,
      user_message_id: userMessage.id,
      assistant_message_id: assistantMessage.id,
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens
    }, { onConflict: "user_message_id", ignoreDuplicates: true });

    const finished = await client
      .from("ai_messages")
      .update({ status: "complete", processing_until: null })
      .eq("id", userMessage.id)
      .eq("owner_id", user.id);
    if (finished.error) throw new SiteError("Could not finalize the saved AI message.", 503);

    await client
      .from("ai_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("owner_id", user.id);

    console.info("[Nodemia AI API] Request completed:", {
      requestId,
      provider: model,
      elapsedMs: Date.now() - startedAt
    });
    return json({
      conversationId,
      userMessage: { id: userMessage.id },
      assistantMessage,
      reply: assistantMessage.content,
      proposal: assistantMessage.proposal || null,
      duplicate: false
    }, 200, requestId);
  } catch (error) {
    if (client && userMessageId) {
      await client
        .from("ai_messages")
        .update({ status: "failed", processing_until: null })
        .eq("id", userMessageId)
        .eq("status", "pending");
    }
    if (error instanceof SiteError || error instanceof AiInputError) {
      console.warn("[Nodemia AI API] Request rejected:", {
        requestId,
        stage,
        status: Number(error?.status) || 0,
        elapsedMs: Date.now() - startedAt
      });
      return errorJson(error, requestId);
    }
    const detail = String(error?.message || error?.name || "unknown error").replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]").slice(0, 180);
    console.error("[Nodemia AI API] Request failed:", {
      requestId,
      stage,
      name: String(error?.name || "Error").slice(0, 60),
      code: String(error?.code || "").slice(0, 40),
      status: Number(error?.status) || 0,
      elapsedMs: Date.now() - startedAt,
      detail
    });
    return errorJson(new SiteError("Nodemia AI request failed.", 503, {
      publicMessage: "Nodemia AI is temporarily unavailable. Please try again shortly."
    }), requestId);
  }
}

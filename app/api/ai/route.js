import { randomUUID } from "node:crypto";
import {
  AiInputError,
  AI_PROPOSAL_TOOLS,
  SYSTEM_INSTRUCTIONS,
  extractAiResponseText,
  normalizeAiMessages,
  normalizeAiProposal
} from "../../../lib/ai/agent.js";
import { SiteError, jsonBody, requireUser } from "../../../lib/sites/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin"
};
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(payload, status = 200) {
  return Response.json(payload, { status, headers: JSON_HEADERS });
}

function errorJson(error) {
  const status = Number(error?.status) || 500;
  const message = status >= 500
    ? "Nodemia AI is temporarily unavailable. Try again."
    : String(error?.message || "The request could not be completed.");
  return json({ error: message }, status);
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

export async function POST(request) {
  if (process.env.FEATURE_AI_AGENT !== "true") {
    return json({ error: "Nodemia AI is not enabled on this deployment." }, 404);
  }

  let client = null;
  let userMessageId = null;
  try {
    const { client: adminClient, user } = await requireUser(request, "ai.chat", 12, 60);
    client = adminClient;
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
        });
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
    let providerPayload = null;
    let providerFailure = null;
    try {
      const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
      const publishableKey = String(
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || ""
      ).trim();
      const authorization = String(request.headers.get("authorization") || "").trim();
      if (!supabaseUrl || !publishableKey || !authorization) {
        throw new SiteError("Nodemia AI provider connection is not configured.", 503);
      }

      const functionUrl = new URL("/functions/v1/nodemia-ai", supabaseUrl).toString();
      const edgeResponse = await fetch(functionUrl, {
        method: "POST",
        headers: {
          Authorization: authorization,
          apikey: publishableKey,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({ provider: "gemini", messages }),
        signal: AbortSignal.timeout(50000)
      });
      const edgePayload = await edgeResponse.json().catch(() => ({}));
      if (!edgeResponse.ok) {
        throw new SiteError("The connected Gemini/Groq provider could not complete this request.", 503);
      }
      const edgeReply = String(edgePayload?.reply || "").trim();
      if (!edgeReply) throw new SiteError("The connected AI provider returned an empty response.", 502);
      providerPayload = {
        reply: edgeReply,
        provider: String(edgePayload.provider || "gemini"),
        model: String(edgePayload.model || "configured-model"),
        usage: edgePayload.usage || {},
        proposal: edgePayload.proposal || null
      };
    } catch (error) {
      providerFailure = error;
    }

    if (!providerPayload) {
      const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
      if (!apiKey) {
        throw providerFailure instanceof SiteError
          ? providerFailure
          : new SiteError("Nodemia AI is temporarily unavailable. Check the Supabase Gemini/Groq connection and retry.", 503);
      }
      const fallbackResponse = await fetch("https://api.openai.com/v1/responses", {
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
          tools: AI_PROPOSAL_TOOLS,
          tool_choice: "auto",
          parallel_tool_calls: false,
          max_output_tokens: 900,
          store: false
        }),
        signal: AbortSignal.timeout(30000)
      });
      if (!fallbackResponse.ok) throw new SiteError("Nodemia AI is temporarily unavailable. Try again.", 503);
      providerPayload = await fallbackResponse.json().catch(() => null);
      if (!providerPayload) throw new SiteError("Nodemia AI returned an invalid response. Try again.", 502);
    }

    const toolCall = (Array.isArray(providerPayload?.output) ? providerPayload.output : [])
      .find(item => item?.type === "function_call" && AI_PROPOSAL_TOOLS.some(tool => tool.name === item.name));
    const proposal = providerPayload?.proposal || normalizeAiProposal(toolCall);
    const reply = String(providerPayload?.reply || extractAiResponseText(providerPayload)
      || (proposal ? "I prepared a proposal for you to review. Nothing has been changed." : "")).trim();
    if (!reply) throw new SiteError("Nodemia AI did not return a usable response. Try again.", 502);

    const usage = providerPayload?.usage || {};
    const model = String(
      providerPayload?.provider
        ? providerPayload.provider + "/" + (providerPayload.model || "configured-model")
        : providerPayload?.model || process.env.OPENAI_MODEL || "gpt-6.3-astra"
    ).slice(0, 120);
    const inputTokens = Math.max(0, Number(usage.input_tokens) || 0);
    const outputTokens = Math.max(0, Number(usage.output_tokens) || 0);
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

    return json({
      conversationId,
      userMessage: { id: userMessage.id },
      assistantMessage,
      reply: assistantMessage.content,
      proposal: assistantMessage.proposal || null,
      duplicate: false
    });
  } catch (error) {
    if (client && userMessageId) {
      await client
        .from("ai_messages")
        .update({ status: "failed", processing_until: null })
        .eq("id", userMessageId)
        .eq("status", "pending");
    }
    if (error instanceof SiteError || error instanceof AiInputError) return errorJson(error);
    return errorJson(new SiteError("Nodemia AI is temporarily unavailable. Try again.", 503));
  }
}

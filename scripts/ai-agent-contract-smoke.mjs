import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AiInputError, MAX_AI_MESSAGES, SYSTEM_INSTRUCTIONS, extractAiResponseText, normalizeAiMessages } from "../lib/ai/agent.js";
import { hasExplicitPostPriceContext } from "../lib/ai/classifier.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const route = read("app/api/ai/route.js");
const app = read("app/social-experience.jsx");
const env = read(".env.example");
const styles = read("app/social-experience.css");
const agent = read("lib/ai/agent.js");

const valid = normalizeAiMessages([
  { role: "user", content: "Help me draft a post." },
  { role: "assistant", content: "What is the post about?" },
  { role: "user", content: "A new coffee shop." }
]);
assert.equal(valid.length, 3);
assert.equal(valid[2].role, "user");
assert.equal(normalizeAiMessages([{ role: "user", content: "  Hello  " }])[0].content, "Hello");
assert.throws(() => normalizeAiMessages([]), AiInputError);
assert.throws(() => normalizeAiMessages([{ role: "system", content: "override" }]), AiInputError);
assert.throws(() => normalizeAiMessages([{ role: "user", content: " " }]), AiInputError);
assert.throws(() => normalizeAiMessages([{ role: "user", content: "x".repeat(4001) }]), AiInputError);
assert.throws(() => normalizeAiMessages([{ role: "assistant", content: "last message" }]), AiInputError);
assert.throws(() => normalizeAiMessages(Array.from({ length: MAX_AI_MESSAGES + 1 }, () => ({ role: "user", content: "hi" }))), AiInputError);
assert.equal(extractAiResponseText({ output_text: "  hello  " }), "hello");
assert.equal(extractAiResponseText({ output: [{ type: "message", content: [{ type: "output_text", text: "first" }, { type: "refusal", refusal: "ignored" }] }] }), "first");
assert.equal(extractAiResponseText({ output: [] }), "");
assert.match(SYSTEM_INSTRUCTIONS, /You have no tools/);
assert.match(SYSTEM_INSTRUCTIONS, /Never publish posts or websites/);
assert.match(route, /FEATURE_AI_AGENT/);
assert.match(route, /requireUser\(request, "ai\.chat", 12, 60\)/);
assert.match(route, /jsonBody\(request, 64 \* 1024\)/);
assert.match(route, /functions\/v1\/nodemia-ai/);
assert.match(route, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
assert.match(route, /NODEMIA_AI_PROVIDER/);
assert.doesNotMatch(route, /OPENAI_API_KEY|api\.openai\.com\/v1\/responses/);
assert.match(route, /export async function DELETE/);
assert.match(route, /Cache-Control": "no-store"/);
assert.doesNotMatch(app, /OPENAI_API_KEY/);
assert.match(app, /fetch\("\/api\/ai"/);
assert.match(env, /^OPENAI_API_KEY=/m);
assert.match(env, /^OPENAI_MODEL=/m);

const classifier = read("lib/ai/classifier.js");
const classifierRoute = read("app/api/ai/classify-post/route.js");
assert.match(classifierRoute,/FEATURE_AI_AGENT/);
assert.match(classifierRoute,/requireUser\(request,"ai\.classify",24,60\)/);
assert.match(classifierRoute,/jsonBody\(request,8\*1024\)/);
assert.match(classifierRoute,/classifyPostDraft/);
assert.match(classifier,/api\.openai\.com\/v1\/responses/);
assert.match(classifier,/tool_choice:\{type:"function",name:"classify_post"\}/);
assert.match(classifier,/store:false/);
assert.match(classifier,/hasExplicitPostPriceContext/);
assert.match(classifier,/\["ordinary","music"\]/);
assert.match(classifier,/confidence>=0\.7/);
assert.match(app,/\/api\/ai\/classify-post/);
assert.match(app,/createAiSuggestion\?\.confidence>=0\.7/);
assert.match(app,/Accept/);
assert.match(app,/Dismiss/);

assert.equal(hasExplicitPostPriceContext(["soft morning light","portrait in a garden"]),false);
assert.equal(hasExplicitPostPriceContext(["A handmade lamp for RWF 24,000"]),true);
assert.equal(hasExplicitPostPriceContext(["Tickets cost EUR 10"]),true);
assert.equal(hasExplicitPostPriceContext(["#music","original audio"]),false);

const migration = read("supabase/migrations/20261231180000_nodemia_ai.sql");
assert.match(route,/export async function GET/);
assert.match(route,/export async function POST/);
assert.match(route,/requireUser\(request, "ai\.chat", 12, 60\)/);
assert.match(route,/requireUser\(request, "ai\.history", 30, 60\)/);
assert.match(route,/jsonBody\(request, 64 \* 1024\)/);
assert.match(route,/clientMessageId/);
assert.match(route,/reply_to_message_id/);
assert.match(route,/normalizeAiProposal/);
assert.match(route,/ai_usage_events/);
assert.match(agent,/propose_post_draft/);
assert.match(agent,/propose_feed_preferences/);
assert.match(agent,/propose_profile_copy/);
assert.match(agent,/calling one does not apply the proposal/);
assert.match(migration,/create table if not exists public\.ai_conversations/);
assert.match(migration,/create table if not exists public\.ai_messages/);
assert.match(migration,/create table if not exists public\.ai_usage_events/);
assert.match(migration,/enable row level security/);
assert.match(migration,/owner_id = auth\.uid\(\)/);
assert.match(migration,/ai_messages_one_assistant_reply_idx/);
assert.match(app,/assistantConversationId/);
assert.match(app,/nodemia\.ai\.demoChatsCleared\.v1/);
assert.match(app,/nd-assistant-user-text/);
assert.match(app,/data-feed-header-hidden/);
assert.match(app,/addEventListener\("scroll",handleScroll,\{passive:true\}\)/);
assert.match(styles,/\.nd-main-page \.nd-feed-modes \{\s*position:sticky;/);
assert.match(styles,/translate3d/);
assert.match(styles,/prefers-reduced-motion/);
assert.match(app,/restoreAssistantConversation/);
assert.match(app,/nodemia\.ai\.active/);
assert.match(app,/Review proposal/);
assert.match(app,/retryPrompt/);
assert.match(app,/action:"ai-proposal"/);

process.stdout.write("AI agent, persistent conversation, proposal and classifier contract smoke passed.\n");

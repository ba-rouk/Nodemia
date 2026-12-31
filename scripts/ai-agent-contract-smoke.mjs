import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AiInputError, MAX_AI_MESSAGES, SYSTEM_INSTRUCTIONS, extractAiResponseText, normalizeAiMessages } from "../lib/ai/agent.js";
import { hasExplicitPostPriceContext } from "../lib/ai/classifier.js";
import { stripLegacyDemoThreads } from "../lib/chat-buttons.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const route = read("app/api/ai/route.js");
const aiHealth = read("app/api/ai/health/route.js");
const app = read("app/social-experience.jsx");
const env = read(".env.example");
const styles = read("app/social-experience.css");
const agent = read("lib/ai/agent.js");
const edge = read("supabase/functions/nodemia-ai/index.ts");
const mediaStorage = read("lib/media/client-storage.js");
const mediaCompression = read("lib/media/image-compression.js");
const draftStore = read("lib/create-draft-store.js");
const mediaApi = read("app/api/media/route.js");
const studio = read("app/create-studio-steps.jsx");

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
assert.match(route, /provider request failed/);
assert.match(aiHealth, /action: "health"/);
assert.match(aiHealth, /AbortSignal\.timeout\(12000\)/);
assert.match(app,/assistantDirectModeRef/);
assert.match(app,/supabase\.functions\.invoke\("nodemia-ai"/);
assert.match(app,/X-Request-Id/);
assert.match(app,/AI_RENDER_FALLBACK/);
assert.match(app,/refreshSession\(\)/);
assert.match(app,/AI_RATE_LIMITED/);
assert.match(app,/AI_PROVIDER_UNAVAILABLE/);
assert.match(app,/AI_FUNCTION_UNREACHABLE/);
assert.match(app,/Request ID:/);
assert.match(app,/render-network-fallback/);
assert.match(app,/navigator\.onLine/);
assert.match(app,/nd-assistant-thinking/);
assert.match(app,/functions.invoke/);
assert.match(app.slice(app.indexOf("async function submitAssistant("),app.indexOf("async function inspectVideoFile(")), /supabase\.functions\.invoke\("nodemia-ai"/);
assert.match(app, /fetch\("\/api\/ai\/classify-post"/);
assert.match(app, /fetch\("\/api\/ai"/);
assert.doesNotMatch(app.slice(app.indexOf("async function submitAssistant("),app.indexOf("async function inspectVideoFile(")), /supabase\?\.supabaseUrl/);
assert.doesNotMatch(app.slice(app.indexOf("async function submitAssistant("),app.indexOf("async function inspectVideoFile(")), /attempt<2/);
assert.match(app,/action:"history"/);
assert.match(app,/persist:true/);
assert.match(edge,/SUPABASE_SERVICE_ROLE_KEY/);
assert.match(edge,/function directHistory/);
assert.match(edge,/function prepareDirectMessage/);
assert.match(edge,/function persistDirectReply/);
assert.match(edge,/body\?\.action === "clear_history"/);
assert.match(edge,/persisted/);
assert.match(mediaStorage,/uploadDataDuringCreation: true/);
assert.match(app,/uploadStage/);
assert.match(app,/blob:file/);
assert.match(app,/name:"original"/);
assert.ok(app.includes("URL.createObjectURL(file)"));
const mediaImportStart = app.indexOf("async function importMediaFiles(");
const mediaImportEnd = app.indexOf("function importMedia(", mediaImportStart);
assert.ok(mediaImportStart >= 0 && mediaImportEnd > mediaImportStart);
assert.doesNotMatch(app.slice(mediaImportStart, mediaImportEnd), /createImageVariants/);
assert.match(app,/Nodemia media.*Upload failed/);
assert.match(mediaStorage,/callMediaMutation\("reserve"/);
assert.match(mediaStorage,/callMediaMutation\("complete"/);
assert.match(mediaStorage,/callMediaMutation\("fail"/);
assert.match(mediaStorage,/fetch\("\/api\/media"/);
assert.match(mediaApi,/requireUser\(request, "media\.mutate", 40, 60\)/);
assert.match(mediaApi,/client\.rpc\("reserve_media"/);
assert.match(mediaApi,/client\.rpc\("complete_media_upload"/);
assert.match(mediaApi,/client\.rpc\("fail_media_upload"/);
assert.match(mediaApi,/export async function GET/);
assert.match(mediaApi,/storage\.getBucket\("nodemia-media"\)/);
assert.match(mediaApi,/reservationRpcReady/);
assert.match(mediaStorage,/AbortSignal\.timeout\(120000\)/);
assert.match(mediaStorage,/"X-Request-Id": requestId/);
assert.match(mediaApi,/Reservation completed/);
assert.match(draftStore,/export async function deleteCreateDraftBlob/);
assert.match(app,/getCreateDraftBlob/);
assert.match(app,/saveCreateDraftBlob\(storageAccountId,localPreviewId,file\)/);
assert.match(app,/if\(!localPreviewId\)localPreviewId=metadata\.id/);
assert.match(app,/status:"failed",sourceFile:file,uploadError:message/);
assert.match(app,/async function retryMediaUpload\(mediaId\)/);
assert.match(app,/Retry upload/);
assert.doesNotMatch(app,/Re-encoding images removes EXIF metadata/);
assert.doesNotMatch(studio,/Re-encoding images removes EXIF metadata/);
assert.match(studio,/onRetryUpload/);
assert.match(studio,/canContinue=selected\.length>0/);
assert.doesNotMatch(app,/assistantHistoryBusy/);
assert.match(app,/busy=\{assistantBusy\}/);
assert.doesNotMatch(app,/Nodemia AI is disabled on this deployment/);
assert.match(mediaCompression,/async function decodeImage/);
assert.match(mediaCompression,/new Image/);

assert.match(app,/normalizeAiProposal/);

assert.match(route, /NODEMIA_OPENAI_FALLBACK === "true"/);
assert.match(route, /api\.openai\.com\/v1\/chat\/completions/);
assert.match(route, /gpt-6-luna/);
assert.match(route, /AbortSignal\.timeout\(45000\)/);
assert.match(edge, /gemini-3\.8-flash/);
assert.match(edge, /gemini-3\.5-flash-lite/);
assert.match(edge, /openai\/gpt-oss-120b/);
assert.match(edge, /fetchWithTimeout/);
assert.match(edge, /new AbortController\(\)/);
assert.match(edge, /await response\.arrayBuffer\(\)/);
assert.match(edge, /x-request-id/);
assert.match(edge, /AI_TIMEOUT/);
assert.match(edge, /AI_RATE_LIMITED/);
assert.match(edge, /AI_PROVIDER_UNAVAILABLE/);
assert.match(edge, /8500/);
assert.match(edge, /authResponse\.json\(\)/);
assert.match(edge, /req\.json\(\)/);
assert.doesNotMatch(edge, /authResponse\.respond\(\)|req\.respond\(\)/);
assert.match(edge, /GEMINI_API_KEY missing/);
assert.match(edge, /GROQ_API_KEY missing/);
assert.match(edge, /body\?\.action === "health"/);
assert.match(edge, /checkGroqProvider/);
assert.match(edge, /checkGeminiProvider/);
assert.match(route, /export async function DELETE/);
assert.match(route, /Cache-Control": "no-store"/);
assert.doesNotMatch(app, /OPENAI_API_KEY/);
assert.match(app, /fetch\("\/api\/ai\/classify-post"/);
assert.match(env, /^OPENAI_API_KEY=/m);
assert.match(env, /^OPENAI_MODEL=/m);
assert.match(env, /^NODEMIA_OPENAI_FALLBACK=false$/m);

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
assert.doesNotMatch(app.slice(app.indexOf("async function submitAssistant("),app.indexOf("async function inspectVideoFile(")), /attempt<2/);
assert.match(app,/action:"ai-proposal"/);

const previousSmokeFixtures = process.env.NEXT_PUBLIC_SMOKE_FIXTURES;
process.env.NEXT_PUBLIC_SMOKE_FIXTURES = "false";
const cleanedDemoThreads = stripLegacyDemoThreads([
  { id: "yael", name: "Yael" },
  { id: "mossgrove", name: "Mossgrove Studio" },
  { id: "software", name: "CS Software Group" },
  { id: "ryanulk", name: "Ryan ULK" },
  { id: "post-studio-service", name: "Umurava Creative", preview: "Ask about Brand identity package", messages: [], unread: 0 },
  { id: "post-studio-service-real", name: "Umurava Creative", preview: "Brand identity package", messages: [{ from: "me", text: "I need a quote" }], unread: 0 },
  { id: "real-person", name: "A real contact", preview: "Hello", messages: [{ from: "them", text: "Hello" }], unread: 1 }
]);
assert.deepEqual(cleanedDemoThreads.map(item => item.id), ["post-studio-service-real", "real-person"]);
process.env.NEXT_PUBLIC_SMOKE_FIXTURES = "true";
assert.equal(stripLegacyDemoThreads([{ id: "yael", name: "Yael" }]).length, 1);
if (previousSmokeFixtures === undefined) delete process.env.NEXT_PUBLIC_SMOKE_FIXTURES;
else process.env.NEXT_PUBLIC_SMOKE_FIXTURES = previousSmokeFixtures;

assert.match(app, /"X-Request-Id":clientMessageId/);
assert.match(app, /AbortSignal\.timeout\(120000\)/);
assert.match(route, /X-Request-Id/);
assert.match(route, /Request received/);

process.stdout.write("AI agent, persistent conversation, proposal and classifier contract smoke passed.\n");

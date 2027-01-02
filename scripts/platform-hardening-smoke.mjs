import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsonBody, SiteError } from "../lib/sites/server.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const mediaLimits = read("lib/media/limits.js");
const storageMigration = read("supabase/migrations/20261228202200_supabase_media_storage.sql");
const calls = read("lib/calls/actions.js");
const callMigration = read("supabase/migrations/20261231170000_calls.sql");
const aiFunction = read("supabase/functions/nodemia-ai/index.ts");
const signupFunction = read("supabase/functions/username-signup/index.ts");
const loginFunction = read("supabase/functions/username-login/index.ts");
const backblazeFunction = read("supabase/functions/backblaze-media/index.ts");
const aiAgent = read("lib/ai/agent.js");
const sites = read("lib/sites/server.js");
const audioMigration = read("supabase/migrations/20261231120000_audio_library.sql");
const publishMigration = read("supabase/migrations/20261231150000_publish_sites.sql");
const social = read("app/social-experience.jsx");
const styles = read("app/social-experience.css");
const flags = read("app/api/health/route.js");
const mediaStorage = read("lib/media/client-storage.js");
const resilient = read("lib/network/resilient-fetch.js");
const diagnostics = read("app/diagnostics-page.jsx");
const authRateMigration = read("supabase/migrations/20270102090000_app_auth_user_rate_limits.sql");
const authRetryMigration = read("supabase/migrations/20270102094500_app_auth_retry_deduplication.sql");
const supabaseBrowser = read("lib/supabase/client.js");
const mockData = read("lib/mock-data.js");
const proxy = read("proxy.js");
const socialData = read("lib/social-data.js");
const followSuggestions = read("lib/follow-suggestions.js");
const profileApi = read("app/api/profiles/[username]/route.js");
const profileDirectoryApi = read("app/api/profiles/route.js");
const profileUi = read("app/social-experience.jsx");
const authPage = read("app/page.jsx");
const referenceProfileUi = read("app/reference-experience.jsx");
const callRoutes = [
  "app/api/calls/route.js",
  "app/api/calls/[callId]/route.js",
  "app/api/calls/[callId]/signals/route.js"
].map(read);

const checks = [
  ["all call handlers authenticate and apply per-action rate limits", (calls.match(/requireUser\(request,"calls\./g) || []).length === 5],
  ["call endpoints use the Node runtime and are dynamic", callRoutes.every(route => route.includes('runtime = "nodejs"') && route.includes('dynamic = "force-dynamic"'))],
  ["call rows and signals are participant-scoped with RLS", callMigration.includes("enable row level security") && callMigration.includes("call_sessions_participant_read") && callMigration.includes("call_signals_participant_read")],
  ["call start serializes participant conflicts", callMigration.includes("pg_advisory_xact_lock")],
  ["call signaling validates SDP and ICE payload limits", calls.includes("sdp.length>24000") && calls.includes("candidate.length>2048")],
  ["TURN credentials are fetched from Metered only on the server", calls.includes("METERED_TURN_API_KEY") && calls.includes("/api/v1/turn/credentials") && !social.includes("METERED_TURN_API_KEY")],
  ["media uploads use shared retry helper, 6 MiB TUS chunks, persistent fingerprints and cancellation", mediaStorage.includes("resilientFetch") && mediaStorage.includes("chunkSize: 6 * 1024 * 1024") && mediaStorage.includes("storeFingerprintForResuming: true") && mediaStorage.includes("findPreviousUploads") && mediaStorage.includes("signal?.addEventListener(\"abort\"")],
  ["all media upload surfaces hide raw encoding and network errors", profileUi.includes('"Failed to upload media."') && profileUi.includes('error:"Failed to upload media."') && !profileUi.includes('error?.message||"Upload failed. Retry or remove this file."') && !profileUi.includes('error?.message||"Can\'t read this file"')],
  ["profile endpoints authenticate viewers and look up real accounts", profileApi.includes('requireUser(request,"profiles.read"') && profileApi.includes("getUserById") && profileDirectoryApi.includes('requireUser(request,"profiles.search"')],
  ["demo account fixtures are disabled outside CI", mockData.includes('const SMOKE_FIXTURES_ENABLED = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";') && mockData.includes("export const PEOPLE = SMOKE_FIXTURES_ENABLED ? SMOKE_PEOPLE : [];") && mockData.includes("export const POSTS = SMOKE_FIXTURES_ENABLED ? SMOKE_POSTS : [];") && !mockData.includes("export const DEMO_USER") && socialData.includes("const CONTACT_SEEDS = SMOKE_FIXTURES_ENABLED ? [") && followSuggestions.includes("const FOLLOW_CANDIDATES = SMOKE_FIXTURES_ENABLED ? [")],
  ["visitor profiles use the owner profile layout without exposing saved posts", referenceProfileUi.includes('["Posts","Reels","Saved","Products"]') && referenceProfileUi.includes("Saved posts are private to this account.") && profileUi.includes("publicProfileData")],
  ["sample Reels are available only in CI", referenceProfileUi.includes('const REEL_ITEMS = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true" ? SMOKE_REEL_ITEMS : [];')],
  ["Supabase AI CORS allows only production and local development origins with SDK headers", aiFunction.includes('"https://nodemia-yh0s.onrender.com"') && aiFunction.includes('"http://localhost:3000"') && aiFunction.includes("ALLOWED_ORIGINS.has(origin)") && aiFunction.includes("authorization, apikey, content-type, x-client-info, x-request-id")],
  ["all other callable Edge Functions use the same exact CORS origin and header policy", [signupFunction, loginFunction, backblazeFunction].every(source => source.includes('"https://nodemia-yh0s.onrender.com"') && source.includes('"http://localhost:3000"') && source.includes("authorization, apikey, content-type, x-client-info, x-request-id") && !source.includes('"https://nodemia-yhos.com"') && !source.includes('"https://www.nodemia-yhos.com"') && !source.includes('"Access-Control-Allow-Origin": "*"') && !source.includes('"Access-Control-Allow-Origin": "null"'))],
  ["auth and Backblaze Edge Functions reject disallowed origins before CORS preflight", [signupFunction, loginFunction, backblazeFunction].every(source => source.indexOf("if (origin && !allowedOrigins.has(origin))") >= 0 && source.indexOf("if (origin && !allowedOrigins.has(origin))") < source.indexOf('if (request.method === "OPTIONS")'))],
  ["CSP permits the configured Supabase origin and matching realtime WebSocket host", proxy.includes("process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL") && proxy.includes("configuredUrl.origin") && proxy.includes('"wss://" + configuredUrl.host') && proxy.includes('"connect-src \'self\' " + supabaseOrigin + " " + supabaseStorageOrigin + " " + supabaseWebsocketOrigin')],
  ["browser AI calls Supabase directly with stable idempotency IDs", social.includes('supabase.functions.invoke("nodemia-ai"') && social.includes("clientMessageId") && social.includes("X-Request-Id") && supabaseBrowser.includes("isAi") && !social.includes('fetch("/api/supabase-proxy/functions/functions/v1/nodemia-ai"')],
  ["AI instructions prohibit tools and external actions", aiAgent.includes("You have no tools") && aiAgent.includes("Never publish posts or websites")],
  ["AI credentials do not appear in browser code", !social.includes("OPENAI_API_KEY") && !social.includes("SUPABASE_SERVICE_ROLE_KEY") && !social.includes("GEMINI_API_KEY") && !social.includes("GROQ_API_KEY")],
  ["Supabase AI exposes proposal-only tools without executing mutations", aiFunction.includes("functionDeclarations: AI_PROPOSAL_TOOLS") && aiFunction.includes("tool_choice") && aiAgent.includes("Never apply them") && aiAgent.includes("Never save it") && aiAgent.includes("Never publish it")],
  ["authenticated APIs rate-limit by verified user ID and never by IP", sites.includes("consume_site_rate_limit") && sites.includes('"owner:"+scope+":"+data.user.id') && !sites.includes("ip:") && !sites.includes("x-forwarded-for")],
  ["signup edge rate limits by normalized account identity rather than IP", signupFunction.includes('consumeIdentityRateLimit(projectUrl, adminKey, "signup:" + email') && signupFunction.includes("consume_app_auth_rate_limit") && !signupFunction.includes("cf-connecting-ip") && !signupFunction.includes("x-forwarded-for")],
  ["health endpoint has no shared-IP rate limit", !flags.includes("x-forwarded-for") && !flags.includes("x-real-ip") && !flags.includes("const requests = new Map()")],
  ["AI function quotas are scoped to the authenticated user ID", aiFunction.includes('owner_id: "eq." + user.id') && aiFunction.includes("You have reached the Nodemia AI message limit")],
  ["persistent auth rate limits are keyed by a salted account identity and protected by service role", authRateMigration.includes("consume_app_auth_rate_limit") && authRateMigration.includes("auth.role() <> 'service_role'") && authRateMigration.includes("key_hash") && signupFunction.includes("identityKey(identity, adminKey)") && loginFunction.includes('identityKey("login:" + userId, adminKey)')],
  ["login and signup reuse a stable request ID across shared-helper retries", authPage.includes('headers: { "X-Request-Id": authRequestId }') && (authPage.match(/headers: \{ "X-Request-Id": authRequestId \}/g) || []).length === 2 && supabaseBrowser.includes("retryableAuthFunction") && supabaseBrowser.includes("isAuthFunction")],
  ["signup is replay-safe after a completed create whose response was lost", signupFunction.includes("p_request_hash: requestHash") && signupFunction.includes('profileUrl.searchParams.set("select", "id,email,username")') && signupFunction.includes('String(existing?.email || "").toLowerCase() === email') && signupFunction.includes('String(existing?.username || "").toLowerCase() === username')],
  ["login and signup rate-limit retries are deduplicated by request hash", signupFunction.includes('identityKey("request:" + requestId, adminKey)') && loginFunction.includes('identityKey("request:" + requestId, adminKey)') && authRetryMigration.includes("last_request_hash") && authRetryMigration.includes("last_request_at")],
  ["TUS uses the documented 6 MiB chunks and standard protocol headers only", mediaStorage.includes("chunkSize: 6 * 1024 * 1024") && mediaStorage.includes("storeFingerprintForResuming: true") && !mediaStorage.includes('"x-request-id": requestId')],
  ["AI cannot be routed through the Render proxy", !read("app/api/supabase-proxy/[service]/[...path]/route.js").includes("functions/v1/nodemia-ai") && !supabaseBrowser.includes('service = "functions"')],
  ["shared network helper retries only network errors and 502/503/504", resilient.includes("new Set([502, 503, 504])") && resilient.includes("isNetworkFailure") && resilient.includes("maxRetries")],
  ["diagnostics checks Auth, REST, AI, Storage and copies redacted request IDs", diagnostics.includes("Supabase Auth health") && diagnostics.includes("Supabase REST") && diagnostics.includes("nodemia-ai authenticated test") && diagnostics.includes("Supabase Storage upload + delete") && diagnostics.includes("Copy report") && !diagnostics.includes("access_token,")],
  ["JSON request limits count streamed bytes, not only Content-Length", sites.includes("reader.read()") && sites.includes("totalBytes>maxBytes") && sites.includes("new TextDecoder().decode(bytes)")],
  ["media limits are backed by the shared contract and storage database", mediaLimits.includes("imageBytes: 25 * 1024 * 1024") && mediaLimits.includes("videoBytes: 50 * 1024 * 1024") && mediaLimits.includes("defaultStorageQuotaBytes: 256 * 1024 * 1024") && storageMigration.includes("52428800") && storageMigration.includes("268435456")],
  ["audio upload and reporting limits exist in the database", audioMigration.includes("v_recent>=30") && audioMigration.includes("v_recent>=5")],
  ["site publishing finalization is atomic and idempotent", publishMigration.includes("finalize_site_publish") && publishMigration.includes("unique(owner_id,idempotency_key)")],
  ["feature flags default optional features to off", flags.includes('audio: process.env.FEATURE_AUDIO === "true"') && flags.includes('publishSite: process.env.FEATURE_PUBLISH_SITE === "true"') && flags.includes('calls: process.env.FEATURE_CALLS === "true"')],
  ["shared studio and call styling support reduced motion", styles.includes("prefers-reduced-motion") && styles.includes(".nd-call-layer")],
  ["new assistant messages render as React text nodes", social.includes("assistant-page-message") && !social.includes("assistantReply.innerHTML")],
  ["remaining create and call endpoints have finite request limits", calls.includes("jsonBody(request,32*1024)") && calls.includes("jsonBody(request,4096)")],
];
for (const [name, passed] of checks) {
  assert.equal(passed, true, name);
  process.stdout.write("PASS " + name + "\n");
}
const validRequest = new Request("https://nodemia.test/api/test", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ ok: true })
});
assert.deepEqual(await jsonBody(validRequest, 64), { ok: true });

const oversizedStream = new ReadableStream({
  start(controller) {
    controller.enqueue(new TextEncoder().encode('{"message":"'));
    controller.enqueue(new TextEncoder().encode("x".repeat(128)));
    controller.enqueue(new TextEncoder().encode('"}'));
    controller.close();
  }
});
const oversizedRequest = new Request("https://nodemia.test/api/test", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: oversizedStream,
  duplex: "half"
});
await assert.rejects(
  () => jsonBody(oversizedRequest, 32),
  error => error instanceof SiteError && error.status === 413
);
process.stdout.write("Platform hardening smoke passed: " + (checks.length + 2) + " checks.\n");

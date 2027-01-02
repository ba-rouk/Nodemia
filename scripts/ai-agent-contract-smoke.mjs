import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = file => readFileSync(path.join(root, file), "utf8");
const app = read("app/social-experience.jsx");
const supabaseClient = read("lib/supabase/client.js");
const proxyRoute = read("app/api/supabase-proxy/[service]/[...path]/route.js");
const edge = read("supabase/functions/nodemia-ai/index.ts");
const supabaseConfig = read("supabase/config.toml");
const aiSmoke = read("scripts/production-ai-cors-smoke.mjs");
const agent = read("lib/ai/agent.js");
const env = read(".env.example");
const health = read("app/api/health/route.js");
const proxy = read("proxy.js");
const layout = read("app/layout.jsx");
const compression = read("lib/media/create-image-compression.js");
const worker = read("lib/media/create-image-compression.worker.js");
const mediaStorage = read("lib/media/client-storage.js");
const mediaApi = read("app/api/media/route.js");
const picker = read("lib/file-picker.js");
const studio = read("app/create-studio-steps.jsx");
const styles = read("app/social-experience.css");
const feedStyles = read("app/reference-experience.css");
const reference = read("app/reference-experience.jsx");

const removedAiRoute = ["app", "api", "ai", "route.js"].join(path.sep);
assert.equal(existsSync(path.join(root, removedAiRoute)), false, "Render AI route must be deleted");
assert.equal(existsSync(path.join(root, "app", "api", "ai", "classify-post", "route.js")), false);
assert.equal(existsSync(path.join(root, "app", "api", "ai", "health", "route.js")), false);
const oldEndpoint = ["/api", "ai"].join("/");
assert.equal(app.includes(oldEndpoint), false, "Browser code must not reference the old Render AI endpoint");
const forbiddenEndpoints = [
  ["/api", "ai"].join("/"),
  ["/api", "ai", "classify-post"].join("/"),
  ["/api", "ai", "health"].join("/")
];
const ignoredDirectories = new Set([".git", "node_modules", ".next", "out", "dist", "coverage"]);
const textExtensions = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".json", ".md", ".yml", ".yaml", ".css", ".sql", ".html", ".txt"]);
function collectTextFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return ignoredDirectories.has(entry.name) ? [] : collectTextFiles(file);
    return textExtensions.has(path.extname(entry.name)) || entry.name.startsWith(".env") ? [file] : [];
  });
}
const routeReferenceHits = [];
for (const file of collectTextFiles(root)) {
  const source = readFileSync(file, "utf8");
  for (const endpoint of forbiddenEndpoints) {
    if (source.includes(endpoint)) routeReferenceHits.push(path.relative(root, file) + " references " + endpoint);
  }
}
assert.deepEqual(routeReferenceHits, [], "Legacy Render AI route references remain: " + routeReferenceHits.join("; "));
assert.equal(app.includes("NEXT_PUBLIC_NODEMIA_AI_RENDER_FALLBACK"), false);
assert.equal(app.includes("render-network-fallback"), false);
assert.equal(env.includes("FEATURE_AI_AGENT"), false);
assert.equal(env.includes("NODEMIA_AI_PROVIDER"), false);
assert.equal(env.includes("OPENAI_API_KEY"), false);
assert.equal(health.includes("aiAgent"), false);

assert.match(app, /supabase\.functions\.invoke\("nodemia-ai"/);
assert.ok(app.includes('supabaseProjectUrl+"/functions/v1/nodemia-ai"'), "assistant requests must call the Supabase Edge Function directly");
assert.equal(app.includes("/api/supabase-proxy/functions"), false, "assistant sends must not use the Vercel Supabase proxy");
assert.equal(supabaseClient.includes("/functions/v1/nodemia-ai"), false, "Supabase browser transport must not rewrite nodemia-ai calls through Vercel");
assert.equal(proxyRoute.includes('service === "functions"'), false, "the server proxy must no longer expose an AI function route");
assert.match(app, /X-Request-Id/);
assert.match(app, /refreshSession\(\)/);
assert.match(app, /retriedNetwork/);
assert.match(app, /path:"supabase-direct"/);
assert.match(app, /AI_RATE_LIMITED/);
assert.match(app, /AI_PROVIDER_UNAVAILABLE/);
assert.match(app, /AI_FUNCTION_UNREACHABLE/);
assert.match(app, /AI_BROWSER_BLOCKED/);
assert.match(app, /navigator\.onLine/);
assert.doesNotMatch(app, /nodemia\.ai\.demoChatsCleared/);
assert.doesNotMatch(app, /clear_history/);
assert.match(app, /action:"history"/);
assert.match(app, /persist:true/);
assert.match(app, /draftBusinessButtonSetViaAI/);
assert.match(app, /nodemia_profile_settings/);
assert.match(app, /updateUser\(\{data:\{nodemia_profile_settings:/);
assert.match(app, /function SettingsLayout\(/);

assert.equal(edge.includes("https://nodemia-yh0s.onrender.com"), false, "the retired Render origin must not be allowed to invoke Nodemia AI");
assert.match(edge, /http:\/\/localhost:3000/);
assert.match(edge, /function corsHeadersForOrigin/);
assert.ok(edge.includes("if (!originAllowed(origin))"), "AI must reject requests without an approved browser Origin");
assert.equal(aiSmoke.includes("https://nodemia-yh0s.onrender.com"), false, "production AI smoke must never run against Render");
assert.ok(aiSmoke.includes('const origin = "https://nodemia.vercel.app"'), "production AI smoke must probe Vercel");
assert.ok(aiSmoke.includes('"X-Client-Info": "nodemia-production-ai-smoke"'), "production AI smoke must identify itself distinctly");
const historyEffectStart = app.indexOf('if(!user?.id||!supabase?.functions?.invoke)');
const historyEffectEnd = app.indexOf('},[user?.id,supabase]);', historyEffectStart);
assert.ok(historyEffectStart >= 0 && historyEffectEnd > historyEffectStart, "saved AI history load effect must be present");
assert.doesNotMatch(app.slice(historyEffectStart, historyEffectEnd), /setInterval|setTimeout/, "saved AI history must not poll the function on an interval");
assert.equal((aiSmoke.match(/const resultPromise/g) || []).length, 1, "production smoke must send only one AI probe after readiness");


assert.equal(edge.includes("https://nodemia-yh0s.onrender.com"), false, "the retired Render origin must not be allowed to invoke Nodemia AI");
assert.match(edge, /AI_DATABASE_ERROR/);
assert.match(edge, /AI_AUTH_SERVICE_UNAVAILABLE/);
assert.match(edge, /AI_INTERNAL_ERROR/);
assert.match(supabaseConfig, /\[functions\.nodemia-ai\][\s\S]*verify_jwt = false/);

assert.doesNotMatch(edge, /Access-Control-Allow-Origin": "\*"/);
assert.match(edge, /body\?\.action === "classify_post"/);
assert.match(edge, /function classifyPostDraft/);
assert.match(edge, /new Response\(null,\s*\{\s*status:\s*204/);
assert.match(app, /body:\{\s*action:"classify_post"/);
assert.match(edge, /authorization, apikey, content-type, x-client-info, x-request-id/);
assert.match(edge, /\/auth\/v1\/user/);
assert.match(edge, /user\?\.id/);
assert.match(edge, /getServiceRoleCredential/);
assert.match(edge, /clientMessageId/);
assert.match(edge, /function prepareDirectMessage/);
assert.match(edge, /function persistDirectReply/);
assert.match(edge, /new AbortController\(\)/);
assert.match(edge, /8500/);
assert.match(edge, /AI_RATE_LIMITED/);
assert.match(edge, /AI_PROVIDER_UNAVAILABLE/);
assert.match(edge, /AI_TIMEOUT/);
assert.match(edge, /GEMINI_API_KEY/);
assert.match(edge, /GROQ_API_KEY/);
assert.match(agent, /You have no tools/);
assert.match(agent, /Never publish posts or websites/);

assert.match(proxy, /Content-Security-Policy/);
assert.match(proxy, /worker-src 'self'/);
assert.match(proxy, /connect-src 'self'/);
assert.match(proxy, /process\.env\.NEXT_PUBLIC_SUPABASE_URL \|\| process\.env\.SUPABASE_URL/);
assert.match(proxy, /configuredUrl\.origin/);
assert.match(proxy, /supabaseWebsocketOrigin/);
assert.match(proxy, /"connect-src 'self' " \+ supabaseOrigin \+ " " \+ supabaseWebsocketOrigin/);
assert.match(layout, /headers\(\)/);
assert.match(layout, /nonce=\{nonce\}/);
assert.match(layout, /RENDER_GIT_COMMIT/);
assert.match(layout, /nd-build-footer/);

assert.match(compression, /new Worker/);
assert.match(compression, /compressOnMainThread/);
assert.match(compression, /createElement\("canvas"\)/);
assert.match(compression, /2048/);
assert.match(compression, /0\.8/);
assert.match(compression, /image\/webp/);
assert.match(compression, /image\/jpeg/);
assert.match(worker, /2048/);
assert.match(worker, /quality: 0\.8/);
assert.match(worker, /image\/webp/);
assert.match(worker, /image\/jpeg/);

assert.match(picker, /accept: "image\/\*,video\/\*", multiple: true/);
assert.match(picker, /element\.multiple = config\.multiple/);
assert.match(picker, /if \(files\.length\) onFiles/);
assert.match(studio, /accept="image\/\*,video\/\*" multiple/);
assert.match(reference, /className="nr-home-create" aria-label="Create" onClick=\{\(\) => openPicker\("photos", files => onHomeMediaPicked\?\.\(files\)\)\}/);
assert.match(app, /const createMediaReview=previewMedia\.length\?/);
assert.match(app, /nd-create-selected-preview-item/);
assert.match(app, /nd-create-video-note/);
assert.match(app, /const uploadStatusList=uploadRows\.some/);
assert.match(app, /className="nd-create-upload-row"/);
assert.match(app, /retryMediaUpload\(localId\)/);
assert.match(app, /className="nd-create-upload-list"/);
assert.match(app, /Compressing… /);
assert.match(app, /Uploading… /);
assert.match(app, />Retry<\/button>/);
assert.doesNotMatch(app, /A media upload failed or was cancelled/);
assert.match(app, /config\.song\?<div className="nd-create-section"/);
assert.match(app, /if\(type!=="music"\)\{setCreateSong/);
assert.match(app, /<details className="nd-create-preview">/);
assert.match(app, /<summary>Preview<\/summary>/);
assert.match(app, /More options/);

const importStart = app.indexOf("async function importMediaFiles(");
const importEnd = app.indexOf("async function uploadCreateMediaItem(", importStart);
assert.ok(importStart >= 0 && importEnd > importStart);
const importSource = app.slice(importStart, importEnd);
assert.doesNotMatch(importSource, /reserveMediaRecord|putObject|putMediaRecord|fetch\(/);
const uploadSource = app.slice(importEnd, app.indexOf("function cancelCreateUpload(", importEnd));
const compressionIndex = uploadSource.indexOf("compressCreateImage(");
const reserveIndex = uploadSource.indexOf("reserveMediaRecord(");
assert.ok(compressionIndex >= 0 && reserveIndex > compressionIndex, "Compression must complete before storage reservation.");
assert.match(uploadSource, /putObject\(/);
assert.match(uploadSource, /requestId/);
assert.match(mediaStorage, /storageClient\.rpc\("reserve_media"/);
assert.match(mediaStorage, /functions\.invoke\("cloudflare-r2-media"/);
assert.match(mediaStorage, /invokeR2\("sign-put"/);
assert.match(mediaStorage, /invokeR2\("complete-media"/);
assert.doesNotMatch(mediaStorage, /storageClient\.storage\.from\(/);
assert.match(mediaApi, /action: "health"/);
assert.match(mediaApi, /provider: "cloudflare-r2"/);
assert.doesNotMatch(mediaApi, /requireUser|supabase-storage/);

assert.match(styles, /prefers-reduced-motion/);
assert.match(feedStyles, /data-feed-header-hidden/);
assert.match(reference, /requestAnimationFrame/);
assert.match(reference, /addEventListener\("scroll",handleScroll,\{passive:true\}\)/);
assert.match(feedStyles, /env\(safe-area-inset-top/);
assert.match(feedStyles, /prefers-reduced-motion/);

process.stdout.write("AI routing, settings, create-flow and media-compression contract smoke passed.\n");

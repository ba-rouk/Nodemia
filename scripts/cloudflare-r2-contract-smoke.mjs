import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const client = read("lib/media/client-storage.js");
const edge = read("supabase/functions/backblaze-media/index.ts");
const publicRoute = read("app/api/media/object/route.js");
const mediaRoute = read("app/api/media/route.js");
const chat = read("lib/chat-attachments.js");
const migration = read("supabase/migrations/20270102140000_cloudflare_r2_media.sql");
const audio = read("lib/audio/upload.js");

assert.match(client, /functions\.invoke\("backblaze-media"/, "browser storage must call the R2 Edge Function");
assert.match(client, /invokeR2\("sign-put"/, "uploads must use presigned R2 PUT URLs");
assert.ok(client.includes("xhr.timeout = timeoutMs"), "R2 uploads must use a size-aware timeout");
assert.ok(client.includes("R2 direct PUT failed before the browser received an HTTP response"), "transport failures must expose stage-specific browser/CORS diagnostics");
assert.ok(client.includes("R2_PUT_CORS_OR_NETWORK"), "direct PUT transport failures must carry an explicit code");
assert.ok(client.includes("await retryNetworkRequest(async () => {") && client.includes('invokeR2("sign-put", uploadHeaders)'), "each retry must obtain a fresh presigned URL");
assert.ok(client.includes("}, 3, signal);"), "R2 uploads must retry transient failures with cancellation-aware backoff");
assert.ok(client.includes("const backoff = Math.min(8000, 500 * (2 ** attempt));"), "R2 retries must use exponential backoff");
assert.match(client, /invokeR2\("complete-media"/, "media completion must be verified by the R2 backend");
assert.match(client, /\/api\/media\/object\?key=/, "public media must use stable same-origin URLs");
assert.doesNotMatch(client, /storageClient\.storage\.from\(/, "the app must not use Supabase Storage for media");
assert.doesNotMatch(client, /callMediaMutation|uploadWithTus|nodemia-chat-files/, "legacy direct Supabase Storage paths must be removed");
assert.match(client, /storageMode: "cloudflare-r2"/, "media metadata must identify R2");

assert.ok(edge.includes('signableHeaders: new Set(["content-type", "cache-control"])'), "presigned PUT signatures must cover the browser-sent Content-Type and Cache-Control headers");
assert.ok(edge.includes('headers: { "Content-Type": contentType, "Cache-Control": cacheControl }'), "the signing response must return the exact signed PUT headers");
assert.ok(edge.includes('requestChecksumCalculation: "WHEN_REQUIRED"'), "S3 requests must disable optional checksum headers for R2 compatibility");
assert.ok(edge.includes('responseChecksumValidation: "WHEN_REQUIRED"'), "S3 responses must use conditional checksum validation for R2 compatibility");
assert.match(edge, /R2_SIGN_PUT_FAILED/);
assert.match(edge, /R2_OBJECT_VERIFY_FAILED/);
assert.match(edge, /R2_METADATA_WRITE_FAILED/);
assert.match(edge, /R2_ENDPOINT_INVALID/);
assert.match(edge, /isCloudflareR2Endpoint/);
assert.match(edge, /endpointEnvName/);

assert.match(edge, /\/auth\/v1\/user/, "R2 operations must validate the caller's Supabase session");
assert.match(edge, /ownedKey\(/, "private operations must enforce owner-scoped object keys");
assert.match(edge, /sign-public-get/, "public media must have a separate public read signer");
assert.match(edge, /HeadObjectCommand/, "media completion must verify R2 objects and sizes");
assert.match(edge, /complete_media_upload/, "verified R2 uploads must update Supabase metadata");

assert.match(publicRoute, /parts\[0\] !== "media"/, "public route must reject chat object prefixes");
assert.match(publicRoute, /sign-public-get/, "public route must use the public-only signer");
assert.match(mediaRoute, /action: "health"/, "media diagnostics must test Cloudflare R2");
assert.match(mediaRoute, /R2_HEALTH_FUNCTION_UNREACHABLE/, "the Vercel media health route must preserve a distinct function transport error");
assert.match(mediaRoute, /payload\?\.code/, "the Vercel media health route must preserve the R2 stage error code");
assert.match(mediaRoute, /configurationEnvironmentVariableNames/, "the Vercel health response may report variable names but not secret values");
assert.match(edge, /endpointEnvironmentVariableName: config\.endpointEnvName/, "R2 health must expose the source variable name without returning its value");

assert.match(chat, /putChatAttachmentObject/, "chat attachment flows must remain wired");
assert.match(audio, /putObject/, "audio uploads must use the R2 object uploader");

assert.match(migration, /grant execute on function public\.complete_media_upload[\s\S]*to service_role/i, "only the R2 server may complete uploads");
assert.match(migration, /where bucket_id in \('nodemia-media','nodemia-chat-files'\)/, "legacy buckets may be removed only after an empty-object guard");
assert.match(migration, /Bucket deletion is performed through the Supabase Storage API/, "legacy buckets must be removed through the protected Storage API");
assert.doesNotMatch(migration, /delete from storage\.buckets/i, "migrations must not bypass Storage bucket deletion protections");
assert.doesNotMatch(migration, /delete from storage\.buckets[\s\S]*nodemia-sites/, "published website bucket must be retained");

console.log("Cloudflare R2 storage contract checks passed.");

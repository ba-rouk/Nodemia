import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const config = read("supabase/config.toml");
const client = read("lib/supabase/client.js");
const social = read("app/social-experience.jsx");
const proxy = read("app/api/supabase-proxy/[service]/[...path]/route.js");
const ai = read("supabase/functions/nodemia-ai/index.ts");
const r2 = read("supabase/functions/cloudflare-r2-media/index.ts");
const media = read("lib/media/client-storage.js");
const login = read("supabase/functions/username-login/index.ts");

assert.match(config, /\[functions\.nodemia-ai\]\s+verify_jwt\s*=\s*false/, "nodemia-ai must bypass the gateway JWT check and authenticate in the function");
assert.doesNotMatch(client, /functions\/v1\/nodemia-ai/, "the Supabase client must not proxy Nodemia AI through Vercel");
assert.match(social, /fetch\(new URL\("\/functions\/v1\/nodemia-ai",\s*process\.env\.NEXT_PUBLIC_SUPABASE_URL\)/, "the primary assistant must call the Supabase function directly");
assert.doesNotMatch(proxy, /functions\/v1\/nodemia-ai|service === "functions"/, "the obsolete AI forwarding route must be removed");
assert.doesNotMatch(ai, /https:\/\/nodemia-yh0s\.onrender\.com/, "stale Render-origin tabs must not call Nodemia AI");
assert.match(ai, /AI_DATABASE_ERROR/, "database failures must have their own error code");
assert.match(ai, /databaseStages\.has\(stage\)/, "database failure mapping must be stage-aware");
assert.match(r2, /requestChecksumCalculation:\s*"WHEN_REQUIRED"/, "R2 requests must negotiate checksums only when required");
assert.match(r2, /responseChecksumValidation:\s*"WHEN_REQUIRED"/, "R2 response checksum validation must be conditional");
assert.match(r2, /isCloudflareR2Endpoint\(config\.endpoint\)/, "the R2 endpoint must be validated without exposing its value");
assert.match(r2, /environmentVariableName:\s*config.endpointEnvName/, "R2 health diagnostics must report the configured endpoint variable name only");
assert.match(media, /R2_SIGN_REQUEST_FAILED/, "R2 signing failures must be distinguished");
assert.match(media, /R2_NETWORK_ERROR/, "browser PUT transport failures must be distinguished");
assert.match(r2, /R2_METADATA_WRITE_FAILED/, "R2 metadata completion failures must be distinguished");
assert.match(login, /p_max_attempts:\s*20,\s*p_window_seconds:\s*900/, "username login must allow 20 attempts per 15-minute window");

console.log("Production AI routing, auth, and R2 contract checks passed.");

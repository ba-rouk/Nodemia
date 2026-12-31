import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AiInputError, MAX_AI_MESSAGES, SYSTEM_INSTRUCTIONS, extractAiResponseText, normalizeAiMessages } from "../lib/ai/agent.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const route = read("app/api/ai/route.js");
const app = read("app/social-experience.jsx");
const env = read(".env.example");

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
assert.match(route, /jsonBody\(request, 24 \* 1024\)/);
assert.match(route, /OPENAI_API_KEY/);
assert.match(route, /api\.openai\.com\/v1\/responses/);
assert.match(route, /store: false/);
assert.match(route, /max_output_tokens: 900/);
assert.match(route, /Cache-Control": "no-store"/);
assert.doesNotMatch(app, /OPENAI_API_KEY/);
assert.match(app, /fetch\("\/api\/ai"/);
assert.match(env, /^OPENAI_API_KEY=/m);
assert.match(env, /^OPENAI_MODEL=/m);
process.stdout.write("AI agent contract smoke passed: 23 checks.\n");

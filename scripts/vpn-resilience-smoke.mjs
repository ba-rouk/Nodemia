import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseURL = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const origin = new URL(baseURL).origin;
const projectURL = "https://build-check.supabase.co";
const storageURL = "https://build-check.storage.supabase.co";
const projectRef = "build-check";
const userId = "00000000-0000-4000-8000-000000000001";
const publishableKey = "build-check-publishable-key";
const now = Math.floor(Date.now() / 1000);
const b64url = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = [
  b64url({ alg: "HS256", typ: "JWT" }),
  b64url({
    sub: userId,
    aud: "authenticated",
    role: "authenticated",
    exp: now + 3600,
    iat: now,
    iss: projectURL + "/auth/v1"
  }),
  "vpn-smoke-signature"
].join(".");
const session = {
  access_token: token,
  refresh_token: "vpn-smoke-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: now + 3600,
  user: {
    id: userId,
    aud: "authenticated",
    role: "authenticated",
    email: "vpn-smoke@nodemia.invalid",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { username: "vpntester", full_name: "VPN Tester" },
    created_at: new Date().toISOString()
  }
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  serviceWorkers: "block"
});
await context.addInitScript(({ savedSession }) => {
  localStorage.setItem("sb-build-check-auth-token", JSON.stringify(savedSession));
  localStorage.setItem("nodemia.shell", "mobile");
  localStorage.setItem("nodemia.theme", "dark");
}, { savedSession: session });

const failures = [];
const aiMessageAttempts = [];
const authIpChecks = [];
const storageStandardAttempts = [];
const storageDeletes = [];
const tusSessions = new Map();
let dropNextAiMessage = false;
let dropNextStandardUpload = false;
let dropSecondTusPatch = false;
let firstTusPatchResolve;
const firstTusPatch = new Promise(resolve => { firstTusPatchResolve = resolve; });
let tusCreateCount = 0;
let tusPatchCount = 0;
let tusResumeHeadCount = 0;
let tusUploadId = "";
let tusTotalBytes = 0;
let tusInitialOffset = 0;

function corsHeaders(request, expose = "") {
  const requestOrigin = request.headers().origin || origin;
  return {
    "access-control-allow-origin": requestOrigin,
    "access-control-allow-methods": "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-request-id, x-upsert, x-forwarded-for, tus-resumable, upload-length, upload-metadata, upload-offset, cache-control",
    "access-control-expose-headers": expose || "x-request-id, location, tus-resumable, upload-offset, upload-length, upload-metadata",
    "access-control-max-age": "86400",
    "vary": "Origin"
  };
}

async function json(route, request, payload, status = 200, expose = "") {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: corsHeaders(request, expose),
    body: JSON.stringify(payload)
  });
}

await context.route("**/api/health", async route => {
  await json(route, route.request(), {
    ok: true,
    buildCommit: "vpn-smoke-commit",
    flags: { createFlow: true, audio: false, publishSite: false, calls: false }
  });
});

await context.route("**/api/profiles**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.pathname.endsWith("/content")) {
    await json(route, request, request.method() === "GET"
      ? { posts: [], products: [] }
      : { ok: true, posts: 0, products: 0 });
    return;
  }
  await json(route, request, { profiles: [], profile: null });
});

await context.route("**/auth/v1/**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: corsHeaders(request) });
    return;
  }
  if (url.pathname.endsWith("/health")) {
    await json(route, request, { status: "ok" });
    return;
  }
  if (url.pathname.endsWith("/user")) {
    const forwarded = request.headers()["x-forwarded-for"] || "";
    if (forwarded) authIpChecks.push(forwarded);
    await json(route, request, {
      id: userId,
      aud: "authenticated",
      role: "authenticated",
      email: "vpn-smoke@nodemia.invalid",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: { username: "vpntester", full_name: "VPN Tester" },
      created_at: new Date().toISOString()
    });
    return;
  }
  await json(route, request, {});
});

await context.route("**/rest/v1/**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.pathname.endsWith("/profiles")) {
    await json(route, request, [{ id: userId }]);
    return;
  }
  if (request.method === "OPTIONS") {
    await route.fulfill({ status: 204, headers: corsHeaders(request) });
    return;
  }
  await json(route, request, []);
});

await context.route("**/functions/v1/nodemia-ai", async route => {
  const request = route.request();
  if (request.method() === "OPTIONS") {
    await route.fulfill({
      status: 204,
      headers: corsHeaders(request, "x-request-id")
    });
    return;
  }

  let body = {};
  try { body = request.postDataJSON() || {}; } catch {}
  if (body.action === "health") {
    await json(route, request, {
      ready: true,
      requestedProvider: body.provider || "groq",
      providers: {
        groq: { configured: true, reachable: true, modelAvailable: true },
        gemini: { configured: true, reachable: true, modelAvailable: true },
        geminiFallback: { configured: false, reachable: false, modelAvailable: false }
      }
    });
    return;
  }
  if (body.action === "history") {
    await json(route, request, { conversations: [], messages: [] });
    return;
  }

  const messageId = String(body.clientMessageId || "");
  if (messageId) {
    aiMessageAttempts.push({
      messageId,
      requestId: request.headers()["x-request-id"] || "",
      prompt: String(body.messages?.at(-1)?.content || "")
    });
  }
  if (dropNextAiMessage && messageId) {
    dropNextAiMessage = false;
    await new Promise(resolve => setTimeout(resolve, 700));
    await route.abort("failed");
    return;
  }
  await json(route, request, {
    reply: "VPN retry success.",
    conversationId: "00000000-0000-4000-8000-000000000099",
    assistantMessage: {
      id: "00000000-0000-4000-8000-000000000098",
      role: "assistant",
      content: "VPN retry success.",
      created_at: new Date().toISOString()
    }
  }, 200, "x-request-id");
});

await context.route("**/storage/v1/object/**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  const key = decodeURIComponent(url.pathname.split("/").slice(5).join("/"));
  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: corsHeaders(request) });
    return;
  }
  if (url.pathname.endsWith("/object/remove") && request.method() === "POST") {
    let payload = {};
    try { payload = request.postDataJSON() || {}; } catch {}
    const prefixes = Array.isArray(payload.prefixes) ? payload.prefixes.map(String) : [];
    for (const prefix of prefixes) storageDeletes.push({ url: request.url(), key: prefix });
    await json(route, request, { message: "Successfully deleted" });
    return;
  }
  if (request.method() === "DELETE") {
    storageDeletes.push({ url: request.url(), key });
    await json(route, request, { message: "Successfully deleted" });
    return;
  }
  if (request.method() === "POST" || request.method() === "PUT") {
    const headers = request.headers();
    const requestId = headers["x-request-id"] || "";
    const bodyBytes = request.postDataBuffer()?.byteLength || 0;
    if (key.includes("vpn-standard-resume")) {
      storageStandardAttempts.push({ url: request.url(), key, requestId, bodyBytes });
      if (dropNextStandardUpload) {
        dropNextStandardUpload = false;
        await new Promise(resolve => setTimeout(resolve, 250));
        await route.abort("failed");
        return;
      }
    }
    await json(route, request, { Key: "nodemia-media/" + key });
    return;
  }
  await route.fulfill({ status: 405, headers: corsHeaders(request), body: "Method not allowed" });
});

await context.route("**/storage/v1/upload/resumable**", async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: corsHeaders(request) });
    return;
  }
  if (request.method() === "POST") {
    tusCreateCount += 1;
    if (!tusUploadId) {
      tusUploadId = "vpn-resume-session";
      const initialBytes = request.postDataBuffer()?.byteLength || 0;
      tusInitialOffset = initialBytes;
      tusTotalBytes = Number(request.headers()["upload-length"] || initialBytes);
      tusSessions.set(tusUploadId, { offset: initialBytes, length: tusTotalBytes });
    }
    const state = tusSessions.get(tusUploadId);
    await route.fulfill({
      status: 201,
      headers: {
        ...corsHeaders(request),
        "location": storageURL + "/storage/v1/upload/resumable/" + tusUploadId,
        "tus-resumable": "1.0.0",
        "upload-offset": String(state.offset),
        "upload-length": String(state.length),
        "cache-control": "no-store"
      },
      body: ""
    });
    return;
  }
  if (url.pathname.endsWith("/" + tusUploadId) && request.method() === "HEAD") {
    tusResumeHeadCount += 1;
    const state = tusSessions.get(tusUploadId);
    await route.fulfill({
      status: 200,
      headers: {
        ...corsHeaders(request),
        "tus-resumable": "1.0.0",
        "upload-offset": String(state.offset),
        "upload-length": String(state.length),
        "cache-control": "no-store"
      },
      body: ""
    });
    return;
  }
  if (url.pathname.endsWith("/" + tusUploadId) && request.method() === "PATCH") {
    tusPatchCount += 1;
    const state = tusSessions.get(tusUploadId);
    if (dropSecondTusPatch && tusPatchCount === (tusInitialOffset > 0 ? 1 : 2)) {
      dropSecondTusPatch = false;
      await route.abort("failed");
      firstTusPatchResolve();
      return;
    }
    const requestOffset = Number(request.headers()["upload-offset"] || 0);
    assert.equal(requestOffset, state.offset, "TUS must resume at the last acknowledged offset.");
    const bytes = request.postDataBuffer()?.byteLength || 0;
    state.offset += bytes;
    await route.fulfill({
      status: 204,
      headers: {
        ...corsHeaders(request),
        "tus-resumable": "1.0.0",
        "upload-offset": String(state.offset),
        "cache-control": "no-store"
      },
      body: ""
    });
    return;
  }
  await route.fulfill({ status: 404, headers: corsHeaders(request), body: "Unknown TUS resource" });
});

const page = await context.newPage();
page.on("pageerror", error => failures.push("pageerror: " + (error.stack || error.message)));
page.on("console", message => {
  if (message.type() === "error") failures.push("console: " + message.text());
});

async function sendAssistantMessage(prompt) {
  const input = page.getByRole("textbox", { name: "Ask nodemia AI" });
  await input.fill(prompt);
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText("Thinking…", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await page.getByText("VPN retry success.", { exact: true }).last().waitFor({ state: "visible", timeout: 12000 });
}

try {
  await page.goto(baseURL + "/assistant", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-assistant-page-header", { timeout: 15000 });

  // Apply Chrome DevTools-style Slow 3G conditions while the direct AI request is tested.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 50 * 1024,
    connectionType: "cellular3g"
  });

  dropNextAiMessage = true;
  await sendAssistantMessage("Reply after a dropped VPN connection.");
  const retryAttempts = aiMessageAttempts.filter(item => item.prompt === "Reply after a dropped VPN connection.");
  assert.equal(retryAttempts.length, 2, "The interrupted AI message must be retried exactly once.");
  assert.equal(retryAttempts[0].messageId, retryAttempts[1].messageId, "AI retry must reuse clientMessageId.");
  assert.equal(retryAttempts[0].requestId, retryAttempts[1].requestId, "AI retry must reuse request ID.");
  assert.equal(await page.locator(".nd-assistant-page-message.is-user").filter({ hasText: "Reply after a dropped VPN connection." }).count(), 1);
  assert.equal(await page.locator(".nd-assistant-page-message.is-assistant").filter({ hasText: "VPN retry success." }).count(), 1);
  console.log("PASS AI dropped request retried once with one user message, one reply and stable IDs.");

  // Exercise browser offline -> online recovery without a second user submission.
  await page.getByRole("button", { name: "New chat" }).click();
  await cdp.send("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
    connectionType: "none"
  });
  const offlineSend = sendAssistantMessage("Resume this message after going online.");
  await page.getByText("Thinking…", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await new Promise(resolve => setTimeout(resolve, 700));
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 50 * 1024,
    connectionType: "cellular3g"
  });
  await offlineSend;
  assert.equal(await page.locator(".nd-assistant-page-message.is-user").filter({ hasText: "Resume this message after going online." }).count(), 1);
  assert.equal(await page.locator(".nd-assistant-page-message.is-assistant").filter({ hasText: "VPN retry success." }).count(), 1);
  console.log("PASS offline -> online recovered the in-flight AI message.");

  // Change the simulated forwarded address without changing the persisted auth session.
  const sessionBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("sb-build-check-auth-token") || "null")?.access_token || "");
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "198.51.100.18" });
  const firstAuth = await page.evaluate(async ({ projectURL, publishableKey }) => {
    const response = await fetch(projectURL + "/auth/v1/user", {
      headers: {
        apikey: publishableKey,
        authorization: "Bearer " + JSON.parse(localStorage.getItem("sb-build-check-auth-token")).access_token
      }
    });
    return { status: response.status, user: await response.json() };
  }, { projectURL, publishableKey });
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.49" });
  const secondAuth = await page.evaluate(async ({ projectURL, publishableKey }) => {
    const response = await fetch(projectURL + "/auth/v1/user", {
      headers: {
        apikey: publishableKey,
        authorization: "Bearer " + JSON.parse(localStorage.getItem("sb-build-check-auth-token")).access_token
      }
    });
    return { status: response.status, user: await response.json() };
  }, { projectURL, publishableKey });
  const sessionAfter = await page.evaluate(() => JSON.parse(localStorage.getItem("sb-build-check-auth-token") || "null")?.access_token || "");
  assert.equal(firstAuth.status, 200);
  assert.equal(secondAuth.status, 200);
  assert.equal(firstAuth.user.id, userId);
  assert.equal(secondAuth.user.id, userId);
  assert.equal(sessionAfter, sessionBefore, "Changing the simulated IP header must not clear or replace the session.");
  assert.deepEqual(authIpChecks.slice(-2), ["198.51.100.18", "203.0.113.49"]);
  console.log("PASS simulated forwarded-IP change did not invalidate the same browser session.");

  // Diagnostics are run in this browser, with mocked service responses but real UI and request paths.
  await page.goto(baseURL + "/diagnostics", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-diagnostics-page", { timeout: 12000 });
  await page.getByRole("button", { name: "Run checks" }).click();
  await page.waitForFunction(() => {
    const run = document.querySelector(".nd-diagnostics-run");
    return document.querySelectorAll(".nd-diagnostics-row").length >= 8 && run && !run.disabled;
  }, { timeout: 20000 });
  const diagnosticsRows = await page.locator(".nd-diagnostics-row").evaluateAll(nodes => nodes.map(node => ({
    text: node.innerText,
    passed: !!node.querySelector(".nd-diagnostics-status.is-pass")
  })));
  assert.equal(diagnosticsRows.length, 8, "Diagnostics should show all eight results.");
  assert.ok(diagnosticsRows.every(row => row.passed), "Headless diagnostics checks should all pass: " + JSON.stringify(diagnosticsRows));
  assert.ok(storageDeletes.some(item => item.key.includes("/diagnostics/") && item.key.endsWith(".png")), "The diagnostics test object must be deleted.");
  await page.getByRole("button", { name: "Copy report" }).click();
  await page.getByText("Copied", { exact: true }).waitFor({ state: "visible", timeout: 3000 });
  console.log("VPN_DIAGNOSTICS_HEADLESS " + JSON.stringify({
    generatedAt: new Date().toISOString(),
    rows: diagnosticsRows.map(row => row.text),
    buildCommit: "vpn-smoke-commit",
    authUser: userId,
    containsSecrets: false
  }));

  // Restore a faster profile for the 5 MiB upload. Simulate a lost response, then
  // prove the same object key and request ID are safely retried to completion.
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 100,
    downloadThroughput: 20 * 1024 * 1024,
    uploadThroughput: 20 * 1024 * 1024,
    connectionType: "wifi"
  });
  dropNextStandardUpload = true;
  await page.getByRole("button", { name: "Run 5 MiB standard upload" }).click();
  await page.getByText(/5 MiB standard upload completed after network retry/, { exact: false }).waitFor({ state: "visible", timeout: 20000 });
  assert.equal(storageStandardAttempts.length, 2, "The standard upload must be retried exactly once after the injected drop.");
  assert.equal(storageStandardAttempts[0].url, storageStandardAttempts[1].url, "Standard upload retry must use the same object key.");
  assert.equal(storageStandardAttempts[0].requestId, storageStandardAttempts[1].requestId, "Standard upload retry must reuse request ID.");
  assert.equal(storageStandardAttempts[0].bodyBytes, 5 * 1024 * 1024);
  assert.equal(storageStandardAttempts[1].bodyBytes, 5 * 1024 * 1024);
  assert.ok(storageDeletes.some(item => item.key.includes("vpn-standard-resume")), "The 5 MiB test object must be deleted.");
  console.log("PASS 5 MiB standard upload retried the same owned object after a dropped response.");

  // Start a 7 MiB TUS upload, fail its first chunk request, reload the whole page,
  // then let the diagnostics page resume the previously-created upload URL.
  dropSecondTusPatch = true;
  await page.getByRole("button", { name: "Start 7 MiB TUS resume test" }).click();
  await Promise.race([
    firstTusPatch,
    page.waitForFunction(() => (document.querySelector(".nd-diagnostics-stress small")?.textContent || "").startsWith("Failed:"), { timeout: 15000 })
      .then(() => { throw new Error("TUS failed before reaching the injected chunk drop."); })
  ]);
  assert.equal(tusCreateCount, 1, "The TUS test must create only one upload session before reload.");
  const acknowledgedOffset = tusSessions.get(tusUploadId)?.offset || 0;
  assert.ok(acknowledgedOffset > 0 && acknowledgedOffset < tusTotalBytes, "The TUS session should have acknowledged the first chunk.");
  await page.goto(baseURL + "/diagnostics?vpnTusResume=1", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.querySelector(".nd-diagnostics-stress small")?.textContent || "").includes("7 MiB TUS upload resumed/completed"), { timeout: 25000 });
  assert.equal(tusCreateCount, 1, "A full page reload must resume the previous TUS session instead of creating a second one.");
  assert.ok(tusResumeHeadCount >= 1, "The resumed TUS upload must query the server's last acknowledged offset.");
  assert.equal(tusSessions.get(tusUploadId)?.offset, tusTotalBytes, "The resumed TUS upload must finish at the total byte count.");
  assert.ok(tusPatchCount >= 2, "The TUS upload should retry its dropped chunk after reload.");
  assert.ok(storageDeletes.some(item => item.key.includes("vpn-tus-resume")), "The resumed TUS test object must be deleted.");
  console.log("PASS TUS resumed from the last acknowledged 6 MiB chunk after a full page reload.");

  if (failures.length) throw new Error("Browser errors: " + failures.join(" | "));
  console.log(JSON.stringify({
    passed: true,
    slow3g: true,
    aiDropRetry: true,
    offlineOnlineRecovery: true,
    simulatedIpChange: true,
    diagnostics: true,
    standard5MiBRetry: true,
    tusResumeAfterReload: true
  }));
} finally {
  await context.close();
  await browser.close();
}

import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "https://nodemia.vercel.app";
const supabaseUrl = "https://kyiurasswfqwiorhvbwi.supabase.co";
const functionUrl = supabaseUrl + "/functions/v1/nodemia-ai";
const publishableKey = "sb_publishable_y4Jy9lCmCbD196rIfUc2yw_2aU9pe22";
const requiredHeaders = ["authorization", "apikey", "content-type", "x-client-info", "x-request-id"];

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const browserErrors = [];
  page.on("console", message => {
    if (message.type() === "error") browserErrors.push("console: " + message.text());
  });
  page.on("requestfailed", request => {
    browserErrors.push("requestfailed: " + request.url() + " " + (request.failure()?.errorText || "unknown"));
  });

  const documentResponse = await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
  assert.ok(documentResponse?.ok(), "Vercel production page did not load.");
  const csp = documentResponse.headers()["content-security-policy"] || "";
  const bundle = await page.evaluate(async ({ expectedUrl, expectedKey }) => {
    const urls = [...new Set([
      ...[...document.scripts].map(script => script.src),
      ...performance.getEntriesByType("resource").filter(entry => entry.initiatorType === "script").map(entry => entry.name)
    ].filter(url => url && url.startsWith(location.origin)))].slice(0, 40);
    const sources = await Promise.all(urls.map(async url => {
      try {
        const response = await fetch(url, { cache: "no-store" });
        return response.ok ? await response.text() : "";
      } catch {
        return "";
      }
    }));
    const all = sources.join("\\n") + document.documentElement.innerHTML;
    return {
      scriptCount: urls.length,
      hasSupabaseUrl: all.includes(expectedUrl),
      hasPublishableKey: all.includes(expectedKey)
    };
  }, { expectedUrl: supabaseUrl, expectedKey: publishableKey });

  const cspReady = csp.includes("connect-src 'self'") &&
    csp.includes(supabaseUrl) &&
    csp.includes("wss://kyiurasswfqwiorhvbwi.supabase.co") &&
    csp.includes("worker-src 'self'");
  assert.ok(cspReady, "Vercel CSP does not allow the Supabase function connection.");
  assert.ok(bundle.hasSupabaseUrl && bundle.hasPublishableKey, "Vercel bundle is missing the expected Supabase URL or publishable key.");

  const requestId = "prod-ai-smoke-" + Date.now();
  const preflightPromise = page.waitForResponse(
    response => response.url() === functionUrl && response.request().method() === "OPTIONS",
    { timeout: 20000 }
  );
  const postResponsePromise = page.waitForResponse(
    response => response.url() === functionUrl && response.request().method() === "POST",
    { timeout: 20000 }
  );
  const postPromise = page.evaluate(async ({ functionUrl, publishableKey, requestId }) => {
    try {
      const response = await fetch(functionUrl, {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: {
          Authorization: "Bearer invalid-production-smoke-token",
          apikey: publishableKey,
          "Content-Type": "application/json",
          "X-Client-Info": "nodemia-production-ai-smoke",
          "X-Request-Id": requestId
        },
        body: JSON.stringify({ action: "health", provider: "groq" })
      });
      const body = await response.json().catch(() => ({}));
      return { status: response.status, body };
    } catch (error) {
      return { fetchError: String(error?.name || "Error") + ": " + String(error?.message || error) };
    }
  }, { functionUrl, publishableKey, requestId });

  const [preflightResponse, postResponse, result] = await Promise.all([
    preflightPromise, postResponsePromise, postPromise
  ]);
  const preflightHeaders = await preflightResponse.allHeaders();
  const postHeaders = await postResponse.allHeaders();
  const allowedHeaders = String(preflightHeaders["access-control-allow-headers"] || "")
    .toLowerCase().split(",").map(value => value.trim());

  assert.equal(preflightResponse.status(), 204, "The function must answer preflight with 204.");
  assert.equal(preflightHeaders["access-control-allow-origin"], origin, "Preflight did not allow the exact Vercel production origin.");
  for (const header of requiredHeaders) assert.ok(allowedHeaders.includes(header), "Preflight is missing allowed header: " + header);
  assert.ok(String(preflightHeaders["access-control-allow-methods"] || "").toUpperCase().includes("POST"), "Preflight does not allow POST.");
  assert.ok(!result.fetchError, "Vercel production POST failed in the browser: " + result.fetchError);
  assert.equal(result.status, 401, "The function itself must reject the invalid test JWT.");
  assert.equal(result.body?.code, "AI_SESSION_EXPIRED", "The 401 must be the function's own auth response, not a gateway JWT rejection.");
  assert.equal(postHeaders["access-control-allow-origin"], origin, "POST response did not allow the exact Vercel production origin.");

  process.stdout.write(JSON.stringify({
    passed: true, origin, cspReady, clientBundle: bundle,
    preflightStatus: preflightResponse.status(), postStatus: result.status,
    responseCode: result.body.code, allowedHeaders, requestId,
    note: "The invalid token must reach nodemia-ai and be rejected by its own authentication check. This verifies gateway bypass and Vercel-origin CORS, not an authenticated AI reply."
  }) + "\\n");
} catch (error) {
  error.browserErrors = browserErrors.slice(-12);
  throw error;
} finally {
  await browser.close();
}

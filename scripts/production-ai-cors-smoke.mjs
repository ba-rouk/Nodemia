import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "https://nodemia.vercel.app";
const supabaseUrl = "https://kyiurasswfqwiorhvbwi.supabase.co";
const functionUrl = supabaseUrl + "/functions/v1/nodemia-ai";
const publishableKey = "sb_publishable_y4Jy9lCmCbD196rIfUc2yw_2aU9pe22";
const requiredHeaders = ["authorization", "apikey", "content-type", "x-client-info", "x-request-id"];
const deadline = Date.now() + 10 * 60 * 1000;

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  // Wait for Vercel's production alias to expose the new build. No AI POST is
  // sent during readiness checks; once ready, the function is probed exactly once.
  let cspReady = false;
  let bundle = null;
  while (Date.now() < deadline) {
    const documentResponse = await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
    const csp = await documentResponse?.headers()["content-security-policy"] || "";
    bundle = await page.evaluate(async ({ expectedUrl, expectedKey }) => {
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
      const all = sources.join("\n") + document.documentElement.innerHTML;
      return {
        scriptCount: urls.length,
        hasSupabaseUrl: all.includes(expectedUrl),
        hasPublishableKey: all.includes(expectedKey),
        hasDirectAi: all.includes("/functions/v1/nodemia-ai"),
        hasProxyAi: all.includes("/api/supabase-proxy/functions/functions/v1/nodemia-ai")
      };
    }, { expectedUrl: supabaseUrl, expectedKey: publishableKey });

    cspReady = csp.includes("connect-src 'self'") &&
      csp.includes(supabaseUrl) &&
      csp.includes("wss://kyiurasswfqwiorhvbwi.supabase.co") &&
      csp.includes("worker-src 'self'");
    if (cspReady && bundle.hasSupabaseUrl && bundle.hasPublishableKey) break;
    await page.waitForTimeout(15000);
  }

  assert.ok(cspReady, "Vercel production CSP must allow the Supabase project");
  assert.ok(bundle?.hasSupabaseUrl, "Vercel production bundle must target the Nodemia Supabase project");
  assert.ok(bundle?.hasPublishableKey, "Vercel production bundle must contain the publishable client key");
  assert.ok(bundle?.hasDirectAi, "Vercel production bundle must call nodemia-ai directly on Supabase");
  assert.equal(bundle?.hasProxyAi, false, "Vercel production bundle must not route AI through the old server proxy");

  const requestId = "production-ai-auth-" + Date.now();
  const preflightPromise = page.waitForResponse(
    response => response.url() === functionUrl && response.request().method() === "OPTIONS",
    { timeout: 20000 }
  );
  const postResponsePromise = page.waitForResponse(
    response => response.url() === functionUrl && response.request().method() === "POST",
    { timeout: 20000 }
  );
  const resultPromise = page.evaluate(async ({ functionUrl, publishableKey, requestId }) => {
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
      return { status: response.status, body: await response.json().catch(() => ({})) };
    } catch (error) {
      return { fetchError: String(error?.name || "Error") + ": " + String(error?.message || error) };
    }
  }, { functionUrl, publishableKey, requestId });

  const [preflight, post, result] = await Promise.all([preflightPromise, postResponsePromise, resultPromise]);
  const preflightHeaders = await preflight.allHeaders();
  const postHeaders = await post.allHeaders();
  const allowedHeaders = String(preflightHeaders["access-control-allow-headers"] || "")
    .toLowerCase().split(",").map(value => value.trim());

  assert.equal(preflight.status(), 204, "Vercel-origin function preflight must return 204");
  assert.equal(preflightHeaders["access-control-allow-origin"], origin, "Preflight must allow the exact Vercel production origin");
  for (const header of requiredHeaders) assert.ok(allowedHeaders.includes(header), "Preflight is missing allowed header: " + header);
  assert.ok(String(preflightHeaders["access-control-allow-methods"] || "").toUpperCase().includes("POST"), "Preflight must allow POST");
  assert.ok(!result.fetchError, "The Vercel-origin POST must reach the Supabase function: " + result.fetchError);
  assert.equal(result.status, 401, "The function must reject the deliberately invalid user token");
  assert.equal(result.body?.code, "AI_SESSION_EXPIRED", "The 401 must come from nodemia-ai's own auth handler, not the Supabase gateway");
  assert.equal(postHeaders["access-control-allow-origin"], origin, "The function's POST response must allow the exact Vercel production origin");

  process.stdout.write(JSON.stringify({
    passed: true,
    origin,
    cspReady,
    clientBundle: bundle,
    preflightStatus: preflight.status(),
    postStatus: result.status,
    functionErrorCode: result.body.code,
    allowedHeaders,
    requestId,
    note: "The invalid JWT is intentional. AI_SESSION_EXPIRED proves the request passed the gateway and entered the function's own authentication handler. This smoke does not prove an authenticated AI-provider reply."
  }) + "\n");
} finally {
  await browser.close();
}

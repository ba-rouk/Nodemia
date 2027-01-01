import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "https://nodemia-yh0s.onrender.com";
const supabaseUrl = "https://kyiurasswfqwiorhvbwi.supabase.co";
const functionUrl = supabaseUrl + "/functions/v1/nodemia-ai";
// Supabase publishable key: public client credential, not a secret.
const publishableKey = "sb_publishable_y4Jy9lCmCbD196rIfUc2yw_2aU9pe22";
const requiredHeaders = ["authorization", "apikey", "content-type", "x-client-info", "x-request-id"];
const deadline = Date.now() + 10 * 60 * 1000;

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

  let lastResult = null;
  let passed = false;
  while (Date.now() < deadline) {
    try {
      const documentResponse = await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
      const csp = await documentResponse?.headers()["content-security-policy"] || "";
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
      if (!cspReady || !bundle.hasSupabaseUrl || !bundle.hasPublishableKey) {
        lastResult = { cspReady, csp, bundle };
        await page.waitForTimeout(15000);
        continue;
      }

      const requestId = "prod-cors-smoke-" + Date.now();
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
              "X-Client-Info": "nodemia-production-cors-smoke",
              "X-Request-Id": requestId
            },
            body: JSON.stringify({ action: "health", provider: "groq" })
          });
          return { status: response.status, body: (await response.text()).slice(0, 300) };
        } catch (error) {
          return { fetchError: String(error?.name || "Error") + ": " + String(error?.message || error) };
        }
      }, { functionUrl, publishableKey, requestId });

      const [preflightResponse, postResponse, result] = await Promise.all([
        preflightPromise,
        postResponsePromise,
        postPromise
      ]);
      const preflightHeaders = await preflightResponse.allHeaders();
      const postHeaders = await postResponse.allHeaders();
      const allowedHeaders = String(preflightHeaders["access-control-allow-headers"] || "")
        .toLowerCase().split(",").map(value => value.trim());

      assert.equal(preflightResponse.status(), 204, "New function version must answer preflight with 204.");
      assert.equal(preflightHeaders["access-control-allow-origin"], origin, "Preflight did not allow the exact production origin.");
      for (const header of requiredHeaders) {
        assert.ok(allowedHeaders.includes(header), "Preflight is missing allowed header: " + header);
      }
      assert.ok(String(preflightHeaders["access-control-allow-methods"] || "").toUpperCase().includes("POST"), "Preflight does not allow POST.");
      assert.ok(!result.fetchError, "Production-origin POST failed in the browser: " + result.fetchError);
      assert.equal(result.status, 401, "Invalid test JWT should be rejected with 401 after the browser POST reaches the protected endpoint.");
      assert.equal(postHeaders["access-control-allow-origin"], origin, "POST response did not allow the exact production origin.");

      process.stdout.write(JSON.stringify({
        passed: true,
        origin,
        cspReady,
        clientBundle: bundle,
        preflightStatus: preflightResponse.status(),
        postStatus: result.status,
        allowedHeaders,
        requestId,
        note: "The POST intentionally uses an invalid JWT. This verifies the deployed production CSP, client Supabase URL/key, CORS preflight and protected POST reachability; it does not prove an authenticated AI reply."
      }) + "\\n");
      passed = true;
      break;
    } catch (error) {
      lastResult = { error: String(error?.stack || error), browserErrors: browserErrors.slice(-12) };
      await page.waitForTimeout(15000);
    }
  }

  if (!passed) {
    throw new Error("Production smoke did not observe the deployed AI CORS/client configuration within 10 minutes: " + JSON.stringify(lastResult));
  }
} finally {
  await browser.close();
}

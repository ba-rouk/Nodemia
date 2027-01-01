import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "https://nodemia-yh0s.onrender.com";
const functionUrl = "https://kyiurasswfqwiorhvbwi.supabase.co/functions/v1/nodemia-ai";
// Supabase publishable key: public client credential, not a secret.
const publishableKey = "sb_publishable_y4Jy9lCmCbD196rIfUc2yw_2aU9pe22";
const requestId = "prod-cors-smoke-" + Date.now();
const requiredHeaders = ["authorization", "apikey", "content-type", "x-client-info", "x-request-id"];

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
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
      return {
        status: response.status,
        body: (await response.text()).slice(0, 300)
      };
    } catch (error) {
      return { fetchError: String(error?.name || "Error") + ": " + String(error?.message || error) };
    }
  }, { functionUrl, publishableKey, requestId });
  const [preflightResponse, postResponse, result] = await Promise.all([preflightPromise, postResponsePromise, postPromise]);
  const preflight = { status: preflightResponse.status(), headers: await preflightResponse.allHeaders() };
  const postHeaders = await postResponse.allHeaders();

  assert.ok(preflight, "Browser did not issue an OPTIONS preflight to nodemia-ai.");
  assert.ok([200, 204].includes(preflight.status), "Unexpected preflight status: " + preflight.status);
  assert.equal(preflight.headers["access-control-allow-origin"], origin, "Preflight did not allow the exact production origin.");
  const allowedHeaders = String(preflight.headers["access-control-allow-headers"] || "").toLowerCase().split(",").map(value => value.trim());
  for (const header of requiredHeaders) assert.ok(allowedHeaders.includes(header), "Preflight is missing allowed header: " + header);
  assert.ok(String(preflight.headers["access-control-allow-methods"] || "").toUpperCase().includes("POST"), "Preflight does not allow POST.");
  assert.ok(!result.fetchError, "Production-origin POST failed in the browser: " + result.fetchError);
  assert.equal(result.status, 401, "Invalid test JWT should be rejected with 401 after the browser POST reaches the protected function endpoint.");
  assert.equal(postHeaders["access-control-allow-origin"], origin, "POST response did not allow the exact production origin.");

  process.stdout.write(JSON.stringify({
    passed: true,
    origin,
    preflightStatus: preflight.status,
    postStatus: result.status,
    allowedHeaders,
    requestId,
    note: "The POST intentionally uses an invalid JWT; this verifies browser CORS and endpoint reachability, not an authenticated AI reply."
  }) + "\\n");
} finally {
  await browser.close();
}

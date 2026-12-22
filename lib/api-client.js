export const APP_VERSION = "1.1.0";

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_RETRIES = 3;
const subscribers = new Set();
const warnedMissing = new Set();
let state = { status: "idle", endpoint: "", updatedAt: 0 };

function publish(next) {
  state = { ...state, ...next, updatedAt: Date.now() };
  subscribers.forEach((listener) => { try { listener(state); } catch (error) { console.warn("API listener failed.", error); } });
}
export function getApiState() { return state; }
export function subscribeApiState(listener) { subscribers.add(listener); return () => subscribers.delete(listener); }

function apiError(message, code = "NETWORK_ERROR", status = 0, endpoint = "") {
  const error = new Error(message || "The request could not be completed.");
  error.name = "ApiError";
  error.code = code;
  error.status = status;
  error.endpoint = endpoint;
  return error;
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(method, endpoint, options = {}) {
  const path = String(endpoint || "");
  if (!path.startsWith("/api/") || path.startsWith("//")) throw apiError("Use a relative /api/ endpoint.", "INVALID_ENDPOINT", 0, path);
  const retryable = ["GET", "HEAD"].includes(method) || Boolean(options.idempotencyKey);
  const retries = retryable ? Math.min(MAX_RETRIES, Number.isInteger(options.retries) ? options.retries : MAX_RETRIES) : 0;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
    const headers = new Headers(options.headers || {});
    if (options.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", String(options.idempotencyKey));
    try {
      publish({ status: "checking", endpoint: path });
      const response = await fetch(path, {
        method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal, credentials: "same-origin", cache: "no-store",
      });
      const type = response.headers.get("content-type") || "";
      const payload = type.includes("application/json") ? await response.json().catch(() => null) : await response.text().catch(() => "");
      if (!response.ok) {
        const message = payload && typeof payload === "object" && payload.error ? payload.error : "The request could not be completed.";
        const code = payload && typeof payload === "object" && payload.code ? payload.code : response.status === 404 ? "NOT_FOUND" : "HTTP_ERROR";
        const error = apiError(message, code, response.status, path);
        if (response.status >= 500 && attempt < retries) { lastError = error; await pause(450 * (2 ** attempt)); continue; }
        publish({ status: "online", endpoint: path });
        throw error;
      }
      publish({ status: "online", endpoint: path });
      return payload;
    } catch (caught) {
      const error = caught?.name === "ApiError" ? caught : apiError(
        caught?.name === "AbortError" ? "The request timed out." : "The server is waking up or temporarily unavailable.",
        caught?.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR", 0, path
      );
      lastError = error;
      if (error.name === "ApiError" && error.status > 0 && error.status < 500) {
        publish({ status: "online", endpoint: path });
        throw error;
      }
      if (attempt < retries && retryable) {
        publish({ status: "waking", endpoint: path });
        await pause(500 * (2 ** attempt));
        continue;
      }
      publish({ status: "waking", endpoint: path });
      throw error;
    } finally { clearTimeout(timeout); }
  }
  throw lastError || apiError("The request could not be completed.", "NETWORK_ERROR", 0, path);
}

export const api = Object.freeze({
  get: (path, options = {}) => request("GET", path, options),
  head: (path, options = {}) => request("HEAD", path, options),
  post: (path, body, options = {}) => request("POST", path, { ...options, body }),
  put: (path, body, options = {}) => request("PUT", path, { ...options, body }),
  patch: (path, body, options = {}) => request("PATCH", path, { ...options, body }),
  delete: (path, options = {}) => request("DELETE", path, options),
  async getOr(path, fallback, options = {}) {
    try { return await request("GET", path, options); }
    catch (error) {
      if (error?.code === "NOT_FOUND") {
        if (!warnedMissing.has(path)) { warnedMissing.add(path); console.warn("Missing API endpoint; using local storage fallback:", path); }
        return typeof fallback === "function" ? fallback() : fallback;
      }
      throw error;
    }
  },
});
export async function checkServerHealth() { return api.get("/api/health"); }

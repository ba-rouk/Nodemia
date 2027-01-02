const TRANSIENT_STATUSES = new Set([502, 503, 504]);

function bodySize(input, init) {
  const body = init?.body ?? (input instanceof Request ? input.body : null);
  if (body instanceof Blob) return body.size;
  if (typeof body === "string") return new TextEncoder().encode(body).byteLength;
  const contentLength = Number(init?.headers instanceof Headers
    ? init.headers.get("content-length")
    : new Headers(init?.headers || (input instanceof Request ? input.headers : undefined)).get("content-length"));
  return Number.isFinite(contentLength) && contentLength > 0 ? contentLength : 0;
}

function isNetworkFailure(error) {
  return error instanceof TypeError
    || error?.name === "NetworkError"
    || error?.name === "NetworkTimeoutError"
    || /failed to fetch|fetch failed|network error|load failed|connection reset|socket hang up/i.test(String(error?.message || ""));
}

function combineSignals(original, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort(original?.reason);
  if (original?.aborted) abortFromCaller();
  else original?.addEventListener("abort", abortFromCaller, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Request timed out.", "TimeoutError"));
  }, timeoutMs);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      original?.removeEventListener("abort", abortFromCaller);
    }
  };
}

function onlineDelay(maxWaitMs = 45000, waitForNetworkChange = false, signal) {
  if (typeof navigator === "undefined") return Promise.resolve(true);
  if (signal?.aborted) return Promise.resolve(false);
  const offline = navigator.onLine === false;
  // Only wait when actually offline; online 5xx retries should back off immediately.
  if (!offline) return Promise.resolve(true);
  return new Promise(resolve => {
    let done = false;
    const finish = value => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.connection?.removeEventListener?.("change", onConnectionChange);
      signal?.removeEventListener("abort", onAbort);
      resolve(value);
    };
    const onOnline = () => { if (navigator.onLine !== false) finish(true); };
    const onVisible = () => { if (!offline && document.visibilityState === "visible") finish(true); };
    const onConnectionChange = () => { if (!offline && navigator.onLine !== false) finish(true); };
    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(true), maxWaitMs);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    navigator.connection?.addEventListener?.("change", onConnectionChange);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function canReplay(input, init, options) {
  if (options.retryable === true) return true;
  const method = String(init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  if (["PUT", "DELETE"].includes(method)) return true;
  return false;
}

export function requestTimeoutFor(input, init, options = {}) {
  if (Number.isFinite(options.timeoutMs)) return Math.max(1000, options.timeoutMs);
  const bytes = bodySize(input, init);
  const mib = bytes / (1024 * 1024);
  return Math.min(240000, Math.max(25000, 25000 + Math.ceil(mib * 15000)));
}

/**
 * Resilient fetch shared by Supabase SDK traffic and same-origin application APIs.
 * POST requests are retried only when the caller explicitly marks them retryable;
 * AI calls use the database-enforced clientMessageId as their idempotency key.
 */
export async function resilientFetch(input, init = {}, options = {}) {
  const retryable = canReplay(input, init, options);
  const maxRetries = retryable ? Math.max(0, Math.min(3, Number(options.maxRetries ?? 3))) : 0;
  const timeoutMs = requestTimeoutFor(input, init, options);
  const originalSignal = init?.signal || (input instanceof Request ? input.signal : undefined);
  let lastError;
  const sourceRequest = input instanceof Request ? input : null;
  const method = String(init?.method || sourceRequest?.method || "GET").toUpperCase();
  const baseHeaders = new Headers(init?.headers || sourceRequest?.headers);
  const targetUrl = (() => { try { return new URL(sourceRequest?.url || String(input), typeof location !== "undefined" ? location.origin : "http://localhost"); } catch { return null; } })();
  const sameOrigin = typeof location !== "undefined" && targetUrl?.origin === location.origin;
  const supabaseFunction = !!targetUrl && /\.supabase\.co$/i.test(targetUrl.hostname) && targetUrl.pathname.startsWith("/functions/v1/");
  if ((sameOrigin || supabaseFunction) && !baseHeaders.has("x-request-id")) {
    const generatedId = options.requestId || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "req-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10));
    baseHeaders.set("x-request-id", generatedId);
  }

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (originalSignal?.aborted) throw originalSignal.reason || new DOMException("Request cancelled.", "AbortError");
    if (attempt > 0) {
      options.onRetry?.({attempt, error:lastError, method, timeoutMs});
      const recovered = await onlineDelay(options.offlineWaitMs ?? 45000, options.waitForReconnect === true);
      if (!recovered) throw lastError || new TypeError("The browser is offline.");
      if (options.waitForReconnect === true) await awaitSessionRecovery();
      const base = Math.min(8000, 500 * (2 ** (attempt - 1)));
      await new Promise(resolve => setTimeout(resolve, Math.round(base * (0.65 + Math.random() * 0.7))));
    }

    options.onAttempt?.({attempt, method, timeoutMs});
    const timeout = combineSignals(originalSignal, timeoutMs);
    let requestInput = input;
    let requestInit = { ...init, headers: baseHeaders, signal: timeout.signal };
    try {
      if (sourceRequest) requestInput = sourceRequest.clone();
      const response = await fetch(requestInput, requestInit);
      if (!TRANSIENT_STATUSES.has(response.status) || attempt === maxRetries) return response;
      options.onRetry?.({ attempt: attempt + 1, status: response.status, requestId: options.requestId || "" });
      response.body?.cancel?.().catch?.(() => {});
      lastError = Object.assign(new Error("Temporary server response: " + response.status), { status: response.status });
    } catch (error) {
      if (originalSignal?.aborted) throw originalSignal.reason || error;
      if (!isNetworkFailure(error) && !timeout.timedOut()) throw error;
      lastError = timeout.timedOut()
        ? Object.assign(new Error("The network request timed out."), { name: "NetworkTimeoutError" })
        : error;
      if (attempt === maxRetries) throw lastError;
      options.onRetry?.({ attempt: attempt + 1, error: lastError, requestId: options.requestId || "" });
    } finally {
      timeout.cleanup();
    }
  }

  if (lastError) throw lastError;
  throw new TypeError("The network request failed.");
}

export function isSlowConnection(connection = typeof navigator !== "undefined" ? navigator.connection : null) {
  if (!connection) return false;
  return connection.saveData === true
    || /^(slow-2g|2g|3g)$/i.test(String(connection.effectiveType || ""))
    || (Number(connection.downlink) > 0 && Number(connection.downlink) < 1.5);
}

let recoveryBound = false;
let recoveryTask = null;
let lastRecoveryAt = 0;

async function awaitSessionRecovery() {
  if (!recoveryTask) return;
  await Promise.race([
    recoveryTask,
    new Promise(resolve => setTimeout(resolve, 12000))
  ]);
}

export function bindNetworkRecovery(supabase) {
  if (typeof window === "undefined" || recoveryBound || !supabase?.auth) return;
  recoveryBound = true;
  const refresh = () => {
    if (document.visibilityState === "hidden" || recoveryTask || Date.now() - lastRecoveryAt < 60000) return;
    lastRecoveryAt = Date.now();
    recoveryTask = (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const session = data?.session;
        if (!session?.refresh_token) return;
        // Refresh after a real network lifecycle event so a VPN handoff does not
        // leave the client using an access token whose refresh window is stale.
        await supabase.auth.refreshSession();
      } catch (error) {
        // Preserve the session; authenticated requests may retry after connectivity returns.
      } finally {
        recoveryTask = null;
      }
    })();
  };
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  navigator.connection?.addEventListener?.("change", refresh);
}

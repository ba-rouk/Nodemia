import { createClient } from "@supabase/supabase-js";
import { bindNetworkRecovery, resilientFetch } from "../network/resilient-fetch";

let browserClient;

function createResilientSupabaseFetch(supabaseUrl) {
  const project = new URL(supabaseUrl);
  const projectRef = project.hostname.split(".")[0];
  const storageHost = projectRef + ".storage.supabase.co";
  const proxyFallbackEnabled = process.env.NEXT_PUBLIC_SUPABASE_PROXY_FALLBACK === "true";

  return function supabaseFetch(input, init) {
    const originalUrl = input instanceof Request ? input.url : String(input);
    let target;
    try { target = new URL(originalUrl, window.location.origin); }
    catch { return resilientFetch(input, init); }

    // Nodemia AI must remain browser-to-Supabase. It is never routed through Render.
    const isAi = target.hostname === project.hostname
      && target.pathname === "/functions/v1/nodemia-ai";
    const isAuthFunction = target.hostname === project.hostname
      && /^\/functions\/v1\/username-(?:login|signup)$/.test(target.pathname);
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    const isStorageObjectUpload = (target.hostname === project.hostname || target.hostname === storageHost)
      && /^\/storage\/v1\/object\/(nodemia-media|nodemia-chat-files)\//.test(target.pathname);
    const isAudioMutation = target.hostname === project.hostname
      && /^\/rest\/v1\/rpc\/(register_audio_asset|complete_media_upload)$/.test(target.pathname);

    let requestInput = input;
    let requestInit = init;
    if (proxyFallbackEnabled && !isAi && (isStorageObjectUpload || isAudioMutation)) {
      const service = isStorageObjectUpload ? "storage" : "rest";
      const proxyUrl = new URL("/api/supabase-proxy/" + service + target.pathname + target.search, window.location.origin).toString();
      if (input instanceof Request) requestInput = new Request(proxyUrl, input);
      else requestInput = proxyUrl;
    }

    const retryableUpload = isStorageObjectUpload && headers.get("x-upsert") === "true";
    const retryableAudioRpc = isAudioMutation && Boolean(headers.get("x-request-id"));
    const retryableAuthFunction = isAuthFunction && Boolean(headers.get("x-request-id"));
    return resilientFetch(requestInput, requestInit, isAi
      ? { retryable: true, maxRetries: 1, timeoutMs: 35000, offlineWaitMs: 45000, waitForReconnect: true }
      : { retryable: retryableUpload || retryableAudioRpc || retryableAuthFunction, maxRetries: 3, waitForReconnect: true });
  };
}

export function createSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error("The Nodemia Supabase client can only be created in the browser.");
  }
  if (browserClient) return browserClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error("Nodemia is missing its Supabase URL or publishable key.");
  }

  browserClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
    global: {
      fetch: createResilientSupabaseFetch(supabaseUrl),
    },
  });
  bindNetworkRecovery(browserClient);
  return browserClient;
}

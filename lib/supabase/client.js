import { createClient } from "@supabase/supabase-js";

let browserClient;

function createSameOriginFetch(supabaseUrl) {
  const project = new URL(supabaseUrl);
  const projectRef = project.hostname.split(".")[0];
  const storageHost = projectRef + ".storage.supabase.co";

  return function sameOriginFetch(input, init) {
    const originalUrl = input instanceof Request ? input.url : String(input);
    let target;
    try { target = new URL(originalUrl, window.location.origin); }
    catch { return fetch(input, init); }

    let service = "";
    if (target.hostname === project.hostname && target.pathname.startsWith("/functions/v1/nodemia-ai")) {
      service = "functions";
    } else if (
      (target.hostname === project.hostname || target.hostname === storageHost) &&
      /^\/storage\/v1\/object\/(nodemia-media|nodemia-chat-files)\//.test(target.pathname)
    ) {
      service = "storage";
    } else if (
      target.hostname === project.hostname &&
      /^\/rest\/v1\/rpc\/(register_audio_asset|complete_media_upload)$/.test(target.pathname)
    ) {
      service = "rest";
    }

    if (!service) return fetch(input, init);
    const proxyUrl = new URL("/api/supabase-proxy/" + service + target.pathname + target.search, window.location.origin).toString();
    if (input instanceof Request) {
      return fetch(new Request(proxyUrl, input), init);
    }
    return fetch(proxyUrl, init);
  };
}

export function createSupabaseBrowserClient(options = {}) {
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
      detectSessionInUrl: options.detectSessionInUrl !== false,
      persistSession: true,
    },
    global: {
      fetch: createSameOriginFetch(supabaseUrl),
    },
  });

  return browserClient;
}

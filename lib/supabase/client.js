import { createClient } from "@supabase/supabase-js";

let browserClient;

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
  });

  return browserClient;
}

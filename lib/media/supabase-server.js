import "server-only";

import { createClient } from "@supabase/supabase-js";

function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase server authentication is not configured.");
  return { url, key };
}

export function getMediaAdminKey() {
  // The Backblaze bridge trusts the project's built-in service-role key.
  // Prefer it when both the legacy JWT and newer secret API key are present.
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.SUPABASE_SECRET_KEY) return process.env.SUPABASE_SECRET_KEY;
  try {
    const keys = JSON.parse(process.env.SUPABASE_SECRET_KEYS || "{}");
    return typeof keys.default === "string" ? keys.default : "";
  } catch {
    return "";
  }
}

export function hasMediaAdminKey() {
  return Boolean(getMediaAdminKey());
}

export async function authenticateMediaRequest(request) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return { error: "Sign in to manage media.", status: 401 };

  const { url, key } = supabaseConfig();
  const supabase = createClient(url, key, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) return { error: "Your session is invalid or expired. Sign in again.", status: 401 };
  return { supabase, user: data.user, token };
}

export function createMediaAdminClient() {
  const { url } = supabaseConfig();
  const key = getMediaAdminKey();
  if (!key) throw new Error("Set SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY on the server for media writes.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function jsonError(message, status = 400, extra = {}) {
  return Response.json({ error: message, ...extra }, { status });
}

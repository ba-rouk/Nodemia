import { randomUUID } from "node:crypto";
import { requireUser } from "../../../../../lib/sites/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_BUCKETS = new Set(["nodemia-media", "nodemia-chat-files"]);
const ALLOWED_RPC = new Set(["register_audio_asset", "complete_media_upload"]);
const SAFE_RESPONSE_HEADERS = [
  "cache-control", "content-type", "content-length", "etag", "last-modified",
  "tus-resumable", "tus-version", "tus-extension", "tus-max-size",
  "upload-offset", "upload-length", "upload-metadata", "upload-expires", "x-request-id"
];

function json(payload, status, requestId) {
  return Response.json({ ...payload, requestId }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-Id": requestId }
  });
}

function decodeTusMetadata(value) {
  const result = {};
  for (const entry of String(value || "").split(",")) {
    const [name, encoded] = entry.trim().split(/\s+/, 2);
    if (!name || !encoded) continue;
    try { result[name] = atob(encoded); } catch { /* invalid metadata is rejected below */ }
  }
  return result;
}

function assertOwnedStorageRequest(path, request, ownerId) {
  const segments = path.split("/").filter(Boolean);
  if (segments[0] !== "storage" || segments[1] !== "v1") throw new Error("Unsupported storage endpoint.");

  if (segments[2] === "object" && segments.length >= 5) {
    const bucket = decodeURIComponent(segments[3]);
    const key = segments.slice(4).map(decodeURIComponent).join("/");
    assertOwnedKey(bucket, key, ownerId);
    return;
  }

  if (segments[2] === "upload" && segments[3] === "resumable") {
    if (request.method === "POST") {
      const metadata = decodeTusMetadata(request.headers.get("upload-metadata"));
      assertOwnedKey(metadata.bucketName, metadata.objectName, ownerId);
    } else if (!["HEAD", "PATCH", "DELETE"].includes(request.method)) {
      throw new Error("Unsupported resumable upload operation.");
    }
    return;
  }

  throw new Error("Unsupported storage operation.");
}

function assertOwnedKey(bucket, key, ownerId) {
  const normalizedBucket = String(bucket || "");
  const normalizedKey = String(key || "").replace(/\\/g, "/");
  if (!ALLOWED_BUCKETS.has(normalizedBucket) || !normalizedKey || normalizedKey.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid storage destination.");
  }
  const allowedPrefix = normalizedBucket === "nodemia-media"
    ? "media/" + ownerId + "/"
    : ["chat-media/" + ownerId + "/", "chat-files/" + ownerId + "/"].some(prefix => normalizedKey.startsWith(prefix));
  if (normalizedBucket === "nodemia-media" ? !normalizedKey.startsWith(allowedPrefix) : !allowedPrefix) {
    throw new Error("You cannot upload files to another account.");
  }
}

async function proxy(request, context) {
  const requestId = String(request.headers.get("x-request-id") || randomUUID()).slice(0, 120);
  try {
    const { user } = await requireUser(request, "supabase.proxy", 240, 60);
    const params = await context.params;
    const service = String(params?.service || "");
    const path = "/" + (Array.isArray(params?.path) ? params.path : []).map(part => encodeURIComponent(part)).join("/");
    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
    const publishableKey = String(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();
    if (!supabaseUrl || !publishableKey) return json({ error: "Network gateway is not configured." }, 503, requestId);

    const project = new URL(supabaseUrl);
    let upstream;
    if (service === "functions" && path === "/functions/v1/nodemia-ai" && request.method === "POST") {
      upstream = new URL(path + new URL(request.url).search, project.origin);
    } else if (service === "storage") {
      if (!["POST", "PUT", "PATCH", "HEAD", "DELETE"].includes(request.method)) {
        return json({ error: "Unsupported storage method." }, 405, requestId);
      }
      assertOwnedStorageRequest(path, request, user.id);
      const projectRef = project.hostname.split(".")[0];
      upstream = new URL(path + new URL(request.url).search, "https://" + projectRef + ".storage.supabase.co");
    } else if (service === "rest" && path.startsWith("/rest/v1/rpc/")) {
      const rpc = path.split("/").pop();
      if (!ALLOWED_RPC.has(rpc) || request.method !== "POST") {
        return json({ error: "Unsupported database operation." }, 404, requestId);
      }
      upstream = new URL(path + new URL(request.url).search, project.origin);
    } else {
      return json({ error: "Unsupported gateway destination." }, 404, requestId);
    }

    const authorization = request.headers.get("authorization") || "";
    if (!authorization.startsWith("Bearer ")) return json({ error: "Sign in to continue." }, 401, requestId);

    const headers = new Headers();
    for (const [name, value] of request.headers.entries()) {
      if (["host", "connection", "origin", "referer", "cookie", "accept-encoding"].includes(name.toLowerCase())) continue;
      headers.set(name, value);
    }
    headers.set("authorization", authorization);
    headers.set("apikey", publishableKey);
    headers.set("x-request-id", requestId);

    const hasBody = !["GET", "HEAD"].includes(request.method);
    const response = await fetch(upstream, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
      signal: request.signal,
      ...(hasBody ? { duplex: "half" } : {})
    });

    const responseHeaders = new Headers();
    for (const name of SAFE_RESPONSE_HEADERS) {
      const value = response.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const location = response.headers.get("location");
    if (location && service === "storage") {
      const destination = new URL(location, upstream.origin);
      const prefix = "/api/supabase-proxy/storage";
      responseHeaders.set("location", prefix + destination.pathname + destination.search);
    }
    responseHeaders.set("Cache-Control", "no-store");
    responseHeaders.set("X-Request-Id", requestId);
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch (error) {
    const status = Number(error?.status) || 502;
    console.error("[Nodemia Supabase gateway] Request failed:", {
      requestId,
      method: request.method,
      message: String(error?.message || "Gateway request failed").slice(0, 220)
    });
    return json({ error: status >= 500 ? "The secure network gateway could not reach the service." : String(error.message || "Request rejected.") }, status, requestId);
  }
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;

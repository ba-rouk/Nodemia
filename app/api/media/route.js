import { randomUUID } from "node:crypto";
import { jsonBody, requireUser } from "../../../lib/sites/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
const QUOTA_BYTES = 256 * 1024 * 1024;

function respond(payload, status = 200, requestId = "") {
  const headers = { ...JSON_HEADERS };
  if (requestId) headers["X-Request-Id"] = requestId;
  return Response.json(payload, { status, headers });
}

function safeText(value, max = 180) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

function ownedObjectKey(value, ownerId, required = false) {
  const key = safeText(value, 700).replace(/\\/g, "/");
  if (!key && !required) return "";
  const prefix = "media/" + ownerId + "/";
  if (!key.startsWith(prefix) || key.split("/").some(part => !part || part === "." || part === "..")) {
    throw Object.assign(new Error("Invalid media object path."), { status: 422 });
  }
  return key;
}

function cleanVariants(value, ownerId) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw Object.assign(new Error("The media variants are invalid."), { status: 422 });
  }
  return value.map(item => ({
    name: safeText(item?.name, 32),
    key: ownedObjectKey(item?.key, ownerId, true),
    mime: safeText(item?.mime, 100) || "application/octet-stream",
    width: Math.max(0, Math.min(100000, Math.trunc(Number(item?.width) || 0))),
    height: Math.max(0, Math.min(100000, Math.trunc(Number(item?.height) || 0))),
    bytes: Math.max(0, Math.trunc(Number(item?.bytes) || 0))
  }));
}

function statusForError(error) {
  if (Number(error?.status)) return Number(error.status);
  const message = String(error?.message || "").toLowerCase();
  if (message.includes("quota")) return 413;
  if (message.includes("already owned") || message.includes("already submitted")) return 409;
  if (message.includes("invalid") || message.includes("unsupported") || message.includes("required")) return 422;
  return 503;
}

function redact(value) {
  return safeText(value, 240)
    .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [redacted]")
    .replace(/(api[_-]?key|secret|token|password)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]");
}

function errorResponse(error, action, requestId) {
  const status = statusForError(error);
  const detail = redact(error?.message || error?.details || error?.hint);
  const code = safeText(error?.code, 40);
  const statusCode = Number(error?.statusCode || error?.status) || status;
  console.error("[Nodemia media API] Request failed:", {
    requestId,
    action,
    status,
    statusCode,
    code,
    detail,
    details: redact(error?.details),
    hint: redact(error?.hint)
  });
  let message = detail || "The media request could not be completed.";
  if (status === 401) message = "Your session has expired. Sign in again before uploading.";
  else if (status === 403) message = "Your account is not allowed to upload this media.";
  else if (status === 413) message = "This file exceeds Nodemia's upload or storage quota.";
  else if (status === 429) message = "Too many uploads are being processed. Try again in a minute.";
  else if (status >= 500 && ["PGRST202","42883"].includes(code)) message = "The media reservation service is not configured. Contact support.";
  else if (status >= 500) message = "Media storage is temporarily unavailable. Please try again.";
  return respond({ error: message, code: code || "MEDIA_REQUEST_FAILED", requestId }, status, requestId);
}

export async function POST(request) {
  let action = "unknown";
  const requestId = safeText(request.headers.get("x-request-id"), 80) || randomUUID();
  const startedAt = Date.now();
  console.info("[Nodemia media API] Request received:", { requestId });
  try {
    const { client, user } = await requireUser(request, "media.mutate", 40, 60);
    const body = await jsonBody(request, 256 * 1024);
    action = safeText(body.action, 24);
    console.info("[Nodemia media API] Operation started:", { requestId, action });

    if (action === "reserve") {
      const id = safeText(body.id, 128);
      const kind = body.kind === "video" ? "video" : body.kind === "image" ? "image" : "";
      const mime = safeText(body.mime, 100);
      const bytesOriginal = Math.trunc(Number(body.bytesOriginal) || 0);
      const reservedBytes = Math.trunc(Number(body.reservedBytes) || 0);
      const sha256 = safeText(body.sha256, 128);
      const batchId = safeText(body.batchId, 128);
      const variants = cleanVariants(body.variants, user.id);
      const primary = variants.find(item => item.name === "feed")
        || variants.find(item => item.name === "original")
        || variants[0];
      const original = variants.find(item => item.name === "original");
      const objectKey = ownedObjectKey(body.objectKey || primary?.key, user.id, true);
      const originalKey = ownedObjectKey(body.originalKey || original?.key, user.id, false);

      if (id.length < 3 || !kind || !mime || bytesOriginal <= 0 || bytesOriginal > 52_428_800 || reservedBytes <= 0 || reservedBytes > 52_428_800 || !batchId) {
        throw Object.assign(new Error("The selected media details are invalid."), { status: 422 });
      }
      if (sha256 && !/^[a-f0-9]{64}$/i.test(sha256)) {
        throw Object.assign(new Error("The selected media fingerprint is invalid."), { status: 422 });
      }

      const { data, error } = await client.rpc("reserve_media", {
        p_owner_id: user.id,
        p_id: id,
        p_kind: kind,
        p_mime: mime,
        p_bytes_original: bytesOriginal,
        p_sha256: sha256 || null,
        p_object_key: objectKey,
        p_original_key: originalKey || null,
        p_batch_id: batchId,
        p_variants: variants,
        p_reserved_bytes: reservedBytes,
        p_quota_bytes: QUOTA_BYTES
      });
      if (error) throw error;
      const reservation = Array.isArray(data) ? data[0] : data;
      if (!reservation?.id) throw new Error("Supabase did not return a media reservation.");
      console.info("[Nodemia media API] Reservation completed:", {
        requestId,
        elapsedMs: Date.now() - startedAt
      });
      return respond({ reservation, requestId }, 200, requestId);
    }

    if (action === "complete" || action === "fail") {
      const mediaId = safeText(body.mediaId, 128);
      if (mediaId.length < 3) throw Object.assign(new Error("A valid media id is required."), { status: 422 });
      const { data: media, error: lookupError } = await client
        .from("media")
        .select("id,owner_id,status")
        .eq("id", mediaId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!media || media.owner_id !== user.id) {
        throw Object.assign(new Error("This media item was not found for your account."), { status: 404 });
      }

      if (action === "fail") {
        const { data, error } = await client.rpc("fail_media_upload", {
          p_media_id: mediaId,
          p_error: safeText(body.error || "Media upload failed.", 500)
        });
        if (error) throw error;
        return respond({ ok: Boolean(data), requestId }, 200, requestId);
      }

      const variants = cleanVariants(body.variants, user.id);
      const posterKey = ownedObjectKey(body.posterKey, user.id, false);
      const bytesStored = Math.max(0, Math.trunc(Number(body.bytesStored) || 0));
      const status = body.status === "ready" ? "ready" : "uploaded";
      const { data, error } = await client.rpc("complete_media_upload", {
        p_media_id: mediaId,
        p_bytes_stored: bytesStored,
        p_variants: variants,
        p_poster_key: posterKey || null,
        p_status: status
      });
      if (error) throw error;
      return respond({ ok: data === true, requestId }, 200, requestId);
    }

    throw Object.assign(new Error("Unknown media operation."), { status: 400 });
  } catch (error) {
    return errorResponse(error, action, requestId);
  }
}

export async function GET(request) {
  const requestId = safeText(request.headers.get("x-request-id"), 80) || randomUUID();
  try {
    const { client, user } = await requireUser(request, "media.health", 10, 60);
    const [bucketResult, rpcResult] = await Promise.all([
      client.storage.getBucket("nodemia-media"),
      client.rpc("reserve_media", {
        p_owner_id: user.id,
        p_id: "health-check",
        p_kind: "__health_check__",
        p_mime: "application/octet-stream",
        p_bytes_original: 1,
        p_sha256: null,
        p_object_key: "media/" + user.id + "/health-check",
        p_original_key: null,
        p_batch_id: "health-check",
        p_variants: [{ name: "feed", key: "media/" + user.id + "/health-check", mime: "application/octet-stream", bytes: 1 }],
        p_reserved_bytes: 1,
        p_quota_bytes: QUOTA_BYTES
      })
    ]);
    const bucketReady = !bucketResult.error && !!bucketResult.data?.id;
    const rpcMessage = String(rpcResult.error?.message || "");
    const reservationRpcReady = !rpcResult.error || /unsupported media kind/i.test(rpcMessage);
    const ok = bucketReady && reservationRpcReady;
    if (!ok) {
      console.error("[Nodemia media API] Health check failed:", {
        requestId,
        bucketStatus: Number(bucketResult.error?.statusCode || bucketResult.error?.status) || 0,
        bucketCode: safeText(bucketResult.error?.code, 40),
        bucketDetail: redact(bucketResult.error?.message),
        reservationRpcCode: safeText(rpcResult.error?.code, 40),
        reservationRpcDetail: redact(rpcMessage)
      });
    }
    return respond({
      ok,
      provider: "supabase-storage",
      bucket: "nodemia-media",
      bucketReady,
      reservationRpcReady,
      requestId
    }, ok ? 200 : 503, requestId);
  } catch (error) {
    return errorResponse(error, "health", requestId);
  }
}

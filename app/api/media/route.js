import { jsonBody, requireUser } from "../../../lib/sites/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
const QUOTA_BYTES = 256 * 1024 * 1024;

function respond(payload, status = 200) {
  return Response.json(payload, { status, headers: JSON_HEADERS });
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

function errorResponse(error, action) {
  const status = statusForError(error);
  const detail = safeText(error?.message, 180);
  console.error("[Nodemia media API] Request failed:", {
    action,
    status,
    code: safeText(error?.code, 40),
    detail
  });
  const message = status >= 500
    ? "Media storage is temporarily unavailable. Retry the upload."
    : detail || "The media request could not be completed.";
  return respond({ error: message }, status);
}

export async function POST(request) {
  let action = "unknown";
  try {
    const { client, user } = await requireUser(request, "media.mutate", 40, 60);
    const body = await jsonBody(request, 256 * 1024);
    action = safeText(body.action, 24);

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
      return respond({ reservation });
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
        return respond({ ok: Boolean(data) });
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
      return respond({ ok: data === true });
    }

    throw Object.assign(new Error("Unknown media operation."), { status: 400 });
  } catch (error) {
    return errorResponse(error, action);
  }
}

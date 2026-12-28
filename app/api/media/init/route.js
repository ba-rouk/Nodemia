import { randomUUID } from "node:crypto";
import { requireMediaUser, presentMedia, messageFromError } from "../../../../lib/media/api-utils";
import { createMediaAdminClient, jsonError } from "../../../../lib/media/supabase-server";
import { createUploadUrl, getStorageMode } from "../../../../lib/media/storage-server";
import { isAllowedImageMime, isAllowedVideoMime, MEDIA_LIMITS } from "../../../../lib/media/limits";

export const runtime = "nodejs";

function safeExtension(mime) {
  return ({
    "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
    "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
    "video/x-matroska": "mkv", "video/3gpp": "3gp", "video/3gpp2": "3g2",
  })[mime] || "bin";
}

export async function POST(request) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  let body;
  try { body = await request.json(); } catch { return jsonError("Invalid upload request.", 400); }

  let mode;
  try { mode = getStorageMode(); } catch (error) { return jsonError(messageFromError(error), 503); }
  if (mode === "static") return jsonError("Static-only storage does not use the upload API.", 409);
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return jsonError("Server media writes are not configured.", 503);

  const kind = String(body.kind || "");
  const mime = String(body.mime || "").toLowerCase();
  const sourceBytes = Number(body.size || 0);
  const maxBytes = kind === "video" ? MEDIA_LIMITS.videoBytes : MEDIA_LIMITS.imageBytes;
  if (!["image","video"].includes(kind) || !(kind === "image" ? isAllowedImageMime(mime) : isAllowedVideoMime(mime))) {
    return jsonError("Choose a supported photo or video file.", 415);
  }
  if (!Number.isSafeInteger(sourceBytes) || sourceBytes < 1 || sourceBytes > maxBytes) {
    return jsonError(kind === "video" ? "Videos must be 500 MB or smaller." : "Images must be 25 MB or smaller.", 413);
  }

  const sha256 = String(body.sha256 || "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sha256)) return jsonError("The media checksum is invalid.", 400);
  const batchId = String(body.batchId || "");
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(batchId)) return jsonError("The upload batch is invalid.", 400);
  const inputSlots = Array.isArray(body.slots) ? body.slots : [];
  if (!inputSlots.length || inputSlots.length > 4) return jsonError("The upload has an invalid variant plan.", 400);

  const allowedSlots = kind === "video" ? new Set(["source"]) : new Set(["feed","thumb","large","original"]);
  const slots = {};
  for (const slot of inputSlots) {
    const name = String(slot?.name || "");
    const slotMime = String(slot?.mime || "").toLowerCase();
    const bytes = Number(slot?.size || 0);
    if (!allowedSlots.has(name) || slots[name] || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > maxBytes) {
      return jsonError("The upload contains an invalid media variant.", 400);
    }
    if (kind === "image" && !isAllowedImageMime(slotMime)) return jsonError("The image variant format is not supported.", 415);
    if (kind === "video" && slotMime !== mime) return jsonError("The video format does not match the selected file.", 415);
    if (name === "original" && process.env.KEEP_ORIGINALS !== "true") return jsonError("Original-file retention is disabled.", 400);
    const width = Math.trunc(Number(slot?.width) || 0);
    const height = Math.trunc(Number(slot?.height) || 0);
    if ((width && (width < 1 || width > 100000)) || (height && (height < 1 || height > 100000))) {
      return jsonError("The image variant dimensions are invalid.", 400);
    }
    slots[name] = { mime: slotMime, bytes, ...(width ? { width } : {}), ...(height ? { height } : {}) };
  }
  if (kind === "video" && !slots.source) return jsonError("The video file is missing.", 400);
  if (kind === "image" && (!slots.feed || !slots.thumb)) return jsonError("The image feed and thumbnail variants are required.", 400);
  if (kind === "image" && Object.keys(slots).some(name => name === "source")) return jsonError("Invalid image upload plan.", 400);

  if (kind === "video" && !process.env.SUPABASE_SERVICE_ROLE_KEY) return jsonError("Video processing is not configured on this server.", 503);
  const id = randomUUID();
  // Content-addressed object keys are immutable and deduplicate naturally per owner.
  const prefix = "users/" + auth.user.id + "/" + sha256;
  for (const [name, slot] of Object.entries(slots)) {
    slot.key = prefix + "/" + name + "." + safeExtension(slot.mime);
  }
  const mainKey = kind === "video" ? slots.source.key : slots.feed.key;
  const originalKey = slots.original?.key || null;
  const reservedBytes = Object.values(slots).reduce((sum, slot) => sum + slot.bytes, 0);
  const quotaBytes = Math.max(1, Number(process.env.STORAGE_QUOTA_BYTES) || 2 * 1024 * 1024 * 1024);

  const admin = createMediaAdminClient();
  const { data: reserved, error: reserveError } = await admin.rpc("reserve_media", {
    p_owner_id: auth.user.id,
    p_id: id,
    p_kind: kind,
    p_mime: mime,
    p_bytes_original: sourceBytes,
    p_sha256: sha256,
    p_object_key: mainKey,
    p_original_key: originalKey,
    p_batch_id: batchId,
    p_variants: slots,
    p_reserved_bytes: reservedBytes,
    p_quota_bytes: quotaBytes,
  });
  if (reserveError) {
    const message = messageFromError(reserveError);
    const status = /quota exceeded/i.test(message) ? 413 : /at most 10/i.test(message) ? 409 : 400;
    return jsonError(message, status);
  }

  const record = Array.isArray(reserved) ? reserved[0] : reserved;
  if (!record) return jsonError("Could not reserve media storage.", 500);
  if (record.duplicate) {
    const { data: existing, error } = await auth.supabase.from("media").select("*")
      .eq("id", record.id).eq("owner_id", auth.user.id).maybeSingle();
    if (error || !existing) return jsonError("The existing media record could not be loaded.", 500);
    if (existing.status === "failed" && existing.kind === "image") {
      const { error: resetError } = await admin.from("media").update({ status: "uploading", error: null }).eq("id", existing.id).eq("owner_id", auth.user.id);
      if (resetError) return jsonError(resetError.message, 500);
      existing.status = "uploading";
    }
    if (existing.status === "uploading") {
      const uploads = [];
      try {
        for (const [name, slot] of Object.entries(existing.variants || {})) {
          const upload = await createUploadUrl(slot.key, slot.mime, Number(slot.bytes), "/api/media/" + existing.id + "/upload?slot=" + name, MEDIA_LIMITS.uploadUrlSeconds);
          uploads.push({ slot: name, key: slot.key, bytes: slot.bytes, ...upload });
        }
      } catch (error) {
        return jsonError(messageFromError(error), 503);
      }
      return Response.json({ id: existing.id, status: existing.status, duplicate: true, resume: true, uploads, media: await presentMedia(existing) });
    }
    return Response.json({ duplicate: true, media: await presentMedia(existing) });
  }

  const uploads = [];
  try {
    for (const [name, slot] of Object.entries(slots)) {
      const upload = await createUploadUrl(slot.key, slot.mime, Number(slot.bytes), "/api/media/" + id + "/upload?slot=" + name, MEDIA_LIMITS.uploadUrlSeconds);
      uploads.push({ slot: name, key: slot.key, bytes: slot.bytes, ...upload });
    }
    return Response.json({
      id, status: "uploading", duplicate: false, uploads,
      media: { id, kind, status: "uploading" },
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await admin.from("media").update({ status: "failed", error: messageFromError(error) }).eq("id", id).eq("owner_id", auth.user.id);
    return jsonError(messageFromError(error), 503);
  }
}

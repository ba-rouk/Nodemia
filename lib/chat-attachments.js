import { LIMITS } from "./media/limits";
import { createImageVariants, makeMediaId, sha256Blob } from "./media/image-compression";
import {
  adjustMediaReferences,
  deleteObject,
  failMediaUpload,
  getUrl,
  putMediaRecord,
  putObject,
  reserveMediaRecord,
  putChatAttachmentObject
} from "./media/client-storage";

export const CHAT_LIMITS = Object.freeze({
  MAX_FILES: 10,
  MAX_IMAGE_MB: 25,
  MAX_VIDEO_MB: 100,
  MAX_FILE_MB: 25,
  MAX_VIDEO_SECONDS: LIMITS.MAX_VIDEO_SECONDS
});

const BLOCKED_EXTENSIONS = new Set([
  "exe","msi","apk","bat","cmd","sh","js","mjs","jar","scr","com","vbs","ps1","html","htm"
]);
const BLOCKED_MIME_TYPES = new Set([
  "application/x-msdownload","application/x-msi","application/vnd.android.package-archive",
  "application/x-executable","application/x-sh","text/html","application/javascript",
  "text/javascript","application/x-javascript","application/java-archive",
  "application/x-msdos-program","text/x-vbs","application/x-powershell"
]);

function extensionOf(name) {
  const match = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : "";
}

function makeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "chat-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

export function attachmentDuplicateKey(file) {
  return [String(file?.name || ""), Number(file?.size) || 0, Number(file?.lastModified) || 0].join(":");
}

function inspectImage(file, previewUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const width = Number(image.naturalWidth) || 0;
      const height = Number(image.naturalHeight) || 0;
      if (!width || !height) reject(new Error("Can't read this file"));
      else resolve({ width, height });
    };
    image.onerror = () => reject(new Error("Can't read this file"));
    image.src = previewUrl;
    if (typeof image.decode === "function") image.decode().then(() => {
      if (image.complete && image.naturalWidth && image.naturalHeight) {
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
      }
    }).catch(() => {});
  });
}

function inspectVideo(file, previewUrl) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    let finished = false;
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (error) reject(error);
      else resolve(result);
    };
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      const durationSec = Number(video.duration) || 0;
      if (!Number.isFinite(video.duration) || durationSec > CHAT_LIMITS.MAX_VIDEO_SECONDS) {
        finish(new Error("Videos must be 90 seconds or shorter."));
      }
    };
    video.onloadeddata = () => {
      if (finished) return;
      const width = Number(video.videoWidth) || 0;
      const height = Number(video.videoHeight) || 0;
      if (!width || !height) {
        finish(new Error("Can't read this file"));
        return;
      }
      const scale = Math.min(1, 320 / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        finish(null, { width, height, durationSec: Number(video.duration) || 0, posterBlob: null });
        return;
      }
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(posterBlob => finish(null, {
          width, height, durationSec: Number(video.duration) || 0, posterBlob
        }), "image/jpeg", 0.75);
      } catch {
        finish(null, { width, height, durationSec: Number(video.duration) || 0, posterBlob: null });
      }
    };
    video.onerror = () => finish(new Error("Can't read this file"));
    video.src = previewUrl;
    video.load();
  });
}

export async function validateChatAttachment(file) {
  const name = String(file?.name || "Untitled file");
  const mime = String(file?.type || "application/octet-stream").toLowerCase();
  const extension = extensionOf(name);
  const base = {
    id: makeId(),
    file,
    name,
    mime,
    bytes: Number(file?.size) || 0,
    width: 0,
    height: 0,
    durationSec: 0,
    mediaId: null,
    status: "ready",
    progress: 0,
    error: "",
    previewUrl: "",
    posterUrl: "",
    posterBlob: null
  };
  const fail = message => ({ ...base, status: "invalid", error: message });
  if (BLOCKED_EXTENSIONS.has(extension) || BLOCKED_MIME_TYPES.has(mime)) {
    return fail("This file type isn't allowed");
  }

  const isSvg = mime === "image/svg+xml" || extension === "svg";
  const isImage = mime.startsWith("image/") && !isSvg;
  const isVideo = mime.startsWith("video/");
  const kind = isImage ? "image" : isVideo ? "video" : "file";
  const maxBytes = kind === "image"
    ? CHAT_LIMITS.MAX_IMAGE_MB * 1024 * 1024
    : kind === "video"
      ? CHAT_LIMITS.MAX_VIDEO_MB * 1024 * 1024
      : CHAT_LIMITS.MAX_FILE_MB * 1024 * 1024;
  if (base.bytes > maxBytes) return fail("Too large (max " + (kind === "video" ? CHAT_LIMITS.MAX_VIDEO_MB : kind === "image" ? CHAT_LIMITS.MAX_IMAGE_MB : CHAT_LIMITS.MAX_FILE_MB) + " MB)");

  if (kind === "file") return { ...base, kind };

  const previewUrl = URL.createObjectURL(file);
  try {
    if (kind === "image") {
      const dimensions = await inspectImage(file, previewUrl);
      return { ...base, ...dimensions, kind, previewUrl };
    }
    const inspection = await inspectVideo(file, previewUrl);
    const posterUrl = inspection.posterBlob ? URL.createObjectURL(inspection.posterBlob) : "";
    return { ...base, ...inspection, kind, previewUrl, posterUrl };
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    return fail(error?.message || "Can't read this file");
  }
}

function mediaExtension(mime) {
  const type = String(mime || "").toLowerCase();
  if (type === "image/jpeg") return "jpg";
  return (type.split("/")[1] || "bin").replace(/[^a-z0-9.+-]/g, "") || "bin";
}

async function uploadPipelineMedia(item, ownerId, onProgress) {
  const file = item.file;
  const batchId = makeId();
  let metadata;
  let storedObjects = [];
  let reservedMediaId = "";
  let reservationPending = false;
  const uploadedKeys = [];

  if (item.kind === "image") {
    const prepared = await createImageVariants(file, { ownerId, quality: "standard" });
    storedObjects = prepared.objects.map(object => ({
      ...object,
      cacheControl: "public, max-age=31536000, immutable"
    }));
    metadata = {
      id: prepared.id, name: file.name, ownerId, kind: "image", status: "ready",
      mime: file.type, width: prepared.width, height: prepared.height,
      bytesOriginal: prepared.bytesOriginal, bytesStored: prepared.bytesStored,
      sha256: prepared.sha256, variants: prepared.variants, posterKey: null,
      refs: 0, createdAt: Date.now(), storageMode: "supabase"
    };
  } else {
    const sha256 = await sha256Blob(file);
    const id = await makeMediaId(ownerId, sha256);
    const originalKey = "media/" + ownerId + "/" + sha256 + "-original." + mediaExtension(file.type);
    storedObjects.push({ key: originalKey, blob: file, contentType: file.type, cacheControl: "private, max-age=0" });
    let posterKey = null;
    let posterBytes = 0;
    if (item.posterBlob) {
      posterKey = "media/" + ownerId + "/" + sha256 + "-poster.jpg";
      storedObjects.push({ key: posterKey, blob: item.posterBlob, contentType: "image/jpeg", cacheControl: "public, max-age=31536000, immutable" });
      posterBytes = item.posterBlob.size || 0;
    }
    metadata = {
      id, name: file.name, ownerId, kind: "video", status: "uploaded",
      mime: file.type, width: item.width, height: item.height, durationSec: item.durationSec,
      bytesOriginal: file.size, bytesStored: file.size + posterBytes, sha256,
      variants: [{ name: "original", key: originalKey, mime: file.type, width: item.width, height: item.height, bytes: file.size }],
      posterKey, refs: 0, createdAt: Date.now(), storageMode: "supabase"
    };
  }

  const reservedBytes = storedObjects.reduce((sum, object) => sum + (Number(object.blob?.size) || 0), 0);
  try {
    const reservation = await reserveMediaRecord(metadata, { batchId, reservedBytes });
    metadata.id = String(reservation.id || metadata.id);
    if (Array.isArray(reservation.variants) && reservation.variants.length) metadata.variants = reservation.variants;
    if (!reservation.duplicate || !["ready", "uploaded"].includes(reservation.status)) {
      if (reservation.status === "failed") throw new Error("This media upload previously failed. Remove the failed item and try again.");
      reservedMediaId = metadata.id;
      reservationPending = true;
      for (let index = 0; index < storedObjects.length; index += 1) {
        const object = storedObjects[index];
        await putObject(object.key, object.blob, {
          contentType: object.contentType,
          cacheControl: object.cacheControl || "private, max-age=0"
        });
        uploadedKeys.push(object.key);
        onProgress?.(Math.min(85, Math.round(((index + 1) / Math.max(1, storedObjects.length)) * 85)));
      }
      await putMediaRecord(metadata);
      reservedMediaId = "";
      reservationPending = false;
      uploadedKeys.length = 0;
    } else {
      metadata.status = reservation.status;
    }

    await adjustMediaReferences(metadata.id, 1);
    const variants = Object.fromEntries((metadata.variants || []).map(variant => [variant.name, variant]));
    const primary = metadata.kind === "video" ? (variants.original || variants.feed) : (variants.feed || variants.large);
    const thumb = metadata.posterKey ? await getUrl(metadata.posterKey) : await getUrl(variants.thumb?.key || primary?.key);
    const url = await getUrl(primary?.key);
    if (!url) throw new Error("The saved media could not be reopened.");
    onProgress?.(100);
    return {
      mediaId: metadata.id,
      url,
      posterUrl: thumb || url,
      width: Number(metadata.width) || 0,
      height: Number(metadata.height) || 0,
      durationSec: Number(metadata.durationSec) || 0,
      mime: metadata.mime
    };
  } catch (error) {
    if (reservedMediaId && reservationPending) {
      try { await failMediaUpload(reservedMediaId, error?.message || "Media upload failed."); } catch {}
    }
    if (uploadedKeys.length) await Promise.all(uploadedKeys.map(key => deleteObject(key).catch(() => {})));
    throw error;
  }
}

export async function uploadChatAttachment(item, ownerId, onProgress) {
  if (!item?.file || !item.kind) throw new Error("The selected attachment is unavailable.");
  if (item.kind === "image" || item.kind === "video") {
    const uploaded = await uploadPipelineMedia(item, ownerId, onProgress);
    return { ...uploaded, kind: item.kind };
  }

  const safeOwner = String(ownerId || "local-owner");
  const extension = extensionOf(item.name) || "bin";
  const key = "chat-files/" + safeOwner + "/" + makeId().replace(/[^a-z0-9-]/gi, "") + "." + extension;
  await putChatAttachmentObject(key, item.file, {
    contentType: item.mime || "application/octet-stream",
    onProgress
  });
  onProgress?.(100);
  return { mediaId: key, kind: "file", mime: item.mime, width: 0, height: 0, durationSec: 0 };
}

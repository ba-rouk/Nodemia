import { LIMITS } from "./media/limits";
import { createImageVariants, sha256Blob } from "./media/image-compression";
import { deleteChatAttachmentObject, putChatAttachmentObject } from "./media/client-storage";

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

function mediaExtension(mime) {
  const type = String(mime || "").toLowerCase();
  if (type === "image/jpeg") return "jpg";
  return (type.split("/")[1] || "bin").replace(/[^a-z0-9.+-]/g, "") || "bin";
}

function makeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "chat-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

function safeOwnerId(ownerId) {
  const value = String(ownerId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error("Sign in before uploading chat attachments.");
  }
  return value;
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
    if (typeof image.decode === "function") {
      image.decode().then(() => {
        if (image.complete && image.naturalWidth && image.naturalHeight) {
          resolve({ width: image.naturalWidth, height: image.naturalHeight });
        }
      }).catch(() => {});
    }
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
  if (base.bytes > maxBytes) {
    const maxMb = kind === "video" ? CHAT_LIMITS.MAX_VIDEO_MB : kind === "image" ? CHAT_LIMITS.MAX_IMAGE_MB : CHAT_LIMITS.MAX_FILE_MB;
    return fail("Too large (max " + maxMb + " MB)");
  }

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

async function uploadPrivateObjects(objects, ownerId, onProgress) {
  const storedKeys = [];
  const total = Math.max(1, objects.length);
  try {
    for (let index = 0; index < objects.length; index += 1) {
      const object = objects[index];
      await putChatAttachmentObject(object.key, object.blob, {
        contentType: object.contentType || object.blob?.type || "application/octet-stream",
        onProgress: percent => {
          const overall = Math.round(((index + Math.max(0, Math.min(100, Number(percent) || 0)) / 100) / total) * 100);
          onProgress?.(overall);
        }
      });
      storedKeys.push(object.key);
    }
    onProgress?.(100);
    return storedKeys;
  } catch (error) {
    await Promise.all(storedKeys.map(key => deleteChatAttachmentObject(key).catch(() => {})));
    throw error;
  }
}

async function uploadPrivateImage(item, ownerId, onProgress) {
  const prepared = await createImageVariants(item.file, { ownerId, quality: "standard" });
  const batchId = makeId();
  const keyByOldKey = new Map();
  for (const variant of prepared.variants) {
    keyByOldKey.set(variant.key, "chat-media/" + ownerId + "/" + batchId + "-" + variant.name + "." + mediaExtension(variant.mime));
  }

  const objects = prepared.objects.map(object => ({
    key: keyByOldKey.get(object.key),
    blob: object.blob,
    contentType: object.contentType || object.blob?.type || item.mime
  }));
  const variants = prepared.variants.map(variant => ({
    ...variant,
    key: keyByOldKey.get(variant.key)
  }));
  const storedKeys = await uploadPrivateObjects(objects, ownerId, onProgress);
  const thumb = variants.find(variant => variant.name === "thumb") || variants[0];
  const primary = variants.find(variant => variant.name === "feed") || thumb;
  return {
    mediaId: primary.key,
    previewKey: thumb.key,
    posterKey: "",
    storageKeys: storedKeys,
    kind: "image",
    mime: primary.mime,
    width: prepared.width,
    height: prepared.height,
    durationSec: 0,
    bytesStored: prepared.bytesStored,
    sha256: prepared.sha256
  };
}

async function uploadPrivateVideo(item, ownerId, onProgress) {
  const batchId = makeId();
  const originalKey = "chat-media/" + ownerId + "/" + batchId + "-original." + mediaExtension(item.mime);
  const objects = [{
    key: originalKey,
    blob: item.file,
    contentType: item.mime
  }];
  let posterKey = "";
  if (item.posterBlob) {
    posterKey = "chat-media/" + ownerId + "/" + batchId + "-poster.jpg";
    objects.push({ key: posterKey, blob: item.posterBlob, contentType: "image/jpeg" });
  }
  const storedKeys = await uploadPrivateObjects(objects, ownerId, onProgress);
  return {
    mediaId: originalKey,
    previewKey: posterKey,
    posterKey,
    storageKeys: storedKeys,
    kind: "video",
    mime: item.mime,
    width: Number(item.width) || 0,
    height: Number(item.height) || 0,
    durationSec: Number(item.durationSec) || 0,
    bytesStored: objects.reduce((sum, object) => sum + (Number(object.blob?.size) || 0), 0)
  };
}

async function uploadPrivateFile(item, ownerId, onProgress) {
  const extension = extensionOf(item.name) || "bin";
  const key = "chat-files/" + ownerId + "/" + makeId() + "." + extension;
  await uploadPrivateObjects([{ key, blob: item.file, contentType: item.mime || "application/octet-stream" }], ownerId, onProgress);
  return {
    mediaId: key,
    previewKey: "",
    posterKey: "",
    storageKeys: [key],
    kind: "file",
    mime: item.mime,
    width: 0,
    height: 0,
    durationSec: 0,
    bytesStored: Number(item.bytes) || 0
  };
}

export async function uploadChatAttachment(item, ownerId, onProgress) {
  if (!item?.file || !item.kind) throw new Error("The selected attachment is unavailable.");
  const owner = safeOwnerId(ownerId);
  if (item.kind === "image") return uploadPrivateImage(item, owner, onProgress);
  if (item.kind === "video") return uploadPrivateVideo(item, owner, onProgress);
  return uploadPrivateFile(item, owner, onProgress);
}

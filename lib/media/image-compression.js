import { LIMITS } from "./limits";

function extensionFor(mime, filename = "") {
  const extensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/svg+xml": "svg",
    "image/avif": "avif",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/bmp": "bmp",
    "image/tiff": "tif",
    "image/x-icon": "ico"
  };
  if (extensions[mime]) return extensions[mime];
  const match = String(filename || "").match(/\.([a-z0-9]{2,8})$/i);
  return match ? match[1].toLowerCase() : "img";
}

export async function sha256Blob(blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") {
    throw new Error("A readable file is required to calculate its SHA-256 hash.");
  }
  if (!globalThis.crypto?.subtle) {
    const error = new Error("Secure file hashing is unavailable in this browser.");
    error.code = "MEDIA_HASH_UNAVAILABLE";
    throw error;
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}

export async function makeMediaId(ownerId, sha256) {
  const ownerDigest = await sha256Blob(new Blob([String(ownerId || "local-owner"), "\0", String(sha256 || "")]));
  return "m-" + ownerDigest.slice(0, 32);
}

/**
 * Prepare metadata for the original image file.
 *
 * The original File/Blob is uploaded byte-for-byte. No canvas, bitmap decode,
 * resizing, format conversion, thumbnail generation, or EXIF rewrite occurs.
 * The thumb/feed/large entries are compatibility aliases to the same original
 * object so existing readers continue to work without creating extra copies.
 */
export async function createOriginalImageAsset(file, { ownerId = "local-owner" } = {}) {
  if (!file || !Number.isFinite(Number(file.size))) {
    throw new Error("A readable image file is required.");
  }
  if (!String(file.type || "").startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > LIMITS.imageBytes) {
    const error = new Error("Images must be 25 MB or smaller.");
    error.code = "MEDIA_IMAGE_TOO_LARGE";
    throw error;
  }

  const hash = await sha256Blob(file);
  const sourceName = String(file.name || "upload").replace(/[\\/\0]/g, "_");
  const sourceType = String(file.type || "application/octet-stream");
  const extension = extensionFor(sourceType, sourceName);
  const safeOwner = String(ownerId || "local-owner").replace(/[^a-zA-Z0-9_-]/g, "_");
  const key = "media/" + safeOwner + "/" + hash + "-original." + extension;
  const bytes = Number(file.size) || 0;
  const variant = name => ({
    name,
    key,
    mime: sourceType,
    width: 0,
    height: 0,
    bytes
  });

  return {
    id: await makeMediaId(ownerId, hash),
    name: sourceName,
    kind: "image",
    mime: sourceType,
    width: 0,
    height: 0,
    bytesOriginal: bytes,
    bytesStored: bytes,
    sha256: hash,
    variants: [variant("thumb"), variant("feed"), variant("large")],
    objects: [{ key, blob: file, contentType: sourceType }]
  };
}

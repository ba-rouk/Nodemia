import { LIMITS } from "./limits";

function canvasFor(width, height) {
  if (typeof self !== "undefined" && "OffscreenCanvas" in self) {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === "function") {
    return canvas.convertToBlob({ type, quality });
  }
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

function canvasHasTransparency(context, width, height) {
  const pixels = context.getImageData(0, 0, width, height).data;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] < 255) return true;
  }
  return false;
}

function outputMime(blob, fallback) {
  return blob && blob.type ? blob.type : fallback;
}

async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch (firstError) {
      try {
        const bitmap = await createImageBitmap(file);
        return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
      } catch (secondError) {
        // Try the browser's native image decoder before reporting an unsupported format.
      }
    }
  }

  if (typeof Image === "undefined" || typeof URL?.createObjectURL !== "function") {
    throw new Error("This browser cannot decode the selected image.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("The selected image format is not supported by this browser."));
      element.src = objectUrl;
    });
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      close: () => URL.revokeObjectURL(objectUrl)
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export async function compressImageOnDevice(file, {
  maxEdge = 2048,
  quality = 0.8,
  signal,
  onProgress
} = {}) {
  if (!file || typeof file.size !== "number") throw new Error("A readable image file is required.");
  if (signal?.aborted) throw new DOMException("Upload cancelled.", "AbortError");
  onProgress?.(5);
  let workerResult = null;
  if (typeof Worker !== "undefined") {
    const requestId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : "compress-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    try {
      workerResult = await new Promise((resolve, reject) => {
        const worker = new Worker("/nodemia-image-compress.worker.js");
        const finish = (fn, value) => {
          signal?.removeEventListener("abort", abort);
          worker.terminate();
          fn(value);
        };
        const abort = () => finish(reject, new DOMException("Upload cancelled.", "AbortError"));
        signal?.addEventListener("abort", abort, { once: true });
        worker.onmessage = event => {
          const payload = event.data || {};
          if (payload.id !== requestId) return;
          if (payload.error) finish(reject, new Error(payload.error));
          else finish(resolve, payload);
        };
        worker.onerror = event => finish(reject, new Error(event.message || "Image compression worker failed."));
        worker.postMessage({ id: requestId, file, maxEdge, quality });
      });
    } catch (error) {
      if (error?.name === "AbortError" || signal?.aborted) throw error;
    }
  }
  if (signal?.aborted) throw new DOMException("Upload cancelled.", "AbortError");
  if (!workerResult) {
    onProgress?.(15);
    const fallback = await compressImage(file, { maxEdge, quality, skipSmall: false });
    workerResult = {
      blob: fallback.blob,
      width: fallback.width,
      height: fallback.height,
      sourceWidth: fallback.sourceWidth,
      sourceHeight: fallback.sourceHeight,
      mime: fallback.mime,
      skipped: !!fallback.skipped
    };
  }
  onProgress?.(100);
  const blob = workerResult.blob instanceof Blob ? workerResult.blob : file;
  const useOriginal = workerResult.skipped || !blob.size || blob.size >= file.size;
  const output = useOriginal ? file : blob;
  return {
    blob: output,
    width: Number(workerResult.width) || 0,
    height: Number(workerResult.height) || 0,
    sourceWidth: Number(workerResult.sourceWidth) || 0,
    sourceHeight: Number(workerResult.sourceHeight) || 0,
    mime: output.type || file.type,
    originalBytes: file.size,
    compressedBytes: output.size,
    skipped: useOriginal
  };
}

export async function compressImage(file, {
  maxEdge = 1440,
  quality = 0.8,
  skipSmall = true
} = {}) {
  if (!file || !Number.isFinite(Number(file.size))) {
    throw new Error("Can't read this file");
  }
  if (file.size > LIMITS.imageBytes) {
    const error = new Error("Image exceeds the 25 MB limit.");
    error.code = "MEDIA_IMAGE_TOO_LARGE";
    throw error;
  }
  if (/gif|svg/i.test(String(file.type || ""))) {
    return { blob: file, width: 0, height: 0, sourceWidth: 0, sourceHeight: 0, mime: file.type, skipped: true };
  }

  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch (error) {
    const failure = new Error(error?.message || "This image format could not be read by the browser. Choose JPEG or PNG.");
    failure.code = "MEDIA_IMAGE_DECODE_FAILED";
    failure.cause = error;
    throw failure;
  }

  try {
    const bitmap = decoded.source;
    const sourceWidth = decoded.width;
    const sourceHeight = decoded.height;
    const sourceEdge = Math.max(sourceWidth, sourceHeight);
    const scale = Math.min(1, maxEdge / Math.max(1, sourceEdge));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    if (skipSmall && file.size < LIMITS.imageCompressionSkipBytes) {
      return { blob: file, width: sourceWidth, height: sourceHeight, sourceWidth, sourceHeight, mime: file.type, skipped: true };
    }

    const canvas = canvasFor(width, height);
    const context = canvas.getContext("2d", { alpha: true, willReadFrequently: true });
    if (!context) throw new Error("Image processing is not available in this browser.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);

    let blob = await canvasBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") {
      let transparent = true;
      try {
        transparent = canvasHasTransparency(context, width, height);
      } catch (error) {
        transparent = true;
      }
      if (!transparent) {
        blob = await canvasBlob(canvas, "image/jpeg", quality);
      } else {
        return { blob: file, width: sourceWidth, height: sourceHeight, sourceWidth, sourceHeight, mime: file.type, skipped: true };
      }
    }

    if (!blob || blob.size >= file.size) {
      return { blob: file, width: sourceWidth, height: sourceHeight, sourceWidth, sourceHeight, mime: file.type, skipped: true };
    }
    return { blob, width, height, sourceWidth, sourceHeight, mime: outputMime(blob, "image/webp"), skipped: false };
  } finally {
    decoded.close?.();
  }
}

export async function makeMediaId(ownerId, sha256) {
  const ownerDigest = await sha256Blob(new Blob([String(ownerId || "local-owner"), "\0", String(sha256 || "")]));
  return "m-" + ownerDigest.slice(0, 32);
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

function extensionFor(mime, fallback = "bin") {
  const extensions = {
    "image/webp": "webp",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/svg+xml": "svg"
  };
  return extensions[mime] || fallback;
}

export async function createImageVariants(file, {
  ownerId = "local-owner",
  quality = "standard"
} = {}) {
  const hash = await sha256Blob(file);
  const sourceName = String(file.name || "upload").replace(/[\\/\0]/g, "_");
  const sourceType = String(file.type || "application/octet-stream");
  const isPreservedFormat = /gif|svg/i.test(sourceType);
  const thumbResult = isPreservedFormat
    ? await compressImage(file, { maxEdge: 360, quality: 0.7 })
    : await compressImage(file, { maxEdge: 360, quality: 0.7 });

  const feedConfig = quality === "high"
    ? { maxEdge: 2048, quality: 0.85 }
    : quality === "data-saver"
      ? { maxEdge: 1080, quality: 0.72 }
      : { maxEdge: 1440, quality: 0.8 };

  const feedResult = isPreservedFormat
    ? await compressImage(file, feedConfig)
    : await compressImage(file, feedConfig);

  const sourceEdge = Math.max(
    Number(feedResult.sourceWidth || feedResult.width) || 0,
    Number(feedResult.sourceHeight || feedResult.height) || 0,
    Number(thumbResult.sourceWidth || thumbResult.width) || 0,
    Number(thumbResult.sourceHeight || thumbResult.height) || 0
  );
  const largeResult = !isPreservedFormat && sourceEdge > 1440
    ? await compressImage(file, { maxEdge: 2048, quality: 0.85 })
    : null;

  const variants = [];
  const objects = new Map();
  const addVariant = (name, result) => {
    const blob = result.blob || file;
    const mime = result.mime || blob.type || sourceType;
    const extension = extensionFor(mime, extensionFor(sourceType));
    const suffix = blob === file ? "original" : name;
    const key = "media/" + String(ownerId).replace(/[^a-zA-Z0-9_-]/g, "_") + "/" + hash + "-" + suffix + "." + extension;
    variants.push({
      name,
      key,
      mime,
      width: Number(result.width) || 0,
      height: Number(result.height) || 0,
      bytes: Number(blob.size) || 0
    });
    if (!objects.has(key)) objects.set(key, blob);
  };

  addVariant("thumb", thumbResult);
  addVariant("feed", feedResult);
  if (largeResult) addVariant("large", largeResult);

  return {
    id: await makeMediaId(ownerId, hash),
    name: sourceName,
    kind: "image",
    mime: sourceType,
    width: Number(feedResult.width) || Number(thumbResult.width) || 0,
    height: Number(feedResult.height) || Number(thumbResult.height) || 0,
    bytesOriginal: Number(file.size) || 0,
    bytesStored: Array.from(objects.values()).reduce((total, blob) => total + (Number(blob.size) || 0), 0),
    sha256: hash,
    variants,
    objects: Array.from(objects.entries()).map(([key, blob]) => ({ key, blob, contentType: blob.type || sourceType }))
  };
}

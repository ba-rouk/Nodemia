const DEFAULTS = Object.freeze({ maxEdge: 1440, quality: 0.8, minBytes: 250 * 1024, maxBytes: 25 * 1024 * 1024 });

function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === "function") return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Image encoding failed.")), type, quality));
}

function hasTransparency(context, width, height) {
  try {
    const pixels = context.getImageData(0, 0, width, height).data;
    for (let index = 3; index < pixels.length; index += 4) if (pixels[index] !== 255) return true;
  } catch (error) { return true; }
  return false;
}

async function encodeVariant(bitmap, edge, quality, originalFile) {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  const transparent = hasTransparency(context, width, height);
  let blob;
  try {
    blob = await canvasBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") throw new Error("WebP encoding is unavailable.");
  } catch (error) {
    blob = transparent ? await canvasBlob(canvas, "image/png") : await canvasBlob(canvas, "image/jpeg", quality);
  }
  if (!blob || blob.size >= originalFile.size) return { blob: originalFile, width: bitmap.width, height: bitmap.height, mime: originalFile.type, bytes: originalFile.size, skipped: true };
  return { blob, width, height, mime: blob.type, bytes: blob.size, skipped: false };
}

export async function compressImage(file, options = {}) {
  if (!(file instanceof Blob)) throw new TypeError("Choose a valid image file.");
  const settings = { ...DEFAULTS, ...options };
  if (file.size > settings.maxBytes) {
    const error = new Error("Images must be 25 MB or smaller.");
    error.code = "IMAGE_TOO_LARGE";
    throw error;
  }
  if (file.size < settings.minBytes || /gif|svg/i.test(file.type)) {
    return { blob: file, skipped: true, reason: file.size < settings.minBytes ? "under-minimum-size" : "animated-or-vector" };
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (cause) {
    const error = new Error("Can't read this file");
    error.code = "IMAGE_DECODE_FAILED";
    error.cause = cause;
    throw error;
  }
  try {
    const variants = {};
    const definitions = [["thumb", 360, 0.7], ["feed", settings.maxEdge, settings.quality]];
    if (settings.includeLarge !== false && settings.maxEdge < 2048 && Math.max(bitmap.width, bitmap.height) > 2048) {
      definitions.push(["large", 2048, 0.85]);
    }
    for (const [name, edge, quality] of definitions) variants[name] = await encodeVariant(bitmap, edge, quality, file);
    return { blob: variants.feed.blob, width: bitmap.width, height: bitmap.height, variants, skipped: Object.values(variants).every(variant => variant.skipped), exifRemoved: true };
  } finally { bitmap.close?.(); }
}

export const IMAGE_COMPRESSION_DEFAULTS = DEFAULTS;

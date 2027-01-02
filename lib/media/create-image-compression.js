function abortError() {
  return typeof DOMException !== "undefined"
    ? new DOMException("Image compression was cancelled.", "AbortError")
    : Object.assign(new Error("Image compression was cancelled."), { name: "AbortError" });
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError();
}

function canvasBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === "function") return canvas.convertToBlob({ type, quality });
  if (typeof canvas.toBlob === "function") {
    return new Promise(resolve => canvas.toBlob(resolve, type, quality));
  }
  return Promise.resolve(null);
}

async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() };
    } catch (orientationError) {
      try {
        const bitmap = await createImageBitmap(file);
        return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() };
      } catch (bitmapError) {
        // Use the browser image decoder below as a compatibility fallback.
      }
    }
  }

  if (typeof Image === "undefined" || typeof URL === "undefined") {
    throw new Error("This browser cannot decode the selected image.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("This image could not be decoded."));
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

async function compressOnMainThread(file, { signal, onProgress, maxSide = 2048, quality = 0.8 }) {
  let decoded;
  try {
    throwIfAborted(signal);
    onProgress(5);
    decoded = await decodeImage(file);
    throwIfAborted(signal);
    const sourceWidth = Number(decoded.width) || 0;
    const sourceHeight = Number(decoded.height) || 0;
    if (!sourceWidth || !sourceHeight) throw new Error("The image has invalid dimensions.");

    const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Canvas image processing is unavailable.");

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(decoded.source, 0, 0, width, height);
    throwIfAborted(signal);
    onProgress(55);

    let output = await canvasBlob(canvas, "image/webp", quality);
    if (!output || output.type !== "image/webp") {
      // JPEG is the fallback format requested for browsers without WebP encoding.
      context.save();
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.restore();
      output = await canvasBlob(canvas, "image/jpeg", quality);
    }
    throwIfAborted(signal);
    onProgress(95);

    if (!output || !/^image\/(?:webp|jpeg)$/.test(output.type) || output.size >= file.size) {
      onProgress(100);
      return {
        blob: file, width: sourceWidth, height: sourceHeight,
        compressed: false, skipped: true,
        reason: "Original kept because compression did not produce a smaller supported image."
      };
    }
    onProgress(100);
    return {
      blob: output, width, height, compressed: true, skipped: false,
      reason: "Compressed on this device. Image orientation was normalised and location metadata removed."
    };
  } finally {
    decoded?.close?.();
  }
}

function compressInWorker(file, { signal, onProgress, maxSide = 2048, quality = 0.8 }) {
  return new Promise((resolve, reject) => {
    let worker = null;
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      worker?.terminate?.();
      callback(value);
    };
    const onAbort = () => finish(reject, abortError());

    try {
      worker = new Worker(new URL("./create-image-compression.worker.js", import.meta.url), {
        type: "module",
        name: "nodemia-image-compression"
      });
      signal?.addEventListener("abort", onAbort, { once: true });
      worker.onmessage = event => {
        const message = event.data || {};
        if (message.type === "progress") {
          onProgress(Math.max(0, Math.min(99, Number(message.progress) || 0)));
          return;
        }
        if (message.type === "error") {
          finish(reject, new Error(message.message || "Image compression failed in the worker."));
          return;
        }
        if (message.type === "result" && message.blob instanceof Blob) {
          onProgress(100);
          finish(resolve, {
            blob: message.blob,
            width: Number(message.width) || 0,
            height: Number(message.height) || 0,
            compressed: !!message.compressed,
            skipped: !message.compressed,
            reason: message.reason || ""
          });
        }
      };
      worker.onerror = event => {
        event.preventDefault?.();
        finish(reject, new Error("The image worker could not start. Falling back to canvas compression."));
      };
      worker.postMessage({ file, maxSide, quality });
    } catch (error) {
      finish(reject, error);
    }
  });
}

export async function compressCreateImage(file, { signal, onProgress = () => {} } = {}) {
  if (!(file instanceof Blob)) throw new Error("A readable image file is required.");
  if (!String(file.type || "").startsWith("image/")) throw new Error("Only images can be compressed.");
  if (/^(?:image\/gif|image\/svg\+xml)$/i.test(file.type)) {
    return { blob: file, width: 0, height: 0, compressed: false, skipped: true, reason: "Animated or vector image kept in its original format." };
  }
  throwIfAborted(signal);
  const connection = typeof navigator !== "undefined" ? navigator.connection : null;
  const slow = connection?.saveData === true
    || /^(slow-2g|2g|3g)$/i.test(String(connection?.effectiveType || ""))
    || (Number(connection?.downlink) > 0 && Number(connection.downlink) < 1.5);
  const profile = slow ? { maxSide: 1600, quality: 0.75 } : { maxSide: 2048, quality: 0.8 };

  if (typeof Worker === "function") {
    try {
      return await compressInWorker(file, { signal, onProgress, ...profile });
    } catch (workerError) {
      if (workerError?.name === "AbortError" || signal?.aborted) throw abortError();
      try {
        const result = await compressOnMainThread(file, { signal, onProgress, ...profile });
        return {
          ...result,
          reason: result.compressed
            ? "Worker unavailable; canvas compression used. Orientation normalised and location metadata removed."
            : result.reason || "Worker unavailable; original file kept."
        };
      } catch (canvasError) {
        if (canvasError?.name === "AbortError" || signal?.aborted) throw abortError();
        onProgress(100);
        return {
          blob: file, width: 0, height: 0, compressed: false, skipped: true,
          reason: "Image compression was unavailable on this device; the original file will be uploaded."
        };
      }
    }
  }

  try {
    return await compressOnMainThread(file, { signal, onProgress, ...profile });
  } catch (error) {
    if (error?.name === "AbortError" || signal?.aborted) throw abortError();
    onProgress(100);
    return {
      blob: file, width: 0, height: 0, compressed: false, skipped: true,
      reason: "Image compression was unavailable on this device; the original file will be uploaded."
    };
  }
}

function abortError() {
  return typeof DOMException !== "undefined"
    ? new DOMException("Image compression was cancelled.", "AbortError")
    : Object.assign(new Error("Image compression was cancelled."), { name: "AbortError" });
}

export function compressCreateImage(file, { signal, onProgress = () => {} } = {}) {
  if (!(file instanceof Blob)) return Promise.reject(new Error("A readable image file is required."));
  if (!String(file.type || "").startsWith("image/")) return Promise.reject(new Error("Only images can be compressed."));
  if (/^(?:image\/gif|image\/svg\+xml)$/i.test(file.type)) {
    return Promise.resolve({ blob: file, width: 0, height: 0, compressed: false, skipped: true, reason: "Animated or vector image kept in its original format." });
  }
  if (signal?.aborted) return Promise.reject(abortError());
  if (typeof Worker === "undefined") {
    return Promise.resolve({ blob: file, width: 0, height: 0, compressed: false, skipped: true, reason: "This browser does not support background image compression." });
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const worker = new Worker(new URL("./create-image-compression.worker.js", import.meta.url), {
      type: "module",
      name: "nodemia-image-compression"
    });
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
      callback(value);
    };
    const onAbort = () => finish(reject, abortError());

    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = event => {
      const message = event.data || {};
      if (message.type === "progress") {
        onProgress(Math.max(0, Math.min(99, Number(message.progress) || 0)));
        return;
      }
      if (message.type === "error") {
        finish(reject, new Error(message.message || "Image compression failed."));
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
      finish(reject, new Error("The background image compressor could not start."));
    };
    worker.postMessage({ file });
  });
}

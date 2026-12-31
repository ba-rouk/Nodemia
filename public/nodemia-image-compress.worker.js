self.onmessage = async event => {
  const { id, file, maxEdge = 2048, quality = 0.8 } = event.data || {};
  try {
    if (!(file instanceof Blob)) throw new Error("The selected image could not be read.");
    if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") {
      throw new Error("Worker image processing is not supported in this browser.");
    }
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d", { alpha: true });
      if (!context) throw new Error("Image processing is not available.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, width, height);
      let output = await canvas.convertToBlob({ type: "image/webp", quality });
      if (output.type !== "image/webp") {
        const pixels = context.getImageData(0, 0, width, height).data;
        let transparent = false;
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i] < 255) { transparent = true; break; }
        }
        if (transparent) throw new Error("WebP encoding is unavailable for this image.");
        output = await canvas.convertToBlob({ type: "image/jpeg", quality });
      }
      self.postMessage({
        id, blob: output, width, height,
        sourceWidth: bitmap.width, sourceHeight: bitmap.height,
        mime: output.type, skipped: !output || output.size >= file.size
      });
    } finally {
      bitmap.close();
    }
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || "Image compression failed.") });
  }
};

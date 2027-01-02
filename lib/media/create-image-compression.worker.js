function progress(value) {
  self.postMessage({ type: "progress", progress: value });
}

self.onmessage = async event => {
  const file = event.data?.file;
  const maxSide = Math.max(800, Math.min(4096, Number(event.data?.maxSide) || 2048));
  const quality = Math.max(0.5, Math.min(0.95, Number(event.data?.quality) || 0.8));
  let bitmap = null;
  try {
    if (!(file instanceof Blob)) throw new Error("The selected image could not be read.");
    if (file.size > 25 * 1024 * 1024) throw new Error("Images must be 25 MB or smaller.");
    if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") {
      throw new Error("Background image compression is unavailable in this browser.");
    }

    progress(5);
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (error) {
      bitmap = await createImageBitmap(file);
    }
    const sourceWidth = Number(bitmap.width) || 0;
    const sourceHeight = Number(bitmap.height) || 0;
    if (!sourceWidth || !sourceHeight) throw new Error("The selected image has invalid dimensions.");

    const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    progress(35);

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    progress(70);

    let output = await canvas.convertToBlob({ type: "image/webp", quality });
    if (!output || output.type !== "image/webp") {
      output = await canvas.convertToBlob({ type: "image/jpeg", quality });
    }
    progress(92);

    if (!output || !/^image\/(?:webp|jpeg)$/.test(output.type)) {
      throw new Error("This browser could not encode the selected image.");
    }
    const compressed = output.size < file.size;
    const result = compressed ? output : file;
    self.postMessage({
      type: "result",
      blob: result,
      width: compressed ? width : sourceWidth,
      height: compressed ? height : sourceHeight,
      compressed,
      reason: compressed ? "" : "The original file was already smaller."
    });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error?.message || "Image compression failed.").slice(0, 180) });
  } finally {
    bitmap?.close?.();
  }
};

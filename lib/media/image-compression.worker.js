self.onmessage = async event => {
  const { requestId, file, maxEdge = 2048, quality = 0.8 } = event.data || {};
  let bitmap = null;
  try {
    if (!file || typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") {
      throw new Error("This browser does not support worker-based image compression.");
    }
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const sourceWidth = bitmap.width || 0;
    const sourceHeight = bitmap.height || 0;
    if (!sourceWidth || !sourceHeight) throw new Error("Image dimensions could not be read.");
    const scale = Math.min(1, Number(maxEdge) / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Image compression canvas is unavailable.");
    context.drawImage(bitmap, 0, 0, width, height);
    let blob = await canvas.convertToBlob({ type: "image/webp", quality: Number(quality) || 0.8 });
    if (!blob || blob.type !== "image/webp") {
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      blob = await canvas.convertToBlob({ type: "image/jpeg", quality: Number(quality) || 0.8 });
    }
    if (!blob) throw new Error("The browser could not encode the compressed image.");
    self.postMessage({ requestId, blob, width, height, sourceWidth, sourceHeight });
  } catch (error) {
    self.postMessage({ requestId, error: String(error?.message || "Image compression failed.") });
  } finally {
    bitmap?.close?.();
  }
};

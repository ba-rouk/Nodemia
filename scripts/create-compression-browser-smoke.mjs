import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const width = 3200;
    const height = 2400;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas is unavailable in the browser test.");
    const image = context.createImageData(width, height);
    let seed = 0x12345678;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const offset = (y * width + x) * 4;
        const texture = seed >>> 24;
        const light = (x * 3 + y * 5) & 63;
        image.data[offset] = (texture + light) & 255;
        image.data[offset + 1] = (texture * 3 + light) & 255;
        image.data[offset + 2] = (texture * 7 + light) & 255;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    const input = await new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not create the large test photo.")), "image/jpeg", 0.98);
    });
    if (input.size <= 5 * 1024 * 1024) throw new Error("Generated test image was not larger than 5 MB.");
    const file = new File([input], "create-flow-large-photo.jpg", { type: "image/jpeg" });
    const id = crypto.randomUUID();
    const output = await new Promise((resolve, reject) => {
      const worker = new Worker("/nodemia-image-compress.worker.js");
      const finish = (fn, value) => { worker.terminate(); fn(value); };
      worker.onmessage = event => {
        const data = event.data || {};
        if (data.id !== id) return;
        if (data.error) finish(reject, new Error(data.error));
        else finish(resolve, data);
      };
      worker.onerror = event => finish(reject, new Error(event.message || "Compression worker failed."));
      worker.postMessage({ id, file, maxEdge: 2048, quality: 0.8 });
    });
    return {
      before: input.size,
      after: output.blob?.size || 0,
      width: output.width,
      height: output.height,
      mime: output.mime,
      skipped: !!output.skipped
    };
  });
  assert.ok(result.before > 5 * 1024 * 1024, "Input image must exceed 5 MB.");
  assert.ok(result.after > 0 && result.after <= result.before, "Compressed output must not exceed the original.");
  assert.equal(result.skipped, false, "The generated large image should compress successfully in Chromium.");
  assert.ok(Math.max(result.width, result.height) <= 2048, "Compressed image longest edge must be at most 2048px.");
  const format = bytes => (bytes / (1024 * 1024)).toFixed(2) + " MB";
  process.stdout.write(
    "5MB+ image worker test passed: " + format(result.before) + " -> " + format(result.after) +
    " (" + result.width + "x" + result.height + ", " + result.mime + ").\n"
  );
} finally {
  await browser.close();
}

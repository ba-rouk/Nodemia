export const MEDIA_LIMITS = Object.freeze({
  imageBytes: 25 * 1024 * 1024,
  videoBytes: 500 * 1024 * 1024,
  videoSeconds: 90,
  postItems: 10,
  uploadUrlSeconds: 900,
  workerTimeoutMs: 10 * 60 * 1000,
  workerRetries: 2,
  queueConcurrency: 1,
});

export function isAllowedImageMime(value) {
  return ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"].includes(String(value || "").toLowerCase());
}

export function isAllowedVideoMime(value) {
  return ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/3gpp", "video/3gpp2"].includes(String(value || "").toLowerCase());
}

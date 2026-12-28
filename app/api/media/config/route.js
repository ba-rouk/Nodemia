import { getStorageMode, getStorageHealth } from "../../../../lib/media/storage-server";
import { hasMediaAdminKey } from "../../../../lib/media/supabase-server";
import { MEDIA_LIMITS } from "../../../../lib/media/limits";

export const runtime = "nodejs";

export async function GET() {
  try {
    const mode = getStorageMode();
    const health = await getStorageHealth();
    const ready = health.ready === true;
    const response = {
      mode,
      provider: health.provider || mode,
      deliveryMode: health.deliveryMode || (mode === "bridge" ? "private-signed-urls" : mode),
      browserUploadCorsRequired: health.browserUploadCorsRequired === true,
      staticOnly: mode === "static",
      storageReady: ready,
      storageError: ready ? "" : health.error || "Media storage is not ready.",
      keepOriginals: process.env.KEEP_ORIGINALS === "true",
      storageQuotaBytes: Math.max(1, Number(process.env.STORAGE_QUOTA_BYTES) || 2 * 1024 * 1024 * 1024),
      serverWritesReady: mode !== "static" && hasMediaAdminKey() && ready,
      videoProcessingReady: mode !== "static" && hasMediaAdminKey() && ready,
      limits: {
        imageBytes: MEDIA_LIMITS.imageBytes,
        videoBytes: MEDIA_LIMITS.videoBytes,
        videoSeconds: MEDIA_LIMITS.videoSeconds,
        postItems: MEDIA_LIMITS.postItems,
      },
    };
    return Response.json(response, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error.message || "Media storage is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

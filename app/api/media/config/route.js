import { getStorageMode } from "../../../../lib/media/storage-server";
import { MEDIA_LIMITS } from "../../../../lib/media/limits";

export const runtime = "nodejs";

export async function GET() {
  try {
    const mode = getStorageMode();
    return Response.json({
      mode,
      staticOnly: mode === "static",
      keepOriginals: process.env.KEEP_ORIGINALS === "true",
      storageQuotaBytes: Math.max(1, Number(process.env.STORAGE_QUOTA_BYTES) || 2 * 1024 * 1024 * 1024),
      serverWritesReady: mode !== "static" && !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      videoProcessingReady: mode !== "static" && !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      limits: {
        imageBytes: MEDIA_LIMITS.imageBytes,
        videoBytes: MEDIA_LIMITS.videoBytes,
        videoSeconds: MEDIA_LIMITS.videoSeconds,
        postItems: MEDIA_LIMITS.postItems,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error.message || "Media storage is not configured." }, { status: 503 });
  }
}

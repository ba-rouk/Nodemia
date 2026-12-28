import { requireMediaUser, getOwnedMedia } from "../../../../../lib/media/api-utils";
import { createMediaAdminClient, jsonError } from "../../../../../lib/media/supabase-server";

export const runtime = "nodejs";

export async function POST(request, context) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const { id } = await context.params;
  const row = await getOwnedMedia(auth.supabase, auth.user.id, id).catch(() => null);
  if (!row) return jsonError("Media not found.", 404);
  if (row.kind !== "video" || row.status !== "failed") return jsonError("Only failed video uploads can be retried.", 409);

  const admin = createMediaAdminClient();
  const now = new Date().toISOString();
  const { error: queueError } = await admin.from("media_processing_jobs").upsert({
    media_id: row.id, owner_id: auth.user.id, status: "queued", attempts: 0,
    available_at: now, locked_at: null, last_error: null, updated_at: now,
  }, { onConflict: "media_id" });
  if (queueError) return jsonError(queueError.message, 500);
  const { error } = await admin.from("media").update({ status: "processing", error: null })
    .eq("id", row.id).eq("owner_id", auth.user.id);
  if (error) return jsonError(error.message, 500);
  return Response.json({ id: row.id, status: "processing" }, { status: 202 });
}

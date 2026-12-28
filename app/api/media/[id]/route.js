import { requireMediaUser, getOwnedMedia, presentMedia } from "../../../../lib/media/api-utils";
import { createMediaAdminClient, jsonError } from "../../../../lib/media/supabase-server";
import { deleteObject } from "../../../../lib/media/storage-server";

export const runtime = "nodejs";

export async function GET(request, context) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const { id } = await context.params;
  const row = await getOwnedMedia(auth.supabase, auth.user.id, id).catch(() => null);
  if (!row) return jsonError("Media not found.", 404);
  return Response.json({ media: await presentMedia(row) }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request, context) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const { id } = await context.params;
  const row = await getOwnedMedia(auth.supabase, auth.user.id, id).catch(() => null);
  if (!row) return jsonError("Media not found.", 404);
  if (Number(row.refs || 0) > 0) return jsonError("This media is still used by a post, story or saved item.", 409);

  const keys = new Set([row.object_key, row.original_key, row.poster_key, ...Object.values(row.variants || {}).map(value => value?.key)].filter(Boolean));
  const failures = [];
  for (const key of keys) {
    try { await deleteObject(key); } catch (error) { failures.push(String(error?.message || error)); }
  }
  if (failures.length) return jsonError("Media deletion was incomplete. Retry after checking storage connectivity.", 503);
  const admin = createMediaAdminClient();
  const { error } = await admin.from("media").update({
    status: "deleted", bytes_stored: 0, bytes_reserved: 0, object_key: null, original_key: null, poster_key: null,
  }).eq("id", row.id).eq("owner_id", auth.user.id);
  if (error) return jsonError(error.message, 500);
  return Response.json({ deleted: true });
}

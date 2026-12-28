import { Readable } from "node:stream";
import { requireMediaUser, getOwnedMedia, messageFromError } from "../../../../../lib/media/api-utils";
import { jsonError } from "../../../../../lib/media/supabase-server";
import { deleteObject, putObjectStream } from "../../../../../lib/media/storage-server";

export const runtime = "nodejs";
export const maxDuration = 600;

export async function PUT(request, context) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const { id } = await context.params;
  const slotName = new URL(request.url).searchParams.get("slot") || "";
  const row = await getOwnedMedia(auth.supabase, auth.user.id, id).catch(() => null);
  if (!row || row.status !== "uploading") return jsonError("This upload is no longer available.", 404);

  const slot = row.variants?.[slotName];
  if (!slot?.key || !Number.isSafeInteger(Number(slot.bytes))) return jsonError("The upload slot is invalid.", 400);
  const length = Number(request.headers.get("content-length") || 0);
  if (!Number.isSafeInteger(length) || length < 1 || length > Number(slot.bytes)) return jsonError("The uploaded file exceeds its reserved size.", 413);
  if (!request.body) return jsonError("The upload body is empty.", 400);

  try {
    const stream = Readable.fromWeb(request.body);
    const stored = await putObjectStream(slot.key, stream, {
      contentType: slot.mime,
      contentLength: length,
    });
    if (stored.bytes !== length) {
      await deleteObject(slot.key).catch(() => {});
      return jsonError("The uploaded file size changed during transfer.", 413);
    }
    return Response.json({ uploaded: true, slot: slotName, bytes: stored.bytes }, { status: 201 });
  } catch (error) {
    return jsonError(messageFromError(error), 500);
  }
}

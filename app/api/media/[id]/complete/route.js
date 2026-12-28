import { requireMediaUser, getOwnedMedia, presentMedia, messageFromError } from "../../../../../lib/media/api-utils";
import { createMediaAdminClient, jsonError } from "../../../../../lib/media/supabase-server";
import { headObject, readObjectPrefix } from "../../../../../lib/media/storage-server";

export const runtime = "nodejs";

function detectImageMime(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP") return "image/webp";
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(bytes.toString("ascii",0,6))) return "image/gif";
  return "";
}
function validVideoContainer(bytes, mime) {
  const mp4 = bytes.length >= 12 && bytes.toString("ascii",4,8) === "ftyp";
  const webm = bytes.length >= 4 && bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  return mime === "video/webm" || mime === "video/x-matroska" ? webm : mp4;
}

export async function POST(request, context) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const { id } = await context.params;
  const row = await getOwnedMedia(auth.supabase, auth.user.id, id).catch(() => null);
  if (!row) return jsonError("Media not found.", 404);
  if (row.status === "ready" || row.status === "processing") return Response.json({ media: await presentMedia(row) }, { headers: { "Cache-Control": "no-store" } });
  if (row.status !== "uploading") return jsonError("This media upload cannot be completed.", 409);

  let dimensions = {};
  if (row.kind === "image") {
    try { dimensions = await request.json(); } catch { dimensions = {}; }
  }
  const width = Math.max(0, Math.min(100000, Math.trunc(Number(dimensions.width) || 0)));
  const height = Math.max(0, Math.min(100000, Math.trunc(Number(dimensions.height) || 0)));
  const slots = row.variants && typeof row.variants === "object" ? row.variants : {};
  const names = Object.keys(slots);
  if (!names.length) return jsonError("The media upload plan is missing.", 409);
  let bytesStored = 0, feedMime = row.mime;
  try {
    for (const name of names) {
      const slot = slots[name];
      const head = await headObject(slot.key);
      if (head.bytes !== Number(slot.bytes) || head.bytes <= 0) {
        return jsonError("A media variant is incomplete or differs from its reserved size. Retry the upload.", 409, { slot: name });
      }
      const prefix = await readObjectPrefix(slot.key, 32);
      if (row.kind === "image") {
        const detected = detectImageMime(prefix);
        if (!detected || detected !== slot.mime) return jsonError("The uploaded image content does not match its declared format.", 415, { slot: name });
        if (name === "feed") feedMime = detected;
      } else if (name === "source" && !validVideoContainer(prefix, slot.mime)) {
        return jsonError("The uploaded video container is invalid or does not match its file format.", 415);
      }
      bytesStored += head.bytes;
    }
  } catch (error) {
    return jsonError(messageFromError(error), 409);
  }

  const admin = createMediaAdminClient();
  if (row.kind === "video") {
    const { error: queueError } = await admin.from("media_processing_jobs").upsert({
      media_id: row.id, owner_id: auth.user.id, status: "queued", attempts: 0,
      available_at: new Date().toISOString(), locked_at: null, last_error: null, updated_at: new Date().toISOString(),
    }, { onConflict: "media_id" });
    if (queueError) return jsonError(queueError.message, 500);
    const { data, error } = await admin.from("media").update({
      status: "processing", bytes_stored: bytesStored, error: null,
    }).eq("id", row.id).eq("owner_id", auth.user.id).select("*").single();
    if (error) return jsonError(error.message, 500);
    return Response.json({ media: await presentMedia(data) }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  const originalRetentionDays = Math.max(1, Math.min(90, Number(process.env.KEEP_ORIGINALS_DAYS) || 7));
  const expiresAt = row.original_key && process.env.KEEP_ORIGINALS === "true"
    ? new Date(Date.now() + originalRetentionDays * 86400000).toISOString()
    : null;
  const { data, error } = await admin.from("media").update({
    status: "ready", mime: feedMime, width: width || null, height: height || null,
    bytes_stored: bytesStored, bytes_reserved: bytesStored,
    expires_at: expiresAt, error: null,
  }).eq("id", row.id).eq("owner_id", auth.user.id).select("*").single();
  if (error) return jsonError(error.message, 500);
  return Response.json({ media: await presentMedia(data) }, { status: 200, headers: { "Cache-Control": "no-store" } });
}

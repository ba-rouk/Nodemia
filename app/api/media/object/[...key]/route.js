import { Readable } from "node:stream";
import { createMediaAdminClient } from "../../../../../lib/media/supabase-server";
import { getObjectInfo, getObjectRange } from "../../../../../lib/media/storage-server";

export const runtime = "nodejs";

export async function GET(request, context) {
  const { key: parts = [] } = await context.params;
  const key = parts.map(value => decodeURIComponent(value)).join("/");
  if (!key || key.includes("..") || key.startsWith("/")) return new Response("Not found", { status: 404 });

  const admin = createMediaAdminClient();
  const { data: rows, error } = await admin.from("media").select("id,kind,mime,object_key,poster_key,variants,status")
    .eq("status", "ready").or("object_key.eq." + key + ",poster_key.eq." + key).limit(1);
  if (error || !rows?.length) return new Response("Not found", { status: 404 });
  const row = rows[0];
  const isMain = row.object_key === key;
  const isPoster = row.poster_key === key;
  const variant = Object.values(row.variants || {}).find(value => value?.key === key);
  if (!isMain && !isPoster && !variant) return new Response("Not found", { status: 404 });
  const contentType = isMain ? row.mime || "application/octet-stream" : isPoster ? "image/jpeg" : variant?.mime || "application/octet-stream";

  try {
    const info = await getObjectInfo(key);
    const range = request.headers.get("range");
    const headers = {
      "Accept-Ranges": "bytes",
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(info.size),
      "X-Content-Type-Options": "nosniff",
    };
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + info.size } });
      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : info.size - 1;
      if (!match[1] && match[2]) {
        const suffix = Math.min(Number(match[2]), info.size);
        start = info.size - suffix; end = info.size - 1;
      }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= info.size || end < start) {
        return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + info.size } });
      }
      end = Math.min(end, info.size - 1);
      const length = end - start + 1;
      const stream = Readable.toWeb(getObjectRange(key, start, end));
      return new Response(stream, { status: 206, headers: { ...headers, "Content-Length": String(length), "Content-Range": "bytes " + start + "-" + end + "/" + info.size } });
    }
    return new Response(Readable.toWeb(getObjectRange(key, 0, info.size - 1)), { status: 200, headers });
  } catch (error) {
    return new Response(error?.message || "Media unavailable", { status: 503 });
  }
}

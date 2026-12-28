import "server-only";

import { authenticateMediaRequest, jsonError } from "./supabase-server";
import { getUrl } from "./storage-server";

export async function requireMediaUser(request) {
  const auth = await authenticateMediaRequest(request);
  if (auth.error) return { response: jsonError(auth.error, auth.status) };
  return auth;
}

export async function getOwnedMedia(supabase, ownerId, mediaId) {
  const { data, error } = await supabase.from("media")
    .select("*").eq("id", String(mediaId)).eq("owner_id", ownerId).neq("status", "deleted").maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function presentMedia(row) {
  if (!row) return null;
  const variants = row.variants && typeof row.variants === "object" ? row.variants : {};
  const url = row.status === "ready" && row.object_key ? await getUrl(row.object_key) : "";
  const thumbKey = row.poster_key || variants.thumb?.key || variants.poster?.key || "";
  const thumbUrl = row.status === "ready" && thumbKey ? await getUrl(thumbKey) : "";
  const largeVariant = variants.large?.key
    ? {
      url: row.status === "ready" ? await getUrl(variants.large.key) : "",
      mime: variants.large.mime,
      width: Number(variants.large.width || 0),
      height: Number(variants.large.height || 0),
    }
    : null;
  const feedWidth = Number(variants.feed?.width || row.width || 0);
  const srcSet = url && feedWidth
    ? [
      url + " " + feedWidth + "w",
      ...(largeVariant?.url && largeVariant.width ? [largeVariant.url + " " + largeVariant.width + "w"] : []),
    ].join(", ")
    : "";
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    processingMode: row.processing_mode || "",
    mime: row.mime,
    width: row.width || 0,
    height: row.height || 0,
    duration: row.duration_sec || 0,
    bytes: Number(row.bytes_stored || row.bytes_reserved || row.bytes_original || 0),
    originalBytes: Number(row.bytes_original || 0),
    storedBytes: Number(row.bytes_stored || row.bytes_reserved || 0),
    url,
    srcSet,
    thumbUrl,
    error: row.status === "failed" ? row.error || "Media processing failed." : "",
    createdAt: row.created_at,
    variants: largeVariant ? { large: largeVariant } : {},
  };
}

export function parseContentRange(value) {
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/.exec(String(value || ""));
  if (!match) return null;
  const start = Number(match[1]), end = Number(match[2]), total = Number(match[3]);
  if (![start,end,total].every(Number.isSafeInteger) || start < 0 || end < start || total <= end) return null;
  return { start, end, total };
}

export function messageFromError(error) {
  return String(error?.message || error || "Media request failed.").slice(0, 800);
}

import { requireMediaUser, presentMedia } from "../../../lib/media/api-utils";
import { jsonError } from "../../../lib/media/supabase-server";

export const runtime = "nodejs";

export async function GET(request) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const url = new URL(request.url);
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 100));
  const offset = Math.max(0, Math.min(1000000, Number(url.searchParams.get("offset")) || 0));
  const { data, error } = await auth.supabase.from("media").select("*")
    .eq("owner_id", auth.user.id).neq("status", "deleted")
    .order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  if (error) return jsonError(error.message, 500);
  try {
    const items = await Promise.all((data || []).map(presentMedia));
    return Response.json({ items, nextOffset: items.length === limit ? offset + limit : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error.message || "Could not load your media.", 500);
  }
}

import { requireMediaUser } from "../../../../../lib/media/api-utils";
import { jsonError } from "../../../../../lib/media/supabase-server";

export const runtime = "nodejs";

export async function POST(request, context) {
  const auth = await requireMediaUser(request);
  if (auth.response) return auth.response;
  const { id } = await context.params;
  let body;
  try { body = await request.json(); } catch { return jsonError("Invalid reference adjustment.", 400); }
  const delta = Number(body.delta);
  if (delta !== 1 && delta !== -1) return jsonError("Reference adjustment must be +1 or -1.", 400);
  const { data, error } = await auth.supabase.rpc("adjust_media_refs", { p_media_id: id, p_delta: delta });
  if (error) return jsonError(error.message, 409);
  return Response.json({ refs: data });
}

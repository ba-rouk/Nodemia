import { serveSlug } from "../../../lib/sites/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request, context) { const params = await context.params; return serveSlug(request, params.slug); }
export async function HEAD(request, context) { const params = await context.params; return serveSlug(request, params.slug); }

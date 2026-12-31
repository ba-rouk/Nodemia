import { addCallSignal } from "../../../../../lib/calls/actions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request, context) { const params = await context.params; return addCallSignal(request, params.callId); }

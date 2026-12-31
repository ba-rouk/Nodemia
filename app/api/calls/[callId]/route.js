import { getCall, transitionCall } from "../../../../lib/calls/actions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request, context) { const params = await context.params; return getCall(request, params.callId); }
export async function PATCH(request, context) { const params = await context.params; return transitionCall(request, params.callId); }

import { listCalls, startCall } from "../../../lib/calls/actions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request) { return listCalls(request); }
export async function POST(request) { return startCall(request); }

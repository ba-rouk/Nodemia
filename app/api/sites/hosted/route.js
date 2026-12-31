import { serveHost } from "../../../../lib/sites/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request) { return serveHost(request); }
export async function HEAD(request) { return serveHost(request); }

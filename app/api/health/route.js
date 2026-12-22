export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  return Response.json({
    ok: true,
    version: process.env.APP_VERSION || "1.1.0",
    routes: ["GET /api/health", "GET|POST|PUT|PATCH|DELETE /api/* (JSON 404)"],
  }, { status: 200, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
}

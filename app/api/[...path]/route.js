export const dynamic = "force-dynamic";
export const revalidate = 0;
function missing() {
  return Response.json({ error: "API endpoint not found.", code: "NOT_FOUND" }, {
    status: 404, headers: { "Cache-Control": "no-store" },
  });
}
export const GET = missing;
export const POST = missing;
export const PUT = missing;
export const PATCH = missing;
export const DELETE = missing;
export const OPTIONS = missing;

export async function GET() {
  return Response.json({
    ok: true,
    buildCommit: process.env.RENDER_GIT_COMMIT || process.env.SOURCE_VERSION || process.env.NEXT_PUBLIC_BUILD_COMMIT || "unknown",
    flags: {
      createFlow: process.env.FEATURE_CREATE_FLOW !== "false",
      audio: process.env.FEATURE_AUDIO === "true",
      publishSite: process.env.FEATURE_PUBLISH_SITE === "true",
      calls: process.env.FEATURE_CALLS === "true",
    }
  }, {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

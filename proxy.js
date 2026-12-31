import { NextResponse } from "next/server";

export function proxy(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.next();
  const host = String(request.headers.get("host") || request.nextUrl.hostname).split(":")[0].toLowerCase();
  const appHost = String(process.env.APP_HOST || process.env.RENDER_EXTERNAL_HOSTNAME || process.env.VERCEL_URL || "")
    .replace(/^https?:\/\//, "").split("/")[0].split(":")[0].toLowerCase();
  const base = String(process.env.PUBLIC_BASE_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase();
  const onSiteSubdomain = !!base && host.endsWith("." + base) && host !== base;
  const onCustomDomain = !!appHost && host !== appHost && !host.endsWith(".localhost");
  if (!onSiteSubdomain && !onCustomDomain) return NextResponse.next();
  const destination = request.nextUrl.clone();
  destination.pathname = "/api/sites/hosted";
  destination.search = "";
  return NextResponse.rewrite(destination);
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"]
};

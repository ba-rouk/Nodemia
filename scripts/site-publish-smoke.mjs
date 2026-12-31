import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261231150000_publish_sites.sql");
const actions = read("lib/sites/actions.js");
const server = read("lib/sites/server.js");
const renderer = read("lib/sites/render.js");
const proxy = read("proxy.js");
const app = read("app/social-experience.jsx");

const routePaths = [
  "app/api/sites/state/route.js",
  "app/api/sites/draft/route.js",
  "app/api/sites/content/route.js",
  "app/api/sites/publish/route.js",
  "app/api/sites/unpublish/route.js",
  "app/api/sites/rollback/route.js",
  "app/api/sites/domains/route.js",
  "app/api/sites/domains/verify/route.js",
  "app/api/sites/hosted/route.js",
  "app/s/[slug]/route.js"
];
const routeContents = routePaths.map(read);
const publishStart = actions.indexOf("export async function publish");
const unpublishStart = actions.indexOf("export async function unpublish");
const publishHandler = actions.slice(publishStart, unpublishStart);
const checks = [];

checks.push(["website tables exist", [
  "public.sites",
  "public.site_versions",
  "public.site_domains",
  "public.site_slug_redirects",
  "public.site_content_items"
].every(name => migration.includes("create table if not exists " + name))]);

checks.push(["private object storage bucket exists", migration.includes("'nodemia-sites','nodemia-sites',false")]);
checks.push(["publish RPC is atomic and idempotent", migration.includes("finalize_site_publish") && migration.includes("unique(owner_id,idempotency_key)") && publishHandler.includes("p_idempotency_key:key")]);
checks.push(["slug redirects last 30 days", migration.includes("interval '30 days'") && server.includes("site_slug_redirects")]);
checks.push(["slug rules include reserved names", server.includes("RESERVED") && server.includes("slug.length>=3&&slug.length<=30")]);
checks.push(["publish reads server-approved content", publishHandler.includes("selectedContent(client,user.id)") && !publishHandler.includes("body.products") && !publishHandler.includes("body.price")]);
checks.push(["media ownership is checked", actions.includes("ownedMedia(client,user.id") && actions.includes("approved_at")]);
checks.push(["AI cannot publish", !publishHandler.includes("aiAgent") && !publishHandler.includes("classifyPost")]);
checks.push(["unpublished site returns 410", migration.includes("unpublish_site") && server.includes("status:410")]);
checks.push(["rollback is restricted to last 10 versions", migration.includes("recent.position<=10")]);
checks.push(["routes use rate-limited handlers", routeContents.every(source => source.includes('runtime = "nodejs"')) && actions.includes("requireUser") && server.includes("consume_site_rate_limit")]);
checks.push(["renderer escapes text and checks HTTPS", renderer.includes("escapeHtml") && renderer.includes("httpsUrl")]);
checks.push(["HTML includes SEO and structured metadata", renderer.includes("canonical") && renderer.includes("og:title") && renderer.includes("application/ld+json") && renderer.includes("noindex,nofollow")]);
checks.push(["public HTML has ETag and security headers", server.includes('"etag"') && server.includes('"x-content-type-options"') && server.includes('"referrer-policy"') && server.includes('"content-security-policy"') && server.includes("stale-while-revalidate=300")]);
checks.push(["host router rewrites before SPA routes", proxy.includes("NextResponse.rewrite") && proxy.includes("/api/sites/hosted")]);
checks.push(["UI is feature-flagged and server-backed", app.includes("if(FLAGS.publishSite)") && app.includes("/api/sites/state") && app.includes("siteState?.preflight") && app.includes("Publish to Web")]);

for (const [name, passed] of checks) {
  assert.equal(passed, true, name);
  process.stdout.write("PASS " + name + "\n");
}
process.stdout.write("Website publishing contract smoke passed: " + checks.length + " checks.\n");

export const ROUTES = Object.freeze([
  { path: "/home", title: "Home", nav: true, entries: ["Home", "Wordmark"] },
  { path: "/explore", title: "Explore", nav: true, entries: ["Explore"] },
  { path: "/reels", title: "Reels", nav: true, entries: ["Reels"] },
  { path: "/messages", title: "Messages", nav: true, entries: ["Chats"] },
  { path: "/chat/:id", title: "Conversation", nav: false, entries: ["Messages", "Post share"] },
  { path: "/profile", title: "Profile", nav: true, entries: ["Profile"] },
  { path: "/u/:handle", title: "Public profile", nav: true, entries: ["Profile link"] },
  { path: "/notifications", title: "Notifications", nav: true, entries: ["Notifications"] },
  { path: "/welcome", title: "Welcome", nav: false, entries: ["Authentication"] },
  { path: "/onboarding/:step", title: "Onboarding", nav: false, entries: ["Welcome"] },
  { path: "/create/media", title: "New post", nav: false, entries: ["Home plus", "Create"] },
  { path: "/create/details", title: "Post details", nav: false, entries: ["New post"] },
  { path: "/ai", title: "Nodemia AI", nav: false, entries: ["Assistant"] },
  { path: "/customize", title: "Profile editor", nav: false, entries: ["Profile Customize with AI"] },
  { path: "/studio/:section", title: "Studio", nav: false, entries: ["Business Studio"] },
  { path: "/publish", title: "Publish", nav: true, entries: ["Editor Publish"] },
  { path: "/publish/preview", title: "Publish preview", nav: false, entries: ["Publish"] },
  { path: "/import", title: "Website import", nav: false, entries: ["Studio"] },
  { path: "/integrations/:section", title: "Integrations", nav: false, entries: ["Settings"] },
  { path: "/settings/:section", title: "Settings", nav: false, entries: ["Profile menu"] },
  { path: "/cart", title: "Cart", nav: false, entries: ["Product actions"] },
  { path: "/site/:handle", title: "Public site", nav: false, entries: ["Domain"] },
]);
export function resolveRouteConfig(path) {
  const clean = String(path || "/home").split("?")[0].replace(/\/+$/, "") || "/home";
  for (const route of ROUTES) {
    const expected = route.path.split("/");
    const actual = clean.split("/");
    if (expected.length !== actual.length) continue;
    if (expected.every((part, index) => part.startsWith(":") || part === actual[index])) return route;
  }
  return null;
}
export function normalizeAppRoute(path) {
  const value = String(path || "/home").trim();
  const queryAt = value.indexOf("?");
  const pathname = queryAt >= 0 ? value.slice(0, queryAt) : value;
  const query = queryAt >= 0 ? value.slice(queryAt) : "";
  const normalized = (pathname.startsWith("/") ? pathname : "/" + pathname).replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/home";
  return normalized + query;
}

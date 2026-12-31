export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function httpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : "";
  } catch { return ""; }
}

function linkRows(links) {
  return (Array.isArray(links) ? links : []).slice(0, 5).map(link => {
    const href = httpsUrl(link?.url);
    return href ? '<a class="link" rel="nofollow" href="' + escapeHtml(href) + '">' + escapeHtml(link.label || "Open link") + '</a>' : "";
  }).join("");
}

function mediaRows(items, title) {
  return (Array.isArray(items) ? items : []).slice(0, 10).map(item => {
    const src = httpsUrl(item?.url);
    if (!src) return "";
    return item.kind === "video"
      ? '<video controls playsinline preload="metadata" src="' + escapeHtml(src) + '"></video>'
      : '<img loading="lazy" src="' + escapeHtml(src) + '" alt="' + escapeHtml(title || "Post image") + '">';
  }).join("");
}

export function renderSiteHtml({ design, posts = [], products = [], canonicalUrl }) {
  const profile = design.profile || {};
  const seo = design.seo || {};
  const sections = new Set(Array.isArray(design.sections) ? design.sections : []);
  const title = String(seo.title || profile.displayName || "Nodemia creator").slice(0, 120);
  const description = String(seo.description || profile.bio || "").slice(0, 320);
  const avatar = httpsUrl(profile.avatarUrl);
  const schema = {
    "@context": "https://schema.org",
    "@type": profile.accountType === "Business" ? "Organization" : "Person",
    name: profile.displayName || "Creator",
    url: canonicalUrl,
    ...(avatar ? { image: avatar } : {}),
    ...(description ? { description } : {})
  };
  if (products.length) schema.hasOfferCatalog = {
    "@type": "OfferCatalog",
    name: "Catalogue",
    itemListElement: products.map(product => ({
      "@type": "OfferCatalog",
      name: product.title,
      itemListElement: [{
        "@type": "Offer",
        priceCurrency: product.currency,
        price: Number(product.priceAmount),
        availability: product.stock === null || Number(product.stock) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        itemOffered: { "@type": "Product", name: product.title, description: product.description || "" }
      }]
    }))
  };
  const jsonLd = JSON.stringify(schema).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const about = sections.has("about") && profile.bio
    ? '<section><h2>About</h2><p>' + escapeHtml(profile.bio) + '</p></section>' : "";
  const postSection = sections.has("posts")
    ? '<section><h2>Posts</h2>' + (posts.length
      ? '<div class="grid">' + posts.map(post =>
        '<article class="post"><div class="media">' + mediaRows(post.media, post.title) +
        '</div><div class="copy"><h3>' + escapeHtml(post.title || "Post") + '</h3><p>' +
        escapeHtml(post.caption || "") + '</p>' + linkRows(post.links) + '</div></article>'
      ).join("") + '</div>' : '<p class="muted">No posts selected.</p>') + '</section>' : "";
  const productSection = sections.has("catalogue")
    ? '<section><h2>Catalogue</h2>' + (products.length
      ? '<div class="grid">' + products.map(product => {
        const image = httpsUrl(product.imageUrl);
        return '<article class="product">' +
          (image ? '<img loading="lazy" src="' + escapeHtml(image) + '" alt="' + escapeHtml(product.title) + '">' : "") +
          '<div class="copy"><h3>' + escapeHtml(product.title) + '</h3><p>' +
          escapeHtml(product.description || "") + '</p><p class="price">' +
          escapeHtml(product.currency) + ' ' + escapeHtml(Number(product.priceAmount).toLocaleString("en")) +
          (product.unit ? ' / ' + escapeHtml(product.unit) : "") + '</p>' +
          (product.stock === null ? "" : '<p class="muted">' + (Number(product.stock) > 0 ? "In stock" : "Out of stock") + '</p>') +
          linkRows(product.links) + '</div></article>';
      }).join("") + '</div>' : '<p class="muted">No approved catalogue items.</p>') + '</section>' : "";
  const contact = sections.has("contact") && httpsUrl(profile.website)
    ? '<section><h2>Contact</h2><a class="link" href="' + escapeHtml(httpsUrl(profile.website)) + '" rel="nofollow">Website</a></section>' : "";
  const robots = seo.indexable === true ? "index,follow" : "noindex,nofollow";
  const tokenBlock = ':root{--studio-bg:#0B0E13;--studio-surface:#1B1F26;--studio-surface-2:#262B33;--studio-text:#F5F5F5;--studio-muted:#A8A8A8;--studio-border:rgba(255,255,255,.12);--studio-accent:#10B981}';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escapeHtml(title) + '</title><meta name="description" content="' + escapeHtml(description) + '">' +
    '<meta name="robots" content="' + robots + '"><link rel="canonical" href="' + escapeHtml(canonicalUrl) + '">' +
    '<meta property="og:type" content="profile"><meta property="og:title" content="' + escapeHtml(title) + '">' +
    '<meta property="og:description" content="' + escapeHtml(description) + '">' +
    (avatar ? '<meta property="og:image" content="' + escapeHtml(avatar) + '">' : "") +
    '<script type="application/ld+json">' + jsonLd + '</script><style>' + tokenBlock +
    '*{box-sizing:border-box}html,body{margin:0;background:var(--studio-bg);color:var(--studio-text);font-family:Inter,system-ui,sans-serif}' +
    'a{color:inherit}.shell{width:min(1040px,calc(100% - 32px));margin:auto;padding:28px 0 60px}' +
    '.hero,section{border:1px solid var(--studio-border);border-radius:20px;background:var(--studio-surface)}' +
    '.hero{display:flex;align-items:center;gap:18px;padding:24px}.avatar{width:84px;height:84px;flex:0 0 84px;border-radius:50%;object-fit:cover;background:var(--studio-surface-2)}' +
    'h1{margin:0;font-size:clamp(24px,5vw,42px);letter-spacing:-.04em}.handle,.muted{color:var(--studio-muted)}' +
    'section{margin-top:18px;padding:22px}h2{margin:0 0 16px;font-size:21px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px}' +
    '.post,.product{min-width:0;overflow:hidden;border:1px solid var(--studio-border);border-radius:16px;background:var(--studio-surface-2)}' +
    '.media{display:grid;gap:2px}.media img,.media video,.product>img{display:block;width:100%;max-height:440px;object-fit:contain;background:var(--studio-bg)}' +
    '.product>img{aspect-ratio:4/3;object-fit:cover}.copy{padding:15px}h3{margin:0;font-size:17px}p{line-height:1.6;overflow-wrap:anywhere}.price{font-weight:700}' +
    '.link{display:inline-flex;min-height:44px;align-items:center;margin:8px 8px 0 0;padding:8px 13px;border:1px solid var(--studio-border);border-radius:999px;text-decoration:none}' +
    '.link:focus-visible{outline:2px solid var(--studio-accent);outline-offset:3px}footer{padding:22px 0;color:var(--studio-muted);font-size:13px;text-align:center}' +
    '@media(max-width:540px){.shell{width:calc(100% - 22px);padding-top:12px}.hero{padding:16px;gap:12px}.avatar{width:64px;height:64px;flex-basis:64px}section{padding:16px}}' +
    '@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation:none!important;transition:none!important}}' +
    '</style></head><body><main class="shell"><header class="hero">' +
    (avatar ? '<img class="avatar" src="' + escapeHtml(avatar) + '" alt="' + escapeHtml(profile.displayName || "Profile photo") + '">' : '<div class="avatar" aria-hidden="true"></div>') +
    '<div><h1>' + escapeHtml(profile.displayName || "Creator") + '</h1><p class="handle">' + (profile.username ? "@" + escapeHtml(profile.username) : "") + '</p></div></header>' +
    about + postSection + productSection + contact + '<footer>Published with nodemia.</footer></main></body></html>';
}

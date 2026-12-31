export const DEFAULT_PROFILE = {
  name: "", handle: "", initials: "N", location: "", bio: "", website: "", followers: 0, following: 0, posts: 0,
};
const SMOKE_FIXTURES_ENABLED = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";

const storySvg = svg => "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
const STORY_SAMPLE_MEDIA = {
  warm: storySvg('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><defs><linearGradient id="warm" x2="1" y2="1"><stop stop-color="#D98A4B"/><stop offset=".52" stop-color="#8A4F32"/><stop offset="1" stop-color="#34251F"/></linearGradient><radialGradient id="glow"><stop stop-color="#F8C57C" stop-opacity=".85"/><stop offset="1" stop-color="#F8C57C" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="900" fill="url(#warm)"/><circle cx="850" cy="210" r="340" fill="url(#glow)"/><path d="M0 690Q220 570 430 680T850 660T1200 620V900H0Z" fill="#38251E" opacity=".8"/><path d="M160 580h300v110H160z" rx="8" fill="#4B2D23"/><ellipse cx="310" cy="574" rx="148" ry="28" fill="#C68B59"/><path d="M420 570q40-110 140 0" fill="#E0B68A"/><text x="88" y="130" fill="#FFF2DF" font-size="54" font-family="Arial,sans-serif" font-weight="700">A slower kind of morning</text><text x="90" y="190" fill="#F9D7B4" font-size="28" font-family="Arial,sans-serif">coffee, warm light, and a quiet start</text></svg>'),
  blue: storySvg('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600"><defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#174E8B"/><stop offset=".48" stop-color="#247EAA"/><stop offset="1" stop-color="#1B9B8B"/></linearGradient><radialGradient id="sun"><stop stop-color="#BCEBEB" stop-opacity=".8"/><stop offset="1" stop-color="#BCEBEB" stop-opacity="0"/></radialGradient></defs><rect width="900" height="1600" fill="url(#sea)"/><circle cx="690" cy="390" r="280" fill="url(#sun)"/><path d="M0 900Q190 800 360 900T720 880T900 890V1600H0Z" fill="#126C76" opacity=".7"/><path d="M0 1150Q220 1040 440 1150T900 1120V1600H0Z" fill="#104B61" opacity=".72"/><text x="70" y="1380" fill="#E4FBF7" font-size="48" font-family="Arial,sans-serif" font-weight="700">Blue hour by the water</text></svg>'),
  forest: storySvg('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600"><defs><linearGradient id="forest" x2="0" y2="1"><stop stop-color="#204D3B"/><stop offset=".6" stop-color="#0D392A"/><stop offset="1" stop-color="#061D17"/></linearGradient><radialGradient id="light"><stop stop-color="#91B98B" stop-opacity=".75"/><stop offset="1" stop-color="#91B98B" stop-opacity="0"/></radialGradient></defs><rect width="900" height="1600" fill="url(#forest)"/><circle cx="460" cy="360" r="390" fill="url(#light)"/><g fill="#071C15" opacity=".72"><path d="M100 1130 250 420l150 710zm380 90 170-840 170 840zM-40 1350l130-580 130 580z"/></g><path d="M0 1260Q230 1160 460 1270T900 1230V1600H0Z" fill="#09261D"/><text x="70" y="1450" fill="#E0F0E4" font-size="48" font-family="Arial,sans-serif" font-weight="700">A little more green</text></svg>'),
  nearBlack: storySvg('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600"><rect width="900" height="1600" fill="#080A0A"/><circle cx="450" cy="650" r="260" fill="#101313"/><path d="M0 1200Q260 1110 480 1200T900 1160V1600H0Z" fill="#0D1010"/></svg>'),
  gray: storySvg('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600"><defs><linearGradient id="gray" x2="1" y2="1"><stop stop-color="#E8E8E8"/><stop offset=".5" stop-color="#777777"/><stop offset="1" stop-color="#222222"/></linearGradient></defs><rect width="900" height="1600" fill="url(#gray)"/><circle cx="600" cy="480" r="260" fill="#BFBFBF" opacity=".4"/><path d="M0 1100L900 750V1600H0Z" fill="#333333" opacity=".55"/></svg>')
};
const SMOKE_STORIES = [
  { id: "yours", name: "Your story", initials: "BR", tone: "mint", seen: true, own: true },
  { id: "mugambi", name: "mugambi", handle:"mugambi", initials: "MN", tone: "forest", seen: false, mediaUrl:STORY_SAMPLE_MEDIA.warm, mediaType:"image/svg+xml", mediaWidth:1200, mediaHeight:900, caption:"A slower kind of morning." },
  { id: "gloria", name: "pbg.gloria", handle:"pbg.gloria", initials: "PG", tone: "green", seen: false, mediaUrl:STORY_SAMPLE_MEDIA.blue, mediaType:"image/svg+xml", mediaWidth:900, mediaHeight:1600, caption:"Blue hour by the water." },
  { id: "ryaanxiv", name: "ryaanxiv", handle:"ryaanxiv", initials: "RX", tone: "sunset", seen: false, mediaUrl:STORY_SAMPLE_MEDIA.forest, mediaType:"image/svg+xml", mediaWidth:900, mediaHeight:1600, caption:"A little more green." },
  { id: "mancity", name: "mancity", handle:"mancity", initials: "MC", tone: "mint", seen: true, mediaUrl:STORY_SAMPLE_MEDIA.nearBlack, mediaType:"image/svg+xml", mediaWidth:900, mediaHeight:1600, caption:"Evening stillness." },
  { id: "yael", name: "yael", handle:"yael", initials: "YL", tone: "forest", seen: false, mediaUrl:STORY_SAMPLE_MEDIA.gray, mediaType:"image/svg+xml", mediaWidth:900, mediaHeight:1600, caption:"A quiet study in light." },
  { id: "prince", name: "prince", handle:"prince", initials: "PI", tone: "sunset", seen: false, kind:"text", textStory:true, text:"Some moments deserve a slower pace.", backgroundTop:"var(--nd-forest)", backgroundBottom:"var(--nd-green)" },
];

export const FEED_MODES = ["For you", "Football", "Music", "Tech", "Local business"];

const SMOKE_POSTS = [
  {
    id: "mancity-88", type: "ordinary", category: "Football", account: "mancity", initials: "MC", tone: "forest",
    detail: "Matchday highlight · 2h", verified: true, likes: "3,082", comments: "43",
    media: "match", headline: "What a finish in the 88th minute ⚽",
    caption: "Full highlights now live on our profile storefront.", suggested: false, imageUrl: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:800,
  },
  {
    id: "mossgrove-lamp", type: "product", category: "Local business", account: "Mossgrove Studio", initials: "MS", tone: "sunset",
    detail: "Product · Kigali, Rwanda", verified: false, likes: "486", comments: "18", media: "product",
    title: "Minimal Desk Lamp", description: "Warm emerald anodized finish", price: 75000, stock: 8,
    caption: "A considered light for focused work.", suggested: true, actions: ["View details", "Add to cart", "Buy"], imageUrl: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:1800,
  },
  {
    id: "kivu-lodge", type: "hotel", category: "Local business", account: "Kivu View Lodge", initials: "KV", tone: "green",
    detail: "Hotel · Rubavu, Rwanda", verified: true, likes: "1,204", comments: "26", media: "hotel",
    title: "Lake Kivu Garden Suite", description: "Lake view · Breakfast included", price: 185000, rating: "4.8",
    amenities: ["Wi-Fi", "Breakfast", "Lake view"], caption: "A quiet stay on the shores of Lake Kivu.", suggested: true, imageUrl: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:798,
  },
  {
    id: "amani-music", type: "music", category: "Music", account: "Amani Sounds", initials: "AS", tone: "sunset",
    detail: "Music · Kigali, Rwanda", verified: false, likes: "912", comments: "31", media: "music",
    title: "Imizi — Amani Sounds", description: "Afro-soul · 3:42", price: 0, caption: "A new independent release.", suggested: true, imageUrl: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:800,
  },
  {
    id: "design-meetup", type: "event", category: "Tech", account: "Kigali Design Week", initials: "KD", tone: "forest",
    detail: "Event · Kigali Innovation City", verified: true, likes: "622", comments: "14", media: "event",
    title: "Design Systems Kigali", description: "Saturday · 10:00–16:00", price: 5000, venue: "Kigali Innovation City",
    caption: "A day of practical design systems talks.", suggested: true, imageUrl: "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:800,
  },
  {
    id: "studio-service", type: "service", category: "Local business", account: "Umurava Creative", initials: "UC", tone: "green",
    detail: "Service · Kigali, Rwanda", verified: false, likes: "318", comments: "9", media: "service",
    title: "Brand identity package", description: "Logo, visual system and launch kit", price: 350000, response: "Usually replies in 1 hour",
    caption: "Build a brand system that stays consistent.", suggested: true, imageUrl: "https://images.unsplash.com/photo-1558655146-d09347e92766?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:1500,
  },
  {
    id: "course-ux", type: "education", category: "Tech", account: "Design Lab Rwanda", initials: "DL", tone: "mint",
    detail: "Education · Online / Kigali", verified: false, likes: "744", comments: "22", media: "education",
    title: "Product Design Foundations", description: "Beginner · 6 weeks", price: 90000,
    caption: "Learn the fundamentals of digital product design.", suggested: true, imageUrl: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=85", mediaWidth:1200, mediaHeight:800,
  },
  {
    id: "media-video-demo", type: "ordinary", category: "Local business", account: "nodemia sample", initials: "ND", tone: "mint",
    detail: "Media demo · Sample video clip", verified: false, likes: "28", comments: "4", media: "match", headline: "A sample video for playback testing",
    title: "Video playback test", description: "Public sample clip used to test natural video height and inline playback.",
    caption: "A test clip for validating video layout and controls.", suggested: true,
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4", mediaType: "video/mp4", imageUrl: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=85", mediaWidth:960, mediaHeight:540,
  },
  {
    id: "media-video-sintel", type: "ordinary", category: "Tech", account: "Blender Foundation sample", initials: "BF", tone: "forest",
    detail: "Media demo · Open trailer sample", verified: false, likes: "14", comments: "2", media: "match", headline: "Sintel trailer sample",
    title: "Sintel trailer sample", description: "Public Blender Foundation trailer used to test video aspect ratios.",
    caption: "Blender Foundation · Sintel · CC BY 3.0.", suggested: true,
    videoUrl: "https://media.w3.org/2010/05/sintel/trailer.mp4", mediaType: "video/mp4", imageUrl: "https://images.unsplash.com/photo-1558655146-d09347e92766?auto=format&fit=crop&w=1200&q=85", mediaWidth:960, mediaHeight:540,
  },
];

const SMOKE_CHATS = [
  { id: "yael", name: "Yael", initials: "YL", tone: "forest", preview: "Ngo tugupostinge 🚀", time: "10:42", unread: 2, kind: "person", messages: ["Muraho! How is the new idea going?", "Ngo tugupostinge 🚀"] },
  { id: "mossgrove", name: "Mossgrove Studio", initials: "MS", tone: "sunset", preview: "Your order quote is ready.", time: "09:15", unread: 1, kind: "business", messages: ["Hello! Thanks for your interest in the Minimal Desk Lamp.", "The lamp is in stock. We can arrange delivery in Kigali."] },
  { id: "software", name: "CS Software Group", initials: "CS", tone: "mint", preview: "Prince: Let's review the UI sprint", time: "Yesterday", unread: 0, kind: "group", messages: ["Prince: Let's review the UI sprint"] },
  { id: "ryanulk", name: "Ryan ULK", initials: "RY", tone: "green", preview: "Yeah for the storefront API", time: "15 Dec", unread: 0, kind: "person", messages: ["Yeah for the storefront API"] },
];

const SMOKE_NOTIFICATIONS = [
  { id: 1, group: "Today", kind: "follow", title: "mugambi started following you", detail: "You have a new connection.", time: "10:25", unread: true },
  { id: 2, group: "Today", kind: "comment", title: "pbg.gloria commented on your post", detail: "This is so good! ✨", time: "09:48", unread: true },
  { id: 3, group: "Today", kind: "order", title: "New order enquiry", detail: "Mossgrove Studio · Minimal Desk Lamp", time: "09:12", unread: true, business: true },
  { id: 4, group: "This week", kind: "ai", title: "A feed suggestion is ready", detail: "Try a mix of Premier League and independent music.", time: "Yesterday", unread: false },
  { id: 5, group: "This week", kind: "security", title: "New integration permission request", detail: "Studio Connector requests access to public content.", time: "Mon", unread: true },
  { id: 6, group: "This week", kind: "publish", title: "Your public site is ready to preview", detail: "Review your pages before publishing.", time: "Sun", unread: false },
];

const SMOKE_COMMENTS = [
  { id: 1, handle: "ryaanxiv", initials: "RX", tone: "sunset", time: "1h", text: "That finish was unreal! ⚽", likes: 24, author: false, pinned: true, replies: [{ handle: "mancity", text: "What a moment. 💚" }] },
  { id: 2, handle: "pbg.gloria", initials: "PG", tone: "green", time: "45m", text: "The energy in this one 🔥", likes: 8, author: false, replies: [] },
  { id: 3, handle: "mancity", initials: "MC", tone: "forest", time: "30m", text: "You made the atmosphere special.", likes: 12, author: true, replies: [] },
];

const SMOKE_PRODUCTS = [
  { id: "lamp", title: "Minimal Desk Lamp", label: "MOSSGROVE OBJECTS", price: 75000, stock: 8, status: "Published", category: "Lighting", description: "Warm emerald anodized finish." },
  { id: "chair", title: "Arc Side Chair", label: "MOSSGROVE OBJECTS", price: 245000, stock: 3, status: "Published", category: "Furniture", description: "Sculpted timber with a soft matte finish." },
  { id: "tray", title: "Soko Desk Tray", label: "MOSSGROVE OBJECTS", price: 32000, stock: 0, status: "Draft", category: "Objects", description: "A small catch-all for everyday objects." },
];

export const STUDIO_MODULES = [
  { id: "products", title: "Products & catalogue", detail: "Products, variants, stock and policies", icon: "▦" },
  { id: "agent", title: "AI sales agent", detail: "Knowledge, tone and human handoff", icon: "✧" },
  { id: "orders", title: "Orders & payments", detail: "Track transactions and fulfillment", icon: "↗" },
  { id: "bookings", title: "Bookings", detail: "Availability and reservations", icon: "▣" },
  { id: "content", title: "Content studio", detail: "Draft and approve campaigns", icon: "◫" },
  { id: "analytics", title: "Analytics", detail: "Visits, conversion and revenue", icon: "⌁" },
  { id: "integrations", title: "Integrations", detail: "Connect scoped tools and services", icon: "⌘" },
];

export const ORDER_STATUSES = ["New", "Paid", "Packed", "Shipped", "Delivered", "Cancelled", "Refunded"];
export const INTEGRATION_TABS = ["Connected", "API and keys", "Webhooks", "MCP", "Extensions", "Secrets", "Audit"];

const SMOKE_CONNECTIONS = [
  { id: "instagram", name: "Instagram Import", scope: "Public profile · Content read", used: "Today", status: "Connected" },
  { id: "calendar", name: "Google Calendar", scope: "Availability read · Booking create", used: "Yesterday", status: "Connected" },
  { id: "shop", name: "Storefront Sync", scope: "Catalogue read · Stock update", used: "3 days ago", status: "Paused" },
];

export const INTERESTS = ["Football", "Music", "Technology", "Local business", "Gospel", "Design", "Food", "Travel", "Education", "Fashion"];
const SMOKE_PEOPLE = [
  { handle: "mugambi", initials: "MN", tone: "forest", followers: "12.4K" },
  { handle: "pbg.gloria", initials: "PG", tone: "green", followers: "8.2K" },
  { handle: "ryaanxiv", initials: "RX", tone: "sunset", followers: "3.8K" },
  { handle: "mancity", initials: "MC", tone: "mint", followers: "41.2M" },
  { handle: "kigali.frames", name: "Kigali Frames", initials: "KF", tone: "sunset", followers: "2.4K", kind: "person", verified: false, interests: ["Photography","Design"], mutuals: ["mugambi","pbg.gloria"] },
  { handle: "umutoni.cooks", name: "Umutoni Cooks", initials: "UC", tone: "orange", followers: "5.1K", kind: "person", interests: ["Food","Local business"] },
  { handle: "greenhill.studio", name: "Greenhill Studio", initials: "GS", tone: "forest", followers: "7.8K", kind: "business", verified: true, interests: ["Design","Tech"], mutuals: ["mancity"] },
  { handle: "lakehouse.rw", name: "Lakehouse Rwanda", initials: "LH", tone: "mint", followers: "3.2K", kind: "business", interests: ["Travel","Local business"] },
  { handle: "aimee.designs", name: "Aimee Designs", initials: "AD", tone: "green", followers: "1.9K", kind: "person", interests: ["Design","Tech"] },
  { handle: "nyungwe.trails", name: "Nyungwe Trails", initials: "NT", tone: "forest", followers: "4.6K", kind: "business", interests: ["Travel","Nature"] },
  { handle: "huye.reads", name: "Huye Reads", initials: "HR", tone: "sunset", followers: "960", kind: "person", interests: ["Books","Education"] },
  { handle: "musanze.makers", name: "Musanze Makers", initials: "MM", tone: "orange", followers: "2.7K", kind: "business", interests: ["Craft","Local business"] },
  { handle: "rubavu.sounds", name: "Rubavu Sounds", initials: "RS", tone: "mint", followers: "6.3K", kind: "person", interests: ["Music","Culture"], mutuals: ["ryaanxiv"] },
  { handle: "kivu.canvas", name: "Kivu Canvas", initials: "KC", tone: "green", followers: "1.4K", kind: "business", interests: ["Art","Design"] },
  { handle: "umurava.lab", name: "Umurava Lab", initials: "UL", tone: "forest", followers: "9.1K", kind: "business", verified: true, interests: ["Education","Tech"] },
  { handle: "mirembe.moves", name: "Mirembe Moves", initials: "MM", tone: "sunset", followers: "3.5K", kind: "person", interests: ["Fitness","Music"] },
  { handle: "akagera.journal", name: "Akagera Journal", initials: "AJ", tone: "orange", followers: "2.1K", kind: "person", interests: ["Nature","Travel"] },
  { handle: "rwanda.pixel", name: "Rwanda Pixel", initials: "RP", tone: "green", followers: "8.4K", kind: "business", verified: true, interests: ["Photography","Tech"] },
  { handle: "huye.roasters", name: "Huye Roasters", initials: "HR", tone: "sunset", followers: "4.8K", kind: "business", interests: ["Food","Local business"] },
  { handle: "kigali.cycling", name: "Kigali Cycling", initials: "KC", tone: "forest", followers: "1.6K", kind: "person", interests: ["Sports","Community"] },
  { handle: "inkuru.house", name: "Inkuru House", initials: "IH", tone: "mint", followers: "5.5K", kind: "business", interests: ["Books","Culture"] },
  { handle: "musanze.music", name: "Musanze Music", initials: "MM", tone: "orange", followers: "2.8K", kind: "person", interests: ["Music","Events"] },
  { handle: "kigali.codeclub", name: "Kigali Code Club", initials: "KC", tone: "green", followers: "7.2K", kind: "business", interests: ["Tech","Education"], mutuals: ["mugambi"] },
  { handle: "rubavu.stays", name: "Rubavu Stays", initials: "RS", tone: "mint", followers: "3.9K", kind: "business", interests: ["Travel","Local business"] },
  { handle: "isaro.art", name: "Isaro Art", initials: "IA", tone: "sunset", followers: "2.2K", kind: "person", interests: ["Art","Design"] },
  { handle: "eastside.runners", name: "Eastside Runners", initials: "ER", tone: "forest", followers: "1.2K", kind: "person", interests: ["Sports","Fitness"] },
  { handle: "kigali.garden", name: "Kigali Garden", initials: "KG", tone: "green", followers: "6.7K", kind: "business", interests: ["Home","Nature"] },
  { handle: "rw.design.week", name: "Rwanda Design Week", initials: "RD", tone: "orange", followers: "11.3K", kind: "business", verified: true, interests: ["Design","Events"] },
  { handle: "musanze.academy", name: "Musanze Academy", initials: "MA", tone: "mint", followers: "3.1K", kind: "business", interests: ["Education","Community"] },
  { handle: "kivu.ceramics", name: "Kivu Ceramics", initials: "KC", tone: "sunset", followers: "890", kind: "business", interests: ["Craft","Design"] },
];


export const STORIES = SMOKE_FIXTURES_ENABLED ? SMOKE_STORIES : [];
export const POSTS = SMOKE_FIXTURES_ENABLED ? SMOKE_POSTS : [];
export const CHATS = SMOKE_FIXTURES_ENABLED ? SMOKE_CHATS : [];
export const NOTIFICATIONS = SMOKE_FIXTURES_ENABLED ? SMOKE_NOTIFICATIONS : [];
export const COMMENTS = SMOKE_FIXTURES_ENABLED ? SMOKE_COMMENTS : [];
export const PRODUCTS = SMOKE_FIXTURES_ENABLED ? SMOKE_PRODUCTS : [];
export const CONNECTIONS = SMOKE_FIXTURES_ENABLED ? SMOKE_CONNECTIONS : [];
export const PEOPLE = SMOKE_FIXTURES_ENABLED ? SMOKE_PEOPLE : [];

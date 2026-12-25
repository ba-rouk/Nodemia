export const DEMO_USER = {
  name: "Ba Rouk",
  handle: "ba_rouk1",
  initials: "BR",
  location: "Kigali, Rwanda",
  bio: "Creator & Builder",
  website: "barouk.nodemia.com",
  followers: 536,
  following: 965,
  posts: 24,
};

const storyArtwork = (width,height,scene) => "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+scene+'</svg>'
);
export const STORIES = [
  { id: "yours", name: "Your story", initials: "BR", tone: "mint", seen: true, own: true },
  {
    id: "mugambi", accountId: "mugambi", name: "mugambi", handle: "mugambi", initials: "MN", tone: "sunset", seen: false,
    mediaType: "image/svg+xml", mediaWidth: 1200, mediaHeight: 900,
    mediaUrl: storyArtwork(1200,900,'<defs><linearGradient id="warm" x2="0" y2="1"><stop stop-color="#D98A48"/><stop offset="1" stop-color="#4B281B"/></linearGradient><linearGradient id="hill" x2="0" y2="1"><stop stop-color="#A65B36"/><stop offset="1" stop-color="#2E1A16"/></linearGradient></defs><rect width="1200" height="900" fill="url(#warm)"/><circle cx="850" cy="260" r="118" fill="#F6C27C" opacity=".92"/><path d="M0 560Q220 430 470 560T940 510T1200 570V900H0Z" fill="#713B2B"/><path d="M0 670Q260 570 500 690T1000 650T1200 700V900H0Z" fill="url(#hill)"/><path d="M130 590V390h22v200m68 0V330h26v260m-90-160h96" stroke="#3A241D" stroke-width="16" stroke-linecap="round" fill="none" opacity=".82"/><text x="78" y="790" fill="#FFF2DF" font-size="54" font-family="Arial,sans-serif" font-weight="600">A slower kind of golden hour.</text>'),
  },
  {
    id: "gloria", accountId: "pbg.gloria", name: "pbg.gloria", handle: "pbg.gloria", initials: "PG", tone: "green", seen: false,
    mediaType: "image/svg+xml", mediaWidth: 900, mediaHeight: 1600,
    mediaUrl: storyArtwork(900,1600,'<defs><linearGradient id="blue" x2="0" y2="1"><stop stop-color="#176CBA"/><stop offset=".58" stop-color="#168EAC"/><stop offset="1" stop-color="#174E68"/></linearGradient></defs><rect width="900" height="1600" fill="url(#blue)"/><circle cx="690" cy="350" r="150" fill="#B5E5E3" opacity=".68"/><path d="M0 980Q170 800 360 990T760 930T900 1000V1600H0Z" fill="#126C76" opacity=".88"/><path d="M0 1170Q190 1040 410 1170T900 1110V1600H0Z" fill="#0B394E"/><path d="M160 1140q110-170 220 0m110 0q100-140 190 0" fill="none" stroke="#8ED7D0" stroke-width="24" stroke-linecap="round" opacity=".6"/>'),
  },
  {
    id: "ryaanxiv", accountId: "ryaanxiv", name: "ryaanxiv", handle: "ryaanxiv", initials: "RX", tone: "forest", seen: false,
    mediaType: "image/svg+xml", mediaWidth: 900, mediaHeight: 1600,
    mediaUrl: storyArtwork(900,1600,'<defs><linearGradient id="forest" x2="0" y2="1"><stop stop-color="#397451"/><stop offset=".55" stop-color="#173E32"/><stop offset="1" stop-color="#081E19"/></linearGradient></defs><rect width="900" height="1600" fill="url(#forest)"/><circle cx="670" cy="290" r="135" fill="#D1D59B" opacity=".26"/><g fill="#0B281F"><path d="M0 820L150 380l160 440zM200 840l180-550 180 550zM520 880l160-430 160 430z"/><path d="M0 1040Q190 900 390 1060T900 1000V1600H0Z"/></g><path d="M450 1600q-20-390 110-640M460 1280q-130-160-240-150m320 45q120-180 250-180" stroke="#A8B88A" stroke-width="18" fill="none" stroke-linecap="round" opacity=".68"/>'),
  },
  {
    id: "mancity", accountId: "mancity", name: "mancity", handle: "mancity", initials: "MC", tone: "forest", seen: false,
    mediaType: "image/svg+xml", mediaWidth: 900, mediaHeight: 1600,
    mediaUrl: storyArtwork(900,1600,'<defs><linearGradient id="night" x2="0" y2="1"><stop stop-color="#050505"/><stop offset="1" stop-color="#0B0B0B"/></linearGradient></defs><rect width="900" height="1600" fill="url(#night)"/><circle cx="680" cy="260" r="94" fill="#080808" opacity=".11"/><path d="M0 1100h900v500H0z" fill="#060606"/><path d="M70 1100V780h110v320m40 0V650h150v450m50 0V850h115v250m50 0V700h155v400m45 0V910h110v190" fill="#0A0A0A"/><g fill="#090909" opacity=".25"><rect x="95" y="820" width="18" height="30"/><rect x="250" y="700" width="22" height="36"/><rect x="310" y="700" width="22" height="36"/><rect x="610" y="750" width="20" height="32"/></g>'),
  },
  {
    id: "yael", accountId: "yael", name: "yael", handle: "yael", initials: "YL", tone: "mint", seen: false,
    mediaType: "image/svg+xml", mediaWidth: 900, mediaHeight: 1600,
    mediaUrl: storyArtwork(900,1600,'<defs><linearGradient id="mono" x2="0" y2="1"><stop stop-color="#BFC3C6"/><stop offset=".52" stop-color="#656B70"/><stop offset="1" stop-color="#171A1D"/></linearGradient></defs><rect width="900" height="1600" fill="url(#mono)"/><circle cx="440" cy="620" r="250" fill="#D9DADD" opacity=".22"/><path d="M0 1200q220-220 450 0t450-5v405H0z" fill="#25292D"/><path d="M120 1110l180-260 170 260m60-10 150-220 130 220" fill="none" stroke="#E4E6E7" stroke-width="24" opacity=".5"/>'),
  },
  {
    id: "prince", accountId: "prince", name: "prince", handle: "prince", initials: "PI", tone: "sunset", seen: false,
    text: "Take the long way home. Notice what changes when you slow down.",
    textTop: "var(--nd-green)", textBottom: "var(--nd-forest)",
  },
];

export const FEED_MODES = ["For you", "Football", "Music", "Tech", "Local business"];

export const POSTS = [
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

export const CHATS = [
  { id: "yael", name: "Yael", initials: "YL", tone: "forest", preview: "Ngo tugupostinge 🚀", time: "10:42", unread: 2, kind: "person", messages: ["Muraho! How is the new idea going?", "Ngo tugupostinge 🚀"] },
  { id: "mossgrove", name: "Mossgrove Studio", initials: "MS", tone: "sunset", preview: "Your order quote is ready.", time: "09:15", unread: 1, kind: "business", messages: ["Hello! Thanks for your interest in the Minimal Desk Lamp.", "The lamp is in stock. We can arrange delivery in Kigali."] },
  { id: "software", name: "CS Software Group", initials: "CS", tone: "mint", preview: "Prince: Let's review the UI sprint", time: "Yesterday", unread: 0, kind: "group", messages: ["Prince: Let's review the UI sprint"] },
  { id: "ryanulk", name: "Ryan ULK", initials: "RY", tone: "green", preview: "Yeah for the storefront API", time: "15 Dec", unread: 0, kind: "person", messages: ["Yeah for the storefront API"] },
];

export const NOTIFICATIONS = [
  { id: 1, group: "Today", kind: "follow", title: "mugambi started following you", detail: "You have a new connection.", time: "10:25", unread: true },
  { id: 2, group: "Today", kind: "comment", title: "pbg.gloria commented on your post", detail: "This is so good! ✨", time: "09:48", unread: true },
  { id: 3, group: "Today", kind: "order", title: "New order enquiry", detail: "Mossgrove Studio · Minimal Desk Lamp", time: "09:12", unread: true, business: true },
  { id: 4, group: "This week", kind: "ai", title: "A feed suggestion is ready", detail: "Try a mix of Premier League and independent music.", time: "Yesterday", unread: false },
  { id: 5, group: "This week", kind: "security", title: "New integration permission request", detail: "Studio Connector requests access to public content.", time: "Mon", unread: true },
  { id: 6, group: "This week", kind: "publish", title: "Your public site is ready to preview", detail: "Review your pages before publishing.", time: "Sun", unread: false },
];

export const COMMENTS = [
  { id: 1, handle: "ryaanxiv", initials: "RX", tone: "sunset", time: "1h", text: "That finish was unreal! ⚽", likes: 24, author: false, pinned: true, replies: [{ handle: "mancity", text: "What a moment. 💚" }] },
  { id: 2, handle: "pbg.gloria", initials: "PG", tone: "green", time: "45m", text: "The energy in this one 🔥", likes: 8, author: false, replies: [] },
  { id: 3, handle: "mancity", initials: "MC", tone: "forest", time: "30m", text: "You made the atmosphere special.", likes: 12, author: true, replies: [] },
];

export const PRODUCTS = [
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

export const CONNECTIONS = [
  { id: "instagram", name: "Instagram Import", scope: "Public profile · Content read", used: "Today", status: "Connected" },
  { id: "calendar", name: "Google Calendar", scope: "Availability read · Booking create", used: "Yesterday", status: "Connected" },
  { id: "shop", name: "Storefront Sync", scope: "Catalogue read · Stock update", used: "3 days ago", status: "Paused" },
];

export const INTERESTS = ["Football", "Music", "Technology", "Local business", "Gospel", "Design", "Food", "Travel", "Education", "Fashion"];
export const PEOPLE = [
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

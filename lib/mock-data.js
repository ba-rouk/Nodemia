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

export const STORIES = [
  { id: "yours", name: "Your story", initials: "BR", tone: "mint", seen: true, own: true },
  { id: "mugambi", name: "mugambi", initials: "MN", tone: "forest", seen: false },
  { id: "gloria", name: "pbg.gloria", initials: "PG", tone: "green", seen: false },
  { id: "ryaanxiv", name: "ryaanxiv", initials: "RX", tone: "sunset", seen: false },
  { id: "mancity", name: "mancity", initials: "MC", tone: "mint", seen: true },
  { id: "yael", name: "yael", initials: "YL", tone: "forest", seen: false },
  { id: "prince", name: "prince", initials: "PI", tone: "sunset", seen: false },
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
];

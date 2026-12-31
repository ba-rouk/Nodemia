const STORAGE_KEY = "nodemia.buttonSets";
const THREADS_KEY = "nodemia.threads";
const DRAFTS_KEY = "nodemia.threadDrafts";
const TEMPLATES_KEY = "nodemia.postMessageTemplates";
const OWNER_NOTIFICATIONS_KEY = "nodemia.ownerNotifications";
const SPECIFICITY = { exact: 4, phrase: 3, all: 2, any: 1 };

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const slugify = value => String(value || "business").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "business";

function readRoot(key) {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    const value = raw ? JSON.parse(raw) : {};
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch (error) { return {}; }
}
function writeRoot(key, value) {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) { return false; }
}
function accountBucket(root, accountId) { return root[String(accountId || "default")]; }
function setAccountBucket(key, accountId, value) {
  const root = readRoot(key);
  root[String(accountId || "default")] = value;
  return writeRoot(key, root);
}

const LEGACY_DEMO_THREAD_IDS = new Set(["yael", "mossgrove", "software", "ryanulk", "post-studio-service"]);
const LEGACY_DEMO_THREAD_NAMES = Object.freeze({
  yael: "Yael",
  mossgrove: "Mossgrove Studio",
  software: "CS Software Group",
  ryanulk: "Ryan ULK"
});
const smokeFixturesEnabled = () => process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";

export function stripLegacyDemoThreads(threads = []) {
  const rows = Array.isArray(threads) ? threads : [];
  if (smokeFixturesEnabled()) return clone(rows);
  return clone(rows).filter(thread => {
    const id = String(thread?.id || "");
    const expectedName = LEGACY_DEMO_THREAD_NAMES[id];
    if (expectedName && String(thread?.name || "") === expectedName) return false;
    if (id === "post-studio-service") {
      return !(
        String(thread?.name || "") === "Umurava Creative" &&
        String(thread?.preview || "") === "Ask about Brand identity package" &&
        (!Array.isArray(thread?.messages) || thread.messages.length === 0) &&
        !(Number(thread?.unread) > 0)
      );
    }
    return true;
  });
}

function stripLegacyDemoDrafts(drafts = {}) {
  const value = drafts && typeof drafts === "object" && !Array.isArray(drafts) ? clone(drafts) : {};
  if (!smokeFixturesEnabled()) for (const id of LEGACY_DEMO_THREAD_IDS) delete value[id];
  return value;
}

export const POST_MESSAGE_TEMPLATES = {
  product: "Hi {business_name}, I'm interested in {post_title} ({post_price}). {post_description} Is it available?",
  hotel: "Hi {business_name}, I'd like to know about {post_title} ({post_price} / night). {post_description} Is it available on my dates?",
  service: "Hi {business_name}, I'd like a quote for {post_title}. {post_description}",
  event: "Hi {business_name}, I'd like to register for {post_title}. {post_description}",
  education: "Hi {business_name}, I'd like to know more about {post_title}. {post_description}",
  localBusiness: "Hi {business_name}, I'd like to know more about {post_title}. {post_description}"
};

const makeButton = (label, type, params = {}, requiresApproval = false) => ({
  id: slugify(label) + "-" + type, label, action: { type, params }, requiresApproval
});
const makeSet = data => ({
  id: data.id, name: data.name, accountId: data.accountId, businessType: data.businessType,
  enabled: data.enabled !== false, priority: Math.min(100, Math.max(1, Number(data.priority) || 50)),
  status: data.status || "published", version: Number(data.version) || 1,
  updatedAt: data.updatedAt || "2026-12-22T00:00:00.000Z",
  trigger: { kind: "postContext", categories: [], postIds: [], keywords: [], matchMode: "any", appliesTo: "allChats", cooldownMinutes: 10, ...(data.trigger || {}) },
  message: { type: "text", header: "", body: "", footer: "", buttons: [], rows: [], cards: [], ...(data.message || {}) },
  createdBy: data.createdBy || "owner"
});

export const MOSSGROVE_CATALOGUE = [
  { id: "lamp", title: "Minimal Desk Lamp", price: 75000, stock: 8, currency: "RWF", description: "Warm emerald anodized finish.", imageUrl: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=720&q=85" },
  { id: "chair", title: "Arc Side Chair", price: 245000, stock: 3, currency: "RWF", description: "Sculpted timber with a soft matte finish.", imageUrl: "https://images.unsplash.com/photo-1598300056393-4aac492f4344?auto=format&fit=crop&w=720&q=85" },
  { id: "tray", title: "Soko Desk Tray", price: 32000, stock: 0, currency: "RWF", description: "A small catch-all for everyday objects.", imageUrl: "https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=720&q=85" }
];
export const KIVU_CATALOGUE = [
  { id: "lake-kivu-suite", title: "Lake Kivu Garden Suite", price: 185000, stock: null, currency: "RWF", unit: "night", description: "Lake view, Wi-Fi and breakfast included.", imageUrl: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=720&q=85" }
];

function seedMossgrove() {
  const accountId = "mossgrove-studio";
  return [
    makeSet({
      id: "mossgrove-product-enquiry", name: "Product enquiry", accountId, businessType: "Retail / products",
      enabled: true, priority: 10, version: 1,
      trigger: { kind: "postContext", categories: ["product"], matchMode: "any", appliesTo: "allChats", cooldownMinutes: 10 },
      message: {
        type: "text", header: "AI SALES AGENT · APPROVED CATALOGUE", body: "Hello! Thanks for your interest in {post_title}.",
        footer: "AI handled · Human handoff available",
        buttons: [
          makeButton("Order", "order", { productSource: "attachedPost" }, true),
          makeButton("View catalogue", "catalogue"),
          makeButton("Talk to team", "handoff")
        ],
        secondaryButtons: [makeButton("Design a custom product", "flow", { flowId: "custom-product" }, true)],
        products: MOSSGROVE_CATALOGUE
      }
    }),
    makeSet({
      id: "mossgrove-pricing", name: "Pricing", accountId, businessType: "Retail / products",
      enabled: true, priority: 20, version: 1,
      trigger: { kind: "keyword", keywords: ["price", "cost", "how much", "prix", "combien", "igiciro"], matchMode: "any", appliesTo: "allChats", cooldownMinutes: 10 },
      message: {
        type: "catalogue", header: "Approved catalogue",
        body: "Here are the products and prices currently in the approved catalogue.",
        footer: "Prices and stock are supplied by the business.",
        buttons: [makeButton("View catalogue", "catalogue"), makeButton("Talk to team", "handoff")],
        products: MOSSGROVE_CATALOGUE
      }
    }),
    makeSet({
      id: "mossgrove-location", name: "Where are you", accountId, businessType: "Retail / products",
      enabled: true, priority: 30, version: 1,
      trigger: { kind: "keyword", keywords: ["where", "address", "location", "adresse"], matchMode: "any", appliesTo: "allChats", cooldownMinutes: 10 },
      message: {
        type: "location", header: "Find Mossgrove Studio", body: "Visit our studio in Kigali, Rwanda.",
        location: { name: "Mossgrove Studio", address: "Kigali, Rwanda", mapsUrl: "https://www.google.com/maps/search/?api=1&query=Mossgrove%20Studio%20Kigali%20Rwanda" },
        buttons: [makeButton("Talk to team", "handoff")]
      }
    })
  ];
}
function seedKivu() {
  const accountId = "kivu-view-lodge";
  return [makeSet({
    id: "kivu-stay-enquiry", name: "Stay enquiry", accountId, businessType: "Hotel / accommodation",
    enabled: true, priority: 10, version: 1,
    trigger: { kind: "postContext", categories: ["hotel"], matchMode: "any", appliesTo: "allChats", cooldownMinutes: 10 },
    message: {
      type: "text", header: "AI SALES AGENT · STAY ENQUIRY",
      body: "Thanks for your interest in {post_title}. We can collect your dates and send a request to the lodge. Availability must be confirmed by the team.",
      footer: "AI handled · Human handoff available",
      buttons: [
        makeButton("Check availability", "book", { mode: "availability" }, true),
        makeButton("Book", "book", { mode: "booking" }, true),
        makeButton("Share location", "location", { requestConsent: true })
      ],
      secondaryButtons: [makeButton("Talk to team", "handoff")],
      products: KIVU_CATALOGUE
    }
  })];
}
export function getDefaultButtonSets(accountId) {
  const id = String(accountId || "");
  if (id === "mossgrove-studio" || id === "mossgrove") return seedMossgrove();
  if (id === "kivu-view-lodge" || id === "kivu-view") return seedKivu();
  return [];
}
export function getButtonSets(accountId = "default") {
  const id = String(accountId || "default");
  const bucket = accountBucket(readRoot(STORAGE_KEY), id);
  if (Array.isArray(bucket)) return clone(bucket);
  const seeded = getDefaultButtonSets(id);
  if (seeded.length) saveButtonSets(id, seeded);
  return clone(seeded);
}
export function saveButtonSets(accountId = "default", sets = []) {
  return setAccountBucket(STORAGE_KEY, accountId, Array.isArray(sets) ? sets : []);
}
export function getThreads(accountId = "default", fallback = []) {
  const value = accountBucket(readRoot(THREADS_KEY), accountId);
  return stripLegacyDemoThreads(Array.isArray(value) ? value : fallback);
}
export function saveThreads(accountId = "default", threads = []) {
  return setAccountBucket(THREADS_KEY, accountId, stripLegacyDemoThreads(threads));
}
export function getThreadDrafts(accountId = "default") {
  const value = accountBucket(readRoot(DRAFTS_KEY), accountId);
  return stripLegacyDemoDrafts(value);
}
export function saveThreadDrafts(accountId = "default", drafts = {}) {
  return setAccountBucket(DRAFTS_KEY, accountId, stripLegacyDemoDrafts(drafts));
}
export function getPostTemplates(accountId = "default") {
  const saved = accountBucket(readRoot(TEMPLATES_KEY), accountId);
  return { ...POST_MESSAGE_TEMPLATES, ...(saved && typeof saved === "object" ? saved : {}) };
}
export function savePostTemplates(accountId = "default", templates = {}) {
  return setAccountBucket(TEMPLATES_KEY, accountId, templates);
}
export function getOwnerNotifications(accountId = "default") {
  const value = accountBucket(readRoot(OWNER_NOTIFICATIONS_KEY), accountId);
  return Array.isArray(value) ? clone(value) : [];
}
export function saveOwnerNotifications(accountId = "default", notifications = []) {
  return setAccountBucket(OWNER_NOTIFICATIONS_KEY, accountId, Array.isArray(notifications) ? notifications.slice(0, 200) : []);
}
export function addOwnerNotification(accountId = "default", notification = {}) {
  const current = getOwnerNotifications(accountId);
  const entry = {
    id: notification.id || "owner-notification-" + Date.now(),
    createdAt: notification.createdAt || new Date().toISOString(),
    ...clone(notification)
  };
  saveOwnerNotifications(accountId, [entry, ...current].slice(0, 200));
  return entry;
}
export function getApprovedCatalogue(accountId = "default") {
  const sets = getButtonSets(accountId);
  const set = sets.find(item => item.id === "mossgrove-product-enquiry" || item.id === "kivu-stay-enquiry");
  return clone((set?.message?.products || []).filter(item => item && item.id && item.title));
}

export const BUSINESS_TYPE_PRESETS = {
  "Retail / products": [
    makeButton("Order", "order", {}, true), makeButton("View catalogue", "catalogue"),
    makeButton("Talk to team", "handoff"), makeButton("Design a custom product", "flow", { flowId: "custom-product" }, true)
  ],
  "Hotel / accommodation": [
    makeButton("Check availability", "book", { mode: "availability" }, true), makeButton("Book", "book", { mode: "booking" }, true),
    makeButton("Room types", "list", { listTitle: "Room types", rows: [{ id: "garden-suite", title: "Lake Kivu Garden Suite", description: "185,000 RWF per night · availability must be confirmed", replyText: "Tell me about the Lake Kivu Garden Suite." }] }), makeButton("Share location", "location", { requestConsent: true }), makeButton("Talk to team", "handoff")
  ],
  "Restaurant / food": [
    makeButton("View menu", "catalogue"), makeButton("Order", "order", {}, true),
    makeButton("Reserve a table", "book", { mode: "reservation" }, true), makeButton("Delivery areas", "list", { listId: "delivery-areas" })
  ],
  "Services": [
    makeButton("Request a quote", "flow", { flowId: "quote" }, true), makeButton("Book appointment", "book", { mode: "appointment" }, true),
    makeButton("Pricing", "list", { listId: "pricing" }), makeButton("Talk to team", "handoff")
  ],
  "Events": [
    makeButton("Buy ticket", "order", {}, true), makeButton("Register", "flow", { flowId: "event-registration" }, true),
    makeButton("Event details", "reply", { text: "Please share the event details." }), makeButton("Share location", "location", { requestConsent: true })
  ],
  "Education": [
    makeButton("Explore course", "catalogue"), makeButton("Enrol", "order", {}, true),
    makeButton("Ask a question", "reply", { text: "I'd like to ask a question about the course." })
  ],
  "Music / creator": [
    makeButton("Listen", "reply", { text: "Please share your latest listening link." }), makeButton("Book me", "book", { mode: "creator-booking" }, true),
    makeButton("Merch", "catalogue")
  ]
};
export function getBusinessTypePreset(businessType) {
  return clone(BUSINESS_TYPE_PRESETS[businessType] || []);
}

export function normaliseTriggerText(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
    .replace(/[’']/g, "'").replace(/[^a-z0-9+]+/g, " ").replace(/\s+/g, " ").trim();
}
function phraseMatch(text, keyword) {
  const source = " " + normaliseTriggerText(text) + " ";
  const target = " " + normaliseTriggerText(keyword) + " ";
  return target.length > 2 && source.includes(target);
}
function keywordMatches(message, keywords, mode) {
  const text = normaliseTriggerText(message);
  const list = (keywords || []).map(normaliseTriggerText).filter(Boolean);
  if (!text || !list.length) return false;
  if (mode === "exact") return list.some(keyword => text === keyword);
  if (mode === "phrase") return list.some(keyword => phraseMatch(text, keyword));
  if (mode === "all") return list.every(keyword => phraseMatch(text, keyword));
  return list.some(keyword => phraseMatch(text, keyword));
}
function isReservedHandoff(message) {
  const text = " " + normaliseTriggerText(message) + " ";
  return ["human", "agent", "person", "humain"].find(word => text.includes(" " + word + " ")) || "";
}
function threadCooldown(threadState, setId) {
  const cooldowns = threadState?.cooldowns || threadState?.triggerCooldowns || {};
  return Number(cooldowns[setId] || 0);
}
function canApplySet(set, threadState) {
  if (!set || set.enabled === false || set.status !== "published") return false;
  if ((set.trigger?.appliesTo || "allChats") === "newChatsOnly" && !threadState?.isNewChat) return false;
  const last = threadCooldown(threadState, set.id);
  const cooldown = Math.max(0, Number(set.trigger?.cooldownMinutes ?? 10)) * 60000;
  const now = Number(threadState?.now) || Date.now();
  return !last || !cooldown || now - last >= cooldown;
}
function matchCandidate(set, message, attachedPost, state) {
  if (!canApplySet(set, state)) return false;
  const kind = set.trigger?.kind;
  if (kind === "postContext") {
    if (!attachedPost || !state?.isFirstMessageWithPost) return false;
    const categories = set.trigger?.categories || [];
    const postIds = set.trigger?.postIds || [];
    if (categories.length && !categories.some(category => category === attachedPost.category || category === attachedPost.type)) return false;
    if (postIds.length && !postIds.includes(attachedPost.id)) return false;
    return true;
  }
  if (kind === "keyword") return keywordMatches(message, set.trigger?.keywords || [], set.trigger?.matchMode || "any");
  if (kind === "firstMessage") return !!state?.isFirstMessage;
  if (kind === "afterHours") return state?.isBusinessOpen === false;
  return false;
}
export function createHandoffButtonSet(accountId = "business") {
  return makeSet({
    id: "reserved-talk-to-team", name: "Talk to team", accountId, businessType: "Services", enabled: true, priority: 1,
    trigger: { kind: "keyword", keywords: ["human", "agent", "person", "humain"], matchMode: "any", cooldownMinutes: 0, appliesTo: "allChats" },
    message: { type: "text", header: "Talk to team", body: "I'll notify the business team so a person can reply in this conversation.", footer: "Human handoff requested.", buttons: [] }
  });
}
export function matchTrigger(message, attachedPost, sets = [], threadState = {}) {
  if ((threadState.sender && threadState.sender !== "customer") || threadState.isBusinessMessage || threadState.isAIMessage ||
      threadState.from === "business" || threadState.from === "ai" || threadState.isCustomerMessage === false) return null;
  const reserved = isReservedHandoff(message);
  if (reserved) return { set: createHandoffButtonSet(threadState.accountId || "business"), reason: "reserved handoff keyword '" + reserved + "'", handoff: true };
  const order = { postContext: 0, keyword: 1, firstMessage: 2, afterHours: 3 };
  const candidates = (sets || []).filter(set => matchCandidate(set, message, attachedPost, threadState));
  candidates.sort((a, b) => {
    const kind = (order[a.trigger?.kind] ?? 9) - (order[b.trigger?.kind] ?? 9);
    if (kind) return kind;
    const priority = Number(a.priority || 50) - Number(b.priority || 50);
    if (priority) return priority;
    const specificity = (SPECIFICITY[b.trigger?.matchMode || "any"] || 1) - (SPECIFICITY[a.trigger?.matchMode || "any"] || 1);
    if (specificity) return specificity;
    return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  });
  const selected = candidates[0];
  if (!selected) return null;
  let reason = "matched " + selected.trigger.kind;
  if (selected.trigger.kind === "keyword") {
    const matched = (selected.trigger.keywords || []).find(keyword => {
      const mode = selected.trigger.matchMode || "any";
      return mode === "exact" ? normaliseTriggerText(message) === normaliseTriggerText(keyword) : phraseMatch(message, keyword);
    });
    if (matched) reason = "matched keyword '" + matched + "'";
  } else if (selected.trigger.kind === "postContext") reason = "matched post context category '" + (attachedPost.category || attachedPost.type || "post") + "'";
  else if (selected.trigger.kind === "afterHours") reason = "matched after-hours condition";
  else reason = "matched first message";
  return { set: clone(selected), reason, handoff: false };
}

const VARIABLE_PATTERN = /\{([a-zA-Z0-9_]+)\}/g;
const BUTTON_VARIABLES = new Set(["customer_name", "business_name", "post_title", "post_price", "post_stock"]);
export function validateButtonSet(set) {
  const errors = [];
  if (!set || typeof set !== "object") return ["Button set is missing."];
  if (!String(set.name || "").trim()) errors.push("Give this button set a name.");
  if (!set.trigger || !["postContext", "keyword", "firstMessage", "afterHours"].includes(set.trigger.kind)) errors.push("Choose a valid trigger kind.");
  if (!Number.isInteger(Number(set.priority)) || Number(set.priority) < 1 || Number(set.priority) > 100) errors.push("Priority must be between 1 and 100.");
  const message = set.message || {};
  if (String(message.body || "").length > 1024) errors.push("Message body must be 1,024 characters or fewer.");
  [message.buttons || [], message.secondaryButtons || []].forEach((group, index) => {
    if (message.type === "quickReplies" && group.length > 3) errors.push("A quick-reply group can contain up to 3 buttons.");
    group.forEach((item, buttonIndex) => {
      const label = String(item?.label || "");
      if (!label.trim()) errors.push("Button " + (buttonIndex + 1) + " needs a label.");
      if (label.length > 20) errors.push("Button '" + label + "' exceeds the 20-character label limit.");
      const action = item?.action || {};
      if (!["reply", "url", "call", "copy", "catalogue", "addToCart", "order", "book", "location", "flow", "handoff", "goToSet", "aiCustom", "list"].includes(action.type)) errors.push("Button '" + label + "' has an unsupported action.");
      if (action.type === "goToSet" && action.params?.setId === set.id) errors.push("A set cannot point to itself with goToSet.");
      if (action.type === "url" && !isSafeUrl(action.params?.url, "https:")) errors.push("Button '" + label + "' must use a valid https URL.");
      if (action.type === "call" && !isSafeUrl(action.params?.phone, "tel:")) errors.push("Button '" + label + "' must use a valid telephone number.");
    });
  });
  if ((message.rows || []).length > 10) errors.push("A list can contain up to 10 rows.");
  (message.rows || []).forEach((row, i) => {
    if (String(row.title || "").length > 24) errors.push("List row " + (i + 1) + " title exceeds 24 characters.");
    if (String(row.description || "").length > 72) errors.push("List row " + (i + 1) + " description exceeds 72 characters.");
  });
  if ((message.cards || []).length > 10) errors.push("A carousel can contain up to 10 cards.");
  (message.cards || []).forEach((card, index) => {
    if ((card.buttons || []).length > 2) errors.push("Carousel card " + (index + 1) + " can contain up to 2 buttons.");
    (card.buttons || []).forEach(item => {
      const label = String(item?.label || "");
      const action = item?.action || {};
      if (!label.trim()) errors.push("Carousel card " + (index + 1) + " has a button without a label.");
      if (label.length > 20) errors.push("Carousel button '" + label + "' exceeds 20 characters.");
      if (!["reply", "url", "call", "copy", "catalogue", "addToCart", "order", "book", "location", "flow", "handoff", "goToSet", "aiCustom", "list"].includes(action.type)) errors.push("Carousel button '" + label + "' has an unsupported action.");
      if (action.type === "goToSet" && action.params?.setId === set.id) errors.push("A set cannot point to itself with goToSet.");
      if (action.type === "url" && !isSafeUrl(action.params?.url, "https:")) errors.push("Carousel button '" + label + "' must use a valid https URL.");
      if (action.type === "call" && !isSafeUrl(action.params?.phone, "tel:")) errors.push("Carousel button '" + label + "' must use a valid telephone number.");
    });
  });
  const buttonGroups = [message.buttons || [], message.secondaryButtons || []];
  const buttonText = buttonGroups.flatMap(group => group.flatMap(item => [item.label, item.action?.params?.text]));
  const texts = [message.header, message.body, message.footer, message.listTitle, message.listButtonLabel, ...buttonText, ...(message.rows || []).flatMap(row => [row.title, row.description, row.replyText]), ...(message.cards || []).flatMap(card => [card.title, card.description, ...(card.buttons || []).flatMap(item => [item.label, item.action?.params?.text])])];
  texts.filter(Boolean).forEach(value => {
    for (const match of String(value).matchAll(VARIABLE_PATTERN)) {
      if (!BUTTON_VARIABLES.has(match[1])) errors.push("Unknown variable {" + match[1] + "} blocks publishing.");
    }
  });
  return [...new Set(errors)];
}
export function publishButtonSet(accountId, set) {
  const errors = validateButtonSet(set);
  if (errors.length) return { ok: false, errors };
  const sets = getButtonSets(accountId);
  const index = sets.findIndex(item => item.id === set.id);
  const current = index >= 0 ? sets[index] : null;
  const versions = [...(current?.versions || []), ...(current?.status === "published" ? [{ version: current.version, snapshot: clone(current), savedAt: new Date().toISOString() }] : [])].slice(-5);
  const published = { ...clone(set), status: "published", version: (Number(current?.version) || 0) + 1, versions, updatedAt: new Date().toISOString() };
  const next = index >= 0 ? sets.map((item, i) => i === index ? published : item) : [...sets, published];
  saveButtonSets(accountId, next);
  return { ok: true, set: published, sets: next };
}
export function rollbackButtonSet(accountId, setId, version) {
  const sets = getButtonSets(accountId);
  const index = sets.findIndex(item => item.id === setId);
  if (index < 0) return { ok: false, error: "Button set not found." };
  const current = sets[index];
  const snapshot = (current.versions || []).find(item => Number(item.version) === Number(version))?.snapshot;
  if (!snapshot) return { ok: false, error: "That version is no longer available." };
  const versions = [...(current.versions || []), { version: current.version, snapshot: clone(current), savedAt: new Date().toISOString() }].slice(-5);
  const restored = { ...clone(snapshot), version: Number(current.version || 0) + 1, versions, updatedAt: new Date().toISOString(), status: "published" };
  const next = sets.map((item, i) => i === index ? restored : item);
  saveButtonSets(accountId, next);
  return { ok: true, set: restored, sets: next };
}
export function isSafeUrl(value, protocol = "https:") {
  const raw = String(value || "").trim();
  if (!raw) return false;
  if (protocol === "tel:" && /^[+0-9().\-\s]+$/.test(raw)) return true;
  try {
    const url = new URL(raw);
    if (protocol === "tel:") return url.protocol === "tel:" && /^[+0-9().\-\s]+$/.test(url.pathname);
    return url.protocol === "https:";
  } catch (error) { return false; }
}
function truncateAtWord(value, maxLength) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const clipped = text.slice(0, maxLength - 1);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > 0 ? clipped.slice(0, boundary) : clipped).trimEnd() + "…";
}
function formatPostPrice(post) {
  if (post?.price == null || post.price === "") return "price to be confirmed";
  const amount = Number(post.price);
  return Number.isFinite(amount) ? amount.toLocaleString("en-US") + " RWF" : String(post.price);
}
export function buildPostMessage(post, templates = POST_MESSAGE_TEMPLATES, postUrl = "") {
  const category = post?.type === "local-business" || post?.type === "business" ? "localBusiness" : (post?.type || "localBusiness");
  const template = templates[category] || templates.localBusiness || POST_MESSAGE_TEMPLATES.localBusiness;
  const values = {
    business_name: String(post?.account || "the business"),
    post_title: String(post?.title || post?.headline || "this post"),
    post_price: formatPostPrice(post),
    post_description: truncateAtWord(post?.description || "", 160),
    post_url: isSafeUrl(postUrl, "https:") ? postUrl : ""
  };
  return String(template || "").replace(/\{(business_name|post_title|post_price|post_description|post_url)\}/g, (_, key) => values[key] || "")
    .replace(/[ \t]{2,}/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
}

export function runTriggerSelfTests() {
  const results = [];
  const check = (name, pass) => results.push({ name, pass: !!pass });
  const base = (id, keywords, matchMode = "any", priority = 10, cooldownMinutes = 0) => makeSet({
    id, name: id, accountId: "test", priority, status: "published",
    trigger: { kind: "keyword", keywords, matchMode, cooldownMinutes, appliesTo: "allChats" },
    message: { type: "text", body: "ok" }
  });
  const state = { sender: "customer", isCustomerMessage: true, isFirstMessage: true, isFirstMessageWithPost: false, now: 1000000 };
  check("whole-word: price matches, surprise does not", !!matchTrigger("price please", null, [base("price", ["price"])], state) && !matchTrigger("surprise", null, [base("price", ["price"])], state));
  check("diacritics normalise", normaliseTriggerText("Crème brûlée") === "creme brulee");
  check("phrase: how much matches as a phrase", !!matchTrigger("hello, how much is it?", null, [base("phrase", ["how much"], "phrase")], state));
  const conflict = matchTrigger("price", null, [base("later", ["price"], "any", 20), base("first", ["price"], "any", 2)], state);
  check("priority conflict: lower number wins", conflict?.set?.id === "first");
  const cooldown = matchTrigger("price", null, [base("cool", ["price"], "any", 10, 10)], { ...state, cooldowns: { cool: 950000 }, now: 1000000 });
  check("cooldown suppresses matching sets", cooldown === null);
  const self = makeSet({ id: "loop", name: "loop", accountId: "test", trigger: { kind: "keyword", keywords: ["go"], cooldownMinutes: 0 }, message: { buttons: [makeButton("Loop", "goToSet", { setId: "loop" })] } });
  check("loop guard rejects self goToSet", validateButtonSet(self).some(error => error.includes("cannot point to itself")));
  const postSet = makeSet({ id: "post", name: "post", accountId: "test", trigger: { kind: "postContext", categories: ["product"], cooldownMinutes: 0 }, message: { body: "ok" } });
  check("post context first attached product matches", !!matchTrigger("hello", { id: "p1", type: "product" }, [postSet], { ...state, isFirstMessageWithPost: true }));
  const handoff = matchTrigger("I need a human agent", null, [], state);
  check("reserved handoff words win", handoff?.handoff === true && handoff?.set?.id === "reserved-talk-to-team");
  check("business messages never trigger", matchTrigger("price", null, [base("price", ["price"])], { ...state, sender: "business" }) === null);
  const failed = results.filter(result => !result.pass);
  if (typeof console !== "undefined") {
    if (failed.length) console.error("[Nodemia chat buttons] trigger self-tests failed", failed);
    else console.info("[Nodemia chat buttons] " + results.length + " trigger self-tests passed");
  }
  return { passed: results.length - failed.length, failed, results };
}
if (typeof process !== "undefined" && process.env && process.env.NODE_ENV !== "production") runTriggerSelfTests();


export function unpublishButtonSet(accountId, setId) {
  const sets = getButtonSets(accountId);
  const updated = sets.map(set => set.id === setId
    ? { ...set, enabled: false, status: "draft", updatedAt: new Date().toISOString() }
    : set);
  saveButtonSets(accountId, updated);
  return updated.find(set => set.id === setId) || null;
}

function splitNaturalList(value) {
  return String(value || "")
    .replace(/\s+(?:and|&)\s+/gi, ",")
    .replace(/\s+or\s+/gi, ",")
    .split(",")
    .map(item => item.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}
function naturalAction(label) {
  const text = normaliseTriggerText(label);
  if (text === "order" || text === "place order") return makeButton(label, "order", {}, true);
  if (text.includes("catalogue") || text.includes("catalog")) return makeButton(label, "catalogue");
  if (text.includes("menu")) return makeButton(label, "catalogue");
  if (text.includes("team") || text.includes("human") || text.includes("person")) return makeButton(label, "handoff");
  if (text.includes("share location") || text === "location") return makeButton(label, "location", { requestConsent: true });
  if (text.includes("book") || text.includes("reserve")) return makeButton(label, "book", { mode: "booking" }, true);
  if (text.includes("quote") || text.includes("custom product") || text.includes("register")) return makeButton(label, "flow", { flowId: text.includes("custom") ? "custom-product" : "request" }, true);
  return makeButton(label, "reply", { text: label });
}
export const aiProvider = {
  async draftButtonSet(prompt, context = {}) {
    const input = String(prompt || "").trim();
    const accountType = context.accountType || "Business";
    const allowed = accountType === "Individual"
      ? new Set(["reply", "url", "call", "copy", "goToSet"])
      : new Set(["reply", "url", "call", "copy", "catalogue", "addToCart", "order", "book", "location", "flow", "handoff", "goToSet", "list", "aiCustom"]);
    const triggerMatch = input.match(/when\s+(?:someone|a customer|people)\s+(?:says?|types?|writes?)\s+(.+?)\s*,?\s+show\s+(.+)$/i);
    const keywordMatch = triggerMatch?.[1] || input.match(/(?:when|if)\s+(?:someone|a customer)\s+(?:says?|types?)\s+(.+?)(?:\s+show\s+|\s+then\s+show\s+)(.+)$/i)?.[1] || "";
    const buttonText = triggerMatch?.[2] || input.match(/(?:when|if)\s+(?:someone|a customer)\s+(?:says?|types?)\s+.+?\s+(?:show|then show)\s+(.+)$/i)?.[1] || "";
    const keywords = splitNaturalList(keywordMatch.replace(/[.!?]+$/, ""));
    const labels = splitNaturalList(buttonText.replace(/[.!?]+$/, ""));
    const requested = labels.length ? labels : ["Talk to team"];
    const buttons = requested.map(naturalAction);
    const rejectedActions = buttons.filter(item => !allowed.has(item.action.type));
    const safeButtons = buttons.filter(item => allowed.has(item.action.type));
    const accountId = context.accountId || "mossgrove-studio";
    const id = "ai-" + slugify(input).slice(0, 40) + "-" + Date.now().toString(36);
    const set = makeSet({
      id, name: keywords.length ? keywords.map(item => item[0].toUpperCase() + item.slice(1)).join(", ") : "AI drafted buttons",
      accountId, businessType: context.businessType || "Retail / products",
      enabled: false, priority: 50, status: "draft", version: 1, createdBy: "ai",
      trigger: { kind: "keyword", categories: [], postIds: [], keywords, matchMode: "any", appliesTo: "allChats", cooldownMinutes: 10 },
      message: {
        type: "text",
        header: "BUSINESS ASSISTANT",
        body: "I can help with that. Choose an option below.",
        footer: "Drafted with Nodemia AI · Owner approval required",
        buttons: safeButtons.slice(0, 3),
        products: clone(context.catalogue || [])
      }
    });
    const suggestions = keywords.map(keyword => ({
      keyword,
      synonyms: ["cost", "price", "rate", "igiciro"].filter(item => item !== keyword),
      translations: [
        { language: "French", value: keyword === "price" ? "prix" : keyword === "cost" ? "coût" : "" },
        { language: "Kinyarwanda", value: keyword === "price" || keyword === "cost" ? "igiciro" : "" }
      ].filter(item => item.value)
    }));
    return { set, keywords, suggestions, rejectedActions: rejectedActions.map(item => item.label), mode: "new" };
  }
};

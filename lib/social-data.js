const STORAGE_KEY = "nodemia.interactions.v2";
const DAY = 24 * 60 * 60 * 1000;

const SMOKE_FIXTURES_ENABLED = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";
const CONTACT_SEEDS = SMOKE_FIXTURES_ENABLED ? [
  { id: "yael", name: "Yael", handle: "yael", initials: "YL", tone: "forest", verified: false, kind: "person" },
  { id: "mossgrove", name: "Mossgrove Studio", handle: "mossgrove.studio", initials: "MS", tone: "sunset", verified: false, kind: "business" },
  { id: "mugambi", name: "mugambi", handle: "mugambi", initials: "MN", tone: "forest", verified: false, kind: "person" },
  { id: "pbg.gloria", name: "pbg.gloria", handle: "pbg.gloria", initials: "PG", tone: "green", verified: false, kind: "person" },
  { id: "ryaanxiv", name: "ryaanxiv", handle: "ryaanxiv", initials: "RX", tone: "sunset", verified: false, kind: "person" },
  { id: "kivu-view", name: "Kivu View Lodge", handle: "kivu.view.lodge", initials: "KV", tone: "green", verified: true, kind: "business" },
  { id: "mancity", name: "mancity", handle: "mancity", initials: "MC", tone: "mint", verified: true, kind: "person" },
  { id: "amani-sounds", name: "Amani Sounds", handle: "amani.sounds", initials: "AS", tone: "sunset", verified: false, kind: "person" },
  { id: "kigali-design-week", name: "Kigali Design Week", handle: "kigali.design.week", initials: "KD", tone: "forest", verified: true, kind: "business" },
  { id: "umurava-creative", name: "Umurava Creative", handle: "umurava.creative", initials: "UC", tone: "green", verified: false, kind: "business" }
]; : [];

function safeRead() {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(value)) return value.filter(item => item && item.contactId && item.ts && ["message", "share", "receive"].includes(item.kind)).slice(-500);
  } catch (error) {}
  return null;
}
function safeWrite(rows) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(-500))); return true; }
  catch (error) { return false; }
}
function seededInteractions() {
  if(!SMOKE_FIXTURES_ENABLED)return [];
  const pattern = [
    ["yael", "message", 2], ["yael", "receive", 1], ["yael", "share", 1],
    ["mossgrove", "message", 3], ["mossgrove", "receive", 2], ["mossgrove", "share", 3],
    ["mugambi", "message", 4], ["mugambi", "receive", 3], ["mugambi", "share", 2],
    ["pbg.gloria", "message", 2], ["pbg.gloria", "receive", 2], ["pbg.gloria", "share", 1],
    ["ryaanxiv", "message", 3], ["ryaanxiv", "receive", 2], ["ryaanxiv", "share", 2],
    ["kivu-view", "message", 1], ["kivu-view", "share", 2],
    ["mancity", "message", 1], ["mancity", "share", 2]
  ];
  const rows = [];
  pattern.forEach(([contactId, kind, count], groupIndex) => {
    for (let index = 0; index < count; index += 1) {
      rows.push({ contactId, kind, ts: Date.now() - ((index * 2 + groupIndex % 5) % 25) * DAY });
    }
  });
  return rows.sort((a, b) => a.ts - b.ts).slice(-500);
}
export function getInteractions() {
  if (typeof window === "undefined") return [];
  const existing = safeRead();
  if (existing) return existing;
  safeWrite([]);
  return [];
}
export function recordInteraction(contactId, kind) {
  if (typeof window === "undefined" || !contactId || !["message", "share", "receive"].includes(kind)) return [];
  const rows = getInteractions();
  const next = [...rows, { contactId: String(contactId), kind, ts: Date.now() }].slice(-500);
  safeWrite(next);
  return next;
}
export function getContacts(threads = [], currentUser = {}) {
  const rows = new Map(CONTACT_SEEDS.map(contact => [contact.id, { ...contact }]));
  (Array.isArray(threads) ? threads : []).forEach(thread => {
    if (!thread || !thread.id || !thread.name) return;
    const existing = rows.get(String(thread.id));
    const name = String(thread.name);
    const handle = String(thread.handle || name.toLowerCase().replace(/[^a-z0-9.]+/g, ".").replace(/^\.|\.$/g, ""));
    rows.set(String(thread.id), { ...(existing || {}), id: String(thread.id), name, handle, initials: thread.initials || existing?.initials || name.slice(0, 2).toUpperCase(), tone: thread.tone || existing?.tone || "forest", verified: !!(thread.verified || existing?.verified), kind: thread.kind === "business" ? "business" : (thread.kind || existing?.kind || "person") });
  });
  const ownIds = new Set([currentUser?.id, currentUser?.handle, currentUser?.username].filter(Boolean).map(value => String(value).toLowerCase()));
  const ownNames = new Set([currentUser?.name, currentUser?.fullName].filter(Boolean).map(value => String(value).trim().toLowerCase()));
  return Array.from(rows.values()).filter(contact =>
    !ownIds.has(contact.id.toLowerCase()) &&
    !ownIds.has(contact.handle.toLowerCase()) &&
    !ownNames.has(contact.name.trim().toLowerCase())
  );
}
export function getRankedContacts(limit = 8, contacts = CONTACT_SEEDS) {
  const rows = getInteractions();
  const now = Date.now();
  const scoreById = new Map();
  rows.forEach(entry => {
    const ageDays = Math.max(0, (now - entry.ts) / DAY);
    if (ageDays > 30) return;
    const weight = Math.exp(-ageDays / 14);
    const factor = entry.kind === "share" ? 3 : entry.kind === "message" ? 2 : 1;
    const current = scoreById.get(entry.contactId) || { score: 0, latest: 0 };
    current.score += factor * weight;
    current.latest = Math.max(current.latest, entry.ts);
    scoreById.set(entry.contactId, current);
  });
  return (Array.isArray(contacts) ? contacts : CONTACT_SEEDS).map(contact => ({
    ...contact,
    score: scoreById.get(contact.id)?.score || 0,
    lastInteraction: scoreById.get(contact.id)?.latest || 0
  })).sort((a, b) => b.score - a.score || b.lastInteraction - a.lastInteraction || a.name.localeCompare(b.name)).slice(0, Math.max(0, limit));
}
export function normalizeContactQuery(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}
export function rankContactMatches(contacts, query) {
  const needle = normalizeContactQuery(query);
  if (!needle) return [];
  const score = value => {
    const normalized = normalizeContactQuery(value);
    if (normalized === needle) return 4;
    if (normalized.startsWith(needle)) return 3;
    if (normalized.split(/[\s._-]+/).some(part => part.startsWith(needle))) return 2;
    return normalized.includes(needle) ? 1 : 0;
  };
  return (contacts || []).map(contact => ({
    ...contact,
    matchQuality: Math.max(score(contact.name), score(contact.handle))
  })).filter(contact => contact.matchQuality > 0).sort((a, b) =>
    b.matchQuality - a.matchQuality || b.score - a.score || b.lastInteraction - a.lastInteraction || a.name.localeCompare(b.name)
  );
}
export function buildShareLink(type, id) {
  if (typeof window === "undefined") return "";
  const key = type === "reel" ? "reel" : type === "product" ? "product" : "post";
  return window.location.origin + "/#/" + (type === "reel" ? "reels" : "home") + "?" + key + "=" + encodeURIComponent(id || "");
}

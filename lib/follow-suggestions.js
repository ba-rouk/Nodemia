const FOLLOWING_KEY = "nodemia.following.v2";
const DISMISSED_KEY = "nodemia.followSuggestions.dismissed.v2";

const SMOKE_FIXTURES_ENABLED = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";
const FOLLOW_CANDIDATES = SMOKE_FIXTURES_ENABLED ? [
  { id: "yael", name: "yael", handle: "yael", initials: "YL", tone: "forest", verified: false, kind: "person", city: "Kigali", interests: ["Music", "Tech"], mutualFollows: ["mugambi", "pbg.gloria", "ryaanxiv"] },
  { id: "mugambi", name: "mugambi", handle: "mugambi", initials: "MN", tone: "forest", verified: false, kind: "person", city: "Kigali", interests: ["Football", "Music"], mutualFollows: ["yael", "pbg.gloria", "ryaanxiv", "man city"] },
  { id: "pbg.gloria", name: "pbg.gloria", handle: "pbg.gloria", initials: "PG", tone: "green", verified: false, kind: "person", city: "Kigali", interests: ["Music", "Local business"], mutualFollows: ["yael", "mugambi"] },
  { id: "ryaanxiv", name: "ryaanxiv", handle: "ryaanxiv", initials: "RX", tone: "sunset", verified: false, kind: "person", city: "Kigali", interests: ["Football", "Tech"], mutualFollows: ["yael", "mugambi", "pbg.gloria"] },
  { id: "mancity", name: "mancity", handle: "mancity", initials: "MC", tone: "mint", verified: true, kind: "person", city: "Manchester", interests: ["Football"], mutualFollows: [] },
  { id: "mossgrove-studio", name: "Mossgrove Studio", handle: "mossgrove.studio", initials: "MS", tone: "sunset", verified: false, kind: "business", city: "Kigali", interests: ["Tech", "Local business"], mutualFollows: ["yael", "mugambi"] },
  { id: "kivu-view-lodge", name: "Kivu View Lodge", handle: "kivu.view.lodge", initials: "KV", tone: "green", verified: true, kind: "business", city: "Rubavu", interests: ["Local business"], mutualFollows: ["pbg.gloria"] },
  { id: "umurava-kitchen", name: "Umurava Kitchen", handle: "umurava.kitchen", initials: "UK", tone: "mint", verified: false, kind: "business", city: "Kigali", interests: ["Local business"], mutualFollows: [] },
  { id: "kigali-product-circle", name: "Kigali Product Circle", handle: "kigali.product.circle", initials: "KP", tone: "forest", verified: true, kind: "business", city: "Kigali", interests: ["Tech"], mutualFollows: ["yael", "ryaanxiv"] },
  { id: "amani-sounds", name: "Amani Sounds", handle: "amani.sounds", initials: "AS", tone: "sunset", verified: false, kind: "person", city: "Kigali", interests: ["Music"], mutualFollows: [] },
  { id: "umurava-creative", name: "Umurava Creative", handle: "umurava.creative", initials: "UC", tone: "green", verified: false, kind: "business", city: "Kigali", interests: ["Tech", "Local business"], mutualFollows: ["ryaanxiv"] }
]; : [];

function safeReadObject(key, fallback) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : fallback;
  } catch (error) {
    return fallback;
  }
}
function normal(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}
function normalId(value) {
  return normal(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function getFollowCandidates() {
  return FOLLOW_CANDIDATES.map(candidate => ({ ...candidate, interests: [...candidate.interests], mutualFollows: [...candidate.mutualFollows] }));
}
export function resolveFollowId(value) {
  const needle = normal(value);
  const candidate = FOLLOW_CANDIDATES.find(item => normal(item.id) === needle || normal(item.handle) === needle || normal(item.name) === needle || normalId(item.name) === normalId(value));
  return candidate?.id || normalId(value);
}
export function getFollowingState() {
  if (typeof window === "undefined") return {};
  return safeReadObject(FOLLOWING_KEY, {});
}
export function saveFollowingState(value) {
  const next = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  try { window.localStorage.setItem(FOLLOWING_KEY, JSON.stringify(next)); } catch (error) {}
  return next;
}
export function toggleFollowingState(current, value) {
  const id = resolveFollowId(value);
  const next = { ...(current || {}) };
  if (next[id]) delete next[id];
  else next[id] = true;
  saveFollowingState(next);
  return { following: next, isFollowing: !!next[id], id };
}
export function getDismissedSuggestions() {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) || "[]");
    return Array.isArray(value) ? value.map(String) : [];
  } catch (error) {
    return [];
  }
}
export function dismissFollowSuggestion(value) {
  const id = resolveFollowId(value);
  const next = Array.from(new Set([...getDismissedSuggestions(), id]));
  try { window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch (error) {}
  return next;
}
export function getFollowSuggestions({ currentUser = {}, following = {}, dismissed = [] } = {}) {
  const self = new Set([currentUser.id, currentUser.handle, currentUser.username, currentUser.name].filter(Boolean).map(normal));
  const followingIds = new Set(Object.keys(following || {}).filter(id => following[id]).map(resolveFollowId));
  const dismissedIds = new Set((dismissed || []).map(resolveFollowId));
  const interests = new Set((currentUser.interests || []).map(normal));
  const city = normal(currentUser.city || "Kigali");
  return FOLLOW_CANDIDATES.map(candidate => {
    const mutualFollows = candidate.mutualFollows.length;
    const interestMatches = candidate.interests.filter(interest => interests.has(normal(interest)));
    const sameCity = !!city && city === normal(candidate.city);
    const verifiedBonus = candidate.verified ? 0.5 : 0;
    const score = mutualFollows * 3 + interestMatches.length * 2 + (sameCity ? 1 : 0) + verifiedBonus;
    const mutualLabel = candidate.mutualFollows.slice(0, 2).join(", ");
    const moreMutuals = Math.max(0, candidate.mutualFollows.length - 2);
    const reason = candidate.mutualFollows.length
      ? "Followed by " + mutualLabel + (moreMutuals ? " + " + moreMutuals + " more" : "")
      : candidate.kind === "business" ? "Business · " + candidate.city
      : interestMatches.length ? "Popular in " + interestMatches[0]
      : "Suggested for you";
    return { ...candidate, mutualCount: mutualFollows, interestMatches, sameCity, score, reason };
  }).filter(candidate =>
    !self.has(normal(candidate.id)) &&
    !self.has(normal(candidate.handle)) &&
    !self.has(normal(candidate.name)) &&
    !followingIds.has(candidate.id) &&
    !dismissedIds.has(candidate.id)
  ).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 12);
}

const PREFIX = "nodemia.social-store.v1";

function storageKey(accountId, bucket) {
  const account = String(accountId || "demo-account").trim() || "demo-account";
  return PREFIX + ":" + encodeURIComponent(account) + ":" + String(bucket || "default");
}

export function readSocialBucket(accountId, bucket, fallback = []) {
  if (typeof window === "undefined") return fallback;
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey(accountId, bucket)) || "null");
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function mediaSafeMetadata(value) {
  if (typeof Blob !== "undefined" && value instanceof Blob) return undefined;
  if (typeof value === "string") {
    return /^(?:data:|blob:)/i.test(value) ? undefined : value;
  }
  if (Array.isArray(value)) {
    return value.map(mediaSafeMetadata).filter(item => item !== undefined);
  }
  if (value && typeof value === "object") {
    const output = {};
    Object.entries(value).forEach(([key, item]) => {
      if (/^(?:blob|file|buffer|binary|bytes)$/i.test(key)) return;
      const safe = mediaSafeMetadata(item);
      if (safe !== undefined) output[key] = safe;
    });
    return output;
  }
  return value;
}

export function writeSocialBucket(accountId, bucket, value) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(storageKey(accountId, bucket), JSON.stringify(mediaSafeMetadata(value)));
    return true;
  } catch {
    return false;
  }
}

export function updateSocialBucket(accountId, bucket, updater, fallback = []) {
  const current = readSocialBucket(accountId, bucket, fallback);
  const next = typeof updater === "function" ? updater(current) : updater;
  writeSocialBucket(accountId, bucket, next);
  return next;
}

export function getSharedPosts(accountId) { return readSocialBucket(accountId, "posts", []); }
export function saveSharedPosts(accountId, posts) { return writeSocialBucket(accountId, "posts", Array.isArray(posts) ? posts : []); }
export function getPostDrafts(accountId) { return readSocialBucket(accountId, "drafts", []); }
export function savePostDrafts(accountId, drafts) { return writeSocialBucket(accountId, "drafts", Array.isArray(drafts) ? drafts : []); }
export function getSavedPostIds(accountId) { return readSocialBucket(accountId, "saved", []); }
export function saveSavedPostIds(accountId, ids) { return writeSocialBucket(accountId, "saved", Array.from(new Set(Array.isArray(ids) ? ids.map(String) : []))); }
export function getScheduledPosts(accountId) { return readSocialBucket(accountId, "scheduled", []); }
export function saveScheduledPosts(accountId, posts) { return writeSocialBucket(accountId, "scheduled", Array.isArray(posts) ? posts : []); }
export function getHiddenPostIds(accountId) { return readSocialBucket(accountId, "hidden", []); }
export function saveHiddenPostIds(accountId, ids) { return writeSocialBucket(accountId, "hidden", Array.from(new Set(Array.isArray(ids) ? ids.map(String) : []))); }
export function getMutedTopics(accountId) { return readSocialBucket(accountId, "muted-topics", []); }
export function saveMutedTopics(accountId, topics) { return writeSocialBucket(accountId, "muted-topics", Array.from(new Set(Array.isArray(topics) ? topics.map(String) : []))); }
export function getAudienceSettings(accountId) {
  return readSocialBucket(accountId, "audience", { closeFriends: [], privateProfile: false });
}
export function saveAudienceSettings(accountId, settings) { return writeSocialBucket(accountId, "audience", settings || {}); }
export function getPostOptions(accountId) { return readSocialBucket(accountId, "post-options", {}); }
export function savePostOptions(accountId, options) { return writeSocialBucket(accountId, "post-options", options || {}); }
export function getNotificationItems(accountId) { return readSocialBucket(accountId, "notifications", []); }
export function saveNotificationItems(accountId, items) { return writeSocialBucket(accountId, "notifications", Array.isArray(items) ? items : []); }

export function getOrders(accountId) { return readSocialBucket(accountId, "orders", []); }
export function saveOrders(accountId, orders) { return writeSocialBucket(accountId, "orders", Array.isArray(orders) ? orders : []); }
export function getBookings(accountId) { return readSocialBucket(accountId, "bookings", []); }
export function saveBookings(accountId, bookings) { return writeSocialBucket(accountId, "bookings", Array.isArray(bookings) ? bookings : []); }
export function getCartItems(accountId) { return readSocialBucket(accountId, "cart", []); }
export function saveCartItems(accountId, items) { return writeSocialBucket(accountId, "cart", Array.isArray(items) ? items : []); }

export function getFollowerHandles(accountId) { return readSocialBucket(accountId, "followers", ["mugambi","pbg.gloria","kigali.frames"]); }
export function saveFollowerHandles(accountId, handles) { return writeSocialBucket(accountId, "followers", Array.from(new Set(Array.isArray(handles) ? handles.map(String) : []))); }

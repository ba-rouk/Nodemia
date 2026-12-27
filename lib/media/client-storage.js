import { LIMITS } from "./limits";

const DATABASE_NAME = "nodemia-media";
const DATABASE_VERSION = 2;
const ITEM_STORE = "items";
const OBJECT_STORE = "objects";
const URL_CACHE = new Map();

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Media storage request failed."));
  });
}

function transactionResult(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(true);
    transaction.onabort = () => reject(transaction.error || new Error("Media storage transaction was aborted."));
    transaction.onerror = () => reject(transaction.error || new Error("Media storage transaction failed."));
  });
}

export function openMediaDatabase() {
  if (typeof indexedDB === "undefined") {
    const error = new Error("IndexedDB is not available in this browser.");
    error.code = "MEDIA_STORAGE_UNAVAILABLE";
    return Promise.reject(error);
  }
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains(ITEM_STORE)) {
      database.createObjectStore(ITEM_STORE, { keyPath: "id" });
    }
    if (!database.objectStoreNames.contains(OBJECT_STORE)) {
      database.createObjectStore(OBJECT_STORE, { keyPath: "key" });
    }
  };
  return requestResult(request);
}

export async function estimateMediaStorage() {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { usage: 0, quota: 0, available: 0, supported: false };
  }
  const estimate = await navigator.storage.estimate();
  const usage = Number(estimate.usage) || 0;
  const quota = Number(estimate.quota) || 0;
  return {
    usage,
    quota,
    available: Math.max(0, quota - usage),
    supported: quota > 0
  };
}

export async function putObject(key, body, {
  contentType = body?.type || "application/octet-stream",
  cacheControl = "private, max-age=0"
} = {}) {
  if (!key || !body || typeof body.size !== "number") {
    throw new Error("A storage key and Blob are required.");
  }
  const estimate = await estimateMediaStorage();
  if (estimate.supported && body.size > estimate.available) {
    const error = new Error("Not enough space on this device");
    error.code = "MEDIA_DEVICE_QUOTA_EXCEEDED";
    throw error;
  }
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readwrite");
    transaction.objectStore(OBJECT_STORE).put({
      key: String(key),
      blob: body,
      contentType,
      cacheControl,
      bytes: Number(body.size) || 0,
      updatedAt: Date.now()
    });
    await transactionResult(transaction);
  } finally {
    database.close();
  }
  const cached = URL_CACHE.get(String(key));
  if (cached) {
    URL.revokeObjectURL(cached);
    URL_CACHE.delete(String(key));
  }
  return { key: String(key), bytes: Number(body.size) || 0 };
}

export async function getObject(key) {
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readonly");
    const request = transaction.objectStore(OBJECT_STORE).get(String(key));
    const record = await requestResult(request);
    return record?.blob || null;
  } finally {
    database.close();
  }
}

export async function getUrl(key) {
  if (!key) return "";
  const normalized = String(key);
  const cached = URL_CACHE.get(normalized);
  if (cached) return cached;
  const blob = await getObject(normalized);
  if (!blob) return "";
  const url = URL.createObjectURL(blob);
  URL_CACHE.set(normalized, url);
  return url;
}

export async function deleteObject(key) {
  if (!key) return;
  const normalized = String(key);
  const cached = URL_CACHE.get(normalized);
  if (cached) {
    URL.revokeObjectURL(cached);
    URL_CACHE.delete(normalized);
  }
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readwrite");
    transaction.objectStore(OBJECT_STORE).delete(normalized);
    await transactionResult(transaction);
  } finally {
    database.close();
  }
}

function metadataOnly(record) {
  const output = { ...(record || {}) };
  for (const field of ["blob", "file", "buffer", "data", "url", "mediaUrl", "imageUrl", "videoUrl", "thumb", "poster"]) {
    const value = output[field];
    if ((typeof Blob !== "undefined" && value instanceof Blob) || (typeof value === "string" && /^(?:data:|blob:)/i.test(value))) {
      delete output[field];
    }
  }
  return output;
}

export async function putMediaRecord(record) {
  if (!record?.id) throw new Error("A media id is required.");
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(ITEM_STORE, "readwrite");
    transaction.objectStore(ITEM_STORE).put(metadataOnly(record));
    await transactionResult(transaction);
  } finally {
    database.close();
  }
  return metadataOnly(record);
}

async function migrateLegacyIndexedDbItems() {
  const database = await openMediaDatabase();
  let rows = [];
  try {
    if (database.objectStoreNames.contains(ITEM_STORE)) {
      const transaction = database.transaction(ITEM_STORE, "readonly");
      rows = await requestResult(transaction.objectStore(ITEM_STORE).getAll());
    }
  } finally {
    database.close();
  }

  for (const legacy of Array.isArray(rows) ? rows : []) {
    if (!(legacy?.blob instanceof Blob)) continue;
    const originalKey = "media/legacy/" + encodeURIComponent(String(legacy.id)) + "/original";
    await putObject(originalKey, legacy.blob, {
      contentType: legacy.type || legacy.blob.type || "application/octet-stream",
      cacheControl: "private, max-age=0"
    });

    let posterKey = "";
    let posterBlob = null;
    if (typeof legacy.thumb === "string" && /^data:/i.test(legacy.thumb)) {
      try {
        posterBlob = await fetch(legacy.thumb).then(response => {
          if (!response.ok) throw new Error("Legacy thumbnail could not be read.");
          return response.blob();
        });
        posterKey = "media/legacy/" + encodeURIComponent(String(legacy.id)) + "/poster";
        await putObject(posterKey, posterBlob, {
          contentType: posterBlob.type || "image/jpeg",
          cacheControl: "private, max-age=0"
        });
      } catch (error) {
        posterKey = "";
      }
    }

    const mime = legacy.type || legacy.blob.type || "application/octet-stream";
    const kind = String(mime).startsWith("video/") ? "video" : "image";
    const originalBytes = Number(legacy.blob.size) || 0;
    const posterVariant = posterBlob ? [{
      name: "thumb",
      key: posterKey,
      mime: posterBlob.type || "image/jpeg",
      width: 0,
      height: 0,
      bytes: Number(posterBlob.size) || 0
    }] : [];
    await putMediaRecord({
      id: String(legacy.id),
      name: legacy.name || "Legacy upload",
      kind,
      status: "ready",
      mime,
      width: Number(legacy.width) || 0,
      height: Number(legacy.height) || 0,
      durationSec: Number(legacy.duration) || 0,
      bytesOriginal: originalBytes,
      bytesStored: originalBytes + (Number(posterBlob?.size) || 0),
      sha256: null,
      variants: [
        ...posterVariant,
        { name: "feed", key: originalKey, mime, width: Number(legacy.width) || 0, height: Number(legacy.height) || 0, bytes: originalBytes },
        { name: "large", key: originalKey, mime, width: Number(legacy.width) || 0, height: Number(legacy.height) || 0, bytes: originalBytes }
      ],
      posterKey,
      refs: 0,
      createdAt: Number(legacy.createdAt) || Date.now(),
      storageMode: "indexeddb",
      legacyImported: true
    });
  }
}

export async function getMediaRecords() {
  await migrateLegacyIndexedDbItems();
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(ITEM_STORE, "readonly");
    const rows = await requestResult(transaction.objectStore(ITEM_STORE).getAll());
    return (Array.isArray(rows) ? rows : []).map(metadataOnly)
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  } finally {
    database.close();
  }
}

export async function deleteMediaRecord(id) {
  if (!id) return;
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(ITEM_STORE, "readwrite");
    transaction.objectStore(ITEM_STORE).delete(String(id));
    await transactionResult(transaction);
  } finally {
    database.close();
  }
}

function walkMediaValues(value, report, path) {
  if (typeof value === "string") {
    if (/^data:/i.test(value)) {
      const headerEnd = value.indexOf(",");
      const payload = headerEnd >= 0 ? value.slice(headerEnd + 1) : "";
      const base64 = /;base64/i.test(value.slice(0, Math.max(0, headerEnd)));
      report.dataUrlCount += 1;
      report.dataUrlBytes += base64 ? Math.floor(payload.length * 0.75) : payload.length;
      report.dataUrlLocations.push(path);
    } else if (/^blob:/i.test(value)) {
      report.blobUrlCount += 1;
      report.blobUrlLocations.push(path);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkMediaValues(item, report, path + "[" + index + "]"));
    return;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, item]) => walkMediaValues(item, report, path + "." + key));
  }
}

export async function auditMediaStorage() {
  const report = {
    localStorage: { keys: [], dataUrlCount: 0, dataUrlBytes: 0, blobUrlCount: 0, dataUrlLocations: [], blobUrlLocations: [] },
    indexedDb: { metadataRecords: 0, objectCount: 0, objectBytes: 0, legacyBlobBytes: 0, legacyDataUrlBytes: 0 },
    browserQuota: await estimateMediaStorage()
  };
  if (typeof localStorage !== "undefined") {
    const keys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && (/nodemia\.(userStories|profilePhoto|coverPhoto|moodBoardMedia)/i.test(key) || /nodemia\.social-store.*:(posts|drafts|scheduled)/i.test(key))) {
        keys.push(key);
        try {
          const value = localStorage.getItem(key) || "";
          const parsed = JSON.parse(value);
          walkMediaValues(parsed, report.localStorage, key);
          walkMediaValues(value, report.localStorage, key + ".raw");
        } catch (error) {
          walkMediaValues(localStorage.getItem(key) || "", report.localStorage, key);
        }
      }
    }
    report.localStorage.keys = keys;
  }
  if (typeof indexedDB !== "undefined") {
    const database = await openMediaDatabase();
    try {
      const stores = Array.from(database.objectStoreNames);
      const transaction = database.transaction(stores, "readonly");
      if (stores.includes(ITEM_STORE)) {
        const rows = await requestResult(transaction.objectStore(ITEM_STORE).getAll());
        report.indexedDb.metadataRecords = rows.length;
        rows.forEach((row, index) => {
          if (row?.blob instanceof Blob) report.indexedDb.legacyBlobBytes += row.blob.size;
          if (typeof row?.thumb === "string" && /^data:/i.test(row.thumb)) {
            const comma = row.thumb.indexOf(",");
            const payload = comma >= 0 ? row.thumb.slice(comma + 1) : "";
            report.indexedDb.legacyDataUrlBytes += Math.floor(payload.length * 0.75);
          }
        });
      }
      if (stores.includes(OBJECT_STORE)) {
        const objects = await requestResult(transaction.objectStore(OBJECT_STORE).getAll());
        report.indexedDb.objectCount = objects.length;
        report.indexedDb.objectBytes = objects.reduce((sum, row) => sum + (Number(row.bytes) || row.blob?.size || 0), 0);
      }
    } finally {
      database.close();
    }
  }
  return report;
}

export function revokeMediaObjectUrls() {
  URL_CACHE.forEach(url => URL.revokeObjectURL(url));
  URL_CACHE.clear();
}

export const STATIC_MEDIA_LIMITS = LIMITS;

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

async function migrateLegacyIndexedDbItems(ownerId = "local-owner") {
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
      ownerId: legacy.ownerId || String(ownerId || "local-owner"),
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

export async function getMediaRecords(ownerId = "") {
  await migrateLegacyIndexedDbItems(ownerId || "local-owner");
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(ITEM_STORE, "readonly");
    const rows = await requestResult(transaction.objectStore(ITEM_STORE).getAll());
    return (Array.isArray(rows) ? rows : [])
      .map(metadataOnly)
      .filter(record => !ownerId || String(record.ownerId || "local-owner") === String(ownerId))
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

function dataUrlByteLength(value) {
  const headerEnd = value.indexOf(",");
  if (headerEnd < 0) return 0;
  const header = value.slice(0, headerEnd);
  const payload = value.slice(headerEnd + 1);
  if (/;base64/i.test(header)) {
    const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor(payload.length * 3 / 4) - padding);
  }
  try {
    return new Blob([decodeURIComponent(payload)]).size;
  } catch (error) {
    return new Blob([payload]).size;
  }
}

function walkMediaValues(value, report, path) {
  if (typeof value === "string") {
    if (/^data:/i.test(value)) {
      const bytes = dataUrlByteLength(value);
      report.dataUrlCount += 1;
      report.dataUrlBytes += bytes;
      report.dataUrlLocations.push(path);
      report.dataUrlItems?.push({ path, bytes });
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
    localStorage: {
      totalKeys: 0,
      mediaKeys: [],
      mediaValueBytes: 0,
      dataUrlCount: 0,
      dataUrlBytes: 0,
      blobUrlCount: 0,
      dataUrlLocations: [],
      dataUrlItems: [],
      blobUrlLocations: []
    },
    indexedDb: {
      stores: {},
      metadataRecords: 0,
      objectCount: 0,
      objectBytes: 0,
      legacyBlobBytes: 0,
      legacyDataUrlBytes: 0,
      legacyBlobItems: [],
      legacyDataUrlItems: []
    },
    browserQuota: await estimateMediaStorage()
  };

  if (typeof localStorage !== "undefined") {
    const details = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key) continue;
      const value = localStorage.getItem(key) || "";
      const mediaValueBytes = new Blob([value]).size;
      const beforeDataUrls = report.localStorage.dataUrlBytes;
      const beforeBlobUrls = report.localStorage.blobUrlCount;

      try {
        walkMediaValues(JSON.parse(value), report.localStorage, key);
      } catch (error) {
        walkMediaValues(value, report.localStorage, key);
      }

      const dataUrlBytes = report.localStorage.dataUrlBytes - beforeDataUrls;
      const blobUrlCount = report.localStorage.blobUrlCount - beforeBlobUrls;
      const looksLikeMediaKey = /media|story|profilePhoto|coverPhoto|moodBoard/i.test(key);
      if (looksLikeMediaKey || dataUrlBytes > 0 || blobUrlCount > 0) {
        details.push({
          key,
          serializedBytes: mediaValueBytes,
          dataUrlBytes,
          blobUrlCount
        });
        report.localStorage.mediaValueBytes += mediaValueBytes;
      }
    }
    report.localStorage.totalKeys = localStorage.length;
    report.localStorage.mediaKeys = details;
  }

  if (typeof indexedDB !== "undefined") {
    const database = await openMediaDatabase();
    try {
      const storeNames = Array.from(database.objectStoreNames);
      const transaction = database.transaction(storeNames, "readonly");
      const requests = storeNames.map(name => ({
        name,
        request: transaction.objectStore(name).getAll()
      }));
      const rowsByStore = await Promise.all(requests.map(async item => ({
        name: item.name,
        rows: await requestResult(item.request)
      })));

      for (const { name, rows } of rowsByStore) {
        const detail = {
          records: Array.isArray(rows) ? rows.length : 0,
          blobCount: 0,
          blobBytes: 0,
          blobItems: [],
          dataUrlCount: 0,
          dataUrlBytes: 0,
          dataUrlItems: []
        };
        for (const row of Array.isArray(rows) ? rows : []) {
          const inspect = (value, valuePath) => {
            if (typeof Blob !== "undefined" && value instanceof Blob) {
              detail.blobCount += 1;
              detail.blobBytes += value.size;
              detail.blobItems.push({ path: valuePath, bytes: value.size, mime: value.type || "" });
              return;
            }
            if (typeof value === "string" && /^data:/i.test(value)) {
              const bytes = dataUrlByteLength(value);
              detail.dataUrlCount += 1;
              detail.dataUrlBytes += bytes;
              detail.dataUrlItems.push({ path: valuePath, bytes });
              return;
            }
            if (Array.isArray(value)) {
              value.forEach((item, index) => inspect(item, valuePath + "[" + index + "]"));
              return;
            }
            if (value && typeof value === "object") {
              Object.entries(value).forEach(([key, item]) => inspect(item, valuePath + "." + key));
            }
          };
          inspect(row, name + "[" + String(row?.id || "") + "]");
        }
        report.indexedDb.stores[name] = detail;
        report.indexedDb.legacyBlobBytes += detail.blobBytes;
        report.indexedDb.legacyDataUrlBytes += detail.dataUrlBytes;
        report.indexedDb.legacyBlobItems.push(...detail.blobItems);
        report.indexedDb.legacyDataUrlItems.push(...detail.dataUrlItems);
        if (name === ITEM_STORE) report.indexedDb.metadataRecords = detail.records;
        if (name === OBJECT_STORE) {
          report.indexedDb.objectCount = detail.records;
          report.indexedDb.objectBytes = detail.blobBytes;
        }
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

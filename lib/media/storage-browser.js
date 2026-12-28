const DB_NAME = "nodemia-media";
const STORE_NAME = "objects";
const DEFAULT_QUOTA = 2 * 1024 * 1024 * 1024;
const objectUrlCache = new Map();

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is unavailable."));
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: "key" });
      if (!request.result.objectStoreNames.contains("items")) request.result.createObjectStore("items", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local media storage."));
  });
}

export async function putObject(key, body, options = {}) {
  const previousUrl = objectUrlCache.get(key);
  if (previousUrl) { URL.revokeObjectURL(previousUrl); objectUrlCache.delete(key); }
  const estimate = await navigator.storage?.estimate?.();
  const quota = Math.min(Number(estimate?.quota || DEFAULT_QUOTA), DEFAULT_QUOTA);
  const usage = Number(estimate?.usage || 0);
  const bytes = Number(body?.size ?? body?.byteLength ?? 0);
  if (usage + bytes > quota) {
    const error = new Error("Not enough space on this device");
    error.code = "DEVICE_STORAGE_FULL";
    throw error;
  }
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ key, blob: body, contentType: options.contentType || body.type || "application/octet-stream", cacheControl: options.cacheControl || "public, max-age=31536000, immutable", createdAt: Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("Could not save media locally."));
      tx.onabort = () => reject(tx.error || new Error("Media save was cancelled."));
    });
    return { key, bytes };
  } finally { db.close(); }
}

export async function getUrl(key) {
  const db = await openDatabase();
  try {
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!record?.blob) throw new Error("Media object was not found.");
    if (!objectUrlCache.has(key)) objectUrlCache.set(key, URL.createObjectURL(record.blob));
    return objectUrlCache.get(key);
  } finally { db.close(); }
}

export async function saveRecord(record) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ key: "record:" + record.id, record, createdAt: record.createdAt || Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function listRecords() {
  const db = await openDatabase();
  try {
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    return rows.filter(row => row.key?.startsWith("record:")).map(row => row.record).filter(Boolean);
  } finally { db.close(); }
}

export async function saveLegacyItem(record) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction("items", "readwrite");
      tx.objectStore("items").put(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function listLegacyItems() {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("items", "readonly").objectStore("items").getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function deleteLegacyItem(id) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction("items", "readwrite");
      tx.objectStore("items").delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function getBlob(key) {
  const db = await openDatabase();
  try {
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return record?.blob || null;
  } finally { db.close(); }
}

export async function deleteObject(key) {
  const cachedUrl = objectUrlCache.get(key);
  if (cachedUrl) { URL.revokeObjectURL(cachedUrl); objectUrlCache.delete(key); }
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

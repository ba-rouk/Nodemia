export const LIMITS = Object.freeze({
  MAX_MEDIA_ITEMS: 10,
  MAX_VIDEO_SECONDS: 90,
  MAX_IMAGE_MB: 20,
  MAX_VIDEO_MB: 500,
});
const DB_NAME = "nodemia-media";
const DB_VERSION = 1;
const STORE = "items";

function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable."));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Media database could not be opened."));
  });
}
function transact(mode, action) {
  return openDatabase().then((db) => new Promise((resolve, reject) => {
    let result;
    const tx = db.transaction(STORE, mode);
    try { result = action(tx.objectStore(STORE)); } catch (error) { db.close(); reject(error); return; }
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { const error = tx.error || new Error("Media transaction failed."); db.close(); reject(error); };
    tx.onabort = () => { const error = tx.error || new Error("Media transaction aborted."); db.close(); reject(error); };
  }));
}
export async function saveMedia(file, metadata = {}) {
  const id = String(metadata.id || "media-" + Date.now() + "-" + Math.random().toString(36).slice(2));
  await transact("readwrite", (store) => {
    store.put({
      id, name: String(metadata.name || file?.name || "Media"), type: String(metadata.type || file?.type || ""),
      blob: file, duration: Number(metadata.duration || 0), width: Number(metadata.width || 0),
      height: Number(metadata.height || 0), createdAt: Number(metadata.createdAt || Date.now()),
      thumb: typeof metadata.thumb === "string" && metadata.thumb.startsWith("data:") ? metadata.thumb : null,
    });
    const request = store.getAll();
    request.onsuccess = () => {
      const oldest = (request.result || []).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(30);
      oldest.forEach((item) => store.delete(item.id));
    };
  });
  return id;
}
export async function getMedia(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(String(id));
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { const error = req.error || new Error("Media could not be read."); db.close(); reject(error); };
  });
}
export async function getMediaList(limit = 30) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => { db.close(); resolve((req.result || []).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, Math.min(30, Math.max(1, Number(limit) || 30)))); };
    req.onerror = () => { const error = req.error || new Error("Recent media could not be read."); db.close(); reject(error); };
  });
}
export async function deleteMedia(id) { await transact("readwrite", (store) => store.delete(String(id))); }
export function revokeMediaUrl(item) {
  new Set([item?.url, item?.thumb]).forEach((url) => { if (typeof url === "string" && url.startsWith("blob:")) { try { URL.revokeObjectURL(url); } catch (error) {} } });
}
export function formatMediaDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const total = Math.floor(value);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

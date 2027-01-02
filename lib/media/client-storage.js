
import { LIMITS } from "./limits";

const DATABASE_NAME = "nodemia-media";
const DATABASE_VERSION = 2;
const ITEM_STORE = "items";
const OBJECT_STORE = "objects";
const URL_CACHE = new Map();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let storageClient = null;
let storageOwnerId = "";

export function configureMediaStorage(client, ownerId) {
  const normalizedOwnerId = String(ownerId || "");
  if (client?.functions?.invoke && client?.auth?.getSession && client?.rpc && UUID_PATTERN.test(normalizedOwnerId)) {
    storageClient = client; storageOwnerId = normalizedOwnerId; return "cloudflare-r2";
  }
  storageClient = null; storageOwnerId = ""; return "indexeddb";
}
function usingSupabase(ownerId = storageOwnerId) {
  return Boolean(storageClient && UUID_PATTERN.test(String(ownerId || "")) && String(ownerId) === storageOwnerId);
}
async function invokeR2(action, payload = {}) {
  if (!usingSupabase()) throw new Error("Sign in before accessing Cloudflare media storage.");
  const { data: sessionData, error: sessionError } = await storageClient.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (sessionError || !accessToken) throw new Error("Your session expired. Sign in again to access media.");
  const { data, error } = await storageClient.functions.invoke("cloudflare-r2-media", {
    body: { action, ...payload },
    headers: { Authorization: "Bearer " + accessToken, "X-Request-Id": window.crypto?.randomUUID?.() || ("r2-" + Date.now()) }
  });
  if (error) {
    let details = {};
    try {
      const response = error.context;
      if (response && typeof response.clone === "function") details = await response.clone().json().catch(() => ({}));
    } catch {}
    const code = String(details?.code || error.code || "R2_FUNCTION_FAILED");
    const stage = String(details?.stage || "cloudflare_r2_media_function");
    const message = String(details?.error || error.message || "Cloudflare R2 function request failed.");
    const failure = new Error(stage + ": " + message + " [" + code + "]");
    Object.assign(failure, { code, stage, status: Number(error.context?.status || error.status) || 0, requestId: details?.requestId || "" });
    throw failure;
  }
  if (data?.error) {
    const code = String(data.code || "R2_FUNCTION_FAILED");
    const stage = String(data.stage || action);
    const failure = new Error(stage + ": " + String(data.error) + " [" + code + "]");
    Object.assign(failure, { code, stage, status: Number(data.status) || 0, requestId: data.requestId || "" });
    throw failure;
  }
  return data || {};
}
function uploadSignedObject(url, body, { contentType, cacheControl, onProgress = () => {}, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const startedAt = Date.now();
    const sizeBytes = Math.max(0, Number(body?.size) || 0);
    const timeoutMs = Math.min(8 * 60 * 1000, Math.max(120000, 120000 + Math.ceil(sizeBytes / (256 * 1024)) * 1000));
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", abort);
      callback(value);
    };
    const abort = () => {
      xhr.abort();
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      finish(reject, error);
    };
    const transportError = (message, code) => {
      const error = new TypeError(message);
      error.code = code;
      error.stage = "r2_put";
      error.elapsedMs = Date.now() - startedAt;
      error.xhrStatus = Number(xhr.status) || 0;
      error.readyState = Number(xhr.readyState) || 0;
      return error;
    };
    if (signal?.aborted) { abort(); return; }
    xhr.open("PUT", url, true);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader("Content-Type", contentType || body.type || "application/octet-stream");
    if (cacheControl) xhr.setRequestHeader("Cache-Control", cacheControl);
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(99, Math.round(event.loaded / event.total * 100)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        finish(resolve, true);
        return;
      }
      const responseBody = String(xhr.responseText || "").replace(/\s+/g, " ").trim().slice(0, 500);
      const requestId = xhr.getResponseHeader("x-amz-request-id") || xhr.getResponseHeader("cf-ray") || "";
      const error = new Error("R2 PUT returned HTTP " + xhr.status +
        (responseBody ? ": " + responseBody : ".") +
        (requestId ? " (server request " + requestId + ")" : ""));
      error.status = Number(xhr.status) || 0;
      error.code = "R2_PUT_HTTP_ERROR";
      error.stage = "r2_put";
      error.elapsedMs = Date.now() - startedAt;
      finish(reject, error);
    };
    xhr.onerror = () => finish(reject, transportError(
      "R2 direct PUT failed before the browser received an HTTP response. The failure may be R2 bucket CORS/preflight, a VPN route change, or a dropped connection (status " +
      (Number(xhr.status) || 0) + ", readyState " + (Number(xhr.readyState) || 0) +
      ", " + (Date.now() - startedAt) + " ms). The browser exposed no HTTP response; inspect the R2 OPTIONS/CORS response and current VPN route.",
      "R2_PUT_CORS_OR_NETWORK"
    ));
    xhr.ontimeout = () => {
      const error = transportError("R2 PUT exceeded its " + Math.round(timeoutMs / 1000) + " second upload timeout.", "R2_PUT_TIMEOUT");
      error.name = "TimeoutError";
      finish(reject, error);
    };
    xhr.onabort = () => {
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      finish(reject, error);
    };
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    xhr.send(body);
  });
}
async function uploadToR2(key, body, { contentType, cacheControl = "private, max-age=0", onProgress, signal } = {}) {
  const uploadHeaders = {
    key,
    contentType: contentType || body?.type || "application/octet-stream",
    contentLength: Number(body?.size) || 0,
    cacheControl
  };
  // Refresh the signature on every retry for slow or changing VPN routes.
  await retryNetworkRequest(async () => {
    if (signal?.aborted) {
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      throw error;
    }
    const signed = await invokeR2("sign-put", uploadHeaders);
    if (!signed?.url) throw new Error("Cloudflare R2 did not provide an upload URL.");
    await uploadSignedObject(signed.url, body, { contentType: uploadHeaders.contentType, cacheControl, onProgress, signal });
  }, 3, signal);
}

function assertOwnedObjectKey(key) {
  const normalized = String(key || "").replace(/\\/g, "/");
  const parts = normalized.split("/");
  if (!normalized || parts[0] !== "media" || parts[1] !== storageOwnerId || parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid media object key for this account.");
  }
  return normalized;
}

function cacheControlSeconds(value) {
  const match = String(value || "").match(/max-age\s*=\s*(\d+)/i);
  return match ? String(Number(match[1])) : "0";
}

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

function isTransientNetworkFailure(error) {
  const details=[error?.name,error?.message,error?.cause?.name,error?.cause?.message].filter(Boolean).join(" ");
  const status=Number(error?.status||error?.xhrStatus||0);
  return error?.name==="AbortError" ? false :
    error instanceof TypeError || status===408 || status===429 || status>=500 ||
    /failed to fetch|fetch failed|network error|load failed|connection reset|timed out|timeout|R2_NETWORK_ERROR|R2_UPLOAD_TIMEOUT/i.test(details);
}

function waitForRetry(delayMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      reject(error);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, delayMs);
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      reject(error);
    };
    signal?.addEventListener("abort", abort, { once: true });
  });
}

async function retryNetworkRequest(operation, attempts = 3, signal) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (signal?.aborted) {
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      throw error;
    }
    try {
      return await operation();
    } catch (error) {
      if (!isTransientNetworkFailure(error) || attempt === attempts - 1) throw error;
      const backoff = Math.min(8000, 500 * (2 ** attempt));
      const jitter = Math.floor(Math.random() * 300);
      await waitForRetry(backoff + jitter, signal);
    }
  }
  throw new Error("Media request failed.");
}



export async function putObject(key, body, { contentType = body?.type || "application/octet-stream", cacheControl = "private, max-age=0", onProgress = () => {}, signal } = {}) {
  if (!key || !body || typeof body.size !== "number") throw new Error("A storage key and Blob are required.");
  if (usingSupabase()) {
    const normalized = assertOwnedObjectKey(key);
    if (signal?.aborted) { const error = new Error("Upload cancelled."); error.name = "AbortError"; throw error; }
    await uploadToR2(normalized, body, { contentType, cacheControl, onProgress, signal });
    return { key: normalized, bytes: Number(body.size) || 0, storage: "cloudflare-r2" };
  }
  const estimate = await estimateMediaStorage();
  if (estimate.supported && body.size > estimate.available) { const error = new Error("Not enough space on this device"); error.code = "MEDIA_DEVICE_QUOTA_EXCEEDED"; throw error; }
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readwrite");
    transaction.objectStore(OBJECT_STORE).put({ key: String(key), blob: body, contentType, cacheControl, bytes: Number(body.size) || 0, updatedAt: Date.now() });
    await transactionResult(transaction);
  } finally { database.close(); }
  const cached = URL_CACHE.get(String(key)); if (cached) { URL.revokeObjectURL(cached); URL_CACHE.delete(String(key)); }
  return { key: String(key), bytes: Number(body.size) || 0, storage: "indexeddb" };
}
export async function getObject(key) {
  if (usingSupabase()) {
    const normalized = assertOwnedObjectKey(key), url = await getUrl(normalized);
    const response = await retryNetworkRequest(() => fetch(url, { cache: "no-store" }), 2);
    if (!response.ok) throw new Error("The media object could not be downloaded.");
    return await response.blob();
  }
  const database = await openMediaDatabase();
  try { const transaction = database.transaction(OBJECT_STORE, "readonly"); const record = await requestResult(transaction.objectStore(OBJECT_STORE).get(String(key))); return record?.blob || null; }
  finally { database.close(); }
}
export async function getUrl(key) {
  if (!key) return "";
  const normalized = String(key);
  if (usingSupabase()) {
    const ownedKey = assertOwnedObjectKey(normalized);
    if (!ownedKey.startsWith("media/")) throw new Error("Only public media can use a stable public URL.");
    const base = typeof window !== "undefined" ? window.location.origin : "";
    if (!base) throw new Error("A browser origin is required to build the media URL.");
    return base + "/api/media/object?key=" + encodeURIComponent(ownedKey);
  }
  const cached = URL_CACHE.get(normalized); if (cached) return cached;
  const blob = await getObject(normalized); if (!blob) return "";
  const url = URL.createObjectURL(blob); URL_CACHE.set(normalized, url); return url;
}
export async function deleteObject(key) {
  if (!key) return;
  const normalized = String(key);
  if (usingSupabase()) { await invokeR2("delete", { key: assertOwnedObjectKey(normalized) }); return; }
  const cached = URL_CACHE.get(normalized); if (cached) { URL.revokeObjectURL(cached); URL_CACHE.delete(normalized); }
  const database = await openMediaDatabase();
  try { const transaction = database.transaction(OBJECT_STORE, "readwrite"); transaction.objectStore(OBJECT_STORE).delete(normalized); await transactionResult(transaction); }
  finally { database.close(); }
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

async function saveLocalMediaMetadata(record) {
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(ITEM_STORE, "readwrite");
    transaction.objectStore(ITEM_STORE).put(metadataOnly(record));
    await transactionResult(transaction);
  } finally {
    database.close();
  }
}


export async function reserveMediaRecord(record, { batchId, reservedBytes, quotaBytes = LIMITS.defaultStorageQuotaBytes, requestId = "", signal } = {}) {
  if (!record?.id) throw new Error("A media id is required.");
  if (!usingSupabase(record.ownerId)) return { id: record.id, status: "uploading", duplicate: false };
  if (signal?.aborted) { const error = new Error("Upload cancelled."); error.name = "AbortError"; throw error; }
  const variants = Array.isArray(record.variants) ? record.variants : [];
  const original = variants.find(variant => variant?.name === "original");
  const primary = variants.find(variant => variant?.name === "feed") || original || variants[0];
  const { data, error } = await retryNetworkRequest(() => storageClient.rpc("reserve_media", {
    p_owner_id: String(record.ownerId), p_id: String(record.id), p_kind: record.kind,
    p_mime: record.mime || "application/octet-stream", p_bytes_original: Number(record.bytesOriginal) || 0,
    p_sha256: record.sha256 || null, p_object_key: primary?.key || "", p_original_key: original?.key || null,
    p_batch_id: String(batchId || record.id), p_variants: variants,
    p_reserved_bytes: Math.max(1, Number(reservedBytes) || Number(record.bytesStored) || 0),
    p_quota_bytes: Number(quotaBytes) || LIMITS.defaultStorageQuotaBytes
  }), 2);
  if (error) throw error;
  const reservation = Array.isArray(data) ? data[0] : data;
  if (!reservation?.id) throw new Error("Supabase did not return a media reservation.");
  return { ...reservation, requestId: String(requestId || "") };
}
export async function failMediaUpload(id, reason) {
  if (!id || !usingSupabase()) return false;
  const { data, error } = await storageClient.rpc("fail_media_upload", { p_media_id: String(id), p_error: String(reason || "Media upload failed.").slice(0, 500) });
  if (error) throw error;
  return Boolean(data);
}

export async function adjustMediaReferences(id, delta) {
  if (!id || !usingSupabase()) return null;
  if (delta !== 1 && delta !== -1) throw new Error("Invalid media reference adjustment.");
  const { data, error } = await storageClient.rpc("adjust_media_refs", {
    p_media_id: String(id),
    p_delta: delta
  });
  if (error) throw error;
  return Number(data);
}

function fromMediaRow(row) {
  return metadataOnly({
    id: row.id, ownerId: row.owner_id, kind: row.kind, status: row.status, mime: row.mime,
    width: Number(row.width) || 0, height: Number(row.height) || 0,
    durationSec: Number(row.duration_sec) || 0, bytesOriginal: Number(row.bytes_original) || 0,
    bytesStored: Number(row.bytes_stored) || 0, sha256: row.sha256,
    variants: Array.isArray(row.variants) ? row.variants : [], posterKey: row.poster_key,
    refs: Number(row.refs) || 0, createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    expiresAt: row.expires_at, storageMode: "cloudflare-r2",
    audioLicense: row.audio_license || "", audioTitle: row.audio_title || "", audioArtist: row.audio_artist || "",
    audioTakedown: !!row.audio_takedown, audioReuseAllowed: row.audio_reuse_allowed !== false
  });
}
export async function putMediaRecord(record, { signal } = {}) {
  if (!record?.id) throw new Error("A media id is required.");
  const safeRecord = metadataOnly(record);
  if (usingSupabase(record.ownerId)) {
    if (signal?.aborted) { const error = new Error("Upload cancelled."); error.name = "AbortError"; throw error; }
    if (record.kind === "audio") {
      const { error } = await retryNetworkRequest(() => storageClient.rpc("register_audio_asset", {
        p_media_id: String(record.id), p_duration_sec: Number(record.durationSec) || 0,
        p_license: String(record.audioLicense || "user-owned"),
        p_title: String(record.audioTitle || record.name || "Audio").slice(0, 120),
        p_artist: String(record.audioArtist || "Original audio").slice(0, 120)
      }), 2);
      if (error) throw error;
    }
    await invokeR2("complete-media", {
      mediaId: String(record.id), variants: Array.isArray(record.variants) ? record.variants : [],
      posterKey: record.posterKey || null, status: record.status === "ready" ? "ready" : "uploaded"
    });
  }
  try { await saveLocalMediaMetadata(safeRecord); }
  catch (error) { if (!usingSupabase(record.ownerId)) throw error; }
  return safeRecord;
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
    if (!(typeof Blob !== "undefined" && legacy?.blob instanceof Blob)) continue;
    const legacyOwnerId = String(legacy.ownerId || ownerId);
    if (usingSupabase(ownerId) && legacy.ownerId && legacyOwnerId !== ownerId) continue;
    const targetOwnerId = usingSupabase(ownerId) ? ownerId : legacyOwnerId;
    const safeLegacyId = encodeURIComponent(String(legacy.id)).replace(/%/g, "_");
    const legacyBase = "media/" + targetOwnerId + "/legacy-" + safeLegacyId;
    const originalKey = legacyBase + "/original";

    let posterKey = "";
    let posterBlob = null;
    if (typeof legacy.thumb === "string" && /^data:/i.test(legacy.thumb)) {
      try {
        posterBlob = await fetch(legacy.thumb).then(response => {
          if (!response.ok) throw new Error("Legacy thumbnail could not be read.");
          return response.blob();
        });
        posterKey = legacyBase + "/poster";
      } catch (error) {
        posterKey = "";
        posterBlob = null;
      }
    }

    const mime = legacy.type || legacy.blob.type || "application/octet-stream";
    const kind = String(mime).startsWith("video/") ? "video" : "image";
    const originalBytes = Number(legacy.blob.size) || 0;
    const posterBytes = Number(posterBlob?.size) || 0;
    const posterVariant = posterBlob ? [{
      name: "thumb",
      key: posterKey,
      mime: posterBlob.type || "image/jpeg",
      width: 0,
      height: 0,
      bytes: posterBytes
    }] : [];
    const record = {
      id: String(legacy.id),
      name: legacy.name || "Legacy upload",
      ownerId: targetOwnerId,
      kind,
      status: "ready",
      mime,
      width: Number(legacy.width) || 0,
      height: Number(legacy.height) || 0,
      durationSec: Number(legacy.duration) || 0,
      bytesOriginal: originalBytes,
      bytesStored: originalBytes + posterBytes,
      sha256: null,
      variants: [
        ...posterVariant,
        { name: "feed", key: originalKey, mime, width: Number(legacy.width) || 0, height: Number(legacy.height) || 0, bytes: originalBytes },
        { name: "large", key: originalKey, mime, width: Number(legacy.width) || 0, height: Number(legacy.height) || 0, bytes: originalBytes }
      ],
      posterKey,
      refs: 0,
      createdAt: Number(legacy.createdAt) || Date.now(),
      storageMode: usingSupabase(targetOwnerId) ? "cloudflare-r2" : "indexeddb",
      legacyImported: true
    };

    const batchId = "legacy-" + safeLegacyId;
    const reservation = await reserveMediaRecord(record, {
      batchId,
      reservedBytes: originalBytes + posterBytes
    });
    record.id = String(reservation.id || record.id);

    if (reservation.duplicate && ["ready", "uploaded"].includes(reservation.status)) {
      await saveLocalMediaMetadata({ ...record, legacyImported: true });
      continue;
    }

    await putObject(originalKey, legacy.blob, {
      contentType: mime,
      cacheControl: "private, max-age=0"
    });
    if (posterBlob && posterKey) {
      await putObject(posterKey, posterBlob, {
        contentType: posterBlob.type || "image/jpeg",
        cacheControl: "public, max-age=31536000, immutable"
      });
    }
    await putMediaRecord(record);
  }
}

export async function getMediaRecords(ownerId = "") {
  const activeOwnerId = String(ownerId || storageOwnerId || "local-owner");
  await migrateLegacyIndexedDbItems(activeOwnerId);

  if (usingSupabase(activeOwnerId)) {
    const { data, error } = await storageClient
      .from("media")
      .select("*")
      .eq("owner_id", activeOwnerId)
      .neq("status", "deleted")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (Array.isArray(data) ? data : []).map(fromMediaRow);
  }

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
  if (usingSupabase()) {
    const { data, error } = await storageClient.from("media").select("owner_id,status,refs,variants,poster_key")
      .eq("id", String(id)).eq("owner_id", storageOwnerId).maybeSingle();
    if (error) throw error;
    if (data) {
      if (Number(data.refs) > 0) throw new Error("Media is still referenced by a post, story or profile.");
      if (data.status !== "deleted") {
        const { error: deleteError } = await storageClient.rpc("delete_media_record", { p_media_id: String(id) });
        if (deleteError) throw deleteError;
      }
      const keys = new Set([...(Array.isArray(data.variants) ? data.variants.map(variant => variant?.key) : []), data.poster_key].filter(Boolean).map(assertOwnedObjectKey));
      for (const key of keys) await invokeR2("delete", { key });
    }
  } else {
    const rows = await getMediaRecords(storageOwnerId), record = rows.find(item => String(item.id) === String(id));
    const keys = new Set([...(Array.isArray(record?.variants) ? record.variants.map(variant => variant?.key) : []), record?.posterKey].filter(Boolean));
    for (const key of keys) await deleteObject(key);
  }
  const database = await openMediaDatabase();
  try { const transaction = database.transaction(ITEM_STORE, "readwrite"); transaction.objectStore(ITEM_STORE).delete(String(id)); await transactionResult(transaction); }
  finally { database.close(); }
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
function assertOwnedChatAttachmentKey(key) {
  const normalized = String(key || "").replace(/\\/g, "/");
  const parts = normalized.split("/");
  if (!normalized || parts.length < 3 || !["chat-files", "chat-media"].includes(parts[0])
      || parts[1] !== storageOwnerId || parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid chat attachment path for this account.");
  }
  return normalized;
}

export async function putChatAttachmentObject(key, body, { contentType = body?.type || "application/octet-stream", onProgress } = {}) {
  if (!key || !body || typeof body.size !== "number") throw new Error("A chat attachment key and Blob are required.");
  if (usingSupabase()) {
    const ownedKey = assertOwnedChatAttachmentKey(key);
    await uploadToR2(ownedKey, body, { contentType, onProgress });
    return { key: ownedKey, bytes: Number(body.size) || 0, storage: "cloudflare-r2" };
  }
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readwrite");
    transaction.objectStore(OBJECT_STORE).put({ key: String(key), blob: body, contentType, cacheControl: "private, max-age=0", bytes: Number(body.size) || 0, updatedAt: Date.now() });
    await transactionResult(transaction);
  } finally { database.close(); }
  const cached = URL_CACHE.get(String(key)); if (cached) { URL.revokeObjectURL(cached); URL_CACHE.delete(String(key)); }
  return { key: String(key), bytes: Number(body.size) || 0, storage: "indexeddb" };
}
export async function getChatAttachmentUrl(key, filename = "attachment", expiresIn = 3600) {
  if (!key) return "";
  const normalized = String(key);
  if (usingSupabase()) {
    const ownedKey = assertOwnedChatAttachmentKey(normalized);
    const { url } = await invokeR2("sign-get", { key: ownedKey, expiresIn: Math.max(60, Math.min(3600, Number(expiresIn) || 3600)), filename: String(filename || "attachment").slice(0, 180) });
    if (!url) throw new Error("Cloudflare R2 did not provide a download URL.");
    return url;
  }
  const cached = URL_CACHE.get(normalized); if (cached) return cached;
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readonly"), record = await requestResult(transaction.objectStore(OBJECT_STORE).get(normalized));
    if (!record?.blob) throw new Error("This attachment is no longer available on this device.");
    const url = URL.createObjectURL(record.blob); URL_CACHE.set(normalized, url); return url;
  } finally { database.close(); }
}
export async function getChatAttachmentPreviewUrl(key, expiresIn = 3600) {
  if (!key) return "";
  const normalized = String(key);
  if (usingSupabase()) {
    const ownedKey = assertOwnedChatAttachmentKey(normalized);
    const { url } = await invokeR2("sign-get", { key: ownedKey, expiresIn: Math.max(60, Math.min(3600, Number(expiresIn) || 3600)) });
    if (!url) throw new Error("Cloudflare R2 did not provide a preview URL.");
    return url;
  }
  return getChatAttachmentUrl(normalized, "", expiresIn);
}
export async function deleteChatAttachmentObject(key) {
  if (!key) return;
  const normalized = String(key);
  if (usingSupabase()) { await invokeR2("delete", { key: assertOwnedChatAttachmentKey(normalized) }); return; }
  const cached = URL_CACHE.get(normalized); if (cached) { URL.revokeObjectURL(cached); URL_CACHE.delete(normalized); }
  const database = await openMediaDatabase();
  try { const transaction = database.transaction(OBJECT_STORE, "readwrite"); transaction.objectStore(OBJECT_STORE).delete(normalized); await transactionResult(transaction); }
  finally { database.close(); }
}

export function revokeMediaObjectUrls() {
  URL_CACHE.forEach(url => URL.revokeObjectURL(url));
  URL_CACHE.clear();
}

export const STATIC_MEDIA_LIMITS = LIMITS;

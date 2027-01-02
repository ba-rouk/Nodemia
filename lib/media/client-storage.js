
import { Upload } from "tus-js-client";
import { LIMITS } from "./limits";
import { resilientFetch } from "../network/resilient-fetch";

const DATABASE_NAME = "nodemia-media";
const DATABASE_VERSION = 2;
const ITEM_STORE = "items";
const OBJECT_STORE = "objects";
const STORAGE_BUCKET = "nodemia-media";
const CHAT_STORAGE_BUCKET = "nodemia-chat-files";
const URL_CACHE = new Map();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let storageClient = null;
let storageOwnerId = "";

export function configureMediaStorage(client, ownerId) {
  const normalizedOwnerId = String(ownerId || "");
  if (client?.storage?.from && UUID_PATTERN.test(normalizedOwnerId)) {
    storageClient = client;
    storageOwnerId = normalizedOwnerId;
    return "supabase";
  }
  storageClient = null;
  storageOwnerId = "";
  return "indexeddb";
}

function usingSupabase(ownerId = storageOwnerId) {
  return Boolean(storageClient && UUID_PATTERN.test(String(ownerId || "")) && String(ownerId) === storageOwnerId);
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
  return error instanceof TypeError
    || [502,503,504].includes(Number(error?.status))
    || /failed to fetch|fetch failed|network error|load failed|connection reset|timed out|timeout/i.test(details);
}

function projectApiStorageUrl(path) {
  const projectUrl=String(process.env.NEXT_PUBLIC_SUPABASE_URL||"");
  return new URL(path, projectUrl.endsWith("/")?projectUrl:projectUrl+"/").toString();
}
function proxyFallbackEnabled() {
  return process.env.NEXT_PUBLIC_SUPABASE_PROXY_FALLBACK === "true";
}
function objectPath(bucketName,key) {
  return "/storage/v1/object/"+encodeURIComponent(bucketName)+"/"+String(key).split("/").map(encodeURIComponent).join("/");
}

async function callMediaMutation(action, payload = {}, suppliedRequestId = "", signal) {
  if (!storageClient?.auth?.getSession) throw new Error("Sign in again before uploading media.");
  const { data, error } = await storageClient.auth.getSession();
  const accessToken = data?.session?.access_token;
  if (error || !accessToken) throw new Error("Your session expired. Sign in again to upload media.");

  const requestId = String(suppliedRequestId || (typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "media-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10))).slice(0, 120);

  const response = await resilientFetch("/api/media", {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Request-Id": requestId
    },
    body: JSON.stringify({ action, ...payload }),
    signal: signal || undefined
  }, { retryable: true, maxRetries: 3, timeoutMs: 60000, requestId, waitForReconnect: true });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const failure = new Error(result?.error || "Media storage could not complete the request.");
    failure.status = response.status;
    failure.requestId = result?.requestId || requestId;
    throw failure;
  }
  return result;
}

function uploadWithTus(key, body, {
  contentType,
  cacheControl,
  bucketName = STORAGE_BUCKET,
  onProgress,
  onStage = () => {},
  signal,
  requestId = ""
}) {
  return new Promise(async (resolve, reject) => {
    let upload = null;
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", abortUpload);
      callback(value);
    };
    const abortUpload = () => {
      try { upload?.abort(true); } catch (error) {}
      const error = new Error("Upload cancelled.");
      error.name = "AbortError";
      finish(reject, error);
    };
    try {
      if (signal?.aborted) { abortUpload(); return; }
      const { data, error } = await storageClient.auth.getSession();
      if (error) throw error;
      const accessToken = data?.session?.access_token;
      if (!accessToken) throw new Error("Your session expired. Sign in again to upload media.");

      const projectRef = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
      const endpoint = proxyFallbackEnabled()
        ? new URL("/api/supabase-proxy/storage/storage/v1/upload/resumable", window.location.origin).toString()
        : "https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable";
      const fingerprint = "nodemia-tus:" + projectRef + ":" + bucketName + ":" + key + ":" + body.size + ":" + (contentType || body.type || "application/octet-stream");
      upload = new Upload(body, {
        endpoint,
        fingerprint: async () => fingerprint,
        storeFingerprintForResuming: true,
        retryDelays: [1000, 2000, 4000, 8000, 16000, 30000],
        headers: {
          authorization: "Bearer " + accessToken,
          apikey: storageClient.supabaseKey,
          "x-upsert": "true",
          "x-request-id": requestId || ""
        },
        metadata: {
          bucketName,
          objectName: key,
          contentType: contentType || body.type || "application/octet-stream",
          cacheControl: cacheControlSeconds(cacheControl)
        },
        uploadDataDuringCreation: true,
        chunkSize: 6 * 1024 * 1024,
        removeFingerprintOnSuccess: true,
        allowedMetaFields: ["bucketName", "objectName", "contentType", "cacheControl"],
        onProgress: (bytesSent, bytesTotal) => {
          onStage("Uploading");
          if (bytesTotal > 0) onProgress?.(Math.min(99, Math.round((bytesSent / bytesTotal) * 100)));
        },
        onShouldRetry: (error, retryAttempt) => {
          const status = Number(error?.originalRequest?.getStatus?.() || error?.originalRequest?.status || 0);
          const retryable = status === 0 || [502,503,504].includes(status) || error?.originalRequest?.getStatus?.() === 0;
          if (retryable) onStage("Waiting for connection…");
          return retryable && retryAttempt < 6;
        },
        onError: error => finish(reject, error),
        onSuccess: () => { onProgress?.(100); onStage("Finishing"); finish(resolve, true); }
      });
      signal?.addEventListener("abort", abortUpload, { once: true });
      if (signal?.aborted) { abortUpload(); return; }
      const previous = await upload.findPreviousUploads();
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    } catch (error) {
      reject(error);
    }
  });
}

export async function putObject(key, body, {
  contentType = body?.type || "application/octet-stream",
  cacheControl = "private, max-age=0",
  onProgress = () => {},
  signal,
  onStage = () => {},
  requestId = ""
} = {}) {
  if (!key || !body || typeof body.size !== "number") {
    throw new Error("A storage key and Blob are required.");
  }

  if (usingSupabase()) {
    const normalized = assertOwnedObjectKey(key);
    if (signal?.aborted) { const error = new Error("Upload cancelled."); error.name = "AbortError"; throw error; }
    if (body.size > 6 * 1024 * 1024) {
      onStage("Uploading");
      await uploadWithTus(normalized, body, { contentType, cacheControl, onProgress, onStage, signal, requestId });
    } else {
      onProgress(0);
      const { data, error: sessionError } = await storageClient.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (sessionError || !accessToken) throw new Error("Your session expired. Sign in again to upload media.");
      const headers = {
        authorization: "Bearer " + accessToken,
        apikey: storageClient.supabaseKey,
        "content-type": contentType,
        "cache-control": "max-age=" + cacheControlSeconds(cacheControl),
        "x-upsert": "true",
        "x-request-id": requestId || ""
      };
      const url = objectPath(STORAGE_BUCKET, normalized);
      const target = proxyFallbackEnabled()
        ? new URL("/api/supabase-proxy/storage" + url, window.location.origin).toString()
        : projectApiStorageUrl(url);
      try {
        onStage("Uploading");
        const response = await resilientFetch(target, {
          method: "POST",
          headers,
          body,
          signal
        }, { retryable: true, maxRetries: 3, timeoutMs: Math.min(240000, Math.max(60000, 30000 + body.size / (1024 * 1024) * 30000)), requestId, waitForReconnect: true, onRetry: () => onStage("Waiting for connection…") });
        if (!response.ok) {
          const failure = new Error("Storage upload returned HTTP " + response.status + ".");
          failure.status = response.status;
          throw failure;
        }
        onProgress(100);
      } catch (error) {
        if (error?.name === "AbortError" || signal?.aborted) throw error;
        if (!isTransientNetworkFailure(error)) throw error;
        onStage("Waiting for connection…");
        await uploadWithTus(normalized, body, { contentType, cacheControl, onProgress, onStage, signal, requestId });
      }
    }
    return { key: normalized, bytes: Number(body.size) || 0, storage: "supabase" };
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
  return { key: String(key), bytes: Number(body.size) || 0, storage: "indexeddb" };
}

export async function getObject(key) {
  if (usingSupabase()) {
    const normalized = assertOwnedObjectKey(key);
    const { data, error } = await storageClient.storage.from(STORAGE_BUCKET).download(normalized);
    if (error) throw error;
    return data || null;
  }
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
  if (usingSupabase()) {
    const ownedKey = assertOwnedObjectKey(normalized);
    return storageClient.storage.from(STORAGE_BUCKET).getPublicUrl(ownedKey).data?.publicUrl || "";
  }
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
  if (usingSupabase()) {
    const ownedKey = assertOwnedObjectKey(normalized);
    const { error } = await storageClient.storage.from(STORAGE_BUCKET).remove([ownedKey]);
    if (error) throw error;
    return;
  }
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


export async function reserveMediaRecord(record, {
  batchId,
  reservedBytes,
  quotaBytes = LIMITS.defaultStorageQuotaBytes,
  requestId = "",
  signal
} = {}) {
  if (!record?.id) throw new Error("A media id is required.");
  if (!usingSupabase(record.ownerId)) {
    return { id: record.id, status: "uploading", duplicate: false };
  }

  const variants = Array.isArray(record.variants) ? record.variants : [];
  const original = variants.find(variant => variant?.name === "original");
  const primary = variants.find(variant => variant?.name === "feed") || original || variants[0];
  const result = await callMediaMutation("reserve", {
    id: String(record.id),
    kind: record.kind,
    mime: record.mime || "application/octet-stream",
    bytesOriginal: Number(record.bytesOriginal) || 0,
    sha256: record.sha256 || null,
    objectKey: primary?.key || "",
    originalKey: original?.key || "",
    batchId: String(batchId || record.id),
    variants,
    reservedBytes: Math.max(1, Number(reservedBytes) || Number(record.bytesStored) || 0),
    quotaBytes: Number(quotaBytes) || LIMITS.defaultStorageQuotaBytes
  }, requestId, signal);
  const reservation = result?.reservation;
  if (!reservation?.id) throw new Error("Supabase did not return a media reservation.");
  return { ...reservation, requestId: String(result?.requestId || requestId || "") };
}

export async function failMediaUpload(id, reason) {
  if (!id || !usingSupabase()) return false;
  const result = await callMediaMutation("fail", {
    mediaId: String(id),
    error: String(reason || "Media upload failed.").slice(0, 500)
  });
  return Boolean(result?.ok);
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
    id: row.id,
    ownerId: row.owner_id,
    kind: row.kind,
    status: row.status,
    mime: row.mime,
    width: Number(row.width) || 0,
    height: Number(row.height) || 0,
    durationSec: Number(row.duration_sec) || 0,
    bytesOriginal: Number(row.bytes_original) || 0,
    bytesStored: Number(row.bytes_stored) || 0,
    sha256: row.sha256,
    variants: Array.isArray(row.variants) ? row.variants : [],
    posterKey: row.poster_key,
    refs: Number(row.refs) || 0,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    expiresAt: row.expires_at,
    storageMode: "supabase",
    audioLicense: row.audio_license || "",
    audioTitle: row.audio_title || "",
    audioArtist: row.audio_artist || "",
    audioTakedown: !!row.audio_takedown,
    audioReuseAllowed: row.audio_reuse_allowed !== false
  });
}

export async function putMediaRecord(record, { signal } = {}) {
  if (!record?.id) throw new Error("A media id is required.");
  const safeRecord = metadataOnly(record);
  if (usingSupabase(record.ownerId)) {
    if (record.kind === "audio") {
      await retryNetworkRequest(async () => {
        const { error: audioError } = await storageClient.rpc("register_audio_asset", {
          p_media_id: String(record.id),
          p_duration_sec: Number(record.durationSec) || 0,
          p_license: String(record.audioLicense || "user-owned"),
          p_title: String(record.audioTitle || record.name || "Audio").slice(0, 120),
          p_artist: String(record.audioArtist || "Original audio").slice(0, 120)
        });
        if (audioError) throw audioError;
      });
    }
    if (record.kind === "audio") {
      await retryNetworkRequest(async () => {
        const { error } = await storageClient.rpc("complete_media_upload", {
          p_media_id: String(record.id),
          p_bytes_stored: Number(record.bytesStored) || 0,
          p_variants: Array.isArray(record.variants) ? record.variants : [],
          p_poster_key: record.posterKey || null,
          p_status: record.status === "ready" ? "ready" : "uploaded"
        });
        if (error) throw error;
      });
    } else {
      await callMediaMutation("complete", {
        mediaId: String(record.id),
        bytesStored: Number(record.bytesStored) || 0,
        variants: Array.isArray(record.variants) ? record.variants : [],
        posterKey: record.posterKey || null,
        status: record.status === "ready" ? "ready" : "uploaded"
      }, "", signal);
    }
  }
  try {
    await saveLocalMediaMetadata(safeRecord);
  } catch (error) {
    if (!usingSupabase(record.ownerId)) throw error;
  }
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
      storageMode: usingSupabase(targetOwnerId) ? "supabase" : "indexeddb",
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
    const { data, error } = await storageClient
      .from("media")
      .select("owner_id,status,refs,variants,poster_key")
      .eq("id", String(id))
      .eq("owner_id", storageOwnerId)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      if (Number(data.refs) > 0) throw new Error("Media is still referenced by a post, story or profile.");
      if (data.status !== "deleted") {
        const { error: deleteError } = await storageClient.rpc("delete_media_record", { p_media_id: String(id) });
        if (deleteError) throw deleteError;
      }
      const keys = new Set([
        ...(Array.isArray(data.variants) ? data.variants.map(variant => variant?.key) : []),
        data.poster_key
      ].filter(Boolean).map(assertOwnedObjectKey));
      if (keys.size) {
        const { error: storageError } = await storageClient.storage.from(STORAGE_BUCKET).remove([...keys]);
        if (storageError) throw storageError;
      }
    }
  } else {
    const rows = await getMediaRecords(storageOwnerId);
    const record = rows.find(item => String(item.id) === String(id));
    const keys = new Set([
      ...(Array.isArray(record?.variants) ? record.variants.map(variant => variant?.key) : []),
      record?.posterKey
    ].filter(Boolean));
    for (const key of keys) await deleteObject(key);
  }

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
    if (body.size > 6 * 1024 * 1024) {
      await uploadWithTus(ownedKey, body, {
        contentType, cacheControl: "private, max-age=0",
        bucketName: CHAT_STORAGE_BUCKET, onProgress
      });
    } else {
      const { error } = await storageClient.storage.from(CHAT_STORAGE_BUCKET).upload(ownedKey, body, {
        contentType,
        cacheControl: "0",
        upsert: true
      });
      if (error) throw error;
      onProgress?.(100);
    }
    return { key: ownedKey, bytes: Number(body.size) || 0, storage: "supabase" };
  }

  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readwrite");
    transaction.objectStore(OBJECT_STORE).put({
      key: String(key), blob: body, contentType, cacheControl: "private, max-age=0",
      bytes: Number(body.size) || 0, updatedAt: Date.now()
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
  return { key: String(key), bytes: Number(body.size) || 0, storage: "indexeddb" };
}

export async function getChatAttachmentUrl(key, filename = "attachment", expiresIn = 3600) {
  if (!key) return "";
  const normalized = String(key);
  if (usingSupabase()) {
    const ownedKey = assertOwnedChatAttachmentKey(normalized);
    const { data, error } = await storageClient.storage.from(CHAT_STORAGE_BUCKET)
      .createSignedUrl(ownedKey, Math.max(60, Math.min(3600, Number(expiresIn) || 3600)), { download: String(filename || "attachment") });
    if (error) throw error;
    return data?.signedUrl || "";
  }

  const cached = URL_CACHE.get(normalized);
  if (cached) return cached;
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(OBJECT_STORE, "readonly");
    const record = await requestResult(transaction.objectStore(OBJECT_STORE).get(normalized));
    if (!record?.blob) throw new Error("This attachment is no longer available on this device.");
    const url = URL.createObjectURL(record.blob);
    URL_CACHE.set(normalized, url);
    return url;
  } finally {
    database.close();
  }
}

export async function getChatAttachmentPreviewUrl(key, expiresIn = 3600) {
  if (!key) return "";
  const normalized = String(key);
  if (usingSupabase()) {
    const ownedKey = assertOwnedChatAttachmentKey(normalized);
    const { data, error } = await storageClient.storage.from(CHAT_STORAGE_BUCKET)
      .createSignedUrl(ownedKey, Math.max(60, Math.min(3600, Number(expiresIn) || 3600)));
    if (error) throw error;
    return data?.signedUrl || "";
  }
  return getChatAttachmentUrl(normalized, "", expiresIn);
}

export async function deleteChatAttachmentObject(key) {
  if (!key) return;
  const normalized = String(key);
  if (usingSupabase()) {
    const ownedKey = assertOwnedChatAttachmentKey(normalized);
    const { error } = await storageClient.storage.from(CHAT_STORAGE_BUCKET).remove([ownedKey]);
    if (error) throw error;
    return;
  }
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

export function revokeMediaObjectUrls() {
  URL_CACHE.forEach(url => URL.revokeObjectURL(url));
  URL_CACHE.clear();
}

export const STATIC_MEDIA_LIMITS = LIMITS;

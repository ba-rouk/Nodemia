import { compressImage } from "./image-compression";
import { createSHA256 } from "hash-wasm";
import {
  deleteObject as deleteLocalObject,
  getUrl as getLocalUrl,
  listRecords,
  putObject as putLocalObject,
  saveRecord,
  listLegacyItems,
  saveLegacyItem,
} from "./storage-browser";

const API_BASE = "/api/media";
const MAX_ATTEMPTS = 3;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 90;

function makeMediaBatchId() {
  return globalThis.crypto?.randomUUID?.() || "media-batch-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

async function getToken(supabase) {
  if (!supabase?.auth?.getSession) throw new Error("Sign in to upload media.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) throw new Error("Your session expired. Sign in again.");
  return data.session.access_token;
}

async function apiRequest(url, { method = "GET", body, token, onWake } = {}) {
  let lastError;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        method,
        headers: {
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(payload.error || "Media request failed (" + response.status + ").");
        error.status = response.status;
        if (response.status < 500 || attempt === MAX_ATTEMPTS - 1) throw error;
        lastError = error;
        onWake?.();
      } else {
        return payload;
      }
    } catch (error) {
      lastError = error;
      if (error?.status && error.status < 500) throw error;
      if (attempt < MAX_ATTEMPTS - 1) onWake?.();
    }
    if (attempt < MAX_ATTEMPTS - 1) await new Promise(resolve => setTimeout(resolve, 650 * (2 ** attempt)));
  }
  throw lastError || new Error("The media server could not be reached.");
}

export async function getMediaConfig(onWake) {
  return apiRequest(API_BASE + "/config", { onWake });
}

export async function getMediaLibrary(supabase, onWake) {
  const config = await getMediaConfig(onWake);
  if (config.staticOnly) {
    const rows = await listRecords();
    return Promise.all(rows.map(async item => ({
      ...item,
      url: item.objectKey ? await getLocalUrl(item.objectKey) : item.url,
      thumb: item.thumbKey ? await getLocalUrl(item.thumbKey) : item.thumb,
      originalBytes: Number(item.originalBytes || item.bytes || item.blob?.size || 0),
      storedBytes: Number(item.storedBytes || item.bytes || item.blob?.size || 0),
    })));
  }
  const token = await getToken(supabase);
  const items = [];
  let offset = 0;
  while (true) {
    const payload = await apiRequest(API_BASE + "?limit=100&offset=" + offset, { token, onWake });
    const page = Array.isArray(payload.items) ? payload.items : [];
    items.push(...page);
    if (payload.nextOffset == null || page.length === 0) break;
    offset = Number(payload.nextOffset);
  }
  return items.map(item => ({
    ...item,
    name: item.kind === "video" ? "Video" : "Image",
    mediaId: item.id,
    type: item.kind === "video" ? "video/mp4" : item.mime,
    thumb: item.thumbUrl || item.url,
    progress: item.status === "ready" ? 100 : 0,
    originalBytes: Number(item.originalBytes || 0),
    storedBytes: Number(item.storedBytes || item.bytes || 0),
  }));
}

function blobToCanvasBlob(canvas, type = "image/webp", quality = 0.75) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error("Could not create the image thumbnail.")),
      type,
      quality,
    );
  });
}

async function imageInfoAndThumb(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Can't read this file");
  }
  try {
    const width = bitmap.width;
    const height = bitmap.height;
    const scale = Math.min(1, 360 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Image thumbnails are unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let thumb;
    try {
      thumb = await blobToCanvasBlob(canvas, "image/webp", 0.72);
    } catch {
      thumb = await blobToCanvasBlob(canvas, "image/jpeg", 0.72);
    }
    if (!thumb?.size) throw new Error("Could not create the image thumbnail.");
    return { width, height, thumb };
  } finally {
    bitmap.close?.();
  }
}

function makeMediaBatchId() {
  return globalThis.crypto?.randomUUID?.() || "media-batch-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

async function sha256(blob, onProgress) {
  const hasher = await createSHA256();
  hasher.init();
  const chunkSize = 4 * 1024 * 1024;
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    const chunk = await blob.slice(offset, Math.min(blob.size, offset + chunkSize)).arrayBuffer();
    hasher.update(new Uint8Array(chunk));
    onProgress?.(blob.size ? Math.min(1, (offset + chunk.byteLength) / blob.size) : 1);
  }
  return hasher.digest("hex");
}

function xhrUpload(slot, blob, token, onProgress, direct) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(slot.method || "PUT", slot.url, true);
    xhr.timeout = 10 * 60 * 1000;
    Object.entries(slot.headers || {}).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    if (!direct && token) xhr.setRequestHeader("Authorization", "Bearer " + token);
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onerror = () => reject(new Error("The upload connection was interrupted."));
    xhr.ontimeout = () => reject(new Error("The upload timed out. Retry the upload."));
    xhr.onabort = () => reject(new Error("The upload was cancelled."));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      let message = "Upload failed (" + xhr.status + ").";
      try {
        message = JSON.parse(xhr.responseText)?.error || message;
      } catch {}
      const error = new Error(message);
      error.status = xhr.status;
      reject(error);
    };
    xhr.send(blob);
  });
}

async function uploadWithRetry(slot, blob, token, onProgress, direct, onWake) {
  let lastError;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      await xhrUpload(slot, blob, token, onProgress, direct);
      return;
    } catch (error) {
      lastError = error;
      if (error?.status && error.status >= 400 && error.status < 500) throw error;
      if (attempt < MAX_ATTEMPTS - 1) {
        onWake?.();
        await new Promise(resolve => setTimeout(resolve, 800 * (2 ** attempt)));
      }
    }
  }
  throw lastError || new Error("The upload could not be completed.");
}

async function buildImageAssets(file) {
  let preset = "Standard";
  try { preset = localStorage.getItem("nodemia.media.quality") || "Standard"; } catch {}
  const compression = preset === "High"
    ? { maxEdge: 2048, quality: 0.9 }
    : preset === "Data saver"
      ? { maxEdge: 1080, quality: 0.68, includeLarge: false }
      : { maxEdge: 1440, quality: 0.8 };
  let compressed = null;
  if (file.size >= 250 * 1024 && !/gif|svg/i.test(file.type)) {
    compressed = await compressImage(file, compression);
  }
  const info = compressed?.variants?.thumb?.blob
    ? { width: compressed.width, height: compressed.height, thumb: compressed.variants.thumb.blob }
    : await imageInfoAndThumb(file);
  const feed = compressed?.variants?.feed?.blob || file;
  const thumb = compressed?.variants?.thumb?.blob || info.thumb;
  const largeCandidate = compressed?.variants?.large?.blob || null;
  const large = largeCandidate && largeCandidate !== file && largeCandidate.size < file.size ? largeCandidate : null;
  return {
    feed,
    thumb,
    large,
    width: compressed?.width || info.width,
    height: compressed?.height || info.height,
    feedWidth: Number(compressed?.variants?.feed?.width || compressed?.width || info.width),
    feedHeight: Number(compressed?.variants?.feed?.height || compressed?.height || info.height),
    thumbWidth: Number(compressed?.variants?.thumb?.width || info.width),
    thumbHeight: Number(compressed?.variants?.thumb?.height || info.height),
    largeWidth: Number(compressed?.variants?.large?.width || 0),
    largeHeight: Number(compressed?.variants?.large?.height || 0),
  };
}

export async function uploadMediaFile(file, options = {}) {
  const config = await getMediaConfig(options.onWake);
  if (!(file instanceof Blob) || !file.type || (!file.type.startsWith("image/") && !file.type.startsWith("video/")) || file.type === "image/svg+xml") {
    throw new Error("Choose a supported photo or video file.");
  }

  const kind = file.type.startsWith("video/") ? "video" : "image";
  const metadata = options.metadata || {};
  const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size < 1 || file.size > maxBytes) {
    throw new Error(kind === "video" ? "Videos must be 500 MB or smaller." : "Images must be 25 MB or smaller.");
  }
  if (kind === "video" && Number(metadata.duration) > MAX_VIDEO_SECONDS) {
    throw new Error("Videos must be 90 seconds or shorter.");
  }
  if (kind === "video" && config.staticOnly && !Number(metadata.duration)) {
    throw new Error("The video duration could not be verified. Select the video again.");
  }
  if (kind === "video" && config.staticOnly && !Number(metadata.duration)) {
    throw new Error("The video duration could not be verified. Select the video again.");
  }

  const imageAssets = kind === "image" ? await buildImageAssets(file) : null;
  const id = globalThis.crypto?.randomUUID?.() || "media-" + Date.now() + "-" + Math.random().toString(36).slice(2);

  if (config.staticOnly) {
    const digest = await sha256(file, value => options.onHashProgress?.(value));
    const existing = (await listRecords()).find(record => record.sha256 === digest);
    if (existing) {
      return {
        ...existing,
        url: existing.objectKey ? await getLocalUrl(existing.objectKey) : existing.url,
        thumb: existing.thumbKey ? await getLocalUrl(existing.thumbKey) : existing.thumb,
        duplicate: true,
      };
    }

    const assets = kind === "video"
      ? [{ name: "source", blob: file, mime: file.type }]
      : [
        { name: "feed", blob: imageAssets.feed, mime: imageAssets.feed.type || file.type },
        { name: "thumb", blob: imageAssets.thumb, mime: imageAssets.thumb.type || "image/jpeg" },
        ...(imageAssets.large ? [{ name: "large", blob: imageAssets.large, mime: imageAssets.large.type || "image/webp" }] : []),
      ];
    if (kind === "video" && metadata.thumb instanceof Blob) {
      assets.push({ name: "poster", blob: metadata.thumb, mime: "image/jpeg" });
    }

    const keys = {};
    const totalBytes = assets.reduce((sum, asset) => sum + asset.blob.size, 0);
    let storedBytes = 0;
    options.onInit?.(id, "uploading");
    try {
      for (const asset of assets) {
        const key = "media/" + id + "/" + asset.name;
        await putLocalObject(key, asset.blob, { contentType: asset.mime });
        keys[asset.name] = key;
        storedBytes += asset.blob.size;
        options.onProgress?.(totalBytes ? Math.round((storedBytes / totalBytes) * 100) : 100);
      }
      const sourceKey = keys[kind === "video" ? "source" : "feed"];
      const sourceUrl = await getLocalUrl(sourceKey);
      const thumbKey = keys.poster || keys.thumb || "";
      const thumbUrl = thumbKey ? await getLocalUrl(thumbKey) : sourceUrl;
      const largeUrl = keys.large ? await getLocalUrl(keys.large) : "";
      const record = {
        id,
        mediaId: id,
        kind,
        type: kind === "video" ? file.type : (imageAssets.feed.type || file.type),
        mime: kind === "video" ? file.type : (imageAssets.feed.type || file.type),
        status: "ready",
        progress: 100,
        objectKey: sourceKey,
        thumbKey,
        variants: keys,
        url: sourceUrl,
        thumb: thumbUrl,
        srcSet: largeUrl && imageAssets?.largeWidth ? sourceUrl + " " + imageAssets.feedWidth + "w, " + largeUrl + " " + imageAssets.largeWidth + "w" : "",
        width: Number(metadata.width || imageAssets?.width || 0),
        height: Number(metadata.height || imageAssets?.height || 0),
        duration: Number(metadata.duration || 0),
        bytes: totalBytes,
        originalBytes: file.size,
        storedBytes: totalBytes,
        sha256: digest,
        createdAt: Date.now(),
        localOnly: true,
      };
      await saveRecord(record);
      return record;
    } catch (error) {
      await Promise.all(Object.values(keys).map(key => deleteLocalObject(key).catch(() => {})));
      throw error;
    }
  }

  if (!config.serverWritesReady) throw new Error("Media server storage is not fully configured.");
  if (kind === "video" && !config.videoProcessingReady) throw new Error("Video processing is not configured on this server.");

  const token = await getToken(options.supabase);
  const digest = await sha256(file, value => options.onHashProgress?.(value));
  const slots = kind === "video"
    ? [{ name: "source", mime: file.type, size: file.size }]
    : [
      { name: "feed", mime: imageAssets.feed.type || file.type, size: imageAssets.feed.size, width: imageAssets.feedWidth, height: imageAssets.feedHeight },
      { name: "thumb", mime: imageAssets.thumb.type || "image/jpeg", size: imageAssets.thumb.size, width: imageAssets.thumbWidth, height: imageAssets.thumbHeight },
      ...(imageAssets.large ? [{ name: "large", mime: imageAssets.large.type || "image/webp", size: imageAssets.large.size, width: imageAssets.largeWidth, height: imageAssets.largeHeight }] : []),
      ...(config.keepOriginals && imageAssets.feed !== file ? [{ name: "original", mime: file.type, size: file.size }] : []),
    ];

  const init = await apiRequest(API_BASE + "/init", {
    method: "POST",
    token,
    onWake: options.onWake,
    body: {
      kind,
      mime: file.type,
      size: file.size,
      sha256: digest,
      batchId: options.batchId || makeMediaBatchId(),
      width: Number(metadata.width || imageAssets?.width || 0),
      height: Number(metadata.height || imageAssets?.height || 0),
      slots,
    },
  });

  if (init.duplicate && !init.resume) {
    const media = init.media || {};
    return {
      ...media,
      mediaId: media.id,
      type: media.kind === "video" ? (media.status === "ready" ? "video/mp4" : file.type) : media.mime,
      thumb: media.thumbUrl || media.url || "",
      progress: media.status === "ready" ? 100 : 0,
      duplicate: true,
    };
  }

  const uploadId = init.id || init.media?.id;
  if (!uploadId) throw new Error("The media server did not return an upload ID.");
  options.onInit?.(uploadId, init.status || init.media?.status || "uploading");

  const blobs = kind === "video"
    ? { source: file }
    : {
      feed: imageAssets.feed,
      thumb: imageAssets.thumb,
      ...(imageAssets.large ? { large: imageAssets.large } : {}),
      ...(slots.some(slot => slot.name === "original") ? { original: file } : {}),
    };
  const total = init.uploads.reduce((sum, slot) => sum + slot.bytes, 0);
  const loadedBySlot = {};
  for (const slot of init.uploads) {
    const blob = blobs[slot.slot];
    if (!(blob instanceof Blob)) throw new Error("The selected media variant could not be prepared.");
    loadedBySlot[slot.slot] = 0;
    await uploadWithRetry(
      slot,
      blob,
      token,
      loaded => {
        loadedBySlot[slot.slot] = slot.bytes * loaded / 100;
        const progress = total
          ? Math.round((Object.values(loadedBySlot).reduce((sum, value) => sum + value, 0) / total) * 100)
          : 0;
        options.onProgress?.(progress);
      },
      !!slot.direct,
      options.onWake,
    );
    loadedBySlot[slot.slot] = slot.bytes;
  }

  const completed = await apiRequest(API_BASE + "/" + uploadId + "/complete", {
    method: "POST",
    token,
    onWake: options.onWake,
    body: {
      width: metadata.width || imageAssets?.width || 0,
      height: metadata.height || imageAssets?.height || 0,
    },
  });
  const media = completed.media || {};
  const thumb = media.thumbUrl || (metadata.thumb instanceof Blob ? URL.createObjectURL(metadata.thumb) : "") ||
    (imageAssets?.thumb ? URL.createObjectURL(imageAssets.thumb) : "");
  return {
    ...media,
    mediaId: media.id,
    type: media.kind === "video" ? (media.status === "ready" ? "video/mp4" : file.type) : media.mime,
    thumb,
    url: media.url || URL.createObjectURL(file),
    width: Number(media.width || metadata.width || imageAssets?.width || 0),
    height: Number(media.height || metadata.height || imageAssets?.height || 0),
    duration: Number(media.duration || metadata.duration || 0),
    progress: 100,
  };
}

export async function getMediaRecord(supabase, id, onWake) {
  const config = await getMediaConfig(onWake);
  if (config.staticOnly) {
    const records = await listRecords();
    const record = records.find(item => item.id === id);
    if (!record) throw new Error("Media not found.");
    return {
      ...record,
      url: record.objectKey ? await getLocalUrl(record.objectKey) : record.url,
      thumb: record.thumbKey ? await getLocalUrl(record.thumbKey) : record.thumb,
    };
  }
  const token = await getToken(supabase);
  const payload = await apiRequest(API_BASE + "/" + encodeURIComponent(id), { token, onWake });
  const media = payload.media || {};
  return {
    ...media,
    mediaId: media.id,
    type: media.kind === "video" ? (media.status === "ready" ? "video/mp4" : "video/mp4") : media.mime,
    thumb: media.thumbUrl || "",
  };
}

export async function retryMediaProcessing(supabase, id, onWake) {
  const config = await getMediaConfig(onWake);
  if (config.staticOnly) throw new Error("Static-only media does not use server video processing.");
  const token = await getToken(supabase);
  return apiRequest(API_BASE + "/" + encodeURIComponent(id) + "/retry", {
    method: "POST",
    token,
    body: {},
    onWake,
  });
}

export async function changeMediaReference(supabase, id, delta) {
  if (!id) return;
  const config = await getMediaConfig();
  if (config.staticOnly) return;
  const token = await getToken(supabase);
  return apiRequest(API_BASE + "/" + encodeURIComponent(id) + "/reference", {
    method: "POST",
    token,
    body: { delta },
  });
}

export async function retryMediaUpload(file, options = {}) {
  return uploadMediaFile(file, options);
}

function isLegacyImageDataUrl(value) {
  return typeof value === "string" && /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(value);
}

function collectLegacyDataUrls(value, output = new Set()) {
  if (isLegacyImageDataUrl(value)) output.add(value);
  else if (Array.isArray(value)) value.forEach(item => collectLegacyDataUrls(item, output));
  else if (value && typeof value === "object") Object.values(value).forEach(item => collectLegacyDataUrls(item, output));
  return output;
}

function rewriteLegacyDataUrls(value, records) {
  if (typeof value === "string") return records.get(value)?.url || value;
  if (Array.isArray(value)) return value.map(item => rewriteLegacyDataUrls(item, records));
  if (!value || typeof value !== "object") return value;
  const next = {};
  for (const [key, item] of Object.entries(value)) {
    const record = typeof item === "string" ? records.get(item) : null;
    next[key] = record?.url || rewriteLegacyDataUrls(item, records);
    if (record && key === "mediaUrl") {
      next.mediaId = record.mediaId;
      next.mediaType = record.type;
      next.mediaThumb = record.thumb || record.url;
    } else if (record && key === "url") {
      next.mediaId = record.mediaId;
      next.type = record.type;
      next.thumb = record.thumb || record.url;
    } else if (record && key === "mediaThumb") {
      next.mediaThumbId = record.mediaId;
    }
  }
  return next;
}

export async function migrateLegacyMedia(supabase, { dryRun = true, onLog = () => {}, onWake } = {}) {
  const legacy = await listLegacyItems();
  const candidates = legacy.filter(item => item?.blob instanceof Blob && !item.mediaId);
  const storageKeys = typeof window !== "undefined"
    ? Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(key => key?.startsWith("nodemia.") && !key.startsWith("nodemia.media."))
    : [];
  const storedValues = storageKeys.map(key => ({ key, value: localStorage.getItem(key) || "" }));
  const dataUrls = new Set();
  for (const entry of storedValues) {
    if (isLegacyImageDataUrl(entry.value)) dataUrls.add(entry.value);
    else {
      try { collectLegacyDataUrls(JSON.parse(entry.value), dataUrls); } catch {}
    }
  }
  const dataUrlBytes = value => {
    const comma = value.indexOf(",");
    return comma >= 0 ? Math.ceil((value.length - comma - 1) * 0.75) : 0;
  };
  const totalBytes = candidates.reduce((sum, item) => sum + Number(item.blob?.size || 0), 0) +
    Array.from(dataUrls).reduce((sum, value) => sum + dataUrlBytes(value), 0);
  const report = {
    dryRun: !!dryRun,
    scanned: legacy.length + storedValues.length,
    candidates: candidates.length + dataUrls.size,
    blobCandidates: candidates.length,
    dataUrlCandidates: dataUrls.size,
    bytes: totalBytes,
    migrated: [],
    failed: [],
    dataUrlReplacements: [],
  };
  onLog({ type: "summary", ...report });
  if (dryRun) return report;

  for (const item of candidates) {
    try {
      onLog({ type: "start", id: item.id, name: item.name, bytes: item.blob.size });
      const uploaded = await uploadMediaFile(item.blob, {
        supabase,
        batchId: "legacy-migration-" + makeMediaBatchId(),
        metadata: {
          duration: Number(item.duration || 0),
          width: Number(item.width || 0),
          height: Number(item.height || 0),
        },
        onWake,
      });
      const mediaId = uploaded.mediaId || uploaded.id;
      if (!mediaId) throw new Error("The migrated media record could not be verified.");
      const verified = uploaded.status === "ready"
        ? uploaded
        : await getMediaRecord(supabase, mediaId, onWake);
      if (!verified || !["ready", "processing"].includes(verified.status)) {
        throw new Error("The migrated media record is not in a valid state.");
      }
      const ready = verified.status === "ready";
      const migratedItem = {
        ...item,
        blob: ready ? null : item.blob,
        mediaId,
        url: verified.url || uploaded.url || item.url || "",
        thumb: verified.thumb || uploaded.thumb || item.thumb || "",
        status: verified.status,
      };
      await saveLegacyItem(migratedItem);
      if (ready && item.thumbKey) await deleteLocalObject(item.thumbKey).catch(() => {});
      report.migrated.push({
        id: item.id,
        mediaId,
        status: verified.status,
        url: migratedItem.url,
        thumb: migratedItem.thumb,
        type: verified.type || item.type,
        width: verified.width || item.width,
        height: verified.height || item.height,
        duration: verified.duration || item.duration,
      });
      onLog({ type: "success", id: item.id, mediaId, status: verified.status });
    } catch (error) {
      report.failed.push({ id: item.id, name: item.name, error: error?.message || "Migration failed." });
      onLog({ type: "error", id: item.id, error: error?.message || "Migration failed." });
    }
  }
  const migratedDataUrls = new Map();
  for (const value of dataUrls) {
    try {
      onLog({ type: "data-url-start", bytes: dataUrlBytes(value) });
      const response = await fetch(value);
      if (!response.ok) throw new Error("Could not read a legacy image data URL.");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/") || blob.type === "image/svg+xml") throw new Error("Unsupported legacy image format.");
      const uploaded = await uploadMediaFile(blob, {
        supabase,
        batchId: "legacy-data-url-" + makeMediaBatchId(),
        onWake,
      });
      const mediaId = uploaded.mediaId || uploaded.id;
      const verified = uploaded.status === "ready" ? uploaded : mediaId ? await getMediaRecord(supabase, mediaId, onWake) : null;
      if (!verified || verified.status !== "ready" || !verified.url) throw new Error("The migrated image could not be verified as ready.");
      const record = {
        mediaId,
        url: verified.url,
        thumb: verified.thumb || uploaded.thumb || verified.url,
        type: verified.type || blob.type,
      };
      migratedDataUrls.set(value, record);
      report.migrated.push({ source: "data-url", mediaId, status: "ready", bytes: blob.size });
      report.dataUrlReplacements.push({ from: value, ...record });
      onLog({ type: "data-url-success", mediaId, bytes: blob.size });
    } catch (error) {
      report.failed.push({ source: "data-url", error: error?.message || "Legacy data URL migration failed." });
      onLog({ type: "data-url-error", error: error?.message || "Legacy data URL migration failed." });
    }
  }

  if (migratedDataUrls.size) {
    for (const entry of storedValues) {
      try {
        if (isLegacyImageDataUrl(entry.value)) {
          const replacement = migratedDataUrls.get(entry.value);
          if (replacement?.url) localStorage.setItem(entry.key, replacement.url);
          continue;
        }
        const parsed = JSON.parse(entry.value);
        const rewritten = rewriteLegacyDataUrls(parsed, migratedDataUrls);
        if (JSON.stringify(rewritten) !== JSON.stringify(parsed)) localStorage.setItem(entry.key, JSON.stringify(rewritten));
      } catch (error) {
        onLog({ type: "storage-key-error", key: entry.key, error: error?.message || "Could not update legacy media references." });
      }
    }
  }
  return report;
}

export async function discardLocalMedia(key) {
  if (key) await deleteLocalObject(key);
}

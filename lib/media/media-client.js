import { compressImage } from "./image-compression";
import { createSHA256 } from "hash-wasm";
import {
  deleteObject as deleteLocalObject,
  getUrl as getLocalUrl,
  listRecords,
  putObject as putLocalObject,
  saveRecord,
} from "./storage-browser";

const API_BASE = "/api/media";
const MAX_ATTEMPTS = 3;
const IMAGE_LIMIT = 25 * 1024 * 1024;
const VIDEO_LIMIT = 500 * 1024 * 1024;
const VIDEO_SECONDS_LIMIT = 90;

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

async function sha256(file, onProgress) {
  const hash = await createSHA256();
  hash.init();
  if (file.stream) {
    const reader = file.stream().getReader();
    let loaded = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        hash.update(value);
        loaded += value.byteLength;
        onProgress?.(file.size ? loaded / file.size : 1);
      }
    } finally {
      reader.releaseLock?.();
    }
  } else {
    hash.update(new Uint8Array(await file.arrayBuffer()));
    onProgress?.(1);
  }
  return hash.digest("hex");
}

function makeLocalId() {
  return globalThis.crypto?.randomUUID?.() || "media-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

function uploadWithRetry(slot, blob, token, onProgress, direct, onWake) {
  let lastError;
  const url = direct ? slot.url : slot.url;
  if (!url || !(blob instanceof Blob)) return Promise.reject(new Error("The media upload slot is incomplete."));
  return (async () => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      try {
        await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open(slot.method || "PUT", url, true);
          xhr.timeout = 10 * 60 * 1000;
          Object.entries(slot.headers || {}).forEach(([name, value]) => xhr.setRequestHeader(name, value));
          if (!direct && token) xhr.setRequestHeader("Authorization", "Bearer " + token);
          xhr.upload.onprogress = event => {
            if (event.lengthComputable) onProgress?.(Math.round(event.loaded / event.total * 100));
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              onProgress?.(100);
              resolve();
            } else {
              const error = new Error("Media upload failed (" + xhr.status + ").");
              error.status = xhr.status;
              reject(error);
            }
          };
          xhr.onerror = () => reject(new Error("Network error while uploading media."));
          xhr.ontimeout = () => reject(new Error("Media upload timed out. Retry the upload."));
          xhr.onabort = () => reject(new Error("Media upload was cancelled."));
          xhr.send(blob);
        });
        return;
      } catch (error) {
        lastError = error;
        if (error?.status && error.status < 500) throw error;
        if (attempt < MAX_ATTEMPTS - 1) {
          onWake?.();
          await new Promise(resolve => setTimeout(resolve, 700 * (2 ** attempt)));
        }
      }
    }
    throw lastError || new Error("Media upload failed.");
  })();
}

async function prepareImageAssets(file) {
  const compressed = await compressImage(file);
  const variants = compressed.variants || {};
  const feed = variants.feed?.blob || compressed.blob || file;
  const thumb = variants.thumb?.blob || feed;
  const large = variants.large?.blob || null;
  return {
    feed,
    thumb,
    large,
    width: Number(compressed.width || variants.feed?.width || 0),
    height: Number(compressed.height || variants.feed?.height || 0),
  };
}

async function saveStaticMedia(file, kind, metadata, imageAssets, digest, options) {
  const id = makeLocalId();
  const assets = kind === "video"
    ? [{ name: "source", blob: file, mime: file.type }]
    : [
      { name: "feed", blob: imageAssets.feed, mime: imageAssets.feed.type || file.type },
      { name: "thumb", blob: imageAssets.thumb, mime: imageAssets.thumb.type || file.type },
      ...(imageAssets.large ? [{ name: "large", blob: imageAssets.large, mime: imageAssets.large.type || "image/webp" }] : []),
    ];
  if (kind === "video" && metadata.thumb instanceof Blob) assets.push({ name: "poster", blob: metadata.thumb, mime: "image/jpeg" });

  const totalBytes = assets.reduce((sum, asset) => sum + asset.blob.size, 0);
  const keys = {};
  let storedBytes = 0;
  options.onInit?.(id, "uploading");
  try {
    for (const asset of assets) {
      const key = "media/" + id + "/" + asset.name;
      await putLocalObject(key, asset.blob, { contentType: asset.mime });
      keys[asset.name] = key;
      storedBytes += asset.blob.size;
      options.onProgress?.(totalBytes ? Math.round(storedBytes / totalBytes * 100) : 100);
    }
    const objectKey = keys[kind === "video" ? "source" : "feed"];
    const thumbKey = keys.poster || keys.thumb || objectKey;
    const url = await getLocalUrl(objectKey);
    const thumb = await getLocalUrl(thumbKey);
    const record = {
      id,
      mediaId: id,
      kind,
      type: kind === "video" ? file.type : (imageAssets.feed.type || file.type),
      mime: kind === "video" ? file.type : (imageAssets.feed.type || file.type),
      status: "ready",
      progress: 100,
      objectKey,
      thumbKey,
      variants: keys,
      url,
      thumb,
      width: Number(metadata.width || imageAssets?.width || 0),
      height: Number(metadata.height || imageAssets?.height || 0),
      duration: Number(metadata.duration || 0),
      bytes: storedBytes,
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

export async function getMediaConfig(onWake) {
  return apiRequest(API_BASE + "/config", { onWake });
}

export async function getMediaLibrary(supabase, onWake) {
  const config = await getMediaConfig(onWake);
  if (config.staticOnly) {
    const records = await listRecords();
    return Promise.all(records.map(async record => ({
      ...record,
      url: record.objectKey ? await getLocalUrl(record.objectKey) : record.url,
      thumb: record.thumbKey ? await getLocalUrl(record.thumbKey) : record.thumb,
    })));
  }
  const token = await getToken(supabase);
  const payload = await apiRequest(API_BASE + "?limit=100", { token, onWake });
  return Array.isArray(payload.items) ? payload.items.map(item => ({
    ...item,
    mediaId: item.id,
    type: item.kind === "video" ? "video/mp4" : item.mime,
    thumb: item.thumbUrl || "",
  })) : [];
}

export async function uploadMediaFile(file, options = {}) {
  if (!(file instanceof Blob)) throw new TypeError("Choose a valid media file.");
  const kind = String(file.type || "").startsWith("video/") ? "video" : String(file.type || "").startsWith("image/") ? "image" : "";
  if (!kind || (kind === "image" && !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) ||
      (kind === "video" && !["video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/3gpp", "video/3gpp2"].includes(file.type))) {
    throw new Error("Choose a supported photo or video file.");
  }
  const maxBytes = kind === "video" ? VIDEO_LIMIT : IMAGE_LIMIT;
  if (file.size < 1 || file.size > maxBytes) throw new Error(kind === "video" ? "Videos must be 500 MB or smaller." : "Images must be 25 MB or smaller.");
  const metadata = options.metadata || {};
  if (kind === "video" && Number(metadata.duration) > VIDEO_SECONDS_LIMIT) throw new Error("Videos must be 90 seconds or shorter.");

  const config = await getMediaConfig(options.onWake);
  const imageAssets = kind === "image" ? await prepareImageAssets(file) : null;
  const digest = await sha256(file, value => options.onHashProgress?.(value));
  if (config.staticOnly) {
    if (kind === "video" && (!Number(metadata.duration) || Number(metadata.duration) > VIDEO_SECONDS_LIMIT)) {
      throw new Error("The video duration could not be verified. Select the video again.");
    }
    const existing = (await listRecords()).find(record => record.sha256 === digest);
    if (existing) {
      return {
        ...existing,
        url: existing.objectKey ? await getLocalUrl(existing.objectKey) : existing.url,
        thumb: existing.thumbKey ? await getLocalUrl(existing.thumbKey) : existing.thumb,
        duplicate: true,
      };
    }
    return saveStaticMedia(file, kind, metadata, imageAssets, digest, options);
  }

  if (!config.serverWritesReady) throw new Error("Media server storage is not fully configured.");
  if (kind === "video" && !config.videoProcessingReady) throw new Error("Video processing is not configured on this server.");
  const token = await getToken(options.supabase);
  const slots = kind === "video"
    ? [{ name: "source", mime: file.type, size: file.size }]
    : [
      { name: "feed", mime: imageAssets.feed.type || file.type, size: imageAssets.feed.size },
      { name: "thumb", mime: imageAssets.thumb.type || file.type, size: imageAssets.thumb.size },
      ...(imageAssets.large ? [{ name: "large", mime: imageAssets.large.type || "image/webp", size: imageAssets.large.size }] : []),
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
      batchId: options.batchId || makeLocalId(),
      width: Number(metadata.width || imageAssets?.width || 0),
      height: Number(metadata.height || imageAssets?.height || 0),
      slots,
    },
  });
  if (init.duplicate && !init.resume) {
    return {
      ...init.media,
      mediaId: init.media.id,
      type: init.media.kind === "video" ? "video/mp4" : init.media.mime,
      thumb: init.media.thumbUrl || "",
      progress: init.media.status === "ready" ? 100 : 0,
      duplicate: true,
    };
  }

  const uploadId = init.id || init.media?.id;
  if (!uploadId || !Array.isArray(init.uploads)) throw new Error("The server did not return valid upload instructions.");
  options.onInit?.(uploadId, init.status || init.media?.status || "uploading");
  const blobs = kind === "video"
    ? { source: file }
    : {
      feed: imageAssets.feed,
      thumb: imageAssets.thumb,
      ...(imageAssets.large ? { large: imageAssets.large } : {}),
      ...(slots.some(slot => slot.name === "original") ? { original: file } : {}),
    };
  const total = init.uploads.reduce((sum, slot) => sum + Number(slot.bytes || 0), 0);
  const loadedBySlot = {};
  for (const slot of init.uploads) {
    const blob = blobs[slot.slot];
    if (!blob) throw new Error("The server requested an unknown media variant.");
    loadedBySlot[slot.slot] = 0;
    await uploadWithRetry(slot, blob, token, loaded => {
      loadedBySlot[slot.slot] = Number(slot.bytes || blob.size) * loaded / 100;
      const progress = total ? Math.round(Object.values(loadedBySlot).reduce((sum, value) => sum + value, 0) / total * 100) : 0;
      options.onProgress?.(progress);
    }, !!slot.direct, options.onWake);
    loadedBySlot[slot.slot] = Number(slot.bytes || blob.size);
  }

  const completed = await apiRequest(API_BASE + "/" + encodeURIComponent(uploadId) + "/complete", {
    method: "POST",
    token,
    onWake: options.onWake,
    body: { width: metadata.width || imageAssets?.width || 0, height: metadata.height || imageAssets?.height || 0 },
  });
  const media = completed.media;
  if (!media?.id) throw new Error("The server did not return the completed media record.");
  return {
    ...media,
    mediaId: media.id,
    type: media.kind === "video" ? "video/mp4" : media.mime,
    thumb: media.thumbUrl || (imageAssets?.thumb ? URL.createObjectURL(imageAssets.thumb) : ""),
    url: media.url || (kind === "video" ? URL.createObjectURL(file) : ""),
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
  return {
    ...payload.media,
    mediaId: payload.media.id,
    type: payload.media.kind === "video" ? "video/mp4" : payload.media.mime,
    thumb: payload.media.thumbUrl || "",
  };
}

export async function retryMediaProcessing(supabase, id, onWake) {
  const config = await getMediaConfig(onWake);
  if (config.staticOnly) throw new Error("Static-only media is stored on this device and cannot be reprocessed by a server.");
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

export async function discardLocalMedia(key) {
  if (key) await deleteLocalObject(key);
}

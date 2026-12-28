import { compressImage } from "./image-compression";
import { createSHA256 } from "hash-wasm";
import { deleteObject as deleteLocalObject, getUrl as getLocalUrl, listRecords, putObject as putLocalObject, saveRecord } from "./storage-browser";

const API_BASE = "/api/media";
const MAX_ATTEMPTS = 3;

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
      } else return payload;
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
    if (kind === "video" && Number(metadata.duration) > 90) throw new Error("Videos must be 90 seconds or shorter.");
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
      : [{ name: "feed", blob: imageAssets.feed, mime: imageAssets.feed.type || file.type }, { name: "thumb", blob: imageAssets.thumb, mime: imageAssets.thumb.type || "image/jpeg" }, ...(imageAssets.large ? [{ name: "large", blob: imageAssets.large, mime: imageAssets.large.type || "image/webp" }] : [])];
    if (kind === "video" && metadata.thumb instanceof Blob) assets.push({ name: "poster", blob: metadata.thumb, mime: "image/jpeg" });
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
        options.onProgress?.(totalBytes ? Math.round(storedBytes / totalBytes * 100) : 100);
      }
      const sourceKey = keys[kind === "video" ? "source" : "feed"];
      const sourceUrl = await getLocalUrl(sourceKey);
      const thumbUrl = keys.poster || keys.thumb ? await getLocalUrl(keys.poster || keys.thumb) : sourceUrl;
      const record = {
        id, mediaId: id, kind, type: kind === "video" ? file.type : (imageAssets.feed.type || file.type),
        mime: kind === "video" ? file.type : (imageAssets.feed.type || file.type),
        status: "ready", progress: 100, objectKey: sourceKey,
        thumbKey: keys.poster || keys.thumb || "", variants: keys,
        url: sourceUrl, thumb: thumbUrl,
        width: Number(metadata.width || imageAssets?.width || 0),
        height: Number(metadata.height || imageAssets?.height || 0),
        duration: Number(metadata.duration || 0), bytes: totalBytes,
        sha256: digest, createdAt: Date.now(), localOnly: true,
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
  if (kind === "video" && Number(metadata.duration) > 90) throw new Error("Videos must be 90 seconds or shorter.");
  const token = await getToken(options.supabase);
  const digest = await sha256(file, value => options.onHashProgress?.(value));
  const slots = kind === "video"
    ? [{ name: "source", mime: file.type, size: file.size }]
    : [
      { name: "feed", mime: imageAssets.feed.type || file.type, size: imageAssets.feed.size },
      { name: "thumb", mime: imageAssets.thumb.type || "image/jpeg", size: imageAssets.thumb.size },
      ...(imageAssets.large ? [{ name: "large", mime: imageAssets.large.type || "image/webp", size: imageAssets.large.size }] : []),
      ...(config.keepOriginals && imageAssets.feed !== file ? [{ name: "original", mime: file.type, size: file.size }] : []),
    ];
  const init = await apiRequest(API_BASE + "/init", {
    method: "POST", token, onWake: options.onWake,
    body: {
      kind, mime: file.type, size: file.size, sha256: digest,
      batchId: options.batchId || (globalThis.crypto?.randomUUID?.() || "batch-" + Date.now()),
      width: Number(metadata.width || imageAssets?.width || 0),
      height: Number(metadata.height || imageAssets?.height || 0),
      slots,
    },
  });
  if (init.duplicate && !init.resume) return { ...init.media, mediaId: init.media.id, type: file.type, thumb: init.media.thumbUrl || init.media.url, progress: init.media.status === "ready" ? 100 : 0 };
  const uploadId = init.id || init.media?.id;
  options.onInit?.(uploadId, init.status || init.media?.status || "uploading");

  const blobs = kind === "video"
    ? { source: file }
    : { feed: imageAssets.feed, thumb: imageAssets.thumb, ...(imageAssets.large ? { large: imageAssets.large } : {}), ...(slots.some(slot => slot.name === "original") ? { original: file } : {}) };
  const total = init.uploads.reduce((sum, slot) => sum + slot.bytes, 0);
  const loadedBySlot = {};
  for (const slot of init.uploads) {
    loadedBySlot[slot.slot] = 0;
    await uploadWithRetry(slot, blobs[slot.slot], token, loaded => {
      loadedBySlot[slot.slot] = slot.bytes * loaded / 100;
      const progress = total ? Math.round(Object.values(loadedBySlot).reduce((sum,value)=>sum+value,0) / total * 100) : 0;
      options.onProgress?.(progress);
    }, !!slot.direct, options.onWake);
    loadedBySlot[slot.slot] = slot.bytes;
  }
  const completed = await apiRequest(API_BASE + "/" + uploadId + "/complete", { method: "POST", token, onWake: options.onWake, body: { width: metadata.width || imageAssets?.width || 0, height: metadata.height || imageAssets?.height || 0 } });
  const media = completed.media;
  return {
    ...media, mediaId: media.id, type: media.kind === "video" ? file.type : media.mime,
    thumb: media.thumbUrl || imageAssets?.thumb && URL.createObjectURL(imageAssets.thumb) || "",
    url: media.url || URL.createObjectURL(file),
    width: Number(media.width || metadata.width || imageAssets?.width || 0),
    height: Number(media.height || metadata.height || imageAssets?.height || 0),
    duration: Number(media.duration || metadata.duration || 0),
    progress: media.status === "ready" ? 100 : 100,
  };
}

export async function getMediaRecord(supabase, id, onWake) {
  const config = await getMediaConfig(onWake);
  if (config.staticOnly) {
    const records = await listRecords();
    const record = records.find(item => item.id === id);
    if (!record) throw new Error("Media not found.");
    return { ...record, url: record.objectKey ? await getLocalUrl(record.objectKey) : record.url, thumb: record.thumbKey ? await getLocalUrl(record.thumbKey) : record.thumb };
  }
  const token = await getToken(supabase);
  const payload = await apiRequest(API_BASE + "/" + encodeURIComponent(id), { token, onWake });
  return { ...payload.media, mediaId: payload.media.id, type: payload.media.kind === "video" ? "video/mp4" : payload.media.mime, thumb: payload.media.thumbUrl || "" };
}

export async function retryMediaProcessing(supabase, id, onWake) {
  const token = await getToken(supabase);
  return apiRequest(API_BASE + "/" + encodeURIComponent(id) + "/retry", { method: "POST", token, body: {}, onWake });
}

export async function changeMediaReference(supabase, id, delta) {
  if (!id) return;
  const config = await getMediaConfig();
  if (config.staticOnly) return;
  const token = await getToken(supabase);
  return apiRequest(API_BASE + "/" + encodeURIComponent(id) + "/reference", { method: "POST", token, body: { delta }, onWake: null });
}

export async function retryMediaUpload(file, options = {}) {
  return uploadMediaFile(file, options);
}

export async function discardLocalMedia(key) {
  if (key) await deleteLocalObject(key);
}

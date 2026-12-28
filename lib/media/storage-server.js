import "server-only";

import path from "node:path";
import { createReadStream, createWriteStream } from "node:fs";
import { open, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { getMediaAdminKey } from "./supabase-server";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const immutableCache = "public, max-age=31536000, immutable";
let s3Client;

function s3Config() {
  const { STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY, PUBLIC_MEDIA_BASE_URL } = process.env;
  if (!STORAGE_ENDPOINT || !STORAGE_BUCKET || !STORAGE_ACCESS_KEY || !STORAGE_SECRET_KEY || !PUBLIC_MEDIA_BASE_URL) return null;
  return { endpoint: STORAGE_ENDPOINT, bucket: STORAGE_BUCKET, accessKeyId: STORAGE_ACCESS_KEY, secretAccessKey: STORAGE_SECRET_KEY, publicBaseUrl: PUBLIC_MEDIA_BASE_URL.replace(/\/$/, "") };
}
function bridgeConfig() {
  if (process.env.MEDIA_STORAGE_BRIDGE === "false") return null;
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const key = getMediaAdminKey();
  return url && key ? { url, key } : null;
}

async function bridgeRequest(payload, timeoutMs = 30000) {
  const config = bridgeConfig();
  if (!config) throw new Error("The Supabase Backblaze bridge is not configured on this server.");
  const response = await fetch(config.url + "/functions/v1/backblaze-media", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: config.key, Authorization: "Bearer " + config.key },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Backblaze storage bridge failed (" + response.status + ").");
  return result;
}

async function signedBridgeUrl(action, key, extra = {}) {
  const result = await bridgeRequest({ action, key, ...extra });
  if (!result.url) throw new Error("The Backblaze bridge did not return a signed URL.");
  return result.url;
}

function localPath(key) {
  const root = path.resolve(process.env.MEDIA_LOCAL_DIR || ".data/media");
  const target = path.resolve(root, String(key).replace(/^\/+/, ""));
  if (target !== root && !target.startsWith(root + path.sep)) throw new Error("Invalid media object key.");
  return target;
}
function client(config) {
  if (!s3Client) s3Client = new S3Client({ region: process.env.STORAGE_REGION || "auto", endpoint: config.endpoint, forcePathStyle: true, credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } });
  return s3Client;
}
function mode() {
  if (process.env.MEDIA_STATIC_ONLY === "true") return "static";
  if (bridgeConfig()) return "bridge";
  if (s3Config()) return "s3";
  if (process.env.NODE_ENV === "development") {
    console.warn("[media] Local disk storage is for development only; its files are erased on redeploy.");
    return "local";
  }
  throw new Error("Configure S3-compatible STORAGE_* variables, the Backblaze Supabase bridge, or MEDIA_STATIC_ONLY=true.");
}
export function getStorageMode() { return mode(); }
export async function getStorageHealth() {
  const selected = mode();
  if (selected === "static") return { mode: selected, provider: "browser", ready: true };
  if (selected === "local") return { mode: selected, provider: "local-development", ready: true };
  try {
    if (selected === "bridge") {
      const result = await bridgeRequest({ action: "health" }, 20000);
      return {
        mode: selected,
        provider: result.provider || "backblaze-b2",
        deliveryMode: result.deliveryMode || "private-signed-urls",
        browserUploadCorsRequired: result.browserUploadCorsRequired === true,
        ready: true,
      };
    }
    const config = s3Config();
    await client(config).send(new HeadBucketCommand({ Bucket: config.bucket }), { abortSignal: AbortSignal.timeout(15000) });
    return { mode: selected, provider: "s3-compatible", ready: true };
  } catch (error) {
    return { mode: selected, provider: selected === "bridge" ? "backblaze-b2" : "s3-compatible", ready: false, error: String(error?.message || "Storage health check failed.").slice(0, 500) };
  }
}
export async function putObject(key, body, options = {}) {
  const selected = mode(), contentType = options.contentType || "application/octet-stream", cacheControl = options.cacheControl || immutableCache;
  if (selected === "s3") {
    const config = s3Config();
    await client(config).send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));
    return { key, bytes: Number(body?.length ?? body?.byteLength ?? 0) };
  }
  if (selected === "bridge") {
    const data = Buffer.isBuffer(body) ? body : Buffer.from(body);
    await putObjectStream(key, Readable.from([data]), { contentType, contentLength: data.length });
    return { key, bytes: data.length };
  }
  if (selected === "local") {
    const target = localPath(key);
    await mkdir(path.dirname(target), { recursive: true });
    const data = Buffer.isBuffer(body) ? body : Buffer.from(body);
    await writeFile(target, data);
    return { key, bytes: data.length };
  }
  throw new Error("Static-only mode uses the browser IndexedDB adapter.");
}
export async function getUrl(key) {
  const selected = mode();
  if (selected === "s3") {
    const config = s3Config();
    return config.publicBaseUrl + "/" + String(key).split("/").map(encodeURIComponent).join("/");
  }
  if (selected === "bridge") return await signedBridgeUrl("sign-get", key, { expiresIn: 3600 });
  if (selected === "local") return "/api/media/object/" + String(key).split("/").map(encodeURIComponent).join("/");
  throw new Error("Static-only media URLs are created by the browser adapter.");
}
export async function getObject(key, options = {}) {
  const selected = mode();
  const timeoutMs = Math.max(1000, Number(options.timeoutMs) || 600000);
  if (selected === "s3") {
    const config = s3Config();
    return client(config).send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key }),
      { abortSignal: AbortSignal.timeout(timeoutMs) },
    );
  }
  if (selected === "bridge") {
    const url = await signedBridgeUrl("sign-get", key);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error("Backblaze download failed (" + response.status + ").");
    if (!response.body) throw new Error("Backblaze returned an empty object body.");
    return { Body: Readable.fromWeb(response.body) };
  }
  if (selected === "local") return createReadStream(localPath(key));
  throw new Error("Static-only media must be read by its browser adapter.");
}
export async function deleteObject(key) {
  const selected = mode();
  if (selected === "s3") {
    const config = s3Config();
    await client(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    return;
  }
  if (selected === "bridge") {
    await bridgeRequest({ action: "delete", key });
    return;
  }
  if (selected === "local") {
    try { await unlink(localPath(key)); } catch (error) { if (error.code !== "ENOENT") throw error; }
    return;
  }
  throw new Error("Static-only media must be read by its browser adapter.");
}


export async function createUploadUrl(key, contentType, contentLength, fallbackUrl, expiresIn = 900) {
  if (!Number.isSafeInteger(Number(contentLength)) || Number(contentLength) < 1) {
    throw new Error("A valid upload size is required.");
  }
  const selected = mode();
  if (selected === "bridge") {
    const url = await signedBridgeUrl("sign-put", key, { contentType, contentLength: Number(contentLength), expiresIn });
    return {
      url,
      method: "PUT",
      headers: { "Content-Type": contentType },
      direct: true,
    };
  }
  if (selected !== "s3") return {
    url: fallbackUrl,
    method: "PUT",
    headers: { "Content-Type": contentType },
    direct: false,
  };
  const config = s3Config();
  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    ContentType: contentType,
    ContentLength: Number(contentLength),
  });
  const url = await getSignedUrl(client(config), command, {
    expiresIn,
    signableHeaders: new Set(["content-type"]),
  });
  return {
    url,
    method: "PUT",
    headers: { "Content-Type": contentType },
    direct: true,
  };
}

export async function putObjectStream(key, stream, options = {}) {
  const selected = mode();
  const contentType = options.contentType || "application/octet-stream";
  const contentLength = Number(options.contentLength || 0);
  if (!contentLength || !Number.isSafeInteger(contentLength) || contentLength < 1) throw new Error("A valid content length is required.");
  if (selected === "s3") {
    const config = s3Config();
    const timeoutMs = Math.max(1000, Number(options.timeoutMs) || 600000);
    await client(config).send(
      new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: stream, ContentLength: contentLength, ContentType: contentType, CacheControl: immutableCache }),
      { abortSignal: AbortSignal.timeout(timeoutMs) },
    );
    return { key, bytes: contentLength };
  }
  if (selected === "bridge") {
    const url = await signedBridgeUrl("sign-put", key, { contentType, contentLength });
    const readable = stream instanceof Readable ? stream : Readable.from(stream);
    const response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": String(contentLength) },
      body: Readable.toWeb(readable),
      duplex: "half",
      signal: AbortSignal.timeout(Math.max(1000, Number(options.timeoutMs) || 600000)),
    });
    if (!response.ok) throw new Error("Backblaze upload failed (" + response.status + ").");
    await response.arrayBuffer();
    return { key, bytes: contentLength };
  }
  if (selected === "local") {
    const target = localPath(key);
    await mkdir(path.dirname(target), { recursive: true });
    const readable = stream instanceof Readable ? stream : Readable.from(stream);
    await pipeline(readable, createWriteStream(target, { flags: "w" }));
    return { key, bytes: (await stat(target)).size };
  }
  throw new Error("Static-only mode uses the browser IndexedDB adapter.");
}

export async function headObject(key) {
  const selected = mode();
  if (selected === "s3") {
    const config = s3Config();
    const result = await client(config).send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }), { abortSignal: AbortSignal.timeout(15000) });
    return { bytes: Number(result.ContentLength || 0), contentType: result.ContentType || "application/octet-stream" };
  }
  if (selected === "bridge") {
    const url = await signedBridgeUrl("sign-head", key);
    const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Backblaze object check failed (" + response.status + ").");
    return { bytes: Number(response.headers.get("content-length") || 0), contentType: response.headers.get("content-type") || "application/octet-stream" };
  }
  if (selected === "local") {
    const target = localPath(key);
    const info = await stat(target);
    return { bytes: info.size, contentType: "application/octet-stream" };
  }
  throw new Error("Static-only media must be read by its browser adapter.");
}

export async function readObjectPrefix(key, length = 64) {
  const selected = mode();
  if (selected === "s3") {
    const config = s3Config();
    const result = await client(config).send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key, Range: "bytes=0-" + Math.max(0, length - 1) }),
      { abortSignal: AbortSignal.timeout(15000) },
    );
    if (!result.Body) return Buffer.alloc(0);
    return Buffer.from(await result.Body.transformToByteArray());
  }
  if (selected === "bridge") {
    const range = "bytes=0-" + Math.max(0, length - 1);
    const url = await signedBridgeUrl("sign-get", key, { range });
    const response = await fetch(url, { headers: { Range: range }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Backblaze range read failed (" + response.status + ").");
    return Buffer.from(await response.arrayBuffer());
  }
  if (selected === "local") {
    const file = await open(localPath(key), "r");
    try {
      const buffer = Buffer.alloc(Math.max(0, length));
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await file.close();
    }
  }
  throw new Error("Static-only media must be read by its browser adapter.");
}

export async function getObjectInfo(key) {
  if (mode() !== "local") throw new Error("Object range reads are available only for local development storage.");
  const info = await stat(localPath(key));
  return { size: info.size };
}

export function getObjectRange(key, start = 0, end) {
  if (mode() !== "local") throw new Error("Object range reads are available only for local development storage.");
  return createReadStream(localPath(key), { start, end });
}

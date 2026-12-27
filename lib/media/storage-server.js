import "server-only";

import path from "node:path";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

const immutableCache = "public, max-age=31536000, immutable";
let s3Client;

function s3Config() {
  const { STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY, PUBLIC_MEDIA_BASE_URL } = process.env;
  if (!STORAGE_ENDPOINT || !STORAGE_BUCKET || !STORAGE_ACCESS_KEY || !STORAGE_SECRET_KEY || !PUBLIC_MEDIA_BASE_URL) return null;
  return { endpoint: STORAGE_ENDPOINT, bucket: STORAGE_BUCKET, accessKeyId: STORAGE_ACCESS_KEY, secretAccessKey: STORAGE_SECRET_KEY, publicBaseUrl: PUBLIC_MEDIA_BASE_URL.replace(/\/$/, "") };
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
  if (s3Config()) return "s3";
  if (process.env.MEDIA_STATIC_ONLY === "true") return "static";
  if (process.env.NODE_ENV === "development") {
    console.warn("[media] Local disk storage is for development only; its files are erased on redeploy.");
    return "local";
  }
  throw new Error("Configure S3-compatible STORAGE_* variables or explicitly enable MEDIA_STATIC_ONLY=true.");
}
export function getStorageMode() { return mode(); }
export async function putObject(key, body, options = {}) {
  const selected = mode(), contentType = options.contentType || "application/octet-stream", cacheControl = options.cacheControl || immutableCache;
  if (selected === "s3") {
    const config = s3Config();
    await client(config).send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));
    return { key, bytes: Number(body?.length ?? body?.byteLength ?? 0) };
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
  if (selected === "local") return "/api/media/object/" + String(key).split("/").map(encodeURIComponent).join("/");
  throw new Error("Static-only media URLs are created by the browser adapter.");
}
export async function getObject(key) {
  const selected = mode();
  if (selected === "s3") {
    const config = s3Config();
    return client(config).send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  }
  if (selected === "local") return readFile(localPath(key));
  throw new Error("Static-only media must be read by its browser adapter.");
}
export async function deleteObject(key) {
  const selected = mode();
  if (selected === "s3") {
    const config = s3Config();
    await client(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    return;
  }
  if (selected === "local") {
    try { await unlink(localPath(key)); } catch (error) { if (error.code !== "ENOENT") throw error; }
    return;
  }
  throw new Error("Static-only media must be read by its browser adapter.");
}

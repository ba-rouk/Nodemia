import fs from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const REQUIRED_S3_ENV = [
  "STORAGE_ENDPOINT",
  "STORAGE_BUCKET",
  "STORAGE_ACCESS_KEY",
  "STORAGE_SECRET_KEY"
];

function safeKey(key) {
  const value = String(key || "").replace(/\\/g, "/");
  if (!value || value.startsWith("/") || value.split("/").some(part => part === ".." || part === ".")) {
    throw new Error("Invalid media object key.");
  }
  return value;
}

function s3Adapter() {
  const client = new S3Client({
    region: process.env.STORAGE_REGION || "auto",
    endpoint: process.env.STORAGE_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.STORAGE_ACCESS_KEY,
      secretAccessKey: process.env.STORAGE_SECRET_KEY
    }
  });
  const bucket = process.env.STORAGE_BUCKET;
  const publicBase = String(process.env.PUBLIC_MEDIA_BASE_URL || "").replace(/\/+$/, "");
  return {
    async putObject(key, body, options = {}) {
      const normalized = safeKey(key);
      const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body);
      await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: normalized,
        Body: bytes,
        ContentType: options.contentType || "application/octet-stream",
        CacheControl: options.cacheControl || "public, max-age=31536000, immutable"
      }));
      return { key: normalized, bytes: bytes.byteLength };
    },
    async getUrl(key) {
      const normalized = safeKey(key);
      if (publicBase) return publicBase + "/" + normalized.split("/").map(encodeURIComponent).join("/");
      return getSignedUrl(client, new (await import("@aws-sdk/client-s3")).GetObjectCommand({
        Bucket: bucket,
        Key: normalized
      }), { expiresIn: 3600 });
    },
    async deleteObject(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: safeKey(key) }));
    }
  };
}

function localDiskAdapter() {
  const root = path.resolve(process.cwd(), ".media-storage");
  let warned = false;
  const fullPath = key => {
    const normalized = safeKey(key);
    const target = path.resolve(root, ...normalized.split("/"));
    if (!target.startsWith(root + path.sep)) throw new Error("Invalid media object key.");
    return target;
  };
  function warn() {
    if (warned) return;
    warned = true;
    console.warn("[Nodemia media] Using local disk storage. Files on this disk are erased on redeploy; configure S3-compatible storage for persistent production media.");
  }
  return {
    async putObject(key, body, options = {}) {
      warn();
      const target = fullPath(key);
      const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, bytes);
      await fs.writeFile(target + ".meta.json", JSON.stringify({
        contentType: options.contentType || "application/octet-stream",
        cacheControl: options.cacheControl || "public, max-age=31536000, immutable"
      }));
      return { key: safeKey(key), bytes: bytes.byteLength };
    },
    async getUrl(key) {
      return "/api/media/file?key=" + encodeURIComponent(safeKey(key));
    },
    async deleteObject(key) {
      const target = fullPath(key);
      await fs.rm(target, { force: true });
      await fs.rm(target + ".meta.json", { force: true });
    },
    async readObject(key) {
      return fs.readFile(fullPath(key));
    }
  };
}

export function getServerMediaStorageAdapter() {
  const hasS3 = REQUIRED_S3_ENV.every(name => !!process.env[name]);
  const driver = String(process.env.MEDIA_STORAGE_DRIVER || "").toLowerCase();
  if (hasS3 && (driver === "" || driver === "s3")) return s3Adapter();
  if (driver === "local" && process.env.NODE_ENV !== "production") return localDiskAdapter();
  if (process.env.NODE_ENV !== "production" && !driver) return localDiskAdapter();
  const error = new Error("Media storage is not configured. Set the S3 storage environment variables or enable static-only media mode.");
  error.code = "MEDIA_STORAGE_NOT_CONFIGURED";
  throw error;
}

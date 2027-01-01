import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  HeadBucketCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const allowedOrigins = new Set([
  "https://nodemia-yh0s.onrender.com",
  "http://localhost:3000",
]);

function corsHeaders(origin: string | null, contentType = "application/json") {
  return {
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-request-id",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
}

function json(data: Record<string, unknown>, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders(origin),
  });
}

function firstEnv(names: string[]) {
  for (const name of names) {
    const value = Deno.env.get(name);
    if (value && value.trim()) return value.trim();
  }
  return "";
}

function parseSecretKeys(): string[] {
  try {
    const value = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    return value && typeof value === "object"
      ? Object.values(value).filter((item): item is string => typeof item === "string" && item.length > 0)
      : [];
  } catch {
    return [];
  }
}

async function sameSecret(candidate: string, expected: string) {
  if (!candidate || !expected) return false;
  const encoder = new TextEncoder();
  const left = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(candidate)));
  const right = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(expected)));
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function authorize(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const apiKey = request.headers.get("apikey") || "";
  const candidates = [bearer, apiKey].filter(Boolean);
  const trusted = [
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    ...parseSecretKeys(),
  ].filter(Boolean);
  for (const candidate of candidates) {
    for (const secret of trusted) {
      if (await sameSecret(candidate, secret)) return true;
    }
  }
  return false;
}

function storageConfig() {
  const endpointValue = firstEnv([
    "BACKBLAZE_S3_ENDPOINT", "BACKBLAZE_ENDPOINT", "BACKBLAZE_ENDPOINT_URL",
    "B2_S3_ENDPOINT", "B2_S3_ENDPOINT_URL", "B2_ENDPOINT", "B2_ENDPOINT_URL", "STORAGE_ENDPOINT",
  ]).replace(/\/$/, "");
  const bucket = firstEnv([
    "BACKBLAZE_BUCKET_NAME", "BACKBLAZE_BUCKET", "B2_BUCKET_NAME", "B2_BUCKET", "STORAGE_BUCKET",
  ]);
  const accessKeyId = firstEnv([
    "BACKBLAZE_KEY_ID", "BACKBLAZE_APPLICATION_KEY_ID",
    "B2_KEY_ID", "B2_APP_KEY_ID", "B2_APPLICATION_KEY_ID", "STORAGE_ACCESS_KEY",
  ]);
  const secretAccessKey = firstEnv([
    "BACKBLAZE_APPLICATION_KEY", "BACKBLAZE_APP_KEY", "BACKBLAZE_KEY", "BACKBLAZE_SECRET_ACCESS_KEY",
    "B2_APPLICATION_KEY", "B2_APP_KEY", "B2_KEY", "B2_SECRET_ACCESS_KEY", "STORAGE_SECRET_KEY",
  ]);
  const publicBaseUrl = firstEnv([
    "BACKBLAZE_PUBLIC_BASE_URL", "BACKBLAZE_PUBLIC_URL", "B2_PUBLIC_BASE_URL", "B2_PUBLIC_URL", "PUBLIC_MEDIA_BASE_URL",
  ]).replace(/\/$/, "");
  const endpointRegion = endpointValue.match(/s3[.-]([a-z0-9-]+)\.backblazeb2\.com/i)?.[1] || "";
  const region = firstEnv(["BACKBLAZE_REGION", "B2_REGION", "STORAGE_REGION"]) || endpointRegion;
  const endpoint = endpointValue || (region ? "https://s3." + region + ".backblazeb2.com" : "");
  return { endpoint, bucket, accessKeyId, secretAccessKey, publicBaseUrl, region };
}

function getClient(config: ReturnType<typeof storageConfig>) {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
}

function checkedKey(value: unknown) {
  const key = String(value || "");
  if (!key || key.length > 1024 || key.startsWith("/") || key.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid object key.");
  }
  return key;
}

function publicBase(config: ReturnType<typeof storageConfig>) {
  return config.publicBaseUrl;
}

function publicObjectUrl(config: ReturnType<typeof storageConfig>, key: string) {
  return publicBase(config) + "/" + key.split("/").map(encodeURIComponent).join("/");
}

Deno.serve(async request => {
  const origin = request.headers.get("origin");
  const respond = (data: Record<string, unknown>, status = 200) => json(data, status, origin);

  if (origin && !allowedOrigins.has(origin)) {
    return new Response("Origin not allowed.", {
      status: 403,
      headers: { "Vary": "Origin", "Cache-Control": "no-store" },
    });
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin, "text/plain") });
  }
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  if (!(await authorize(request))) return respond({ error: "Unauthorized internal media request." }, 401);

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return respond({ error: "Invalid request body." }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return respond({ error: "Invalid request body." }, 400);
  }

  const action = String(body.action || "");
  const config = storageConfig();
  const missing: string[] = [];
  if (!config.endpoint) missing.push("S3 endpoint");
  if (!config.bucket) missing.push("bucket name");
  if (!config.accessKeyId) missing.push("application key ID");
  if (!config.secretAccessKey) missing.push("application key");
  if (!config.region) missing.push("region");
  if (!config.publicBaseUrl) missing.push("public media base URL");
  if (missing.length) {
    return respond({
      error: "Backblaze secrets are missing: " + missing.join(", ") + ". Add the B2 values to Supabase Edge Function secrets using BACKBLAZE_* or B2_* names.",
    }, 503);
  }

  try {
    const s3 = getClient(config);
    if (action === "health") {
      await s3.send(new HeadBucketCommand({ Bucket: config.bucket }), { abortSignal: AbortSignal.timeout(15000) });
      return respond({
        ready: true,
        provider: "backblaze-b2",
        publicBaseUrl: publicBase(config),
        publicBaseUrlConfigured: Boolean(config.publicBaseUrl),
      });
    }

    if (action === "public-url") {
      return respond({ url: publicObjectUrl(config, checkedKey(body.key)) });
    }

    if (action === "sign-put") {
      const key = checkedKey(body.key);
      const contentType = String(body.contentType || "application/octet-stream").slice(0, 160);
      const contentLength = Number(body.contentLength);
      if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > 500 * 1024 * 1024) {
        return respond({ error: "Invalid media upload size." }, 400);
      }
      const command = new PutObjectCommand({
        Bucket: config.bucket, Key: key, ContentType: contentType, ContentLength: contentLength,
      });
      const expiresIn = Number(body.expiresIn || 3600);
      if (!Number.isSafeInteger(expiresIn) || expiresIn < 60 || expiresIn > 604800) {
        return respond({ error: "Invalid upload URL expiry." }, 400);
      }
      const url = await getSignedUrl(s3, command, { expiresIn, signableHeaders: new Set(["content-type"]) });
      return respond({ url });
    }

    if (action === "sign-get") {
      const key = checkedKey(body.key);
      const range = body.range == null ? "" : String(body.range);
      if (range && !/^bytes=\d+-\d*$/.test(range)) return respond({ error: "Invalid object byte range." }, 400);
      const command = new GetObjectCommand({ Bucket: config.bucket, Key: key, ...(range ? { Range: range } : {}) });
      const url = await getSignedUrl(s3, command, {
        expiresIn: 900,
        ...(range ? { signableHeaders: new Set(["range"]) } : {}),
      });
      return respond({ url });
    }

    if (action === "sign-head") {
      const command = new HeadObjectCommand({ Bucket: config.bucket, Key: checkedKey(body.key) });
      return respond({ url: await getSignedUrl(s3, command, { expiresIn: 900 }) });
    }

    if (action === "delete") {
      await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: checkedKey(body.key) }));
      return respond({ deleted: true });
    }

    return respond({ error: "Unsupported storage operation." }, 400);
  } catch (error) {
    const message = action === "health"
      ? "Backblaze bucket check failed. Verify the endpoint, bucket, region and Application Key permissions."
      : "Backblaze storage operation failed.";
    console.error("[backblaze-media]", action, String(error?.message || error).slice(0, 300));
    return respond({ error: message }, 502);
  }
});

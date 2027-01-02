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
  "https://nodemia.vercel.app",
  "https://nodemia-yh0s.onrender.com",
  "http://localhost:3000",
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_OBJECT_BYTES = 500 * 1024 * 1024;

function originAllowed(origin: string | null) {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  return /^https:\/\/nodemia-[a-z0-9-]+-rukundobarouk33-5650s-projects\.vercel\.app$/.test(origin);
}

function corsHeaders(origin: string | null, contentType = "application/json") {
  return {
    ...(origin && originAllowed(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-request-id, range",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
}

function json(data: Record<string, unknown>, status = 200, origin: string | null = null, requestId = "") {
  const headers = corsHeaders(origin);
  if (requestId) headers["X-Request-Id"] = requestId;
  return new Response(JSON.stringify({ ...data, ...(requestId ? { requestId } : {}) }), { status, headers });
}

function firstEnvEntry(names: string[]) {
  for (const name of names) {
    const value = Deno.env.get(name);
    if (value && value.trim()) return { name, value: value.trim() };
  }
  return { name: "", value: "" };
}

function firstEnv(names: string[]) {
  return firstEnvEntry(names).value;
}

function parseEnvObject(name: string): Record<string, string> {
  try {
    const value = JSON.parse(Deno.env.get(name) || "{}");
    return value && typeof value === "object" ? value as Record<string, string> : {};
  } catch {
    return {};
  }
}

function parseSecretKeys(): string[] {
  return Object.values(parseEnvObject("SUPABASE_SECRET_KEYS"))
    .filter((item): item is string => typeof item === "string" && item.length > 0);
}

function publishableKey(request: Request) {
  if (request.headers.get("apikey")) return request.headers.get("apikey") || "";
  const fromObject = Object.values(parseEnvObject("SUPABASE_PUBLISHABLE_KEYS"))
    .find(item => typeof item === "string" && item.length > 0);
  return firstEnv(["SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY"]) || String(fromObject || "");
}

function serviceKey() {
  return firstEnv(["SUPABASE_SERVICE_ROLE_KEY"]) || parseSecretKeys()[0] || "";
}

async function authenticateUser(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return null;
  const supabaseUrl = firstEnv(["SUPABASE_URL"]).replace(/\/$/, "");
  const apiKey = publishableKey(request);
  if (!supabaseUrl || !apiKey) {
    const error = new Error("Supabase Auth validation is not configured.");
    Object.assign(error, { code: "R2_AUTH_SERVICE_UNAVAILABLE", status: 503 });
    throw error;
  }
  let response: Response;
  try {
    response = await fetch(supabaseUrl + "/auth/v1/user", {
      method: "GET",
      headers: { apikey: apiKey, Authorization: authorization },
      signal: AbortSignal.timeout(10000),
    });
  } catch (cause) {
    const error = new Error(cause instanceof Error ? cause.message : "Supabase Auth could not be reached.");
    Object.assign(error, { code: "R2_AUTH_SERVICE_UNAVAILABLE", status: 503 });
    throw error;
  }
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) {
    const error = new Error("Supabase Auth validation returned HTTP " + response.status + ".");
    Object.assign(error, { code: "R2_AUTH_SERVICE_UNAVAILABLE", status: 503 });
    throw error;
  }
  const user = await response.json().catch(() => null);
  return user && UUID_PATTERN.test(String(user.id || "")) ? { id: String(user.id) } : null;
}

function storageConfig() {
  const endpointEntry = firstEnvEntry([
    "STORAGE_ENDPOINT", "BACKBLAZE_S3_ENDPOINT", "BACKBLAZE_ENDPOINT", "BACKBLAZE_ENDPOINT_URL",
    "B2_S3_ENDPOINT", "B2_S3_ENDPOINT_URL", "B2_ENDPOINT", "B2_ENDPOINT_URL",
  ]);
  const bucketEntry = firstEnvEntry([
    "STORAGE_BUCKET", "BACKBLAZE_BUCKET_NAME", "BACKBLAZE_BUCKET", "B2_BUCKET_NAME", "B2_BUCKET",
  ]);
  const accessKeyEntry = firstEnvEntry([
    "STORAGE_ACCESS_KEY", "BACKBLAZE_KEY_ID", "BACKBLAZE_APPLICATION_KEY_ID",
    "B2_KEY_ID", "B2_APP_KEY_ID", "B2_APPLICATION_KEY_ID",
  ]);
  const secretKeyEntry = firstEnvEntry([
    "STORAGE_SECRET_KEY", "BACKBLAZE_APPLICATION_KEY", "BACKBLAZE_APP_KEY", "BACKBLAZE_KEY", "BACKBLAZE_SECRET_ACCESS_KEY",
    "B2_APPLICATION_KEY", "B2_APP_KEY", "B2_KEY", "B2_SECRET_ACCESS_KEY",
  ]);
  const regionEntry = firstEnvEntry(["STORAGE_REGION", "BACKBLAZE_REGION", "B2_REGION"]);
  return {
    endpoint: endpointEntry.value.replace(/\/$/, ""),
    endpointEnvName: endpointEntry.name || "STORAGE_ENDPOINT",
    bucket: bucketEntry.value,
    bucketEnvName: bucketEntry.name || "STORAGE_BUCKET",
    accessKeyId: accessKeyEntry.value,
    accessKeyEnvName: accessKeyEntry.name || "STORAGE_ACCESS_KEY",
    secretAccessKey: secretKeyEntry.value,
    secretKeyEnvName: secretKeyEntry.name || "STORAGE_SECRET_KEY",
    region: regionEntry.value || "auto",
    regionEnvName: regionEntry.name || "STORAGE_REGION",
  };
}

function isCloudflareR2Endpoint(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      /^[a-z0-9-]+\.r2\.cloudflarestorage\.com$/i.test(url.hostname) &&
      (url.pathname === "" || url.pathname === "/") &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

function getClient(config: ReturnType<typeof storageConfig>) {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
}

function checkedKey(value: unknown) {
  const key = String(value || "");
  const parts = key.split("/");
  if (!key || key.length > 1024 || key.startsWith("/") || parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid object key.");
  }
  return key;
}

function ownedKey(value: unknown, ownerId: string, prefixes: string[]) {
  const key = checkedKey(value);
  const parts = key.split("/");
  if (parts.length < 3 || !prefixes.includes(parts[0]) || parts[1] !== ownerId) {
    throw new Error("This object key is not owned by the signed-in account.");
  }
  return key;
}

function publicMediaKey(value: unknown) {
  const key = checkedKey(value);
  const parts = key.split("/");
  if (parts.length < 3 || parts[0] !== "media" || !UUID_PATTERN.test(parts[1])) {
    throw new Error("Invalid public media key.");
  }
  return key;
}

function storageMissing(config: ReturnType<typeof storageConfig>) {
  const missing: string[] = [];
  if (!config.endpoint) missing.push("STORAGE_ENDPOINT");
  if (!config.bucket) missing.push("STORAGE_BUCKET");
  if (!config.accessKeyId) missing.push("STORAGE_ACCESS_KEY");
  if (!config.secretAccessKey) missing.push("STORAGE_SECRET_KEY");
  if (!config.region) missing.push("STORAGE_REGION");
  return missing;
}

async function signGet(s3: S3Client, bucket: string, key: string, range = "", filename = "", requestedExpiry = 900) {
  const safeRange = range ? String(range) : "";
  if (safeRange && !/^bytes=\d+-\d*$/.test(safeRange)) throw new Error("Invalid object byte range.");
  const disposition = filename
    ? "attachment; filename=\"" + filename.replace(/[\r\n"]/g, "_").slice(0, 180) + "\""
    : "";
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ...(safeRange ? { Range: safeRange } : {}),
    ...(disposition ? { ResponseContentDisposition: disposition } : {}),
  });
  const expiresIn = Math.max(60, Math.min(3600, Number(requestedExpiry) || 900));
  return await getSignedUrl(s3, command, {
    expiresIn,
    ...(safeRange ? { signableHeaders: new Set(["range"]) } : {}),
  });
}

async function completeMedia(
  config: ReturnType<typeof storageConfig>,
  body: Record<string, unknown>,
  ownerId: string,
  setStage: (stage: string) => void,
) {
  const mediaId = String(body.mediaId || "");
  if (mediaId.length < 3 || mediaId.length > 128) throw new Error("Invalid media ID.");
  const variants = Array.isArray(body.variants) ? body.variants as Record<string, unknown>[] : [];
  if (!variants.length || variants.length > 20) throw new Error("Invalid media variants.");
  const keys = new Set<string>();
  for (const variant of variants) keys.add(ownedKey(variant?.key, ownerId, ["media"]));
  const posterKey = body.posterKey ? ownedKey(body.posterKey, ownerId, ["media"]) : "";
  if (posterKey) keys.add(posterKey);
  if (!keys.size) throw new Error("No uploaded media objects were provided.");

  const s3 = getClient(config);
  let actualBytes = 0;
  for (const key of keys) {
    setStage("verify_r2_object");
    const result = await s3.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }), {
      abortSignal: AbortSignal.timeout(20000),
    });
    const bytes = Number(result.ContentLength);
    if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_OBJECT_BYTES) {
      throw new Error("An uploaded media object has an invalid size.");
    }
    actualBytes += bytes;
  }
  if (!Number.isSafeInteger(actualBytes) || actualBytes > MAX_OBJECT_BYTES) throw new Error("The stored media size is invalid.");

  setStage("write_media_metadata");
  const dbKey = serviceKey();
  const supabaseUrl = firstEnv(["SUPABASE_URL"]).replace(/\/$/, "");
  if (!dbKey || !supabaseUrl) throw new Error("The server-side media metadata service is not configured.");
  const status = body.status === "ready" ? "ready" : "uploaded";
  const response = await fetch(supabaseUrl + "/rest/v1/rpc/complete_media_upload", {
    method: "POST",
    headers: {
      apikey: dbKey,
      Authorization: "Bearer " + dbKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_media_id: mediaId,
      p_bytes_stored: actualBytes,
      p_variants: variants,
      p_poster_key: posterKey || null,
      p_status: status,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error("[backblaze-media] media metadata completion failed:", response.status, (await response.text()).slice(0, 300));
    throw new Error("The uploaded file was stored, but media metadata could not be completed.");
  }
  return { ok: true, bytesStored: actualBytes };
}

Deno.serve(async request => {
  const origin = request.headers.get("origin");
  const requestId = String(request.headers.get("x-request-id") || crypto.randomUUID())
    .replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 80) || crypto.randomUUID();
  let stage = "receive_request";
  const respond = (data: Record<string, unknown>, status = 200) =>
    json({ ...data, stage }, status, origin, requestId);

  if (!originAllowed(origin)) {
    return respond({ error: "This application origin is not allowed.", code: "R2_ORIGIN_DENIED" }, 403);
  }
  if (request.method === "OPTIONS") {
    const headers: Record<string, string> = corsHeaders(origin, "text/plain");
    headers["X-Request-Id"] = requestId;
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") {
    return respond({ error: "Method not allowed.", code: "R2_METHOD_NOT_ALLOWED" }, 405);
  }

  stage = "parse_request";
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return respond({ error: "Invalid request body.", code: "R2_INVALID_REQUEST" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return respond({ error: "Invalid request body.", code: "R2_INVALID_REQUEST" }, 400);
  }

  const action = String(body.action || "");
  const config = storageConfig();
  const missing = storageMissing(config);
  if (missing.length) {
    return respond({
      error: "Cloudflare R2 is not configured. Missing required environment variables.",
      code: "R2_CONFIG_MISSING",
      environmentVariableNames: missing,
    }, 503);
  }
  if (!isCloudflareR2Endpoint(config.endpoint)) {
    console.error("[backblaze-media] Invalid R2 endpoint format:", {
      requestId,
      environmentVariableName: config.endpointEnvName,
    });
    return respond({
      error: "Cloudflare R2 endpoint configuration is invalid. Check the STORAGE_ENDPOINT environment variable.",
      code: "R2_ENDPOINT_INVALID",
      environmentVariableNames: [config.endpointEnvName],
    }, 503);
  }

  try {
    stage = "initialize_s3_client";
    const s3 = getClient(config);

    if (action === "sign-public-head") {
      stage = "sign_public_head";
      const key = publicMediaKey(body.key);
      const command = new HeadObjectCommand({ Bucket: config.bucket, Key: key });
      return respond({ url: await getSignedUrl(s3, command, { expiresIn: 900 }), expiresIn: 900 });
    }

    if (action === "sign-public-get") {
      stage = "sign_public_get";
      const key = publicMediaKey(body.key);
      const url = await signGet(s3, config.bucket, key, String(body.range || ""));
      return respond({ url, expiresIn: 900 });
    }

    stage = "authenticate_user";
    const user = await authenticateUser(request);
    if (!user) {
      return respond({ error: "Sign in again to access Cloudflare media storage.", code: "R2_AUTH_REQUIRED" }, 401);
    }

    if (action === "health") {
      stage = "r2_head_bucket";
      await s3.send(new HeadBucketCommand({ Bucket: config.bucket }), { abortSignal: AbortSignal.timeout(15000) });
      return respond({
        ready: true,
        provider: "cloudflare-r2",
        endpointConfiguration: {
          environmentVariableName: config.endpointEnvName,
          validCloudflareR2Endpoint: true,
        },
        configurationEnvironmentVariableNames: {
          bucket: config.bucketEnvName,
          accessKeyId: config.accessKeyEnvName,
          secretAccessKey: config.secretKeyEnvName,
          region: config.regionEnvName,
        },
        checksumCompatibility: {
          requestChecksumCalculation: "WHEN_REQUIRED",
          responseChecksumValidation: "WHEN_REQUIRED",
        },
      });
    }

    if (action === "sign-put") {
      stage = "sign_put";
      const key = ownedKey(body.key, user.id, ["media", "chat-files", "chat-media"]);
      const contentType = String(body.contentType || "application/octet-stream").slice(0, 160);
      const contentLength = Number(body.contentLength);
      if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > MAX_OBJECT_BYTES) {
        return respond({ error: "Invalid media upload size.", code: "R2_INVALID_UPLOAD_SIZE" }, 400);
      }
      const cacheControl = String(body.cacheControl || "private, max-age=0").slice(0, 160);
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: contentType,
        CacheControl: cacheControl,
      });
      const url = await getSignedUrl(s3, command, {
        expiresIn: 3600,
        signableHeaders: new Set(["content-type", "cache-control"]),
      });
      return respond({
        url,
        headers: { "Content-Type": contentType, "Cache-Control": cacheControl },
        expiresIn: 3600,
      });
    }

    if (action === "sign-get") {
      stage = "sign_get";
      const key = checkedKey(body.key);
      const prefix = key.split("/")[0];
      const allowed = prefix === "media"
        ? publicMediaKey(key)
        : ownedKey(key, user.id, ["chat-files", "chat-media"]);
      const filename = String(body.filename || "").replace(/[\r\n"]/g, "_").slice(0, 180);
      const url = await signGet(s3, config.bucket, allowed, String(body.range || ""), filename, Number(body.expiresIn) || 900);
      return respond({ url, expiresIn: 900 });
    }

    if (action === "sign-head") {
      stage = "sign_head";
      const key = ownedKey(body.key, user.id, ["media", "chat-files", "chat-media"]);
      const command = new HeadObjectCommand({ Bucket: config.bucket, Key: key });
      return respond({ url: await getSignedUrl(s3, command, { expiresIn: 900 }) });
    }

    if (action === "complete-media") {
      stage = "complete_media";
      return respond(await completeMedia(config, body, user.id, nextStage => { stage = nextStage; }));
    }

    if (action === "delete") {
      stage = "delete_object";
      const key = ownedKey(body.key, user.id, ["media", "chat-files", "chat-media"]);
      await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(15000),
      });
      return respond({ deleted: true });
    }

    return respond({ error: "Unsupported storage operation.", code: "R2_UNSUPPORTED_OPERATION" }, 400);
  } catch (error) {
    const message = String(error?.message || "Unknown R2 error");
    const errorName = String(error?.name || "Error").slice(0, 80);
    const upstreamStatus = Number(error?.$metadata?.httpStatusCode || error?.status) || 0;
    const r2RequestId = String(error?.$metadata?.requestId || error?.$metadata?.extendedRequestId || "").slice(0, 100);
    const validationError = /invalid|owned|size|variants|media id|range/i.test(message);
    const stageErrors: Record<string, { code: string; message: string }> = {
      authenticate_user: {
        code: "R2_AUTH_SERVICE_UNAVAILABLE",
        message: "Nodemia could not validate your session with Supabase Auth. Retry after the authentication service is reachable.",
      },
      initialize_s3_client: {
        code: "R2_CLIENT_INIT_FAILED",
        message: "Could not initialize the Cloudflare R2 client. Check the R2 endpoint and credential configuration.",
      },
      sign_public_head: {
        code: "R2_SIGN_READ_FAILED",
        message: "Could not create the public media verification URL.",
      },
      sign_public_get: {
        code: "R2_SIGN_READ_FAILED",
        message: "Could not create the public media download URL.",
      },
      r2_head_bucket: {
        code: "R2_CONNECTIVITY_FAILED",
        message: "The R2 bucket could not be reached. Check the endpoint, bucket and credentials.",
      },
      sign_put: {
        code: "R2_SIGN_PUT_FAILED",
        message: "Could not create the signed R2 upload URL.",
      },
      sign_get: {
        code: "R2_SIGN_GET_FAILED",
        message: "Could not create the signed media read URL.",
      },
      sign_head: {
        code: "R2_SIGN_HEAD_FAILED",
        message: "Could not create the signed media verification URL.",
      },
      verify_r2_object: {
        code: "R2_OBJECT_VERIFY_FAILED",
        message: "R2 did not confirm that the uploaded object exists with a valid size.",
      },
      write_media_metadata: {
        code: "R2_METADATA_WRITE_FAILED",
        message: "R2 has the uploaded object, but Nodemia could not save its media record.",
      },
      delete_object: {
        code: "R2_DELETE_FAILED",
        message: "The R2 object could not be deleted.",
      },
    };
    const mapped = stageErrors[stage] || {
      code: "R2_OPERATION_FAILED",
      message: "Cloudflare R2 operation failed during " + stage + ".",
    };
    const code = validationError ? "R2_INVALID_INPUT" : mapped.code;
    const status = validationError ? 400 : (upstreamStatus === 404 ? 404 : 502);
    const publicMessage = validationError ? message : mapped.message;
    console.error("[backblaze-media] operation failed:", {
      requestId,
      action,
      stage,
      code,
      errorName,
      upstreamStatus,
      r2RequestId,
      detail: message.slice(0, 240),
    });
    return respond({
      error: publicMessage,
      code,
      stage,
      errorName,
      upstreamStatus: upstreamStatus || undefined,
      r2RequestId: r2RequestId || undefined,
    }, status);
  }
});

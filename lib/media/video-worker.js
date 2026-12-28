import "server-only";

import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import ffmpegStatic from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import { createMediaAdminClient, hasMediaAdminKey } from "./supabase-server";
import { deleteObject, getObject, putObjectStream } from "./storage-server";
import { MEDIA_LIMITS } from "./limits";

const ffmpegPath = process.env.FFMPEG_PATH || ffmpegStatic;
const ffprobePath = process.env.FFPROBE_PATH || ffprobeStatic?.path || ffprobeStatic;
let workerTimer;
let running = false;
let cleanupAt = 0;

function runCommand(binary, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (!binary) return reject(new Error("FFmpeg/FFprobe binary is not installed on this server."));
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "", settled = false;
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      if (!settled) { settled = true; reject(new Error("Video processing exceeded the 10-minute timeout.")); }
    }, timeoutMs);
    child.stdout.on("data", chunk => { if (stdout.length < 2_000_000) stdout += chunk.toString(); });
    child.stderr.on("data", chunk => { if (stderr.length < 200_000) stderr += chunk.toString(); });
    child.on("error", error => {
      clearTimeout(timeout);
      if (!settled) { settled = true; reject(error); }
    });
    child.on("close", code => {
      clearTimeout(timeout);
      if (settled) return;
      settled = true;
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error((stderr.trim().split("\n").slice(-4).join(" ") || binary + " exited with code " + code).slice(0, 1200)));
    });
  });
}

async function downloadObject(key, destination, timeoutMs) {
  const stored = await getObject(key, { timeoutMs });
  const body = stored?.Body || stored;
  if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
    await writeFile(destination, body);
    return;
  }
  if (body && typeof body.pipe === "function") {
    await pipeline(body, createWriteStream(destination));
    return;
  }
  if (body && typeof body.transformToByteArray === "function") {
    await writeFile(destination, Buffer.from(await body.transformToByteArray()));
    return;
  }
  throw new Error("The uploaded video could not be read from storage.");
}

function parseRate(value) {
  const [numerator, denominator] = String(value || "").split("/").map(Number);
  return denominator ? numerator / denominator : Number(value) || 0;
}

async function inspectVideo(filename, timeoutMs) {
  const { stdout } = await runCommand(ffprobePath, [
    "-v", "error", "-print_format", "json", "-show_format", "-show_streams", filename,
  ], timeoutMs);
  let probe;
  try { probe = JSON.parse(stdout); } catch { throw new Error("The video metadata could not be read."); }
  const video = (probe.streams || []).find(stream => stream.codec_type === "video");
  const formatNames = String(probe.format?.format_name || "").split(",");
  const supportedFormats = ["mov", "mp4", "3gp", "3g2", "mj2", "matroska", "webm"];
  const supportedCodecs = ["h264", "hevc", "vp8", "vp9", "av1", "mpeg4"];
  if (!video || !supportedFormats.some(format => formatNames.includes(format))) throw new Error("Choose a supported video file with a valid video stream and container.");
  if (!supportedCodecs.includes(String(video.codec_name || "").toLowerCase())) throw new Error("This video codec is not supported. Use H.264, HEVC, VP8, VP9, AV1 or MPEG-4.");
  const duration = Number(probe.format?.duration || video.duration || 0);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("The video duration is invalid.");
  if (duration > MEDIA_LIMITS.videoSeconds) throw new Error("Videos must be 90 seconds or shorter.");
  const width = Number(video.width || 0), height = Number(video.height || 0);
  if (!width || !height) throw new Error("The video dimensions are invalid.");
  const rates = [parseRate(video.avg_frame_rate), parseRate(video.r_frame_rate)].filter(Number.isFinite);
  const audio = (probe.streams || []).find(stream => stream.codec_type === "audio");
  return {
    duration, width, height,
    fps: Math.max(0, ...rates),
    codec: String(video.codec_name || "").toLowerCase(),
    audioCodec: String(audio?.codec_name || "").toLowerCase(),
    formatNames,
    rotation: Number((video.side_data_list || []).find(item => item.rotation != null)?.rotation || 0),
  };
}

async function processVideo(job) {
  const admin = createMediaAdminClient();
  const { data: media, error: mediaError } = await admin.from("media").select("*").eq("id", job.media_id).eq("owner_id", job.owner_id).maybeSingle();
  if (mediaError || !media || media.status === "deleted") throw new Error("The media record no longer exists.");
  const sourceKey = media.object_key;
  if (!sourceKey) throw new Error("The uploaded video is missing its storage key.");

  const directory = await mkdtemp(path.join(os.tmpdir(), "nodemia-media-"));
  const input = path.join(directory, "source.bin");
  const output = path.join(directory, "video.mp4");
  const poster = path.join(directory, "poster.jpg");
  const startedAt = Date.now();
  try {
    await downloadObject(sourceKey, input, Math.max(1000, MEDIA_LIMITS.workerTimeoutMs - (Date.now() - startedAt)));
    const metadata = await inspectVideo(input, MEDIA_LIMITS.workerTimeoutMs - (Date.now() - startedAt));
    const sourceAlreadySuitable = media.mime === "video/mp4" &&
      metadata.codec === "h264" &&
      (!metadata.audioCodec || metadata.audioCodec === "aac") &&
      metadata.fps > 0 && metadata.fps <= 30 &&
      Math.min(metadata.width, metadata.height) <= 720 &&
      metadata.formatNames.includes("mp4");
    const copied = sourceAlreadySuitable;
    if (copied) {
      await copyFile(input, output);
    } else {
      const filter = "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)',format=yuv420p" + (metadata.fps > 30 ? ",fps=30" : "");
      await runCommand(ffmpegPath, [
        "-y", "-autorotate", "-i", input, "-t", "90",
        "-map", "0:v:0", "-map", "0:a?", "-vf", filter,
        "-c:v", "libx264", "-profile:v", "high", "-preset", "medium",
        "-crf", "27", "-maxrate", "2500k", "-bufsize", "5000k",
        "-c:a", "aac", "-b:a", "96k", "-ac", "2",
        "-movflags", "+faststart", "-metadata:s:v:0", "rotate=0", output,
      ], Math.max(1000, MEDIA_LIMITS.workerTimeoutMs - (Date.now() - startedAt)));
    }

    await runCommand(ffmpegPath, [
      "-y", "-ss", "0.5", "-i", output,
      "-frames:v", "1", "-vf", "scale='min(720,iw)':-2",
      "-q:v", "4", poster,
    ], Math.max(1000, MEDIA_LIMITS.workerTimeoutMs - (Date.now() - startedAt)));

    const outputSize = (await stat(output)).size;
    const posterSize = (await stat(poster)).size;
    const processedKey = "users/" + job.owner_id + "/" + media.id + "/video.mp4";
    const posterKey = "users/" + job.owner_id + "/" + media.id + "/poster.jpg";

    const keepOriginal = process.env.KEEP_ORIGINALS === "true";
    const retentionDays = Math.max(1, Math.min(90, Number(process.env.KEEP_ORIGINALS_DAYS) || 7));
    const expiresAt = new Date(Date.now() + (keepOriginal ? retentionDays : 1) * 86400000).toISOString();
    const nextStoredBytes = outputSize + posterSize + (keepOriginal ? Number(media.bytes_original || 0) : 0);
    const { data: otherRows, error: quotaReadError } = await admin.from("media").select("bytes_reserved,bytes_stored")
      .eq("owner_id", job.owner_id).neq("id", media.id).neq("status", "deleted");
    if (quotaReadError) throw quotaReadError;
    const otherBytes = (otherRows || []).reduce((sum, item) => sum + Number(item.bytes_reserved || item.bytes_stored || 0), 0);
    const quotaBytes = Math.max(1, Number(process.env.STORAGE_QUOTA_BYTES) || 2 * 1024 * 1024 * 1024);
    if (otherBytes + nextStoredBytes > quotaBytes) throw new Error("The processed video would exceed this account's media storage quota.");
    const uploadTimeout = Math.max(1000, MEDIA_LIMITS.workerTimeoutMs - (Date.now() - startedAt));
    await putObjectStream(processedKey, createReadStream(output), { contentType: "video/mp4", contentLength: outputSize, timeoutMs: uploadTimeout });
    await putObjectStream(posterKey, createReadStream(poster), { contentType: "image/jpeg", contentLength: posterSize, timeoutMs: Math.max(1000, MEDIA_LIMITS.workerTimeoutMs - (Date.now() - startedAt)) });
    const rotation = Math.abs(metadata.rotation) % 180 === 90;
    const { error: updateError } = await admin.from("media").update({
      status: "ready",
      processing_mode: copied ? "copied" : "transcoded",
      mime: "video/mp4",
      width: rotation ? metadata.height : metadata.width,
      height: rotation ? metadata.width : metadata.height,
      duration_sec: metadata.duration,
      object_key: processedKey,
      original_key: sourceKey,
      poster_key: posterKey,
      variants: {},
      bytes_stored: nextStoredBytes,
      bytes_reserved: nextStoredBytes,
      expires_at: expiresAt,
      error: null,
    }).eq("id", media.id).eq("owner_id", job.owner_id);
    if (updateError) throw updateError;
    if (!keepOriginal) {
      try {
        await deleteObject(sourceKey);
        const finalBytes = outputSize + posterSize;
        const { error: cleanupUpdateError } = await admin.from("media").update({
          original_key: null, expires_at: null, bytes_stored: finalBytes, bytes_reserved: finalBytes,
        }).eq("id", media.id).eq("owner_id", job.owner_id);
        if (cleanupUpdateError) console.error("[media-worker] Original deleted but metadata cleanup must be retried:", media.id, cleanupUpdateError);
      } catch (error) {
        console.error("[media-worker] Original retained temporarily and queued for expiry cleanup:", media.id, error);
      }
    }
    await admin.from("media_processing_jobs").update({ status: "done", locked_at: null, last_error: null, updated_at: new Date().toISOString() }).eq("id", job.id);
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}

async function processNextJob() {
  if (running) return;
  running = true;
  try {
    const admin = createMediaAdminClient();
    const { data: claimed, error } = await admin.rpc("claim_next_media_job");
    if (error) throw error;
    const job = Array.isArray(claimed) ? claimed[0] : claimed;
    if (!job) {
      if (Date.now() - cleanupAt > 60 * 60 * 1000) {
        cleanupAt = Date.now();
        await cleanupExpiredOriginals(admin);
      }
      return;
    }
    try {
      await processVideo(job);
    } catch (error) {
      const message = String(error?.message || error).slice(0, 1200);
      if (Number(job.attempts || 1) <= MEDIA_LIMITS.workerRetries) {
        const delaySeconds = Math.min(60, 2 ** Number(job.attempts || 1) * 5);
        await admin.from("media_processing_jobs").update({
          status: "queued", locked_at: null, available_at: new Date(Date.now() + delaySeconds * 1000).toISOString(),
          last_error: message, updated_at: new Date().toISOString(),
        }).eq("id", job.id);
      } else {
        await admin.from("media_processing_jobs").update({ status: "failed", locked_at: null, last_error: message, updated_at: new Date().toISOString() }).eq("id", job.id);
        await admin.from("media").update({ status: "failed", error: message }).eq("id", job.media_id).eq("owner_id", job.owner_id);
        const mediaPrefix = "users/" + job.owner_id + "/" + job.media_id + "/";
        await Promise.all([
          deleteObject(mediaPrefix + "video.mp4").catch(() => {}),
          deleteObject(mediaPrefix + "poster.jpg").catch(() => {}),
        ]);
        console.error("[media-worker] Video failed after two retries:", job.media_id, message);
      }
    } finally {
      const { error: releaseError } = await admin.rpc("release_media_worker_lock", { p_lock_token: job.worker_lock_token });
      if (releaseError) console.error("[media-worker] Global worker lease release failed:", releaseError);
    }
  } catch (error) {
    console.error("[media-worker] Queue poll failed:", error);
  } finally {
    running = false;
  }
}

async function cleanupExpiredOriginals(admin) {
  const staleBefore = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: abandoned, error: abandonedError } = await admin.from("media")
    .select("id,owner_id,object_key,original_key,poster_key,variants")
    .eq("status", "uploading").lt("created_at", staleBefore).limit(100);
  if (abandonedError) console.error("[media-worker] Abandoned upload scan failed:", abandonedError);
  for (const row of abandoned || []) {
    const keys = new Set([row.object_key,row.original_key,row.poster_key,...Object.values(row.variants || {}).map(value=>value?.key)].filter(Boolean));
    try {
      for (const key of keys) await deleteObject(key);
      await admin.from("media").update({ status:"deleted",bytes_stored:0,bytes_reserved:0,object_key:null,original_key:null,poster_key:null }).eq("id",row.id).eq("owner_id",row.owner_id);
    } catch (error) { console.error("[media-worker] Abandoned upload cleanup deferred:", row.id, error); }
  }
  const unusedBefore = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: unused, error: unusedError } = await admin.from("media")
    .select("id,owner_id,object_key,original_key,poster_key,variants")
    .eq("refs", 0).in("status", ["ready","failed"]).lt("created_at", unusedBefore).limit(100);
  if (unusedError) console.error("[media-worker] Unreferenced media scan failed:", unusedError);
  for (const row of unused || []) {
    const keys = new Set([row.object_key,row.original_key,row.poster_key,...Object.values(row.variants || {}).map(value=>value?.key)].filter(Boolean));
    try {
      for (const key of keys) await deleteObject(key);
      await admin.from("media").update({ status:"deleted",bytes_stored:0,bytes_reserved:0,object_key:null,original_key:null,poster_key:null }).eq("id",row.id).eq("owner_id",row.owner_id);
    } catch (error) { console.error("[media-worker] Unreferenced media cleanup deferred:", row.id, error); }
  }
  const now = new Date().toISOString();
  const { data: rows, error } = await admin.from("media").select("id,owner_id,original_key,bytes_original,bytes_stored").not("original_key", "is", null).lte("expires_at", now).limit(100);
  if (error) { console.error("[media-worker] Retention cleanup failed:", error); return; }
  for (const row of rows || []) {
    try {
      await deleteObject(row.original_key);
      await admin.from("media").update({
        original_key: null,
        expires_at: null,
        bytes_stored: Math.max(0, Number(row.bytes_stored || 0) - Number(row.bytes_original || 0)),
        bytes_reserved: Math.max(0, Number(row.bytes_stored || 0) - Number(row.bytes_original || 0)),
      }).eq("id", row.id).eq("owner_id", row.owner_id);
    } catch (error) { console.error("[media-worker] Could not expire original:", row.id, error); }
  }
}

export function startMediaWorker() {
  if (workerTimer || process.env.MEDIA_STATIC_ONLY === "true" || !hasMediaAdminKey()) return;
  workerTimer = setInterval(() => { void processNextJob(); }, 3000);
  workerTimer.unref?.();
  void processNextJob();
  console.info("[media-worker] Video queue started (single concurrency, 10-minute timeout, two retries).");
}

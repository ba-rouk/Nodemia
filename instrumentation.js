export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startMediaWorker } = await import("./lib/media/video-worker");
  startMediaWorker();
}

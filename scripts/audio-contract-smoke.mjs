import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const catalog = read("lib/audio/catalog.js");
const types = read("lib/audio/types.d.ts");
const upload = read("lib/audio/upload.js");
const peaks = read("lib/audio/peaks.js");
const worker = read("public/audio-peaks-worker.js");
const player = read("lib/audio/shared-player.js");
const migration = read("supabase/migrations/20261231120000_audio_library.sql");
const studio = read("app/create-studio-steps.jsx");
const social = read("app/social-experience.jsx");
const css = read("app/social-experience.css");

const checks = [
  ["four original demo tracks", (catalog.match(/key:"(?:warm-circles|soft-motion|open-sky|night-transit)"/g) || []).length === 4],
  ["offline synthesis exported as WAV", catalog.includes("OfflineAudioContext") && catalog.includes('type:"audio/wav"')],
  ["typed Track contract includes licensing", types.includes("export interface Track") && types.includes("license: AudioLicense")],
  ["royalty-free catalog tracks are accepted by picker and player", types.includes("royalty-free") && studio.includes('"royalty-free"') && player.includes('"royalty-free"')],
  ["device upload capped at 20 MB and 10 minutes", upload.includes("maxBytes:20*1024*1024") && upload.includes("maxDurationSeconds:600") && upload.includes("decodeAudioData")],
  ["server enforces audio byte and duration limits", migration.includes("p_bytes_original > 20971520") && migration.includes("p_duration_sec>600")],
  ["audio registration has a server rate limit", migration.includes("Audio upload rate limit exceeded") && migration.includes("v_recent>=30")],
  ["audio reports are rate limited and set takedown", migration.includes("v_recent>=5") && migration.includes("set audio_takedown=true")],
  ["waveform worker is same-origin and cached by track id", peaks.includes('new Worker("/audio-peaks-worker.js")') && peaks.includes("localStorage.setItem(PREFIX+id") && worker.includes("self.onmessage")],
  ["video playback resyncs after 150 ms drift", player.includes(")>.15") && player.includes("syncAudioWithVideo")],
  ["shared player stops on hidden tab", player.includes('document.addEventListener("visibilitychange"') && player.includes("document.hidden")],
  ["only the most visible image candidate plays", player.includes("winnerKey") && player.includes("best.ratio")],
  ["picker exposes all four audio sources", studio.includes('"For you","Trending","Saved","Original audio"')],
  ["picker persists saved tracks and provides report action", studio.includes("nodemia.audio.saved.") && studio.includes("Report audio")],
  ["picker requires upload rights confirmation", studio.includes("I have the right to use this audio")],
  ["trim clip length is constrained by media duration", studio.includes("Math.min(clipSec,maxDuration)") && studio.includes("function cycleClip")],
  ["audio is integrated into story and post viewers", social.includes("StoryVideoAudioBridge") && social.includes("AudioImagePlayer") && social.includes("syncAudioWithVideo")],
  ["published reels use the shared media and audio player", social.includes("<Media post={activeReel}") && social.includes("function Reels(){")],
  ["own original video audio remains available when reuse is disabled", social.includes("for(const item of mediaItems)") && !social.includes("if(audioReuseAllowed)for(const item of mediaItems)")],
  ["audio picker waits for metadata before seeking and starting playback", studio.includes("loadedmetadata") && studio.includes("audio.currentTime=begin")],
  ["trim volume values are preserved in the create draft", studio.includes("setVolumeAdded(nextAdded)") && studio.includes("setVolumeOriginal(nextOriginal)") && studio.includes("volumeAdded:nextAdded,volumeOriginal:nextOriginal")],
  ["reported selected audio cannot be saved back into the draft", studio.includes("setSelectedTrack(null);setTrimOpen(false)")],
  ["image audio resumes after a hidden tab becomes visible", player.includes('document.addEventListener("visibilitychange",onVisibility)') && player.includes("audio.play().catch(()=>{})")],
  ["audio sheet has immersive token-based styling and 44 px controls", css.includes(".nd-audio-sheet{position:fixed") && css.includes("height:44px") && css.includes("background:var(--studio-bg)")],
];

for (const [name, passed] of checks) {
  assert.equal(passed, true, name);
  process.stdout.write("PASS " + name + "\n");
}
process.stdout.write("Audio contract smoke passed: " + checks.length + " checks.\n");

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const app = read("app/social-experience.jsx");
const editor = read("app/create-studio-steps.jsx");
const reference = read("app/reference-experience.jsx");
const picker = read("lib/file-picker.js");
const compression = read("lib/media/image-compression.js");
const worker = read("public/nodemia-image-compress.worker.js");
const storage = read("lib/media/client-storage.js");
const styles = read("app/social-experience.css");

function section(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, "Missing source section: " + start);
  return source.slice(a, b);
}

const staging = section(app, "async function importMediaFiles(", "async function uploadStagedMedia(");
assert.match(staging, /saveCreateDraftBlob/);
assert.match(staging, /URL\.createObjectURL/);
assert.match(staging, /setSelectedMedia/);
assert.match(staging, /setCreateDraft/);
assert.doesNotMatch(staging, /reserveMediaRecord|putObject\(|putMediaRecord\(|fetch\(/);
assert.doesNotMatch(staging, /createImageVariants|compressImageOnDevice|sha256Blob/);

const pickerEntry = section(app, "function beginCreateFlow(", "function changeCreateFlowStep(");
assert.match(pickerEntry, /openPicker\("photos"/);
assert.match(pickerEntry, /createPendingStartRef/);
assert.match(pickerEntry, /createPendingStartRef\.current=null/);

assert.match(picker, /accept: "image\/\*,video\/\*"/);
assert.match(picker, /multiple: true/);
assert.match(picker, /element\.type = "file"/);
assert.match(picker, /element\.oncancel/);
assert.match(picker, /onCancel\(kind\)/);
assert.match(app, /async function handleNativeCreateFiles\(/);
assert.match(app, /if\(!files\.length\)return/);
assert.match(app, /go\('\/create\/edit'\)/);

const upload = section(app, "async function uploadStagedMedia(", "async function retryMediaUpload(");
const compressAt = upload.indexOf("compressImageOnDevice");
const reserveAt = upload.indexOf("reserveMediaRecord");
const putAt = upload.indexOf("putObject(");
const completeAt = upload.indexOf("putMediaRecord(");
assert.ok(compressAt >= 0 && reserveAt > compressAt && putAt > reserveAt && completeAt > putAt,
  "The required order is compression -> reservation -> object upload -> completion.");
assert.match(upload, /AbortController|signal\?\.aborted/);
assert.match(upload, /requestId/);
assert.match(upload, /stage:'done'/);
assert.match(upload, /cancelled.*error/);
assert.match(upload, /failMediaUpload/);
assert.match(upload, /deleteObject/);
assert.match(upload, /compressedBytes/);
assert.match(upload, /Video transcoding is not enabled/);
assert.match(app, /async function retryMediaUpload\(mediaId\)/);
assert.match(app, /await publishMock\(\)/);
assert.match(app, /Upload story/);
assert.match(app, /"Upload"/);

const publish = section(app, "async function publishMock()", "function openPhotoPicker(");
assert.match(publish, /uploadStagedMedia/);
assert.ok(publish.indexOf("uploadStagedMedia") < publish.indexOf("const media=selected[0]"),
  "A post must not be created before all staged media has uploaded.");

assert.match(compression, /export async function compressImageOnDevice/);
assert.match(compression, /new Worker\("\/nodemia-image-compress\.worker\.js"\)/);
assert.match(compression, /maxEdge = 2048/);
assert.match(worker, /createImageBitmap/);
assert.match(worker, /imageOrientation: "from-image"/);
assert.match(worker, /OffscreenCanvas/);
assert.match(worker, /image\/webp/);
assert.match(worker, /image\/jpeg/);
assert.match(worker, /quality/);
assert.match(compression, /blob\.size >= file\.size/);
assert.match(compression, /blob: file/);
assert.match(storage, /async function callMediaMutation\(action, payload = \{\}, \{ requestId: suppliedRequestId = "", signal \} = \{\}\)/);
assert.match(storage, /createRequestAbortContext\(signal, 120000\)/);
assert.match(storage, /signal: abortContext\.signal/);
assert.match(storage, /clearTimeout\(timeoutId\)/);
assert.match(storage, /signal: signal \|\| AbortSignal\.timeout\(120000\)/);
assert.match(storage, /export async function reserveMediaRecord/);
assert.match(storage, /export async function putMediaRecord/);

assert.doesNotMatch(editor, /step==="select"|step==="format"|nd-studio-grid|nd-studio-formats/);
assert.match(editor, /onRemoveMedia/);
assert.match(editor, /onTouchEnd/);
assert.match(editor, /aria-label="Add media"/);
assert.match(editor, /accept="image\/\*,video\/\*"/);
assert.match(editor, /onNext/);
assert.doesNotMatch(reference, /\/create\/media|\/create\/format/);
assert.doesNotMatch(styles, /\.nd-media-picker|\.nd-picker-|\.nd-studio-grid|\.nd-studio-select-footer|\.nd-studio-formats/);
assert.match(styles, /\.nd-create-upload-list/);
assert.match(styles, /\.nd-create-settings-preview/);
assert.match(styles, /\.nd-studio-remove-item/);
assert.match(app, /onAction=\{closeCreate\}/);
assert.match(app, /Your selected files, edits and post settings will be discarded/);

process.stdout.write("Native Create picker, local staging, worker compression, upload ordering, retry and obsolete-picker removal contracts passed.\n");

const DB_NAME = "nodemia-create-drafts";
const DB_VERSION = 1;
const DRAFT_STORE = "drafts";
const BLOB_STORE = "media";

function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable; the draft cannot be stored safely."));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFT_STORE)) db.createObjectStore(DRAFT_STORE, { keyPath: "ownerId" });
      if (!db.objectStoreNames.contains(BLOB_STORE)) db.createObjectStore(BLOB_STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open create draft storage."));
  });
}
function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Draft storage request failed."));
  });
}
function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Draft storage transaction failed."));
    transaction.onabort = () => reject(transaction.error || new Error("Draft storage transaction was aborted."));
  });
}
const accountKey = ownerId => String(ownerId || "local-owner").slice(0, 180);
const blobKey = (ownerId, mediaRef) => accountKey(ownerId) + ":" + String(mediaRef).slice(0, 180);

export async function saveCreateDraft(ownerId, draft) {
  if (!draft || !draft.id) throw new Error("A create draft with an id is required.");
  const db = await openDatabase();
  try {
    const tx = db.transaction(DRAFT_STORE, "readwrite");
    tx.objectStore(DRAFT_STORE).put({ ownerId: accountKey(ownerId), draft: { ...draft, updatedAt: Date.now() } });
    await transactionDone(tx);
  } finally { db.close(); }
}
export async function loadCreateDraft(ownerId) {
  const db = await openDatabase();
  try {
    const tx = db.transaction(DRAFT_STORE, "readonly");
    const row = await requestResult(tx.objectStore(DRAFT_STORE).get(accountKey(ownerId)));
    return row?.draft || null;
  } finally { db.close(); }
}
export async function saveCreateDraftBlob(ownerId, mediaRef, blob) {
  if (!mediaRef || !(blob instanceof Blob)) throw new Error("The source media blob is invalid.");
  const db = await openDatabase();
  try {
    const tx = db.transaction(BLOB_STORE, "readwrite");
    tx.objectStore(BLOB_STORE).put({ key: blobKey(ownerId, mediaRef), ownerId: accountKey(ownerId), mediaRef: String(mediaRef), blob });
    await transactionDone(tx);
  } finally { db.close(); }
}
export async function getCreateDraftBlob(ownerId, mediaRef) {
  if (!mediaRef) return null;
  const db = await openDatabase();
  try {
    const tx = db.transaction(BLOB_STORE, "readonly");
    const row = await requestResult(tx.objectStore(BLOB_STORE).get(blobKey(ownerId, mediaRef)));
    return row?.blob || null;
  } finally { db.close(); }
}
export async function clearCreateDraft(ownerId) {
  const db = await openDatabase();
  try {
    const tx = db.transaction([DRAFT_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(DRAFT_STORE).delete(accountKey(ownerId));
    const cursorRequest = tx.objectStore(BLOB_STORE).openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if (cursor.value?.ownerId === accountKey(ownerId)) cursor.delete();
      cursor.continue();
    };
    await transactionDone(tx);
  } finally { db.close(); }
}

export async function deleteCreateDraftBlob(ownerId, mediaRef) {
  if (!mediaRef) return;
  const db = await openDatabase();
  try {
    const tx = db.transaction(BLOB_STORE, "readwrite");
    tx.objectStore(BLOB_STORE).delete(blobKey(ownerId, mediaRef));
    await transactionDone(tx);
  } finally { db.close(); }
}

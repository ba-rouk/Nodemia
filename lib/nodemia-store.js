import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "nodemia.app.store.v1";
const SOURCE_ID = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "tab-" + Math.random().toString(36).slice(2);
const listeners = new Map();
const snapshots = new Map();
let channel = null;
let installed = false;

function readAll() {
  if (typeof window === "undefined") return {};
  try { const raw = window.localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) || {} : {}; }
  catch (error) { console.warn("Nodemia store read failed.", error); return {}; }
}
function persist(records) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }
  catch (error) { console.warn("Nodemia store persistence failed.", error); }
}
function announce(key) {
  listeners.get(key)?.forEach((listener) => { try { listener(); } catch (error) { console.warn("Store subscriber failed.", error); } });
}
function applyRemote(key, record) {
  if (!record || typeof record !== "object") return;
  const records = readAll();
  const current = records[key];
  const nextAt = Number(record.updatedAt || 0);
  const oldAt = Number(current?.updatedAt || 0);
  if (nextAt < oldAt || (nextAt === oldAt && String(record.sourceId) <= String(current?.sourceId || ""))) return;
  records[key] = record;
  persist(records);
  snapshots.set(key, record.value);
  announce(key);
}
function installSync() {
  if (typeof window === "undefined" || installed) return;
  installed = true;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel("nodemia.app.store.v1");
      channel.addEventListener("message", (event) => {
        const message = event.data;
        if (message?.sourceId !== SOURCE_ID && message?.key && message?.record) applyRemote(message.key, message.record);
      });
    } catch (error) { channel = null; }
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const incoming = JSON.parse(event.newValue) || {};
      Object.keys(incoming).forEach((key) => applyRemote(key, incoming[key]));
    } catch (error) { console.warn("Cross-tab store update was invalid.", error); }
  });
}
function fallbackValue(fallback) { return typeof fallback === "function" ? fallback() : fallback; }
export function getSharedState(key, fallback) {
  if (snapshots.has(key)) return snapshots.get(key);
  const record = readAll()[key];
  const value = record && Object.prototype.hasOwnProperty.call(record, "value") ? record.value : fallbackValue(fallback);
  snapshots.set(key, value);
  return value;
}
export function setSharedState(key, update, fallback) {
  installSync();
  const current = getSharedState(key, fallback);
  const value = typeof update === "function" ? update(current) : update;
  const record = { value, updatedAt: Date.now(), sourceId: SOURCE_ID };
  const records = readAll();
  records[key] = record;
  snapshots.set(key, value);
  persist(records);
  try { channel?.postMessage({ key, record, sourceId: SOURCE_ID }); } catch (error) { console.warn("BroadcastChannel update failed.", error); }
  announce(key);
  return value;
}
export function subscribeSharedState(key, listener) {
  installSync();
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(listener);
  return () => { const group = listeners.get(key); group?.delete(listener); if (group?.size === 0) listeners.delete(key); };
}
export function useSharedState(key, fallback) {
  const subscribe = useCallback((listener) => subscribeSharedState(key, listener), [key]);
  const getSnapshot = useCallback(() => getSharedState(key, fallback), [key, fallback]);
  const getServerSnapshot = useCallback(() => fallbackValue(fallback), [fallback]);
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setValue = useCallback((update) => setSharedState(key, update, fallback), [key, fallback]);
  return [value, setValue];
}
export function getSharedRecord(key) { return readAll()[key] || null; }

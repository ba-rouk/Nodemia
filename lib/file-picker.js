"use client";

export const PICKERS = Object.freeze({
  camera: { accept: "image/*", capture: "environment", multiple: false },
  photos: { accept: "image/*,video/*", multiple: true },
  video: { accept: "video/*", multiple: true },
  files: { accept: "", multiple: true }
});

const inputs = Object.create(null);

export function pickerInput(kind) {
  const config = PICKERS[kind];
  if (!config) throw new Error("Unsupported file picker: " + String(kind));
  if (inputs[kind]) return inputs[kind];

  const element = document.createElement("input");
  element.type = "file";
  element.multiple = config.multiple;
  if (config.accept) element.accept = config.accept;
  if (config.capture) element.setAttribute("capture", config.capture);
  element.className = "visually-hidden";
  element.tabIndex = -1;
  element.setAttribute("aria-hidden", "true");
  document.body.appendChild(element);
  inputs[kind] = element;
  return element;
}

export function openPicker(kind, onFiles, onCancel = () => {}) {
  if (typeof document === "undefined") return;
  if (typeof onFiles !== "function") throw new TypeError("A file-selection callback is required.");
  const element = pickerInput(kind);
  element.value = "";
  element.onchange = () => {
    const files = Array.from(element.files || []);
    element.value = "";
    if (files.length) onFiles(files, kind);
    else onCancel(kind);
  };
  element.oncancel = () => {
    element.value = "";
    onCancel(kind);
  };
  // Do not await before this click: browsers require a synchronous user gesture.
  element.click();
}

export function supportsCameraCapture() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(pointer: coarse)").matches;
}

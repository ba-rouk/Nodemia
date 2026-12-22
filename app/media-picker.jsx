"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LIMITS, deleteMedia, formatMediaDuration, revokeMediaUrl, saveMedia,
} from "../lib/media-library";

function decodeImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) return reject(new Error("Can't read this file"));
      resolve({ width: image.naturalWidth, height: image.naturalHeight, thumb: url });
    };
    image.onerror = () => reject(new Error("Can't read this file"));
    image.src = url;
  });
}

function decodeVideo(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    let duration = NaN;
    let metadataReady = false;
    let done = false;
    let poster = "";
    const timeout = window.setTimeout(() => finish(metadataReady ? null : new Error("Can't read this file")), 10000);

    function cleanup() {
      window.clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.ondurationchange = null;
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    }
    function finish(error) {
      if (done) return;
      if (!error && (!Number.isFinite(duration) || duration <= 0)) error = new Error("Can't read this file");
      done = true;
      const result = { duration, width: video.videoWidth || 0, height: video.videoHeight || 0, thumb: poster };
      cleanup();
      error ? reject(error) : resolve(result);
    }
    function capturePoster() {
      if (poster || !video.videoWidth || !video.videoHeight) return;
      const scale = Math.min(1, 420 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      try {
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          poster = canvas.toDataURL("image/jpeg", 0.78);
        }
      } catch (error) { poster = ""; }
    }
    function maybeFinish() {
      if (!metadataReady || !Number.isFinite(duration) || duration <= 0) return;
      capturePoster();
      finish();
    }

    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      metadataReady = true;
      duration = video.duration;
      if (!Number.isFinite(duration) || Number.isNaN(duration)) {
        try { video.currentTime = 1e101; } catch (error) { /* durationchange may still resolve it */ }
        return;
      }
      if (duration <= 0) return finish(new Error("Can't read this file"));
      try { video.currentTime = Math.min(0.1, duration / 2); } catch (error) { maybeFinish(); }
    };
    video.ondurationchange = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        duration = video.duration;
        if (metadataReady && video.readyState >= 2) maybeFinish();
      }
    };
    video.onloadeddata = maybeFinish;
    video.onseeked = maybeFinish;
    video.onerror = () => finish(new Error("Can't read this file"));
    video.src = url;
  });
}

function MediaTile({ item, selected, position, onSelect, onRemove, onLongPress }) {
  const timer = useRef(null);
  const longPressed = useRef(false);
  const isVideo = String(item.type || "").startsWith("video/");
  const duration = Number(item.duration) > 0 ? formatMediaDuration(item.duration) : "";
  const tileName = (isVideo ? "Video" : "Photo") + " " + (item.name || "media");
  return (
    <div className={"nd-media-tile-wrap" + (item.error ? " has-error" : "")}>
      <button
        type="button"
        role="option"
        aria-selected={selected}
        aria-disabled={item.selectable === false}
        aria-label={tileName + (duration ? ", " + duration : "") + (selected ? ", selected, position " + position : "")}
        className={"nd-media-tile" + (selected ? " is-selected" : "") + (item.selectable === false ? " is-unselectable" : "")}
        onClick={() => { if (!longPressed.current) onSelect(item); longPressed.current = false; }}
        onPointerDown={() => {
          longPressed.current = false;
          timer.current = window.setTimeout(() => { longPressed.current = true; onLongPress(item); }, 480);
        }}
        onPointerUp={() => window.clearTimeout(timer.current)}
        onPointerCancel={() => window.clearTimeout(timer.current)}
        onPointerLeave={() => window.clearTimeout(timer.current)}
      >
        {item.thumb ? <img src={item.thumb} alt="" draggable="false" /> : <span className="nd-media-tile-empty">{isVideo ? "Video" : "Photo"}</span>}
        {duration && isVideo && !item.error?.startsWith("Too long") ? <small className="nd-media-duration">{duration}</small> : null}
        {item.error?.startsWith("Too long") ? <span className="nd-media-invalid-badge">{item.error}</span> : null}
        {item.error && !item.error.startsWith("Too long") ? <span className="nd-media-error-mark">{item.error}</span> : null}
        {selected ? <b className="nd-media-number">{position}</b> : null}
      </button>
      {item.error ? <button type="button" className="nd-media-remove-error" aria-label={"Remove " + tileName} onClick={() => onRemove(item)}>×</button> : null}
    </div>
  );
}

export function MediaStrip({ mediaItems, selectedMedia, setSelectedMedia, onAddMore, onReplace, onRemove, isReel = false }) {
  const dragged = useRef(null);
  const selected = selectedMedia.map((id) => mediaItems.find((item) => item.id === id)).filter(Boolean);
  function move(from, to) {
    setSelectedMedia((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = current.slice();
      const item = next.splice(from, 1)[0];
      next.splice(to, 0, item);
      return next;
    });
  }
  function remove(item) {
    setSelectedMedia((current) => current.filter((value) => value !== item.id));
    onRemove?.(item);
  }
  if (!selected.length) return null;
  return (
    <section className="nd-media-strip" aria-label="Selected media">
      <div className="nd-media-strip-heading"><b>Media</b><span>{selected.length} / {LIMITS.MAX_MEDIA_ITEMS}</span></div>
      {isReel ? (
        <div className="nd-media-strip-reel">
          <img src={selected[0].thumb || selected[0].url} alt="" />
          <span>Reel video · {formatMediaDuration(selected[0].duration)}</span>
          <button type="button" onClick={onReplace}>Replace</button>
        </div>
      ) : (
        <>
          <div className="nd-media-strip-list">
            {selected.map((item, index) => (
              <div
                className="nd-media-strip-item"
                key={item.id}
                draggable
                onDragStart={() => { dragged.current = index; }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => { event.preventDefault(); if (dragged.current !== null) move(dragged.current, index); dragged.current = null; }}
              >
                <div className="nd-media-strip-thumb">
                  <img src={item.thumb || item.url} alt="" draggable="false" />
                  {index === 0 ? <b className="nd-media-cover-label">Cover</b> : null}
                  <button type="button" aria-label={"Remove media " + (index + 1)} onClick={() => remove(item)}>×</button>
                </div>
                <div className="nd-media-strip-controls">
                  <button type="button" aria-label={"Move media " + (index + 1) + " left"} disabled={index === 0} onClick={() => move(index, index - 1)}>←</button>
                  <button type="button" aria-label={"Move media " + (index + 1) + " right"} disabled={index === selected.length - 1} onClick={() => move(index, index + 1)}>→</button>
                </div>
              </div>
            ))}
          </div>
          {selected.length < LIMITS.MAX_MEDIA_ITEMS ? <button className="nd-media-add-more" type="button" onClick={onAddMore}>＋ Add more</button> : null}
        </>
      )}
    </section>
  );
}

export default function MediaPicker({
  mediaItems = [], setMediaItems, selectedMedia = [], setSelectedMedia,
  createType, setCreateType, cropFill, setCropFill, storyAddMode = false, onNext, onCancel,
}) {
  const [multiSelect, setMultiSelect] = useState(selectedMedia.length > 0 && !storyAddMode);
  const [album, setAlbum] = useState("Recents");
  const [notice, setNotice] = useState("");
  const [dropActive, setDropActive] = useState(false);
  const [focusId, setFocusId] = useState(selectedMedia[selectedMedia.length - 1] || "");
  const galleryRef = useRef(null);
  const cameraRef = useRef(null);
  const visibleItems = useMemo(() => mediaItems.slice(0, 30).filter((item) =>
    album === "Recents" ||
    (album === "Photos" && String(item.type || "").startsWith("image/")) ||
    (album === "Videos" && String(item.type || "").startsWith("video/"))
  ), [mediaItems, album]);
  const focused = visibleItems.find((item) => item.id === focusId) || mediaItems.find((item) => item.id === selectedMedia[selectedMedia.length - 1]) || null;
  const validSelected = selectedMedia.filter((id) => {
    const item = mediaItems.find((row) => row.id === id);
    return item && item.selectable !== false && !item.error;
  });

  useEffect(() => {
    if (!focusId && validSelected.length) setFocusId(validSelected[validSelected.length - 1]);
  }, [focusId, validSelected]);

  async function inspect(file) {
    const id = "m-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    const isImage = String(file.type || "").startsWith("image/");
    const isVideo = String(file.type || "").startsWith("video/");
    const item = { id, name: file.name || "Media", type: file.type || "", url: "", thumb: "", duration: 0, width: 0, height: 0, selectable: false, error: "", createdAt: Date.now() };
    if (!isImage && !isVideo) { item.error = "Unsupported file type"; return item; }
    const maxBytes = (isImage ? LIMITS.MAX_IMAGE_MB : LIMITS.MAX_VIDEO_MB) * 1024 * 1024;
    if (file.size > maxBytes) { item.error = (isImage ? "Image" : "Video") + " exceeds the " + (isImage ? LIMITS.MAX_IMAGE_MB : LIMITS.MAX_VIDEO_MB) + " MB limit"; return item; }

    item.url = URL.createObjectURL(file);
    try {
      const decoded = isImage ? await decodeImage(item.url) : await decodeVideo(item.url);
      item.width = decoded.width;
      item.height = decoded.height;
      item.duration = decoded.duration || 0;
      item.thumb = decoded.thumb || (isImage ? item.url : "");
      if (isVideo && (!Number.isFinite(item.duration) || item.duration <= 0)) throw new Error("Can't read this file");
      item.selectable = !isVideo || item.duration <= LIMITS.MAX_VIDEO_SECONDS;
      if (!item.selectable) item.error = "Too long · " + formatMediaDuration(item.duration);
      if (item.selectable) {
        await saveMedia(file, item).catch((error) => console.warn("Media persistence is unavailable; this selection is temporary.", error));
      }
    } catch (error) {
      item.error = error?.message || "Can't read this file";
      item.selectable = false;
      item.thumb = "";
    }
    return item;
  }

  async function importFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    let nextSelection = selectedMedia.slice();
    const added = [];
    let tooMany = false;
    for (const file of files) {
      const currentCount = mediaItems.length + added.length;
      if (currentCount >= 30) { setNotice("Recents keeps up to 30 files. Remove an item to add another."); break; }
      const item = await inspect(file);
      added.push(item);
      if (!item.selectable || item.error) {
        setNotice(item.error?.startsWith("Too long") ? "Videos can be up to 1:30. Choose a shorter clip." : (item.error || "Can't read this file"));
        continue;
      }
      if (createType === "reel" && !String(item.type).startsWith("video/")) {
        setNotice("Reels require one video. Choose a video instead.");
        continue;
      }
      if (storyAddMode || createType === "story" || createType === "reel" || !multiSelect) {
        nextSelection = [item.id];
      } else if (nextSelection.length < LIMITS.MAX_MEDIA_ITEMS) {
        nextSelection = [...nextSelection.filter((value) => value !== item.id), item.id];
      } else { tooMany = true; }
      setFocusId(item.id);
    }
    if (tooMany) setNotice("You can add up to 10");
    if (added.length) setMediaItems((current) => [...added, ...current].slice(0, 30));
    setSelectedMedia(nextSelection);
  }

  function selectItem(item) {
    setNotice("");
    setFocusId(item.id);
    if (!item.selectable || item.error) {
      setNotice(item.error?.startsWith("Too long") ? "Videos can be up to 1:30. Choose a shorter clip." : (item.error || "Can't read this file"));
      return;
    }
    if (createType === "reel" && !String(item.type).startsWith("video/")) { setNotice("Reels require one video. Choose a video instead."); return; }
    if (storyAddMode || createType === "story" || createType === "reel" || !multiSelect) { setSelectedMedia([item.id]); return; }
    if (selectedMedia.includes(item.id)) { setSelectedMedia((current) => current.filter((value) => value !== item.id)); return; }
    if (selectedMedia.length >= LIMITS.MAX_MEDIA_ITEMS) { setNotice("You can add up to 10"); return; }
    setSelectedMedia((current) => [...current, item.id]);
  }

  function removeItem(item) {
    revokeMediaUrl(item);
    deleteMedia(item.id).catch((error) => console.warn("Media could not be deleted from local storage.", error));
    setMediaItems((current) => current.filter((row) => row.id !== item.id));
    setSelectedMedia((current) => current.filter((id) => id !== item.id));
    if (focusId === item.id) setFocusId("");
  }

  function enterMultiSelect(item) {
    setMultiSelect(true);
    if (item.selectable && !item.error) {
      setSelectedMedia((current) => current.includes(item.id) ? current : current.length < LIMITS.MAX_MEDIA_ITEMS ? [...current, item.id] : current);
      setFocusId(item.id);
    }
  }

  function changeMode(mode) {
    setCreateType(mode);
    setNotice("");
    if (mode === "reel") {
      const video = mediaItems.find((item) => item.selectable !== false && !item.error && String(item.type).startsWith("video/"));
      if (video) { setSelectedMedia([video.id]); setFocusId(video.id); }
      else { setSelectedMedia([]); setNotice("Reels require one video. Choose a video instead."); }
    } else if (mode === "story" && selectedMedia.length > 1) {
      setSelectedMedia([selectedMedia[selectedMedia.length - 1]]);
    }
  }

  function dragDrop(event) {
    event.preventDefault();
    setDropActive(false);
    importFiles(event.dataTransfer?.files);
  }

  const modes = storyAddMode ? ["STORY"] : ["POST", "STORY", "REEL", "LIVE"];

  return (
    <main className={"nd-media-picker" + (dropActive ? " is-drop-active" : "")}
      onDragOver={(event) => { event.preventDefault(); setDropActive(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDropActive(false); }}
      onDrop={dragDrop}>
      <header className="nd-media-picker-header">
        <button type="button" aria-label="Close media picker" onClick={onCancel}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18 6-12 12M6 6l12 12"/></svg></button>
        <b>{storyAddMode ? "Add story" : "New post"}</b>
        <button type="button" className="nd-media-next" onClick={onNext} disabled={!validSelected.length}>Next{validSelected.length ? " (" + validSelected.length + ")" : ""}</button>
      </header>

      <section className="nd-media-picker-preview" aria-label="Focused media preview">
        {focused?.thumb ? <img src={focused.thumb} alt="" style={{ objectFit: cropFill ? "cover" : "contain" }} /> : <div className="nd-media-preview-empty"><span aria-hidden="true">▧</span><b>Select photos or videos</b></div>}
        <button type="button" className="nd-media-fit-toggle" aria-label={cropFill ? "Fit media" : "Fill media"} onClick={() => setCropFill((value) => !value)}>{cropFill ? "Fit" : "Fill"}</button>
      </section>

      <div className="nd-media-picker-toolbar">
        <button type="button" onClick={() => setAlbum((value) => value === "Recents" ? "Photos" : value === "Photos" ? "Videos" : "Recents")}>{album} ▾</button>
        <button type="button" className={multiSelect ? "is-active" : ""} aria-pressed={multiSelect} onClick={() => setMultiSelect((value) => !value)}>{multiSelect ? "Done" : "Select"}</button>
      </div>

      <input ref={galleryRef} hidden type="file" multiple accept="image/*,video/*" onChange={(event) => { importFiles(event.target.files); event.target.value = ""; }} />
      <input ref={cameraRef} hidden type="file" accept="image/*,video/*" capture="environment" onChange={(event) => { importFiles(event.target.files); event.target.value = ""; }} />

      <section className="nd-media-picker-grid-scroll">
        <div className="nd-media-picker-grid" role="listbox" aria-label="Recent photos and videos" aria-multiselectable={multiSelect ? "true" : "false"}>
          <div className="nd-media-tool-tile"><button type="button" className="nd-media-tool-button" onClick={() => cameraRef.current?.click()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><small>Camera</small></button></div>
          <div className="nd-media-tool-tile"><button type="button" className="nd-media-tool-button" onClick={() => galleryRef.current?.click()}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></svg><small>Add photos and videos</small></button></div>
          {visibleItems.map((item) => (
            <MediaTile key={item.id} item={item} selected={selectedMedia.includes(item.id)}
              position={selectedMedia.indexOf(item.id) + 1} onSelect={selectItem} onRemove={removeItem} onLongPress={enterMultiSelect}/>
          ))}
        </div>
      </section>

      {notice ? <p className="nd-media-inline-error" role="status">{notice}</p> : null}
      <span className="nd-sr-only" aria-live="polite" aria-atomic="true">{notice}</span>
      <footer className="nd-media-picker-modes">
        {modes.map((mode) => (
          <button key={mode} type="button" className={createType.toUpperCase() === (mode === "POST" ? "ORDINARY" : mode) ? "is-active" : ""}
            onClick={() => changeMode(mode === "POST" ? "ordinary" : mode.toLowerCase())}>{mode}</button>
        ))}
      </footer>
    </main>
  );
}

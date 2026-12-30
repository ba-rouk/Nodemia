"use client";

import React from "react";

const aliases = {
  menu: "align-left", close: "x", back: "chevron-left", arrowLeft: "chevron-left",
  arrowRight: "chevron-right", arrowUp: "arrow-up", arrowDown: "arrow-down",
  more: "ellipsis", moreVertical: "ellipsis-vertical", edit: "square-pen",
  pencil: "square-pen", comment: "comment", chat: "chat-dots", speakerWave: "volume-2",
  message: "message-circle", cart: "shopping-cart", reels: "clapperboard",
  reelsActive: "clapperboard", heartFill: "heart", bookmarkFill: "bookmark",
  homeActive: "home", sparkle: "sparkles", refresh: "refresh-cw",
  volume: "volume-2", speakerWave: "volume-2", "speaker-wave": "volume-2", volumeMute: "volume-x", arrowUpRight: "external-link", spark: "sparkles",
  calendar: "calendar-check", attach: "paperclip", fullscreen: "maximize",
  pause: "square", key: "key-round", wifi: "wifi", signal: "signal",
  battery: "battery-full", calendarSearch: "calendar-search", fileText: "file-text",
  graduationCap: "graduation-cap", music2: "music-2", playCircle: "play-circle",
  messageCircleMore: "message-circle-more", external: "external-link",
  left: "chevron-left", right: "chevron-right",
  eyeOff: "eye-off", undo: "undo-2", redo: "redo-2"
};

const symbols = {
  "align-left": <><path d="M4 7h16M4 17h10"/></>,
  "square-pen": <><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></>,
  "ellipsis-vertical": <><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></>,
  "ellipsis": <><circle cx="5" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.8" fill="currentColor" stroke="none"/></>,
  "copy": <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></>,
  "share": <><path d="M6 12L3.269 3.126A59.768 59.768 0 0 1 21.485 12 59.77 59.77 0 0 1 3.27 20.876L5.999 12zm0 0h7.5"/></>,
  "volume-2": <><path d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"/></>,
  "volume-x": <><path d="M11 5 6 9H3v6h3l5 4Z"/><path d="m17 9 5 6m0-6-5 6"/></>,
  "play": <><path d="m9 6 10 6-10 6Z"/></>,
  "square": <><rect x="6" y="6" width="12" height="12" rx="1"/></>,
  "thumbs-up": <><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"/><path d="M7 10 12 3a2 2 0 0 1 2 2l-1 5h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></>,
  "thumbs-down": <><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2Z"/><path d="m7 14 5 7a2 2 0 0 0 2-2l-1-5h6a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"/></>,
  "refresh-cw": <><path d="M20 7v5h-5"/><path d="M4.5 11a7.5 7.5 0 0 1 13-4L20 12M4 17v-5h5"/><path d="M19.5 13a7.5 7.5 0 0 1-13 4L4 12"/></>,
  "plus": <><path d="M12 4.5v15m7.5-7.5h-15"/></>,
  "mic": <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/></>,
  "audio-lines": <><path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-10v6"/></>,
  "arrow-up": <><path d="M12 19V5m-7 7 7-7 7 7"/></>,
  "arrow-down": <><path d="M12 5v14m-7-7 7 7 7-7"/></>,
  "check": <><path d="m5 12 4 4L19 6"/></>,
  "x": <><path d="m18 6-12 12M6 6l12 12"/></>,
  "chevron-left": <><path d="m15 18-6-6 6-6"/></>,
  "chevron-right": <><path d="m9 18 6-6-6-6"/></>,
  "chevron-down": <><path d="m6 9 6 6 6-6"/></>,
  "search": <><path d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 1 1-14 0 7 7 0 0 1 14 0z"/></>,
  "heart": <><path d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"/></>,
  "message-circle": <><path d="M12 20.25c4.97 0 9-3.694 9-8.25s-4.03-8.25-9-8.25S3 7.444 3 12c0 2.104.859 4.023 2.273 5.48.432.447.74 1.04.586 1.641a4.483 4.483 0 0 1-.923 1.785A5.969 5.969 0 0 1 6 21c1.282 0 2.47-.402 3.445-1.087.81.22 1.668.337 2.555.337z"/></>,
  "comment": <><path d="M12 20.25c4.97 0 9-3.694 9-8.25s-4.03-8.25-9-8.25S3 7.444 3 12c0 2.104.859 4.023 2.273 5.48.432.447.74 1.04.586 1.641a4.483 4.483 0 0 1-.923 1.785A5.969 5.969 0 0 1 6 21c1.282 0 2.47-.402 3.445-1.087.81.22 1.668.337 2.555.337z"/></>,
  "chat-dots": <><path d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0zM21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"/></>,
  "mail": <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m5 7 7 5.5L19 7"/></>,
  "send": <><path d="m21 3-7.2 18-3.7-7.1L3 10.2 21 3Z"/><path d="m10.1 13.9 5-5"/></>,
  "bookmark": <><path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z"/></>,
  "download": <><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 17v4h14v-4"/></>,
  "link": <><path d="M10 13a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 2.9l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7"/></>,
  "globe": <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></>,
  "calendar-check": <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18m2 4-4 4-2-2"/></>,
  "shopping-cart": <><circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/><path d="M2 3h2l2.4 12.2a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 1.9-1.4L22 8H5"/></>,
  "shopping-bag": <><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></>,
  "ticket": <><path d="M3 7a2 2 0 0 0 0 4v2a2 2 0 0 0 0 4h18a2 2 0 0 0 0-4v-2a2 2 0 0 0 0-4H3Z"/><path d="M13 7v2m0 3v2m0 3v1"/></>,
  "music": <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
  "music-2": <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
  "headphones": <><path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M3 14h4v7H5a2 2 0 0 1-2-2v-5Zm18 0h-4v7h2a2 2 0 0 0 2-2v-5Z"/></>,
  "phone": <><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1A19.4 19.4 0 0 1 5.2 13 19.8 19.8 0 0 1 2.1 4.4 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.7a2 2 0 0 1-.6 1.8L7.7 9.5a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.8-.6l2.7.5a2 2 0 0 1 1.5 2Z"/></>,
  "navigation": <><path d="m3 11 18-8-8 18-2-8-8-2Z"/></>,
  "info": <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  "settings": <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 1.7-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-2.4v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1L8 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H6.7v-2.4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9L8 8.6l1.7-1.7.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.2h2.4v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.7 1.7-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2V14h-.2a1.7 1.7 0 0 0-1.5 1Z"/></>,
  "user": <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  "home": <><path d="m3 10 9-7 9 7v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5V10Z"/><path d="M9 21v-6.5A1.5 1.5 0 0 1 10.5 13h3a1.5 1.5 0 0 1 1.5 1.5V21"/></>,
  "clapperboard": <><path d="M3 7h18v14H3z"/><path d="M3 7l3-4h15l-3 4M9 3l3 4m3-4 3 4"/></>,
  "messages-square": <><path d="M21 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-9.5A7.5 7.5 0 0 1 10.5 4H14"/><path d="M14 4h7v8h-3l-3 2v-2"/></>,
  "layers": <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
  "code-xml": <><path d="m8 17-5-5 5-5m8 10 5-5-5-5m-3-7-2 20"/></>,
  "sparkles": <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z"/><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z"/></>,
  "undo-2": <><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-1"/></>,
  "redo-2": <><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h1"/></>,
  "trash-2": <><path d="M3 6h18m-2 0-.9 14H5.9L5 6m4 0V4h6v2m-5 4v7m4-7v7"/></>,
  "flag": <><path d="M5 21V4"/><path d="M5 4c5-3 9 3 14 0v10c-5 3-9-3-14 0"/></>,
  "eye": <><path d="M2.5 12s3.4-7 9.5-7 9.5 7 9.5 7-3.4 7-9.5 7-9.5-7-9.5-7Z"/><circle cx="12" cy="12" r="2.7"/></>,
  "image": <><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>,
  "eye-off": <><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6 0 9.5 7 9.5 7a14.8 14.8 0 0 1-4 4.5M6.2 6.3C3.8 8 2.5 12 2.5 12s3.4 7 9.5 7c1.4 0 2.6-.3 3.7-.8"/></>,
  "lock": <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></>,
  "unlock": <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.7-1.5"/></>,
  "monitor": <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></>,
  "smartphone": <><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 18h4"/></>,
  "calendar-search": <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h12"/><circle cx="16.5" cy="15.5" r="2.5"/><path d="m18.3 17.3 2 2"/></>,
  "file-text": <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
  "graduation-cap": <><path d="m2 10 10-5 10 5-10 5-10-5Z"/><path d="M6 12v5c4 3 8 3 12 0v-5m4-2v6"/></>,
  "compass": <><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 5-4.8 2 2-4.8 5-2.2Z"/></>,
  "cloud": <><path d="M20 16.5a4.5 4.5 0 0 0-4.5-4.5 6 6 0 0 0-11.7 1.7A3.5 3.5 0 0 0 5 20h11a4 4 0 0 0 4-3.5Z"/></>,
  "play-circle": <><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/></>,
  "message-circle-more": <><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.3a8.4 8.4 0 1 1 16.1-4.2Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/></>,
  "external-link": <><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></>,
  "paperclip": <><path d="m8 12.5 6.9-6.9a3 3 0 0 1 4.2 4.2L10 19a4.5 4.5 0 0 1-6.4-6.4l9.2-9.2"/></>,
  "maximize": <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></>,
  "key-round": <><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18 5l2 2"/></>,
  "wifi": <><path d="M5 9a11 11 0 0 1 14 0M8 12a6.5 6.5 0 0 1 8 0M11 15a2 2 0 0 1 2 0M12 19h.01"/></>,
  "signal": <><path d="M4 19h3V9H4zM10 19h3V6h-3zM16 19h4V3h-4z"/></>,
  "battery-full": <><rect x="2" y="6" width="19" height="12" rx="2"/><path d="M23 10v4M5 9h13v6H5z"/></>,
  "camera": <><path d="M14 4h-4L8 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z"/><circle cx="12" cy="13" r="3.5"/></>,
  "video": <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3Z"/></>,
  "file-up": <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M12 18v-7m-3 3 3-3 3 3"/></>,
  "file": <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
  "minus": <><path d="M5 12h14"/></>,
};

export function icon(name, { size = 20, filled = false, className = "" } = {}) {
  const resolved = aliases[name] || name;
  const iconClass = ["icon", size <= 18 ? "icon--sm" : size >= 24 ? "icon--lg" : "", filled ? "icon--filled" : "", className].filter(Boolean).join(" ");
  return <svg className={iconClass} width={size} height={size} style={{scale:(size+2)/size}} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={resolved==="plus"||resolved==="search"||resolved==="chat-dots"?2:1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><use href={"#i-" + resolved}/></svg>;
}

export function IconSprite() {
  /* Heroicons outline paths are MIT-licensed; filled dots are custom UI affordances. */
  return <svg hidden aria-hidden="true" focusable="false" className="nd-icon-sprite">
    <defs>{Object.entries(symbols).map(([name, shape]) => <symbol key={name} id={"i-" + name} viewBox="0 0 24 24">{shape}</symbol>)}</defs>
  </svg>;
}

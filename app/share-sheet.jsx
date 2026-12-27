"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { icon as renderIcon } from "./icon-system";

function ShareIcon({ name, size = 17 }) {\n  const iconName = name === "whatsapp" ? "messages-square" : name;\n  return renderIcon(iconName, { size });\n}\n\nexport default function ShareSheet({
  post,
  contacts = [],
  suggested = [],
  link = "",
  onSend = () => {},
  onToast = () => {},
  onShare = () => {},
  onClose = () => {}
}) {
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(30);
  const [sentIds, setSentIds] = useState([]);
  const [copyFallback, setCopyFallback] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const listRef = useRef(null);
  useEffect(() => { setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function"); }, []);
  const title = post?.title || post?.headline || post?.caption || "A post on Nodemia";
  const owner = post?.account || post?.owner || "Nodemia";
  const previewImage = post?.imageUrl || post?.mediaThumb || post?.mediaUrl || "";
  const normalise = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const ranked = useMemo(() => suggested, [suggested]);
  const searched = useMemo(() => {
    const needle = normalise(query);
    if (!needle) return [];
    const quality = value => {
      const candidate = normalise(value);
      if (candidate === needle) return 4;
      if (candidate.startsWith(needle)) return 3;
      if (candidate.split(/[\s._-]+/).some(part => part.startsWith(needle))) return 2;
      return candidate.includes(needle) ? 1 : 0;
    };
    return contacts.map(contact => ({ ...contact, matchQuality: Math.max(quality(contact.name), quality(contact.handle)) }))
      .filter(contact => contact.matchQuality > 0)
      .sort((a, b) => b.matchQuality - a.matchQuality || (b.score || 0) - (a.score || 0) || (b.lastInteraction || 0) - (a.lastInteraction || 0) || a.name.localeCompare(b.name));
  }, [contacts, query]);
  const suggestedIds = useMemo(() => new Set(suggested.map(contact => contact.id)), [suggested]);
  const allContacts = useMemo(() => contacts.filter(contact => !suggestedIds.has(contact.id)).sort((a, b) => a.name.localeCompare(b.name)), [contacts, suggestedIds]);
  const visibleContacts = query.trim() ? searched : allContacts.slice(0, visibleCount);

  function send(contact) {
    if (sentIds.includes(contact.id)) return;
    onSend(contact, message.trim(), post);
    setSentIds(current => [...current, contact.id]);
  }
  async function copyLink() {
    if (!link) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(link);
      setCopyFallback(false);
      onToast("Link copied.");
    } catch (error) {
      setCopyFallback(true);
      requestAnimationFrame(() => {
        const input = document.getElementById("nd-share-copy-fallback");
        input?.focus();
        input?.select();
      });
      onToast("Select the link and copy it.");
    }
  }
  async function shareTo() {
    if (typeof navigator === "undefined" || !navigator.share) return;
    try { await navigator.share({ title, text: message.trim(), url: link }); }
    catch (error) { if (error?.name !== "AbortError") onToast("Sharing could not be opened."); }
  }
  function loadMore(event) {
    const node = event.currentTarget;
    if (!query.trim() && node.scrollHeight - node.scrollTop - node.clientHeight < 100) {
      setVisibleCount(value => Math.min(allContacts.length, value + 30));
    }
  }
  const whatsappText = [title, link].filter(Boolean).join(" ");
  const whatsappUrl = "https://wa.me/?text=" + encodeURIComponent(whatsappText);
  const contactRow = contact => <div className="nd-share-contact" key={contact.id}>
    <span className={"nd-share-avatar nd-avatar-" + (contact.tone || "forest")}>{contact.initials || String(contact.name || "?").slice(0, 2).toUpperCase()}</span>
    <span className="nd-share-contact-meta"><strong>{contact.name}</strong><small>@{contact.handle || contact.id}{contact.verified ? <i aria-label="Verified">✓</i> : null}</small></span>
    <button type="button" className="nd-share-send" disabled={sentIds.includes(contact.id)} onClick={() => send(contact)}>
      {sentIds.includes(contact.id) ? <><ShareIcon name="check" size={15}/>Sent</> : "Send"}
    </button>
  </div>;

  return <div className="nd-share-layout">
    <div className="nd-share-compose">
      <label className="nd-share-message-label" htmlFor="nd-share-message">Write a message…</label>
      <textarea id="nd-share-message" value={message} maxLength={500} rows={1} placeholder="Write a message…" onChange={event => {
        const value = event.target.value.slice(0, 500);
        setMessage(value);
        event.target.style.height = "auto";
        event.target.style.height = Math.min(event.target.scrollHeight, 72) + "px";
      }}/>
      {message.length >= 440 ? <small className="nd-share-counter">{message.length}/500</small> : null}
      <div className="nd-share-search">
        <ShareIcon name="search" size={18}/>
        <input aria-label="Search contacts" value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(30); if (listRef.current) listRef.current.scrollTop = 0; }} placeholder="Search"/>
        {query ? <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); setVisibleCount(30); }}><ShareIcon name="close" size={17}/></button> : null}
      </div>
      <div className="nd-share-preview">
        {previewImage ? <img src={previewImage} alt=""/> : <span aria-hidden="true">N</span>}
        <span><strong>{title}</strong><small>{owner}</small></span>
      </div>
    </div>
    <div className="nd-share-contacts" ref={listRef} onScroll={loadMore}>
      {query.trim() ? <>
        {searched.length ? searched.map(contactRow) : <div className="nd-share-empty"><p>No one found for '{query}'</p><button type="button" onClick={() => setQuery("")}>Clear search</button></div>}
      </> : <>
        {ranked.length ? <><h3>Suggested</h3>{ranked.map(contactRow)}</> : null}
        <h3>All contacts</h3>
        {visibleContacts.length ? visibleContacts.map(contactRow) : <p className="nd-share-empty">No contacts yet.</p>}
        {visibleCount < allContacts.length ? <span className="nd-share-loading" aria-hidden="true"/> : null}
      </>}
    </div>
    <footer className="nd-share-footer">
      <button type="button" onClick={copyLink}><ShareIcon name="copy"/>Copy link</button>
      {canNativeShare ? <button type="button" onClick={shareTo}><ShareIcon name="send"/>Share to…</button> : null}
      <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"><ShareIcon name="whatsapp"/>WhatsApp</a>
    </footer>
    {copyFallback ? <div className="nd-share-fallback"><label htmlFor="nd-share-copy-fallback">Copy link</label><input id="nd-share-copy-fallback" readOnly value={link}/><button type="button" onClick={() => setCopyFallback(false)}>Done</button></div> : null}
  </div>;
}

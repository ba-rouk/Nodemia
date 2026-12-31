"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ShareSheet from "./share-sheet";
import MenuPopover from "./menu-popover";
import { openPicker, supportsCameraCapture } from "../lib/file-picker";
import { CHAT_LIMITS, attachmentDuplicateKey, validateChatAttachment, uploadChatAttachment } from "../lib/chat-attachments";
import ActionIcon from "./action-icon";
import { icon as renderIcon } from "./icon-system";
import { RichText } from "./rich-text";
import { getStoryPalette, STORY_PALETTE_FALLBACK, storyPaletteCache } from "../lib/story-palette";
import { getContacts, getRankedContacts, recordInteraction, buildShareLink } from "../lib/social-data";
import { getFollowingState, saveFollowingState, getDismissedSuggestions, dismissFollowSuggestion, getFollowSuggestions, resolveFollowId } from "../lib/follow-suggestions";
import { createImageVariants, makeMediaId, sha256Blob } from "../lib/media/image-compression";
import { normalizeAiProposal } from "../lib/ai/agent.js";
import { LIMITS } from "../lib/media/limits";
import { adjustMediaReferences, auditMediaStorage, configureMediaStorage, deleteMediaRecord, deleteObject, failMediaUpload, getMediaRecords, getUrl, getChatAttachmentUrl, getChatAttachmentPreviewUrl, deleteChatAttachmentObject, putMediaRecord, putObject, reserveMediaRecord } from "../lib/media/client-storage";
import ReferenceExperience from "./reference-experience";
import CreateStudioSteps from "./create-studio-steps";
import { uploadAudioFile } from "../lib/audio/upload";
import { syncAudioWithVideo, updateVisibleAudioCandidate, removeVisibleAudioCandidate, setSharedAudioMuted, stopSharedAudio } from "../lib/audio/shared-player";
import { saveCreateDraft, loadCreateDraft, saveCreateDraftBlob, clearCreateDraft } from "../lib/create-draft-store";
import { buildPostMessage, getButtonSets, getPostTemplates, savePostTemplates, getThreads, saveThreads, getThreadDrafts, saveThreadDrafts, getApprovedCatalogue, matchTrigger, isSafeUrl, addOwnerNotification, getBusinessTypePreset, BUSINESS_TYPE_PRESETS, validateButtonSet, publishButtonSet, rollbackButtonSet, unpublishButtonSet, aiProvider, normaliseTriggerText, saveButtonSets } from "../lib/chat-buttons";
import { renderBusinessMessage } from "./business-message";
import {
  readSocialBucket, writeSocialBucket, getSharedPosts, saveSharedPosts,
  getPostDrafts, savePostDrafts, getSavedPostIds, saveSavedPostIds,
  getScheduledPosts, saveScheduledPosts, getHiddenPostIds, saveHiddenPostIds,
  getMutedTopics, saveMutedTopics, getAudienceSettings, saveAudienceSettings,
  getPostOptions, savePostOptions, getNotificationItems, saveNotificationItems,
  getOrders, saveOrders, getBookings, saveBookings, getCartItems, saveCartItems, getFollowerHandles, saveFollowerHandles, mediaSafeMetadata
} from "../lib/social-store";
import {
  CHATS, COMMENTS, CONNECTIONS, DEFAULT_PROFILE, FEED_MODES, INTEGRATION_TABS,
  INTERESTS, NOTIFICATIONS, ORDER_STATUSES, POSTS, PRODUCTS, STUDIO_MODULES, STORIES,
} from "../lib/mock-data";

const APP_WORDMARK = "nodemia.";
const DEFAULT_FLAGS = Object.freeze({ createFlow: true, audio: false, publishSite: false, calls: false, aiAgent: false });
function createEmptyDraft(format = "post", dialogMode = false) {
  return { id: "draft-" + (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)), format, formatSelected: false, preselectedFormat: format !== "post", items: [], audio: null, details: {}, step: "select", dialogMode, updatedAt: Date.now() };
}
const SIDEBAR_SHOW_WORDMARK = false;
const SUPPORTED_MEDIA_TYPES = new Set([
  "image/jpeg","image/png","image/webp","image/gif","image/avif","image/svg+xml","image/heic","image/heif",
  "video/mp4","video/webm","video/quicktime","video/x-m4v"
]);

function checkThemeContrast(){
  if(typeof window==="undefined"||!document.body)return [];
  const styles=getComputedStyle(document.documentElement);
  const parse=value=>{
    try{const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;const ctx=canvas.getContext("2d");ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2);});}catch{return null;}
  };
  const luminance=value=>{const rgb=parse(value);return rgb?.[0]*.2126+rgb?.[1]*.7152+rgb?.[2]*.0722;};
  const ratio=(foreground,background)=>{const a=luminance(foreground),b=luminance(background);if(a==null||b==null)return 0;const high=Math.max(a,b),low=Math.min(a,b);return (high+.05)/(low+.05);};
  const get=key=>styles.getPropertyValue(key).trim();
  const checks=[
    ["--text on --bg",get("--text"),get("--bg"),4.5],
    ["--text on --surface-2",get("--text"),get("--surface-2"),4.5],
    ["--text-muted on --bg",get("--text-muted"),get("--bg"),4.5],
    ["--text-muted on --surface-2",get("--text-muted"),get("--surface-2"),4.5],
    ["--accent-bright on --bg",get("--accent-bright"),get("--bg"),4.5],
    ["--on-primary on --primary",get("--on-primary"),get("--primary"),4.5],
    ["--act-details on --surface",get("--act-details"),get("--surface"),4.5],
    ["--act-primary on --surface",get("--act-primary"),get("--surface"),4.5],
    ["--star on --surface",get("--star"),get("--surface"),4.5],
    ["--act-chat on --surface",get("--act-chat"),get("--surface"),3],
    ["--act-listen on --surface",get("--act-listen"),get("--surface"),3],
    ["--like on --surface",get("--like"),get("--surface"),3],
    ["black check on --verified", "#000000",get("--verified"),4.5],
    ...["green","teal","cyan","blue","indigo","violet","magenta","red","orange","amber","lime","slate"].map(tone=>["--act-"+tone+" on --surface",get("--act-"+tone),get("--surface"),3])
  ];
  const failures=checks.map(([name,foreground,background,minimum])=>({name,ratio:ratio(foreground,background),minimum})).filter(row=>row.ratio<row.minimum);
  if(failures.length)console.warn("[Nodemia] Theme contrast failures",failures);
  return failures;
}


function formatPostRelativeTime(createdAt, now) {
  const timestamp = new Date(createdAt).getTime();
  if (!createdAt || !Number.isFinite(timestamp) || !now) return "";
  const delta = (timestamp - now) / 1000;
  const absolute = Math.abs(delta);
  const units = [
    ["y", 31536000],
    ["mo", 2592000],
    ["w", 604800],
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
    ["s", 1]
  ];
  const [unit, seconds] = units.find(([, size]) => absolute >= size) || units[units.length - 1];
  const amount = Math.max(1, Math.floor(absolute / seconds));
  return delta > 0 ? "in " + amount + unit : amount + unit;
}

const SMOKE_MOOD_BOARD_FIXTURES = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";
const DEFAULT_MOOD_BOARDS = [
  { id: "ui-ux", name: "UI | UX" },
  { id: "forms", name: "Forms" },
  { id: "photography", name: "Photography" },
  { id: "type", name: "Type" }
];
const PROFILE_PHOTO_SEED = "";
const OTHER_PROFILE_PHOTO = "";

const POST_TYPES = Object.freeze({
  ordinary: { label: "Just sharing", title: false, song: true, songRequired: false, tags: true, poll: true, prompt: true, location: true },
  story: { label: "Story", title: false, song: true, songRequired: false, tags: true, poll: false, prompt: false, location: true, expiresHours: 24 },
  product: { label: "Product", title: true, titleRequired: true, song: false, tags: false, poll: false, prompt: false, location: false, priceRequired: true, stockRequired: true, variants: true },
  hotel: { label: "Stay", title: true, titleRequired: true, song: false, tags: false, poll: false, prompt: false, location: true, locationRequired: true, priceRequired: true, amenities: true },
  music: { label: "Music", title: true, titleRequired: false, song: true, songRequired: true, tags: true, poll: true, prompt: true, artist: true },
  event: { label: "Event", title: true, titleRequired: true, song: true, songRequired: false, tags: true, poll: true, prompt: true, location: true, locationRequired: true, dateTime: true, ticketPrice: true },
  service: { label: "Service", title: true, titleRequired: false, song: false, tags: false, poll: false, prompt: false, location: true, startingPrice: true },
  education: { label: "Course", title: true, titleRequired: true, song: false, tags: true, poll: true, prompt: true, priceOptional: true }
});
const RWANDA_PLACES = ["Kigali","Rubavu","Musanze","Huye","Rusizi","Nyungwe","Akagera","Kayonza","Rwamagana","Nyagatare","Nyanza","Gisenyi","Kibuye","Lake Kivu","Kigali Convention Centre","Kigali Innovation City"];
const HOTEL_AMENITIES = ["Wi-Fi","Breakfast","Lake view","Parking","Pool","Restaurant","Airport pickup"];
const SONG_HOSTS = new Set(["open.spotify.com","spotify.com","youtube.com","www.youtube.com","youtu.be","music.youtube.com","music.apple.com","soundcloud.com","www.soundcloud.com"]);
function detectSongService(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || !SONG_HOSTS.has(url.hostname.toLowerCase())) return "";
    const host = url.hostname.toLowerCase();
    if (host.includes("spotify")) return "Spotify";
    if (host === "music.youtube.com") return "YouTube Music";
    if (host.includes("youtube") || host === "youtu.be") return "YouTube";
    if (host === "music.apple.com") return "Apple Music";
    if (host.includes("soundcloud")) return "SoundCloud";
    return "";
  } catch { return ""; }
}
function cleanPostText(value, limit) { return String(value || "").slice(0, limit); }
function normalizeSearch(value) { return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(); }



function normalizeRoutePath(value) {
  const raw = typeof value === "string" && value.trim() ? value.trim() : "/home";
  const queryAt = raw.indexOf("?");
  const pathname = queryAt >= 0 ? raw.slice(0, queryAt) : raw;
  const query = queryAt >= 0 ? raw.slice(queryAt) : "";
  const withSlash = pathname.startsWith("/") ? pathname : "/"+pathname;
  const normalized = withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
  return (normalized || "/home") + query;
}


class RouteErrorBoundary extends React.Component {
  constructor(p){super(p);this.state={error:null};}
  static getDerivedStateFromError(error){return {error};}
  componentDidCatch(error){this.props.onError?.(error);}
  render(){
    if(!this.state.error)return this.props.children;
    const e=this.state.error,d=(e?.message||String(e))+"\\n"+(e?.stack||"");
    return <div className="nd-error-card">
      <b>This page could not load</b>
      <p>A rendering error stopped this screen. Retry it or return to Home.</p>
      <button onClick={()=>this.setState({error:null},()=>this.props.onRetry?.())}>Reload screen</button>
      <button type="button" onClick={this.props.onHome}>Back to Home</button>
      <button type="button" onClick={()=>navigator.clipboard?.writeText(d)}>Copy error</button>
      <pre>{d}</pre>
    </div>;
  }
}

function AssistantComposer({onSubmit,onMenu,busy=false}) {
 const [draft,setDraft]=useState("");
 const [speechAvailable,setSpeechAvailable]=useState(false);
 const recognitionRef=useRef(null);
 useEffect(()=>{setSpeechAvailable(!!(window.SpeechRecognition||window.webkitSpeechRecognition));return()=>{try{recognitionRef.current?.stop();}catch{}};},[]);
 function dictate(continuous=false){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech)return;
  try{recognitionRef.current?.stop();}catch{}
  const recognition=new Speech(); recognition.lang=navigator.language||"en-US"; recognition.interimResults=false; recognition.continuous=continuous;
  recognition.onresult=event=>{const transcript=Array.from(event.results||[]).map(result=>result[0]?.transcript||"").join(" ").trim();if(transcript)setDraft(value=>(value?value.trimEnd()+" ":"")+transcript);};
  recognitionRef.current=recognition;
  try{recognition.start();}catch{}
 }
 return <form className="nd-assistant-composer" onSubmit={event=>{event.preventDefault();const text=draft.trim();if(text&&!busy){onSubmit(text);setDraft("");}}}>
  <button type="button" className="icon-btn icon-btn--soft" aria-label="More actions" onClick={onMenu} disabled={busy}><Icon name="plus" size={24}/></button>
  <input className="t-input" key="stable-ai-popup-input" value={draft} onChange={event=>setDraft(event.target.value)} placeholder="Ask nodemia AI" aria-label="Ask nodemia AI" autoComplete="off" disabled={busy}/>
  {speechAvailable?<button type="button" className="icon-btn icon-btn--soft" aria-label="Dictate text" title="Dictate text" onClick={()=>dictate(false)} disabled={busy}><Icon name="mic" size={24}/></button>:null}
  {draft.trim()?<button type="submit" className="icon-btn icon-btn--solid" aria-label="Send" title="Send" disabled={busy}><Icon name="arrow-up" size={24}/></button>:speechAvailable?<button type="button" className="icon-btn icon-btn--solid" aria-label="Start hands-free dictation" title="Start hands-free dictation" onClick={()=>dictate(true)} disabled={busy}><Icon name="audio-lines" size={24}/></button>:null}
 </form>;
}
function NewMessageComposer({contacts,onChoose,onSearch}) {
  const [query,setQuery]=useState("");
  const [remoteContacts,setRemoteContacts]=useState([]);
  const needle=normalizeSearch(query);
  useEffect(()=>{
    if(needle.length<2){setRemoteContacts([]);return;}
    let active=true;
    const timer=window.setTimeout(async()=>{
      try{
        const results=await onSearch(needle);
        if(active)setRemoteContacts(Array.isArray(results)?results:[]);
      }catch(error){if(active)setRemoteContacts([]);}
    },250);
    return()=>{active=false;window.clearTimeout(timer);};
  },[needle,onSearch]);
  const combined=[...(contacts||[]),...remoteContacts];
  const deduped=[...new Map(combined.map(contact=>[String(contact.id),contact])).values()];
  const matches=deduped.filter(contact=>!needle||normalizeSearch(contact.name+" "+contact.handle).includes(needle)).slice(0,30);
  return <div className="nd-new-message-picker">
    <label className="nd-new-message-search"><span>To</span><input aria-label="Search people and businesses" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search people and businesses…" autoComplete="off"/></label>
    <div className="nd-new-message-results">
      {matches.map(contact=><button type="button" key={contact.id} aria-label={"Message "+contact.name} onClick={()=>onChoose(contact)}>
        <span className={"nd-new-message-avatar tone-"+(contact.tone||"forest")}>{contact.initials||String(contact.name||"N").slice(0,2).toUpperCase()}</span>
        <span><strong>{contact.name}</strong><small>@{contact.handle||contact.id}</small></span><Icon name="arrowRight" size={18}/>
      </button>)}
      {!matches.length?<p className="nd-new-message-no-results">No matching contacts.</p>:null}
    </div>
  </div>;
}

function FloatingAssistantLauncher({onOpen}) {
  const [position,setPosition]=useState(null);
  const positionRef=useRef(null),pointerRef=useRef(null),suppressClickRef=useRef(false);
  const clamp=value=>({left:Math.max(12,Math.min(Math.max(12,window.innerWidth-76),Number(value?.left)||12)),top:Math.max(12,Math.min(Math.max(12,window.innerHeight-76),Number(value?.top)||12))});
  const update=value=>{positionRef.current=value;setPosition(value);};
  useEffect(()=>{
    let initial={left:Math.max(12,window.innerWidth-84),top:Math.max(12,window.innerHeight-84)};
    try{const saved=JSON.parse(window.localStorage.getItem("nodemia.assistant.position")||"null");if(saved&&Number.isFinite(Number(saved.left))&&Number.isFinite(Number(saved.top)))initial=saved;}catch(error){}
    update(clamp(initial));
    const resize=()=>update(clamp(positionRef.current||initial));
    window.addEventListener("resize",resize);return()=>window.removeEventListener("resize",resize);
  },[]);
  function down(event){
    if(event.button!==undefined&&event.button!==0)return;
    const rect=event.currentTarget.getBoundingClientRect(),origin=positionRef.current||{left:rect.left,top:rect.top};
    pointerRef.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:origin.left,top:origin.top,moved:false};
    try{event.currentTarget.setPointerCapture(event.pointerId);}catch(error){}
  }
  function move(event){
    const drag=pointerRef.current;if(!drag||drag.pointerId!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    drag.moved=true;update(clamp({left:drag.left+dx,top:drag.top+dy}));
  }
  function up(event){
    const drag=pointerRef.current;if(!drag||drag.pointerId!==event.pointerId)return;
    if(drag.moved){try{window.localStorage.setItem("nodemia.assistant.position",JSON.stringify(positionRef.current));}catch(error){}suppressClickRef.current=true;window.setTimeout(()=>{suppressClickRef.current=false;},300);}
    pointerRef.current=null;
  }
  return <button type="button" className="nd-assistant-float-launcher" style={position?{left:position.left,top:position.top,right:"auto",bottom:"auto"}:undefined} aria-label="Reopen nodemia AI" title="Drag to move · Click to open" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={event=>{if(suppressClickRef.current){suppressClickRef.current=false;event.preventDefault();return;}onOpen();}}>
    <span className="nd-assistant-float-mark">n</span><span className="nd-assistant-float-grip" aria-hidden="true">⋮⋮</span>
  </button>;
}

function SearchBar({ value, onChange, placeholder = "Search", rightAction, rightLabel = "Open saved items", onFocus=()=>{}, onBlur=()=>{}, onKeyDown, showClear=false, onClear=()=>{} }) {
  const [draft,setDraft]=useState(value||"");
  useEffect(()=>{setDraft(value||"");},[value]);
  useEffect(()=>{if(draft===(value||""))return;const timer=setTimeout(()=>onChange(draft),150);return()=>clearTimeout(timer);},[draft,value,onChange]);
  return <div className="nd-search-line nd-stable-search">
    <Icon name="search"/>
    <input key="stable-search-input" className="t-input" type="search" value={draft} onChange={e=>setDraft(e.target.value)} onFocus={onFocus} onKeyDown={onKeyDown} onBlur={()=>{onChange(draft);onBlur();}} placeholder={placeholder} autoComplete="off"/>
    {showClear&&draft?<button type="button" className="nd-search-clear" onClick={()=>{setDraft("");onChange("");onClear();}} aria-label="Clear search">Clear</button>:null}
    {rightAction?<button type="button" onClick={rightAction} aria-label={rightLabel}><Icon name="bookmark"/></button>:null}
  </div>;
}
function CaptionField(props) { return <Field {...props}/>; }
function AIInput({ value, onChange }) {
  const [draft,setDraft]=useState(value||"");
  useEffect(()=>{setDraft(value||"");},[value]);
  useEffect(()=>{if(draft===(value||""))return;const timer=setTimeout(()=>onChange(draft),180);return()=>clearTimeout(timer);},[draft,value,onChange]);
  return <input key="stable-ai-input" className="t-input" type="text" value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>onChange(draft)} placeholder="Ask nodemia AI…" autoComplete="off"/>;
}
function CommentInput({ initials, onSubmit, onNotify }) {
  const [draft,setDraft]=useState("");
  function submit(e){e.preventDefault();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  return <div className="nd-comment-composer">
    <div className="nd-emoji-bar">{["❤️","🔥","👏","😂","⚽","✨"].map(x=><button type="button" key={x} onClick={()=>setDraft(v=>v+x)}>{x}</button>)}</div>
    <form className="nd-sheet-input" onSubmit={submit}><Avatar initials={initials} size="xs"/><input key="stable-comment-input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Add a comment…" autoComplete="off"/><button type="button" onClick={()=>onNotify("Image picker opened.")}><Icon name="image"/></button><button type="button" onClick={()=>onNotify("GIF picker opened.")}>GIF</button><button type="submit" className="nd-composer-send" aria-label="Post comment"><Icon name="send"/></button><button type="button" className="nd-composer-mic" aria-label="Voice input"><Icon name="mic"/></button></form>
  </div>;
}
function StoryReplyInput({ onSubmit, liked=false, onLike=()=>{}, onFocus=()=>{}, onBlur=()=>{}, own=false, recipientName="creator", onMessage=()=>{}, onShare=()=>{}, shareDisabled=false }) {
  const [draft,setDraft]=useState("");
  const [pop,setPop]=useState(false);
  const hasDraft=!!draft.trim();
  function submit(e){e.preventDefault();e.stopPropagation();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  function stop(e){e.preventDefault();e.stopPropagation();}
  function toggleLike(e){stop(e);onLike();setPop(true);window.setTimeout(()=>setPop(false),220);}
  return <form className={"nd-story-reply-form"+(own?" is-own-story":"")} onSubmit={submit} onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
    <input key="stable-story-reply-input" value={draft} onChange={e=>setDraft(e.target.value)} onFocus={onFocus} onBlur={onBlur} placeholder={own?"Reply to story…":"Send message"} autoComplete="off" aria-label="Send message"/>
    {own?<><button type="button" className={"nd-story-like-button"+(liked?" is-liked":"")+(pop?" is-pop":"")} aria-label="Like story" aria-pressed={!!liked} onClick={toggleLike}><Icon name="heart" size={22}/></button><button type="submit" aria-label="Send story reply"><Icon name="send"/></button></>:hasDraft?
      <button type="submit" className="nd-story-send-message" aria-label="Send message"><Icon name="send" size={20}/></button>:
      <><button type="button" className={"nd-story-like-button"+(liked?" is-liked":"")+(pop?" is-pop":"")} aria-label="Like story" aria-pressed={!!liked} onClick={toggleLike}><Icon name="heart" size={22}/></button>
        <button type="button" className="nd-story-reply-action" aria-label={"Message "+recipientName} onClick={e=>{stop(e);onMessage();}}><Icon name="comment" size={27}/></button>
        <button type="button" className="nd-story-reply-action" aria-label="Share story" title={shareDisabled?"Sharing is disabled for close-friends stories":"Share story"} disabled={shareDisabled} onClick={e=>{stop(e);if(!shareDisabled)onShare();}}><Icon name="send" size={21}/></button></>}
  </form>;
}
function CommentSheet({ comments, initials, onAdd, onNotify, replyTag="" }) {
  return <>{replyTag?<div className="nd-comment-prompt-context"><small>Replying to prompt</small><b>{replyTag}</b></div>:null}<div className="nd-comment-items">{comments.map(c=><div className="nd-comment" key={c.id}><Avatar initials={c.initials} tone={c.tone} size="xs"/><div><strong>@{c.handle} <small>{c.time}</small>{c.pinned?<span className="nd-comment-pin">⌖</span>:null}{c.author?<em>Author</em>:null}</strong><p className="prose">{c.text}</p><div><button type="button" onClick={()=>onNotify("Reply selected.")}>Reply</button><button type="button" onClick={()=>onNotify("Translation shown in demo.")}>See translation</button></div>{c.replies?.[0]?<aside>↳ @{c.replies[0].handle}: {c.replies[0].text}</aside>:null}{c.replies?.length>1?<button className="nd-more-replies" onClick={()=>onNotify("More replies expanded.")}>View {c.replies.length-1} more replies</button>:null}</div><button type="button" onClick={()=>onNotify("Comment liked.")}>♡ {c.likes}</button></div>)}</div><CommentInput initials={initials} onNotify={onNotify} onSubmit={onAdd}/></>;
}
function ChatComposer({ value = "", focusAtEnd = false, canSend = false, menuOpen = false, onDraftChange = () => {}, onSubmit, onAttach, onMenuKeyDown }) {
  const inputRef=useRef(null);
  const recognitionRef=useRef(null);
  const [speechAvailable,setSpeechAvailable]=useState(false);
  useEffect(()=>{setSpeechAvailable(!!(window.SpeechRecognition||window.webkitSpeechRecognition));return()=>{try{recognitionRef.current?.stop();}catch{}};},[]);
  useEffect(()=>{
    if(!focusAtEnd||!value)return;
    const frame=window.requestAnimationFrame(()=>{const input=inputRef.current;if(!input)return;input.focus();const end=input.value.length;input.setSelectionRange(end,end);});
    return ()=>window.cancelAnimationFrame(frame);
  },[focusAtEnd]);
  function dictate(continuous=false){
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech)return;
    try{recognitionRef.current?.stop();}catch{}
    const recognition=new Speech(); recognition.lang=navigator.language||"en-US"; recognition.interimResults=false; recognition.continuous=continuous;
    recognition.onresult=event=>{const transcript=Array.from(event.results||[]).map(result=>result[0]?.transcript||"").join(" ").trim();if(transcript)onDraftChange((value?String(value).trimEnd()+" ":"")+transcript);};
    recognitionRef.current=recognition;
    try{recognition.start();}catch{}
  }
  function submit(event){event.preventDefault();const text=String(value||"").trim();if(!text&&!canSend)return;onSubmit(text);onDraftChange("");}
  return <form className="nd-chat-composer" onSubmit={submit}>
    <button type="button" className="nd-composer-icon nd-composer-attach icon-btn icon-btn--soft" onPointerDown={event=>event.preventDefault()} onClick={event=>onAttach?.({anchor:event.currentTarget,input:inputRef.current})} aria-label="Attach" aria-haspopup="menu" aria-expanded={!!menuOpen}><Icon name="plus" size={16}/></button>
    <input ref={inputRef} className="t-input" value={value} onChange={event=>onDraftChange(event.target.value)} onKeyDown={onMenuKeyDown} placeholder="Message…" autoComplete="off" aria-label="Message"/>
    {speechAvailable?<button type="button" className="nd-composer-icon nd-composer-mic icon-btn icon-btn--soft" onClick={()=>dictate(false)} aria-label="Dictate message" title="Dictate message"><Icon name="mic" size={16}/></button>:null}
    {String(value||"").trim()||canSend?<button type="submit" className="nd-composer-icon nd-send-message icon-btn icon-btn--solid" aria-label="Send message" disabled={!String(value||"").trim()&&!canSend}><Icon name="arrow-up" size={16}/></button>:speechAvailable?<button type="button" className="nd-composer-icon nd-send-message icon-btn icon-btn--solid" aria-label="Start hands-free dictation" title="Start hands-free dictation" onClick={()=>dictate(true)}><Icon name="audio-lines" size={16}/></button>:null}
  </form>;
}
function ProfileHeader({ handle, name, bio, location, initials, profilePhoto, coverPhoto, coverBlur = 16, own = false, verified = false, followers = "0", following = "0", posts = "0", isFollowing = false, onAccount, onMenu, onPhoto, onEdit, onShare, onCustomize, onFollow, onSayHi }) {
  const cover = coverPhoto || profilePhoto;
  return <section className="nd-profile-hero">
    <div className="nd-profile-cover">{cover?<img src={cover} alt="" onError={e=>{e.currentTarget.style.display="none";}} style={{filter:"blur("+coverBlur+"px)",transform:"scale(1.15)"}}/>:<div className="nd-profile-cover-fallback"/>}<div className="nd-profile-cover-overlay"/></div>
    <div className="nd-profile-mobile-layout">
      <div className="nd-profile-top">{own?<><button onClick={onAccount}>@{handle} ▾</button><div><button className="nd-profile-menu" onClick={()=>window.location.hash="#/create/media"} aria-label="Create post"><Icon name="plus" size={24}/></button><button className="nd-profile-menu" onClick={onMenu} aria-label="Profile menu"><Icon name="menu" size={25}/></button></div></>:<span>@{handle}</span>}</div>{own?<button className="nd-photo-camera nd-cover-camera-mobile" onClick={()=>onPhoto("cover","camera")} aria-label="Change cover photo">⌖</button>:null}
      <div className="nd-profile-avatar-wrap"><button type="button" className="nd-profile-avatar" onClick={()=>own&&onPhoto("profile","gallery")} aria-label="Choose profile photo">{profilePhoto?<img src={profilePhoto} alt={name+" profile photo"} onError={e=>{e.currentTarget.style.display="none";}}/>:<Avatar initials={initials} tone="sunset" size="xl"/>}</button>{own?<button className="nd-photo-camera nd-avatar-camera" onClick={()=>onPhoto("profile","gallery")} aria-label="Change profile photo">⌖</button>:null}</div>
      <h1>{name} {verified?<Verified/>:null}</h1>
      <p className="nd-profile-bio nd-profile-bio-compact prose">{String(bio||"").trim()||"Add a short bio"}</p>
      <div className="nd-profile-stats"><span><b>{posts}</b><small>Posts</small></span><span><b>{followers}</b><small>Followers</small></span><span><b>{following}</b><small>Following</small></span></div>
      <div className="nd-profile-buttons">{own?<><Button variant="accent" onClick={onEdit}>Edit profile</Button><Button variant="white" onClick={()=>window.location.hash="#/studio"}>Business Studio</Button></>:<><Button variant={isFollowing?"outline":"accent"} onClick={onFollow}>{isFollowing?"Following":"Follow"}</Button><Button variant="white" onClick={onSayHi}>Say hi</Button></>}</div>
    </div>
    <div className="nd-profile-desktop-layout">
      <div className="nd-profile-desktop-top">{own?<><button onClick={onAccount}>@{handle} ▾</button><button onClick={onMenu} aria-label="Profile menu"><Icon name="menu" size={26}/></button></>:<span>@{handle}</span>}</div>
      <div className="nd-profile-desktop-row">
        <div className="nd-profile-desktop-avatar">{profilePhoto?<img src={profilePhoto} alt={name+" profile photo"}/>:<Avatar initials={initials} tone="sunset" size="xl"/>}{own?<button className="nd-photo-camera" onClick={()=>onPhoto("profile","camera")}>⌖</button>:null}</div>
        <div className="nd-profile-desktop-details"><h1>{name} {verified?<Verified/>:null}</h1><b>@{handle}</b><p className="nd-profile-bio-compact prose">{String(bio||"").trim()||"Add a short bio"}</p></div>
        <div className="nd-profile-desktop-actions"><div className="nd-profile-stats"><span><b>{posts}</b><small>Posts</small></span><span><b>{followers}</b><small>Followers</small></span><span><b>{following}</b><small>Following</small></span></div><div className="nd-profile-buttons">{own?<><Button variant="accent" onClick={onEdit}>Edit profile</Button><Button variant="white" onClick={()=>window.location.hash="#/studio"}>Business Studio</Button></>:<><Button variant={isFollowing?"outline":"accent"} onClick={onFollow}>{isFollowing?"Following":"Follow"}</Button><Button variant="white" onClick={onSayHi}>Say hi</Button></>}</div></div>
      </div>
      {own?<button className="nd-photo-camera nd-cover-camera" onClick={()=>onPhoto("cover","camera")} aria-label="Change cover photo">⌖ Change cover</button>:null}
    </div>
  </section>;
}
function CropEditor({ crop, onChange, onSave, onCancel }) {
  const drag = useRef(null);
  const ratio = crop.kind==="profile" ? "1 / 1" : "16 / 10";
  return <div className="nd-crop-editor">
    <div className={"nd-crop-preview "+(crop.kind==="cover"?"is-cover":"is-avatar")} style={{aspectRatio:ratio,touchAction:"none"}} onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,ox:crop.x||0,oy:crop.y||0};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!drag.current)return;onChange({...crop,x:drag.current.ox+(e.clientX-drag.current.x),y:drag.current.oy+(e.clientY-drag.current.y)});}} onPointerUp={()=>{drag.current=null;}}>
      <img src={crop.src} alt="Crop preview" style={{transform:"translate("+crop.x+"px,"+crop.y+"px) scale("+crop.zoom+")",filter:crop.kind==="cover"?"blur("+crop.blur+"px)":"none"}}/>
    </div>
    <p>Drag to reposition. Use the slider to zoom and frame your photo.</p>
    <label>Zoom <input type="range" min="1" max="3" step=".01" value={crop.zoom} onChange={e=>onChange({...crop,zoom:Number(e.target.value)})}/></label>
    {crop.kind==="cover"?<label>Cover blur <input type="range" min="0" max="20" step="1" value={crop.blur} onChange={e=>onChange({...crop,blur:Number(e.target.value)})}/></label>:null}
    <div className="nd-inline-actions"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button onClick={onSave}>Save photo</Button></div>
  </div>;
}

function Icon({ name, size = 21, filled = false, className = "" }) {
  return renderIcon(name, { size, filled: filled || /(?:Fill|Active)$/.test(name), className });
}
function formatAttachmentBytes(value){
  const bytes=Math.max(0,Number(value)||0);
  if(bytes<1024)return bytes+" B";
  if(bytes<1024*1024)return (bytes/1024).toFixed(1)+" KB";
  return (bytes/(1024*1024)).toFixed(1)+" MB";
}
function formatAttachmentDuration(value){
  const seconds=Math.max(0,Math.floor(Number(value)||0));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}
function ChatAttachmentMedia({attachment}){
  const [urls,setUrls]=useState({src:"",poster:"",error:""});
  useEffect(()=>{
    let active=true;
    setUrls({src:"",poster:"",error:""});
    Promise.all([
      getChatAttachmentPreviewUrl(attachment.mediaId,3600),
      attachment.previewKey&&attachment.previewKey!==attachment.mediaId
        ?getChatAttachmentPreviewUrl(attachment.previewKey,3600)
        :Promise.resolve("")
    ]).then(([src,poster])=>{
      if(active)setUrls({src:src||"",poster:poster||"",error:""});
    }).catch(error=>{
      if(active)setUrls({src:"",poster:"",error:error?.message||"Attachment unavailable"});
    });
    return ()=>{active=false;};
  },[attachment.mediaId,attachment.previewKey,attachment.name]);
  if(attachment.kind==="image"){
    return urls.src
      ?<img src={urls.src} alt={attachment.name||"Attached image"} loading="lazy" style={attachment.width&&attachment.height?{aspectRatio:attachment.width+" / "+attachment.height}:undefined}/>
      :<span className="nd-message-media-loading" role="status">{urls.error||"Loading image…"}</span>;
  }
  return urls.src
    ?<><video src={urls.src} poster={urls.poster||undefined} controls playsInline preload="none" aria-label={"Play "+(attachment.name||"video")}/><span className="nd-message-video-duration">{formatAttachmentDuration(attachment.durationSec)}</span></>
    :<span className="nd-message-media-loading" role="status">{urls.error||"Loading video…"}</span>;
}
function AIReplyActions({ messageId, sourceText, writing = false, onRegenerate }) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [reading, setReading] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [shareAvailable, setShareAvailable] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const copyTimer = useRef(null);
  const messageKey = "nodemia.ai-feedback:" + String(messageId || "reply");
  useEffect(() => {
    try { setFeedback(window.localStorage.getItem(messageKey) || ""); } catch {}
    setSpeechAvailable(!!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function");
    setShareAvailable(typeof navigator.share === "function" || !!navigator.clipboard?.writeText || document.queryCommandSupported?.("copy") === true);
    return () => { window.clearTimeout(copyTimer.current); try { window.speechSynthesis?.cancel(); } catch {} };
  }, [messageKey]);
  async function copyReply() {
    try {
      const value=String(sourceText||"");
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const field=document.createElement("textarea");
        field.value=value; field.setAttribute("readonly",""); field.style.position="fixed"; field.style.opacity="0";
        document.body.appendChild(field); field.select();
        const ok=document.execCommand("copy"); field.remove();
        if(!ok)throw new Error("Clipboard unavailable");
      }
      setCopied(true); window.clearTimeout(copyTimer.current); copyTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch { setCopied(false); }
  }
  async function shareReply() {
    const value = String(sourceText || "");
    try { if (typeof navigator.share === "function") { await navigator.share({ title: "Nodemia AI reply", text: value }); return; } }
    catch (error) { if (error?.name === "AbortError") return; }
    await copyReply();
  }
  function toggleSpeech() {
    if (!speechAvailable) return;
    if (reading) { window.speechSynthesis.cancel(); setReading(false); return; }
    const utterance = new window.SpeechSynthesisUtterance(String(sourceText || ""));
    utterance.onend = () => setReading(false); utterance.onerror = () => setReading(false); setReading(true); window.speechSynthesis.speak(utterance);
  }
  function vote(value) {
    const next = feedback === value ? "" : value; setFeedback(next);
    try { if (next) window.localStorage.setItem(messageKey, next); else window.localStorage.removeItem(messageKey); } catch {}
  }
  async function regenerate() {
    if(!onRegenerate||regenerating)return;
    setRegenerating(true);
    try { await onRegenerate(); } finally { setRegenerating(false); }
  }
  if (writing) return null;
  return <div className="ai-reply-actions" role="group" aria-label="AI reply actions">
    <button type="button" className="icon-btn" aria-label={copied ? "Copied reply" : "Copy reply"} title={copied ? "Copied" : "Copy"} onClick={copyReply}><Icon name={copied ? "check" : "copy"} size={20}/></button>
    {shareAvailable ? <button type="button" className="icon-btn" aria-label="Share reply" title="Share (copies when native sharing is unavailable)" onClick={shareReply}><Icon name="share" size={20}/></button> : null}
    {speechAvailable ? <button type="button" className="icon-btn" aria-label={reading ? "Stop reading reply" : "Read reply aloud"} title={reading ? "Stop reading" : "Read aloud"} onClick={toggleSpeech}><Icon name={reading ? "square" : "volume-2"} size={20}/></button> : null}
    <button type="button" className="icon-btn" aria-label="Good reply" aria-pressed={feedback === "up"} title="Good reply" onClick={() => vote("up")}><Icon name="thumbs-up" size={20} filled={feedback === "up"}/></button>
    <button type="button" className="icon-btn" aria-label="Bad reply" aria-pressed={feedback === "down"} title="Bad reply" onClick={() => vote("down")}><Icon name="thumbs-down" size={20} filled={feedback === "down"}/></button>
    <button type="button" className="icon-btn" aria-label="Regenerate AI reply" title={onRegenerate?"Regenerate":"Regeneration unavailable: this build has no free-text reply provider"} disabled={!onRegenerate||regenerating} onClick={regenerate}><Icon name="refresh-cw" size={20}/></button>
  </div>;
}
function Avatar({ initials="ND", tone="forest", size="md", photo="" }) { return <span className={"nd-avatar nd-avatar-"+tone+" nd-avatar-"+size}>{photo?<img src={photo} alt="" loading="lazy"/>:initials}</span>; }
function Verified() { return <i className="nd-verified"><Icon name="check" size={10}/></i>; }
function Wordmark() { return <span className="nd-wordmark">nodemia<span>.</span></span>; }
function Button({ children, onClick, variant="primary", className="", disabled=false, type="button" }) { return <button type={type} disabled={disabled} onClick={onClick} className={"nd-btn t-btn nd-btn-"+variant+" "+className}>{children}</button>; }
function Chip({ children, active=false, onClick }) { return <button className={"nd-chip t-chip"+(active?" is-active":"")} onClick={onClick}>{children}</button>; }
function Toggle({ checked, onChange, label }) { return <button type="button" role="switch" aria-label={label||"Toggle"} aria-checked={checked} className={"nd-toggle"+(checked?" is-on":"")} onClick={()=>onChange(!checked)}><i/></button>; }
function Card({ children, className="" }) { return <section className={"nd-card "+className}>{children}</section>; }
function Title({ title, action, onAction }) { return <div className="nd-section-title"><h2 className={/^[A-Z][A-Z\s&]+$/.test(String(title||""))?"t-section":""}>{title}</h2>{action?<button className="t-btn" onClick={onAction}>{action}</button>:null}</div>; }
function Header({ title, subtitle, onBack, action, onAction, onMenu, onNew, onMore }) { const appbar=/^(Settings(?: and activity)?|Search|Notifications|Messages|Chats|Business Studio|AI Studio|Chat buttons|nodemia AI|AI sales agent)$/i.test(String(title||"")); const safeMenu=onMenu||(()=>{}); const leftAction=onBack||safeMenu; return <header className="nd-screen-header">{(onBack||appbar)?<button type="button" className="nd-back icon-btn icon-btn--soft" onClick={leftAction} aria-label={onBack?"Back":"Open menu"} title={onBack?"Back":"Menu"}><Icon name={onBack?"chevron-left":"align-left"} size={24}/></button>:null}<div><h1 className={appbar?"t-appbar":"t-title"}>{title}</h1>{subtitle?<p>{subtitle}</p>:null}</div>{appbar?<div className="icon-pill nd-header-icon-pill"><button type="button" className="icon-btn" aria-label="New message" title="New message" onClick={onNew||onAction||(()=>{})}><Icon name="square-pen" size={24}/></button><button type="button" className="icon-btn" aria-label="More options" title="More" onClick={onMore||safeMenu}><Icon name="ellipsis-vertical" size={24}/></button></div>:action?<button className="nd-header-action t-btn" onClick={onAction}>{action}</button>:null}</header>; }
function Field({ label, value, onChange, placeholder, type="text", multiline=false, hint }) {
  const [draft,setDraft]=useState(value==null?"":String(value));
  useEffect(()=>{setDraft(value==null?"":String(value));},[value]);
  useEffect(()=>{const current=value==null?"":String(value);if(draft===current)return;const timer=setTimeout(()=>onChange(draft),160);return()=>clearTimeout(timer);},[draft,value,onChange]);
  const inputProps={value:draft,onChange:e=>setDraft(e.target.value),onBlur:()=>onChange(draft),placeholder};
  return <label className="nd-field"><span>{label}</span>{multiline?<textarea rows={3} {...inputProps}/>:<input type={type} {...inputProps}/>}{hint?<small className="t-note">{hint}</small>:null}</label>;
}
function Callout({ children, warning=false }) { return <div className={"nd-callout"+(warning?" is-warning":"")}>{children}</div>; }
function Empty({ title, text, action, onAction }) { return <div className="nd-empty"><span>✦</span><strong>{title}</strong><p>{text}</p>{action?<Button onClick={onAction}>{action}</Button>:null}</div>; }
function Money({ value }) { return <>{Number(value||0).toLocaleString("en-US")} RWF</>; }

const homeVideoRegistry = new Map();
let activeHomeVideoRecord = null;

function syncHomeVideoPlayback() {
  if (typeof document !== "undefined" && document.hidden) {
    homeVideoRegistry.forEach(record => record.pause());
    activeHomeVideoRecord = null;
    return;
  }
  const candidates = Array.from(homeVideoRegistry.values())
    .filter(record => record.autoplayAllowed && record.ratio >= .6 && !record.userPaused)
    .sort((a,b) => b.ratio - a.ratio);
  let winner = candidates[0] || null;
  if (activeHomeVideoRecord && activeHomeVideoRecord.ratio >= .4 && !activeHomeVideoRecord.userPaused &&
      (!winner || activeHomeVideoRecord.ratio >= winner.ratio)) {
    winner = activeHomeVideoRecord;
  }
  if (!winner) {
    homeVideoRegistry.forEach(record => record.pause());
    activeHomeVideoRecord = null;
    return;
  }
  homeVideoRegistry.forEach(record => {
    if (record !== winner) record.pause();
  });
  activeHomeVideoRecord = winner;
  winner.play();
}

function HomeVideo({ url, poster, ratio, muted, onMutedChange, audio=null, onOpenInReels=()=>{}, onMediaDimensions=()=>{} }) {
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const recordRef = useRef(null);
  const mutedRef = useRef(muted);
  const hideTimerRef = useRef(null);
  const videoTapRef=useRef({lastAt:0,x:0,y:0,timer:null});
  const [autoplayAllowed, setAutoplayAllowed] = useState(true);
  const [manualPlaybackStarted, setManualPlaybackStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playBlocked, setPlayBlocked] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  if (!recordRef.current) recordRef.current = {ratio:0,userPaused:false,autoplayAllowed:true,video:null,play:null,pause:null};
  mutedRef.current = muted;

  const formatTime = value => {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2,"0");
  };
  const revealControls = () => {
    setControlsVisible(true);
    window.clearTimeout(hideTimerRef.current);
    if (playing && !seeking && !hasFocus) {
      hideTimerRef.current = window.setTimeout(() => {
        if (!seeking && !hasFocus) setControlsVisible(false);
      }, 3000);
    }
  };
  const playVideo = (manual = false) => {
    const record = recordRef.current;
    const video = videoRef.current;
    if (!video) return;
    if (manual) {
      setManualPlaybackStarted(true);
      record.userPaused = false;
      homeVideoRegistry.forEach(other => { if (other !== record) other.pause(); });
      activeHomeVideoRecord = record;
      video.muted = mutedRef.current;
      setControlsVisible(true);
    }
    const result = video.play();
    if (result && typeof result.then === "function") {
      result.then(() => {
        setPlaying(true);
        setPlayBlocked(false);
      }).catch(() => {
        setPlaying(false);
        setPlayBlocked(true);
        setControlsVisible(true);
      });
    }
  };
  const pauseVideo = (manual = false) => {
    const record = recordRef.current;
    if (manual) {
      record.userPaused = true;
      if (activeHomeVideoRecord === record) activeHomeVideoRecord = null;
    }
    videoRef.current?.pause();
    setPlaying(false);
    setControlsVisible(true);
    if (manual) syncHomeVideoPlayback();
  };
  const videoPointerDown=event=>{
    if(event.target.closest(".nd-home-video-controls,button,input,a"))return;
    videoTapRef.current.down={x:event.clientX,y:event.clientY};
  };
  const videoPointerUp=event=>{
    if(event.target.closest(".nd-home-video-controls,button,input,a"))return;
    const down=videoTapRef.current.down||{x:event.clientX,y:event.clientY};
    if(Math.hypot(event.clientX-down.x,event.clientY-down.y)>30)return;
    const now=Date.now(),previous=videoTapRef.current;
    if(previous.lastAt&&now-previous.lastAt<=300&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=30){
      window.clearTimeout(previous.timer);previous.lastAt=0;
      onOpenInReels(videoRef.current?.currentTime||0);return;
    }
    window.clearTimeout(previous.timer);
    previous.lastAt=now;previous.x=event.clientX;previous.y=event.clientY;
    previous.timer=window.setTimeout(()=>{videoTapRef.current.lastAt=0;revealControls();},250);
  };
  const togglePlayback = event => {
    event.stopPropagation();
    if (videoRef.current?.paused) playVideo(true);
    else pauseVideo(true);
    revealControls();
  };
  const toggleControls = () => {
    if (playing && controlsVisible && !seeking && !hasFocus) {
      window.clearTimeout(hideTimerRef.current);
      setControlsVisible(false);
    } else {
      revealControls();
    }
  };
  const scheduleHide = () => {
    window.clearTimeout(hideTimerRef.current);
    if (!playing || seeking || hasFocus) return;
    hideTimerRef.current = window.setTimeout(() => {
      if (!seeking && !hasFocus) setControlsVisible(false);
    }, 3000);
  };
  const toggleFullscreen = async event => {
    event.stopPropagation();
    const video = videoRef.current;
    const wrapper = wrapRef.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen?.();
      else if (wrapper?.requestFullscreen) await wrapper.requestFullscreen();
      else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    } catch(e) {
      if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    }
    revealControls();
  };

  useEffect(() => {
    const video = videoRef.current;
    const wrapper = wrapRef.current;
    if (!video || !wrapper) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = !!navigator.connection?.saveData;
    const allowed = !reduced && !saveData;
    setAutoplayAllowed(allowed);
    setControlsVisible(false);

    const record = recordRef.current;
    record.video = video;
    record.autoplayAllowed = allowed;
    record.play = () => {
      if (!record.autoplayAllowed || record.userPaused || !video.paused) return;
      video.muted = mutedRef.current;
      const result = video.play();
      if (result && typeof result.then === "function") {
        result.then(() => {
          setPlaying(true);
          setPlayBlocked(false);
        }).catch(() => {
          setPlaying(false);
          setPlayBlocked(true);
          setControlsVisible(true);
        });
      }
    };
    record.pause = () => {
      if (!video.paused) video.pause();
      setPlaying(false);
    };
    homeVideoRegistry.set(record, record);

    const root = wrapper.closest(".nd-app-viewport");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        record.ratio = entry.intersectionRatio;
        if (record.ratio < .4) record.userPaused = false;
      });
      syncHomeVideoPlayback();
    }, {root,threshold:[0,.4,.6,.8,1]});
    observer.observe(wrapper);
    const onVisibility = () => syncHomeVideoPlayback();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(hideTimerRef.current);
      homeVideoRegistry.delete(record);
      if (activeHomeVideoRecord === record) activeHomeVideoRecord = null;
      video.pause();
      syncHomeVideoPlayback();
    };
  }, [url]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = muted;
      if (audio) video.volume = Math.max(0,Math.min(1,Number(audio.volumeOriginal ?? 100)/100));
    }
    if (recordRef.current) recordRef.current.autoplayAllowed = autoplayAllowed;
  }, [muted,autoplayAllowed,audio?.volumeOriginal]);

  useEffect(() => {
    const video = videoRef.current;
    if (!audio || !playing || !video) return;
    return syncAudioWithVideo(video,audio,muted);
  }, [url,audio?.id,audio?.startSec,audio?.clipSec,audio?.volumeAdded,muted,playing]);

  useEffect(() => {
    scheduleHide();
    return () => window.clearTimeout(hideTimerRef.current);
  }, [playing,controlsVisible,seeking,hasFocus]);

  return <div ref={wrapRef} className={"nd-home-video-wrap"+(controlsVisible?" controls-visible":"")+(playBlocked?" is-play-blocked":"")+(!autoplayAllowed&&!manualPlaybackStarted?" is-autoplay-disabled":"")} style={{aspectRatio:ratio||"4 / 5",touchAction:"manipulation"}}
    onPointerDown={videoPointerDown} onPointerUp={videoPointerUp}
    onFocusCapture={()=>{setHasFocus(true);revealControls();}}
    onBlurCapture={()=>window.setTimeout(()=>{const focused=!!wrapRef.current?.contains(document.activeElement);setHasFocus(focused);if(!focused)scheduleHide();},0)}>
    <video ref={videoRef} className="nd-home-video" src={url} poster={poster||undefined} muted={muted} loop playsInline preload="metadata"
      onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
      onLoadedMetadata={e=>{setDuration(e.currentTarget.duration||0);onMediaDimensions(e.currentTarget.videoWidth,e.currentTarget.videoHeight);}}
      onTimeUpdate={e=>{setCurrentTime(e.currentTarget.currentTime||0);setDuration(e.currentTarget.duration||0);}}
      onError={()=>{setPlayBlocked(true);setControlsVisible(true);}}/>
    <div className={"nd-home-video-controls"+(controlsVisible||!autoplayAllowed||playBlocked?" is-visible":"")} onClick={e=>e.stopPropagation()}>
      <button type="button" className="nd-home-video-center" aria-label={playing?"Pause video":"Play video"} onClick={togglePlayback}>
        <Icon name={playing?"pause":"play"} size={28}/>
      </button>
      <div className="nd-home-video-bottom">
        <span className="nd-home-video-time">{formatTime(currentTime)}</span>
        <input type="range" className="nd-home-video-seek" aria-label="Seek video" min="0" max={duration||0} step="0.1" value={Math.min(currentTime,duration||0)}
          onPointerDown={()=>{setSeeking(true);revealControls();}} onPointerUp={()=>{setSeeking(false);scheduleHide();}}
          onTouchStart={()=>{setSeeking(true);revealControls();}} onTouchEnd={()=>{setSeeking(false);scheduleHide();}}
          onChange={e=>{const time=Number(e.target.value);setCurrentTime(time);if(videoRef.current)videoRef.current.currentTime=time;}}/>
        <span className="nd-home-video-time">{formatTime(duration)}</span>
        <button type="button" className="nd-home-video-control" aria-label={muted?"Unmute video":"Mute video"} onClick={e=>{e.stopPropagation();const next=!muted;setSharedAudioMuted(next);onMutedChange(next);revealControls();}}><Icon name={muted?"volumeMute":"volume"} size={19}/></button>
        <button type="button" className="nd-home-video-control" aria-label="Toggle fullscreen" onClick={toggleFullscreen}><Icon name="fullscreen" size={19}/></button>
      </div>
    </div>
  </div>;
}

function AudioImagePlayer({ audio, muted=true, onMutedChange=()=>{}, candidateId="" }) {
  const rootRef=useRef(null);
  useEffect(()=>{
    const node=rootRef.current;
    if(!node||!audio)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)updateVisibleAudioCandidate(candidateId,audio,muted,entry.intersectionRatio);
    },{root:node.closest(".nd-app-viewport")||null,threshold:[0,.2,.4,.6,.8,1]});
    observer.observe(node);
    return()=>{observer.disconnect();removeVisibleAudioCandidate(candidateId);};
  },[candidateId,audio?.id,audio?.startSec,audio?.clipSec,audio?.volumeAdded,muted]);
  return <div ref={rootRef} className="nd-audio-image-toggle">
    <button type="button" aria-label={muted?"Unmute audio":"Mute audio"} onClick={event=>{event.stopPropagation();const next=!muted;setSharedAudioMuted(next);onMutedChange(next);}}>
      <Icon name={muted?"volumeMute":"volume"} size={18}/>
    </button>
  </div>;
}

function StoryVideoAudioBridge({ videoRef, audio, muted=true, active=true }) {
  useEffect(()=>{
    const video=videoRef?.current;
    if(!active||!audio||!video)return;
    video.volume=Math.max(0,Math.min(1,Number(audio.volumeOriginal??100)/100));
    return syncAudioWithVideo(video,audio,muted);
  },[videoRef,audio?.id,audio?.startSec,audio?.clipSec,audio?.volumeAdded,audio?.volumeOriginal,muted,active]);
  return null;
}

function Media({ post, mediaItems = [], videoMuted = true, onVideoMute = () => {}, onOpenReels=()=>{}, onMediaDimensions=()=>{} }) {
  const slides=Array.isArray(post.mediaItems)?post.mediaItems:Array.isArray(post.media)?post.media:[];
  const [activeIndex,setActiveIndex]=useState(0);
  useEffect(()=>{setActiveIndex(0);},[post.id,slides.length]);
  const slide=slides[activeIndex]||null;
  const slideRef=String(slide?.mediaId||slide?.id||"");
  const storedMedia=slideRef?mediaItems.find(item=>String(item.id)===slideRef||String(item.mediaId)===slideRef):null;
  const audioRef=String(post.audio?.mediaRef||post.audio?.id||"");
  const storedAudio=audioRef?mediaItems.find(item=>String(item.id)===audioRef||String(item.mediaId)===audioRef):null;
  const audio=storedAudio?.audioTakedown?{...post.audio,audioTakedown:true,takedown:true}:post.audio;
  const url=slide?.url||slide?.mediaUrl||slide?.imageUrl||storedMedia?.url||post.mediaUrl||post.videoUrl||post.imageUrl||"";
  const isVideo=String(slide?.type||storedMedia?.type||post.mediaType||"").startsWith("video")||!!slide?.videoUrl||(!slide&&!!post.videoUrl);
  const width=Number(slide?.width||slide?.mediaWidth||storedMedia?.width||post.mediaWidth||post.width||0);
  const height=Number(slide?.height||slide?.mediaHeight||storedMedia?.height||post.mediaHeight||post.height||0);
  const ratio=width>0&&height>0?width+" / "+height:undefined;
  const numericRatio=width>0&&height>0?width/height:0;
  const frameRatio=numericRatio?Math.min(2,Math.max(9/16,numericRatio)):0;
  const isCover=!!numericRatio&&Math.abs(numericRatio-frameRatio)/Math.max(numericRatio,frameRatio)<=.01;
  const style=ratio?{"--nd-media-aspect":ratio}:isVideo?{"--nd-media-aspect":"4 / 5"}:undefined;
  if(url){
    const uploaded=<div className={"nd-media nd-media-uploaded"+(isVideo?" is-video":"")+(isCover?" is-media-cover":"")} style={style}>
      {isVideo?<HomeVideo url={url} poster={slide?.thumb||slide?.poster||storedMedia?.thumb||post.mediaThumb||post.imageUrl||undefined} ratio={ratio||"4 / 5"} muted={videoMuted} onMutedChange={onVideoMute} audio={audio||null} onOpenInReels={time=>onOpenReels(post,time)} onMediaDimensions={(w,h)=>onMediaDimensions(w,h,activeIndex)}/>:<><img src={url} alt={post.title||post.headline||"Post media"} width={width||undefined} height={height||undefined} loading="lazy" onLoad={event=>onMediaDimensions(event.currentTarget.naturalWidth,event.currentTarget.naturalHeight,activeIndex)}/>{audio?<AudioImagePlayer audio={audio} muted={videoMuted} onMutedChange={onVideoMute} candidateId={"post-"+String(post.id)+"-"+activeIndex}/>:null}</>}
    </div>;
    return slides.length>1?<div className="nd-post-media-carousel" aria-label={"Post media, "+slides.length+" items"}>
      {uploaded}
      <button type="button" className="nd-post-carousel-arrow is-previous" aria-label="Previous media" disabled={activeIndex===0} onClick={event=>{event.stopPropagation();setActiveIndex(index=>Math.max(0,index-1));}}><Icon name="chevron-left" size={22}/></button>
      <button type="button" className="nd-post-carousel-arrow is-next" aria-label="Next media" disabled={activeIndex===slides.length-1} onClick={event=>{event.stopPropagation();setActiveIndex(index=>Math.min(slides.length-1,index+1));}}><Icon name="chevron-right" size={22}/></button>
      <span className="nd-post-carousel-count" aria-live="polite">{activeIndex+1} / {slides.length}</span>
      <div className="nd-post-carousel-dots" aria-label="Choose media">{slides.map((item,index)=><button type="button" key={item.id||index} aria-label={"Show media "+(index+1)} aria-current={activeIndex===index?"true":undefined} className={activeIndex===index?"is-active":""} onClick={event=>{event.stopPropagation();setActiveIndex(index);}}/>)}</div>
    </div>:uploaded;
  }
  const m=post.media;
  if(m==="match") return <div className="nd-media nd-media-match"><span>LIVE MATCHDAY</span><strong>{post.headline}</strong></div>;
  if(m==="product") return <div className="nd-media nd-media-product"><div className="nd-lamp-art"><i/><b/></div><span>{post.account||post.title||"Product"}</span></div>;
  if(m==="hotel") return <div className="nd-media nd-media-hotel"><small>{post.location||post.category||post.account}</small><strong>{post.title||post.headline||post.caption}</strong></div>;
  if(m==="music") return <div className="nd-media nd-media-music"><b>▶</b><strong>{post.title}</strong><div className="nd-wave">{Array.from({length:25},(_,i)=><i key={i} style={{height:(8+(i*11)%24)+"px"}}/>)}</div></div>;
  if(m==="event") return <div className="nd-media nd-media-event"><small>{post.eventDate||post.venue||post.location||post.category}</small><strong>{post.title||post.headline||post.caption}</strong><span>{post.venue||post.location||""}</span></div>;
  if(m==="service") return <div className="nd-media nd-media-service"><strong>{post.title||post.headline||post.caption}</strong></div>;
  if(m==="education") return <div className="nd-media nd-media-education"><small>{post.category||post.account}</small><strong>{post.title||post.headline||post.caption}</strong></div>;
  return null;
}
function CaptionText({value=""}){
  const parts=String(value||"").split(/(#[\\p{L}\\p{N}_]+|@[a-zA-Z0-9_.]+)/gu);
  return <>{parts.map((part,index)=>{
    if(part.startsWith("#"))return <a key={index} className="nd-caption-hashtag" href={"#/hashtag/"+encodeURIComponent(part.slice(1))}>{part}</a>;
    if(part.startsWith("@"))return <a key={index} className="nd-caption-mention" href={"#/u/"+encodeURIComponent(part.slice(1))}>{part}</a>;
    return <span key={index}>{part}</span>;
  })}</>;
}

function stripPostOverlayCopy(value,title,price,unit){
  const text=String(value||"").trim();
  if(!text)return "";
  const normalise=value=>String(value||"").normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu," ").toLowerCase().trim();
  const rawPrice=String(price||"").trim();
  const groupedPrice=Number(price)>0?Number(price).toLocaleString("en-US"):rawPrice;
  const formattedPrice=Number(price)>0?groupedPrice+" RWF":rawPrice;
  const candidates=[
    title,rawPrice,groupedPrice,formattedPrice,
    [title,rawPrice].filter(Boolean).join(" "),
    [title,rawPrice,unit].filter(Boolean).join(" "),
    [title,rawPrice].filter(Boolean).join(" · "),
    [title,rawPrice].filter(Boolean).join(" | "),
    [title,groupedPrice].filter(Boolean).join(" "),
    [title,formattedPrice].filter(Boolean).join(" "),
    [title,formattedPrice,unit].filter(Boolean).join(" "),
    [title,formattedPrice].filter(Boolean).join(" · "),
    [title,formattedPrice].filter(Boolean).join(" | ")
  ].map(normalise).filter(Boolean);
  const segments=text.split(/\r?\n+|(?<=\s)[|•·—–](?=\s)/g).map(segment=>segment.trim()).filter(Boolean);
  return segments.filter(segment=>!candidates.includes(normalise(segment))).join(" · ").trim();
}
function PostCard({ post, mediaItems = [], liked, saved = false, following = {}, onLike, onToggleSaved = () => {}, onComments, onShare, onMenu, onAction, onAsk, onVote, onOpenReels, videoMuted, onVideoMute, viewerId="viewer", isOwnPost:checkOwnPost, onMediaDimensions=()=>{} }) {
  const firstMedia=Array.isArray(post.mediaItems)?post.mediaItems[0]:Array.isArray(post.media)?post.media[0]:null;
  const hasMediaSurface=!!(firstMedia?.url||firstMedia?.mediaUrl||firstMedia?.imageUrl||post.mediaUrl||post.videoUrl||post.imageUrl);
  const hasPrice=post.price!==undefined&&post.price!==null&&Number(post.price)>0;
  const [captionExpanded,setCaptionExpanded]=useState(false);
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [relativeNow,setRelativeNow]=useState(0);
  useEffect(()=>{const refresh=()=>setRelativeNow(Date.now());refresh();const timer=window.setInterval(refresh,60000);return()=>window.clearInterval(timer);},[]);
  const parseCount=value=>{
    if(typeof value==="number")return value;
    const match=String(value||"0").replace(/,/g,"").trim().match(/^([\d.]+)\s*([KMB])?$/i);
    if(!match)return 0;
    const multiplier=({K:1e3,M:1e6,B:1e9})[String(match[2]||"").toUpperCase()]||1;
    return Number(match[1])*multiplier;
  };
  const likeCount=parseCount(post.likes)+(liked?1:0);
  const commentCount=parseCount(post.comments);
  const relativeTime=formatPostRelativeTime(post.createdAt,relativeNow)||post.relativeTime||"2h";
  const isOwn=!!post.own||!!checkOwnPost?.(post)||String(post.accountId||post.creatorId||post.ownerId||"")===String(viewerId);
  const isFollowing=!!following[resolveFollowId(post.account)];
  const rawRatio=Number(post.mediaWidth||post.width||firstMedia?.width||firstMedia?.mediaWidth)/Number(post.mediaHeight||post.height||firstMedia?.height||firstMedia?.mediaHeight);
  const mediaRatio=Number.isFinite(rawRatio)&&rawRatio>0?Math.min(2,Math.max(9/16,rawRatio)):(post.type==="product"&&!hasMediaSurface?1:4/5);
  const formatCount=value=>Math.max(0,Number(value)||0).toLocaleString("en-US");
  const title=String(post.title||post.headline||"").trim();
  const subtitle=String(post.subtitle||(post.type==="music"?(post.description||post.detail||""):"")).trim();
  const unit=post.priceUnit||post.unit||(post.type==="hotel"?"/ night":post.type==="product"?"/ unit":"");
  const caption=stripPostOverlayCopy(post.caption,title,post.price,unit);
  const description=stripPostOverlayCopy(post.description,title,post.price,unit);
  const detailDescription=stripPostOverlayCopy(post.detail,title,post.price,unit);
  const hasRating=post.rating!==undefined&&post.rating!==null&&Number.isFinite(Number(post.rating))&&Number(post.rating)>0;
  const reviewCount=post.reviewCount||post.reviewsCount||post.ratingCount;
  const detailLocation=post.location||post.venue||String(post.detail||"").split("·").slice(1).join("·").trim();
  const detailChips=[
    ...(Array.isArray(post.amenities)?post.amenities:[]),
    ...(Array.isArray(post.features)?post.features:[]),
    ...(post.stock!==undefined&&post.stock!==null?[String(post.stock)+" in stock"]:[]),
    ...(post.category?[post.category]:[]),
    ...(detailLocation?[detailLocation]:[])
  ].map(value=>String(value||"").trim()).filter(Boolean).filter((value,index,all)=>all.indexOf(value)===index);
  const specs=String(post.specs||post.specification||"").trim();
  const hasDetails=!!(post.subtitle||description||detailDescription||specs||hasRating||detailLocation||(Array.isArray(post.amenities)&&post.amenities.length)||(Array.isArray(post.features)&&post.features.length)||(post.stock!==undefined&&post.stock!==null));
  const detailsId="nd-post-details-"+String(post.id||"post").replace(/[^a-zA-Z0-9_-]/g,"-");
  const primaryByType={
    product:["order","Order"],hotel:["book","Book"],event:["register","Register"],
    service:["quote","Get quote"],education:["enrol","Enrol"]
  };
  const primary=primaryByType[post.type]||null;
  const links=(Array.isArray(post.links)?post.links:Array.isArray(post.linkButtons)?post.linkButtons:[]).slice(0,5);
  const linkType=value=>{
    const label=String(value.type||value.label||value.title||"link").toLowerCase();
    if(label.includes("spotify"))return "spotify";
    if(label.includes("youtube music"))return "youtubeMusic";
    if(label.includes("apple music"))return "appleMusic";
    if(label.includes("soundcloud"))return "soundcloud";
    if(label.includes("youtube"))return "youtube";
    if(label.includes("whatsapp"))return "whatsapp";
    if(label.includes("call")||label.includes("phone"))return "call";
    if(label.includes("direction"))return "directions";
    if(label.includes("website"))return "website";
    return "link";
  };
  const actionClick=(type,label)=>{
    if(type==="chat")return onAsk?.(post);
    if(type==="details"){setDetailsOpen(value=>!value);return;}
    if(type==="listen"){
      if(post.song?.url&&isSafeUrl(post.song.url,"https:"))return window.open(post.song.url,"_blank","noopener,noreferrer");
      return onAction?.(post,"Listen");
    }
    const action=({order:"Order",book:"Book",register:"Register",quote:"Get quote",enrol:"Enrol"})[type]||label;
    return onAction?.(post,action);
  };
  const [pollVote,setPollVote]=useState(()=>post.poll?.votes?.[viewerId]??null);
  const [pollClock,setPollClock]=useState(0);
  const pollEnded=!!(post.poll?.endsAt&&Date.now()>=Number(post.poll.endsAt));
  useEffect(()=>{if(!post.poll?.endsAt)return;const timer=window.setInterval(()=>setPollClock(Date.now()),10000);return()=>window.clearInterval(timer);},[post.poll?.endsAt]);
  const pollVotes=post.poll?.votes||{};
  const pollCounts=(post.poll?.options||[]).map((option,index)=>Object.values(pollVotes).filter(value=>Number(value)===index).length);
  const pollTotal=pollCounts.reduce((sum,value)=>sum+value,0);
  const vote=index=>{if(pollVote!==null||pollEnded)return;setPollVote(index);onVote?.(post,index);};
  const onFollow=()=>onAction?.(post,isFollowing?"Unfollow":"Follow");
  const mediaHasOverlay=!!title;
  const showHeader=!hasPrice||hasMediaSurface;
  const showTopScrim=showHeader||hasPrice;
  return <article className="nd-post-card" data-post-id={post.id}>
    <div className={"nd-post-media-stage"+(hasMediaSurface?" has-media":" is-text-only")} style={{"--post-media-ratio":String(mediaRatio),aspectRatio:String(mediaRatio)}}>
      <Media post={post} mediaItems={mediaItems} videoMuted={videoMuted} onVideoMute={onVideoMute} onOpenReels={onOpenReels} onMediaDimensions={(width,height,index)=>onMediaDimensions(post,width,height,index)}/>
      {showTopScrim?<div className="nd-post-scrim-top" aria-hidden="true"/>:null}
      {mediaHasOverlay?<div className="nd-post-scrim-bottom" aria-hidden="true"/>:null}
      {showHeader?<header className="nd-post-head nd-post-head-overlay">
        <Avatar initials={post.initials} tone={post.tone} photo={post.creatorAvatar||post.avatar||post.profilePhoto} size="post"/>
        <div className="nd-post-who">
          <strong><a href={"#/u/"+encodeURIComponent(post.handle||post.accountId||post.account||"")} aria-label={"Open "+post.account+" profile"}>{post.account}</a>{post.verified?<Verified/>:null}{relativeTime?<time> · {relativeTime}</time>:null}</strong>
          {!isOwn?<button type="button" className={"nd-post-follow-pill"+(isFollowing?" is-following":"")} aria-label={(isFollowing?"Unfollow ":"Follow ")+post.account} aria-pressed={isFollowing} onClick={onFollow}>{isFollowing?"Following":"Follow"}</button>:null}
        </div>
        <button type="button" className="nd-post-media-dots" onClick={event=>onMenu(post,event.currentTarget.closest(".nd-post-card"))} aria-label="More post options"><span className="nd-post-media-menu-mark" aria-hidden="true"><i/><i/></span></button>
      </header>:null}
      {hasPrice&&!hasMediaSurface?<button type="button" className="nd-post-media-dots nd-post-media-dots-business" onClick={event=>onMenu(post,event.currentTarget.closest(".nd-post-card"))} aria-label="More post options"><span className="nd-post-media-menu-mark" aria-hidden="true"><i/><i/></span></button>:null}
      {mediaHasOverlay?<div className="nd-post-media-detail" aria-label="Post title and price">
        <strong>{title}</strong>
        {hasPrice?<div className="nd-post-media-price"><b><Money value={post.price}/></b>{unit?<span>{unit}</span>:null}</div>:subtitle?<span>{subtitle}</span>:null}
      </div>:null}
    </div>
    <div className="nd-post-actions nd-post-action-rows">
      <div className="nd-post-social-actions">
        <button className={liked?"is-liked":""} onClick={()=>onLike(post.id)} aria-label={"Like post, "+formatCount(likeCount)+" likes"} aria-pressed={!!liked}><Icon name="heart" size={22} filled={liked}/>{(post.postOptions?.hideLikes||post.postOptions?.hideLikeCount||post.hideLikes||post.showLikeCount===false)?null:<span className="t-count">{formatCount(likeCount)}</span>}</button>
        {(post.postOptions?.commentsOn===false||post.postOptions?.commentsEnabled===false||post.commentsEnabled===false||post.commentsOff===true)?null:<button onClick={()=>onComments(post)} aria-label={"Comments, "+formatCount(commentCount)}><Icon name="comment" size={21}/><span className="t-count">{formatCount(commentCount)}</span></button>}
        <button onClick={()=>onShare(post)} aria-label="Share post"><Icon name="share" size={21}/></button>
      </div>
      <div className="nd-post-category-actions" aria-label="Post actions">
        {!hasPrice&&post.type==="music"?<ActionIcon type="listen" label={"Listen to "+(post.song?.title||title||"song")} onClick={()=>actionClick("listen","Listen")}/>:null}
        {hasDetails?<button type="button" className="nd-post-action-text is-details-action" aria-expanded={detailsOpen} aria-controls={detailsId} onClick={()=>setDetailsOpen(value=>!value)}>{detailsOpen?"Hide details":"Details"}</button>:null}
        {hasPrice&&primary?<ActionIcon type={primary[0]} label={primary[1]} textOnly onClick={()=>actionClick(primary[0],primary[1])}/>:null}
        {hasPrice?<ActionIcon type="chat" label={"Chat with "+post.account} onClick={()=>onAsk?.(post)}/>:null}
      </div>
    </div>
    {post.audio?<a className="nd-post-audio-label" href={"#/audio/"+encodeURIComponent(post.audio.id||post.audio.mediaRef||"")}><Icon name="audio-lines" size={14}/><span>{post.audio.title||"Original audio"} · {post.audio.artist||"Original audio"}</span></a>:null}
    {caption?<p className={"nd-post-caption prose"+(captionExpanded?" is-expanded":"")}><strong>{hasPrice?<a href={"#/u/"+encodeURIComponent(post.handle||post.accountId||post.account||"")}>{post.account}</a>:post.account}</strong> <CaptionText value={caption}/></p>:null}
    {caption.length>120?<button type="button" className="nd-post-caption-more" aria-expanded={captionExpanded} onClick={()=>setCaptionExpanded(value=>!value)}>{captionExpanded?"less":"more"}</button>:null}
    {links.length?<div className="nd-post-link-actions" aria-label="Post links">{links.map((link,index)=>{
      const type=linkType(link),href=String(link.url||link.href||"");
      return <ActionIcon key={link.id||"link-"+index} type={type} label={String(link.label||link.title||link.type||"Open link")} href={isSafeUrl(href,"https:")?href:undefined} disabled={!isSafeUrl(href,"https:")}/>;
    })}</div>:null}
    {hasDetails?<section className={"nd-post-details"+(detailsOpen?" is-open":"")} id={detailsId} aria-labelledby={detailsId+"-heading"} aria-hidden={!detailsOpen}>
      <h3 id={detailsId+"-heading"} className="nd-visually-hidden">{title||"Post details"}</h3>
      <div className="nd-post-details-clip"><div className="nd-post-details-inner">
        {(hasRating||specs)?<div className="nd-post-details-meta">
          {hasRating?<div><strong>★ {Number(post.rating).toFixed(1)}</strong>{Number(reviewCount)>0?<span>· {formatCount(reviewCount)} reviews</span>:null}</div>:null}
          {specs?<span>{specs}</span>:null}
        </div>:null}
        {detailChips.length?<div className="nd-post-detail-chips">{detailChips.map((chip,index)=><span key={chip+"-"+index}>{chip}</span>)}</div>:null}
        {post.subtitle?<p>{post.subtitle}</p>:null}{description?<p>{description}</p>:detailDescription&&!detailLocation?<p>{detailDescription}</p>:null}
      </div></div>
    </section>:null}
    {post.tags?.length?<div className="nd-post-tags">{post.tags.map(tag=><a key={tag.handle||tag} href={"#/u/"+encodeURIComponent(tag.handle||tag)}>@{tag.handle||tag}</a>)}</div>:null}
    {post.location&&!hasPrice?<a className="nd-post-location" href={"#/place/"+encodeURIComponent(post.location)}><Icon name="info" size={14}/>{post.location}</a>:null}
    {post.aiAssisted?<span className="nd-ai-generated-chip">AI-generated</span>:null}
    {post.prompt?.text?<div className="nd-post-prompt"><b>{post.prompt.text}</b><button type="button" onClick={()=>onComments(post)}>Reply</button></div>:null}
    {post.poll?.question?<div className="nd-post-poll"><strong>{post.poll.question}</strong>{pollEnded?<small>Ended</small>:null}{(post.poll.options||[]).map((option,index)=><button key={index} type="button" className={pollVote===index?"is-selected":""} disabled={pollEnded||pollVote!==null} onClick={()=>vote(index)}><span>{option}</span>{pollVote!==null||pollEnded?<i style={{width:(pollTotal?pollCounts[index]/pollTotal*100:0)+"%"}}/>:null}{pollVote!==null||pollEnded?<b>{pollTotal?Math.round(pollCounts[index]/pollTotal*100):0}%</b>:null}</button>)}{pollVote!==null?<small>{pollTotal} votes</small>:null}</div>:null}
  </article>;
}

function PostOptionsList({post,isOwner=false,isSaved=false,following=false,downloadDisabled=false,downloadReason="",onSelect=()=>{}}) {
  const isVideo=!!post?.isReel||String(post?.mediaType||"").startsWith("video/")||!!post?.videoUrl||(post?.mediaItems||[]).some(item=>String(item.type||"").startsWith("video/"));
  const customLinks=Array.isArray(post?.links)?post.links:Array.isArray(post?.linkButtons)?post.linkButtons:[];
  const items=[
    {label:"Why am I seeing this?",value:"why"},
    {label:"Show more like this",value:"more"},
    {label:"Show less",value:"less"},
    {label:"Mute topic",value:"mute"},
    {label:isVideo?(isSaved?"Unsave reel":"Save reel"):(isSaved?"Unsave":"Save"),value:"save"},
    {label:"Download",value:"download",disabled:downloadDisabled,reason:downloadReason},
    {label:isVideo?"Share reel":"Share to…",value:"share"},
    {label:isVideo?"Copy reel link":"Copy link",value:"copy"},
    {label:following?"Unfollow":"Follow",value:"follow"},
    ...customLinks.map((link,index)=>({label:"Open "+String(link.label||link.title||link.type||"link"),value:"open-link:"+index})),
    ...(isVideo?[{label:"Open in Reels",value:"reels"}]:[]),
    {label:isVideo?"Report reel":"Report",value:"report",danger:true}
  ];
  const ownerItems=isOwner?[
    {label:"Edit",value:"edit"},
    {label:"Hide like count",value:"hide-likes"},
    {label:"Turn off comments",value:"turn-off-comments"},
    {label:"Pin to profile",value:"pin"},
    {label:"Archive",value:"archive"},
    {label:"Delete",value:"delete",danger:true}
  ]:[];
  return <div className="nd-post-options-list" role="list">
    {items.map(item=><button type="button" key={item.value} disabled={!!item.disabled} className={item.danger?"is-danger":""} title={item.reason||undefined} onClick={()=>onSelect(item.value)}><span>{item.label}</span>{item.reason?<small>{item.reason}</small>:null}</button>)}
    {ownerItems.length?<><div className="nd-post-options-divider">Owner options</div>{ownerItems.map(item=><button type="button" key={item.value} className={item.danger?"is-danger":""} onClick={()=>onSelect(item.value)}>{item.label}</button>)}</>:null}
  </div>;
}

function AnchoredMenuOverlay({menu,onClose}) {
  const [rect,setRect]=useState(null);
  useEffect(()=>{
    const update=()=>{
      const anchor=menu?.anchor;
      if(!anchor?.isConnected){onClose();return;}
      const box=anchor.getBoundingClientRect();
      const width=Math.max(240,Math.min(420,box.width,window.innerWidth-24));
      const height=Math.max(220,Math.min(box.height,window.innerHeight-32));
      const left=Math.max(12,Math.min(window.innerWidth-width-12,box.left+(box.width-width)/2));
      const top=Math.max(16,Math.min(window.innerHeight-height-16,box.top));
      setRect({left,top,width,height});
    };
    update();
    window.addEventListener("resize",update);
    window.addEventListener("scroll",update,true);
    return()=>{window.removeEventListener("resize",update);window.removeEventListener("scroll",update,true);};
  },[menu?.anchor,onClose]);
  if(!rect)return null;
  return <div className="nd-anchored-menu-backdrop" onMouseDown={onClose} onTouchStart={onClose}>
    <section className="nd-anchored-menu-spotlight" role="dialog" aria-modal="true" aria-labelledby="nd-anchored-menu-title" data-post-id={menu.postId} style={{left:rect.left,top:rect.top,width:rect.width,height:rect.height,boxShadow:"0 0 0 100vmax rgba(0,0,0,.36)"}} onMouseDown={event=>event.stopPropagation()} onTouchStart={event=>event.stopPropagation()}>
      <header><strong id="nd-anchored-menu-title">{menu.title||"Post options"}</strong><button type="button" aria-label="Close post options" onClick={onClose}><Icon name="close" size={20}/></button></header>
      <div className="nd-anchored-menu-body">{menu.render?.()}</div>
    </section>
  </div>;
}

function DevTypographyPage() {
  const sample = [
    "Paragraph text with **bold lead-ins**, *italic emphasis*, and `inline code`.",
    "",
    "- Bullet item one",
    "- Bullet item two",
    "",
    "1. Numbered item one",
    "2. Numbered item two",
    "",
    "```js",
    "const wrapped = \"A deliberately long code sample that should wrap instead of forcing horizontal scrolling.\";",
    "console.log(wrapped);",
    "```",
    "",
    "[Secure link](https://example.com)",
    "",
    "> A short blockquote to verify the long-form rhythm."
  ].join("\n");
  return <main className="nd-type-dev-page">
    {["light", "dark"].map(theme => <section className="nd-type-demo" data-demo-theme={theme} key={theme}>
      <h1 className="t-appbar">Typography preview · {theme}</h1>
      <div className="t-title">Page title / Customize with AI</div>
      <div className="t-section">Group label</div>
      <div className="t-row">Settings row label <span className="t-value">Right-hand value</span></div>
      <div className="t-note">AI handled · Human handoff available</div>
      <div className="t-btn">Primary button text</div>
      <div className="t-chip">Chip label</div>
      <div className="t-meta">2m · Timestamp</div>
      <div className="t-count">1,204</div>
      <input className="t-input" placeholder="Composer input at 16px or larger" aria-label="Typography composer sample"/>
      <RichText source={sample}/>
    </section>)}
  </main>;
}
export default function SocialExperience({ user, supabase, onSignOut, busy }) {
  const DESKTOP_MODE = typeof document !== "undefined" && document.documentElement.dataset.shell === "desktop";
  const storageAccountId = String(user?.id || user?.email || "guest");
  const [remoteFlags, setRemoteFlags] = useState(DEFAULT_FLAGS);
  const FLAGS = { ...DEFAULT_FLAGS, ...remoteFlags };
  useEffect(() => {
    let active = true;
    fetch("/api/health", { headers: { accept: "application/json" } }).then(response => response.ok ? response.json() : null).then(payload => { if (active && payload?.flags) setRemoteFlags({ ...DEFAULT_FLAGS, ...payload.flags }); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(()=>{configureMediaStorage(supabase,user?.id);},[supabase,user?.id]);
  const [threadsLoaded,setThreadsLoaded]=useState(false);
  useEffect(()=>{const update=()=>setChatStoryVisible(window.matchMedia("(max-width: 699px)").matches);update();window.addEventListener("resize",update);return()=>window.removeEventListener("resize",update);},[]);
  const [route,setRoute]=useState("/home"),[routeReady,setRouteReady]=useState(false),[toast,setToast]=useState(""),[sheet,setSheet]=useState(null),[anchoredMenu,setAnchoredMenu]=useState(null),[popoverMenu,setPopoverMenu]=useState(null),[reportReason,setReportReason]=useState("");
  const [appearance,setAppearance]=useState("system"),[appearanceReady,setAppearanceReady]=useState(false);
  useEffect(()=>{
    const root=document.documentElement,media=window.matchMedia("(prefers-color-scheme: dark)");
    let saved="system";
    try{saved=window.localStorage.getItem("nodemia.theme")||window.localStorage.getItem("nodemia.appearance")||"system";}catch(error){}
    if(!["system","light","dark"].includes(saved))saved="system";
    const resolved=saved==="system"?(media.matches?"dark":"light"):saved;
    root.dataset.theme=resolved;root.style.colorScheme=resolved;
    const meta=document.querySelector('meta[name="theme-color"]');
    const bg=getComputedStyle(root).getPropertyValue("--bg").trim()||getComputedStyle(root).getPropertyValue("--nd-page-bg").trim();
    if(meta&&bg)meta.setAttribute("content",bg);
    setAppearance(saved);setAppearanceReady(true);
  },[]);
  useEffect(()=>{
    if(!appearanceReady)return;
    const root=document.documentElement;
    const media=window.matchMedia("(prefers-color-scheme: dark)");
    const apply=()=>{
      const resolved=appearance==="system"?(media.matches?"dark":"light"):appearance;
      root.dataset.theme=resolved;root.style.colorScheme=resolved;
      const meta=document.querySelector('meta[name="theme-color"]');
      const bg=getComputedStyle(root).getPropertyValue("--bg").trim()||getComputedStyle(root).getPropertyValue("--nd-page-bg").trim();
      if(meta&&bg)meta.setAttribute("content",bg);
      if(process.env.NODE_ENV!=="production")checkThemeContrast();
    };
    const onStorage=event=>{if(event.key!=="nodemia.theme"||!event.newValue)return;if(["system","light","dark"].includes(event.newValue)&&event.newValue!==appearance)setAppearance(event.newValue);};
    try{window.localStorage.setItem("nodemia.theme",appearance);window.localStorage.setItem("nodemia.appearance",appearance);}catch(error){}
    apply();
    if(appearance==="system")media.addEventListener?.("change",apply);
    window.addEventListener("storage",onStorage);
    return()=>{media.removeEventListener?.("change",apply);window.removeEventListener("storage",onStorage);};
  },[appearance,appearanceReady]);
  const [overlayRoot,setOverlayRoot]=useState(null),[businessOverlayOpen,setBusinessOverlayOpen]=useState(false),[businessOverlayClose,setBusinessOverlayClose]=useState(()=>()=>{});
  const [homeVideoMuted,setHomeVideoMuted]=useState(()=>{try{return window.localStorage.getItem("nodemia.home.videoMuted")!=="false";}catch(e){return true;}});
  const [audioReuseAllowed,setAudioReuseAllowed]=useState(()=>{try{return window.localStorage.getItem("nodemia.audioReuseAllowed")!=="false";}catch(e){return true;}});
  const [audioReuseLoaded,setAudioReuseLoaded]=useState(false);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.home.videoMuted",String(homeVideoMuted));}catch(e){}},[homeVideoMuted]);

  const [activeFeed,setActiveFeed]=useState("For you"),[feedModes,setFeedModes]=useState(FEED_MODES),[liked,setLiked]=useState({}),[saved,setSaved]=useState(()=>Object.fromEntries(getSavedPostIds(storageAccountId).map(id=>[id,true]))),[following,setFollowing]=useState(()=>getFollowingState()),[dismissedSuggestions,setDismissedSuggestions]=useState(()=>getDismissedSuggestions()),[pinnedSuggestionIds,setPinnedSuggestionIds]=useState([]);
  const followingRef=useRef(following);
  const [filter,setFilter]=useState("All"),[search,setSearch]=useState(""),[exploreQuery,setExploreQuery]=useState(""),[exploreFocused,setExploreFocused]=useState(false),[exploreLimit,setExploreLimit]=useState(24),[searchActiveIndex,setSearchActiveIndex]=useState(0),[story,setStory]=useState(null),[storyIndex,setStoryIndex]=useState(0),[storyGroup,setStoryGroup]=useState([]),[storyAccountIndex,setStoryAccountIndex]=useState(0),[storyMenuOpen,setStoryMenuOpen]=useState(false),[storyDialog,setStoryDialog]=useState(""),[storySeen,setStorySeen]=useState({}),[storyAddMode,setStoryAddMode]=useState(false),[storyAddOrigin,setStoryAddOrigin]=useState("home"),[storyAnnouncement,setStoryAnnouncement]=useState(""),[followAnnouncement,setFollowAnnouncement]=useState(""),[storyHeld,setStoryHeld]=useState(false),[storyManualPaused,setStoryManualPaused]=useState(false),[storyInputFocused,setStoryInputFocused]=useState(false),[storyWindowActive,setStoryWindowActive]=useState(true),[storyMuted,setStoryMuted]=useState(()=>{try{return window.localStorage.getItem("nodemia.home.videoMuted")!=="false";}catch(e){return true;}}),[storyVideoProgress,setStoryVideoProgress]=useState(0),[storyDrag,setStoryDrag]=useState({x:0,y:0,active:false,transition:false}),[moodBoards,setMoodBoards]=useState(()=>{
    const defaults=SMOKE_MOOD_BOARD_FIXTURES?DEFAULT_MOOD_BOARDS:[];
    try{
      const stored=window.localStorage.getItem("nodemia.moodBoards");
      if(stored===null)return defaults;
      const parsed=JSON.parse(stored);
      const legacySeed=Array.isArray(parsed)&&parsed.length===DEFAULT_MOOD_BOARDS.length&&parsed.every((board,index)=>board?.id===DEFAULT_MOOD_BOARDS[index].id&&board?.name===DEFAULT_MOOD_BOARDS[index].name);
      if(!SMOKE_MOOD_BOARD_FIXTURES&&legacySeed)return [];
      return Array.isArray(parsed)?parsed:defaults;
    }catch(e){return defaults;}
  }),[moodBoardMedia,setMoodBoardMedia]=useState(()=>{try{return JSON.parse(window.localStorage.getItem("nodemia.moodBoardMedia")||"{}");}catch(e){return {};}});
  const [storyLikes,setStoryLikes]=useState({}),[storyBurstId,setStoryBurstId]=useState("");
  const [storyPalette,setStoryPalette]=useState({top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true});
  const [storyPaletteLayers,setStoryPaletteLayers]=useState({a:{top:"var(--nd-forest)",bottom:"var(--nd-forest)"},b:{top:"var(--nd-forest)",bottom:"var(--nd-forest)"}});
  const [storyPaletteActive,setStoryPaletteActive]=useState("a");
  useEffect(()=>{
    const onStoryPop=()=>{
      if(storyHistoryRef.current){
        storyHistoryRef.current=false;
        closeStoryViewer("",true);
      }
    };
    window.addEventListener("popstate",onStoryPop);
    return()=>window.removeEventListener("popstate",onStoryPop);
  },[]);
  useEffect(()=>{
    if(!story)return;
    let cancelled=false,videoFrame=0,videoTimer=0,videoSampledAt=0,video=null;
    const fallback={top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true};
    const currentId=String(story.id||story.mediaItemId||story.name);
    const media=story.mediaUrl?{url:story.mediaUrl,type:story.mediaType,thumb:story.mediaThumb||""}:mediaItems.find(row=>row.id===story.mediaItemId);
    const sourceUrl=String(media?.url||media?.thumb||story.mediaThumb||"");
    const previousSource=storyPaletteSourceRef.current.get(currentId);
    if(previousSource&&previousSource!==sourceUrl){
      storyPaletteCache.delete(currentId);
      setStory(current=>current?.id===story.id?{...current,palette:undefined}:current);
    }
    const cached=story.palette&&story.palette.sourceUrl===sourceUrl?story.palette:storyPaletteCache.get(currentId);
    const rgb=value=>{
      try{const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;const ctx=canvas.getContext("2d");ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);}catch{return [0,0,0];}
    };
    const noticeablyChanged=(a,b)=>{
      if(!a||!b)return true;
      return ["top","bottom","frame"].some(key=>{
        const x=rgb(a[key]),y=rgb(b[key]);
        return Math.sqrt((x[0]-y[0])**2+(x[1]-y[1])**2+(x[2]-y[2])**2)>=12;
      });
    };
    const commit=raw=>{
      if(cancelled)return;
      const palette=raw?.neutral?fallback:{top:raw.top,bottom:raw.bottom,frame:raw.frame,neutral:false};
      const saved={...palette,sourceUrl};
      storyPaletteSourceRef.current.set(currentId,sourceUrl);
      storyPaletteCache.set(currentId,saved);
      if(noticeablyChanged(storyPaletteRef.current,palette)){
        storyPaletteRef.current=palette;
        setStoryPalette(palette);
        const nextActive=storyPaletteActiveRef.current==="a"?"b":"a";
        storyPaletteActiveRef.current=nextActive;
        setStoryPaletteLayers(previous=>({...previous,[nextActive]:{top:palette.top,bottom:palette.bottom}}));
        setStoryPaletteActive(nextActive);
      }
      setStory(current=>{
        if(current?.id!==story.id)return current;
        if(current.palette?.sourceUrl===sourceUrl&&current.palette?.top===saved.top&&current.palette?.bottom===saved.bottom&&current.palette?.frame===saved.frame)return current;
        return {...current,palette:saved};
      });
      setStoryGroup(items=>{
        let changed=false;
        const next=items.map(item=>{
          if(String(item.id||item.mediaItemId||item.name)!==currentId)return item;
          if(item.palette?.sourceUrl===sourceUrl&&item.palette?.top===saved.top&&item.palette?.bottom===saved.bottom&&item.palette?.frame===saved.frame)return item;
          changed=true;return {...item,palette:saved};
        });
        return changed?next:items;
      });
    };
    const sample=element=>{try{commit(getStoryPalette(story,element,fallback));}catch{commit(fallback);}};
    const samplePoster=()=>{
      if(!media?.thumb&&!story.mediaThumb)return;
      const image=new Image();
      image.onload=()=>sample(image);
      image.src=media?.thumb||story.mediaThumb;
    };
    const image=document.querySelector(".nd-story-media img");
    video=storyVideoRef.current;
    if(story.textStory||story.kind==="text")sample(null);
    else if(video){
      if(video.readyState>=2)sample(video);else samplePoster();
      const onReady=()=>{if(video.readyState>=2)sample(video);};
      video.addEventListener("loadeddata",onReady,{once:true});
      const nextVideoFrame=now=>{
        if(cancelled)return;
        if(!document.hidden&&!video.paused&&video.readyState>=2&&now-videoSampledAt>=1500){
          videoSampledAt=now;sample(video);
        }
        if(typeof video.requestVideoFrameCallback==="function")videoFrame=video.requestVideoFrameCallback(nextVideoFrame);
      };
      if(typeof video.requestVideoFrameCallback==="function"&&!storyMenuOpen&&!storyHeld&&!storyManualPaused&&!storyInputFocused&&storyWindowActive){
        videoFrame=video.requestVideoFrameCallback(nextVideoFrame);
      }else if(!storyMenuOpen&&!storyHeld&&!storyManualPaused&&!storyInputFocused&&storyWindowActive){
        videoTimer=window.setInterval(()=>{if(!document.hidden&&!video.paused&&video.readyState>=2){videoSampledAt=Date.now();sample(video);}},1500);
      }
      return()=>{
        cancelled=true;video.removeEventListener("loadeddata",onReady);
        if(videoFrame&&typeof video.cancelVideoFrameCallback==="function")video.cancelVideoFrameCallback(videoFrame);
        if(videoTimer)window.clearInterval(videoTimer);
      };
    }else if(image){
      const onImage=()=>sample(image);
      if(image.complete&&image.naturalWidth)onImage();
      else image.addEventListener("load",onImage,{once:true});
      return()=>{cancelled=true;image.removeEventListener("load",onImage);};
    }else if(sourceUrl){
      const preload=new Image();
      preload.onload=()=>sample(preload);
      preload.onerror=()=>commit(fallback);
      preload.src=sourceUrl;
    }else commit(getStoryPalette(story,null,fallback));
    return()=>{cancelled=true;};
  },[story?.id,story?.mediaUrl,story?.mediaItemId,story?.mediaType,story?.textStory,storyIndex,storyAccountIndex,storyMenuOpen,storyHeld,storyManualPaused,storyInputFocused,storyWindowActive]);
  useEffect(()=>{
    if(!story)return;
    const nextItem=storyGroup[storyIndex+1]||storyAccounts[storyAccountIndex+1]?.items?.[firstUnseenIndex(storyAccounts[storyAccountIndex+1])];
    if(!nextItem)return;
    const nextId=String(nextItem.id||nextItem.mediaItemId||nextItem.name);
    const media=nextItem.mediaUrl?{url:nextItem.mediaUrl,type:nextItem.mediaType,thumb:nextItem.mediaThumb}:mediaItems.find(row=>row.id===nextItem.mediaItemId);
    const sourceUrl=String(media?.url||media?.thumb||nextItem.mediaThumb||"");
    const cached=storyPaletteCache.get(nextId);
    if((nextItem.palette?.sourceUrl===sourceUrl||cached?.sourceUrl===sourceUrl)||!sourceUrl||String(media?.type||"").startsWith("video"))return;
    let cancelled=false;
    const image=new Image();
    image.onload=()=>{
      if(cancelled)return;
      const fallback={top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true};
      const value=getStoryPalette(nextItem,image,fallback);
      const saved={...value,sourceUrl};
      storyPaletteCache.set(nextId,saved);
      storyPaletteSourceRef.current.set(nextId,sourceUrl);
      setStoryGroup(items=>items.map(item=>String(item.id||item.mediaItemId||item.name)===nextId?{...item,palette:saved}:item));
    };
    image.src=sourceUrl;
    return()=>{cancelled=true;image.onload=null;};
  },[story?.id,storyIndex,storyAccountIndex,storyGroup]);
  useEffect(()=>{
    if(!story)return;
    const viewport=window.visualViewport;
    const overlay=document.querySelector(".nd-story-overlay");
    if(!overlay)return;
    const update=()=>{
      const height=Math.max(1,viewport?.height||window.innerHeight||1);
      const offset=Math.max(0,viewport?.offsetTop||0);
      overlay.style.setProperty("--story-visual-height",height+"px");
      overlay.style.setProperty("--story-visual-offset",offset+"px");
    };
    update();
    viewport?.addEventListener("resize",update);
    viewport?.addEventListener("scroll",update);
    window.addEventListener("resize",update);
    return()=>{
      viewport?.removeEventListener("resize",update);
      viewport?.removeEventListener("scroll",update);
      window.removeEventListener("resize",update);
      overlay.style.removeProperty("--story-visual-height");
      overlay.style.removeProperty("--story-visual-offset");
    };
  },[!!story]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.home.videoMuted",String(storyMuted));}catch(e){}},[storyMuted]);
  const [comments,setComments]=useState(COMMENTS),[chat,setChat]=useState(null),[chatText,setChatText]=useState(""),[contextPost,setContextPost]=useState(null),[chatItems,setChatItems]=useState(CHATS),[threadDrafts,setThreadDrafts]=useState({}),[pendingDraftChoice,setPendingDraftChoice]=useState(null),[chatAttachments,setChatAttachments]=useState([]),[attachmentAnnouncement,setAttachmentAnnouncement]=useState(""),[chatAttachmentLimitError,setChatAttachmentLimitError]=useState("");
  const [incomingCall,setIncomingCall]=useState(null),[activeCall,setActiveCall]=useState(null),[localCallStream,setLocalCallStream]=useState(null),[remoteCallStream,setRemoteCallStream]=useState(null),[callBusy,setCallBusy]=useState(false),[callError,setCallError]=useState(""),[callMuted,setCallMuted]=useState(false),[callCameraEnabled,setCallCameraEnabled]=useState(true),[callSpeakerEnabled,setCallSpeakerEnabled]=useState(true),[callElapsed,setCallElapsed]=useState(0);
  const [chatSearchOpen,setChatSearchOpen]=useState(false);
  const attachmentThreadRef=useRef("");
  const chatAttachmentsRef=useRef([]);
  const callPeerRef=useRef(null),callSessionRef=useRef(null),callRoleRef=useRef(""),callLocalStreamRef=useRef(null),callSeenSignalsRef=useRef(new Set()),callQueuedCandidatesRef=useRef([]);
  const callRemoteVideoRef=useRef(null),callRemoteAudioRef=useRef(null),callLocalVideoRef=useRef(null);
  useEffect(()=>{setChatItems(getThreads(storageAccountId,CHATS));setThreadDrafts(getThreadDrafts(storageAccountId));setThreadsLoaded(true);},[storageAccountId]);
  useEffect(()=>{if(threadsLoaded)saveThreads(storageAccountId,chatItems);},[chatItems,threadsLoaded,storageAccountId]);
  useEffect(()=>{if(threadsLoaded)saveThreadDrafts(storageAccountId,threadDrafts);},[threadDrafts,threadsLoaded,storageAccountId]);
  useEffect(()=>{
    if(!FLAGS.calls||!user?.id||!supabase?.channel)return;
    let active=true;
    const refreshInbox=async()=>{
      try{
        const {data,error}=await supabase.auth.getSession();
        const token=data?.session?.access_token;
        if(error||!token)return;
        const response=await fetch("/api/calls",{headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const payload=await response.json().catch(()=>({}));
        if(!active||!response.ok)return;
        const incoming=(payload.calls||[]).find(item=>item.callee_id===user.id&&item.status==="ringing");
        setIncomingCall(incoming||null);
      }catch(error){}
    };
    void refreshInbox();
    const inbox=supabase.channel("nodemia-call-inbox:"+user.id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"call_sessions",filter:"callee_id=eq."+user.id},()=>{void refreshInbox();})
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"call_sessions",filter:"callee_id=eq."+user.id},()=>{void refreshInbox();})
      .subscribe();
    const timer=window.setInterval(()=>{void refreshInbox();},7000);
    return()=>{active=false;window.clearInterval(timer);try{supabase.removeChannel(inbox);}catch(error){}};
  },[FLAGS.calls,user?.id,supabase]);
  useEffect(()=>{
    if(!FLAGS.calls||!activeCall?.id||!supabase?.channel)return;
    let alive=true;
    const channel=supabase.channel("nodemia-call:"+activeCall.id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"call_signals",filter:"call_id=eq."+activeCall.id},event=>{if(alive)void processCallSignal(event.new);})
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"call_sessions",filter:"id=eq."+activeCall.id},event=>{
        if(!alive||event.new?.id!==activeCall.id)return;
        if(ACTIVE_CALL_STATUSES.includes(event.new.status))setActiveCall(current=>current?.id===event.new.id?{...current,...event.new}:current);
        else void finishCallUi();
      }).subscribe();
    const timer=window.setInterval(async()=>{
      try{
        const result=await callRequest("/api/calls/"+encodeURIComponent(activeCall.id));
        if(!alive)return;
        if(ACTIVE_CALL_STATUSES.includes(result.call?.status))setActiveCall(current=>current?.id===activeCall.id?{...current,...result.call}:current);
        else await finishCallUi();
      }catch(error){}
    },8000);
    return()=>{alive=false;window.clearInterval(timer);try{supabase.removeChannel(channel);}catch(error){}};
  },[FLAGS.calls,activeCall?.id,supabase]);
  useEffect(()=>{
    if(!activeCall?.accepted_at){setCallElapsed(0);return;}
    const tick=()=>setCallElapsed(Math.max(0,Math.floor((Date.now()-Date.parse(activeCall.accepted_at))/1000)));
    tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);
  },[activeCall?.accepted_at]);
  useEffect(()=>{
    if(callRemoteVideoRef.current&&remoteCallStream)callRemoteVideoRef.current.srcObject=remoteCallStream;
    if(callRemoteAudioRef.current&&remoteCallStream)callRemoteAudioRef.current.srcObject=remoteCallStream;
    if(callLocalVideoRef.current&&localCallStream)callLocalVideoRef.current.srcObject=localCallStream;
  },[remoteCallStream,localCallStream]);
  const [cart,setCart]=useState(()=>getCartItems(storageAccountId)),[orders,setOrders]=useState(()=>getOrders(storageAccountId)),[bookings,setBookings]=useState(()=>getBookings(storageAccountId)),[followerHandles,setFollowerHandles]=useState(()=>getFollowerHandles(storageAccountId)),[bookingCheckIn,setBookingCheckIn]=useState(""),[bookingCheckOut,setBookingCheckOut]=useState(""),[bookingGuests,setBookingGuests]=useState("2"),[notificationTab,setNotificationTab]=useState("All"),[notificationRows,setNotificationRows]=useState(()=>getNotificationItems(storageAccountId)),[unread,setUnread]=useState(NOTIFICATIONS.filter(n=>n.unread).map(n=>n.id)),[customRequest,setCustomRequest]=useState(false),[customSize,setCustomSize]=useState("M"),[customQuantity,setCustomQuantity]=useState("1"),[customGraphic,setCustomGraphic]=useState("Nodemia");
  const [createDraft,setCreateDraft]=useState(()=>createEmptyDraft());
  const [createDraftReady,setCreateDraftReady]=useState(false);
  const [createAiSuggestion,setCreateAiSuggestion]=useState(null),[createAiSuggestionDismissed,setCreateAiSuggestionDismissed]=useState(false);
  const createPublishLockRef=useRef(false);
  const [createType,setCreateType]=useState("ordinary"),[createCaption,setCreateCaption]=useState(""),[createTitle,setCreateTitle]=useState(""),[createLocation,setCreateLocation]=useState("Kigali, Rwanda"),[createPrice,setCreatePrice]=useState("75000"),[createStock,setCreateStock]=useState("8"),[createAiLabel,setCreateAiLabel]=useState(false),[createAudience,setCreateAudience]=useState("Everyone"),[createFile,setCreateFile]=useState(""),[postsAdded,setPostsAdded]=useState(()=>getSharedPosts(storageAccountId)),[mediaDimensions,setMediaDimensions]=useState(()=>readSocialBucket(storageAccountId,"media-dimensions",{})),[addStoryToMood,setAddStoryToMood]=useState(true);
  const [createProductDisplayPlacement,setCreateProductDisplayPlacement]=useState("media-overlay"),[editingPostMedia,setEditingPostMedia]=useState(null);
  const [createSong,setCreateSong]=useState({title:"",url:""}),[songPanelOpen,setSongPanelOpen]=useState(false),[createTags,setCreateTags]=useState([]),[tagSearch,setTagSearch]=useState(""),[createPoll,setCreatePoll]=useState({question:"",options:["",""],duration:"1 day"}),[createPrompt,setCreatePrompt]=useState(""),[createVariants,setCreateVariants]=useState(""),[createAmenities,setCreateAmenities]=useState(["Wi-Fi","Breakfast","Lake view"]),[createEventDate,setCreateEventDate]=useState(""),[createTicketPrice,setCreateTicketPrice]=useState(""),[createArtist,setCreateArtist]=useState(""),[createStartingPrice,setCreateStartingPrice]=useState(""),[createAudienceSettings,setCreateAudienceSettings]=useState(()=>getAudienceSettings(storageAccountId)),[createCloseFriends,setCreateCloseFriends]=useState(()=>getAudienceSettings(storageAccountId).closeFriends||[]),[createShareDestinations,setCreateShareDestinations]=useState([]),[createOptions,setCreateOptions]=useState({hideLikes:false,commentsOn:true,allowDownloads:true,altText:[],scheduleAt:"",pin:false}),[createErrors,setCreateErrors]=useState({}),[mediaFileErrors,setMediaFileErrors]=useState([]),[createSaveBusy,setCreateSaveBusy]=useState(false),[editingPostId,setEditingPostId]=useState(""),[postDrafts,setPostDrafts]=useState(()=>getPostDrafts(storageAccountId)),[editingDraftId,setEditingDraftId]=useState(""),[mutedTopics,setMutedTopics]=useState(()=>getMutedTopics(storageAccountId)),[hiddenPostIds,setHiddenPostIds]=useState(()=>getHiddenPostIds(storageAccountId)),[scheduledPosts,setScheduledPosts]=useState(()=>getScheduledPosts(storageAccountId)),[postOptionsStore,setPostOptionsStore]=useState(()=>getPostOptions(storageAccountId));
  const [userStories,setUserStories]=useState(()=>{try{return typeof window!=="undefined"?JSON.parse(window.localStorage.getItem("nodemia.userStories")||"[]"):[];}catch(e){return [];}});
  useEffect(()=>{
    const isCreateDetails=route.startsWith("/create")||
      (DESKTOP_MODE&&(sheet?.kind==="create"||sheet?.kind==="create-details")&&createDraft.step==="details");
    const hashtags=createTags.map(tag=>tag?.handle||tag?.name||tag).filter(Boolean).slice(0,12);
    const imageAlt=(Array.isArray(createOptions.altText)?createOptions.altText:[]).join(" ").slice(0,300);
    const hasContext=!!(createCaption.trim()||hashtags.length||createSong.title?.trim()||imageAlt.trim());
    if(!FLAGS.aiAgent||!isCreateDetails||!hasContext){
      setCreateAiSuggestion(null);
      setCreateAiSuggestionDismissed(false);
      return;
    }
    const controller=new AbortController();
    setCreateAiSuggestion(null);
    const timer=window.setTimeout(async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token||controller.signal.aborted)return;
        const response=await fetch("/api/ai/classify-post",{
          method:"POST",
          signal:controller.signal,
          headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},
          body:JSON.stringify({
            caption:createCaption,
            hashtags,
            audioTitle:createSong.title||"",
            imageAlt
          })
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok||controller.signal.aborted)return;
        if(payload.suggestion?.confidence>=0.7){
          setCreateAiSuggestion(payload.suggestion);
          setCreateAiSuggestionDismissed(false);
        }
      }catch(error){}
    },700);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[FLAGS.aiAgent,route,sheet?.kind,createDraft.step,createCaption,createTags,createSong.title,createOptions.altText,user?.id,supabase,DESKTOP_MODE]);

  async function uploadAudioFromCreate(file,options={}){
    const uploaded=await uploadAudioFile(file,user?.id||storageAccountId,options);
    setMediaItems(rows=>[uploaded,...rows.filter(item=>item.id!==uploaded.id)]);
    return uploaded;
  }
  async function reportAudioAsset(mediaId){
    const id=String(mediaId||"");if(!id)throw new Error("The audio media reference is missing.");
    if(!supabase?.rpc)throw new Error("Audio reporting requires an authenticated connection.");
    const {error}=await supabase.rpc("report_audio_asset",{p_media_id:id,p_reason:"Potential copyright or reuse-rights concern"});
    if(error)throw error;
    stopSharedAudio();
    try{const reported=JSON.parse(window.localStorage.getItem("nodemia.audio.takedown")||"[]");if(!reported.includes(id))window.localStorage.setItem("nodemia.audio.takedown",JSON.stringify([...reported,id]));}catch(error){}
    setMediaItems(rows=>rows.map(item=>String(item.id)===id||String(item.mediaId)===id?{...item,audioTakedown:true}:item));
    setPostsAdded(rows=>rows.map(post=>post.audio&&String(post.audio.id||post.audio.mediaRef)===id?{...post,audio:{...post.audio,audioTakedown:true,takedown:true}}:post));
    setUserStories(rows=>rows.map(item=>item.audio&&String(item.audio.id||item.audio.mediaRef)===id?{...item,audio:{...item.audio,audioTakedown:true,takedown:true}}:item));
  }

  useEffect(()=>{saveSharedPosts(storageAccountId,postsAdded);},[postsAdded,storageAccountId]);
  useEffect(()=>{writeSocialBucket(storageAccountId,"media-dimensions",mediaDimensions);},[mediaDimensions,storageAccountId]);
  useEffect(()=>{saveSavedPostIds(storageAccountId,Object.keys(saved).filter(id=>saved[id]));},[saved,storageAccountId]);
  useEffect(()=>{savePostDrafts(storageAccountId,postDrafts);},[postDrafts,storageAccountId]);
  useEffect(()=>{
    let active=true;
    setCreateDraftReady(false);
    loadCreateDraft(storageAccountId).then(saved=>{
      if(!active)return;
      if(saved&&Array.isArray(saved.items)){
        setCreateDraft({...createEmptyDraft(),...saved,dialogMode:false});
        setSelectedMedia(saved.items.map(item=>String(item.id||item.mediaRef)).filter(Boolean));
        setCreateType(saved.details?.kind||"ordinary");
        setCreateCaption(saved.details?.caption||"");
        setCreateTitle(saved.details?.title||"");
        setCreateLocation(saved.details?.location||"Kigali, Rwanda");
        setCreatePrice(saved.details?.price||"75000");
      }else setCreateDraft(createEmptyDraft());
      setCreateDraftReady(true);
    }).catch(error=>{console.warn("Could not restore create draft:",error);if(active)setCreateDraftReady(true);});
    return()=>{active=false;};
  },[storageAccountId]);
  useEffect(()=>{
    if(!createDraftReady)return;
    const timer=window.setTimeout(()=>saveCreateDraft(storageAccountId,createDraft).catch(error=>console.warn("Create draft autosave failed:",error)),500);
    return()=>window.clearTimeout(timer);
  },[createDraft,createDraftReady,storageAccountId]);

  useEffect(()=>{saveScheduledPosts(storageAccountId,scheduledPosts);},[scheduledPosts,storageAccountId]);
  useEffect(()=>{saveHiddenPostIds(storageAccountId,hiddenPostIds);},[hiddenPostIds,storageAccountId]);
  useEffect(()=>{saveMutedTopics(storageAccountId,mutedTopics);},[mutedTopics,storageAccountId]);
  useEffect(()=>{saveAudienceSettings(storageAccountId,{...createAudienceSettings,closeFriends:createCloseFriends});},[createAudienceSettings,createCloseFriends,storageAccountId]);
  useEffect(()=>{savePostOptions(storageAccountId,postOptionsStore);},[postOptionsStore,storageAccountId]);
  useEffect(()=>{saveNotificationItems(storageAccountId,notificationRows);},[notificationRows,storageAccountId]);
  useEffect(()=>{saveOrders(storageAccountId,orders);},[orders,storageAccountId]);
  useEffect(()=>{saveBookings(storageAccountId,bookings);},[bookings,storageAccountId]);
  useEffect(()=>{saveCartItems(storageAccountId,cart);},[cart,storageAccountId]);
  useEffect(()=>{saveFollowerHandles(storageAccountId,followerHandles);},[followerHandles,storageAccountId]);
  useEffect(()=>{setCart(getCartItems(storageAccountId));setOrders(getOrders(storageAccountId));setBookings(getBookings(storageAccountId));setFollowerHandles(getFollowerHandles(storageAccountId));setNotificationRows(getNotificationItems(storageAccountId));},[storageAccountId]);
  useEffect(()=>{setNotificationRows(getNotificationItems(storageAccountId));setUnread([...NOTIFICATIONS.filter(n=>n.unread).map(n=>n.id),...getNotificationItems(storageAccountId).filter(n=>n.unread).map(n=>n.id)]);},[storageAccountId]);
  useEffect(()=>{setPostsAdded(getSharedPosts(storageAccountId));setSaved(Object.fromEntries(getSavedPostIds(storageAccountId).map(id=>[id,true])));setPostDrafts(getPostDrafts(storageAccountId));setScheduledPosts(getScheduledPosts(storageAccountId));setHiddenPostIds(getHiddenPostIds(storageAccountId));setMutedTopics(getMutedTopics(storageAccountId));setCreateAudienceSettings(getAudienceSettings(storageAccountId));setCreateCloseFriends(getAudienceSettings(storageAccountId).closeFriends||[]);setPostOptionsStore(getPostOptions(storageAccountId));},[storageAccountId]);
  useEffect(()=>{const publishDue=()=>{const now=Date.now();const due=scheduledPosts.filter(item=>Number(new Date(item.scheduledAt).getTime())<=now);if(!due.length)return;const ids=new Set(due.map(item=>item.id));setPostsAdded(rows=>[...due.map(({scheduledAt,status,...post})=>({...post,status:"published",publishedAt:now})),...rows]);setScheduledPosts(rows=>rows.filter(item=>!ids.has(item.id)));};publishDue();const timer=window.setInterval(publishDue,60000);return()=>window.clearInterval(timer);},[scheduledPosts]);
  useEffect(()=>{
    const now=Date.now();
    const expired=userStories.filter(item=>item.expiresAt&&Number(item.expiresAt)<=now);
    expired.forEach(item=>{
      if(item.mediaItemId&&!Object.values(moodBoardMedia).some(ids=>(ids||[]).includes(item.mediaItemId)))releaseMediaReference(item.mediaItemId).catch(error=>console.warn("Could not release expired story media:",error));
    });
    setUserStories(rows=>rows.filter(item=>!item.expiresAt||Number(item.expiresAt)>now));
  },[]);

  const [moodMediaIds,setMoodMediaIds]=useState(()=>{try{return typeof window!=="undefined"?JSON.parse(window.localStorage.getItem("nodemia.moodMediaIds")||"[]"):[];}catch(e){return [];}});
  const [accountType,setAccountType]=useState(()=>{try{return localStorage.getItem("nodemia.accountType")==="Business"?"Business":"Individual";}catch(e){return "Individual";}}),[handle,setHandle]=useState(user?.user_metadata?.username||user?.email?.split("@")[0]||DEFAULT_PROFILE.handle),[profileName,setProfileName]=useState(()=>{try{return localStorage.getItem("nodemia.profileName")||user?.user_metadata?.full_name||user?.user_metadata?.name||DEFAULT_PROFILE.name;}catch(e){return user?.user_metadata?.full_name||user?.user_metadata?.name||DEFAULT_PROFILE.name;}}),[profileBio,setProfileBio]=useState(()=>{try{return localStorage.getItem("nodemia.profileBio")||user?.user_metadata?.bio||DEFAULT_PROFILE.bio;}catch(e){return user?.user_metadata?.bio||DEFAULT_PROFILE.bio;}}),[interestList,setInterestList]=useState(["Football","Music"]),[showCommunityBadge,setShowCommunityBadge]=useState(()=>{try{const saved=localStorage.getItem("nodemia.showCommunityBadge");return saved===null?user?.user_metadata?.show_community_badge!==false:saved!=="false";}catch(e){return user?.user_metadata?.show_community_badge!==false;}}),[aiProfileBadge,setAiProfileBadge]=useState(()=>{try{const saved=localStorage.getItem("nodemia.aiProfileBadge");return saved===null?!!user?.user_metadata?.ai_generated_profile_badge:saved==="true";}catch(e){return !!user?.user_metadata?.ai_generated_profile_badge;}}),[showAccountSuggestions,setShowAccountSuggestions]=useState(()=>{try{const saved=localStorage.getItem("nodemia.showAccountSuggestions");return saved===null?user?.user_metadata?.show_account_suggestions!==false:saved!=="false";}catch(e){return user?.user_metadata?.show_account_suggestions!==false;}}),[profileGender,setProfileGender]=useState(()=>{try{return localStorage.getItem("nodemia.profileGender")||user?.user_metadata?.gender||"Prefer not to say";}catch(e){return user?.user_metadata?.gender||"Prefer not to say";}});
  useEffect(()=>{
    if(!user?.id)return;
    const metadata=user.user_metadata||{};
    let storedOwner="",storedName="",storedHandle="",storedBio="",storedWebsite="",storedAccountType="";
    try{
      storedOwner=window.localStorage.getItem("nodemia.profileSettingsOwner")||"";
      if(storedOwner===String(user.id)){
        storedName=window.localStorage.getItem("nodemia.profileName")||"";
        storedHandle=window.localStorage.getItem("nodemia.handle")||"";
        storedBio=window.localStorage.getItem("nodemia.profileBio")||"";
        storedWebsite=window.localStorage.getItem("nodemia.profileWebsite")||"";
        storedAccountType=window.localStorage.getItem("nodemia.accountType")||"";
      }
    }catch(error){}
    const sameOwner=storedOwner===String(user.id);
    const nextName=(sameOwner?storedName:"")||metadata.full_name||metadata.name||user.email?.split("@")[0]||DEFAULT_PROFILE.name;
    const nextHandle=(sameOwner?storedHandle:"")||metadata.username||user.email?.split("@")[0]||"";
    if(nextName)setProfileName(nextName);
    if(nextHandle)setHandle(nextHandle);
    setProfileBio(sameOwner?storedBio:String(metadata.bio||""));
    setDomainName(sameOwner?storedWebsite:String(metadata.website||""));
    setProfilePhoto(String(metadata.avatar_url||""));
    setAccountType(sameOwner&&["Business","Individual"].includes(storedAccountType)?storedAccountType:metadata.account_type==="Business"?"Business":"Individual");
  },[user?.id,user?.email,user?.user_metadata?.full_name,user?.user_metadata?.name,user?.user_metadata?.username,user?.user_metadata?.bio,user?.user_metadata?.website,user?.user_metadata?.avatar_url,user?.user_metadata?.account_type]);
  const searchRealProfiles=useCallback(async query=>{
    const needle=normalizeSearch(query).slice(0,24);
    if(!user?.id||needle.length<2)return [];
    const {data,error}=await supabase?.auth?.getSession?.()||{};
    const token=data?.session?.access_token;
    if(error||!token)return [];
    const response=await fetch("/api/profiles?q="+encodeURIComponent(needle),{
      method:"GET",cache:"no-store",
      headers:{Authorization:"Bearer "+token,Accept:"application/json"}
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)return [];
    return (Array.isArray(payload.profiles)?payload.profiles:[]).map(person=>({
      id:person.id,name:person.displayName||person.handle,handle:person.handle,
      initials:person.initials||"N",tone:person.tone||"forest",kind:"person"
    }));
  },[supabase,user?.id]);
  const [directoryPeople,setDirectoryPeople]=useState([]);
  useEffect(()=>{
    const query=normalizeSearch(exploreQuery);
    if(!user?.id||query.length<2){setDirectoryPeople([]);return;}
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token||controller.signal.aborted)return;
        const response=await fetch("/api/profiles?q="+encodeURIComponent(query),{
          method:"GET",
          signal:controller.signal,
          headers:{Authorization:"Bearer "+token,Accept:"application/json"}
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok||controller.signal.aborted)return;
        setDirectoryPeople(Array.isArray(payload.profiles)?payload.profiles:[]);
      }catch(error){
        if(!controller.signal.aborted)setDirectoryPeople([]);
      }
    },250);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[exploreQuery,user?.id,supabase]);
  useEffect(()=>{try{localStorage.setItem("nodemia.accountType",accountType);}catch(e){}},[accountType]);
  const [aiPrompt,setAiPrompt]=useState(""),[aiExcluded,setAiExcluded]=useState(["Celebrity gossip"]),[aiFormats,setAiFormats]=useState(["Reels","Photos"]),[discovery,setDiscovery]=useState(55);
  const [customTab,setCustomTab]=useState("AI builder"),[proposal,setProposal]=useState(false),[profileTheme,setProfileTheme]=useState("Evergreen"),[approval,setApproval]=useState(null);
  const [profilePhoto,setProfilePhoto]=useState(()=>{try{return localStorage.getItem("nodemia.profilePhoto")||user?.user_metadata?.avatar_url||PROFILE_PHOTO_SEED;}catch(e){return user?.user_metadata?.avatar_url||PROFILE_PHOTO_SEED;}}),[profileShadowIntensity,setProfileShadowIntensity]=useState(()=>{try{const saved=localStorage.getItem("nodemia.profileShadowIntensity");return Math.max(0,Math.min(100,saved===null?Number(user?.user_metadata?.profile_shadow_intensity??45):Number(saved)||0));}catch(e){return Math.max(0,Math.min(100,Number(user?.user_metadata?.profile_shadow_intensity??45)));}}),[profileShadowBlur,setProfileShadowBlur]=useState(()=>{try{const saved=localStorage.getItem("nodemia.profileShadowBlur");return Math.max(8,Math.min(60,saved===null?Number(user?.user_metadata?.profile_shadow_blur??26):Number(saved)||8));}catch(e){return Math.max(8,Math.min(60,Number(user?.user_metadata?.profile_shadow_blur??26)));}}),[coverPhoto,setCoverPhoto]=useState(null),[coverBlur,setCoverBlur]=useState(16),[cropData,setCropData]=useState(null),[profileTab,setProfileTab]=useState("Posts");
  const [chatStoriesExpanded,setChatStoriesExpanded]=useState(false),[chatStoryVisible,setChatStoryVisible]=useState(false),[sidebarExpanded,setSidebarExpanded]=useState(false);
  useEffect(()=>{setSidebarExpanded(document.documentElement.dataset.sidebar==="open");},[]);
  const [reelReturnRoute,setReelReturnRoute]=useState("/home"),[reelReturnScrollTop,setReelReturnScrollTop]=useState(0),[reelStartPost,setReelStartPost]=useState(null);
  const chatStoriesRef=useRef(null),chatTouchRef=useRef(null);
  const exploreSentinelRef=useRef(null);
  const threadMessagesRef=useRef(null),storyTapRef=useRef({last:0,timer:null}),storyBurstTimerRef=useRef(null),storyMenuButtonRef=useRef(null),storyMenuRef=useRef(null),storyVideoRef=useRef(null),storyTimerRef=useRef({storyId:null,remaining:5000,startedAt:0,handle:null}),storyGestureRef=useRef(null),storyHoldTimerRef=useRef(null),storyGenerationRef=useRef(0),storyAdvancedRef=useRef(-1),storySwipeTimerRef=useRef(null),storyHistoryRef=useRef(false),storyPaletteSourceRef=useRef(new Map()),storyPaletteActiveRef=useRef("a"),storyPaletteRef=useRef({top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true});
  const [productItems,setProductItems]=useState(PRODUCTS),[productForm,setProductForm]=useState({title:"",description:"",price:"",stock:"1",status:"Draft"}),[agentOn,setAgentOn]=useState(true),[agentTone,setAgentTone]=useState("Helpful"),[profileContentReady,setProfileContentReady]=useState(false);
  const [siteState,setSiteState]=useState(null),[siteSlug,setSiteSlug]=useState(()=>String(handle||"creator").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,30)),[siteSections,setSiteSections]=useState(["profile","about","posts","catalogue","contact"]),[siteIndexable,setSiteIndexable]=useState(false),[siteDomainInput,setSiteDomainInput]=useState(""),[siteRollbackId,setSiteRollbackId]=useState(""),[siteSelectedPostIds,setSiteSelectedPostIds]=useState(()=>postsAdded.map(post=>String(post.id)).filter(Boolean)),[siteSelectedProductIds,setSiteSelectedProductIds]=useState([]),[siteSaving,setSiteSaving]=useState(false),[siteError,setSiteError]=useState(""),[siteNotice,setSiteNotice]=useState("");
  const sitePublishKeyRef=useRef("");
  useEffect(()=>{
    if(!user?.id){setProfileContentReady(false);return;}
    let active=true;
    const controller=new AbortController();
    setProfileContentReady(false);
    (async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token)throw new Error("Profile content is unavailable.");
        const response=await fetch("/api/profiles/content",{method:"GET",cache:"no-store",signal:controller.signal,headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error("Profile content could not be loaded.");
        if(!active)return;
        const remotePosts=Array.isArray(payload.posts)?payload.posts:[];
        const remoteProducts=Array.isArray(payload.products)?payload.products:[];
        setPostsAdded(current=>{
          const merged=new Map();
          [...remotePosts,...current].forEach(post=>{if(post?.id)merged.set(String(post.id),post);});
          return [...merged.values()].sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
        });
        setProductItems(current=>{
          const merged=new Map();
          [...remoteProducts,...current].forEach(product=>{if(product?.id)merged.set(String(product.id),product);});
          return [...merged.values()];
        });
        setProfileContentReady(true);
      }catch(error){
        if(active&&!controller.signal.aborted)console.warn("Nodemia profile content sync is unavailable.");
      }
    })();
    return()=>{active=false;controller.abort();};
  },[user?.id,supabase]);
  useEffect(()=>{
    if(!user?.id||!profileContentReady)return;
    let active=true;
    const timer=window.setTimeout(async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token||!active)return;
        const ownedPosts=postsAdded.filter(post=>isOwnPost(post)&&post.status!=="draft"&&post.status!=="scheduled");
        const response=await fetch("/api/profiles/content",{
          method:"PUT",
          headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},
          body:JSON.stringify({posts:ownedPosts,products:productItems})
        });
        if(!response.ok)throw new Error("Profile content could not be saved.");
      }catch(error){
        if(active)console.warn("Nodemia profile content sync failed.");
      }
    },500);
    return()=>{active=false;window.clearTimeout(timer);};
  },[user?.id,profileContentReady,postsAdded,productItems,supabase]);

  useEffect(()=>{
    if(!FLAGS.publishSite||!String(route||"").startsWith("/publish"))return;
    let active=true;
    (async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token)throw new Error("Sign in again to manage your website.");
        const response=await fetch("/api/sites/state",{headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(payload.error||"Could not load website settings.");
        if(!active)return;
        setSiteState(payload);
        if(payload.site?.draftSlug)setSiteSlug(payload.site.draftSlug);
        if(payload.draftDesign?.sections)setSiteSections(payload.draftDesign.sections);
        if(typeof payload.draftDesign?.seo?.indexable==="boolean")setSiteIndexable(payload.draftDesign.seo.indexable);
      }catch(error){if(active)setSiteError(error.message||"Could not load website settings.");}
    })();
    return()=>{active=false;};
  },[FLAGS.publishSite,route,user?.id,supabase]);
  const [studioStatus,setStudioStatus]=useState("All"),[integrationTab,setIntegrationTab]=useState("Connected"),[domainName,setDomainName]=useState(()=>{try{return user?.user_metadata?.website||localStorage.getItem("nodemia.profileWebsite")||"barouk.nodemia.com";}catch(e){return user?.user_metadata?.website||"barouk.nodemia.com";}}),[published,setPublished]=useState(false),[domainStep,setDomainStep]=useState(0),[publishDevice,setPublishDevice]=useState("mobile"),[importUrl,setImportUrl]=useState(""),[importVerified,setImportVerified]=useState(false),[importScanned,setImportScanned]=useState(false);
  const [fabProgress,setFabProgress]=useState(0),[scrolled,setScrolled]=useState(false),[feedHeaderHidden,setFeedHeaderHidden]=useState(false),[globalError,setGlobalError]=useState(null),[mediaItems,setMediaItems]=useState([]),[selectedMedia,setSelectedMedia]=useState([]),[multiSelect,setMultiSelect]=useState(false),[mediaAlbum,setMediaAlbum]=useState("Recents"),[cropFill,setCropFill]=useState(false),[assistantMenu,setAssistantMenu]=useState(false),[assistantMessages,setAssistantMessages]=useState([]),[assistantBusy,setAssistantBusy]=useState(false),[assistantConversationId,setAssistantConversationId]=useState(""),[assistantConversations,setAssistantConversations]=useState([]);
  useEffect(()=>{
    const current=normalizeRoutePath(route).split("?")[0];
    if(current!=="/home"){setFeedHeaderHidden(false);return;}
    const page=document.querySelector(".nd-home-feed-column .nd-main-page");
    if(!page){setFeedHeaderHidden(false);return;}
    let previous=page.scrollTop;
    let latest=previous;
    let frame=0;
    const handleScroll=()=>{
      latest=page.scrollTop;
      if(frame)return;
      frame=window.requestAnimationFrame(()=>{
        frame=0;
        const currentTop=latest;
        const delta=currentTop-previous;
        if(currentTop<=8){setFeedHeaderHidden(false);previous=currentTop;return;}
        if(delta>=9){setFeedHeaderHidden(true);previous=currentTop;}
        else if(delta<=-9){setFeedHeaderHidden(false);previous=currentTop;}
      });
    };
    page.addEventListener("scroll",handleScroll,{passive:true});
    return()=>{
      page.removeEventListener("scroll",handleScroll);
      if(frame)window.cancelAnimationFrame(frame);
    };
  },[route]);

  useEffect(()=>{
    if(!FLAGS.aiAgent||!user?.id||!supabase?.auth?.getSession){
      setAssistantConversations([]);
      setAssistantMessages([]);
      setAssistantConversationId("");
      return;
    }
    let active=true;
    assistantDirectModeRef.current=false;
    (async()=>{
      const {data,error}=await supabase.auth.getSession();
      const token=data?.session?.access_token;
      if(error||!token)throw new Error("Sign in again to load saved AI chats.");
      const cleanupKey="nodemia.ai.demoChatsCleared.v1."+user.id;
      let cleanupDone=false;
      try{cleanupDone=window.localStorage.getItem(cleanupKey)==="true";}catch(error){}
      if(!cleanupDone){
        const cleanupResponse=await fetch("/api/ai",{method:"DELETE",headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const cleanupPayload=await cleanupResponse.json().catch(()=>({}));
        if(!cleanupResponse.ok)throw new Error(cleanupPayload.error||"Demo AI chats could not be cleared.");
        if(!active)return;
        try{
          window.localStorage.setItem(cleanupKey,"true");
          window.localStorage.removeItem("nodemia.ai.active."+user.id);
        }catch(error){}
        setAssistantMessages([]);
        setAssistantConversationId("");
        setAssistantConversations([]);
      }
      const response=await fetch("/api/ai",{headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(payload.error||"Saved AI chats could not be loaded.");
      if(!active)return;
      const conversations=Array.isArray(payload.conversations)?payload.conversations:[];
      setAssistantConversations(conversations);
      let savedId="";
      try{savedId=window.localStorage.getItem("nodemia.ai.active."+user.id)||"";}catch(error){}
      if(!savedId||!conversations.some(item=>item.id===savedId))return;
      const historyResponse=await fetch("/api/ai?conversationId="+encodeURIComponent(savedId),{
        headers:{Authorization:"Bearer "+token,Accept:"application/json"}
      });
      const historyPayload=await historyResponse.json().catch(()=>({}));
      if(!historyResponse.ok)throw new Error(historyPayload.error||"The saved conversation could not be restored.");
      if(!active)return;
      setAssistantConversationId(savedId);
      setAssistantMessages((Array.isArray(historyPayload.messages)?historyPayload.messages:[]).map(item=>({
        id:item.id,role:item.role,text:item.content,proposal:item.proposal||null
      })));
    })().catch(async error=>{
      if(!active)return;
      try{
        let savedId="";
        try{savedId=window.localStorage.getItem("nodemia.ai.active."+user.id)||"";}catch(storageError){}
        const {data:directData,error:directError}=await supabase.functions.invoke("nodemia-ai",{
          body:{action:"history",conversationId:savedId}
        });
        if(directError){
          let details="";
          try{details=await directError.context?.json?.().then(payload=>payload?.error||"").catch(()=> "");}catch(parseError){}
          throw new Error(details||directError.message||"Direct AI history is unavailable.");
        }
        if(!active)return;
        assistantDirectModeRef.current=true;
        setAssistantConversations(Array.isArray(directData?.conversations)?directData.conversations:[]);
        if(directData?.conversation){
          setAssistantConversationId(directData.conversation.id);
          setAssistantMessages((Array.isArray(directData.messages)?directData.messages:[]).map(item=>({
            id:item.id,role:item.role,text:item.content,proposal:item.proposal||null
          })));
        }else{
          setAssistantConversationId("");
          setAssistantMessages([]);
        }
      }catch(directError){
        if(active){
          const rawError=String(directError?.message||error?.message||"");
          const safeError=/failed to fetch|fetch failed|network|load failed|timeout/i.test(rawError)
            ?"Nodemia AI history is temporarily unavailable. You can still start a new AI chat."
            :(rawError||"Saved AI chats could not be loaded.");
          notify(safeError);
        }
      }
    }).finally(()=>{
    });
    return()=>{active=false;};
  },[FLAGS.aiAgent,user?.id,supabase]);

  useEffect(()=>{
    let active=true;setAudioReuseLoaded(false);
    try{setAudioReuseAllowed(window.localStorage.getItem("nodemia.audioReuseAllowed")!=="false");}catch(error){}
    if(!user?.id||!supabase?.from){setAudioReuseLoaded(true);return()=>{active=false;};}
    supabase.from("profiles").select("audio_reuse_allowed").eq("id",user.id).maybeSingle()
      .then(({data,error})=>{if(!active)return;if(!error&&typeof data?.audio_reuse_allowed==="boolean")setAudioReuseAllowed(data.audio_reuse_allowed);setAudioReuseLoaded(true);})
      .catch(()=>{if(active)setAudioReuseLoaded(true);});
    return()=>{active=false;};
  },[user?.id,supabase]);
  useEffect(()=>{
    if(!audioReuseLoaded)return;
    try{window.localStorage.setItem("nodemia.audioReuseAllowed",String(audioReuseAllowed));}catch(error){}
    if(user?.id&&supabase?.from)supabase.from("profiles").update({audio_reuse_allowed:audioReuseAllowed}).eq("id",user.id)
      .then(({error})=>{if(error)console.warn("Could not save audio reuse preference:",error);});
  },[audioReuseAllowed,audioReuseLoaded,user?.id,supabase]);
  const audioOriginalSources=useMemo(()=>{
    const tracks=[];let reported=new Set();
    try{reported=new Set(JSON.parse(window.localStorage.getItem("nodemia.audio.takedown")||"[]").map(String));}catch(error){}
    // A creator can always reuse audio from their own videos. This preference
    // controls whether other people may reuse those videos.
    for(const item of mediaItems){
      if(item.kind!=="video"||item.audioTakedown||!item.url)continue;
      const id=String(item.mediaId||item.id||"");if(!id||reported.has(id))continue;
      tracks.push({id,mediaRef:id,url:item.url,title:item.audioTitle||"Original audio",artist:profileName||"Original audio",
        durationSec:Number(item.durationSec||item.duration)||0,source:"original",license:"user-owned",coverKey:"waveform:original"});
    }
    for(const post of [...POSTS,...postsAdded]){
      const audience=String(post.audience||post.postOptions?.audience||"Everyone").toLowerCase();
      if(audience!=="everyone"||post.postOptions?.allowAudioReuse===false||post.audioReuseAllowed===false)continue;
      const items=Array.isArray(post.mediaItems)?post.mediaItems:Array.isArray(post.media)?post.media:[];
      const video=items.find(item=>String(item.type||"").startsWith("video/"))||(String(post.mediaType||"").startsWith("video/")?post:null);
      if(!video)continue;
      const id=String(video.mediaId||video.id||post.mediaId||"");if(!id||reported.has(id))continue;
      const media=mediaItems.find(item=>String(item.id)===id||String(item.mediaId)===id);
      if(media?.audioTakedown)continue;
      const url=media?.url||video.url||video.mediaUrl||post.videoUrl||"";if(!url)continue;
      const owner=String(post.accountId||post.ownerId||"");if(owner&&owner===String(user?.id||storageAccountId))continue;
      tracks.push({id,mediaRef:id,url,title:post.audio?.title||"Original audio",artist:post.account||post.handle||"Original audio",
        durationSec:Number(video.durationSec||video.duration||post.mediaDuration)||0,source:"original",license:"reuse",coverKey:"waveform:original"});
    }
    return tracks.filter((track,index,rows)=>rows.findIndex(item=>item.id===track.id)===index);
  },[mediaItems,postsAdded,profileName,storageAccountId,user?.id,audioReuseAllowed]);

  useEffect(()=>{
    if(!createDraftReady)return;
    setCreateDraft(current=>{
      const known=new Map();
      (current.items||[]).forEach(item=>{known.set(String(item.id),item);known.set(String(item.mediaRef||item.id),item);});
      const items=selectedMedia.map(id=>{
        const previous=known.get(String(id));if(previous)return previous;
        const media=mediaItems.find(row=>String(row.id)===String(id));
        return media?{id:media.id,mediaRef:media.mediaId||media.id,kind:media.kind||(String(media.type||"").startsWith("video/")?"video":"image"),width:Number(media.width)||0,height:Number(media.height)||0,durationSec:Number(media.duration||media.durationSec)||0,edit:{v:1,crop:{ratio:"original",x:0,y:0,w:1,h:1},rotate:0,flipX:false,filter:{id:"original",amount:100},adjust:{brightness:0,contrast:0,saturation:0,warmth:0,fade:0,vignette:0},texts:[],overlays:[],trim:null}}:null;
      }).filter(Boolean);
      const same=items.length===(current.items||[]).length&&items.every((item,index)=>String(item.mediaRef||item.id)===String(current.items[index]?.mediaRef||current.items[index]?.id));
      if(same)return current;
      return {...current,items,updatedAt:Date.now()};
    });
  },[selectedMedia,mediaItems,createType,createDraftReady]);
  const holdTimer=useRef(null),holdStart=useRef(0),holdTriggeredRef=useRef(false),selectedUploadKeysRef=useRef(new Set());
  useEffect(()=>{
    if(!createDraftReady)return;
    const details={kind:createType,caption:createCaption,title:createTitle,location:createLocation,price:createPrice,stock:createStock,audience:createAudience,aiLabel:createAiLabel,allowReplies:createOptions.commentsOn!==false};
    setCreateDraft(current=>JSON.stringify(current.details||{})===JSON.stringify(details)?current:{...current,details,updatedAt:Date.now()});
  },[createDraftReady,createType,createCaption,createTitle,createLocation,createPrice,createStock,createAudience,createAiLabel,createOptions]);
  useEffect(()=>{
    if(typeof window==="undefined")return;
    const audit=()=>auditMediaStorage();
    window.nodemiaMediaAudit=audit;
    return()=>{
      if(window.nodemiaMediaAudit===audit)delete window.nodemiaMediaAudit;
    };
  },[]);

  const [assistantMinimized,setAssistantMinimized]=useState(false);
  const assistantReturnRoute=useRef("/home");
  const assistantRequestRef=useRef(false);
  const assistantDirectModeRef=useRef(false);

  const overlayStateRef=useRef(null);
  const sheetFocusRef=useRef(null);
  const wasSheetOpenRef=useRef(false);
  overlayStateRef.current={sheet,anchoredMenu,story,storyDialog,storyMenuOpen,assistantMenu,globalError,businessOverlayOpen,businessOverlayClose};
  const username=user?.user_metadata?.username || user?.email?.split("@")[0] || handle;
  useEffect(()=>{const root=document.getElementById("overlay-root");if(root)setOverlayRoot(root);},[]);
  const overlayOpen=!!(sheet||anchoredMenu||(story&&!storyAddMode)||globalError||businessOverlayOpen);
  useEffect(()=>{
    if(!overlayRoot||!overlayOpen)return;
    const app=document.querySelector(".nd-app-shell");
    const nav=app?.querySelector(".nd-unified-nav-wrap");
    const active=document.activeElement;
    const scrollY=window.scrollY||0;
    const body=document.body;
    const saved={position:body.style.position,top:body.style.top,left:body.style.left,right:body.style.right,width:body.style.width,overflow:body.style.overflow,paddingRight:body.style.paddingRight};
    const scrollbarGap=Math.max(0,window.innerWidth-document.documentElement.clientWidth);
    const appHidden=app?.getAttribute("aria-hidden"),navHidden=nav?.getAttribute("aria-hidden");
    const appInert=!!app?.inert,navInert=!!nav?.inert;
    if(app){app.inert=true;app.setAttribute("aria-hidden","true");}
    if(nav){nav.inert=true;nav.setAttribute("aria-hidden","true");}
    body.style.position="fixed";body.style.top="-"+scrollY+"px";body.style.left="0";body.style.right="0";body.style.width="100%";body.style.overflow="hidden";if(scrollbarGap)body.style.paddingRight=scrollbarGap+"px";
    const viewport=window.visualViewport;
    const updateKeyboard=()=>{const inset=viewport?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0;document.documentElement.style.setProperty("--kb-inset",inset+"px");};
    updateKeyboard();viewport?.addEventListener("resize",updateKeyboard);viewport?.addEventListener("scroll",updateKeyboard);
    const getScope=()=> overlayRoot.querySelector(".nd-anchored-menu-spotlight")||(overlayStateRef.current?.storyMenuOpen?overlayRoot.querySelector(".nd-story-owner-menu"):null)||overlayRoot.querySelector(".nd-bottom-sheet")||overlayRoot.querySelector(".nd-business-sheet")||overlayRoot.querySelector(".nd-assistant-card")||overlayRoot.querySelector(".nd-story-dialog")||overlayRoot.querySelector(".nd-story-full")||overlayRoot.querySelector(".nd-error-card")||overlayRoot;
    const frame=window.requestAnimationFrame(()=>{
      const scope=getScope();
      const target=scope.querySelector('[autofocus],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex="0"]');
      target?.focus?.({preventScroll:true});
    });
    const onKeyDown=event=>{
      const activeState=overlayStateRef.current||{};
      if(event.key==="Escape"){
        event.preventDefault();
        if(activeState.sheet){requestCloseSheet();}
        else if(activeState.anchoredMenu){const anchor=activeState.anchoredMenu.anchor;setAnchoredMenu(null);window.requestAnimationFrame(()=>anchor?.focus?.({preventScroll:true}));}
        else if(activeState.storyDialog)setStoryDialog("");
        else if(activeState.storyMenuOpen)closeStoryMenu();
        else if(activeState.story){closeStoryViewer();}
        else if(activeState.businessOverlayOpen)activeState.businessOverlayClose?.();
        else if(activeState.globalError)setGlobalError(null);
        return;
      }
      if(event.key==="Tab"){
        const scope=getScope();
        const nodes=Array.from(scope.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(node=>node.getClientRects().length);
        if(!nodes.length){event.preventDefault();return;}
        const first=nodes[0],last=nodes[nodes.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener("keydown",onKeyDown,true);
    return ()=>{
      window.cancelAnimationFrame(frame);document.removeEventListener("keydown",onKeyDown,true);
      viewport?.removeEventListener("resize",updateKeyboard);viewport?.removeEventListener("scroll",updateKeyboard);
      document.documentElement.style.removeProperty("--kb-inset");
      if(app){app.inert=appInert;if(appHidden===null)app.removeAttribute("aria-hidden");else app.setAttribute("aria-hidden",appHidden);}
      if(nav){nav.inert=navInert;if(navHidden===null)nav.removeAttribute("aria-hidden");else nav.setAttribute("aria-hidden",navHidden);}
      Object.assign(body.style,saved);window.scrollTo(0,scrollY);
      if(active&&active.isConnected)window.requestAnimationFrame(()=>active.focus?.({preventScroll:true}));
    };
  },[overlayRoot,overlayOpen,sheet?.kind,storyMenuOpen,businessOverlayOpen]);

  const initials=(profileName||username||"N").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
  function notify(s){if(story){announceStory(String(s||""));return;}setToast(String(s||""));window.clearTimeout(notify.timer);notify.timer=window.setTimeout(()=>setToast(""),2200);}
  useEffect(()=>{try{window.localStorage.setItem("nodemia.home.videoMuted",String(homeVideoMuted));}catch(e){}},[homeVideoMuted]);
  function showStoryHeartBurst(id){
    setStoryBurstId(id);
    window.clearTimeout(storyBurstTimerRef.current);
    storyBurstTimerRef.current=window.setTimeout(()=>setStoryBurstId(current=>current===id?"":current),650);
  }
  function toggleStoryLike(){
    if(!story)return;
    const id=story.id||story.mediaItemId||story.name;
    const nextLiked=!storyLikes[id];
    setStoryLikes(rows=>({...rows,[id]:nextLiked}));
    if(nextLiked)showStoryHeartBurst(id);
  }
  function announceStory(message){setStoryAnnouncement("");window.requestAnimationFrame(()=>setStoryAnnouncement(message));}
  function markStorySeen(item){
    if(!item)return;
    const id=item.id||item.mediaItemId||item.name;
    setStorySeen(rows=>({...rows,[id]:true}));
    if(item.own&&item.mediaItemId)setUserStories(rows=>rows.map(row=>row.id===item.id?{...row,seen:true}:row));
  }
  function setCurrentStoryItem(group,index,accountIndex=storyAccountIndex){
    const items=Array.isArray(group?.items)?group.items:[];
    if(!items.length)return;
    const nextIndex=Math.max(0,Math.min(items.length-1,index));
    const next=items[nextIndex];
    storyGenerationRef.current+=1;
    storyAdvancedRef.current=-1;
    setStoryAccountIndex(accountIndex);
    setStoryGroup(items);
    setStoryIndex(nextIndex);
    setStory(next);
    setStoryVideoProgress(0);
    setStoryHeld(false);
    setStoryManualPaused(false);
    setStoryInputFocused(false);
    setStoryDrag({x:0,y:0,active:false,transition:true});
    markStorySeen(next);
    announceStory("Story by "+(next.own?"you":next.name||"account")+", "+(nextIndex+1)+" of "+items.length+".");
  }
  function closeStoryViewer(message="",fromPop=false){
    if(storyHistoryRef.current&&!fromPop){
      try{window.history.back();return;}catch(error){}
    }
    storyHistoryRef.current=false;
    window.clearTimeout(storyHoldTimerRef.current);
    window.clearTimeout(storySwipeTimerRef.current);
    window.clearTimeout(storyTapRef.current.timer);
    setStoryDrag({x:0,y:0,active:false,transition:false});
    setStoryHeld(false);
    setStoryInputFocused(false);
    setStoryMenuOpen(false);
    setStoryDialog("");
    setStoryAddMode(false);
    setStory(null);
    setStoryGroup([]);
    setStoryIndex(0);
    setStoryVideoProgress(0);
    if(message)announceStory(message);
    go("/home");
  }
  function firstUnseenIndex(group){
    const items=Array.isArray(group?.items)?group.items:[];
    const index=items.findIndex(item=>!(storySeen[item.id]??!!item.seen));
    return index>=0?index:0;
  }
  function switchStoryAccount(direction,swipe=false){
    const nextAccountIndex=storyAccountIndex+direction;
    const reduceMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    window.clearTimeout(storySwipeTimerRef.current);
    if(nextAccountIndex<0){
      if(!swipe){
        setCurrentStoryItem(storyAccounts[storyAccountIndex]||{items:storyGroup},0,storyAccountIndex);
        return;
      }
      setStoryDrag({x:Math.min(120,window.innerWidth*.22),y:0,active:false,transition:true});
      storySwipeTimerRef.current=window.setTimeout(()=>setStoryDrag({x:0,y:0,active:false,transition:true}),reduceMotion?0:250);
      return;
    }
    if(nextAccountIndex>=storyAccounts.length){
      if(direction>0&&swipe&&!reduceMotion){
        setStoryManualPaused(true);
        setStoryDrag({x:-window.innerWidth,y:0,active:false,transition:true});
        storySwipeTimerRef.current=window.setTimeout(()=>closeStoryViewer(),250);
      }else if(direction>0)closeStoryViewer();
      else setStoryDrag({x:0,y:0,active:false,transition:true});
      return;
    }
    const nextGroup=storyAccounts[nextAccountIndex];
    const nextIndex=direction>0?firstUnseenIndex(nextGroup):nextGroup.items.length-1;
    setCurrentStoryItem(nextGroup,nextIndex,nextAccountIndex);
    if(swipe&&!reduceMotion){
      setStoryDrag({x:direction>0?window.innerWidth:-window.innerWidth,y:0,active:false,transition:false});
      window.requestAnimationFrame(()=>setStoryDrag({x:0,y:0,active:false,transition:true}));
    }else{
      setStoryDrag({x:0,y:0,active:false,transition:true});
    }
  }
  function openStoryGroup(group){
    const items=Array.isArray(group?.items)?group.items:[group];
    if(group?.own&&!items.length){
      startStoryPicker("home");
      return;
    }
    const accountIndex=Math.max(0,storyAccounts.findIndex(account=>account.id===group?.id));
    const firstUnseen=items.findIndex(item=>!(storySeen[item.id]??!!item.seen));
    setStoryMenuOpen(false);
    setStoryDialog("");
    setStoryInputFocused(false);
    setStoryWindowActive(!document.hidden);
    if(!storyHistoryRef.current){
      try{window.history.pushState({...window.history.state,nodemiaStoryViewer:true},"",window.location.href);storyHistoryRef.current=true;}catch(error){}
    }
    setCurrentStoryItem({...group,items},firstUnseen>=0?firstUnseen:0,accountIndex);
  }
  function advanceStory(expectedId=story?.id,expectedGeneration=storyGenerationRef.current){
    if(!story||expectedId!==story.id||expectedGeneration!==storyGenerationRef.current||storyAdvancedRef.current===expectedGeneration)return;
    storyAdvancedRef.current=expectedGeneration;
    const nextIndex=storyIndex+1;
    if(nextIndex<storyGroup.length){
      setCurrentStoryItem({items:storyGroup},nextIndex,storyAccountIndex);
      return;
    }
    switchStoryAccount(1,false);
  }
  function previousStory(){
    if(!story)return;
    if(storyIndex>0){
      setCurrentStoryItem({items:storyGroup},storyIndex-1,storyAccountIndex);
      return;
    }
    if(storyAccountIndex>0){
      switchStoryAccount(-1,false);
      return;
    }
    setCurrentStoryItem(storyAccounts[storyAccountIndex]||{items:storyGroup},0,storyAccountIndex);
  }
  function handleStoryZoneTap(clientX,width){
    const zone=clientX<width/3?"previous":"next";
    const now=Date.now();
    if(storyTapRef.current.timer&&now-storyTapRef.current.last<300){
      window.clearTimeout(storyTapRef.current.timer);storyTapRef.current.timer=null;storyTapRef.current.last=0;likeStory();return;
    }
    window.clearTimeout(storyTapRef.current.timer);
    storyTapRef.current.last=now;
    const storyId=story?.id,token=storyGenerationRef.current;
    storyTapRef.current.timer=window.setTimeout(()=>{
      storyTapRef.current.timer=null;storyTapRef.current.last=0;
      if(zone==="previous")previousStory();
      else advanceStory(storyId,token);
    },300);
  }
  function beginStoryPointer(event){
    if(!story||storyMenuOpen||sheet||storyDialog||storyAddMode||event.target?.closest?.("button,input,textarea,select,.nd-story-reply-form,.nd-story-owner-menu"))return;
    if(event.pointerType==="mouse"&&event.button!==0)return;
    const target=event.currentTarget;
    storyGestureRef.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,time:Date.now(),held:false,moved:false};
    setStoryDrag({x:0,y:0,active:true,transition:false});
    try{target.setPointerCapture?.(event.pointerId);}catch(error){}
    window.clearTimeout(storyHoldTimerRef.current);
    storyHoldTimerRef.current=window.setTimeout(()=>{
      if(storyGestureRef.current&&!storyGestureRef.current.moved){
        storyGestureRef.current.held=true;
        setStoryHeld(true);
      }
    },200);
  }
  function moveStoryPointer(event){
    const gesture=storyGestureRef.current;
    if(!gesture||gesture.pointerId!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    gesture.lastX=event.clientX;gesture.lastY=event.clientY;
    if(Math.abs(dx)>8||Math.abs(dy)>8){
      gesture.moved=true;
      window.clearTimeout(storyHoldTimerRef.current);
    }
    setStoryDrag({x:dx,y:dy,active:true,transition:false});
  }
  function endStoryPointer(event){
    const gesture=storyGestureRef.current;
    if(!gesture||gesture.pointerId!==event.pointerId)return;
    window.clearTimeout(storyHoldTimerRef.current);
    storyGestureRef.current=null;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,elapsed=Date.now()-gesture.time;
    if(gesture.held){
      setStoryHeld(false);
      setStoryDrag({x:0,y:0,active:false,transition:true});
      return;
    }
    const fastFlick=elapsed<220;
    const horizontal=Math.abs(dx)>60||(fastFlick&&Math.abs(dx)>42);
    const vertical=Math.abs(dy)>120||(fastFlick&&Math.abs(dy)>70);
    if(horizontal&&Math.abs(dx)>1.5*Math.abs(dy)){
      switchStoryAccount(dx<0?1:-1,true);
      return;
    }
    if(vertical&&dy>0){
      closeStoryViewer();
      return;
    }
    if(gesture.moved){
      setStoryDrag({x:0,y:0,active:false,transition:true});
      return;
    }
    const rect=event.currentTarget.getBoundingClientRect();
    handleStoryZoneTap(event.clientX-rect.left,rect.width);
    setStoryDrag({x:0,y:0,active:false,transition:false});
  }
  function cancelStoryPointer(){
    window.clearTimeout(storyHoldTimerRef.current);
    storyGestureRef.current=null;
    setStoryHeld(false);
    setStoryDrag({x:0,y:0,active:false,transition:true});
  }
  function toggleStoryPlayback(){
    setStoryManualPaused(value=>!value);
    const video=storyVideoRef.current;
    if(video){if(video.paused)video.play().catch(()=>{});else video.pause();}
  }
  function toggleStoryMute(){
    const next=!storyMuted;setSharedAudioMuted(next);setStoryMuted(next);setHomeVideoMuted(next);
    if(storyVideoRef.current)storyVideoRef.current.muted=next;
  }
  function startStoryPicker(origin="home"){
    setStoryMenuOpen(false);setStoryDialog("");setStoryAddMode(true);setStoryAddOrigin(origin);
    setCreateType(FLAGS.createFlow?"ordinary":"story");setSelectedMedia([]);setMultiSelect(true);setCreateCaption("");setCreateTitle("");setAddStoryToMood(false);
    setCreateDraft(createEmptyDraft("story",DESKTOP_MODE));
    if(DESKTOP_MODE)setSheet({kind:"create",title:"Create"});else go("/create/media");
  }
  function closeStoryMenu(restoreFocus=true){
    setStoryMenuOpen(false);
    if(restoreFocus)window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());
  }
  function addStoryToBoard(boardId){
    if(!story?.mediaItemId){setStoryDialog("");announceStory("This story has no saved media to add.");window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());return;}
    const current=moodBoardMedia[boardId]||[];
    if(!current.includes(story.mediaItemId)){
      setMoodBoardMedia(rows=>({...rows,[boardId]:[...(rows[boardId]||[]),story.mediaItemId]}));
      setMoodMediaIds(ids=>ids.includes(story.mediaItemId)?ids:[...ids,story.mediaItemId]);
      announceStory("Story added to "+(moodBoards.find(board=>board.id===boardId)?.name||"Mood board")+".");
    }
    setStoryDialog("");
    window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());
  }
  function dismissStoryDialog(){setStoryDialog("");window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());}
  function requestAddToMoodBoards(){
    closeStoryMenu(true);
    if(moodBoards.length>1){
      openSheet({title:"Add to Mood boards",render:()=> <div className="nd-story-board-picker">{moodBoards.map(board=><button type="button" key={board.id} onClick={()=>{setSheet(null);addStoryToBoard(board.id);}}>{board.name}</button>)}</div>,onClose:()=>window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus())});
      return;
    }
    if(moodBoards[0])addStoryToBoard(moodBoards[0].id);
  }
  function removeCurrentStory(){
    if(!story)return;
    setSheet(null);
    const current=story;
    const nextItems=storyGroup.filter(item=>item.id!==current.id);
    setStoryMenuOpen(false);setStoryDialog("");
    setUserStories(rows=>rows.filter(item=>item.id!==current.id));
    if(current.mediaItemId){
      const media=mediaItems.find(item=>item.id===current.mediaItemId);
      const stillUsedByStory=userStories.some(item=>item.id!==current.id&&item.mediaItemId===current.mediaItemId);
      const stillUsedByPost=postsAdded.some(post=>post.mediaUrl===media?.url||(post.mediaItems||[]).some(item=>item.id===current.mediaItemId));
      const stillSavedToBoard=Object.values(moodBoardMedia).some(ids=>(ids||[]).includes(current.mediaItemId));
      if(!stillUsedByStory&&!stillUsedByPost&&!stillSavedToBoard){
        releaseMediaReference(current.mediaItemId).catch(error=>console.warn("Could not release deleted story media:",error));
        if(media?.url?.startsWith("blob:"))URL.revokeObjectURL(media.url);
        if(media?.thumb?.startsWith("blob:")&&media.thumb!==media.url)URL.revokeObjectURL(media.thumb);
        setMediaItems(items=>items.filter(item=>item.id!==current.mediaItemId));
        setMoodMediaIds(ids=>ids.filter(id=>id!==current.mediaItemId));
        try{
          const request=indexedDB.open("nodemia-media",1);
          request.onsuccess=()=>{const db=request.result;if(db.objectStoreNames.contains("items")){const tx=db.transaction("items","readwrite");tx.objectStore("items").delete(current.mediaItemId);tx.oncomplete=()=>db.close();tx.onerror=()=>db.close();}else db.close();};
        }catch(error){}
      }
    }
    if(nextItems.length){
      const nextIndex=Math.min(storyIndex,nextItems.length-1);
      setCurrentStoryItem({items:nextItems},nextIndex,storyAccountIndex);
      announceStory("Story deleted.");
      window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus()));
    }else{
      closeStoryViewer("Story deleted.");
    }
  }
  function handleStoryTap(advanceSingle=true){
    const now=Date.now();
    if(storyTapRef.current.timer&&now-storyTapRef.current.last<300){
      window.clearTimeout(storyTapRef.current.timer);storyTapRef.current.timer=null;storyTapRef.current.last=0;likeStory();return;
    }
    window.clearTimeout(storyTapRef.current.timer);
    storyTapRef.current.last=now;
    storyTapRef.current.timer=window.setTimeout(()=>{
      storyTapRef.current.timer=null;storyTapRef.current.last=0;
      if(advanceSingle)advanceStory();
    },300);
  }
  function go(p){
    const target=normalizeRoutePath(p);
    if(popoverMenu)closeMenu();
    setGlobalError(null);
    setRoute(target);
    const nextHash="#"+target;
    if(window.location.hash!==nextHash)window.location.hash=nextHash;
  }
  function beginCreateFlow(format="post"){
    const normalized=format==="ordinary"?"post":format;
    setStoryAddMode(false);setSelectedMedia([]);setMultiSelect(true);setCreateErrors({});setMediaFileErrors([]);selectedUploadKeysRef.current.clear();
    setCreateType("ordinary");
    setCreateDraft(createEmptyDraft(normalized,DESKTOP_MODE));
    if(DESKTOP_MODE)setSheet({kind:"create",title:"Create"});else{setSheet(null);go("/create/media");}
  }
  function changeCreateFlowStep(nextStep){
    setCreateDraft(current=>({...current,step:nextStep,updatedAt:Date.now()}));
    if(!createDraft.dialogMode)go("/create/"+(nextStep==="select"?"media":nextStep));
  }

    function openAssistant(){
      const current=normalizeRoutePath(route).split("?")[0];
      if(current==="/publish")return;
      setAssistantMenu(false);
      if(DESKTOP_MODE){if(current!=="/assistant")assistantReturnRoute.current=current;setAssistantMinimized(false);setSheet(null);go("/assistant");return;}
      openSheet("assistant",{title:"nodemia AI",footer:<AssistantComposer onSubmit={submitAssistant} onMenu={()=>setAssistantMenu(v=>!v)} busy={assistantBusy}/>});
    }
  function minimizeAssistant(){
    if(!DESKTOP_MODE)return;
    setAssistantMinimized(true);setAssistantMenu(false);setSheet(null);
    go(assistantReturnRoute.current&&assistantReturnRoute.current!=="/assistant"?assistantReturnRoute.current:"/home");
  }
  function reopenAssistant(){
    const current=normalizeRoutePath(route).split("?")[0];
    if(current!=="/assistant")assistantReturnRoute.current=current;
    setAssistantMinimized(false);setAssistantMenu(false);go("/assistant");
  }
  async function restoreAssistantConversation(conversationId){
    if(!conversationId||assistantBusy)return;
    try{
      let payload=null;
      let useDirectFunction=false;
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token)throw new Error("Sign in again to open this conversation.");
        const response=await fetch("/api/ai?conversationId="+encodeURIComponent(conversationId),{
          cache:"no-store",
          headers:{Authorization:"Bearer "+token,Accept:"application/json"}
        });
        const serverPayload=await response.json().catch(()=>({}));
        if(response.ok){
          payload=serverPayload;
          assistantDirectModeRef.current=false;
        }else if(response.status>=500){
          useDirectFunction=true;
        }else{
          throw new Error(serverPayload.error||"This conversation could not be opened.");
        }
      }catch(error){
        if(/sign in again/i.test(String(error?.message||"")))throw error;
        useDirectFunction=true;
      }

      if(useDirectFunction||assistantDirectModeRef.current){
        const {data:directPayload,error:directError}=await supabase.functions.invoke("nodemia-ai",{
          body:{action:"history",conversationId}
        });
        if(directError){
          let details="";
          try{details=await directError.context?.json?.().then(result=>result?.error||result?.message||"").catch(()=> "");}catch(parseError){}
          throw new Error(details||directError.message||"The conversation could not be loaded directly.");
        }
        payload=directPayload;
        assistantDirectModeRef.current=true;
      }

      if(!payload?.conversation)throw new Error("Conversation not found.");
      setAssistantConversationId(conversationId);
      setAssistantMessages((Array.isArray(payload.messages)?payload.messages:[]).map(item=>({
        id:item.id,role:item.role,text:item.content,proposal:item.proposal||null
      })));
      try{window.localStorage.setItem("nodemia.ai.active."+user.id,conversationId);}catch(error){}
      setAssistantMenu(false);
      go("/assistant");
    }catch(error){
      notify(error?.message||"This conversation could not be opened.");
    }
  }

  async function submitAssistant(text,retryMessageId=""){
    const prompt=String(text||"").trim().slice(0,4000);
    if(!prompt||assistantRequestRef.current)return;
    const clientMessageId=retryMessageId||(window.crypto?.randomUUID?.()||"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,value=>{const random=Math.random()*16|0;return(value==="x"?random:(random&3|8)).toString(16);}));
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ShareSheet from "./share-sheet";
import MenuPopover from "./menu-popover";
import { openPicker, supportsCameraCapture } from "../lib/file-picker";
import { CHAT_LIMITS, attachmentDuplicateKey, validateChatAttachment, uploadChatAttachment } from "../lib/chat-attachments";
import ActionIcon from "./action-icon";
import { icon as renderIcon } from "./icon-system";
import { RichText } from "./rich-text";
import { getStoryPalette, STORY_PALETTE_FALLBACK, storyPaletteCache } from "../lib/story-palette";
import { getContacts, getRankedContacts, recordInteraction, buildShareLink } from "../lib/social-data";
import { getFollowingState, saveFollowingState, getDismissedSuggestions, dismissFollowSuggestion, getFollowSuggestions, resolveFollowId } from "../lib/follow-suggestions";
import { createImageVariants, makeMediaId, sha256Blob } from "../lib/media/image-compression";
import { normalizeAiProposal } from "../lib/ai/agent.js";
import { LIMITS } from "../lib/media/limits";
import { adjustMediaReferences, auditMediaStorage, configureMediaStorage, deleteMediaRecord, deleteObject, failMediaUpload, getMediaRecords, getUrl, getChatAttachmentUrl, getChatAttachmentPreviewUrl, deleteChatAttachmentObject, putMediaRecord, putObject, reserveMediaRecord } from "../lib/media/client-storage";
import ReferenceExperience from "./reference-experience";
import CreateStudioSteps from "./create-studio-steps";
import { uploadAudioFile } from "../lib/audio/upload";
import { syncAudioWithVideo, updateVisibleAudioCandidate, removeVisibleAudioCandidate, setSharedAudioMuted, stopSharedAudio } from "../lib/audio/shared-player";
import { saveCreateDraft, loadCreateDraft, saveCreateDraftBlob, clearCreateDraft } from "../lib/create-draft-store";
import { buildPostMessage, getButtonSets, getPostTemplates, savePostTemplates, getThreads, saveThreads, getThreadDrafts, saveThreadDrafts, getApprovedCatalogue, matchTrigger, isSafeUrl, addOwnerNotification, getBusinessTypePreset, BUSINESS_TYPE_PRESETS, validateButtonSet, publishButtonSet, rollbackButtonSet, unpublishButtonSet, aiProvider, normaliseTriggerText, saveButtonSets } from "../lib/chat-buttons";
import { renderBusinessMessage } from "./business-message";
import {
  readSocialBucket, writeSocialBucket, getSharedPosts, saveSharedPosts,
  getPostDrafts, savePostDrafts, getSavedPostIds, saveSavedPostIds,
  getScheduledPosts, saveScheduledPosts, getHiddenPostIds, saveHiddenPostIds,
  getMutedTopics, saveMutedTopics, getAudienceSettings, saveAudienceSettings,
  getPostOptions, savePostOptions, getNotificationItems, saveNotificationItems,
  getOrders, saveOrders, getBookings, saveBookings, getCartItems, saveCartItems, getFollowerHandles, saveFollowerHandles, mediaSafeMetadata
} from "../lib/social-store";
import {
  CHATS, COMMENTS, CONNECTIONS, DEFAULT_PROFILE, FEED_MODES, INTEGRATION_TABS,
  INTERESTS, NOTIFICATIONS, ORDER_STATUSES, POSTS, PRODUCTS, STUDIO_MODULES, STORIES,
} from "../lib/mock-data";

const APP_WORDMARK = "nodemia.";
const DEFAULT_FLAGS = Object.freeze({ createFlow: true, audio: false, publishSite: false, calls: false, aiAgent: false });
function createEmptyDraft(format = "post", dialogMode = false) {
  return { id: "draft-" + (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)), format, formatSelected: false, preselectedFormat: format !== "post", items: [], audio: null, details: {}, step: "select", dialogMode, updatedAt: Date.now() };
}
const SIDEBAR_SHOW_WORDMARK = false;
const SUPPORTED_MEDIA_TYPES = new Set([
  "image/jpeg","image/png","image/webp","image/gif","image/avif","image/svg+xml","image/heic","image/heif",
  "video/mp4","video/webm","video/quicktime","video/x-m4v"
]);

function checkThemeContrast(){
  if(typeof window==="undefined"||!document.body)return [];
  const styles=getComputedStyle(document.documentElement);
  const parse=value=>{
    try{const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;const ctx=canvas.getContext("2d");ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2);});}catch{return null;}
  };
  const luminance=value=>{const rgb=parse(value);return rgb?.[0]*.2126+rgb?.[1]*.7152+rgb?.[2]*.0722;};
  const ratio=(foreground,background)=>{const a=luminance(foreground),b=luminance(background);if(a==null||b==null)return 0;const high=Math.max(a,b),low=Math.min(a,b);return (high+.05)/(low+.05);};
  const get=key=>styles.getPropertyValue(key).trim();
  const checks=[
    ["--text on --bg",get("--text"),get("--bg"),4.5],
    ["--text on --surface-2",get("--text"),get("--surface-2"),4.5],
    ["--text-muted on --bg",get("--text-muted"),get("--bg"),4.5],
    ["--text-muted on --surface-2",get("--text-muted"),get("--surface-2"),4.5],
    ["--accent-bright on --bg",get("--accent-bright"),get("--bg"),4.5],
    ["--on-primary on --primary",get("--on-primary"),get("--primary"),4.5],
    ["--act-details on --surface",get("--act-details"),get("--surface"),4.5],
    ["--act-primary on --surface",get("--act-primary"),get("--surface"),4.5],
    ["--star on --surface",get("--star"),get("--surface"),4.5],
    ["--act-chat on --surface",get("--act-chat"),get("--surface"),3],
    ["--act-listen on --surface",get("--act-listen"),get("--surface"),3],
    ["--like on --surface",get("--like"),get("--surface"),3],
    ["black check on --verified", "#000000",get("--verified"),4.5],
    ...["green","teal","cyan","blue","indigo","violet","magenta","red","orange","amber","lime","slate"].map(tone=>["--act-"+tone+" on --surface",get("--act-"+tone),get("--surface"),3])
  ];
  const failures=checks.map(([name,foreground,background,minimum])=>({name,ratio:ratio(foreground,background),minimum})).filter(row=>row.ratio<row.minimum);
  if(failures.length)console.warn("[Nodemia] Theme contrast failures",failures);
  return failures;
}


function formatPostRelativeTime(createdAt, now) {
  const timestamp = new Date(createdAt).getTime();
  if (!createdAt || !Number.isFinite(timestamp) || !now) return "";
  const delta = (timestamp - now) / 1000;
  const absolute = Math.abs(delta);
  const units = [
    ["y", 31536000],
    ["mo", 2592000],
    ["w", 604800],
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
    ["s", 1]
  ];
  const [unit, seconds] = units.find(([, size]) => absolute >= size) || units[units.length - 1];
  const amount = Math.max(1, Math.floor(absolute / seconds));
  return delta > 0 ? "in " + amount + unit : amount + unit;
}

const SMOKE_MOOD_BOARD_FIXTURES = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true";
const DEFAULT_MOOD_BOARDS = [
  { id: "ui-ux", name: "UI | UX" },
  { id: "forms", name: "Forms" },
  { id: "photography", name: "Photography" },
  { id: "type", name: "Type" }
];
const PROFILE_PHOTO_SEED = "";
const OTHER_PROFILE_PHOTO = "";

const POST_TYPES = Object.freeze({
  ordinary: { label: "Just sharing", title: false, song: true, songRequired: false, tags: true, poll: true, prompt: true, location: true },
  story: { label: "Story", title: false, song: true, songRequired: false, tags: true, poll: false, prompt: false, location: true, expiresHours: 24 },
  product: { label: "Product", title: true, titleRequired: true, song: false, tags: false, poll: false, prompt: false, location: false, priceRequired: true, stockRequired: true, variants: true },
  hotel: { label: "Stay", title: true, titleRequired: true, song: false, tags: false, poll: false, prompt: false, location: true, locationRequired: true, priceRequired: true, amenities: true },
  music: { label: "Music", title: true, titleRequired: false, song: true, songRequired: true, tags: true, poll: true, prompt: true, artist: true },
  event: { label: "Event", title: true, titleRequired: true, song: true, songRequired: false, tags: true, poll: true, prompt: true, location: true, locationRequired: true, dateTime: true, ticketPrice: true },
  service: { label: "Service", title: true, titleRequired: false, song: false, tags: false, poll: false, prompt: false, location: true, startingPrice: true },
  education: { label: "Course", title: true, titleRequired: true, song: false, tags: true, poll: true, prompt: true, priceOptional: true }
});
const RWANDA_PLACES = ["Kigali","Rubavu","Musanze","Huye","Rusizi","Nyungwe","Akagera","Kayonza","Rwamagana","Nyagatare","Nyanza","Gisenyi","Kibuye","Lake Kivu","Kigali Convention Centre","Kigali Innovation City"];
const HOTEL_AMENITIES = ["Wi-Fi","Breakfast","Lake view","Parking","Pool","Restaurant","Airport pickup"];
const SONG_HOSTS = new Set(["open.spotify.com","spotify.com","youtube.com","www.youtube.com","youtu.be","music.youtube.com","music.apple.com","soundcloud.com","www.soundcloud.com"]);
function detectSongService(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || !SONG_HOSTS.has(url.hostname.toLowerCase())) return "";
    const host = url.hostname.toLowerCase();
    if (host.includes("spotify")) return "Spotify";
    if (host === "music.youtube.com") return "YouTube Music";
    if (host.includes("youtube") || host === "youtu.be") return "YouTube";
    if (host === "music.apple.com") return "Apple Music";
    if (host.includes("soundcloud")) return "SoundCloud";
    return "";
  } catch { return ""; }
}
function cleanPostText(value, limit) { return String(value || "").slice(0, limit); }
function normalizeSearch(value) { return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(); }



function normalizeRoutePath(value) {
  const raw = typeof value === "string" && value.trim() ? value.trim() : "/home";
  const queryAt = raw.indexOf("?");
  const pathname = queryAt >= 0 ? raw.slice(0, queryAt) : raw;
  const query = queryAt >= 0 ? raw.slice(queryAt) : "";
  const withSlash = pathname.startsWith("/") ? pathname : "/"+pathname;
  const normalized = withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
  return (normalized || "/home") + query;
}


class RouteErrorBoundary extends React.Component {
  constructor(p){super(p);this.state={error:null};}
  static getDerivedStateFromError(error){return {error};}
  componentDidCatch(error){this.props.onError?.(error);}
  render(){
    if(!this.state.error)return this.props.children;
    const e=this.state.error,d=(e?.message||String(e))+"\\n"+(e?.stack||"");
    return <div className="nd-error-card">
      <b>This page could not load</b>
      <p>A rendering error stopped this screen. Retry it or return to Home.</p>
      <button onClick={()=>this.setState({error:null},()=>this.props.onRetry?.())}>Reload screen</button>
      <button type="button" onClick={this.props.onHome}>Back to Home</button>
      <button type="button" onClick={()=>navigator.clipboard?.writeText(d)}>Copy error</button>
      <pre>{d}</pre>
    </div>;
  }
}

function AssistantComposer({onSubmit,onMenu,busy=false}) {
 const [draft,setDraft]=useState("");
 const [speechAvailable,setSpeechAvailable]=useState(false);
 const recognitionRef=useRef(null);
 useEffect(()=>{setSpeechAvailable(!!(window.SpeechRecognition||window.webkitSpeechRecognition));return()=>{try{recognitionRef.current?.stop();}catch{}};},[]);
 function dictate(continuous=false){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech)return;
  try{recognitionRef.current?.stop();}catch{}
  const recognition=new Speech(); recognition.lang=navigator.language||"en-US"; recognition.interimResults=false; recognition.continuous=continuous;
  recognition.onresult=event=>{const transcript=Array.from(event.results||[]).map(result=>result[0]?.transcript||"").join(" ").trim();if(transcript)setDraft(value=>(value?value.trimEnd()+" ":"")+transcript);};
  recognitionRef.current=recognition;
  try{recognition.start();}catch{}
 }
 return <form className="nd-assistant-composer" onSubmit={event=>{event.preventDefault();const text=draft.trim();if(text&&!busy){onSubmit(text);setDraft("");}}}>
  <button type="button" className="icon-btn icon-btn--soft" aria-label="More actions" onClick={onMenu} disabled={busy}><Icon name="plus" size={24}/></button>
  <input className="t-input" key="stable-ai-popup-input" value={draft} onChange={event=>setDraft(event.target.value)} placeholder="Ask nodemia AI" aria-label="Ask nodemia AI" autoComplete="off" disabled={busy}/>
  {speechAvailable?<button type="button" className="icon-btn icon-btn--soft" aria-label="Dictate text" title="Dictate text" onClick={()=>dictate(false)} disabled={busy}><Icon name="mic" size={24}/></button>:null}
  {draft.trim()?<button type="submit" className="icon-btn icon-btn--solid" aria-label="Send" title="Send" disabled={busy}><Icon name="arrow-up" size={24}/></button>:speechAvailable?<button type="button" className="icon-btn icon-btn--solid" aria-label="Start hands-free dictation" title="Start hands-free dictation" onClick={()=>dictate(true)} disabled={busy}><Icon name="audio-lines" size={24}/></button>:null}
 </form>;
}
function NewMessageComposer({contacts,onChoose,onSearch}) {
  const [query,setQuery]=useState("");
  const [remoteContacts,setRemoteContacts]=useState([]);
  const needle=normalizeSearch(query);
  useEffect(()=>{
    if(needle.length<2){setRemoteContacts([]);return;}
    let active=true;
    const timer=window.setTimeout(async()=>{
      try{
        const results=await onSearch(needle);
        if(active)setRemoteContacts(Array.isArray(results)?results:[]);
      }catch(error){if(active)setRemoteContacts([]);}
    },250);
    return()=>{active=false;window.clearTimeout(timer);};
  },[needle,onSearch]);
  const combined=[...(contacts||[]),...remoteContacts];
  const deduped=[...new Map(combined.map(contact=>[String(contact.id),contact])).values()];
  const matches=deduped.filter(contact=>!needle||normalizeSearch(contact.name+" "+contact.handle).includes(needle)).slice(0,30);
  return <div className="nd-new-message-picker">
    <label className="nd-new-message-search"><span>To</span><input aria-label="Search people and businesses" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search people and businesses…" autoComplete="off"/></label>
    <div className="nd-new-message-results">
      {matches.map(contact=><button type="button" key={contact.id} aria-label={"Message "+contact.name} onClick={()=>onChoose(contact)}>
        <span className={"nd-new-message-avatar tone-"+(contact.tone||"forest")}>{contact.initials||String(contact.name||"N").slice(0,2).toUpperCase()}</span>
        <span><strong>{contact.name}</strong><small>@{contact.handle||contact.id}</small></span><Icon name="arrowRight" size={18}/>
      </button>)}
      {!matches.length?<p className="nd-new-message-no-results">No matching contacts.</p>:null}
    </div>
  </div>;
}

function FloatingAssistantLauncher({onOpen}) {
  const [position,setPosition]=useState(null);
  const positionRef=useRef(null),pointerRef=useRef(null),suppressClickRef=useRef(false);
  const clamp=value=>({left:Math.max(12,Math.min(Math.max(12,window.innerWidth-76),Number(value?.left)||12)),top:Math.max(12,Math.min(Math.max(12,window.innerHeight-76),Number(value?.top)||12))});
  const update=value=>{positionRef.current=value;setPosition(value);};
  useEffect(()=>{
    let initial={left:Math.max(12,window.innerWidth-84),top:Math.max(12,window.innerHeight-84)};
    try{const saved=JSON.parse(window.localStorage.getItem("nodemia.assistant.position")||"null");if(saved&&Number.isFinite(Number(saved.left))&&Number.isFinite(Number(saved.top)))initial=saved;}catch(error){}
    update(clamp(initial));
    const resize=()=>update(clamp(positionRef.current||initial));
    window.addEventListener("resize",resize);return()=>window.removeEventListener("resize",resize);
  },[]);
  function down(event){
    if(event.button!==undefined&&event.button!==0)return;
    const rect=event.currentTarget.getBoundingClientRect(),origin=positionRef.current||{left:rect.left,top:rect.top};
    pointerRef.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:origin.left,top:origin.top,moved:false};
    try{event.currentTarget.setPointerCapture(event.pointerId);}catch(error){}
  }
  function move(event){
    const drag=pointerRef.current;if(!drag||drag.pointerId!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    drag.moved=true;update(clamp({left:drag.left+dx,top:drag.top+dy}));
  }
  function up(event){
    const drag=pointerRef.current;if(!drag||drag.pointerId!==event.pointerId)return;
    if(drag.moved){try{window.localStorage.setItem("nodemia.assistant.position",JSON.stringify(positionRef.current));}catch(error){}suppressClickRef.current=true;window.setTimeout(()=>{suppressClickRef.current=false;},300);}
    pointerRef.current=null;
  }
  return <button type="button" className="nd-assistant-float-launcher" style={position?{left:position.left,top:position.top,right:"auto",bottom:"auto"}:undefined} aria-label="Reopen nodemia AI" title="Drag to move · Click to open" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={event=>{if(suppressClickRef.current){suppressClickRef.current=false;event.preventDefault();return;}onOpen();}}>
    <span className="nd-assistant-float-mark">n</span><span className="nd-assistant-float-grip" aria-hidden="true">⋮⋮</span>
  </button>;
}

function SearchBar({ value, onChange, placeholder = "Search", rightAction, rightLabel = "Open saved items", onFocus=()=>{}, onBlur=()=>{}, onKeyDown, showClear=false, onClear=()=>{} }) {
  const [draft,setDraft]=useState(value||"");
  useEffect(()=>{setDraft(value||"");},[value]);
  useEffect(()=>{if(draft===(value||""))return;const timer=setTimeout(()=>onChange(draft),150);return()=>clearTimeout(timer);},[draft,value,onChange]);
  return <div className="nd-search-line nd-stable-search">
    <Icon name="search"/>
    <input key="stable-search-input" className="t-input" type="search" value={draft} onChange={e=>setDraft(e.target.value)} onFocus={onFocus} onKeyDown={onKeyDown} onBlur={()=>{onChange(draft);onBlur();}} placeholder={placeholder} autoComplete="off"/>
    {showClear&&draft?<button type="button" className="nd-search-clear" onClick={()=>{setDraft("");onChange("");onClear();}} aria-label="Clear search">Clear</button>:null}
    {rightAction?<button type="button" onClick={rightAction} aria-label={rightLabel}><Icon name="bookmark"/></button>:null}
  </div>;
}
function CaptionField(props) { return <Field {...props}/>; }
function AIInput({ value, onChange }) {
  const [draft,setDraft]=useState(value||"");
  useEffect(()=>{setDraft(value||"");},[value]);
  useEffect(()=>{if(draft===(value||""))return;const timer=setTimeout(()=>onChange(draft),180);return()=>clearTimeout(timer);},[draft,value,onChange]);
  return <input key="stable-ai-input" className="t-input" type="text" value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>onChange(draft)} placeholder="Ask nodemia AI…" autoComplete="off"/>;
}
function CommentInput({ initials, onSubmit, onNotify }) {
  const [draft,setDraft]=useState("");
  function submit(e){e.preventDefault();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  return <div className="nd-comment-composer">
    <div className="nd-emoji-bar">{["❤️","🔥","👏","😂","⚽","✨"].map(x=><button type="button" key={x} onClick={()=>setDraft(v=>v+x)}>{x}</button>)}</div>
    <form className="nd-sheet-input" onSubmit={submit}><Avatar initials={initials} size="xs"/><input key="stable-comment-input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Add a comment…" autoComplete="off"/><button type="button" onClick={()=>onNotify("Image picker opened.")}><Icon name="image"/></button><button type="button" onClick={()=>onNotify("GIF picker opened.")}>GIF</button><button type="submit" className="nd-composer-send" aria-label="Post comment"><Icon name="send"/></button><button type="button" className="nd-composer-mic" aria-label="Voice input"><Icon name="mic"/></button></form>
  </div>;
}
function StoryReplyInput({ onSubmit, liked=false, onLike=()=>{}, onFocus=()=>{}, onBlur=()=>{}, own=false, recipientName="creator", onMessage=()=>{}, onShare=()=>{}, shareDisabled=false }) {
  const [draft,setDraft]=useState("");
  const [pop,setPop]=useState(false);
  const hasDraft=!!draft.trim();
  function submit(e){e.preventDefault();e.stopPropagation();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  function stop(e){e.preventDefault();e.stopPropagation();}
  function toggleLike(e){stop(e);onLike();setPop(true);window.setTimeout(()=>setPop(false),220);}
  return <form className={"nd-story-reply-form"+(own?" is-own-story":"")} onSubmit={submit} onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
    <input key="stable-story-reply-input" value={draft} onChange={e=>setDraft(e.target.value)} onFocus={onFocus} onBlur={onBlur} placeholder={own?"Reply to story…":"Send message"} autoComplete="off" aria-label="Send message"/>
    {own?<><button type="button" className={"nd-story-like-button"+(liked?" is-liked":"")+(pop?" is-pop":"")} aria-label="Like story" aria-pressed={!!liked} onClick={toggleLike}><Icon name="heart" size={22}/></button><button type="submit" aria-label="Send story reply"><Icon name="send"/></button></>:hasDraft?
      <button type="submit" className="nd-story-send-message" aria-label="Send message"><Icon name="send" size={20}/></button>:
      <><button type="button" className={"nd-story-like-button"+(liked?" is-liked":"")+(pop?" is-pop":"")} aria-label="Like story" aria-pressed={!!liked} onClick={toggleLike}><Icon name="heart" size={22}/></button>
        <button type="button" className="nd-story-reply-action" aria-label={"Message "+recipientName} onClick={e=>{stop(e);onMessage();}}><Icon name="comment" size={27}/></button>
        <button type="button" className="nd-story-reply-action" aria-label="Share story" title={shareDisabled?"Sharing is disabled for close-friends stories":"Share story"} disabled={shareDisabled} onClick={e=>{stop(e);if(!shareDisabled)onShare();}}><Icon name="send" size={21}/></button></>}
  </form>;
}
function CommentSheet({ comments, initials, onAdd, onNotify, replyTag="" }) {
  return <>{replyTag?<div className="nd-comment-prompt-context"><small>Replying to prompt</small><b>{replyTag}</b></div>:null}<div className="nd-comment-items">{comments.map(c=><div className="nd-comment" key={c.id}><Avatar initials={c.initials} tone={c.tone} size="xs"/><div><strong>@{c.handle} <small>{c.time}</small>{c.pinned?<span className="nd-comment-pin">⌖</span>:null}{c.author?<em>Author</em>:null}</strong><p className="prose">{c.text}</p><div><button type="button" onClick={()=>onNotify("Reply selected.")}>Reply</button><button type="button" onClick={()=>onNotify("Translation shown in demo.")}>See translation</button></div>{c.replies?.[0]?<aside>↳ @{c.replies[0].handle}: {c.replies[0].text}</aside>:null}{c.replies?.length>1?<button className="nd-more-replies" onClick={()=>onNotify("More replies expanded.")}>View {c.replies.length-1} more replies</button>:null}</div><button type="button" onClick={()=>onNotify("Comment liked.")}>♡ {c.likes}</button></div>)}</div><CommentInput initials={initials} onNotify={onNotify} onSubmit={onAdd}/></>;
}
function ChatComposer({ value = "", focusAtEnd = false, canSend = false, menuOpen = false, onDraftChange = () => {}, onSubmit, onAttach, onMenuKeyDown }) {
  const inputRef=useRef(null);
  const recognitionRef=useRef(null);
  const [speechAvailable,setSpeechAvailable]=useState(false);
  useEffect(()=>{setSpeechAvailable(!!(window.SpeechRecognition||window.webkitSpeechRecognition));return()=>{try{recognitionRef.current?.stop();}catch{}};},[]);
  useEffect(()=>{
    if(!focusAtEnd||!value)return;
    const frame=window.requestAnimationFrame(()=>{const input=inputRef.current;if(!input)return;input.focus();const end=input.value.length;input.setSelectionRange(end,end);});
    return ()=>window.cancelAnimationFrame(frame);
  },[focusAtEnd]);
  function dictate(continuous=false){
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech)return;
    try{recognitionRef.current?.stop();}catch{}
    const recognition=new Speech(); recognition.lang=navigator.language||"en-US"; recognition.interimResults=false; recognition.continuous=continuous;
    recognition.onresult=event=>{const transcript=Array.from(event.results||[]).map(result=>result[0]?.transcript||"").join(" ").trim();if(transcript)onDraftChange((value?String(value).trimEnd()+" ":"")+transcript);};
    recognitionRef.current=recognition;
    try{recognition.start();}catch{}
  }
  function submit(event){event.preventDefault();const text=String(value||"").trim();if(!text&&!canSend)return;onSubmit(text);onDraftChange("");}
  return <form className="nd-chat-composer" onSubmit={submit}>
    <button type="button" className="nd-composer-icon nd-composer-attach icon-btn icon-btn--soft" onPointerDown={event=>event.preventDefault()} onClick={event=>onAttach?.({anchor:event.currentTarget,input:inputRef.current})} aria-label="Attach" aria-haspopup="menu" aria-expanded={!!menuOpen}><Icon name="plus" size={16}/></button>
    <input ref={inputRef} className="t-input" value={value} onChange={event=>onDraftChange(event.target.value)} onKeyDown={onMenuKeyDown} placeholder="Message…" autoComplete="off" aria-label="Message"/>
    {speechAvailable?<button type="button" className="nd-composer-icon nd-composer-mic icon-btn icon-btn--soft" onClick={()=>dictate(false)} aria-label="Dictate message" title="Dictate message"><Icon name="mic" size={16}/></button>:null}
    {String(value||"").trim()||canSend?<button type="submit" className="nd-composer-icon nd-send-message icon-btn icon-btn--solid" aria-label="Send message" disabled={!String(value||"").trim()&&!canSend}><Icon name="arrow-up" size={16}/></button>:speechAvailable?<button type="button" className="nd-composer-icon nd-send-message icon-btn icon-btn--solid" aria-label="Start hands-free dictation" title="Start hands-free dictation" onClick={()=>dictate(true)}><Icon name="audio-lines" size={16}/></button>:null}
  </form>;
}
function ProfileHeader({ handle, name, bio, location, initials, profilePhoto, coverPhoto, coverBlur = 16, own = false, verified = false, followers = "0", following = "0", posts = "0", isFollowing = false, onAccount, onMenu, onPhoto, onEdit, onShare, onCustomize, onFollow, onSayHi }) {
  const cover = coverPhoto || profilePhoto;
  return <section className="nd-profile-hero">
    <div className="nd-profile-cover">{cover?<img src={cover} alt="" onError={e=>{e.currentTarget.style.display="none";}} style={{filter:"blur("+coverBlur+"px)",transform:"scale(1.15)"}}/>:<div className="nd-profile-cover-fallback"/>}<div className="nd-profile-cover-overlay"/></div>
    <div className="nd-profile-mobile-layout">
      <div className="nd-profile-top">{own?<><button onClick={onAccount}>@{handle} ▾</button><div><button className="nd-profile-menu" onClick={()=>window.location.hash="#/create/media"} aria-label="Create post"><Icon name="plus" size={24}/></button><button className="nd-profile-menu" onClick={onMenu} aria-label="Profile menu"><Icon name="menu" size={25}/></button></div></>:<span>@{handle}</span>}</div>{own?<button className="nd-photo-camera nd-cover-camera-mobile" onClick={()=>onPhoto("cover","camera")} aria-label="Change cover photo">⌖</button>:null}
      <div className="nd-profile-avatar-wrap"><button type="button" className="nd-profile-avatar" onClick={()=>own&&onPhoto("profile","gallery")} aria-label="Choose profile photo">{profilePhoto?<img src={profilePhoto} alt={name+" profile photo"} onError={e=>{e.currentTarget.style.display="none";}}/>:<Avatar initials={initials} tone="sunset" size="xl"/>}</button>{own?<button className="nd-photo-camera nd-avatar-camera" onClick={()=>onPhoto("profile","gallery")} aria-label="Change profile photo">⌖</button>:null}</div>
      <h1>{name} {verified?<Verified/>:null}</h1>
      <p className="nd-profile-bio nd-profile-bio-compact prose">{String(bio||"").trim()||"Add a short bio"}</p>
      <div className="nd-profile-stats"><span><b>{posts}</b><small>Posts</small></span><span><b>{followers}</b><small>Followers</small></span><span><b>{following}</b><small>Following</small></span></div>
      <div className="nd-profile-buttons">{own?<><Button variant="accent" onClick={onEdit}>Edit profile</Button><Button variant="white" onClick={()=>window.location.hash="#/studio"}>Business Studio</Button></>:<><Button variant={isFollowing?"outline":"accent"} onClick={onFollow}>{isFollowing?"Following":"Follow"}</Button><Button variant="white" onClick={onSayHi}>Say hi</Button></>}</div>
    </div>
    <div className="nd-profile-desktop-layout">
      <div className="nd-profile-desktop-top">{own?<><button onClick={onAccount}>@{handle} ▾</button><button onClick={onMenu} aria-label="Profile menu"><Icon name="menu" size={26}/></button></>:<span>@{handle}</span>}</div>
      <div className="nd-profile-desktop-row">
        <div className="nd-profile-desktop-avatar">{profilePhoto?<img src={profilePhoto} alt={name+" profile photo"}/>:<Avatar initials={initials} tone="sunset" size="xl"/>}{own?<button className="nd-photo-camera" onClick={()=>onPhoto("profile","camera")}>⌖</button>:null}</div>
        <div className="nd-profile-desktop-details"><h1>{name} {verified?<Verified/>:null}</h1><b>@{handle}</b><p className="nd-profile-bio-compact prose">{String(bio||"").trim()||"Add a short bio"}</p></div>
        <div className="nd-profile-desktop-actions"><div className="nd-profile-stats"><span><b>{posts}</b><small>Posts</small></span><span><b>{followers}</b><small>Followers</small></span><span><b>{following}</b><small>Following</small></span></div><div className="nd-profile-buttons">{own?<><Button variant="accent" onClick={onEdit}>Edit profile</Button><Button variant="white" onClick={()=>window.location.hash="#/studio"}>Business Studio</Button></>:<><Button variant={isFollowing?"outline":"accent"} onClick={onFollow}>{isFollowing?"Following":"Follow"}</Button><Button variant="white" onClick={onSayHi}>Say hi</Button></>}</div></div>
      </div>
      {own?<button className="nd-photo-camera nd-cover-camera" onClick={()=>onPhoto("cover","camera")} aria-label="Change cover photo">⌖ Change cover</button>:null}
    </div>
  </section>;
}
function CropEditor({ crop, onChange, onSave, onCancel }) {
  const drag = useRef(null);
  const ratio = crop.kind==="profile" ? "1 / 1" : "16 / 10";
  return <div className="nd-crop-editor">
    <div className={"nd-crop-preview "+(crop.kind==="cover"?"is-cover":"is-avatar")} style={{aspectRatio:ratio,touchAction:"none"}} onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,ox:crop.x||0,oy:crop.y||0};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!drag.current)return;onChange({...crop,x:drag.current.ox+(e.clientX-drag.current.x),y:drag.current.oy+(e.clientY-drag.current.y)});}} onPointerUp={()=>{drag.current=null;}}>
      <img src={crop.src} alt="Crop preview" style={{transform:"translate("+crop.x+"px,"+crop.y+"px) scale("+crop.zoom+")",filter:crop.kind==="cover"?"blur("+crop.blur+"px)":"none"}}/>
    </div>
    <p>Drag to reposition. Use the slider to zoom and frame your photo.</p>
    <label>Zoom <input type="range" min="1" max="3" step=".01" value={crop.zoom} onChange={e=>onChange({...crop,zoom:Number(e.target.value)})}/></label>
    {crop.kind==="cover"?<label>Cover blur <input type="range" min="0" max="20" step="1" value={crop.blur} onChange={e=>onChange({...crop,blur:Number(e.target.value)})}/></label>:null}
    <div className="nd-inline-actions"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button onClick={onSave}>Save photo</Button></div>
  </div>;
}

function Icon({ name, size = 21, filled = false, className = "" }) {
  return renderIcon(name, { size, filled: filled || /(?:Fill|Active)$/.test(name), className });
}
function formatAttachmentBytes(value){
  const bytes=Math.max(0,Number(value)||0);
  if(bytes<1024)return bytes+" B";
  if(bytes<1024*1024)return (bytes/1024).toFixed(1)+" KB";
  return (bytes/(1024*1024)).toFixed(1)+" MB";
}
function formatAttachmentDuration(value){
  const seconds=Math.max(0,Math.floor(Number(value)||0));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}
function ChatAttachmentMedia({attachment}){
  const [urls,setUrls]=useState({src:"",poster:"",error:""});
  useEffect(()=>{
    let active=true;
    setUrls({src:"",poster:"",error:""});
    Promise.all([
      getChatAttachmentPreviewUrl(attachment.mediaId,3600),
      attachment.previewKey&&attachment.previewKey!==attachment.mediaId
        ?getChatAttachmentPreviewUrl(attachment.previewKey,3600)
        :Promise.resolve("")
    ]).then(([src,poster])=>{
      if(active)setUrls({src:src||"",poster:poster||"",error:""});
    }).catch(error=>{
      if(active)setUrls({src:"",poster:"",error:error?.message||"Attachment unavailable"});
    });
    return ()=>{active=false;};
  },[attachment.mediaId,attachment.previewKey,attachment.name]);
  if(attachment.kind==="image"){
    return urls.src
      ?<img src={urls.src} alt={attachment.name||"Attached image"} loading="lazy" style={attachment.width&&attachment.height?{aspectRatio:attachment.width+" / "+attachment.height}:undefined}/>
      :<span className="nd-message-media-loading" role="status">{urls.error||"Loading image…"}</span>;
  }
  return urls.src
    ?<><video src={urls.src} poster={urls.poster||undefined} controls playsInline preload="none" aria-label={"Play "+(attachment.name||"video")}/><span className="nd-message-video-duration">{formatAttachmentDuration(attachment.durationSec)}</span></>
    :<span className="nd-message-media-loading" role="status">{urls.error||"Loading video…"}</span>;
}
function AIReplyActions({ messageId, sourceText, writing = false, onRegenerate }) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [reading, setReading] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [shareAvailable, setShareAvailable] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const copyTimer = useRef(null);
  const messageKey = "nodemia.ai-feedback:" + String(messageId || "reply");
  useEffect(() => {
    try { setFeedback(window.localStorage.getItem(messageKey) || ""); } catch {}
    setSpeechAvailable(!!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function");
    setShareAvailable(typeof navigator.share === "function" || !!navigator.clipboard?.writeText || document.queryCommandSupported?.("copy") === true);
    return () => { window.clearTimeout(copyTimer.current); try { window.speechSynthesis?.cancel(); } catch {} };
  }, [messageKey]);
  async function copyReply() {
    try {
      const value=String(sourceText||"");
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const field=document.createElement("textarea");
        field.value=value; field.setAttribute("readonly",""); field.style.position="fixed"; field.style.opacity="0";
        document.body.appendChild(field); field.select();
        const ok=document.execCommand("copy"); field.remove();
        if(!ok)throw new Error("Clipboard unavailable");
      }
      setCopied(true); window.clearTimeout(copyTimer.current); copyTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch { setCopied(false); }
  }
  async function shareReply() {
    const value = String(sourceText || "");
    try { if (typeof navigator.share === "function") { await navigator.share({ title: "Nodemia AI reply", text: value }); return; } }
    catch (error) { if (error?.name === "AbortError") return; }
    await copyReply();
  }
  function toggleSpeech() {
    if (!speechAvailable) return;
    if (reading) { window.speechSynthesis.cancel(); setReading(false); return; }
    const utterance = new window.SpeechSynthesisUtterance(String(sourceText || ""));
    utterance.onend = () => setReading(false); utterance.onerror = () => setReading(false); setReading(true); window.speechSynthesis.speak(utterance);
  }
  function vote(value) {
    const next = feedback === value ? "" : value; setFeedback(next);
    try { if (next) window.localStorage.setItem(messageKey, next); else window.localStorage.removeItem(messageKey); } catch {}
  }
  async function regenerate() {
    if(!onRegenerate||regenerating)return;
    setRegenerating(true);
    try { await onRegenerate(); } finally { setRegenerating(false); }
  }
  if (writing) return null;
  return <div className="ai-reply-actions" role="group" aria-label="AI reply actions">
    <button type="button" className="icon-btn" aria-label={copied ? "Copied reply" : "Copy reply"} title={copied ? "Copied" : "Copy"} onClick={copyReply}><Icon name={copied ? "check" : "copy"} size={20}/></button>
    {shareAvailable ? <button type="button" className="icon-btn" aria-label="Share reply" title="Share (copies when native sharing is unavailable)" onClick={shareReply}><Icon name="share" size={20}/></button> : null}
    {speechAvailable ? <button type="button" className="icon-btn" aria-label={reading ? "Stop reading reply" : "Read reply aloud"} title={reading ? "Stop reading" : "Read aloud"} onClick={toggleSpeech}><Icon name={reading ? "square" : "volume-2"} size={20}/></button> : null}
    <button type="button" className="icon-btn" aria-label="Good reply" aria-pressed={feedback === "up"} title="Good reply" onClick={() => vote("up")}><Icon name="thumbs-up" size={20} filled={feedback === "up"}/></button>
    <button type="button" className="icon-btn" aria-label="Bad reply" aria-pressed={feedback === "down"} title="Bad reply" onClick={() => vote("down")}><Icon name="thumbs-down" size={20} filled={feedback === "down"}/></button>
    <button type="button" className="icon-btn" aria-label="Regenerate AI reply" title={onRegenerate?"Regenerate":"Regeneration unavailable: this build has no free-text reply provider"} disabled={!onRegenerate||regenerating} onClick={regenerate}><Icon name="refresh-cw" size={20}/></button>
  </div>;
}
function Avatar({ initials="ND", tone="forest", size="md", photo="" }) { return <span className={"nd-avatar nd-avatar-"+tone+" nd-avatar-"+size}>{photo?<img src={photo} alt="" loading="lazy"/>:initials}</span>; }
function Verified() { return <i className="nd-verified"><Icon name="check" size={10}/></i>; }
function Wordmark() { return <span className="nd-wordmark">nodemia<span>.</span></span>; }
function Button({ children, onClick, variant="primary", className="", disabled=false, type="button" }) { return <button type={type} disabled={disabled} onClick={onClick} className={"nd-btn t-btn nd-btn-"+variant+" "+className}>{children}</button>; }
function Chip({ children, active=false, onClick }) { return <button className={"nd-chip t-chip"+(active?" is-active":"")} onClick={onClick}>{children}</button>; }
function Toggle({ checked, onChange, label }) { return <button type="button" role="switch" aria-label={label||"Toggle"} aria-checked={checked} className={"nd-toggle"+(checked?" is-on":"")} onClick={()=>onChange(!checked)}><i/></button>; }
function Card({ children, className="" }) { return <section className={"nd-card "+className}>{children}</section>; }
function Title({ title, action, onAction }) { return <div className="nd-section-title"><h2 className={/^[A-Z][A-Z\s&]+$/.test(String(title||""))?"t-section":""}>{title}</h2>{action?<button className="t-btn" onClick={onAction}>{action}</button>:null}</div>; }
function Header({ title, subtitle, onBack, action, onAction, onMenu, onNew, onMore }) { const appbar=/^(Settings(?: and activity)?|Search|Notifications|Messages|Chats|Business Studio|AI Studio|Chat buttons|nodemia AI|AI sales agent)$/i.test(String(title||"")); const safeMenu=onMenu||(()=>{}); const leftAction=onBack||safeMenu; return <header className="nd-screen-header">{(onBack||appbar)?<button type="button" className="nd-back icon-btn icon-btn--soft" onClick={leftAction} aria-label={onBack?"Back":"Open menu"} title={onBack?"Back":"Menu"}><Icon name={onBack?"chevron-left":"align-left"} size={24}/></button>:null}<div><h1 className={appbar?"t-appbar":"t-title"}>{title}</h1>{subtitle?<p>{subtitle}</p>:null}</div>{appbar?<div className="icon-pill nd-header-icon-pill"><button type="button" className="icon-btn" aria-label="New message" title="New message" onClick={onNew||onAction||(()=>{})}><Icon name="square-pen" size={24}/></button><button type="button" className="icon-btn" aria-label="More options" title="More" onClick={onMore||safeMenu}><Icon name="ellipsis-vertical" size={24}/></button></div>:action?<button className="nd-header-action t-btn" onClick={onAction}>{action}</button>:null}</header>; }
function Field({ label, value, onChange, placeholder, type="text", multiline=false, hint }) {
  const [draft,setDraft]=useState(value==null?"":String(value));
  useEffect(()=>{setDraft(value==null?"":String(value));},[value]);
  useEffect(()=>{const current=value==null?"":String(value);if(draft===current)return;const timer=setTimeout(()=>onChange(draft),160);return()=>clearTimeout(timer);},[draft,value,onChange]);
  const inputProps={value:draft,onChange:e=>setDraft(e.target.value),onBlur:()=>onChange(draft),placeholder};
  return <label className="nd-field"><span>{label}</span>{multiline?<textarea rows={3} {...inputProps}/>:<input type={type} {...inputProps}/>}{hint?<small className="t-note">{hint}</small>:null}</label>;
}
function Callout({ children, warning=false }) { return <div className={"nd-callout"+(warning?" is-warning":"")}>{children}</div>; }
function Empty({ title, text, action, onAction }) { return <div className="nd-empty"><span>✦</span><strong>{title}</strong><p>{text}</p>{action?<Button onClick={onAction}>{action}</Button>:null}</div>; }
function Money({ value }) { return <>{Number(value||0).toLocaleString("en-US")} RWF</>; }

const homeVideoRegistry = new Map();
let activeHomeVideoRecord = null;

function syncHomeVideoPlayback() {
  if (typeof document !== "undefined" && document.hidden) {
    homeVideoRegistry.forEach(record => record.pause());
    activeHomeVideoRecord = null;
    return;
  }
  const candidates = Array.from(homeVideoRegistry.values())
    .filter(record => record.autoplayAllowed && record.ratio >= .6 && !record.userPaused)
    .sort((a,b) => b.ratio - a.ratio);
  let winner = candidates[0] || null;
  if (activeHomeVideoRecord && activeHomeVideoRecord.ratio >= .4 && !activeHomeVideoRecord.userPaused &&
      (!winner || activeHomeVideoRecord.ratio >= winner.ratio)) {
    winner = activeHomeVideoRecord;
  }
  if (!winner) {
    homeVideoRegistry.forEach(record => record.pause());
    activeHomeVideoRecord = null;
    return;
  }
  homeVideoRegistry.forEach(record => {
    if (record !== winner) record.pause();
  });
  activeHomeVideoRecord = winner;
  winner.play();
}

function HomeVideo({ url, poster, ratio, muted, onMutedChange, audio=null, onOpenInReels=()=>{}, onMediaDimensions=()=>{} }) {
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const recordRef = useRef(null);
  const mutedRef = useRef(muted);
  const hideTimerRef = useRef(null);
  const videoTapRef=useRef({lastAt:0,x:0,y:0,timer:null});
  const [autoplayAllowed, setAutoplayAllowed] = useState(true);
  const [manualPlaybackStarted, setManualPlaybackStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playBlocked, setPlayBlocked] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  if (!recordRef.current) recordRef.current = {ratio:0,userPaused:false,autoplayAllowed:true,video:null,play:null,pause:null};
  mutedRef.current = muted;

  const formatTime = value => {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2,"0");
  };
  const revealControls = () => {
    setControlsVisible(true);
    window.clearTimeout(hideTimerRef.current);
    if (playing && !seeking && !hasFocus) {
      hideTimerRef.current = window.setTimeout(() => {
        if (!seeking && !hasFocus) setControlsVisible(false);
      }, 3000);
    }
  };
  const playVideo = (manual = false) => {
    const record = recordRef.current;
    const video = videoRef.current;
    if (!video) return;
    if (manual) {
      setManualPlaybackStarted(true);
      record.userPaused = false;
      homeVideoRegistry.forEach(other => { if (other !== record) other.pause(); });
      activeHomeVideoRecord = record;
      video.muted = mutedRef.current;
      setControlsVisible(true);
    }
    const result = video.play();
    if (result && typeof result.then === "function") {
      result.then(() => {
        setPlaying(true);
        setPlayBlocked(false);
      }).catch(() => {
        setPlaying(false);
        setPlayBlocked(true);
        setControlsVisible(true);
      });
    }
  };
  const pauseVideo = (manual = false) => {
    const record = recordRef.current;
    if (manual) {
      record.userPaused = true;
      if (activeHomeVideoRecord === record) activeHomeVideoRecord = null;
    }
    videoRef.current?.pause();
    setPlaying(false);
    setControlsVisible(true);
    if (manual) syncHomeVideoPlayback();
  };
  const videoPointerDown=event=>{
    if(event.target.closest(".nd-home-video-controls,button,input,a"))return;
    videoTapRef.current.down={x:event.clientX,y:event.clientY};
  };
  const videoPointerUp=event=>{
    if(event.target.closest(".nd-home-video-controls,button,input,a"))return;
    const down=videoTapRef.current.down||{x:event.clientX,y:event.clientY};
    if(Math.hypot(event.clientX-down.x,event.clientY-down.y)>30)return;
    const now=Date.now(),previous=videoTapRef.current;
    if(previous.lastAt&&now-previous.lastAt<=300&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=30){
      window.clearTimeout(previous.timer);previous.lastAt=0;
      onOpenInReels(videoRef.current?.currentTime||0);return;
    }
    window.clearTimeout(previous.timer);
    previous.lastAt=now;previous.x=event.clientX;previous.y=event.clientY;
    previous.timer=window.setTimeout(()=>{videoTapRef.current.lastAt=0;revealControls();},250);
  };
  const togglePlayback = event => {
    event.stopPropagation();
    if (videoRef.current?.paused) playVideo(true);
    else pauseVideo(true);
    revealControls();
  };
  const toggleControls = () => {
    if (playing && controlsVisible && !seeking && !hasFocus) {
      window.clearTimeout(hideTimerRef.current);
      setControlsVisible(false);
    } else {
      revealControls();
    }
  };
  const scheduleHide = () => {
    window.clearTimeout(hideTimerRef.current);
    if (!playing || seeking || hasFocus) return;
    hideTimerRef.current = window.setTimeout(() => {
      if (!seeking && !hasFocus) setControlsVisible(false);
    }, 3000);
  };
  const toggleFullscreen = async event => {
    event.stopPropagation();
    const video = videoRef.current;
    const wrapper = wrapRef.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen?.();
      else if (wrapper?.requestFullscreen) await wrapper.requestFullscreen();
      else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    } catch(e) {
      if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    }
    revealControls();
  };

  useEffect(() => {
    const video = videoRef.current;
    const wrapper = wrapRef.current;
    if (!video || !wrapper) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = !!navigator.connection?.saveData;
    const allowed = !reduced && !saveData;
    setAutoplayAllowed(allowed);
    setControlsVisible(false);

    const record = recordRef.current;
    record.video = video;
    record.autoplayAllowed = allowed;
    record.play = () => {
      if (!record.autoplayAllowed || record.userPaused || !video.paused) return;
      video.muted = mutedRef.current;
      const result = video.play();
      if (result && typeof result.then === "function") {
        result.then(() => {
          setPlaying(true);
          setPlayBlocked(false);
        }).catch(() => {
          setPlaying(false);
          setPlayBlocked(true);
          setControlsVisible(true);
        });
      }
    };
    record.pause = () => {
      if (!video.paused) video.pause();
      setPlaying(false);
    };
    homeVideoRegistry.set(record, record);

    const root = wrapper.closest(".nd-app-viewport");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        record.ratio = entry.intersectionRatio;
        if (record.ratio < .4) record.userPaused = false;
      });
      syncHomeVideoPlayback();
    }, {root,threshold:[0,.4,.6,.8,1]});
    observer.observe(wrapper);
    const onVisibility = () => syncHomeVideoPlayback();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(hideTimerRef.current);
      homeVideoRegistry.delete(record);
      if (activeHomeVideoRecord === record) activeHomeVideoRecord = null;
      video.pause();
      syncHomeVideoPlayback();
    };
  }, [url]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = muted;
      if (audio) video.volume = Math.max(0,Math.min(1,Number(audio.volumeOriginal ?? 100)/100));
    }
    if (recordRef.current) recordRef.current.autoplayAllowed = autoplayAllowed;
  }, [muted,autoplayAllowed,audio?.volumeOriginal]);

  useEffect(() => {
    const video = videoRef.current;
    if (!audio || !playing || !video) return;
    return syncAudioWithVideo(video,audio,muted);
  }, [url,audio?.id,audio?.startSec,audio?.clipSec,audio?.volumeAdded,muted,playing]);

  useEffect(() => {
    scheduleHide();
    return () => window.clearTimeout(hideTimerRef.current);
  }, [playing,controlsVisible,seeking,hasFocus]);

  return <div ref={wrapRef} className={"nd-home-video-wrap"+(controlsVisible?" controls-visible":"")+(playBlocked?" is-play-blocked":"")+(!autoplayAllowed&&!manualPlaybackStarted?" is-autoplay-disabled":"")} style={{aspectRatio:ratio||"4 / 5",touchAction:"manipulation"}}
    onPointerDown={videoPointerDown} onPointerUp={videoPointerUp}
    onFocusCapture={()=>{setHasFocus(true);revealControls();}}
    onBlurCapture={()=>window.setTimeout(()=>{const focused=!!wrapRef.current?.contains(document.activeElement);setHasFocus(focused);if(!focused)scheduleHide();},0)}>
    <video ref={videoRef} className="nd-home-video" src={url} poster={poster||undefined} muted={muted} loop playsInline preload="metadata"
      onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
      onLoadedMetadata={e=>{setDuration(e.currentTarget.duration||0);onMediaDimensions(e.currentTarget.videoWidth,e.currentTarget.videoHeight);}}
      onTimeUpdate={e=>{setCurrentTime(e.currentTarget.currentTime||0);setDuration(e.currentTarget.duration||0);}}
      onError={()=>{setPlayBlocked(true);setControlsVisible(true);}}/>
    <div className={"nd-home-video-controls"+(controlsVisible||!autoplayAllowed||playBlocked?" is-visible":"")} onClick={e=>e.stopPropagation()}>
      <button type="button" className="nd-home-video-center" aria-label={playing?"Pause video":"Play video"} onClick={togglePlayback}>
        <Icon name={playing?"pause":"play"} size={28}/>
      </button>
      <div className="nd-home-video-bottom">
        <span className="nd-home-video-time">{formatTime(currentTime)}</span>
        <input type="range" className="nd-home-video-seek" aria-label="Seek video" min="0" max={duration||0} step="0.1" value={Math.min(currentTime,duration||0)}
          onPointerDown={()=>{setSeeking(true);revealControls();}} onPointerUp={()=>{setSeeking(false);scheduleHide();}}
          onTouchStart={()=>{setSeeking(true);revealControls();}} onTouchEnd={()=>{setSeeking(false);scheduleHide();}}
          onChange={e=>{const time=Number(e.target.value);setCurrentTime(time);if(videoRef.current)videoRef.current.currentTime=time;}}/>
        <span className="nd-home-video-time">{formatTime(duration)}</span>
        <button type="button" className="nd-home-video-control" aria-label={muted?"Unmute video":"Mute video"} onClick={e=>{e.stopPropagation();const next=!muted;setSharedAudioMuted(next);onMutedChange(next);revealControls();}}><Icon name={muted?"volumeMute":"volume"} size={19}/></button>
        <button type="button" className="nd-home-video-control" aria-label="Toggle fullscreen" onClick={toggleFullscreen}><Icon name="fullscreen" size={19}/></button>
      </div>
    </div>
  </div>;
}

function AudioImagePlayer({ audio, muted=true, onMutedChange=()=>{}, candidateId="" }) {
  const rootRef=useRef(null);
  useEffect(()=>{
    const node=rootRef.current;
    if(!node||!audio)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)updateVisibleAudioCandidate(candidateId,audio,muted,entry.intersectionRatio);
    },{root:node.closest(".nd-app-viewport")||null,threshold:[0,.2,.4,.6,.8,1]});
    observer.observe(node);
    return()=>{observer.disconnect();removeVisibleAudioCandidate(candidateId);};
  },[candidateId,audio?.id,audio?.startSec,audio?.clipSec,audio?.volumeAdded,muted]);
  return <div ref={rootRef} className="nd-audio-image-toggle">
    <button type="button" aria-label={muted?"Unmute audio":"Mute audio"} onClick={event=>{event.stopPropagation();const next=!muted;setSharedAudioMuted(next);onMutedChange(next);}}>
      <Icon name={muted?"volumeMute":"volume"} size={18}/>
    </button>
  </div>;
}

function StoryVideoAudioBridge({ videoRef, audio, muted=true, active=true }) {
  useEffect(()=>{
    const video=videoRef?.current;
    if(!active||!audio||!video)return;
    video.volume=Math.max(0,Math.min(1,Number(audio.volumeOriginal??100)/100));
    return syncAudioWithVideo(video,audio,muted);
  },[videoRef,audio?.id,audio?.startSec,audio?.clipSec,audio?.volumeAdded,audio?.volumeOriginal,muted,active]);
  return null;
}

function Media({ post, mediaItems = [], videoMuted = true, onVideoMute = () => {}, onOpenReels=()=>{}, onMediaDimensions=()=>{} }) {
  const slides=Array.isArray(post.mediaItems)?post.mediaItems:Array.isArray(post.media)?post.media:[];
  const [activeIndex,setActiveIndex]=useState(0);
  useEffect(()=>{setActiveIndex(0);},[post.id,slides.length]);
  const slide=slides[activeIndex]||null;
  const slideRef=String(slide?.mediaId||slide?.id||"");
  const storedMedia=slideRef?mediaItems.find(item=>String(item.id)===slideRef||String(item.mediaId)===slideRef):null;
  const audioRef=String(post.audio?.mediaRef||post.audio?.id||"");
  const storedAudio=audioRef?mediaItems.find(item=>String(item.id)===audioRef||String(item.mediaId)===audioRef):null;
  const audio=storedAudio?.audioTakedown?{...post.audio,audioTakedown:true,takedown:true}:post.audio;
  const url=slide?.url||slide?.mediaUrl||slide?.imageUrl||storedMedia?.url||post.mediaUrl||post.videoUrl||post.imageUrl||"";
  const isVideo=String(slide?.type||storedMedia?.type||post.mediaType||"").startsWith("video")||!!slide?.videoUrl||(!slide&&!!post.videoUrl);
  const width=Number(slide?.width||slide?.mediaWidth||storedMedia?.width||post.mediaWidth||post.width||0);
  const height=Number(slide?.height||slide?.mediaHeight||storedMedia?.height||post.mediaHeight||post.height||0);
  const ratio=width>0&&height>0?width+" / "+height:undefined;
  const numericRatio=width>0&&height>0?width/height:0;
  const frameRatio=numericRatio?Math.min(2,Math.max(9/16,numericRatio)):0;
  const isCover=!!numericRatio&&Math.abs(numericRatio-frameRatio)/Math.max(numericRatio,frameRatio)<=.01;
  const style=ratio?{"--nd-media-aspect":ratio}:isVideo?{"--nd-media-aspect":"4 / 5"}:undefined;
  if(url){
    const uploaded=<div className={"nd-media nd-media-uploaded"+(isVideo?" is-video":"")+(isCover?" is-media-cover":"")} style={style}>
      {isVideo?<HomeVideo url={url} poster={slide?.thumb||slide?.poster||storedMedia?.thumb||post.mediaThumb||post.imageUrl||undefined} ratio={ratio||"4 / 5"} muted={videoMuted} onMutedChange={onVideoMute} audio={audio||null} onOpenInReels={time=>onOpenReels(post,time)} onMediaDimensions={(w,h)=>onMediaDimensions(w,h,activeIndex)}/>:<><img src={url} alt={post.title||post.headline||"Post media"} width={width||undefined} height={height||undefined} loading="lazy" onLoad={event=>onMediaDimensions(event.currentTarget.naturalWidth,event.currentTarget.naturalHeight,activeIndex)}/>{audio?<AudioImagePlayer audio={audio} muted={videoMuted} onMutedChange={onVideoMute} candidateId={"post-"+String(post.id)+"-"+activeIndex}/>:null}</>}
    </div>;
    return slides.length>1?<div className="nd-post-media-carousel" aria-label={"Post media, "+slides.length+" items"}>
      {uploaded}
      <button type="button" className="nd-post-carousel-arrow is-previous" aria-label="Previous media" disabled={activeIndex===0} onClick={event=>{event.stopPropagation();setActiveIndex(index=>Math.max(0,index-1));}}><Icon name="chevron-left" size={22}/></button>
      <button type="button" className="nd-post-carousel-arrow is-next" aria-label="Next media" disabled={activeIndex===slides.length-1} onClick={event=>{event.stopPropagation();setActiveIndex(index=>Math.min(slides.length-1,index+1));}}><Icon name="chevron-right" size={22}/></button>
      <span className="nd-post-carousel-count" aria-live="polite">{activeIndex+1} / {slides.length}</span>
      <div className="nd-post-carousel-dots" aria-label="Choose media">{slides.map((item,index)=><button type="button" key={item.id||index} aria-label={"Show media "+(index+1)} aria-current={activeIndex===index?"true":undefined} className={activeIndex===index?"is-active":""} onClick={event=>{event.stopPropagation();setActiveIndex(index);}}/>)}</div>
    </div>:uploaded;
  }
  const m=post.media;
  if(m==="match") return <div className="nd-media nd-media-match"><span>LIVE MATCHDAY</span><strong>{post.headline}</strong></div>;
  if(m==="product") return <div className="nd-media nd-media-product"><div className="nd-lamp-art"><i/><b/></div><span>{post.account||post.title||"Product"}</span></div>;
  if(m==="hotel") return <div className="nd-media nd-media-hotel"><small>{post.location||post.category||post.account}</small><strong>{post.title||post.headline||post.caption}</strong></div>;
  if(m==="music") return <div className="nd-media nd-media-music"><b>▶</b><strong>{post.title}</strong><div className="nd-wave">{Array.from({length:25},(_,i)=><i key={i} style={{height:(8+(i*11)%24)+"px"}}/>)}</div></div>;
  if(m==="event") return <div className="nd-media nd-media-event"><small>{post.eventDate||post.venue||post.location||post.category}</small><strong>{post.title||post.headline||post.caption}</strong><span>{post.venue||post.location||""}</span></div>;
  if(m==="service") return <div className="nd-media nd-media-service"><strong>{post.title||post.headline||post.caption}</strong></div>;
  if(m==="education") return <div className="nd-media nd-media-education"><small>{post.category||post.account}</small><strong>{post.title||post.headline||post.caption}</strong></div>;
  return null;
}
function CaptionText({value=""}){
  const parts=String(value||"").split(/(#[\\p{L}\\p{N}_]+|@[a-zA-Z0-9_.]+)/gu);
  return <>{parts.map((part,index)=>{
    if(part.startsWith("#"))return <a key={index} className="nd-caption-hashtag" href={"#/hashtag/"+encodeURIComponent(part.slice(1))}>{part}</a>;
    if(part.startsWith("@"))return <a key={index} className="nd-caption-mention" href={"#/u/"+encodeURIComponent(part.slice(1))}>{part}</a>;
    return <span key={index}>{part}</span>;
  })}</>;
}

function stripPostOverlayCopy(value,title,price,unit){
  const text=String(value||"").trim();
  if(!text)return "";
  const normalise=value=>String(value||"").normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu," ").toLowerCase().trim();
  const rawPrice=String(price||"").trim();
  const groupedPrice=Number(price)>0?Number(price).toLocaleString("en-US"):rawPrice;
  const formattedPrice=Number(price)>0?groupedPrice+" RWF":rawPrice;
  const candidates=[
    title,rawPrice,groupedPrice,formattedPrice,
    [title,rawPrice].filter(Boolean).join(" "),
    [title,rawPrice,unit].filter(Boolean).join(" "),
    [title,rawPrice].filter(Boolean).join(" · "),
    [title,rawPrice].filter(Boolean).join(" | "),
    [title,groupedPrice].filter(Boolean).join(" "),
    [title,formattedPrice].filter(Boolean).join(" "),
    [title,formattedPrice,unit].filter(Boolean).join(" "),
    [title,formattedPrice].filter(Boolean).join(" · "),
    [title,formattedPrice].filter(Boolean).join(" | ")
  ].map(normalise).filter(Boolean);
  const segments=text.split(/\r?\n+|(?<=\s)[|•·—–](?=\s)/g).map(segment=>segment.trim()).filter(Boolean);
  return segments.filter(segment=>!candidates.includes(normalise(segment))).join(" · ").trim();
}
function PostCard({ post, mediaItems = [], liked, saved = false, following = {}, onLike, onToggleSaved = () => {}, onComments, onShare, onMenu, onAction, onAsk, onVote, onOpenReels, videoMuted, onVideoMute, viewerId="viewer", isOwnPost:checkOwnPost, onMediaDimensions=()=>{} }) {
  const firstMedia=Array.isArray(post.mediaItems)?post.mediaItems[0]:Array.isArray(post.media)?post.media[0]:null;
  const hasMediaSurface=!!(firstMedia?.url||firstMedia?.mediaUrl||firstMedia?.imageUrl||post.mediaUrl||post.videoUrl||post.imageUrl);
  const hasPrice=post.price!==undefined&&post.price!==null&&Number(post.price)>0;
  const [captionExpanded,setCaptionExpanded]=useState(false);
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [relativeNow,setRelativeNow]=useState(0);
  useEffect(()=>{const refresh=()=>setRelativeNow(Date.now());refresh();const timer=window.setInterval(refresh,60000);return()=>window.clearInterval(timer);},[]);
  const parseCount=value=>{
    if(typeof value==="number")return value;
    const match=String(value||"0").replace(/,/g,"").trim().match(/^([\d.]+)\s*([KMB])?$/i);
    if(!match)return 0;
    const multiplier=({K:1e3,M:1e6,B:1e9})[String(match[2]||"").toUpperCase()]||1;
    return Number(match[1])*multiplier;
  };
  const likeCount=parseCount(post.likes)+(liked?1:0);
  const commentCount=parseCount(post.comments);
  const relativeTime=formatPostRelativeTime(post.createdAt,relativeNow)||post.relativeTime||"2h";
  const isOwn=!!post.own||!!checkOwnPost?.(post)||String(post.accountId||post.creatorId||post.ownerId||"")===String(viewerId);
  const isFollowing=!!following[resolveFollowId(post.account)];
  const rawRatio=Number(post.mediaWidth||post.width||firstMedia?.width||firstMedia?.mediaWidth)/Number(post.mediaHeight||post.height||firstMedia?.height||firstMedia?.mediaHeight);
  const mediaRatio=Number.isFinite(rawRatio)&&rawRatio>0?Math.min(2,Math.max(9/16,rawRatio)):(post.type==="product"&&!hasMediaSurface?1:4/5);
  const formatCount=value=>Math.max(0,Number(value)||0).toLocaleString("en-US");
  const title=String(post.title||post.headline||"").trim();
  const subtitle=String(post.subtitle||(post.type==="music"?(post.description||post.detail||""):"")).trim();
  const unit=post.priceUnit||post.unit||(post.type==="hotel"?"/ night":post.type==="product"?"/ unit":"");
  const caption=stripPostOverlayCopy(post.caption,title,post.price,unit);
  const description=stripPostOverlayCopy(post.description,title,post.price,unit);
  const detailDescription=stripPostOverlayCopy(post.detail,title,post.price,unit);
  const hasRating=post.rating!==undefined&&post.rating!==null&&Number.isFinite(Number(post.rating))&&Number(post.rating)>0;
  const reviewCount=post.reviewCount||post.reviewsCount||post.ratingCount;
  const detailLocation=post.location||post.venue||String(post.detail||"").split("·").slice(1).join("·").trim();
  const detailChips=[
    ...(Array.isArray(post.amenities)?post.amenities:[]),
    ...(Array.isArray(post.features)?post.features:[]),
    ...(post.stock!==undefined&&post.stock!==null?[String(post.stock)+" in stock"]:[]),
    ...(post.category?[post.category]:[]),
    ...(detailLocation?[detailLocation]:[])
  ].map(value=>String(value||"").trim()).filter(Boolean).filter((value,index,all)=>all.indexOf(value)===index);
  const specs=String(post.specs||post.specification||"").trim();
  const hasDetails=!!(post.subtitle||description||detailDescription||specs||hasRating||detailLocation||(Array.isArray(post.amenities)&&post.amenities.length)||(Array.isArray(post.features)&&post.features.length)||(post.stock!==undefined&&post.stock!==null));
  const detailsId="nd-post-details-"+String(post.id||"post").replace(/[^a-zA-Z0-9_-]/g,"-");
  const primaryByType={
    product:["order","Order"],hotel:["book","Book"],event:["register","Register"],
    service:["quote","Get quote"],education:["enrol","Enrol"]
  };
  const primary=primaryByType[post.type]||null;
  const links=(Array.isArray(post.links)?post.links:Array.isArray(post.linkButtons)?post.linkButtons:[]).slice(0,5);
  const linkType=value=>{
    const label=String(value.type||value.label||value.title||"link").toLowerCase();
    if(label.includes("spotify"))return "spotify";
    if(label.includes("youtube music"))return "youtubeMusic";
    if(label.includes("apple music"))return "appleMusic";
    if(label.includes("soundcloud"))return "soundcloud";
    if(label.includes("youtube"))return "youtube";
    if(label.includes("whatsapp"))return "whatsapp";
    if(label.includes("call")||label.includes("phone"))return "call";
    if(label.includes("direction"))return "directions";
    if(label.includes("website"))return "website";
    return "link";
  };
  const actionClick=(type,label)=>{
    if(type==="chat")return onAsk?.(post);
    if(type==="details"){setDetailsOpen(value=>!value);return;}
    if(type==="listen"){
      if(post.song?.url&&isSafeUrl(post.song.url,"https:"))return window.open(post.song.url,"_blank","noopener,noreferrer");
      return onAction?.(post,"Listen");
    }
    const action=({order:"Order",book:"Book",register:"Register",quote:"Get quote",enrol:"Enrol"})[type]||label;
    return onAction?.(post,action);
  };
  const [pollVote,setPollVote]=useState(()=>post.poll?.votes?.[viewerId]??null);
  const [pollClock,setPollClock]=useState(0);
  const pollEnded=!!(post.poll?.endsAt&&Date.now()>=Number(post.poll.endsAt));
  useEffect(()=>{if(!post.poll?.endsAt)return;const timer=window.setInterval(()=>setPollClock(Date.now()),10000);return()=>window.clearInterval(timer);},[post.poll?.endsAt]);
  const pollVotes=post.poll?.votes||{};
  const pollCounts=(post.poll?.options||[]).map((option,index)=>Object.values(pollVotes).filter(value=>Number(value)===index).length);
  const pollTotal=pollCounts.reduce((sum,value)=>sum+value,0);
  const vote=index=>{if(pollVote!==null||pollEnded)return;setPollVote(index);onVote?.(post,index);};
  const onFollow=()=>onAction?.(post,isFollowing?"Unfollow":"Follow");
  const mediaHasOverlay=!!title;
  const showHeader=!hasPrice||hasMediaSurface;
  const showTopScrim=showHeader||hasPrice;
  return <article className="nd-post-card" data-post-id={post.id}>
    <div className={"nd-post-media-stage"+(hasMediaSurface?" has-media":" is-text-only")} style={{"--post-media-ratio":String(mediaRatio),aspectRatio:String(mediaRatio)}}>
      <Media post={post} mediaItems={mediaItems} videoMuted={videoMuted} onVideoMute={onVideoMute} onOpenReels={onOpenReels} onMediaDimensions={(width,height,index)=>onMediaDimensions(post,width,height,index)}/>
      {showTopScrim?<div className="nd-post-scrim-top" aria-hidden="true"/>:null}
      {mediaHasOverlay?<div className="nd-post-scrim-bottom" aria-hidden="true"/>:null}
      {showHeader?<header className="nd-post-head nd-post-head-overlay">
        <Avatar initials={post.initials} tone={post.tone} photo={post.creatorAvatar||post.avatar||post.profilePhoto} size="post"/>
        <div className="nd-post-who">
          <strong><a href={"#/u/"+encodeURIComponent(post.handle||post.accountId||post.account||"")} aria-label={"Open "+post.account+" profile"}>{post.account}</a>{post.verified?<Verified/>:null}{relativeTime?<time> · {relativeTime}</time>:null}</strong>
          {!isOwn?<button type="button" className={"nd-post-follow-pill"+(isFollowing?" is-following":"")} aria-label={(isFollowing?"Unfollow ":"Follow ")+post.account} aria-pressed={isFollowing} onClick={onFollow}>{isFollowing?"Following":"Follow"}</button>:null}
        </div>
        <button type="button" className="nd-post-media-dots" onClick={event=>onMenu(post,event.currentTarget.closest(".nd-post-card"))} aria-label="More post options"><span className="nd-post-media-menu-mark" aria-hidden="true"><i/><i/></span></button>
      </header>:null}
      {hasPrice&&!hasMediaSurface?<button type="button" className="nd-post-media-dots nd-post-media-dots-business" onClick={event=>onMenu(post,event.currentTarget.closest(".nd-post-card"))} aria-label="More post options"><span className="nd-post-media-menu-mark" aria-hidden="true"><i/><i/></span></button>:null}
      {mediaHasOverlay?<div className="nd-post-media-detail" aria-label="Post title and price">
        <strong>{title}</strong>
        {hasPrice?<div className="nd-post-media-price"><b><Money value={post.price}/></b>{unit?<span>{unit}</span>:null}</div>:subtitle?<span>{subtitle}</span>:null}
      </div>:null}
    </div>
    <div className="nd-post-actions nd-post-action-rows">
      <div className="nd-post-social-actions">
        <button className={liked?"is-liked":""} onClick={()=>onLike(post.id)} aria-label={"Like post, "+formatCount(likeCount)+" likes"} aria-pressed={!!liked}><Icon name="heart" size={22} filled={liked}/>{(post.postOptions?.hideLikes||post.postOptions?.hideLikeCount||post.hideLikes||post.showLikeCount===false)?null:<span className="t-count">{formatCount(likeCount)}</span>}</button>
        {(post.postOptions?.commentsOn===false||post.postOptions?.commentsEnabled===false||post.commentsEnabled===false||post.commentsOff===true)?null:<button onClick={()=>onComments(post)} aria-label={"Comments, "+formatCount(commentCount)}><Icon name="comment" size={21}/><span className="t-count">{formatCount(commentCount)}</span></button>}
        <button onClick={()=>onShare(post)} aria-label="Share post"><Icon name="share" size={21}/></button>
      </div>
      <div className="nd-post-category-actions" aria-label="Post actions">
        {!hasPrice&&post.type==="music"?<ActionIcon type="listen" label={"Listen to "+(post.song?.title||title||"song")} onClick={()=>actionClick("listen","Listen")}/>:null}
        {hasDetails?<button type="button" className="nd-post-action-text is-details-action" aria-expanded={detailsOpen} aria-controls={detailsId} onClick={()=>setDetailsOpen(value=>!value)}>{detailsOpen?"Hide details":"Details"}</button>:null}
        {hasPrice&&primary?<ActionIcon type={primary[0]} label={primary[1]} textOnly onClick={()=>actionClick(primary[0],primary[1])}/>:null}
        {hasPrice?<ActionIcon type="chat" label={"Chat with "+post.account} onClick={()=>onAsk?.(post)}/>:null}
      </div>
    </div>
    {post.audio?<a className="nd-post-audio-label" href={"#/audio/"+encodeURIComponent(post.audio.id||post.audio.mediaRef||"")}><Icon name="audio-lines" size={14}/><span>{post.audio.title||"Original audio"} · {post.audio.artist||"Original audio"}</span></a>:null}
    {caption?<p className={"nd-post-caption prose"+(captionExpanded?" is-expanded":"")}><strong>{hasPrice?<a href={"#/u/"+encodeURIComponent(post.handle||post.accountId||post.account||"")}>{post.account}</a>:post.account}</strong> <CaptionText value={caption}/></p>:null}
    {caption.length>120?<button type="button" className="nd-post-caption-more" aria-expanded={captionExpanded} onClick={()=>setCaptionExpanded(value=>!value)}>{captionExpanded?"less":"more"}</button>:null}
    {links.length?<div className="nd-post-link-actions" aria-label="Post links">{links.map((link,index)=>{
      const type=linkType(link),href=String(link.url||link.href||"");
      return <ActionIcon key={link.id||"link-"+index} type={type} label={String(link.label||link.title||link.type||"Open link")} href={isSafeUrl(href,"https:")?href:undefined} disabled={!isSafeUrl(href,"https:")}/>;
    })}</div>:null}
    {hasDetails?<section className={"nd-post-details"+(detailsOpen?" is-open":"")} id={detailsId} aria-labelledby={detailsId+"-heading"} aria-hidden={!detailsOpen}>
      <h3 id={detailsId+"-heading"} className="nd-visually-hidden">{title||"Post details"}</h3>
      <div className="nd-post-details-clip"><div className="nd-post-details-inner">
        {(hasRating||specs)?<div className="nd-post-details-meta">
          {hasRating?<div><strong>★ {Number(post.rating).toFixed(1)}</strong>{Number(reviewCount)>0?<span>· {formatCount(reviewCount)} reviews</span>:null}</div>:null}
          {specs?<span>{specs}</span>:null}
        </div>:null}
        {detailChips.length?<div className="nd-post-detail-chips">{detailChips.map((chip,index)=><span key={chip+"-"+index}>{chip}</span>)}</div>:null}
        {post.subtitle?<p>{post.subtitle}</p>:null}{description?<p>{description}</p>:detailDescription&&!detailLocation?<p>{detailDescription}</p>:null}
      </div></div>
    </section>:null}
    {post.tags?.length?<div className="nd-post-tags">{post.tags.map(tag=><a key={tag.handle||tag} href={"#/u/"+encodeURIComponent(tag.handle||tag)}>@{tag.handle||tag}</a>)}</div>:null}
    {post.location&&!hasPrice?<a className="nd-post-location" href={"#/place/"+encodeURIComponent(post.location)}><Icon name="info" size={14}/>{post.location}</a>:null}
    {post.aiAssisted?<span className="nd-ai-generated-chip">AI-generated</span>:null}
    {post.prompt?.text?<div className="nd-post-prompt"><b>{post.prompt.text}</b><button type="button" onClick={()=>onComments(post)}>Reply</button></div>:null}
    {post.poll?.question?<div className="nd-post-poll"><strong>{post.poll.question}</strong>{pollEnded?<small>Ended</small>:null}{(post.poll.options||[]).map((option,index)=><button key={index} type="button" className={pollVote===index?"is-selected":""} disabled={pollEnded||pollVote!==null} onClick={()=>vote(index)}><span>{option}</span>{pollVote!==null||pollEnded?<i style={{width:(pollTotal?pollCounts[index]/pollTotal*100:0)+"%"}}/>:null}{pollVote!==null||pollEnded?<b>{pollTotal?Math.round(pollCounts[index]/pollTotal*100):0}%</b>:null}</button>)}{pollVote!==null?<small>{pollTotal} votes</small>:null}</div>:null}
  </article>;
}

function PostOptionsList({post,isOwner=false,isSaved=false,following=false,downloadDisabled=false,downloadReason="",onSelect=()=>{}}) {
  const isVideo=!!post?.isReel||String(post?.mediaType||"").startsWith("video/")||!!post?.videoUrl||(post?.mediaItems||[]).some(item=>String(item.type||"").startsWith("video/"));
  const customLinks=Array.isArray(post?.links)?post.links:Array.isArray(post?.linkButtons)?post.linkButtons:[];
  const items=[
    {label:"Why am I seeing this?",value:"why"},
    {label:"Show more like this",value:"more"},
    {label:"Show less",value:"less"},
    {label:"Mute topic",value:"mute"},
    {label:isVideo?(isSaved?"Unsave reel":"Save reel"):(isSaved?"Unsave":"Save"),value:"save"},
    {label:"Download",value:"download",disabled:downloadDisabled,reason:downloadReason},
    {label:isVideo?"Share reel":"Share to…",value:"share"},
    {label:isVideo?"Copy reel link":"Copy link",value:"copy"},
    {label:following?"Unfollow":"Follow",value:"follow"},
    ...customLinks.map((link,index)=>({label:"Open "+String(link.label||link.title||link.type||"link"),value:"open-link:"+index})),
    ...(isVideo?[{label:"Open in Reels",value:"reels"}]:[]),
    {label:isVideo?"Report reel":"Report",value:"report",danger:true}
  ];
  const ownerItems=isOwner?[
    {label:"Edit",value:"edit"},
    {label:"Hide like count",value:"hide-likes"},
    {label:"Turn off comments",value:"turn-off-comments"},
    {label:"Pin to profile",value:"pin"},
    {label:"Archive",value:"archive"},
    {label:"Delete",value:"delete",danger:true}
  ]:[];
  return <div className="nd-post-options-list" role="list">
    {items.map(item=><button type="button" key={item.value} disabled={!!item.disabled} className={item.danger?"is-danger":""} title={item.reason||undefined} onClick={()=>onSelect(item.value)}><span>{item.label}</span>{item.reason?<small>{item.reason}</small>:null}</button>)}
    {ownerItems.length?<><div className="nd-post-options-divider">Owner options</div>{ownerItems.map(item=><button type="button" key={item.value} className={item.danger?"is-danger":""} onClick={()=>onSelect(item.value)}>{item.label}</button>)}</>:null}
  </div>;
}

function AnchoredMenuOverlay({menu,onClose}) {
  const [rect,setRect]=useState(null);
  useEffect(()=>{
    const update=()=>{
      const anchor=menu?.anchor;
      if(!anchor?.isConnected){onClose();return;}
      const box=anchor.getBoundingClientRect();
      const width=Math.max(240,Math.min(420,box.width,window.innerWidth-24));
      const height=Math.max(220,Math.min(box.height,window.innerHeight-32));
      const left=Math.max(12,Math.min(window.innerWidth-width-12,box.left+(box.width-width)/2));
      const top=Math.max(16,Math.min(window.innerHeight-height-16,box.top));
      setRect({left,top,width,height});
    };
    update();
    window.addEventListener("resize",update);
    window.addEventListener("scroll",update,true);
    return()=>{window.removeEventListener("resize",update);window.removeEventListener("scroll",update,true);};
  },[menu?.anchor,onClose]);
  if(!rect)return null;
  return <div className="nd-anchored-menu-backdrop" onMouseDown={onClose} onTouchStart={onClose}>
    <section className="nd-anchored-menu-spotlight" role="dialog" aria-modal="true" aria-labelledby="nd-anchored-menu-title" data-post-id={menu.postId} style={{left:rect.left,top:rect.top,width:rect.width,height:rect.height,boxShadow:"0 0 0 100vmax rgba(0,0,0,.36)"}} onMouseDown={event=>event.stopPropagation()} onTouchStart={event=>event.stopPropagation()}>
      <header><strong id="nd-anchored-menu-title">{menu.title||"Post options"}</strong><button type="button" aria-label="Close post options" onClick={onClose}><Icon name="close" size={20}/></button></header>
      <div className="nd-anchored-menu-body">{menu.render?.()}</div>
    </section>
  </div>;
}

function DevTypographyPage() {
  const sample = [
    "Paragraph text with **bold lead-ins**, *italic emphasis*, and `inline code`.",
    "",
    "- Bullet item one",
    "- Bullet item two",
    "",
    "1. Numbered item one",
    "2. Numbered item two",
    "",
    "```js",
    "const wrapped = \"A deliberately long code sample that should wrap instead of forcing horizontal scrolling.\";",
    "console.log(wrapped);",
    "```",
    "",
    "[Secure link](https://example.com)",
    "",
    "> A short blockquote to verify the long-form rhythm."
  ].join("\n");
  return <main className="nd-type-dev-page">
    {["light", "dark"].map(theme => <section className="nd-type-demo" data-demo-theme={theme} key={theme}>
      <h1 className="t-appbar">Typography preview · {theme}</h1>
      <div className="t-title">Page title / Customize with AI</div>
      <div className="t-section">Group label</div>
      <div className="t-row">Settings row label <span className="t-value">Right-hand value</span></div>
      <div className="t-note">AI handled · Human handoff available</div>
      <div className="t-btn">Primary button text</div>
      <div className="t-chip">Chip label</div>
      <div className="t-meta">2m · Timestamp</div>
      <div className="t-count">1,204</div>
      <input className="t-input" placeholder="Composer input at 16px or larger" aria-label="Typography composer sample"/>
      <RichText source={sample}/>
    </section>)}
  </main>;
}
export default function SocialExperience({ user, supabase, onSignOut, busy }) {
  const DESKTOP_MODE = typeof document !== "undefined" && document.documentElement.dataset.shell === "desktop";
  const storageAccountId = String(user?.id || user?.email || "guest");
  const [remoteFlags, setRemoteFlags] = useState(DEFAULT_FLAGS);
  const FLAGS = { ...DEFAULT_FLAGS, ...remoteFlags };
  useEffect(() => {
    let active = true;
    fetch("/api/health", { headers: { accept: "application/json" } }).then(response => response.ok ? response.json() : null).then(payload => { if (active && payload?.flags) setRemoteFlags({ ...DEFAULT_FLAGS, ...payload.flags }); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(()=>{configureMediaStorage(supabase,user?.id);},[supabase,user?.id]);
  const [threadsLoaded,setThreadsLoaded]=useState(false);
  useEffect(()=>{const update=()=>setChatStoryVisible(window.matchMedia("(max-width: 699px)").matches);update();window.addEventListener("resize",update);return()=>window.removeEventListener("resize",update);},[]);
  const [route,setRoute]=useState("/home"),[routeReady,setRouteReady]=useState(false),[toast,setToast]=useState(""),[sheet,setSheet]=useState(null),[anchoredMenu,setAnchoredMenu]=useState(null),[popoverMenu,setPopoverMenu]=useState(null),[reportReason,setReportReason]=useState("");
  const [appearance,setAppearance]=useState("system"),[appearanceReady,setAppearanceReady]=useState(false);
  useEffect(()=>{
    const root=document.documentElement,media=window.matchMedia("(prefers-color-scheme: dark)");
    let saved="system";
    try{saved=window.localStorage.getItem("nodemia.theme")||window.localStorage.getItem("nodemia.appearance")||"system";}catch(error){}
    if(!["system","light","dark"].includes(saved))saved="system";
    const resolved=saved==="system"?(media.matches?"dark":"light"):saved;
    root.dataset.theme=resolved;root.style.colorScheme=resolved;
    const meta=document.querySelector('meta[name="theme-color"]');
    const bg=getComputedStyle(root).getPropertyValue("--bg").trim()||getComputedStyle(root).getPropertyValue("--nd-page-bg").trim();
    if(meta&&bg)meta.setAttribute("content",bg);
    setAppearance(saved);setAppearanceReady(true);
  },[]);
  useEffect(()=>{
    if(!appearanceReady)return;
    const root=document.documentElement;
    const media=window.matchMedia("(prefers-color-scheme: dark)");
    const apply=()=>{
      const resolved=appearance==="system"?(media.matches?"dark":"light"):appearance;
      root.dataset.theme=resolved;root.style.colorScheme=resolved;
      const meta=document.querySelector('meta[name="theme-color"]');
      const bg=getComputedStyle(root).getPropertyValue("--bg").trim()||getComputedStyle(root).getPropertyValue("--nd-page-bg").trim();
      if(meta&&bg)meta.setAttribute("content",bg);
      if(process.env.NODE_ENV!=="production")checkThemeContrast();
    };
    const onStorage=event=>{if(event.key!=="nodemia.theme"||!event.newValue)return;if(["system","light","dark"].includes(event.newValue)&&event.newValue!==appearance)setAppearance(event.newValue);};
    try{window.localStorage.setItem("nodemia.theme",appearance);window.localStorage.setItem("nodemia.appearance",appearance);}catch(error){}
    apply();
    if(appearance==="system")media.addEventListener?.("change",apply);
    window.addEventListener("storage",onStorage);
    return()=>{media.removeEventListener?.("change",apply);window.removeEventListener("storage",onStorage);};
  },[appearance,appearanceReady]);
  const [overlayRoot,setOverlayRoot]=useState(null),[businessOverlayOpen,setBusinessOverlayOpen]=useState(false),[businessOverlayClose,setBusinessOverlayClose]=useState(()=>()=>{});
  const [homeVideoMuted,setHomeVideoMuted]=useState(()=>{try{return window.localStorage.getItem("nodemia.home.videoMuted")!=="false";}catch(e){return true;}});
  const [audioReuseAllowed,setAudioReuseAllowed]=useState(()=>{try{return window.localStorage.getItem("nodemia.audioReuseAllowed")!=="false";}catch(e){return true;}});
  const [audioReuseLoaded,setAudioReuseLoaded]=useState(false);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.home.videoMuted",String(homeVideoMuted));}catch(e){}},[homeVideoMuted]);

  const [activeFeed,setActiveFeed]=useState("For you"),[feedModes,setFeedModes]=useState(FEED_MODES),[liked,setLiked]=useState({}),[saved,setSaved]=useState(()=>Object.fromEntries(getSavedPostIds(storageAccountId).map(id=>[id,true]))),[following,setFollowing]=useState(()=>getFollowingState()),[dismissedSuggestions,setDismissedSuggestions]=useState(()=>getDismissedSuggestions()),[pinnedSuggestionIds,setPinnedSuggestionIds]=useState([]);
  const followingRef=useRef(following);
  const [filter,setFilter]=useState("All"),[search,setSearch]=useState(""),[exploreQuery,setExploreQuery]=useState(""),[exploreFocused,setExploreFocused]=useState(false),[exploreLimit,setExploreLimit]=useState(24),[searchActiveIndex,setSearchActiveIndex]=useState(0),[story,setStory]=useState(null),[storyIndex,setStoryIndex]=useState(0),[storyGroup,setStoryGroup]=useState([]),[storyAccountIndex,setStoryAccountIndex]=useState(0),[storyMenuOpen,setStoryMenuOpen]=useState(false),[storyDialog,setStoryDialog]=useState(""),[storySeen,setStorySeen]=useState({}),[storyAddMode,setStoryAddMode]=useState(false),[storyAddOrigin,setStoryAddOrigin]=useState("home"),[storyAnnouncement,setStoryAnnouncement]=useState(""),[followAnnouncement,setFollowAnnouncement]=useState(""),[storyHeld,setStoryHeld]=useState(false),[storyManualPaused,setStoryManualPaused]=useState(false),[storyInputFocused,setStoryInputFocused]=useState(false),[storyWindowActive,setStoryWindowActive]=useState(true),[storyMuted,setStoryMuted]=useState(()=>{try{return window.localStorage.getItem("nodemia.home.videoMuted")!=="false";}catch(e){return true;}}),[storyVideoProgress,setStoryVideoProgress]=useState(0),[storyDrag,setStoryDrag]=useState({x:0,y:0,active:false,transition:false}),[moodBoards,setMoodBoards]=useState(()=>{
    const defaults=SMOKE_MOOD_BOARD_FIXTURES?DEFAULT_MOOD_BOARDS:[];
    try{
      const stored=window.localStorage.getItem("nodemia.moodBoards");
      if(stored===null)return defaults;
      const parsed=JSON.parse(stored);
      const legacySeed=Array.isArray(parsed)&&parsed.length===DEFAULT_MOOD_BOARDS.length&&parsed.every((board,index)=>board?.id===DEFAULT_MOOD_BOARDS[index].id&&board?.name===DEFAULT_MOOD_BOARDS[index].name);
      if(!SMOKE_MOOD_BOARD_FIXTURES&&legacySeed)return [];
      return Array.isArray(parsed)?parsed:defaults;
    }catch(e){return defaults;}
  }),[moodBoardMedia,setMoodBoardMedia]=useState(()=>{try{return JSON.parse(window.localStorage.getItem("nodemia.moodBoardMedia")||"{}");}catch(e){return {};}});
  const [storyLikes,setStoryLikes]=useState({}),[storyBurstId,setStoryBurstId]=useState("");
  const [storyPalette,setStoryPalette]=useState({top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true});
  const [storyPaletteLayers,setStoryPaletteLayers]=useState({a:{top:"var(--nd-forest)",bottom:"var(--nd-forest)"},b:{top:"var(--nd-forest)",bottom:"var(--nd-forest)"}});
  const [storyPaletteActive,setStoryPaletteActive]=useState("a");
  useEffect(()=>{
    const onStoryPop=()=>{
      if(storyHistoryRef.current){
        storyHistoryRef.current=false;
        closeStoryViewer("",true);
      }
    };
    window.addEventListener("popstate",onStoryPop);
    return()=>window.removeEventListener("popstate",onStoryPop);
  },[]);
  useEffect(()=>{
    if(!story)return;
    let cancelled=false,videoFrame=0,videoTimer=0,videoSampledAt=0,video=null;
    const fallback={top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true};
    const currentId=String(story.id||story.mediaItemId||story.name);
    const media=story.mediaUrl?{url:story.mediaUrl,type:story.mediaType,thumb:story.mediaThumb||""}:mediaItems.find(row=>row.id===story.mediaItemId);
    const sourceUrl=String(media?.url||media?.thumb||story.mediaThumb||"");
    const previousSource=storyPaletteSourceRef.current.get(currentId);
    if(previousSource&&previousSource!==sourceUrl){
      storyPaletteCache.delete(currentId);
      setStory(current=>current?.id===story.id?{...current,palette:undefined}:current);
    }
    const cached=story.palette&&story.palette.sourceUrl===sourceUrl?story.palette:storyPaletteCache.get(currentId);
    const rgb=value=>{
      try{const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;const ctx=canvas.getContext("2d");ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);}catch{return [0,0,0];}
    };
    const noticeablyChanged=(a,b)=>{
      if(!a||!b)return true;
      return ["top","bottom","frame"].some(key=>{
        const x=rgb(a[key]),y=rgb(b[key]);
        return Math.sqrt((x[0]-y[0])**2+(x[1]-y[1])**2+(x[2]-y[2])**2)>=12;
      });
    };
    const commit=raw=>{
      if(cancelled)return;
      const palette=raw?.neutral?fallback:{top:raw.top,bottom:raw.bottom,frame:raw.frame,neutral:false};
      const saved={...palette,sourceUrl};
      storyPaletteSourceRef.current.set(currentId,sourceUrl);
      storyPaletteCache.set(currentId,saved);
      if(noticeablyChanged(storyPaletteRef.current,palette)){
        storyPaletteRef.current=palette;
        setStoryPalette(palette);
        const nextActive=storyPaletteActiveRef.current==="a"?"b":"a";
        storyPaletteActiveRef.current=nextActive;
        setStoryPaletteLayers(previous=>({...previous,[nextActive]:{top:palette.top,bottom:palette.bottom}}));
        setStoryPaletteActive(nextActive);
      }
      setStory(current=>{
        if(current?.id!==story.id)return current;
        if(current.palette?.sourceUrl===sourceUrl&&current.palette?.top===saved.top&&current.palette?.bottom===saved.bottom&&current.palette?.frame===saved.frame)return current;
        return {...current,palette:saved};
      });
      setStoryGroup(items=>{
        let changed=false;
        const next=items.map(item=>{
          if(String(item.id||item.mediaItemId||item.name)!==currentId)return item;
          if(item.palette?.sourceUrl===sourceUrl&&item.palette?.top===saved.top&&item.palette?.bottom===saved.bottom&&item.palette?.frame===saved.frame)return item;
          changed=true;return {...item,palette:saved};
        });
        return changed?next:items;
      });
    };
    const sample=element=>{try{commit(getStoryPalette(story,element,fallback));}catch{commit(fallback);}};
    const samplePoster=()=>{
      if(!media?.thumb&&!story.mediaThumb)return;
      const image=new Image();
      image.onload=()=>sample(image);
      image.src=media?.thumb||story.mediaThumb;
    };
    const image=document.querySelector(".nd-story-media img");
    video=storyVideoRef.current;
    if(story.textStory||story.kind==="text")sample(null);
    else if(video){
      if(video.readyState>=2)sample(video);else samplePoster();
      const onReady=()=>{if(video.readyState>=2)sample(video);};
      video.addEventListener("loadeddata",onReady,{once:true});
      const nextVideoFrame=now=>{
        if(cancelled)return;
        if(!document.hidden&&!video.paused&&video.readyState>=2&&now-videoSampledAt>=1500){
          videoSampledAt=now;sample(video);
        }
        if(typeof video.requestVideoFrameCallback==="function")videoFrame=video.requestVideoFrameCallback(nextVideoFrame);
      };
      if(typeof video.requestVideoFrameCallback==="function"&&!storyMenuOpen&&!storyHeld&&!storyManualPaused&&!storyInputFocused&&storyWindowActive){
        videoFrame=video.requestVideoFrameCallback(nextVideoFrame);
      }else if(!storyMenuOpen&&!storyHeld&&!storyManualPaused&&!storyInputFocused&&storyWindowActive){
        videoTimer=window.setInterval(()=>{if(!document.hidden&&!video.paused&&video.readyState>=2){videoSampledAt=Date.now();sample(video);}},1500);
      }
      return()=>{
        cancelled=true;video.removeEventListener("loadeddata",onReady);
        if(videoFrame&&typeof video.cancelVideoFrameCallback==="function")video.cancelVideoFrameCallback(videoFrame);
        if(videoTimer)window.clearInterval(videoTimer);
      };
    }else if(image){
      const onImage=()=>sample(image);
      if(image.complete&&image.naturalWidth)onImage();
      else image.addEventListener("load",onImage,{once:true});
      return()=>{cancelled=true;image.removeEventListener("load",onImage);};
    }else if(sourceUrl){
      const preload=new Image();
      preload.onload=()=>sample(preload);
      preload.onerror=()=>commit(fallback);
      preload.src=sourceUrl;
    }else commit(getStoryPalette(story,null,fallback));
    return()=>{cancelled=true;};
  },[story?.id,story?.mediaUrl,story?.mediaItemId,story?.mediaType,story?.textStory,storyIndex,storyAccountIndex,storyMenuOpen,storyHeld,storyManualPaused,storyInputFocused,storyWindowActive]);
  useEffect(()=>{
    if(!story)return;
    const nextItem=storyGroup[storyIndex+1]||storyAccounts[storyAccountIndex+1]?.items?.[firstUnseenIndex(storyAccounts[storyAccountIndex+1])];
    if(!nextItem)return;
    const nextId=String(nextItem.id||nextItem.mediaItemId||nextItem.name);
    const media=nextItem.mediaUrl?{url:nextItem.mediaUrl,type:nextItem.mediaType,thumb:nextItem.mediaThumb}:mediaItems.find(row=>row.id===nextItem.mediaItemId);
    const sourceUrl=String(media?.url||media?.thumb||nextItem.mediaThumb||"");
    const cached=storyPaletteCache.get(nextId);
    if((nextItem.palette?.sourceUrl===sourceUrl||cached?.sourceUrl===sourceUrl)||!sourceUrl||String(media?.type||"").startsWith("video"))return;
    let cancelled=false;
    const image=new Image();
    image.onload=()=>{
      if(cancelled)return;
      const fallback={top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true};
      const value=getStoryPalette(nextItem,image,fallback);
      const saved={...value,sourceUrl};
      storyPaletteCache.set(nextId,saved);
      storyPaletteSourceRef.current.set(nextId,sourceUrl);
      setStoryGroup(items=>items.map(item=>String(item.id||item.mediaItemId||item.name)===nextId?{...item,palette:saved}:item));
    };
    image.src=sourceUrl;
    return()=>{cancelled=true;image.onload=null;};
  },[story?.id,storyIndex,storyAccountIndex,storyGroup]);
  useEffect(()=>{
    if(!story)return;
    const viewport=window.visualViewport;
    const overlay=document.querySelector(".nd-story-overlay");
    if(!overlay)return;
    const update=()=>{
      const height=Math.max(1,viewport?.height||window.innerHeight||1);
      const offset=Math.max(0,viewport?.offsetTop||0);
      overlay.style.setProperty("--story-visual-height",height+"px");
      overlay.style.setProperty("--story-visual-offset",offset+"px");
    };
    update();
    viewport?.addEventListener("resize",update);
    viewport?.addEventListener("scroll",update);
    window.addEventListener("resize",update);
    return()=>{
      viewport?.removeEventListener("resize",update);
      viewport?.removeEventListener("scroll",update);
      window.removeEventListener("resize",update);
      overlay.style.removeProperty("--story-visual-height");
      overlay.style.removeProperty("--story-visual-offset");
    };
  },[!!story]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.home.videoMuted",String(storyMuted));}catch(e){}},[storyMuted]);
  const [comments,setComments]=useState(COMMENTS),[chat,setChat]=useState(null),[chatText,setChatText]=useState(""),[contextPost,setContextPost]=useState(null),[chatItems,setChatItems]=useState(CHATS),[threadDrafts,setThreadDrafts]=useState({}),[pendingDraftChoice,setPendingDraftChoice]=useState(null),[chatAttachments,setChatAttachments]=useState([]),[attachmentAnnouncement,setAttachmentAnnouncement]=useState(""),[chatAttachmentLimitError,setChatAttachmentLimitError]=useState("");
  const [incomingCall,setIncomingCall]=useState(null),[activeCall,setActiveCall]=useState(null),[localCallStream,setLocalCallStream]=useState(null),[remoteCallStream,setRemoteCallStream]=useState(null),[callBusy,setCallBusy]=useState(false),[callError,setCallError]=useState(""),[callMuted,setCallMuted]=useState(false),[callCameraEnabled,setCallCameraEnabled]=useState(true),[callSpeakerEnabled,setCallSpeakerEnabled]=useState(true),[callElapsed,setCallElapsed]=useState(0);
  const [chatSearchOpen,setChatSearchOpen]=useState(false);
  const attachmentThreadRef=useRef("");
  const chatAttachmentsRef=useRef([]);
  const callPeerRef=useRef(null),callSessionRef=useRef(null),callRoleRef=useRef(""),callLocalStreamRef=useRef(null),callSeenSignalsRef=useRef(new Set()),callQueuedCandidatesRef=useRef([]);
  const callRemoteVideoRef=useRef(null),callRemoteAudioRef=useRef(null),callLocalVideoRef=useRef(null);
  useEffect(()=>{setChatItems(getThreads(storageAccountId,CHATS));setThreadDrafts(getThreadDrafts(storageAccountId));setThreadsLoaded(true);},[storageAccountId]);
  useEffect(()=>{if(threadsLoaded)saveThreads(storageAccountId,chatItems);},[chatItems,threadsLoaded,storageAccountId]);
  useEffect(()=>{if(threadsLoaded)saveThreadDrafts(storageAccountId,threadDrafts);},[threadDrafts,threadsLoaded,storageAccountId]);
  useEffect(()=>{
    if(!FLAGS.calls||!user?.id||!supabase?.channel)return;
    let active=true;
    const refreshInbox=async()=>{
      try{
        const {data,error}=await supabase.auth.getSession();
        const token=data?.session?.access_token;
        if(error||!token)return;
        const response=await fetch("/api/calls",{headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const payload=await response.json().catch(()=>({}));
        if(!active||!response.ok)return;
        const incoming=(payload.calls||[]).find(item=>item.callee_id===user.id&&item.status==="ringing");
        setIncomingCall(incoming||null);
      }catch(error){}
    };
    void refreshInbox();
    const inbox=supabase.channel("nodemia-call-inbox:"+user.id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"call_sessions",filter:"callee_id=eq."+user.id},()=>{void refreshInbox();})
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"call_sessions",filter:"callee_id=eq."+user.id},()=>{void refreshInbox();})
      .subscribe();
    const timer=window.setInterval(()=>{void refreshInbox();},7000);
    return()=>{active=false;window.clearInterval(timer);try{supabase.removeChannel(inbox);}catch(error){}};
  },[FLAGS.calls,user?.id,supabase]);
  useEffect(()=>{
    if(!FLAGS.calls||!activeCall?.id||!supabase?.channel)return;
    let alive=true;
    const channel=supabase.channel("nodemia-call:"+activeCall.id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"call_signals",filter:"call_id=eq."+activeCall.id},event=>{if(alive)void processCallSignal(event.new);})
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"call_sessions",filter:"id=eq."+activeCall.id},event=>{
        if(!alive||event.new?.id!==activeCall.id)return;
        if(ACTIVE_CALL_STATUSES.includes(event.new.status))setActiveCall(current=>current?.id===event.new.id?{...current,...event.new}:current);
        else void finishCallUi();
      }).subscribe();
    const timer=window.setInterval(async()=>{
      try{
        const result=await callRequest("/api/calls/"+encodeURIComponent(activeCall.id));
        if(!alive)return;
        if(ACTIVE_CALL_STATUSES.includes(result.call?.status))setActiveCall(current=>current?.id===activeCall.id?{...current,...result.call}:current);
        else await finishCallUi();
      }catch(error){}
    },8000);
    return()=>{alive=false;window.clearInterval(timer);try{supabase.removeChannel(channel);}catch(error){}};
  },[FLAGS.calls,activeCall?.id,supabase]);
  useEffect(()=>{
    if(!activeCall?.accepted_at){setCallElapsed(0);return;}
    const tick=()=>setCallElapsed(Math.max(0,Math.floor((Date.now()-Date.parse(activeCall.accepted_at))/1000)));
    tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);
  },[activeCall?.accepted_at]);
  useEffect(()=>{
    if(callRemoteVideoRef.current&&remoteCallStream)callRemoteVideoRef.current.srcObject=remoteCallStream;
    if(callRemoteAudioRef.current&&remoteCallStream)callRemoteAudioRef.current.srcObject=remoteCallStream;
    if(callLocalVideoRef.current&&localCallStream)callLocalVideoRef.current.srcObject=localCallStream;
  },[remoteCallStream,localCallStream]);
  const [cart,setCart]=useState(()=>getCartItems(storageAccountId)),[orders,setOrders]=useState(()=>getOrders(storageAccountId)),[bookings,setBookings]=useState(()=>getBookings(storageAccountId)),[followerHandles,setFollowerHandles]=useState(()=>getFollowerHandles(storageAccountId)),[bookingCheckIn,setBookingCheckIn]=useState(""),[bookingCheckOut,setBookingCheckOut]=useState(""),[bookingGuests,setBookingGuests]=useState("2"),[notificationTab,setNotificationTab]=useState("All"),[notificationRows,setNotificationRows]=useState(()=>getNotificationItems(storageAccountId)),[unread,setUnread]=useState(NOTIFICATIONS.filter(n=>n.unread).map(n=>n.id)),[customRequest,setCustomRequest]=useState(false),[customSize,setCustomSize]=useState("M"),[customQuantity,setCustomQuantity]=useState("1"),[customGraphic,setCustomGraphic]=useState("Nodemia");
  const [createDraft,setCreateDraft]=useState(()=>createEmptyDraft());
  const [createDraftReady,setCreateDraftReady]=useState(false);
  const [createAiSuggestion,setCreateAiSuggestion]=useState(null),[createAiSuggestionDismissed,setCreateAiSuggestionDismissed]=useState(false);
  const createPublishLockRef=useRef(false);
  const [createType,setCreateType]=useState("ordinary"),[createCaption,setCreateCaption]=useState(""),[createTitle,setCreateTitle]=useState(""),[createLocation,setCreateLocation]=useState("Kigali, Rwanda"),[createPrice,setCreatePrice]=useState("75000"),[createStock,setCreateStock]=useState("8"),[createAiLabel,setCreateAiLabel]=useState(false),[createAudience,setCreateAudience]=useState("Everyone"),[createFile,setCreateFile]=useState(""),[postsAdded,setPostsAdded]=useState(()=>getSharedPosts(storageAccountId)),[mediaDimensions,setMediaDimensions]=useState(()=>readSocialBucket(storageAccountId,"media-dimensions",{})),[addStoryToMood,setAddStoryToMood]=useState(true);
  const [createProductDisplayPlacement,setCreateProductDisplayPlacement]=useState("media-overlay"),[editingPostMedia,setEditingPostMedia]=useState(null);
  const [createSong,setCreateSong]=useState({title:"",url:""}),[songPanelOpen,setSongPanelOpen]=useState(false),[createTags,setCreateTags]=useState([]),[tagSearch,setTagSearch]=useState(""),[createPoll,setCreatePoll]=useState({question:"",options:["",""],duration:"1 day"}),[createPrompt,setCreatePrompt]=useState(""),[createVariants,setCreateVariants]=useState(""),[createAmenities,setCreateAmenities]=useState(["Wi-Fi","Breakfast","Lake view"]),[createEventDate,setCreateEventDate]=useState(""),[createTicketPrice,setCreateTicketPrice]=useState(""),[createArtist,setCreateArtist]=useState(""),[createStartingPrice,setCreateStartingPrice]=useState(""),[createAudienceSettings,setCreateAudienceSettings]=useState(()=>getAudienceSettings(storageAccountId)),[createCloseFriends,setCreateCloseFriends]=useState(()=>getAudienceSettings(storageAccountId).closeFriends||[]),[createShareDestinations,setCreateShareDestinations]=useState([]),[createOptions,setCreateOptions]=useState({hideLikes:false,commentsOn:true,allowDownloads:true,altText:[],scheduleAt:"",pin:false}),[createErrors,setCreateErrors]=useState({}),[mediaFileErrors,setMediaFileErrors]=useState([]),[createSaveBusy,setCreateSaveBusy]=useState(false),[editingPostId,setEditingPostId]=useState(""),[postDrafts,setPostDrafts]=useState(()=>getPostDrafts(storageAccountId)),[editingDraftId,setEditingDraftId]=useState(""),[mutedTopics,setMutedTopics]=useState(()=>getMutedTopics(storageAccountId)),[hiddenPostIds,setHiddenPostIds]=useState(()=>getHiddenPostIds(storageAccountId)),[scheduledPosts,setScheduledPosts]=useState(()=>getScheduledPosts(storageAccountId)),[postOptionsStore,setPostOptionsStore]=useState(()=>getPostOptions(storageAccountId));
  const [userStories,setUserStories]=useState(()=>{try{return typeof window!=="undefined"?JSON.parse(window.localStorage.getItem("nodemia.userStories")||"[]"):[];}catch(e){return [];}});
  useEffect(()=>{
    const isCreateDetails=route.startsWith("/create")||
      (DESKTOP_MODE&&(sheet?.kind==="create"||sheet?.kind==="create-details")&&createDraft.step==="details");
    const hashtags=createTags.map(tag=>tag?.handle||tag?.name||tag).filter(Boolean).slice(0,12);
    const imageAlt=(Array.isArray(createOptions.altText)?createOptions.altText:[]).join(" ").slice(0,300);
    const hasContext=!!(createCaption.trim()||hashtags.length||createSong.title?.trim()||imageAlt.trim());
    if(!FLAGS.aiAgent||!isCreateDetails||!hasContext){
      setCreateAiSuggestion(null);
      setCreateAiSuggestionDismissed(false);
      return;
    }
    const controller=new AbortController();
    setCreateAiSuggestion(null);
    const timer=window.setTimeout(async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token||controller.signal.aborted)return;
        const response=await fetch("/api/ai/classify-post",{
          method:"POST",
          signal:controller.signal,
          headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},
          body:JSON.stringify({
            caption:createCaption,
            hashtags,
            audioTitle:createSong.title||"",
            imageAlt
          })
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok||controller.signal.aborted)return;
        if(payload.suggestion?.confidence>=0.7){
          setCreateAiSuggestion(payload.suggestion);
          setCreateAiSuggestionDismissed(false);
        }
      }catch(error){}
    },700);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[FLAGS.aiAgent,route,sheet?.kind,createDraft.step,createCaption,createTags,createSong.title,createOptions.altText,user?.id,supabase,DESKTOP_MODE]);

  async function uploadAudioFromCreate(file,options={}){
    const uploaded=await uploadAudioFile(file,user?.id||storageAccountId,options);
    setMediaItems(rows=>[uploaded,...rows.filter(item=>item.id!==uploaded.id)]);
    return uploaded;
  }
  async function reportAudioAsset(mediaId){
    const id=String(mediaId||"");if(!id)throw new Error("The audio media reference is missing.");
    if(!supabase?.rpc)throw new Error("Audio reporting requires an authenticated connection.");
    const {error}=await supabase.rpc("report_audio_asset",{p_media_id:id,p_reason:"Potential copyright or reuse-rights concern"});
    if(error)throw error;
    stopSharedAudio();
    try{const reported=JSON.parse(window.localStorage.getItem("nodemia.audio.takedown")||"[]");if(!reported.includes(id))window.localStorage.setItem("nodemia.audio.takedown",JSON.stringify([...reported,id]));}catch(error){}
    setMediaItems(rows=>rows.map(item=>String(item.id)===id||String(item.mediaId)===id?{...item,audioTakedown:true}:item));
    setPostsAdded(rows=>rows.map(post=>post.audio&&String(post.audio.id||post.audio.mediaRef)===id?{...post,audio:{...post.audio,audioTakedown:true,takedown:true}}:post));
    setUserStories(rows=>rows.map(item=>item.audio&&String(item.audio.id||item.audio.mediaRef)===id?{...item,audio:{...item.audio,audioTakedown:true,takedown:true}}:item));
  }

  useEffect(()=>{saveSharedPosts(storageAccountId,postsAdded);},[postsAdded,storageAccountId]);
  useEffect(()=>{writeSocialBucket(storageAccountId,"media-dimensions",mediaDimensions);},[mediaDimensions,storageAccountId]);
  useEffect(()=>{saveSavedPostIds(storageAccountId,Object.keys(saved).filter(id=>saved[id]));},[saved,storageAccountId]);
  useEffect(()=>{savePostDrafts(storageAccountId,postDrafts);},[postDrafts,storageAccountId]);
  useEffect(()=>{
    let active=true;
    setCreateDraftReady(false);
    loadCreateDraft(storageAccountId).then(saved=>{
      if(!active)return;
      if(saved&&Array.isArray(saved.items)){
        setCreateDraft({...createEmptyDraft(),...saved,dialogMode:false});
        setSelectedMedia(saved.items.map(item=>String(item.id||item.mediaRef)).filter(Boolean));
        setCreateType(saved.details?.kind||"ordinary");
        setCreateCaption(saved.details?.caption||"");
        setCreateTitle(saved.details?.title||"");
        setCreateLocation(saved.details?.location||"Kigali, Rwanda");
        setCreatePrice(saved.details?.price||"75000");
      }else setCreateDraft(createEmptyDraft());
      setCreateDraftReady(true);
    }).catch(error=>{console.warn("Could not restore create draft:",error);if(active)setCreateDraftReady(true);});
    return()=>{active=false;};
  },[storageAccountId]);
  useEffect(()=>{
    if(!createDraftReady)return;
    const timer=window.setTimeout(()=>saveCreateDraft(storageAccountId,createDraft).catch(error=>console.warn("Create draft autosave failed:",error)),500);
    return()=>window.clearTimeout(timer);
  },[createDraft,createDraftReady,storageAccountId]);

  useEffect(()=>{saveScheduledPosts(storageAccountId,scheduledPosts);},[scheduledPosts,storageAccountId]);
  useEffect(()=>{saveHiddenPostIds(storageAccountId,hiddenPostIds);},[hiddenPostIds,storageAccountId]);
  useEffect(()=>{saveMutedTopics(storageAccountId,mutedTopics);},[mutedTopics,storageAccountId]);
  useEffect(()=>{saveAudienceSettings(storageAccountId,{...createAudienceSettings,closeFriends:createCloseFriends});},[createAudienceSettings,createCloseFriends,storageAccountId]);
  useEffect(()=>{savePostOptions(storageAccountId,postOptionsStore);},[postOptionsStore,storageAccountId]);
  useEffect(()=>{saveNotificationItems(storageAccountId,notificationRows);},[notificationRows,storageAccountId]);
  useEffect(()=>{saveOrders(storageAccountId,orders);},[orders,storageAccountId]);
  useEffect(()=>{saveBookings(storageAccountId,bookings);},[bookings,storageAccountId]);
  useEffect(()=>{saveCartItems(storageAccountId,cart);},[cart,storageAccountId]);
  useEffect(()=>{saveFollowerHandles(storageAccountId,followerHandles);},[followerHandles,storageAccountId]);
  useEffect(()=>{setCart(getCartItems(storageAccountId));setOrders(getOrders(storageAccountId));setBookings(getBookings(storageAccountId));setFollowerHandles(getFollowerHandles(storageAccountId));setNotificationRows(getNotificationItems(storageAccountId));},[storageAccountId]);
  useEffect(()=>{setNotificationRows(getNotificationItems(storageAccountId));setUnread([...NOTIFICATIONS.filter(n=>n.unread).map(n=>n.id),...getNotificationItems(storageAccountId).filter(n=>n.unread).map(n=>n.id)]);},[storageAccountId]);
  useEffect(()=>{setPostsAdded(getSharedPosts(storageAccountId));setSaved(Object.fromEntries(getSavedPostIds(storageAccountId).map(id=>[id,true])));setPostDrafts(getPostDrafts(storageAccountId));setScheduledPosts(getScheduledPosts(storageAccountId));setHiddenPostIds(getHiddenPostIds(storageAccountId));setMutedTopics(getMutedTopics(storageAccountId));setCreateAudienceSettings(getAudienceSettings(storageAccountId));setCreateCloseFriends(getAudienceSettings(storageAccountId).closeFriends||[]);setPostOptionsStore(getPostOptions(storageAccountId));},[storageAccountId]);
  useEffect(()=>{const publishDue=()=>{const now=Date.now();const due=scheduledPosts.filter(item=>Number(new Date(item.scheduledAt).getTime())<=now);if(!due.length)return;const ids=new Set(due.map(item=>item.id));setPostsAdded(rows=>[...due.map(({scheduledAt,status,...post})=>({...post,status:"published",publishedAt:now})),...rows]);setScheduledPosts(rows=>rows.filter(item=>!ids.has(item.id)));};publishDue();const timer=window.setInterval(publishDue,60000);return()=>window.clearInterval(timer);},[scheduledPosts]);
  useEffect(()=>{
    const now=Date.now();
    const expired=userStories.filter(item=>item.expiresAt&&Number(item.expiresAt)<=now);
    expired.forEach(item=>{
      if(item.mediaItemId&&!Object.values(moodBoardMedia).some(ids=>(ids||[]).includes(item.mediaItemId)))releaseMediaReference(item.mediaItemId).catch(error=>console.warn("Could not release expired story media:",error));
    });
    setUserStories(rows=>rows.filter(item=>!item.expiresAt||Number(item.expiresAt)>now));
  },[]);

  const [moodMediaIds,setMoodMediaIds]=useState(()=>{try{return typeof window!=="undefined"?JSON.parse(window.localStorage.getItem("nodemia.moodMediaIds")||"[]"):[];}catch(e){return [];}});
  const [accountType,setAccountType]=useState(()=>{try{return localStorage.getItem("nodemia.accountType")==="Business"?"Business":"Individual";}catch(e){return "Individual";}}),[handle,setHandle]=useState(user?.user_metadata?.username||user?.email?.split("@")[0]||DEFAULT_PROFILE.handle),[profileName,setProfileName]=useState(()=>{try{return localStorage.getItem("nodemia.profileName")||user?.user_metadata?.full_name||user?.user_metadata?.name||DEFAULT_PROFILE.name;}catch(e){return user?.user_metadata?.full_name||user?.user_metadata?.name||DEFAULT_PROFILE.name;}}),[profileBio,setProfileBio]=useState(()=>{try{return localStorage.getItem("nodemia.profileBio")||user?.user_metadata?.bio||DEFAULT_PROFILE.bio;}catch(e){return user?.user_metadata?.bio||DEFAULT_PROFILE.bio;}}),[interestList,setInterestList]=useState(["Football","Music"]),[showCommunityBadge,setShowCommunityBadge]=useState(()=>{try{const saved=localStorage.getItem("nodemia.showCommunityBadge");return saved===null?user?.user_metadata?.show_community_badge!==false:saved!=="false";}catch(e){return user?.user_metadata?.show_community_badge!==false;}}),[aiProfileBadge,setAiProfileBadge]=useState(()=>{try{const saved=localStorage.getItem("nodemia.aiProfileBadge");return saved===null?!!user?.user_metadata?.ai_generated_profile_badge:saved==="true";}catch(e){return !!user?.user_metadata?.ai_generated_profile_badge;}}),[showAccountSuggestions,setShowAccountSuggestions]=useState(()=>{try{const saved=localStorage.getItem("nodemia.showAccountSuggestions");return saved===null?user?.user_metadata?.show_account_suggestions!==false:saved!=="false";}catch(e){return user?.user_metadata?.show_account_suggestions!==false;}}),[profileGender,setProfileGender]=useState(()=>{try{return localStorage.getItem("nodemia.profileGender")||user?.user_metadata?.gender||"Prefer not to say";}catch(e){return user?.user_metadata?.gender||"Prefer not to say";}});
  useEffect(()=>{
    if(!user?.id)return;
    const metadata=user.user_metadata||{};
    let storedOwner="",storedName="",storedHandle="",storedBio="",storedWebsite="",storedAccountType="";
    try{
      storedOwner=window.localStorage.getItem("nodemia.profileSettingsOwner")||"";
      if(storedOwner===String(user.id)){
        storedName=window.localStorage.getItem("nodemia.profileName")||"";
        storedHandle=window.localStorage.getItem("nodemia.handle")||"";
        storedBio=window.localStorage.getItem("nodemia.profileBio")||"";
        storedWebsite=window.localStorage.getItem("nodemia.profileWebsite")||"";
        storedAccountType=window.localStorage.getItem("nodemia.accountType")||"";
      }
    }catch(error){}
    const sameOwner=storedOwner===String(user.id);
    const nextName=(sameOwner?storedName:"")||metadata.full_name||metadata.name||user.email?.split("@")[0]||DEFAULT_PROFILE.name;
    const nextHandle=(sameOwner?storedHandle:"")||metadata.username||user.email?.split("@")[0]||"";
    if(nextName)setProfileName(nextName);
    if(nextHandle)setHandle(nextHandle);
    setProfileBio(sameOwner?storedBio:String(metadata.bio||""));
    setDomainName(sameOwner?storedWebsite:String(metadata.website||""));
    setProfilePhoto(String(metadata.avatar_url||""));
    setAccountType(sameOwner&&["Business","Individual"].includes(storedAccountType)?storedAccountType:metadata.account_type==="Business"?"Business":"Individual");
  },[user?.id,user?.email,user?.user_metadata?.full_name,user?.user_metadata?.name,user?.user_metadata?.username,user?.user_metadata?.bio,user?.user_metadata?.website,user?.user_metadata?.avatar_url,user?.user_metadata?.account_type]);
  const searchRealProfiles=useCallback(async query=>{
    const needle=normalizeSearch(query).slice(0,24);
    if(!user?.id||needle.length<2)return [];
    const {data,error}=await supabase?.auth?.getSession?.()||{};
    const token=data?.session?.access_token;
    if(error||!token)return [];
    const response=await fetch("/api/profiles?q="+encodeURIComponent(needle),{
      method:"GET",cache:"no-store",
      headers:{Authorization:"Bearer "+token,Accept:"application/json"}
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)return [];
    return (Array.isArray(payload.profiles)?payload.profiles:[]).map(person=>({
      id:person.id,name:person.displayName||person.handle,handle:person.handle,
      initials:person.initials||"N",tone:person.tone||"forest",kind:"person"
    }));
  },[supabase,user?.id]);
  const [directoryPeople,setDirectoryPeople]=useState([]);
  useEffect(()=>{
    const query=normalizeSearch(exploreQuery);
    if(!user?.id||query.length<2){setDirectoryPeople([]);return;}
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token||controller.signal.aborted)return;
        const response=await fetch("/api/profiles?q="+encodeURIComponent(query),{
          method:"GET",
          signal:controller.signal,
          headers:{Authorization:"Bearer "+token,Accept:"application/json"}
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok||controller.signal.aborted)return;
        setDirectoryPeople(Array.isArray(payload.profiles)?payload.profiles:[]);
      }catch(error){
        if(!controller.signal.aborted)setDirectoryPeople([]);
      }
    },250);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[exploreQuery,user?.id,supabase]);
  useEffect(()=>{try{localStorage.setItem("nodemia.accountType",accountType);}catch(e){}},[accountType]);
  const [aiPrompt,setAiPrompt]=useState(""),[aiExcluded,setAiExcluded]=useState(["Celebrity gossip"]),[aiFormats,setAiFormats]=useState(["Reels","Photos"]),[discovery,setDiscovery]=useState(55);
  const [customTab,setCustomTab]=useState("AI builder"),[proposal,setProposal]=useState(false),[profileTheme,setProfileTheme]=useState("Evergreen"),[approval,setApproval]=useState(null);
  const [profilePhoto,setProfilePhoto]=useState(()=>{try{return localStorage.getItem("nodemia.profilePhoto")||user?.user_metadata?.avatar_url||PROFILE_PHOTO_SEED;}catch(e){return user?.user_metadata?.avatar_url||PROFILE_PHOTO_SEED;}}),[profileShadowIntensity,setProfileShadowIntensity]=useState(()=>{try{const saved=localStorage.getItem("nodemia.profileShadowIntensity");return Math.max(0,Math.min(100,saved===null?Number(user?.user_metadata?.profile_shadow_intensity??45):Number(saved)||0));}catch(e){return Math.max(0,Math.min(100,Number(user?.user_metadata?.profile_shadow_intensity??45)));}}),[profileShadowBlur,setProfileShadowBlur]=useState(()=>{try{const saved=localStorage.getItem("nodemia.profileShadowBlur");return Math.max(8,Math.min(60,saved===null?Number(user?.user_metadata?.profile_shadow_blur??26):Number(saved)||8));}catch(e){return Math.max(8,Math.min(60,Number(user?.user_metadata?.profile_shadow_blur??26)));}}),[coverPhoto,setCoverPhoto]=useState(null),[coverBlur,setCoverBlur]=useState(16),[cropData,setCropData]=useState(null),[profileTab,setProfileTab]=useState("Posts");
  const [chatStoriesExpanded,setChatStoriesExpanded]=useState(false),[chatStoryVisible,setChatStoryVisible]=useState(false),[sidebarExpanded,setSidebarExpanded]=useState(false);
  useEffect(()=>{setSidebarExpanded(document.documentElement.dataset.sidebar==="open");},[]);
  const [reelReturnRoute,setReelReturnRoute]=useState("/home"),[reelReturnScrollTop,setReelReturnScrollTop]=useState(0),[reelStartPost,setReelStartPost]=useState(null);
  const chatStoriesRef=useRef(null),chatTouchRef=useRef(null);
  const exploreSentinelRef=useRef(null);
  const threadMessagesRef=useRef(null),storyTapRef=useRef({last:0,timer:null}),storyBurstTimerRef=useRef(null),storyMenuButtonRef=useRef(null),storyMenuRef=useRef(null),storyVideoRef=useRef(null),storyTimerRef=useRef({storyId:null,remaining:5000,startedAt:0,handle:null}),storyGestureRef=useRef(null),storyHoldTimerRef=useRef(null),storyGenerationRef=useRef(0),storyAdvancedRef=useRef(-1),storySwipeTimerRef=useRef(null),storyHistoryRef=useRef(false),storyPaletteSourceRef=useRef(new Map()),storyPaletteActiveRef=useRef("a"),storyPaletteRef=useRef({top:"var(--nd-forest)",bottom:"var(--nd-forest)",frame:"var(--nd-forest)",neutral:true});
  const [productItems,setProductItems]=useState(PRODUCTS),[productForm,setProductForm]=useState({title:"",description:"",price:"",stock:"1",status:"Draft"}),[agentOn,setAgentOn]=useState(true),[agentTone,setAgentTone]=useState("Helpful"),[profileContentReady,setProfileContentReady]=useState(false);
  const [siteState,setSiteState]=useState(null),[siteSlug,setSiteSlug]=useState(()=>String(handle||"creator").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,30)),[siteSections,setSiteSections]=useState(["profile","about","posts","catalogue","contact"]),[siteIndexable,setSiteIndexable]=useState(false),[siteDomainInput,setSiteDomainInput]=useState(""),[siteRollbackId,setSiteRollbackId]=useState(""),[siteSelectedPostIds,setSiteSelectedPostIds]=useState(()=>postsAdded.map(post=>String(post.id)).filter(Boolean)),[siteSelectedProductIds,setSiteSelectedProductIds]=useState([]),[siteSaving,setSiteSaving]=useState(false),[siteError,setSiteError]=useState(""),[siteNotice,setSiteNotice]=useState("");
  const sitePublishKeyRef=useRef("");
  useEffect(()=>{
    if(!user?.id){setProfileContentReady(false);return;}
    let active=true;
    const controller=new AbortController();
    setProfileContentReady(false);
    (async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token)throw new Error("Profile content is unavailable.");
        const response=await fetch("/api/profiles/content",{method:"GET",cache:"no-store",signal:controller.signal,headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error("Profile content could not be loaded.");
        if(!active)return;
        const remotePosts=Array.isArray(payload.posts)?payload.posts:[];
        const remoteProducts=Array.isArray(payload.products)?payload.products:[];
        setPostsAdded(current=>{
          const merged=new Map();
          [...remotePosts,...current].forEach(post=>{if(post?.id)merged.set(String(post.id),post);});
          return [...merged.values()].sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
        });
        setProductItems(current=>{
          const merged=new Map();
          [...remoteProducts,...current].forEach(product=>{if(product?.id)merged.set(String(product.id),product);});
          return [...merged.values()];
        });
        setProfileContentReady(true);
      }catch(error){
        if(active&&!controller.signal.aborted)console.warn("Nodemia profile content sync is unavailable.");
      }
    })();
    return()=>{active=false;controller.abort();};
  },[user?.id,supabase]);
  useEffect(()=>{
    if(!user?.id||!profileContentReady)return;
    let active=true;
    const timer=window.setTimeout(async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token||!active)return;
        const ownedPosts=postsAdded.filter(post=>isOwnPost(post)&&post.status!=="draft"&&post.status!=="scheduled");
        const response=await fetch("/api/profiles/content",{
          method:"PUT",
          headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},
          body:JSON.stringify({posts:ownedPosts,products:productItems})
        });
        if(!response.ok)throw new Error("Profile content could not be saved.");
      }catch(error){
        if(active)console.warn("Nodemia profile content sync failed.");
      }
    },500);
    return()=>{active=false;window.clearTimeout(timer);};
  },[user?.id,profileContentReady,postsAdded,productItems,supabase]);

  useEffect(()=>{
    if(!FLAGS.publishSite||!String(route||"").startsWith("/publish"))return;
    let active=true;
    (async()=>{
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token)throw new Error("Sign in again to manage your website.");
        const response=await fetch("/api/sites/state",{headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(payload.error||"Could not load website settings.");
        if(!active)return;
        setSiteState(payload);
        if(payload.site?.draftSlug)setSiteSlug(payload.site.draftSlug);
        if(payload.draftDesign?.sections)setSiteSections(payload.draftDesign.sections);
        if(typeof payload.draftDesign?.seo?.indexable==="boolean")setSiteIndexable(payload.draftDesign.seo.indexable);
      }catch(error){if(active)setSiteError(error.message||"Could not load website settings.");}
    })();
    return()=>{active=false;};
  },[FLAGS.publishSite,route,user?.id,supabase]);
  const [studioStatus,setStudioStatus]=useState("All"),[integrationTab,setIntegrationTab]=useState("Connected"),[domainName,setDomainName]=useState(()=>{try{return user?.user_metadata?.website||localStorage.getItem("nodemia.profileWebsite")||"barouk.nodemia.com";}catch(e){return user?.user_metadata?.website||"barouk.nodemia.com";}}),[published,setPublished]=useState(false),[domainStep,setDomainStep]=useState(0),[publishDevice,setPublishDevice]=useState("mobile"),[importUrl,setImportUrl]=useState(""),[importVerified,setImportVerified]=useState(false),[importScanned,setImportScanned]=useState(false);
  const [fabProgress,setFabProgress]=useState(0),[scrolled,setScrolled]=useState(false),[feedHeaderHidden,setFeedHeaderHidden]=useState(false),[globalError,setGlobalError]=useState(null),[mediaItems,setMediaItems]=useState([]),[selectedMedia,setSelectedMedia]=useState([]),[multiSelect,setMultiSelect]=useState(false),[mediaAlbum,setMediaAlbum]=useState("Recents"),[cropFill,setCropFill]=useState(false),[assistantMenu,setAssistantMenu]=useState(false),[assistantMessages,setAssistantMessages]=useState([]),[assistantBusy,setAssistantBusy]=useState(false),[assistantConversationId,setAssistantConversationId]=useState(""),[assistantConversations,setAssistantConversations]=useState([]);
  useEffect(()=>{
    const current=normalizeRoutePath(route).split("?")[0];
    if(current!=="/home"){setFeedHeaderHidden(false);return;}
    const page=document.querySelector(".nd-home-feed-column .nd-main-page");
    if(!page){setFeedHeaderHidden(false);return;}
    let previous=page.scrollTop;
    let latest=previous;
    let frame=0;
    const handleScroll=()=>{
      latest=page.scrollTop;
      if(frame)return;
      frame=window.requestAnimationFrame(()=>{
        frame=0;
        const currentTop=latest;
        const delta=currentTop-previous;
        if(currentTop<=8){setFeedHeaderHidden(false);previous=currentTop;return;}
        if(delta>=9){setFeedHeaderHidden(true);previous=currentTop;}
        else if(delta<=-9){setFeedHeaderHidden(false);previous=currentTop;}
      });
    };
    page.addEventListener("scroll",handleScroll,{passive:true});
    return()=>{
      page.removeEventListener("scroll",handleScroll);
      if(frame)window.cancelAnimationFrame(frame);
    };
  },[route]);

  useEffect(()=>{
    if(!FLAGS.aiAgent||!user?.id||!supabase?.auth?.getSession){
      setAssistantConversations([]);
      setAssistantMessages([]);
      setAssistantConversationId("");
      return;
    }
    let active=true;
    assistantDirectModeRef.current=false;
    (async()=>{
      const {data,error}=await supabase.auth.getSession();
      const token=data?.session?.access_token;
      if(error||!token)throw new Error("Sign in again to load saved AI chats.");
      const cleanupKey="nodemia.ai.demoChatsCleared.v1."+user.id;
      let cleanupDone=false;
      try{cleanupDone=window.localStorage.getItem(cleanupKey)==="true";}catch(error){}
      if(!cleanupDone){
        const cleanupResponse=await fetch("/api/ai",{method:"DELETE",headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
        const cleanupPayload=await cleanupResponse.json().catch(()=>({}));
        if(!cleanupResponse.ok)throw new Error(cleanupPayload.error||"Demo AI chats could not be cleared.");
        if(!active)return;
        try{
          window.localStorage.setItem(cleanupKey,"true");
          window.localStorage.removeItem("nodemia.ai.active."+user.id);
        }catch(error){}
        setAssistantMessages([]);
        setAssistantConversationId("");
        setAssistantConversations([]);
      }
      const response=await fetch("/api/ai",{headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(payload.error||"Saved AI chats could not be loaded.");
      if(!active)return;
      const conversations=Array.isArray(payload.conversations)?payload.conversations:[];
      setAssistantConversations(conversations);
      let savedId="";
      try{savedId=window.localStorage.getItem("nodemia.ai.active."+user.id)||"";}catch(error){}
      if(!savedId||!conversations.some(item=>item.id===savedId))return;
      const historyResponse=await fetch("/api/ai?conversationId="+encodeURIComponent(savedId),{
        headers:{Authorization:"Bearer "+token,Accept:"application/json"}
      });
      const historyPayload=await historyResponse.json().catch(()=>({}));
      if(!historyResponse.ok)throw new Error(historyPayload.error||"The saved conversation could not be restored.");
      if(!active)return;
      setAssistantConversationId(savedId);
      setAssistantMessages((Array.isArray(historyPayload.messages)?historyPayload.messages:[]).map(item=>({
        id:item.id,role:item.role,text:item.content,proposal:item.proposal||null
      })));
    })().catch(async error=>{
      if(!active)return;
      try{
        let savedId="";
        try{savedId=window.localStorage.getItem("nodemia.ai.active."+user.id)||"";}catch(storageError){}
        const {data:directData,error:directError}=await supabase.functions.invoke("nodemia-ai",{
          body:{action:"history",conversationId:savedId}
        });
        if(directError){
          let details="";
          try{details=await directError.context?.json?.().then(payload=>payload?.error||"").catch(()=> "");}catch(parseError){}
          throw new Error(details||directError.message||"Direct AI history is unavailable.");
        }
        if(!active)return;
        assistantDirectModeRef.current=true;
        setAssistantConversations(Array.isArray(directData?.conversations)?directData.conversations:[]);
        if(directData?.conversation){
          setAssistantConversationId(directData.conversation.id);
          setAssistantMessages((Array.isArray(directData.messages)?directData.messages:[]).map(item=>({
            id:item.id,role:item.role,text:item.content,proposal:item.proposal||null
          })));
        }else{
          setAssistantConversationId("");
          setAssistantMessages([]);
        }
      }catch(directError){
        if(active){
          const rawError=String(directError?.message||error?.message||"");
          const safeError=/failed to fetch|fetch failed|network|load failed|timeout/i.test(rawError)
            ?"Nodemia AI history is temporarily unavailable. You can still start a new AI chat."
            :(rawError||"Saved AI chats could not be loaded.");
          notify(safeError);
        }
      }
    }).finally(()=>{
    });
    return()=>{active=false;};
  },[FLAGS.aiAgent,user?.id,supabase]);

  useEffect(()=>{
    let active=true;setAudioReuseLoaded(false);
    try{setAudioReuseAllowed(window.localStorage.getItem("nodemia.audioReuseAllowed")!=="false");}catch(error){}
    if(!user?.id||!supabase?.from){setAudioReuseLoaded(true);return()=>{active=false;};}
    supabase.from("profiles").select("audio_reuse_allowed").eq("id",user.id).maybeSingle()
      .then(({data,error})=>{if(!active)return;if(!error&&typeof data?.audio_reuse_allowed==="boolean")setAudioReuseAllowed(data.audio_reuse_allowed);setAudioReuseLoaded(true);})
      .catch(()=>{if(active)setAudioReuseLoaded(true);});
    return()=>{active=false;};
  },[user?.id,supabase]);
  useEffect(()=>{
    if(!audioReuseLoaded)return;
    try{window.localStorage.setItem("nodemia.audioReuseAllowed",String(audioReuseAllowed));}catch(error){}
    if(user?.id&&supabase?.from)supabase.from("profiles").update({audio_reuse_allowed:audioReuseAllowed}).eq("id",user.id)
      .then(({error})=>{if(error)console.warn("Could not save audio reuse preference:",error);});
  },[audioReuseAllowed,audioReuseLoaded,user?.id,supabase]);
  const audioOriginalSources=useMemo(()=>{
    const tracks=[];let reported=new Set();
    try{reported=new Set(JSON.parse(window.localStorage.getItem("nodemia.audio.takedown")||"[]").map(String));}catch(error){}
    // A creator can always reuse audio from their own videos. This preference
    // controls whether other people may reuse those videos.
    for(const item of mediaItems){
      if(item.kind!=="video"||item.audioTakedown||!item.url)continue;
      const id=String(item.mediaId||item.id||"");if(!id||reported.has(id))continue;
      tracks.push({id,mediaRef:id,url:item.url,title:item.audioTitle||"Original audio",artist:profileName||"Original audio",
        durationSec:Number(item.durationSec||item.duration)||0,source:"original",license:"user-owned",coverKey:"waveform:original"});
    }
    for(const post of [...POSTS,...postsAdded]){
      const audience=String(post.audience||post.postOptions?.audience||"Everyone").toLowerCase();
      if(audience!=="everyone"||post.postOptions?.allowAudioReuse===false||post.audioReuseAllowed===false)continue;
      const items=Array.isArray(post.mediaItems)?post.mediaItems:Array.isArray(post.media)?post.media:[];
      const video=items.find(item=>String(item.type||"").startsWith("video/"))||(String(post.mediaType||"").startsWith("video/")?post:null);
      if(!video)continue;
      const id=String(video.mediaId||video.id||post.mediaId||"");if(!id||reported.has(id))continue;
      const media=mediaItems.find(item=>String(item.id)===id||String(item.mediaId)===id);
      if(media?.audioTakedown)continue;
      const url=media?.url||video.url||video.mediaUrl||post.videoUrl||"";if(!url)continue;
      const owner=String(post.accountId||post.ownerId||"");if(owner&&owner===String(user?.id||storageAccountId))continue;
      tracks.push({id,mediaRef:id,url,title:post.audio?.title||"Original audio",artist:post.account||post.handle||"Original audio",
        durationSec:Number(video.durationSec||video.duration||post.mediaDuration)||0,source:"original",license:"reuse",coverKey:"waveform:original"});
    }
    return tracks.filter((track,index,rows)=>rows.findIndex(item=>item.id===track.id)===index);
  },[mediaItems,postsAdded,profileName,storageAccountId,user?.id,audioReuseAllowed]);

  useEffect(()=>{
    if(!createDraftReady)return;
    setCreateDraft(current=>{
      const known=new Map();
      (current.items||[]).forEach(item=>{known.set(String(item.id),item);known.set(String(item.mediaRef||item.id),item);});
      const items=selectedMedia.map(id=>{
        const previous=known.get(String(id));if(previous)return previous;
        const media=mediaItems.find(row=>String(row.id)===String(id));
        return media?{id:media.id,mediaRef:media.mediaId||media.id,kind:media.kind||(String(media.type||"").startsWith("video/")?"video":"image"),width:Number(media.width)||0,height:Number(media.height)||0,durationSec:Number(media.duration||media.durationSec)||0,edit:{v:1,crop:{ratio:"original",x:0,y:0,w:1,h:1},rotate:0,flipX:false,filter:{id:"original",amount:100},adjust:{brightness:0,contrast:0,saturation:0,warmth:0,fade:0,vignette:0},texts:[],overlays:[],trim:null}}:null;
      }).filter(Boolean);
      const same=items.length===(current.items||[]).length&&items.every((item,index)=>String(item.mediaRef||item.id)===String(current.items[index]?.mediaRef||current.items[index]?.id));
      if(same)return current;
      return {...current,items,updatedAt:Date.now()};
    });
  },[selectedMedia,mediaItems,createType,createDraftReady]);
  const holdTimer=useRef(null),holdStart=useRef(0),holdTriggeredRef=useRef(false),selectedUploadKeysRef=useRef(new Set());
  useEffect(()=>{
    if(!createDraftReady)return;
    const details={kind:createType,caption:createCaption,title:createTitle,location:createLocation,price:createPrice,stock:createStock,audience:createAudience,aiLabel:createAiLabel,allowReplies:createOptions.commentsOn!==false};
    setCreateDraft(current=>JSON.stringify(current.details||{})===JSON.stringify(details)?current:{...current,details,updatedAt:Date.now()});
  },[createDraftReady,createType,createCaption,createTitle,createLocation,createPrice,createStock,createAudience,createAiLabel,createOptions]);
  useEffect(()=>{
    if(typeof window==="undefined")return;
    const audit=()=>auditMediaStorage();
    window.nodemiaMediaAudit=audit;
    return()=>{
      if(window.nodemiaMediaAudit===audit)delete window.nodemiaMediaAudit;
    };
  },[]);

  const [assistantMinimized,setAssistantMinimized]=useState(false);
  const assistantReturnRoute=useRef("/home");
  const assistantRequestRef=useRef(false);
  const assistantDirectModeRef=useRef(false);

  const overlayStateRef=useRef(null);
  const sheetFocusRef=useRef(null);
  const wasSheetOpenRef=useRef(false);
  overlayStateRef.current={sheet,anchoredMenu,story,storyDialog,storyMenuOpen,assistantMenu,globalError,businessOverlayOpen,businessOverlayClose};
  const username=user?.user_metadata?.username || user?.email?.split("@")[0] || handle;
  useEffect(()=>{const root=document.getElementById("overlay-root");if(root)setOverlayRoot(root);},[]);
  const overlayOpen=!!(sheet||anchoredMenu||(story&&!storyAddMode)||globalError||businessOverlayOpen);
  useEffect(()=>{
    if(!overlayRoot||!overlayOpen)return;
    const app=document.querySelector(".nd-app-shell");
    const nav=app?.querySelector(".nd-unified-nav-wrap");
    const active=document.activeElement;
    const scrollY=window.scrollY||0;
    const body=document.body;
    const saved={position:body.style.position,top:body.style.top,left:body.style.left,right:body.style.right,width:body.style.width,overflow:body.style.overflow,paddingRight:body.style.paddingRight};
    const scrollbarGap=Math.max(0,window.innerWidth-document.documentElement.clientWidth);
    const appHidden=app?.getAttribute("aria-hidden"),navHidden=nav?.getAttribute("aria-hidden");
    const appInert=!!app?.inert,navInert=!!nav?.inert;
    if(app){app.inert=true;app.setAttribute("aria-hidden","true");}
    if(nav){nav.inert=true;nav.setAttribute("aria-hidden","true");}
    body.style.position="fixed";body.style.top="-"+scrollY+"px";body.style.left="0";body.style.right="0";body.style.width="100%";body.style.overflow="hidden";if(scrollbarGap)body.style.paddingRight=scrollbarGap+"px";
    const viewport=window.visualViewport;
    const updateKeyboard=()=>{const inset=viewport?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0;document.documentElement.style.setProperty("--kb-inset",inset+"px");};
    updateKeyboard();viewport?.addEventListener("resize",updateKeyboard);viewport?.addEventListener("scroll",updateKeyboard);
    const getScope=()=> overlayRoot.querySelector(".nd-anchored-menu-spotlight")||(overlayStateRef.current?.storyMenuOpen?overlayRoot.querySelector(".nd-story-owner-menu"):null)||overlayRoot.querySelector(".nd-bottom-sheet")||overlayRoot.querySelector(".nd-business-sheet")||overlayRoot.querySelector(".nd-assistant-card")||overlayRoot.querySelector(".nd-story-dialog")||overlayRoot.querySelector(".nd-story-full")||overlayRoot.querySelector(".nd-error-card")||overlayRoot;
    const frame=window.requestAnimationFrame(()=>{
      const scope=getScope();
      const target=scope.querySelector('[autofocus],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex="0"]');
      target?.focus?.({preventScroll:true});
    });
    const onKeyDown=event=>{
      const activeState=overlayStateRef.current||{};
      if(event.key==="Escape"){
        event.preventDefault();
        if(activeState.sheet){requestCloseSheet();}
        else if(activeState.anchoredMenu){const anchor=activeState.anchoredMenu.anchor;setAnchoredMenu(null);window.requestAnimationFrame(()=>anchor?.focus?.({preventScroll:true}));}
        else if(activeState.storyDialog)setStoryDialog("");
        else if(activeState.storyMenuOpen)closeStoryMenu();
        else if(activeState.story){closeStoryViewer();}
        else if(activeState.businessOverlayOpen)activeState.businessOverlayClose?.();
        else if(activeState.globalError)setGlobalError(null);
        return;
      }
      if(event.key==="Tab"){
        const scope=getScope();
        const nodes=Array.from(scope.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(node=>node.getClientRects().length);
        if(!nodes.length){event.preventDefault();return;}
        const first=nodes[0],last=nodes[nodes.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener("keydown",onKeyDown,true);
    return ()=>{
      window.cancelAnimationFrame(frame);document.removeEventListener("keydown",onKeyDown,true);
      viewport?.removeEventListener("resize",updateKeyboard);viewport?.removeEventListener("scroll",updateKeyboard);
      document.documentElement.style.removeProperty("--kb-inset");
      if(app){app.inert=appInert;if(appHidden===null)app.removeAttribute("aria-hidden");else app.setAttribute("aria-hidden",appHidden);}
      if(nav){nav.inert=navInert;if(navHidden===null)nav.removeAttribute("aria-hidden");else nav.setAttribute("aria-hidden",navHidden);}
      Object.assign(body.style,saved);window.scrollTo(0,scrollY);
      if(active&&active.isConnected)window.requestAnimationFrame(()=>active.focus?.({preventScroll:true}));
    };
  },[overlayRoot,overlayOpen,sheet?.kind,storyMenuOpen,businessOverlayOpen]);

  const initials=(profileName||username||"N").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
  function notify(s){if(story){announceStory(String(s||""));return;}setToast(String(s||""));window.clearTimeout(notify.timer);notify.timer=window.setTimeout(()=>setToast(""),2200);}
  useEffect(()=>{try{window.localStorage.setItem("nodemia.home.videoMuted",String(homeVideoMuted));}catch(e){}},[homeVideoMuted]);
  function showStoryHeartBurst(id){
    setStoryBurstId(id);
    window.clearTimeout(storyBurstTimerRef.current);
    storyBurstTimerRef.current=window.setTimeout(()=>setStoryBurstId(current=>current===id?"":current),650);
  }
  function toggleStoryLike(){
    if(!story)return;
    const id=story.id||story.mediaItemId||story.name;
    const nextLiked=!storyLikes[id];
    setStoryLikes(rows=>({...rows,[id]:nextLiked}));
    if(nextLiked)showStoryHeartBurst(id);
  }
  function announceStory(message){setStoryAnnouncement("");window.requestAnimationFrame(()=>setStoryAnnouncement(message));}
  function markStorySeen(item){
    if(!item)return;
    const id=item.id||item.mediaItemId||item.name;
    setStorySeen(rows=>({...rows,[id]:true}));
    if(item.own&&item.mediaItemId)setUserStories(rows=>rows.map(row=>row.id===item.id?{...row,seen:true}:row));
  }
  function setCurrentStoryItem(group,index,accountIndex=storyAccountIndex){
    const items=Array.isArray(group?.items)?group.items:[];
    if(!items.length)return;
    const nextIndex=Math.max(0,Math.min(items.length-1,index));
    const next=items[nextIndex];
    storyGenerationRef.current+=1;
    storyAdvancedRef.current=-1;
    setStoryAccountIndex(accountIndex);
    setStoryGroup(items);
    setStoryIndex(nextIndex);
    setStory(next);
    setStoryVideoProgress(0);
    setStoryHeld(false);
    setStoryManualPaused(false);
    setStoryInputFocused(false);
    setStoryDrag({x:0,y:0,active:false,transition:true});
    markStorySeen(next);
    announceStory("Story by "+(next.own?"you":next.name||"account")+", "+(nextIndex+1)+" of "+items.length+".");
  }
  function closeStoryViewer(message="",fromPop=false){
    if(storyHistoryRef.current&&!fromPop){
      try{window.history.back();return;}catch(error){}
    }
    storyHistoryRef.current=false;
    window.clearTimeout(storyHoldTimerRef.current);
    window.clearTimeout(storySwipeTimerRef.current);
    window.clearTimeout(storyTapRef.current.timer);
    setStoryDrag({x:0,y:0,active:false,transition:false});
    setStoryHeld(false);
    setStoryInputFocused(false);
    setStoryMenuOpen(false);
    setStoryDialog("");
    setStoryAddMode(false);
    setStory(null);
    setStoryGroup([]);
    setStoryIndex(0);
    setStoryVideoProgress(0);
    if(message)announceStory(message);
    go("/home");
  }
  function firstUnseenIndex(group){
    const items=Array.isArray(group?.items)?group.items:[];
    const index=items.findIndex(item=>!(storySeen[item.id]??!!item.seen));
    return index>=0?index:0;
  }
  function switchStoryAccount(direction,swipe=false){
    const nextAccountIndex=storyAccountIndex+direction;
    const reduceMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    window.clearTimeout(storySwipeTimerRef.current);
    if(nextAccountIndex<0){
      if(!swipe){
        setCurrentStoryItem(storyAccounts[storyAccountIndex]||{items:storyGroup},0,storyAccountIndex);
        return;
      }
      setStoryDrag({x:Math.min(120,window.innerWidth*.22),y:0,active:false,transition:true});
      storySwipeTimerRef.current=window.setTimeout(()=>setStoryDrag({x:0,y:0,active:false,transition:true}),reduceMotion?0:250);
      return;
    }
    if(nextAccountIndex>=storyAccounts.length){
      if(direction>0&&swipe&&!reduceMotion){
        setStoryManualPaused(true);
        setStoryDrag({x:-window.innerWidth,y:0,active:false,transition:true});
        storySwipeTimerRef.current=window.setTimeout(()=>closeStoryViewer(),250);
      }else if(direction>0)closeStoryViewer();
      else setStoryDrag({x:0,y:0,active:false,transition:true});
      return;
    }
    const nextGroup=storyAccounts[nextAccountIndex];
    const nextIndex=direction>0?firstUnseenIndex(nextGroup):nextGroup.items.length-1;
    setCurrentStoryItem(nextGroup,nextIndex,nextAccountIndex);
    if(swipe&&!reduceMotion){
      setStoryDrag({x:direction>0?window.innerWidth:-window.innerWidth,y:0,active:false,transition:false});
      window.requestAnimationFrame(()=>setStoryDrag({x:0,y:0,active:false,transition:true}));
    }else{
      setStoryDrag({x:0,y:0,active:false,transition:true});
    }
  }
  function openStoryGroup(group){
    const items=Array.isArray(group?.items)?group.items:[group];
    if(group?.own&&!items.length){
      startStoryPicker("home");
      return;
    }
    const accountIndex=Math.max(0,storyAccounts.findIndex(account=>account.id===group?.id));
    const firstUnseen=items.findIndex(item=>!(storySeen[item.id]??!!item.seen));
    setStoryMenuOpen(false);
    setStoryDialog("");
    setStoryInputFocused(false);
    setStoryWindowActive(!document.hidden);
    if(!storyHistoryRef.current){
      try{window.history.pushState({...window.history.state,nodemiaStoryViewer:true},"",window.location.href);storyHistoryRef.current=true;}catch(error){}
    }
    setCurrentStoryItem({...group,items},firstUnseen>=0?firstUnseen:0,accountIndex);
  }
  function advanceStory(expectedId=story?.id,expectedGeneration=storyGenerationRef.current){
    if(!story||expectedId!==story.id||expectedGeneration!==storyGenerationRef.current||storyAdvancedRef.current===expectedGeneration)return;
    storyAdvancedRef.current=expectedGeneration;
    const nextIndex=storyIndex+1;
    if(nextIndex<storyGroup.length){
      setCurrentStoryItem({items:storyGroup},nextIndex,storyAccountIndex);
      return;
    }
    switchStoryAccount(1,false);
  }
  function previousStory(){
    if(!story)return;
    if(storyIndex>0){
      setCurrentStoryItem({items:storyGroup},storyIndex-1,storyAccountIndex);
      return;
    }
    if(storyAccountIndex>0){
      switchStoryAccount(-1,false);
      return;
    }
    setCurrentStoryItem(storyAccounts[storyAccountIndex]||{items:storyGroup},0,storyAccountIndex);
  }
  function handleStoryZoneTap(clientX,width){
    const zone=clientX<width/3?"previous":"next";
    const now=Date.now();
    if(storyTapRef.current.timer&&now-storyTapRef.current.last<300){
      window.clearTimeout(storyTapRef.current.timer);storyTapRef.current.timer=null;storyTapRef.current.last=0;likeStory();return;
    }
    window.clearTimeout(storyTapRef.current.timer);
    storyTapRef.current.last=now;
    const storyId=story?.id,token=storyGenerationRef.current;
    storyTapRef.current.timer=window.setTimeout(()=>{
      storyTapRef.current.timer=null;storyTapRef.current.last=0;
      if(zone==="previous")previousStory();
      else advanceStory(storyId,token);
    },300);
  }
  function beginStoryPointer(event){
    if(!story||storyMenuOpen||sheet||storyDialog||storyAddMode||event.target?.closest?.("button,input,textarea,select,.nd-story-reply-form,.nd-story-owner-menu"))return;
    if(event.pointerType==="mouse"&&event.button!==0)return;
    const target=event.currentTarget;
    storyGestureRef.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,time:Date.now(),held:false,moved:false};
    setStoryDrag({x:0,y:0,active:true,transition:false});
    try{target.setPointerCapture?.(event.pointerId);}catch(error){}
    window.clearTimeout(storyHoldTimerRef.current);
    storyHoldTimerRef.current=window.setTimeout(()=>{
      if(storyGestureRef.current&&!storyGestureRef.current.moved){
        storyGestureRef.current.held=true;
        setStoryHeld(true);
      }
    },200);
  }
  function moveStoryPointer(event){
    const gesture=storyGestureRef.current;
    if(!gesture||gesture.pointerId!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    gesture.lastX=event.clientX;gesture.lastY=event.clientY;
    if(Math.abs(dx)>8||Math.abs(dy)>8){
      gesture.moved=true;
      window.clearTimeout(storyHoldTimerRef.current);
    }
    setStoryDrag({x:dx,y:dy,active:true,transition:false});
  }
  function endStoryPointer(event){
    const gesture=storyGestureRef.current;
    if(!gesture||gesture.pointerId!==event.pointerId)return;
    window.clearTimeout(storyHoldTimerRef.current);
    storyGestureRef.current=null;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,elapsed=Date.now()-gesture.time;
    if(gesture.held){
      setStoryHeld(false);
      setStoryDrag({x:0,y:0,active:false,transition:true});
      return;
    }
    const fastFlick=elapsed<220;
    const horizontal=Math.abs(dx)>60||(fastFlick&&Math.abs(dx)>42);
    const vertical=Math.abs(dy)>120||(fastFlick&&Math.abs(dy)>70);
    if(horizontal&&Math.abs(dx)>1.5*Math.abs(dy)){
      switchStoryAccount(dx<0?1:-1,true);
      return;
    }
    if(vertical&&dy>0){
      closeStoryViewer();
      return;
    }
    if(gesture.moved){
      setStoryDrag({x:0,y:0,active:false,transition:true});
      return;
    }
    const rect=event.currentTarget.getBoundingClientRect();
    handleStoryZoneTap(event.clientX-rect.left,rect.width);
    setStoryDrag({x:0,y:0,active:false,transition:false});
  }
  function cancelStoryPointer(){
    window.clearTimeout(storyHoldTimerRef.current);
    storyGestureRef.current=null;
    setStoryHeld(false);
    setStoryDrag({x:0,y:0,active:false,transition:true});
  }
  function toggleStoryPlayback(){
    setStoryManualPaused(value=>!value);
    const video=storyVideoRef.current;
    if(video){if(video.paused)video.play().catch(()=>{});else video.pause();}
  }
  function toggleStoryMute(){
    const next=!storyMuted;setSharedAudioMuted(next);setStoryMuted(next);setHomeVideoMuted(next);
    if(storyVideoRef.current)storyVideoRef.current.muted=next;
  }
  function startStoryPicker(origin="home"){
    setStoryMenuOpen(false);setStoryDialog("");setStoryAddMode(true);setStoryAddOrigin(origin);
    setCreateType(FLAGS.createFlow?"ordinary":"story");setSelectedMedia([]);setMultiSelect(true);setCreateCaption("");setCreateTitle("");setAddStoryToMood(false);
    setCreateDraft(createEmptyDraft("story",DESKTOP_MODE));
    if(DESKTOP_MODE)setSheet({kind:"create",title:"Create"});else go("/create/media");
  }
  function closeStoryMenu(restoreFocus=true){
    setStoryMenuOpen(false);
    if(restoreFocus)window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());
  }
  function addStoryToBoard(boardId){
    if(!story?.mediaItemId){setStoryDialog("");announceStory("This story has no saved media to add.");window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());return;}
    const current=moodBoardMedia[boardId]||[];
    if(!current.includes(story.mediaItemId)){
      setMoodBoardMedia(rows=>({...rows,[boardId]:[...(rows[boardId]||[]),story.mediaItemId]}));
      setMoodMediaIds(ids=>ids.includes(story.mediaItemId)?ids:[...ids,story.mediaItemId]);
      announceStory("Story added to "+(moodBoards.find(board=>board.id===boardId)?.name||"Mood board")+".");
    }
    setStoryDialog("");
    window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());
  }
  function dismissStoryDialog(){setStoryDialog("");window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());}
  function requestAddToMoodBoards(){
    closeStoryMenu(true);
    if(moodBoards.length>1){
      openSheet({title:"Add to Mood boards",render:()=> <div className="nd-story-board-picker">{moodBoards.map(board=><button type="button" key={board.id} onClick={()=>{setSheet(null);addStoryToBoard(board.id);}}>{board.name}</button>)}</div>,onClose:()=>window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus())});
      return;
    }
    if(moodBoards[0])addStoryToBoard(moodBoards[0].id);
  }
  function removeCurrentStory(){
    if(!story)return;
    setSheet(null);
    const current=story;
    const nextItems=storyGroup.filter(item=>item.id!==current.id);
    setStoryMenuOpen(false);setStoryDialog("");
    setUserStories(rows=>rows.filter(item=>item.id!==current.id));
    if(current.mediaItemId){
      const media=mediaItems.find(item=>item.id===current.mediaItemId);
      const stillUsedByStory=userStories.some(item=>item.id!==current.id&&item.mediaItemId===current.mediaItemId);
      const stillUsedByPost=postsAdded.some(post=>post.mediaUrl===media?.url||(post.mediaItems||[]).some(item=>item.id===current.mediaItemId));
      const stillSavedToBoard=Object.values(moodBoardMedia).some(ids=>(ids||[]).includes(current.mediaItemId));
      if(!stillUsedByStory&&!stillUsedByPost&&!stillSavedToBoard){
        releaseMediaReference(current.mediaItemId).catch(error=>console.warn("Could not release deleted story media:",error));
        if(media?.url?.startsWith("blob:"))URL.revokeObjectURL(media.url);
        if(media?.thumb?.startsWith("blob:")&&media.thumb!==media.url)URL.revokeObjectURL(media.thumb);
        setMediaItems(items=>items.filter(item=>item.id!==current.mediaItemId));
        setMoodMediaIds(ids=>ids.filter(id=>id!==current.mediaItemId));
        try{
          const request=indexedDB.open("nodemia-media",1);
          request.onsuccess=()=>{const db=request.result;if(db.objectStoreNames.contains("items")){const tx=db.transaction("items","readwrite");tx.objectStore("items").delete(current.mediaItemId);tx.oncomplete=()=>db.close();tx.onerror=()=>db.close();}else db.close();};
        }catch(error){}
      }
    }
    if(nextItems.length){
      const nextIndex=Math.min(storyIndex,nextItems.length-1);
      setCurrentStoryItem({items:nextItems},nextIndex,storyAccountIndex);
      announceStory("Story deleted.");
      window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus()));
    }else{
      closeStoryViewer("Story deleted.");
    }
  }
  function handleStoryTap(advanceSingle=true){
    const now=Date.now();
    if(storyTapRef.current.timer&&now-storyTapRef.current.last<300){
      window.clearTimeout(storyTapRef.current.timer);storyTapRef.current.timer=null;storyTapRef.current.last=0;likeStory();return;
    }
    window.clearTimeout(storyTapRef.current.timer);
    storyTapRef.current.last=now;
    storyTapRef.current.timer=window.setTimeout(()=>{
      storyTapRef.current.timer=null;storyTapRef.current.last=0;
      if(advanceSingle)advanceStory();
    },300);
  }
  function go(p){
    const target=normalizeRoutePath(p);
    if(popoverMenu)closeMenu();
    setGlobalError(null);
    setRoute(target);
    const nextHash="#"+target;
    if(window.location.hash!==nextHash)window.location.hash=nextHash;
  }
  function beginCreateFlow(format="post"){
    const normalized=format==="ordinary"?"post":format;
    setStoryAddMode(false);setSelectedMedia([]);setMultiSelect(true);setCreateErrors({});setMediaFileErrors([]);selectedUploadKeysRef.current.clear();
    setCreateType("ordinary");
    setCreateDraft(createEmptyDraft(normalized,DESKTOP_MODE));
    if(DESKTOP_MODE)setSheet({kind:"create",title:"Create"});else{setSheet(null);go("/create/media");}
  }
  function changeCreateFlowStep(nextStep){
    setCreateDraft(current=>({...current,step:nextStep,updatedAt:Date.now()}));
    if(!createDraft.dialogMode)go("/create/"+(nextStep==="select"?"media":nextStep));
  }

    function openAssistant(){
      const current=normalizeRoutePath(route).split("?")[0];
      if(current==="/publish")return;
      setAssistantMenu(false);
      if(DESKTOP_MODE){if(current!=="/assistant")assistantReturnRoute.current=current;setAssistantMinimized(false);setSheet(null);go("/assistant");return;}
      openSheet("assistant",{title:"nodemia AI",footer:<AssistantComposer onSubmit={submitAssistant} onMenu={()=>setAssistantMenu(v=>!v)} busy={assistantBusy}/>});
    }
  function minimizeAssistant(){
    if(!DESKTOP_MODE)return;
    setAssistantMinimized(true);setAssistantMenu(false);setSheet(null);
    go(assistantReturnRoute.current&&assistantReturnRoute.current!=="/assistant"?assistantReturnRoute.current:"/home");
  }
  function reopenAssistant(){
    const current=normalizeRoutePath(route).split("?")[0];
    if(current!=="/assistant")assistantReturnRoute.current=current;
    setAssistantMinimized(false);setAssistantMenu(false);go("/assistant");
  }
  async function restoreAssistantConversation(conversationId){
    if(!conversationId||assistantBusy)return;
    try{
      let payload=null;
      let useDirectFunction=false;
      try{
        const {data,error}=await supabase?.auth?.getSession?.()||{};
        const token=data?.session?.access_token;
        if(error||!token)throw new Error("Sign in again to open this conversation.");
        const response=await fetch("/api/ai?conversationId="+encodeURIComponent(conversationId),{
          cache:"no-store",
          headers:{Authorization:"Bearer "+token,Accept:"application/json"}
        });
        const serverPayload=await response.json().catch(()=>({}));
        if(response.ok){
          payload=serverPayload;
          assistantDirectModeRef.current=false;
        }else if(response.status>=500){
          useDirectFunction=true;
        }else{
          throw new Error(serverPayload.error||"This conversation could not be opened.");
        }
      }catch(error){
        if(/sign in again/i.test(String(error?.message||"")))throw error;
        useDirectFunction=true;
      }

      if(useDirectFunction||assistantDirectModeRef.current){
        const {data:directPayload,error:directError}=await supabase.functions.invoke("nodemia-ai",{
          body:{action:"history",conversationId}
        });
        if(directError){
          let details="";
          try{details=await directError.context?.json?.().then(result=>result?.error||result?.message||"").catch(()=> "");}catch(parseError){}
          throw new Error(details||directError.message||"The conversation could not be loaded directly.");
        }
        payload=directPayload;
        assistantDirectModeRef.current=true;
      }

      if(!payload?.conversation)throw new Error("Conversation not found.");
      setAssistantConversationId(conversationId);
      setAssistantMessages((Array.isArray(payload.messages)?payload.messages:[]).map(item=>({
        id:item.id,role:item.role,text:item.content,proposal:item.proposal||null
      })));
      try{window.localStorage.setItem("nodemia.ai.active."+user.id,conversationId);}catch(error){}
      setAssistantMenu(false);
      go("/assistant");
    }catch(error){
      notify(error?.message||"This conversation could not be opened.");
    }
  }

  async function submitAssistant(text,retryMessageId=""){
    const prompt=String(text||"").trim().slice(0,4000);
    if(!prompt||assistantRequestRef.current)return;
    const clientMessageId=retryMessageId||(window.crypto?.randomUUID?.()||"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,value=>{const random=Math.random()*16|0;return(value==="x"?random:(random&3|8)).toString(16);}));

    if(retryMessageId){
      setAssistantMessages(current=>current.filter(item=>item.id!=="error-"+retryMessageId));
    }else{
      setAssistantMessages(current=>[...current,userMessage]);
    }
    assistantRequestRef.current=true;
    setAssistantBusy(true);
    try{
      const {data,error}=await supabase?.auth?.getSession?.()||{};
      const token=data?.session?.access_token;
      if(error||!token)throw new Error("Sign in again before using nodemia AI.");

      let payload=null;
      let useDirectFunction=true;
      if(!useDirectFunction){
        const requestOptions={
          method:"POST",
          headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},
          body:JSON.stringify({
            message:prompt,
            conversationId:assistantConversationId||null,
            clientMessageId
          }),
          cache:"no-store"
        };
        let response=null;
        for(let attempt=0;attempt<2;attempt++){
          try{
            response=await fetch("/api/ai",requestOptions);
            break;
          }catch(error){
            if(attempt===1){
              console.warn("[Nodemia AI] Render API could not be reached; using Supabase directly.");
              useDirectFunction=true;
              break;
            }
            await new Promise(resolve=>window.setTimeout(resolve,650));
          }
        }
        if(response){
          const serverPayload=await response.json().catch(()=>({}));
          if(response.ok){
            payload=serverPayload;
          }else if(response.status>=500){
            console.warn("[Nodemia AI] Render AI route returned a server error; using Supabase directly.",response.status);
            useDirectFunction=true;
          }else{
            throw new Error(serverPayload.error||"Nodemia AI could not process this message.");
          }
        }else if(!useDirectFunction){
          useDirectFunction=true;
        }
      }

      if(useDirectFunction){
        const directHistory=assistantMessages
          .filter(item=>!item.isError)
          .map(item=>({id:item.id,role:item.role==="assistant"?"assistant":"user",content:String(item.text||"")}))
          .filter(item=>item.content);
        const lastMessage=directHistory[directHistory.length-1];
        if(!lastMessage||lastMessage.id!==clientMessageId){
          directHistory.push({id:clientMessageId,role:"user",content:prompt});
        }
        const functionUrl=String(supabase?.supabaseUrl||"").replace(/\/+$/,"")+"/functions/v1/nodemia-ai";
        const publicKey=String(supabase?.supabaseKey||"");
        if(!/^https:\/\//i.test(functionUrl)||!publicKey){
          throw new Error("Nodemia AI connection is not configured correctly. Refresh the app and sign in again.");
        }
        const directResponse=await fetch(functionUrl,{
          method:"POST",
          cache:"no-store",
          headers:{
            Authorization:"Bearer "+token,
            apikey:publicKey,
            "Content-Type":"application/json",
            Accept:"application/json"
          },
          body:JSON.stringify({
            messages:directHistory.slice(-12).map(({role,content})=>({role,content})),
            provider:"groq",
            persist:true,
            conversationId:assistantConversationId||null,
            clientMessageId
          })
        });
        const directPayload=await directResponse.json().catch(()=>({}));
        if(!directResponse.ok){
          const detail=String(directPayload?.error||directPayload?.message||"").trim();
          throw new Error(detail||"Nodemia AI Edge Function returned HTTP "+directResponse.status+".");
        }
        payload={
          ...directPayload,
          proposal:normalizeAiProposal(directPayload?.proposalCall)||directPayload?.proposal||null
        };
        assistantDirectModeRef.current=true;
      }else{
        assistantDirectModeRef.current=false;
      }

      const reply=String(payload?.reply||payload?.assistantMessage?.content||"").trim();
      if(!reply)throw new Error("Nodemia AI did not return a usable response. Try again.");
      const conversationId=String(payload?.conversationId||"");
      if(conversationId){
        setAssistantConversationId(conversationId);
        try{window.localStorage.setItem("nodemia.ai.active."+user.id,conversationId);}catch(error){}
      }
      setAssistantMessages(current=>[
        ...current.filter(item=>item.id!=="error-"+clientMessageId),
        {id:payload?.assistantMessage?.id||("assistant-"+Date.now()),role:"assistant",text:reply,proposal:payload?.proposal||payload?.assistantMessage?.proposal||null}
      ]);
      if(!useDirectFunction){
        try{
          const listResponse=await fetch("/api/ai",{headers:{Authorization:"Bearer "+token,Accept:"application/json"},cache:"no-store"});
          const listPayload=await listResponse.json().catch(()=>({}));
          if(listResponse.ok&&Array.isArray(listPayload.conversations))setAssistantConversations(listPayload.conversations);
        }catch(historyError){
          console.warn("[Nodemia AI] Reply was saved, but conversation list refresh failed.");
        }
      }else if(Array.isArray(payload?.conversations)){
        setAssistantConversations(payload.conversations);
      }
    }catch(error){
      const rawError=String(error?.message||"");
      const safeError=/failed to fetch|fetch failed|network|load failed|timeout/i.test(rawError)
        ?"Nodemia AI's direct service could not be reached. Check your connection and retry."
        :(rawError||"Nodemia AI is temporarily unavailable. Try again.");
      setAssistantMessages(current=>[
        ...current.filter(item=>item.id!=="error-"+clientMessageId),
        {id:"error-"+clientMessageId,role:"assistant",isError:true,text:safeError,retryPrompt:prompt,retryId:clientMessageId}
      ]);
    }finally{
      assistantRequestRef.current=false;
      setAssistantBusy(false);
    }
  }

  async function inspectVideoFile(file){
    const sourceUrl=URL.createObjectURL(file);
    try{
      return await new Promise((resolve,reject)=>{
        const video=document.createElement("video");
        let finished=false;
        const finish=(error,value)=>{
          if(finished)return;
          finished=true;
          video.pause();
          video.removeAttribute("src");
          video.load();
          URL.revokeObjectURL(sourceUrl);
          if(error)reject(error);else resolve(value);
        };
        video.preload="metadata";
        video.muted=true;
        video.onloadedmetadata=()=>{
          if(!Number.isFinite(video.duration)||video.duration>LIMITS.videoDurationSeconds){
            const error=new Error("Videos must be 90 seconds or shorter.");
            error.code="MEDIA_VIDEO_DURATION_EXCEEDED";
            finish(error);
          }
        };
        video.onloadeddata=()=>{
          if(finished)return;
          const width=video.videoWidth||0,height=video.videoHeight||0;
          if(!width||!height){finish(new Error("Can't read this file"));return;}
          const scale=Math.min(1,320/Math.max(width,height));
          const canvas=document.createElement("canvas");
          canvas.width=Math.max(1,Math.round(width*scale));
          canvas.height=Math.max(1,Math.round(height*scale));
          const context=canvas.getContext("2d");
          if(!context){finish(null,{width,height,duration:video.duration||0,poster:null});return;}
          try{
            context.drawImage(video,0,0,canvas.width,canvas.height);
            canvas.toBlob(blob=>finish(null,{width,height,duration:video.duration||0,poster:blob}),"image/jpeg",0.75);
          }catch(error){finish(null,{width,height,duration:video.duration||0,poster:null});}
        };
        video.onerror=()=>finish(new Error("Can't read this file"));
        video.src=sourceUrl;
        video.load();
      });
    }catch(error){
      URL.revokeObjectURL(sourceUrl);
      throw error;
    }
  }

  function mediaFileExtension(mime){
    const type=String(mime||"").toLowerCase();
    if(type==="image/jpeg")return "jpg";
    const extension=type.split("/")[1]||"bin";
    return extension.replace(/[^a-z0-9.+-]/g,"")||"bin";
  }


  async function importMediaFiles(files,{replaceSelection=false,existingSelection=null}={}){
    const inputFiles=Array.from(files||[]);
    if(replaceSelection){
      setSelectedMedia([]);
      selectedUploadKeysRef.current.clear();
    }
    setMediaFileErrors([]);
    setCreateErrors(rows=>({...rows,media:""}));
    const existingCount=Array.isArray(existingSelection)?existingSelection.length:(replaceSelection?0:selectedMedia.length);
    const addedIds=[];
    const ownerId=String(user?.id||storageAccountId||"local-owner");
    const batchId=typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():"batch-"+Date.now()+"-"+Math.random().toString(36).slice(2);
    for(const file of inputFiles){
      const duplicateKey=[String(file.name||""),Number(file.size)||0,Number(file.lastModified)||0].join(":");
      if(selectedUploadKeysRef.current.has(duplicateKey))continue;
      if(existingCount+addedIds.length>=LIMITS.itemsPerPost){
        setMediaFileErrors(rows=>[...rows,{id:"limit-"+Date.now()+"-"+addedIds.length,name:file.name||"Selected file",message:"You can add up to 10"}]);
        continue;
      }
      selectedUploadKeysRef.current.add(duplicateKey);
      let reservedMediaId="";
      let markReservationFailed=false;
      let uploadStage="validating the file";
      let localPreviewId="";
      let localPreviewUrl="";
      const uploadedKeys=[];
      try{
        const mime=String(file.type||"").toLowerCase();
        const isImage=mime.startsWith("image/");
        const isVideo=mime.startsWith("video/");
        if((!isImage&&!isVideo)||!SUPPORTED_MEDIA_TYPES.has(mime)){
          throw new Error("Use JPEG, PNG, WebP, GIF, AVIF, HEIC, SVG, MP4, WebM or MOV media.");
        }
        const maxBytes=isImage?LIMITS.imageBytes:LIMITS.videoBytes;
        if(Number(file.size)>maxBytes){
          const error=new Error(isImage?"Images must be 25 MB or smaller.":"Videos must be 50 MB or smaller.");
          error.code=isImage?"MEDIA_IMAGE_TOO_LARGE":"MEDIA_VIDEO_TOO_LARGE";
          throw error;
        }
        if(isImage){
          localPreviewId="local-preview-"+batchId+"-"+addedIds.length;
          localPreviewUrl=URL.createObjectURL(file);
          const preview={id:localPreviewId,mediaId:localPreviewId,type:file.type,mime:file.type,kind:"image",status:"uploading",name:file.name,url:localPreviewUrl,thumb:localPreviewUrl,large:localPreviewUrl,sourceFile:file};
          setMediaItems(rows=>[preview,...rows.filter(row=>row.id!==localPreviewId)]);
          setSelectedMedia(rows=>rows.length<LIMITS.itemsPerPost?[...rows,localPreviewId]:rows);
        }

        let metadata,storedObjects=[];
        uploadStage=isImage?"preparing your original photo":"preparing your video";
        if(isImage){
          const sha256=await sha256Blob(file);
          const id=await makeMediaId(ownerId,sha256);
          const originalKey="media/"+ownerId.replace(/[^a-zA-Z0-9_-]/g,"_")+"/"+sha256+"-original."+mediaFileExtension(file.type);
          storedObjects=[{key:originalKey,blob:file,contentType:file.type,cacheControl:"public, max-age=31536000, immutable"}];
          metadata={
            id,name:file.name,ownerId,kind:"image",status:"ready",mime:file.type,
            width:0,height:0,bytesOriginal:file.size,
            bytesStored:file.size,sha256,
            variants:[
              {name:"original",key:originalKey,mime:file.type,width:0,height:0,bytes:file.size},
              {name:"feed",key:originalKey,mime:file.type,width:0,height:0,bytes:file.size},
              {name:"thumb",key:originalKey,mime:file.type,width:0,height:0,bytes:file.size}
            ],
            posterKey:null,refs:0,createdAt:Date.now(),storageMode:"supabase"
          };
        }else{
          const inspection=await inspectVideoFile(file);
          const sha256=await sha256Blob(file);
          const id=await makeMediaId(ownerId,sha256);
          const originalKey="media/"+ownerId.replace(/[^a-zA-Z0-9_-]/g,"_")+"/"+sha256+"-original."+mediaFileExtension(file.type);
          storedObjects.push({key:originalKey,blob:file,contentType:file.type,cacheControl:"private, max-age=0"});
          let posterKey=null,posterBytes=0;
          if(inspection.poster){
            posterKey="media/"+ownerId.replace(/[^a-zA-Z0-9_-]/g,"_")+"/"+sha256+"-poster.jpg";
            storedObjects.push({key:posterKey,blob:inspection.poster,contentType:"image/jpeg",cacheControl:"public, max-age=31536000, immutable"});
            posterBytes=inspection.poster.size||0;
          }
          metadata={
            id,name:file.name,ownerId,kind:"video",status:"uploaded",mime:file.type,
            width:inspection.width,height:inspection.height,durationSec:inspection.duration,
            bytesOriginal:file.size,bytesStored:file.size+posterBytes,sha256,
            variants:[{name:"original",key:originalKey,mime:file.type,width:inspection.width,height:inspection.height,bytes:file.size}],
            posterKey,refs:0,createdAt:Date.now(),storageMode:"supabase"
          };
        }

        if(isImage){
          storedObjects=storedObjects.map(object=>({
            ...object,
            cacheControl:"public, max-age=31536000, immutable"
          }));
        }
        const reservedBytes=storedObjects.reduce((total,object)=>total+(Number(object.blob?.size)||0),0);
        uploadStage="reserving storage space";
        const reservation=await reserveMediaRecord(metadata,{batchId,reservedBytes});
        metadata.id=String(reservation.id||metadata.id);
        const reusableReservation=reservation.duplicate&&["ready","uploaded"].includes(reservation.status);
        if(!reusableReservation&&reservation.status!=="failed"){
          reservedMediaId=metadata.id;
          markReservationFailed=true;
        }
        uploadStage="saving a local recovery copy";
        try{
          await saveCreateDraftBlob(storageAccountId,metadata.id,file);
        }catch(recoveryError){
          console.warn("[Nodemia media] Local recovery copy unavailable; continuing with cloud upload.",{
            code:String(recoveryError?.code||"").slice(0,60),
            message:String(recoveryError?.message||"").slice(0,120)
          });
        }
        if(Array.isArray(reservation.variants)&&reservation.variants.length)metadata.variants=reservation.variants;
        if(reusableReservation){
          metadata.status=reservation.status;
        }else{
          if(reservation.status==="failed")throw new Error("This media upload previously failed. Remove the failed item and try again.");
          uploadStage="uploading to Supabase Storage";
          for(const object of storedObjects){
            await putObject(object.key,object.blob,{
              contentType:object.contentType,
              cacheControl:object.cacheControl||"private, max-age=0"
            });
            uploadedKeys.push(object.key);
          }
          uploadStage="saving the media record";
          await putMediaRecord(metadata);
          reservedMediaId="";
          markReservationFailed=false;
          uploadedKeys.length=0;
        }

        uploadStage="verifying the uploaded media";
        const variantByName=Object.fromEntries((metadata.variants||[]).map(variant=>[variant.name,variant]));
        const primaryVariant=metadata.kind==="video"?(variantByName.original||variantByName.feed):(variantByName.feed||variantByName.large);
        const thumbVariant=variantByName.thumb;
        const url=await getUrl(primaryVariant?.key);
        const thumb=metadata.posterKey?await getUrl(metadata.posterKey):await getUrl((thumbVariant||primaryVariant)?.key);
        const large=await getUrl((variantByName.large||primaryVariant)?.key);
        const item={
          ...metadata,mediaId:metadata.id,type:metadata.mime,
          url,thumb:thumb||url,large:large||url,
          duration:Number(metadata.durationSec)||0
        };
        if(!url)throw new Error("The saved media could not be reopened.");
        setMediaItems(rows=>[item,...rows.filter(row=>row.id!==item.id&&row.id!==localPreviewId)]);
        addedIds.push(item.id);
        setSelectedMedia(rows=>{
          const next=rows.map(id=>id===localPreviewId?item.id:id);
          return next.includes(item.id)?next:next.length<LIMITS.itemsPerPost?[...next,item.id]:next;
        });
        if(localPreviewUrl)URL.revokeObjectURL(localPreviewUrl);
      }catch(error){
        if(reservedMediaId&&markReservationFailed){
          try{await failMediaUpload(reservedMediaId,error?.message||"Media upload failed.");}catch(cleanupError){console.warn("Could not release media reservation:",cleanupError);}
        }
        if(uploadedKeys.length){
          await Promise.all(uploadedKeys.map(key=>deleteObject(key).catch(cleanupError=>{
            console.warn("Could not clean up a failed media upload:",cleanupError);
          })));
        }
        const rawError=String(error?.message||"").replace(/\s+/g," ").trim().slice(0,180);
        console.error("[Nodemia media] Upload failed:",{
          stage:uploadStage,
          name:String(error?.name||"Error").slice(0,60),
          code:String(error?.code||"").slice(0,60),
          statusCode:String(error?.statusCode||error?.status||"").slice(0,20),
          message:rawError
        });
        const networkFailure=/failed to fetch|fetch failed|network|load failed|timed out|timeout/i.test(rawError);
        const message=error?.code==="MEDIA_DEVICE_QUOTA_EXCEEDED"?"Not enough space on this device":
          error?.code==="MEDIA_IMAGE_TOO_LARGE"?"Images must be 25 MB or smaller.":
          error?.code==="MEDIA_VIDEO_TOO_LARGE"?"Videos must be 50 MB or smaller.":
          error?.code==="MEDIA_IMAGE_DECODE_FAILED"?(rawError||"This image format could not be read. Choose a JPEG or PNG photo."):
          error?.message==="Only photos and videos can be added."?error.message:
          error?.message==="Videos must be 90 seconds or shorter."?error.message:
          networkFailure?"Connection to media storage failed during "+uploadStage+". Check your connection and retry.":
          rawError?"Could not complete media upload while "+uploadStage+". "+rawError:
          "Could not complete media upload while "+uploadStage+".";
        setCreateErrors(rows=>({...rows,media:message}));
        if(localPreviewId){
          setMediaItems(rows=>rows.map(item=>item.id===localPreviewId?{...item,status:"failed",sourceFile:file,uploadError:message}:item));
        }
        selectedUploadKeysRef.current.delete(duplicateKey);
        setMediaFileErrors(rows=>[...rows,{id:"error-"+Date.now()+"-"+Math.random().toString(36).slice(2),mediaId:localPreviewId||"",name:file.name||"Selected file",message}]);
      }
    }
    return addedIds;
  }

  function retryMediaUpload(mediaId){
    const item=mediaItems.find(row=>row.id===mediaId);
    const file=item?.sourceFile;
    if(!(file instanceof File)){
      notify("Choose the photo again to retry this upload.");
      return;
    }
    const duplicateKey=[String(file.name||""),Number(file.size)||0,Number(file.lastModified)||0].join(":");
    selectedUploadKeysRef.current.delete(duplicateKey);
    const nextSelection=selectedMedia.filter(id=>id!==mediaId);
    setSelectedMedia(nextSelection);
    setMediaItems(rows=>rows.filter(row=>row.id!==mediaId));
    if(String(item.url||"").startsWith("blob:"))URL.revokeObjectURL(item.url);
    void importMediaFiles([file],{existingSelection:nextSelection});
  }

  function importMedia(event){
    const files=Array.from(event.target.files||[]);
    event.target.value="";
    void importMediaFiles(files);
  }

  function handleHomeMediaPicked(files){
    setCreateDraft(createEmptyDraft("post",false));
    setStoryAddMode(false);
    setStoryDialog("");
    setCreateType("ordinary");
    setCreateCaption("");
    setCreateTitle("");
    setMultiSelect(true);
    setSelectedMedia([]);
    setCreateErrors({});
    setMediaFileErrors([]);
    selectedUploadKeysRef.current.clear();
    go("/create/media");
    void importMediaFiles(files,{replaceSelection:true});
  }

  useEffect(()=>{
    const read=()=>{
      const hashRoute=window.location.hash.replace(/^#/,"");
      const pathRoute=window.location.pathname&&window.location.pathname!=="/"?window.location.pathname+window.location.search:"/home";
      const next=normalizeRoutePath(hashRoute||pathRoute);
      setRoute(next);
      setRouteReady(true);
      setGlobalError(null);
    };
    if(!window.location.hash&&window.location.pathname==="/")window.location.hash="#/home";
    read();
    window.addEventListener("hashchange",read);
    return()=>window.removeEventListener("hashchange",read);
  },[]);
    useEffect(()=>{const err=e=>setGlobalError(e.error||new Error(e.message||"Browser error")),rej=e=>setGlobalError(e.reason instanceof Error?e.reason:new Error(String(e.reason||"Unhandled rejection")));window.addEventListener("error",err);window.addEventListener("unhandledrejection",rej);return()=>{window.removeEventListener("error",err);window.removeEventListener("unhandledrejection",rej);};},[]);
  useEffect(()=>{
    let cancelled=false;
    async function loadMediaLibrary(){
      try{
        const activeOwnerId=String(user?.id||storageAccountId||"local-owner");
        const records=await getMediaRecords(activeOwnerId);
        const rows=await Promise.all(records.filter(record=>["ready","uploaded"].includes(record.status)).map(async record=>{
          const byName=Object.fromEntries((record.variants||[]).map(variant=>[variant.name,variant]));
          const primary=record.kind==="video"?(byName.original||byName.feed):(byName.feed||byName.large);
          const thumbVariant=byName.thumb||primary;
          const url=await getUrl(primary?.key);
          const thumb=record.posterKey?await getUrl(record.posterKey):await getUrl(thumbVariant?.key);
          const large=await getUrl((byName.large||primary)?.key);
          return {
            ...record,
            mediaId:record.id,
            type:record.mime||"application/octet-stream",
            duration:Number(record.durationSec)||0,
            width:Number(record.width)||0,
            height:Number(record.height)||0,
            url,
            thumb:thumb||url,
            large:large||url
          };
        }));
        if(!cancelled)setMediaItems(rows.filter(item=>item.url||item.thumb));
      }catch(error){
        console.warn("Media library unavailable",error);
      }
    }
    loadMediaLibrary();
    return()=>{cancelled=true;};
  },[user?.id,storageAccountId]);
  useEffect(()=>{try{const schema=window.localStorage.getItem("nodemia.profile.schema");if(schema!=="2"){["nodemia.profilePhoto","nodemia.coverPhoto","nodemia.coverBlur"].forEach(k=>window.localStorage.removeItem(k));window.localStorage.setItem("nodemia.profile.schema","2");}const p=window.localStorage.getItem("nodemia.profilePhoto"),cover=window.localStorage.getItem("nodemia.coverPhoto"),blur=window.localStorage.getItem("nodemia.coverBlur");if(!user?.id){if(p)setProfilePhoto(p);if(cover)setCoverPhoto(cover);if(blur!==null)setCoverBlur(Number(blur)||0);}else{setCoverPhoto(null);setCoverBlur(16);}}catch(e){console.warn("Profile storage reset to defaults.",e);setProfilePhoto(PROFILE_PHOTO_SEED);setCoverPhoto(null);setCoverBlur(16);}},[user?.id]);
  useEffect(()=>{
    try{
      const profileId=window.localStorage.getItem("nodemia.profilePhotoId");
      const coverId=window.localStorage.getItem("nodemia.coverPhotoId");
      const profileMedia=mediaItems.find(item=>item.id===profileId);
      const coverMedia=mediaItems.find(item=>item.id===coverId);
      if(profileMedia?.url)setProfilePhoto(profileMedia.large||profileMedia.url);
      if(coverMedia?.url)setCoverPhoto(coverMedia.large||coverMedia.url);
    }catch(error){}
  },[mediaItems]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.userStories",JSON.stringify(mediaSafeMetadata(userStories)));}catch(e){notify("Story saved for this session; browser storage is full.");}},[userStories]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.moodMediaIds",JSON.stringify(moodMediaIds));}catch(e){notify("Mood board saved for this session; browser storage is full.");}},[moodMediaIds]);
  useEffect(()=>{if(storyMenuOpen){window.requestAnimationFrame(()=>storyMenuRef.current?.querySelector("button")?.focus());}},[storyMenuOpen]);
  useEffect(()=>{if(storyAddMode&&!route.startsWith("/create/")){setStoryAddMode(false);setSelectedMedia([]);window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());}},[route,storyAddMode]);
  useEffect(()=>{if(!storyAddMode&&story&&storyAddOrigin==="viewer"){window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus());}},[storyAddMode,story?.id]);
  useEffect(()=>{if(storyDialog){window.requestAnimationFrame(()=>document.querySelector(".nd-story-dialog button")?.focus());}},[storyDialog]);
  useEffect(()=>{
    if(!storyMenuOpen)return;
    const onOutside=event=>{
      const target=event.target;
      if(storyMenuRef.current?.contains(target)||storyMenuButtonRef.current?.contains(target))return;
      closeStoryMenu();
    };
    document.addEventListener("pointerdown",onOutside,true);
    return()=>document.removeEventListener("pointerdown",onOutside,true);
  },[storyMenuOpen]);
  useEffect(()=>{const node=chatStoriesRef.current;if(node)node.style.setProperty("--p",chatStoriesExpanded?"1":"0");},[chatStoriesExpanded]);
  useEffect(()=>{const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",route==="/reels"?"#0F5C42":"#FFFFFF");const viewport=window.visualViewport;let raf=0;const setViewportVars=()=>{window.cancelAnimationFrame(raf);raf=window.requestAnimationFrame(()=>{const height=viewport?.height||window.innerHeight;const keyboard=Math.max(0,window.innerHeight-height-(viewport?.offsetTop||0));document.documentElement.style.setProperty("--nd-vh",window.innerHeight+"px");document.documentElement.style.setProperty("--kb",keyboard+"px");});};setViewportVars();viewport?.addEventListener("resize",setViewportVars);viewport?.addEventListener("scroll",setViewportVars);window.addEventListener("resize",setViewportVars);return()=>{window.cancelAnimationFrame(raf);viewport?.removeEventListener("resize",setViewportVars);viewport?.removeEventListener("scroll",setViewportVars);window.removeEventListener("resize",setViewportVars);document.documentElement.style.removeProperty("--nd-vh");document.documentElement.style.removeProperty("--kb");};},[route]);
  const allPosts=useMemo(()=>[...postsAdded,...POSTS].map(post=>{
    const storedItems=Array.isArray(post.mediaItems)?post.mediaItems:Array.isArray(post.media)?post.media:null;
    const resolvedItems=storedItems?.map((item,index)=>{
      const media=mediaItems.find(row=>row.id===String(item.mediaId||item.id||""));
      return {
        ...item,
        ...(media?{...media,mediaId:media.id,id:item.id||media.id}:{}),
        ...((mediaDimensions[post.id]?.items||[])[index]||{})
      };
    });
    const primaryMedia=mediaItems.find(row=>row.id===String(post.mediaId||post.mediaItemId||""))||resolvedItems?.[0]||null;
    const audioId=String(post.audio?.mediaRef||post.audio?.id||"");
    const audioMedia=audioId?mediaItems.find(row=>String(row.id)===audioId||String(row.mediaId)===audioId):null;
    let audioReported=!!(audioMedia?.audioTakedown||post.audio?.takedown||post.audio?.audioTakedown);
    try{audioReported=audioReported||JSON.parse(window.localStorage.getItem("nodemia.audio.takedown")||"[]").map(String).includes(audioId);}catch(error){}
    return {
      ...post,
      ...(post.audio?{audio:{...post.audio,url:audioMedia?.url||post.audio.url,audioTakedown:audioReported,takedown:audioReported}}:{}),
      ...(primaryMedia?{
        mediaUrl:primaryMedia.url,
        mediaThumb:primaryMedia.thumb,
        mediaType:primaryMedia.type,
        mediaWidth:primaryMedia.width,
        mediaHeight:primaryMedia.height,
        mediaDuration:primaryMedia.duration
      }:{}),
      ...(storedItems?{mediaItems:resolvedItems}:{}),
      ...(mediaDimensions[post.id]||{}),
      postOptions:{...(post.postOptions||{}),...(postOptionsStore[post.id]||{})}
    };
  }),[postsAdded,postOptionsStore,mediaDimensions,mediaItems]);
  const feedPosts=useMemo(()=>{
    const visible=allPosts.filter(post=>{
      if(!canSeePost(post))return false;
      if(mutedTopics.includes(post.category)||mutedTopics.includes(post.account))return false;
      return true;
    });
    return activeFeed==="For you"?visible.filter(p=>p.id.startsWith("local-")||p.suggested):visible.filter(p=>p.category===activeFeed);
  },[allPosts,activeFeed,hiddenPostIds,mutedTopics,following,username,createCloseFriends]);
  useEffect(()=>{
    if(route.split("?")[0]!=="/explore"||normalizeSearch(exploreQuery))return;
    const node=exploreSentinelRef.current;
    if(!node)return;
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)&&exploreLimit<allPosts.length)setExploreLimit(value=>Math.min(value+24,allPosts.length));
    },{root:document.querySelector(".nd-app-viewport"),rootMargin:"360px 0px"});
    observer.observe(node);
    return()=>observer.disconnect();
  },[route,exploreQuery,exploreLimit,allPosts.length]);
  const homeStories=useMemo(()=>{
    const ownItems=userStories.map(item=>{
      const media=mediaItems.find(mediaItem=>mediaItem.id===item.mediaItemId);
      return {...item,mediaUrl:media?.url||item.mediaUrl,mediaType:media?.type||item.mediaType,mediaThumb:media?.thumb||item.mediaThumb};
    }).sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
    const source=STORIES.filter(item=>!item.own);
    const grouped=new Map();
    source.forEach(item=>{
      const key=String(item.accountId||item.account||item.name||item.id).trim().toLowerCase();
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(item);
    });
    const groups=Array.from(grouped.entries()).map(([key,items])=>{
      const latest=items[items.length-1];
      const seen=items.every(item=>storySeen[item.id]??!!item.seen);
      return {id:"story-group-"+key,accountId:key,own:false,name:latest.name||key,initials:latest.initials||"ND",tone:latest.tone||"mint",seen,items,count:items.length,latest,mediaUrl:latest.mediaUrl||latest.mediaThumb||"",mediaType:latest.mediaType||"",mediaThumb:latest.mediaThumb||""};
    });
    const latest=ownItems[ownItems.length-1]||null;
    const isVideo=String(latest?.mediaType||"").startsWith("video/");
    const ownGroup={
      id:"story-group-current-user",accountId:"current-user",own:true,name:"My story",
      initials:initials||"ND",tone:"mint",seen:ownItems.length?ownItems.every(item=>storySeen[item.id]??!!item.seen):true,
      items:ownItems,count:ownItems.length,latest,
      mediaUrl:latest?(isVideo?(latest.mediaThumb||""):(latest.mediaUrl||latest.mediaThumb||"")):"",
      mediaType:isVideo?"image/thumbnail":(latest?.mediaType||""),mediaThumb:latest?.mediaThumb||""
    };
    return [ownGroup,...groups];
  },[userStories,mediaItems,storySeen]);
  const storyAccounts=useMemo(()=>homeStories.filter(group=>Array.isArray(group.items)&&group.items.length>0),[homeStories]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.moodBoards",JSON.stringify(moodBoards));}catch(e){}},[moodBoards]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.moodBoardMedia",JSON.stringify(moodBoardMedia));}catch(e){}},[moodBoardMedia]);
  useEffect(()=>{
    const timerState=storyTimerRef.current;
    if(timerState.handle){window.clearTimeout(timerState.handle);timerState.handle=null;}
    if(!story){timerState.storyId=null;timerState.remaining=5000;timerState.startedAt=0;return;}
    if(timerState.storyId!==story.id){
      timerState.storyId=story.id;
      timerState.remaining=5000;
      timerState.startedAt=0;
    }
    const paused=storyMenuOpen||!!storyDialog||!!sheet||storyAddMode||storyHeld||storyManualPaused||storyInputFocused||!storyWindowActive;
    if(paused){
      if(timerState.startedAt){
        timerState.remaining=Math.max(0,timerState.remaining-(Date.now()-timerState.startedAt));
        timerState.startedAt=0;
      }
      storyVideoRef.current?.pause();
      return;
    }
    const video=storyVideoRef.current;
    if(video){video.muted=storyMuted;video.play().catch(()=>{});return ()=>video.pause();}
    const duration=Math.max(0,timerState.remaining);
    const expectedId=story.id;
    const expectedGeneration=storyGenerationRef.current;
    timerState.startedAt=Date.now();
    timerState.handle=window.setTimeout(()=>{
      timerState.handle=null;timerState.startedAt=0;timerState.remaining=5000;advanceStory(expectedId,expectedGeneration);
    },duration);
    return ()=>{
      if(timerState.handle){
        window.clearTimeout(timerState.handle);
        timerState.handle=null;
        if(timerState.startedAt){
          timerState.remaining=Math.max(0,timerState.remaining-(Date.now()-timerState.startedAt));
          timerState.startedAt=0;
        }
      }
    };
  },[story?.id,storyIndex,storyAccountIndex,storyMenuOpen,storyDialog,storyAddMode,sheet,storyHeld,storyInputFocused,storyWindowActive,storyMuted]);
  useEffect(()=>{
    if(!story)return;
    const update=()=>setStoryWindowActive(!document.hidden);
    const onBlur=()=>setStoryWindowActive(false);
    const onFocus=()=>setStoryWindowActive(!document.hidden);
    update();
    document.addEventListener("visibilitychange",update);
    window.addEventListener("blur",onBlur);
    window.addEventListener("focus",onFocus);
    return()=>{
      document.removeEventListener("visibilitychange",update);
      window.removeEventListener("blur",onBlur);
      window.removeEventListener("focus",onFocus);
    };
  },[!!story]);
  useEffect(()=>{
    if(!story)return;
    const onKey=event=>{
      if(event.target?.matches?.("input,textarea,select,[contenteditable=true]"))return;
      if(sheet||storyMenuOpen||storyDialog||storyAddMode)return;
      if(event.key==="ArrowRight"){event.preventDefault();advanceStory(story.id,storyGenerationRef.current);}
      else if(event.key==="ArrowLeft"){event.preventDefault();previousStory();}
      else if(event.code==="Space"){event.preventDefault();toggleStoryPlayback();}
      else if(event.key.toLowerCase()==="m"&&String(story?.mediaType||mediaItems.find(item=>item.id===story?.mediaItemId)?.type||"").startsWith("video")){event.preventDefault();toggleStoryMute();}
    };
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[story?.id,storyIndex,storyAccountIndex,storyMuted,storyManualPaused,sheet,storyMenuOpen,storyDialog,storyAddMode]);
  useEffect(()=>{
    const isOpen=!!sheet;
    if(isOpen&&!wasSheetOpenRef.current){sheetFocusRef.current=document.activeElement;wasSheetOpenRef.current=true;}
    if(!isOpen&&wasSheetOpenRef.current){
      const target=sheetFocusRef.current;sheetFocusRef.current=null;wasSheetOpenRef.current=false;
      if(target?.isConnected)window.requestAnimationFrame(()=>target.focus?.({preventScroll:true}));
    }
  },[!!sheet]);
  const visibleChats=chatItems.filter(c=>(!search||(c.name+" "+c.preview).toLowerCase().includes(search.toLowerCase()))&&(filter==="All"||(filter==="Unread"&&c.unread)||(filter==="Groups"&&c.kind==="group")||(filter==="Business"&&c.kind==="business")));
  function openSheet(kind,data={}){
    if(kind==="create"&&FLAGS.createFlow&&DESKTOP_MODE){beginCreateFlow("post");return;}
    if(typeof kind==="object"&&kind){setSheet({kind:"custom",...kind});return;}
    setSheet({kind,...data});
  }
  function requestCloseSheet(){
    if(!sheet)return;
    const active=sheet;
    const createActive=active.kind==="create"||active.kind==="create-details";
    const dirty=!!(selectedMedia.length||createCaption||createTitle||createSong.url||createPoll.question||createPrompt||createTags.length);
    if(createActive&&dirty){
      const discard=()=>{
        setSelectedMedia([]);setCreateCaption("");setCreateTitle("");setCreateSong({title:"",url:""});setCreateTags([]);setCreatePoll({question:"",options:["",""],duration:"1 day"});setCreatePrompt("");setCreateErrors({});setEditingDraftId("");setEditingPostId("");setCreateDraft(createEmptyDraft());
        clearCreateDraft(storageAccountId).catch(()=>{});
        setSheet(null);go("/home");
      };
      setSheet({kind:"ui-dialog",title:"Discard post?",message:"You have unsaved changes. Keep editing or discard this post?",alert:true,onClose:()=>setSheet(active),actions:[
        {label:"Keep editing",variant:"outline",onClick:()=>setSheet(active)},
        {label:"Discard",variant:"danger",onClick:discard}
      ]});
      return;
    }
    setSheet(null);active.onClose?.();
  }
  function registerBusinessOverlay(open,close){setBusinessOverlayOpen(!!open);if(typeof close==="function")setBusinessOverlayClose(()=>close);}
  function openDialog({title,message,actions=[],alert=false,onClose}={}){
    setSheet({kind:"ui-dialog",title,message,actions,alert,onClose});
  }
  function openAnchored({anchor,title,render,postId}={}){
    if(!anchor)return;
    setAnchoredMenu({anchor,title:title||"Post options",render,postId});
  }
  function closeAnchored(){
    const anchor=anchoredMenu?.anchor;
    setAnchoredMenu(null);
    window.requestAnimationFrame(()=>anchor?.focus?.({preventScroll:true}));
  }
  function openMenu({anchor,placement="bottom-start",items=[],onClose,preserveFocus=false,returnFocusElement=null}={}) {
    if(!anchor?.isConnected||!Array.isArray(items))return;
    anchor.setAttribute("aria-haspopup","menu");
    anchor.setAttribute("aria-expanded","true");
    setPopoverMenu({anchor,placement,items,onClose,preserveFocus,returnFocusElement});
  }
  function closeMenu(){
    const active=popoverMenu;
    if(!active)return;
    active.anchor?.setAttribute("aria-expanded","false");
    setPopoverMenu(null);
    active.onClose?.();
    const focusTarget=active.preserveFocus?active.returnFocusElement:active.anchor;
    window.requestAnimationFrame(()=>focusTarget?.isConnected&&focusTarget.focus?.({preventScroll:true}));
  }
    useEffect(()=>{
    if(!popoverMenu)return;
    if(!popoverMenu.anchor?.isConnected){closeMenu();return;}
    popoverMenu.anchor.setAttribute("aria-expanded","true");
  },[popoverMenu]);
  useEffect(()=>{if(popoverMenu)closeMenu();},[route]);
  useEffect(()=>{chatAttachmentsRef.current=chatAttachments;},[chatAttachments]);
  useEffect(()=>{
    const activeThreadId=route.startsWith("/chat/")?route.split("/")[2]?.split("?")[0]:(chat?.id||"");
    if(attachmentThreadRef.current&&attachmentThreadRef.current!==activeThreadId){
      const stale=chatAttachmentsRef.current;
      chatAttachmentsRef.current=[];
      setChatAttachments([]);
      stale.forEach(revokeChatAttachmentUrls);
      const staleKeys=stale.flatMap(item=>item.uploadedMedia?.storageKeys||[]);
      if(staleKeys.length)Promise.allSettled(Array.from(new Set(staleKeys)).map(key=>deleteChatAttachmentObject(key)));
    }
    attachmentThreadRef.current=activeThreadId;
  },[route,chat?.id]);
  const ui={openSheet,openDialog,openAnchored,openMenu,toast:notify};
  function openShareSheet({type="post",id,post}={}){
    const found=post||feedPosts.find(item=>String(item.id)===String(id))||postsAdded.find(item=>String(item.id)===String(id))||POSTS.find(item=>String(item.id)===String(id))||productItems.find(item=>String(item.id)===String(id));
    openSheet("share",{post:found||{id,type,title:"Shared on Nodemia",account:"Nodemia"},shareType:type,shareId:id||found?.id});
  }
  function sendSharedPost(contact,message,post){
    if(!contact||!post)return;
    let conversation=chatItems.find(item=>item.id===contact.id||String(item.name).toLowerCase()===String(contact.name).toLowerCase());
    if(!conversation){
      conversation={id:contact.id,name:contact.name,handle:contact.handle,initials:contact.initials,tone:contact.tone,verified:contact.verified,kind:contact.kind||"person",preview:"Shared a post",time:"Now",unread:0,messages:[]};
      setChatItems(rows=>[conversation,...rows]);
    }
    sendCustomerMessage(conversation,message||"",post,"sharedPost");
  }
  function toggleFollow(value,successMessage="Following updated.",removedMessage="Unfollowed."){
    const id=resolveFollowId(value);
    const next={...followingRef.current};
    if(next[id])delete next[id];else next[id]=true;
    followingRef.current=next;
    saveFollowingState(next);
    setFollowing(next);
    notify(next[id]?successMessage:removedMessage);
    return !!next[id];
  }
  const suggestionUser=useMemo(()=>({id:user?.id,handle:username,username,name:profileName,interests:interestList,city:String(createLocation||"Kigali, Rwanda").split(",")[0].trim()}),[user?.id,username,profileName,interestList,createLocation]);
  const allEligibleSuggestions=useMemo(()=>getFollowSuggestions({currentUser:suggestionUser,following:{},dismissed:dismissedSuggestions}),[suggestionUser,dismissedSuggestions]);
  function toggleSuggestionFollow(value){
    const id=resolveFollowId(value);
    const wasFollowing=!!followingRef.current[id];
    const isFollowing=toggleFollow(id);
    setPinnedSuggestionIds(current=>wasFollowing?current.filter(item=>item!==id):[id,...current.filter(item=>item!==id)].slice(0,12));
    return isFollowing;
  }
  function dismissSuggestion(value){
    const id=resolveFollowId(value);
    const next=dismissFollowSuggestion(id);
    setDismissedSuggestions(next);
    setPinnedSuggestionIds(current=>current.filter(item=>item!==id));
    notify("Suggestion dismissed.");
  }
  const followSuggestions=useMemo(()=>{
    const ranked=getFollowSuggestions({currentUser:suggestionUser,following,dismissed:dismissedSuggestions});
    const pinned=allEligibleSuggestions.filter(item=>pinnedSuggestionIds.includes(item.id)&&!!following[item.id]);
    const pinnedIds=new Set(pinned.map(item=>item.id));
    return [...pinned,...ranked.filter(item=>!pinnedIds.has(item.id))].slice(0,12);
  },[suggestionUser,following,dismissedSuggestions,allEligibleSuggestions,pinnedSuggestionIds]);
  const followCount=Object.values(following||{}).filter(Boolean).length;
  function storePostMediaDimensions(post,width,height,index=0){
    const measuredWidth=Math.round(Number(width)||0),measuredHeight=Math.round(Number(height)||0);
    if(!post?.id||measuredWidth<=0||measuredHeight<=0)return;
    const id=String(post.id);
    setMediaDimensions(current=>{
      const previous=current[id]||{};
      const items=Array.isArray(previous.items)?previous.items.slice():[];
      const slideIndex=Math.max(0,Number(index)||0);
      if(items[slideIndex]?.width===measuredWidth&&items[slideIndex]?.height===measuredHeight&&(!slideIndex||(previous.width&&previous.height)))return current;
      items[slideIndex]={width:measuredWidth,height:measuredHeight};
      return {...current,[id]:{...previous,...(!slideIndex?{width:measuredWidth,height:measuredHeight}:{}),items}};
    });
  }
  function toggleLike(id){setLiked(v=>({...v,[id]:!v[id]}));}
  function savePost(post){if(saved[post.id]){setSaved(v=>({...v,[post.id]:false}));notify("Removed from Saved.");}else openSheet("save",{post});}
  function updatePostOption(post,key,value){
    setPostOptionsStore(rows=>({...rows,[post.id]:{...(rows[post.id]||post.postOptions||{}),[key]:value}}));
    setPostsAdded(rows=>rows.map(item=>item.id===post.id?{...item,postOptions:{...(item.postOptions||{}),[key]:value}}:item));
  }
  function downloadableItems(post){
    const rows=(post.mediaItems||[]).map((item,index)=>({url:item.url||item.mediaUrl||"",name:item.name||"",type:item.type||"",index}));
    if(!rows.length){const url=post.videoUrl||post.mediaUrl||post.imageUrl||post.mediaThumb||"";if(url)rows.push({url,name:post.title||post.headline||"media",type:post.mediaType||"",index:0});}
    return rows.filter(item=>/^https:\/\//i.test(item.url)||item.url.startsWith("blob:")||item.url.startsWith("data:"));
  }
  async function downloadPostMedia(post,item,index){
    const filenameBase="nodemia-"+String(post.account||username).toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+String(post.id||"post").replace(/[^a-z0-9-]+/gi,"-")+"-"+(index+1);
    const ext=(item.name||"").split(".").pop()||((item.type||"").includes("video")?"mp4":"jpg");
    try{
      let blob;
      if(item.url.startsWith("blob:")||item.url.startsWith("data:")){const response=await fetch(item.url);blob=await response.blob();}
      else {const response=await fetch(item.url,{mode:"cors"});if(!response.ok)throw new Error("Download blocked");blob=await response.blob();}
      const objectUrl=URL.createObjectURL(blob),link=document.createElement("a");link.href=objectUrl;link.download=filenameBase+"."+ext;link.rel="noopener noreferrer";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
      return true;
    }catch(error){
      window.open(item.url,"_blank","noopener,noreferrer");
      notify("The media was opened in a new tab because the source blocked a direct download.");
      return false;
    }
  }
  function downloadFromPost(post,index){
    const items=downloadableItems(post);
    if(!items.length){notify("No media to download.");return;}
    if(items.length===1||typeof index==="number"){downloadPostMedia(post,items[typeof index==="number"?index:0],typeof index==="number"?index:0);return;}
    openSheet("custom",{title:"Download media",render:()=> <div className="nd-download-choice">
      <button type="button" onClick={()=>{setSheet(null);downloadPostMedia(post,items[0],0);}}>This item</button>
      <button type="button" onClick={async()=>{setSheet(null);for(let i=0;i<items.length;i++){await downloadPostMedia(post,items[i],i);if(i<items.length-1)await new Promise(resolve=>window.setTimeout(resolve,350));}notify("Download requests completed. Your browser may ask permission for multiple files.");}}>All items</button>
      <small>Your browser may ask permission for multiple downloads.</small>
    </div>});
  }
  function handlePostMenuAction(post,action){
    const isOwner=isOwnPost(post);
    if(action==="why"){setAnchoredMenu(null);openSheet("why",{post});return;}
    if(action==="more"){setMutedTopics(rows=>rows.filter(value=>value!==(post.category||"")));notify("Your feed will show more posts like this.");closeAnchored();return;}
    if(action==="less"||action==="mute"){setMutedTopics(rows=>[...new Set([...rows,post.category||post.account])]);notify(action==="mute"?"Topic muted.":"Your feed will show fewer posts like this.");closeAnchored();return;}
    if(action==="save"){setAnchoredMenu(null);setSheet(null);if(saved[post.id])setSaved(rows=>({...rows,[post.id]:false}));else setSaved(rows=>({...rows,[post.id]:true}));notify(saved[post.id]?"Removed from Saved.":"Added to Saved.");return;}
    const linkMatch=String(action).match(/^open-link:([0-9]+)$/);
    if(linkMatch){
      const links=Array.isArray(post.links)?post.links:Array.isArray(post.linkButtons)?post.linkButtons:[];
      const link=links[Number(linkMatch[1])];
      const href=String(link?.url||link?.href||"");
      closeAnchored();setSheet(null);
      if(isSafeUrl(href,"https:"))window.open(href,"_blank","noopener,noreferrer");
      else notify("This link is unavailable.");
      return;
    }
    if(action==="download"){closeAnchored();downloadFromPost(post);return;}
    if(action==="share"){closeAnchored();openShareSheet({type:post.type==="reel"?"reel":post.type==="product"||post.type==="hotel"?"product":"post",id:post.id,post});return;}
    if(action==="copy"){const url=buildShareLink(post.type==="reel"?"reel":post.type==="product"||post.type==="hotel"?"product":"post",post.id);closeAnchored();navigator.clipboard?.writeText(url).then(()=>notify("Link copied.")).catch(()=>notify(url));return;}
    if(action==="follow"){toggleFollow(post.account||post.ownerId);closeAnchored();return;}
    if(action==="reels"){closeAnchored();setReelReturnRoute(route);setReelReturnScrollTop(document.querySelector(".nd-app-viewport")?.scrollTop||0);setReelStartPost(post);go("/reels");return;}
    if(action==="edit"&&isOwner){closeAnchored();loadPostIntoComposer(post);return;}
    if(action==="hide-likes"&&isOwner){updatePostOption(post,"hideLikes",true);closeAnchored();return;}
    if(action==="turn-off-comments"&&isOwner){updatePostOption(post,"commentsOn",false);closeAnchored();return;}
    if(action==="pin"&&isOwner){updatePostOption(post,"pinned",true);closeAnchored();return;}
    if(action==="archive"&&isOwner){setHiddenPostIds(rows=>[...new Set([...rows,post.id])]);closeAnchored();notify("Post archived.");return;}
    if(action==="delete"&&isOwner){closeAnchored();openDialog({title:"Delete this post?",message:"This post will be removed from Home, your profile and Saved.",alert:true,actions:[{label:"Cancel",variant:"outline"},{label:"Delete",variant:"danger",onClick:()=>{const mediaIds=new Set([...(post.mediaItems||[]).map(item=>String(item.mediaId||item.id||"")),String(post.mediaId||"")].filter(Boolean));mediaIds.forEach(id=>releaseMediaReference(id).catch(error=>console.warn("Could not release deleted post media:",error)));setPostsAdded(rows=>rows.filter(item=>item.id!==post.id));setSaved(rows=>({...rows,[post.id]:false}));setScheduledPosts(rows=>rows.filter(item=>item.id!==post.id));setHiddenPostIds(rows=>rows.filter(id=>id!==post.id));notify("Post deleted.");}}]});return;}
    if(action==="report"){
      closeAnchored();setReportReason("");
      openSheet("custom",{title:"Report post",render:()=> <div className="nd-report-reasons">{["Spam","Harassment or bullying","False information","Violence or dangerous content","Scam or fraud","Other"].map(reason=><button type="button" key={reason} className={reportReason===reason?"is-selected":""} onClick={()=>setReportReason(reason)}>{reason}</button>)}<Button className="nd-full" disabled={!reportReason} onClick={()=>{setSheet(null);openDialog({title:"Submit report?",message:"Your report will be recorded and this post will be hidden from your feed.",alert:true,actions:[{label:"Cancel",variant:"outline"},{label:"Submit report",variant:"danger",onClick:()=>{setHiddenPostIds(rows=>[...new Set([...rows,post.id])]);notify("Post reported and hidden.");}}]});}}>Continue</Button></div>});return;
    }
  }
  function loadPostIntoComposer(post){
    setEditingPostId(post.id);setCreateProductDisplayPlacement(post.productDisplayPlacement==="details-below"?"details-below":"media-overlay");setEditingPostMedia(post.mediaItems?.length?null:((post.mediaUrl||post.videoUrl||post.imageUrl)?{url:post.mediaUrl||post.videoUrl||post.imageUrl,type:post.mediaType||(post.videoUrl?"video/mp4":"image/*"),width:post.mediaWidth,height:post.mediaHeight,thumb:post.mediaThumb,name:post.title||"Existing media"}:null));setCreateType(post.type||"ordinary");setCreateCaption(post.caption||"");setCreateTitle(post.title||"");setCreateLocation(post.location||post.venue||"");setCreatePrice(String(post.price??""));setCreateStock(String(post.stock??""));setCreateAiLabel(!!post.aiAssisted);setCreateAudience(post.audience||"Everyone");setCreateSong(post.song||{title:"",url:""});setCreateTags(post.tags||[]);setCreatePoll(post.poll||{question:"",options:["",""],duration:"1 day"});setCreatePrompt(post.prompt?.text||"");setCreateVariants((post.variants||[]).join(", "));setCreateAmenities(post.amenities||[]);setCreateEventDate(post.eventDate||"");setCreateTicketPrice(String(post.ticketPrice??""));setCreateArtist(post.artist||"");setCreateStartingPrice(String(post.price??""));setSelectedMedia((post.mediaItems||[]).map(item=>item.id).filter(id=>mediaItems.some(media=>media.id===id)));setSheet(null);go("/create/details");
  }
  function openReelsFromPost(post,time=0){
    const media=post&&post.mediaItems&&post.mediaItems.length===1?post.mediaItems[0]:null;
    const videoType=String((post&&post.mediaType)||(media&&media.type)||"").startsWith("video/")||(post&&post.videoUrl);
    if(!post||!videoType){notify("Only single-video posts can open in Reels.");return;}
    setReelReturnRoute(route.split("?")[0]||"/home");setReelReturnScrollTop(document.querySelector(".nd-app-viewport")?.scrollTop||0);
    setReelStartPost({...post,mediaUrl:post.mediaUrl||(media&&media.url),mediaType:post.mediaType||(media&&media.type),mediaThumb:post.mediaThumb||(media&&media.thumb),startTime:Number(time)||0});
    go("/reels");
  }
  function openPostMenu(post,anchor){
    if(!post)return;
    const downloadable=downloadableItems(post);
    const disabled=downloadable.length===0||(!isOwnPost(post)&&post.postOptions?.allowDownloads===false);
    const reason=downloadable.length===0?"No media to download":disabled?"The creator disabled downloads":"";
    const render=()=> <PostOptionsList post={post} isOwner={isOwnPost(post)} isSaved={!!saved[post.id]} following={!!following[resolveFollowId(post.account)]} downloadDisabled={disabled} downloadReason={reason} onSelect={action=>handlePostMenuAction(post,action)}/>;
    // Reel overflow controls use the standard accessible options dialog on all
    // viewport sizes. Feed-post menus retain their desktop anchored presentation.
    if(window.matchMedia("(min-width: 700px)").matches&&!post.isReel)ui.openAnchored({anchor,title:"Post options",postId:post.id,render});
    else openSheet("post-menu",{post});
  }
  function saveCollection(name){if(sheet?.post)setSaved(v=>({...v,[sheet.post.id]:true}));setSheet(null);notify("Saved to "+name+".");}
  function businessAccountId(name) {
    return String(name||"business").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"business";
  }
  function isOwnPost(post) {
    if(!post)return false;
    const owner=String(post.account||"").trim().toLowerCase();
    const ownNames=[profileName,username,user?.user_metadata?.full_name].filter(Boolean).map(value=>String(value).trim().toLowerCase());
    return (post.ownerId&&post.ownerId===user?.id)||ownNames.includes(owner)||(accountType==="Business"&&owner===String(profileName||"").trim().toLowerCase());
  }
  function canSeePost(post){
    if(!post)return false;
    if(hiddenPostIds.includes(post.id)&&!isOwnPost(post))return false;
    if(post.audience==="Followers"&&!isOwnPost(post)&&!following[resolveFollowId(post.account)])return false;
    if(post.audience==="Close friends"&&!isOwnPost(post)&&!(post.closeFriends||[]).includes(username))return false;
    return true;
  }
  const ACTIVE_CALL_STATUSES=["ringing","accepted"];
  async function callRequest(path,method="GET",body=null){
    const {data,error}=await supabase?.auth?.getSession?.()||{};
    const token=data?.session?.access_token;
    if(error||!token)throw new Error("Sign in again before making a call.");
    const response=await fetch(path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error||"Call request failed.");
    return payload;
  }
  async function finishCallUi(){
    const peer=callPeerRef.current;callPeerRef.current=null;
    try{peer?.close();}catch(error){}
    const stream=callLocalStreamRef.current;callLocalStreamRef.current=null;
    try{stream?.getTracks?.().forEach(track=>track.stop());}catch(error){}
    callSessionRef.current=null;callRoleRef.current="";callSeenSignalsRef.current.clear();callQueuedCandidatesRef.current=[];
    setLocalCallStream(null);setRemoteCallStream(null);setActiveCall(null);
    setCallMuted(false);setCallCameraEnabled(true);setCallSpeakerEnabled(true);setCallBusy(false);
  }
  async function postCallSignal(kind,payload){
    const call=callSessionRef.current;if(!call?.id)return;
    await callRequest("/api/calls/"+encodeURIComponent(call.id)+"/signals","POST",{kind,payload});
  }
  async function flushCallCandidates(){
    const peer=callPeerRef.current;if(!peer?.remoteDescription)return;
    const queued=callQueuedCandidatesRef.current.splice(0);
    for(const signal of queued){try{if(signal.payload?.candidate)await peer.addIceCandidate(new RTCIceCandidate(signal.payload));}catch(error){}}
  }
  async function processCallSignal(signal){
    if(!signal?.id||signal.sender_id===user?.id||callSeenSignalsRef.current.has(signal.id))return;
    const peer=callPeerRef.current;
    if(!peer){callQueuedCandidatesRef.current.push(signal);return;}
    callSeenSignalsRef.current.add(signal.id);
    try{
      if(signal.signal_kind==="offer"&&callRoleRef.current==="callee"&&!peer.remoteDescription){
        await peer.setRemoteDescription(new RTCSessionDescription(signal.payload));
        await flushCallCandidates();
        const answer=await peer.createAnswer();await peer.setLocalDescription(answer);
        await postCallSignal("answer",peer.localDescription.toJSON());
      }else if(signal.signal_kind==="answer"&&callRoleRef.current==="caller"&&peer.signalingState==="have-local-offer"){
        await peer.setRemoteDescription(new RTCSessionDescription(signal.payload));await flushCallCandidates();
      }else if(signal.signal_kind==="ice-candidate"){
        if(!peer.remoteDescription)callQueuedCandidatesRef.current.push(signal);
        else if(signal.payload?.candidate)await peer.addIceCandidate(new RTCIceCandidate(signal.payload));
      }
    }catch(error){setCallError(error?.message||"The call connection could not be established.");}
  }
  async function prepareCallPeer(call,servers){
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==="undefined")throw new Error("Calling is not supported by this browser.");
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:call.call_type==="video"?{facingMode:"user"}:false});
    callLocalStreamRef.current=stream;setLocalCallStream(stream);
    const peer=new RTCPeerConnection({iceServers:Array.isArray(servers)?servers:[]});callPeerRef.current=peer;
    stream.getTracks().forEach(track=>peer.addTrack(track,stream));
    peer.ontrack=event=>setRemoteCallStream(event.streams?.[0]||new MediaStream([event.track]));
    peer.onicecandidate=event=>{if(event.candidate)postCallSignal("ice-candidate",event.candidate.toJSON()).catch(error=>setCallError(error.message||"Network signaling failed."));};
    peer.onconnectionstatechange=()=>{if(peer.connectionState==="failed")setCallError("The connection failed. Check network permissions and try again.");};
    const queued=callQueuedCandidatesRef.current.splice(0);
    for(const signal of queued){callSeenSignalsRef.current.delete(signal.id);await processCallSignal(signal);}
    return peer;
  }
  async function startNodemiaCall(recipientId,callType){
    if(!FLAGS.calls||callBusy||activeCall)return;
    setCallBusy(true);setCallError("");
    try{
      const created=await callRequest("/api/calls","POST",{recipientId,callType});
      callSessionRef.current=created.call;callRoleRef.current="caller";callSeenSignalsRef.current.clear();callQueuedCandidatesRef.current=[];
      setActiveCall({...created.call,otherUsername:created.otherUsername});
      const peer=await prepareCallPeer(created.call,created.iceServers);
      const offer=await peer.createOffer();await peer.setLocalDescription(offer);
      await postCallSignal("offer",peer.localDescription.toJSON());setCallBusy(false);
    }catch(error){
      const message=error?.message||"Could not start the call.";setCallError(message);
      try{if(callSessionRef.current?.id)await callRequest("/api/calls/"+encodeURIComponent(callSessionRef.current.id),"PATCH",{action:"cancel"});}catch(ignore){}
      await finishCallUi();notify(message);
    }
  }
  async function acceptNodemiaCall(){
    if(!incomingCall||callBusy)return;
    setCallBusy(true);setCallError("");
    try{
      const id=incomingCall.id;
      const accepted=await callRequest("/api/calls/"+encodeURIComponent(id),"PATCH",{action:"accept"});
      const details=await callRequest("/api/calls/"+encodeURIComponent(id));
      callSessionRef.current=accepted.call;callRoleRef.current="callee";callSeenSignalsRef.current.clear();callQueuedCandidatesRef.current=[];
      setActiveCall({...accepted.call,otherUsername:details.otherUsername});setIncomingCall(null);
      await prepareCallPeer(accepted.call,details.iceServers);
      const signals=[...(details.signals||[])].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
      for(const signal of signals)await processCallSignal(signal);
      setCallBusy(false);
    }catch(error){setCallError(error?.message||"Could not answer the call.");setCallBusy(false);}
  }
  async function declineNodemiaCall(){
    if(!incomingCall)return;const id=incomingCall.id;setCallBusy(true);
    try{await callRequest("/api/calls/"+encodeURIComponent(id),"PATCH",{action:"reject"});}
    catch(error){setCallError(error?.message||"Could not decline this call.");}
    finally{setIncomingCall(null);setCallBusy(false);}
  }
  async function endNodemiaCall(){
    const call=callSessionRef.current||activeCall;
    try{if(call?.id)await callRequest("/api/calls/"+encodeURIComponent(call.id),"PATCH",{action:call.caller_id===user?.id&&call.status==="ringing"?"cancel":"end"});}
    catch(error){setCallError(error?.message||"Could not end the call on the server.");}
    await finishCallUi();
  }
  function toggleCallMicrophone(){const next=!callMuted;callLocalStreamRef.current?.getAudioTracks?.().forEach(track=>{track.enabled=!next;});setCallMuted(next);}
  function toggleCallCamera(){const next=!callCameraEnabled;callLocalStreamRef.current?.getVideoTracks?.().forEach(track=>{track.enabled=next;});setCallCameraEnabled(next);}
  function toggleCallSpeaker(){setCallSpeakerEnabled(value=>!value);}
  function callDurationLabel(seconds){return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");}

  function openChat(c,p){
    if(p&&isOwnPost(p)){notify("You cannot start a chat with your own account.");return;}
    const currentDraft=(chat?.id===c.id&&chatText.trim())?chatText:(threadDrafts[c.id]||"");
    const prepared=p?buildPostMessage(p,getPostTemplates(businessAccountId(p.account)),typeof window!=="undefined"&&window.location.protocol==="https:"?window.location.origin+"/#/home?post="+encodeURIComponent(p.id||""):""):"";
    setChat(c);
    setContextPost(p||null);
    if(p&&currentDraft.trim()&&currentDraft!==prepared){
      setChatText(currentDraft);
      setPendingDraftChoice({threadId:c.id,prepared,draft:currentDraft,postId:p.id});
    }else{
      const nextDraft=p?prepared:currentDraft;
      setChatText(nextDraft);
      setPendingDraftChoice(null);
      setThreadDrafts(rows=>({...rows,[c.id]:nextDraft}));
    }
    go("/chat/"+c.id+(p?"?post="+p.id:""));
  }
  function askPost(p){
    if(!p||isOwnPost(p)){notify("You cannot start a chat with your own account.");return;}
    const targetName=String(p.account||"Creator").trim();
    let conversation=chatItems.find(c=>c.name.toLowerCase()===targetName.toLowerCase());
    if(!conversation){
      const conversationId="post-"+String(p.id||targetName).toLowerCase().replace(/[^a-z0-9-]+/g,"-");
      conversation={id:conversationId,name:targetName,initials:p.initials||"ND",tone:p.tone||"forest",preview:"Ask about "+(p.title||"this post"),time:"Now",unread:0,kind:p.type==="ordinary"?"person":"business",messages:[]};
      setChatItems(rows=>[conversation,...rows]);
    }
    openChat(conversation,p);
  }
  function resolveBusinessMessage(message,post,businessName){
    const approved=getApprovedCatalogue(businessAccountId(businessName));
    const safePost=post||{};
    const price=safePost.price==null?"price to be confirmed":(Number(safePost.price).toLocaleString("en-US")+" RWF");
    const values={
      customer_name:String(profileName||username||"Customer"),
      business_name:String(businessName||"the business"),
      post_title:String(safePost.title||safePost.headline||"this item"),
      post_price:price,
      post_stock:safePost.stock==null?"":String(safePost.stock)
    };
    const source=JSON.parse(JSON.stringify(message||{}));
    const replace=value=>typeof value==="string"?value.replace(/\{(customer_name|business_name|post_title|post_price|post_stock)\}/g,(_,key)=>values[key]||""):Array.isArray(value)?value.map(replace):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,replace(item)])):value;
    const resolved=replace(source);
    if(post)resolved.attachedPost={
      id:post.id,title:post.title||post.headline,price:post.price,stock:post.stock,
      description:post.description,imageUrl:isSafeUrl(post.imageUrl||post.mediaThumb||post.mediaUrl||"","https:")?(post.imageUrl||post.mediaThumb||post.mediaUrl):"",
      account:post.account,currency:"RWF"
    };
    if(!resolved.products?.length&&approved.length)resolved.products=approved;
    return resolved;
  }
  function revokeChatAttachmentUrls(item){
    [item?.previewUrl,item?.posterUrl].filter(Boolean).forEach(url=>{
      if(String(url).startsWith("blob:"))URL.revokeObjectURL(url);
    });
  }
  async function addChatAttachments(files){
    const chosen=Array.from(files||[]);
    const known=new Set(chatAttachments.map(item=>item.file?attachmentDuplicateKey(item.file):""));
    const added=[];
    let limitReached=false;
    for(const file of chosen){
      const key=attachmentDuplicateKey(file);
      if(known.has(key))continue;
      known.add(key);
      if(chatAttachments.length+added.length>=CHAT_LIMITS.MAX_FILES){
        limitReached=true;
        break;
      }
      try{
        added.push(await validateChatAttachment(file));
      }catch(error){
        added.push({id:"invalid-"+Date.now()+"-"+added.length,name:file.name||"Selected file",mime:file.type||"",bytes:file.size||0,kind:"file",status:"invalid",error:"Failed to upload media.",progress:0});
      }
    }
    setChatAttachmentLimitError(limitReached?"You can add up to 10":"");
    if(added.length){
      setChatAttachments(rows=>[...rows,...added]);
      const valid=added.filter(item=>item.status!=="invalid").length;
      if(valid)setAttachmentAnnouncement(valid+" attachments added");
    }
  }
  async function removeChatAttachment(id){
    const found=chatAttachments.find(item=>item.id===id);
    if(!found)return;
    if(found.uploadedMedia?.storageKeys?.length){
      const keys=Array.from(new Set(found.uploadedMedia.storageKeys));
      const results=await Promise.allSettled(keys.map(key=>deleteChatAttachmentObject(key)));
      if(results.some(result=>result.status==="rejected")){
        notify("Some uploaded files could not be removed. Remove them again after checking your connection.");
        return;
      }
    }
    revokeChatAttachmentUrls(found);
    setChatAttachments(rows=>rows.filter(item=>item.id!==id));
    setChatAttachmentLimitError("");
  }
  async function retryChatAttachment(id){
    const item=chatAttachments.find(row=>row.id===id);
    if(!item||item.status==="uploading"||item.status==="invalid")return;
    setChatAttachments(rows=>rows.map(row=>row.id===id?{...row,status:"uploading",progress:0,error:""}:row));
    try{
      const uploaded=await uploadChatAttachment(item,String(user?.id||storageAccountId||"local-owner"),progress=>{
        setChatAttachments(rows=>rows.map(row=>row.id===id?{...row,progress}:row));
      });
      setChatAttachments(rows=>rows.map(row=>row.id===id?{...row,uploadedMedia:uploaded,status:"ready",progress:100,error:""}:row));
    }catch(error){
      setChatAttachments(rows=>rows.map(row=>row.id===id?{...row,status:"failed",error:"Failed to upload media.",progress:0}:row));
    }
  }
  async function sendChatWithAttachments(activeChat,text,attachedPost){
    const clean=String(text||"").trim();
    const pending=chatAttachments.filter(item=>item.status==="ready"||item.status==="failed"||!!item.uploadedMedia);
    if(!clean&&!pending.length&&!attachedPost)return;
    const uploadedAttachments=[];
    const sentIds=[];
    for(const item of pending){
      try{
        let stored=item.uploadedMedia;
        if(!stored){
          setChatAttachments(rows=>rows.map(row=>row.id===item.id?{...row,status:"uploading",progress:0,error:""}:row));
          stored=await uploadChatAttachment(item,String(user?.id||storageAccountId||"local-owner"),progress=>{
            setChatAttachments(rows=>rows.map(row=>row.id===item.id?{...row,progress}:row));
          });
        }
        uploadedAttachments.push({
          id:item.id,kind:item.kind,name:item.name,mime:item.mime,bytes:item.bytes,
          width:Number(stored.width||item.width)||0,height:Number(stored.height||item.height)||0,
          durationSec:Number(stored.durationSec||item.durationSec)||0,
          mediaId:stored.mediaId,previewKey:stored.previewKey||"",posterKey:stored.posterKey||"",
          storageKeys:Array.isArray(stored.storageKeys)?stored.storageKeys:[],status:"ready"
        });
        sentIds.push(item.id);
      }catch(error){
        setChatAttachments(rows=>rows.map(row=>row.id===item.id?{...row,status:"failed",error:"Failed to upload media.",progress:0}:row));
      }
    }
    if(clean||uploadedAttachments.length){
      sendCustomerMessage(activeChat,clean,attachedPost,"text",uploadedAttachments);
      const sent=new Set(sentIds);
      chatAttachments.filter(item=>sent.has(item.id)).forEach(revokeChatAttachmentUrls);
      setChatAttachments(rows=>rows.filter(item=>!sent.has(item.id)));
      setChatAttachmentLimitError("");
    }
  }
  async function downloadChatFile(attachment){
    try{
      const url=await getChatAttachmentUrl(attachment.mediaId,attachment.name,60);
      if(!url)throw new Error("This file is not available.");
      const link=document.createElement("a");
      link.href=url;
      link.download=attachment.name||"attachment";
      link.rel="noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    }catch(error){
      notify(error?.message||"This file could not be downloaded.");
    }
  }
  function sendCustomerMessage(activeChat,text,attachedPost=contextPost,messageType="text",attachments=[]){
    const clean=String(text??"").trim();
    if((!clean&&!(messageType==="sharedPost"&&attachedPost)&&!attachments.length)||!activeChat)return;
    const oldMessages=activeChat.messages||[];
    const firstPostMessage=!!attachedPost&&!oldMessages.some(item=>item&&item.attachedPost&&item.attachedPost.id===attachedPost.id);
    const accountId=businessAccountId(activeChat.name);
    const now=Date.now();
    const match=clean?matchTrigger(clean,attachedPost,getButtonSets(accountId),{
      sender:"customer",isCustomerMessage:true,isBusinessMessage:false,isAIMessage:false,
      isFirstMessage:oldMessages.length===0,isNewChat:oldMessages.length===0,
      isFirstMessageWithPost:firstPostMessage,isBusinessOpen:activeChat.isBusinessOpen,
      cooldowns:activeChat.triggerCooldowns||{},now,accountId
    }):null;
    const postSnapshot=attachedPost?{
      id:attachedPost.id,type:attachedPost.type,category:attachedPost.category,
      title:attachedPost.title||attachedPost.headline,headline:attachedPost.headline,
      price:attachedPost.price,stock:attachedPost.stock,description:attachedPost.description,
      account:attachedPost.account,imageUrl:(isSafeUrl(attachedPost.imageUrl||attachedPost.mediaThumb||attachedPost.mediaUrl||"","https:")?(attachedPost.imageUrl||attachedPost.mediaThumb||attachedPost.mediaUrl):""),
      currency:"RWF"
    }:null;
    const safeAttachments=(Array.isArray(attachments)?attachments:[]).map(item=>({
      id:String(item.id||""),kind:item.kind,name:String(item.name||"File"),mime:String(item.mime||"application/octet-stream"),
      bytes:Number(item.bytes)||0,width:Number(item.width)||0,height:Number(item.height)||0,
      durationSec:Number(item.durationSec)||0,mediaId:String(item.mediaId||""),
      previewKey:String(item.previewKey||""),posterKey:String(item.posterKey||""),
      storageKeys:Array.isArray(item.storageKeys)?item.storageKeys.map(String):[],status:"ready"
    })).filter(item=>item.id&&item.mediaId&&["image","video","file"].includes(item.kind));
    const additions=[{from:"me",type:messageType,text:clean,time:"Now",...(postSnapshot?{attachedPost:postSnapshot}:{}),...(safeAttachments.length?{attachments:safeAttachments}:{})}];
    const cooldowns={...(activeChat.triggerCooldowns||{})};
    let status=activeChat.status||"";
    if(match){
      const businessMessage=resolveBusinessMessage(match.set.message,attachedPost,activeChat.name);
      businessMessage.source=match.set.createdBy==="ai"?"AI sales agent":"Business";
      businessMessage.triggerReason=match.reason;
      additions.push({from:"them",businessMessage,time:"Now",source:businessMessage.source,buttonSetId:match.set.id,triggerReason:match.reason});
      cooldowns[match.set.id]=now;
      if(match.handoff){
        status="needsHuman";
        additions.push({from:"them",text:"Team notified, a person will reply",time:"Now",system:true});
        addOwnerNotification(accountId,{type:"human-handoff",threadId:activeChat.id,threadName:activeChat.name,summary:clean,postTitle:postSnapshot?.title||"",status:"unread"});
      }
    }
    setChatItems(rows=>{
      const index=rows.findIndex(item=>item.id===activeChat.id);
      const base=index>=0?rows[index]:activeChat;
      const firstAttachment=safeAttachments[0];
      const attachmentPreview=firstAttachment?(firstAttachment.kind==="image"?"Photo":firstAttachment.kind==="video"?"Video":"File: "+firstAttachment.name):"";
      const preview=clean||(messageType==="sharedPost"?"Shared a post":attachmentPreview);
      const updated={...base,messages:[...(base.messages||[]),...additions],preview,time:"Now",triggerCooldowns:cooldowns,status};
      return [updated,...rows.filter(item=>item.id!==activeChat.id)];
    });
    recordInteraction(activeChat.id,messageType==="sharedPost"?"share":"message");
    if(match)recordInteraction(activeChat.id,"receive");
    setChat({...activeChat,messages:[...oldMessages,...additions],triggerCooldowns:cooldowns,status});
    setChatText("");
    setThreadDrafts(rows=>({...rows,[activeChat.id]:""}));
    setContextPost(null);
    setPendingDraftChoice(null);
    if(match&&match.handoff)notify("Team notified. This conversation needs a human reply.");
    else if(match)notify("Business buttons sent: "+match.set.name+".");
  }
  function handoffChat(activeChat){
    if(!activeChat)return;
    const text="Team notified, a person will reply";
    addOwnerNotification(businessAccountId(activeChat.name),{type:"human-handoff",threadId:activeChat.id,threadName:activeChat.name,summary:"Customer requested a team member.",status:"unread"});
    setChatItems(rows=>rows.map(item=>item.id===activeChat.id?{
      ...item,status:"needsHuman",preview:text,time:"Now",
      messages:[...(item.messages||[]),{from:"them",text,time:"Now",system:true}]
    }:item));
    setChat(current=>current?.id===activeChat.id?{...current,status:"needsHuman",messages:[...(current.messages||[]),{from:"them",text,time:"Now",system:true}]}:current);
    recordInteraction(activeChat.id,"receive");
    notify(text);
  }
  function handleBusinessAction(activeChat,payload){
    const action=payload?.action||payload?.button?.action||{};
    const type=action.type;
    const params=action.params||{};
    if(type==="handoff"){handoffChat(activeChat);return;}
    if(type==="addToCart"){
      const product=payload.product||params.product;
      if(product){setCart(rows=>[...rows,product]);notify(product.title+" added to cart.");}
      return;
    }
    if(type==="reply"){
      sendCustomerMessage(activeChat,params.text||(payload.product?"I'd like to ask about "+payload.product.title+".":payload.label)||"I'd like more information.",null);
      return;
    }
    if(type==="goToSet"){
      const target=getButtonSets(businessAccountId(activeChat.name)).find(item=>item.id===params.setId&&item.status==="published");
      if(target){
        const msg=resolveBusinessMessage(target.message,null,activeChat.name);
        msg.source="Business";
        setChatItems(rows=>rows.map(item=>item.id===activeChat.id?{...item,messages:[...(item.messages||[]),{from:"them",businessMessage:msg,time:"Now",buttonSetId:target.id}]}:item));
      }else notify("That published button set could not be found.");
      return;
    }
    if(type==="order"&&params.edit){openSheet("checkout",{post:contextPost||{}});return;}
    if(type==="order"){notify("Order request sent, awaiting business confirmation.");return;}
    if(type==="aiCustom"){notify("Custom AI action is not connected yet.");return;}
    if(type==="book"||type==="flow"){notify("Request sent for business confirmation.");return;}
  }
  function sendChat(){if(!chatText.trim()||!chat)return;sendCustomerMessage(chat,chatText,contextPost);}
  function replacePreparedDraft(){
    if(!pendingDraftChoice||pendingDraftChoice.threadId!==chat?.id)return;
    setChatText(pendingDraftChoice.prepared);
    setThreadDrafts(rows=>({...rows,[chat.id]:pendingDraftChoice.prepared}));
    setPendingDraftChoice(null);
  }
  function keepExistingDraft(){setPendingDraftChoice(null);}
  function votePoll(post,index){
    if(!post?.poll)return;
    setPostsAdded(rows=>rows.map(item=>item.id!==post.id?item:{...item,poll:{...item.poll,votes:{...(item.poll.votes||{}),[storageAccountId]:index}}}));
  }
  function postAction(p,a){
    if(a==="Follow"||a==="Unfollow"){
      const becameFollowing=toggleFollow(p.account||p.ownerId||p.id,"Following "+p.account,"Unfollowed "+p.account);
      if(becameFollowing){setFollowAnnouncement("Following "+p.account);window.setTimeout(()=>setFollowAnnouncement(""),1600);}
    }
    else if(a==="Details")openSheet("details",{post:p});
    else if(a==="Order")openSheet("order-options",{post:p});
    else if(a==="Add to cart"){setCart(v=>[...v,p]);setSheet(null);notify(p.title+" added to cart.");}
    else if(a==="Buy now"||["Buy","Enrol","Buy ticket","Register"].includes(a))openSheet("checkout",{post:p});
    else if(a==="Book")openSheet("booking-options",{post:p});
    else if(a==="Check availability")openSheet("booking",{post:p,intent:"check"});
    else if(a==="Confirm booking")openSheet("booking",{post:p,intent:"book"});
    else if(a==="Get quote"||["Request a quote","Book appointment","Contact","Ask for information"].includes(a))askPost(p);
    else if(a==="Listen"){if(p?.song?.url&&isSafeUrl(p.song.url,"https:"))window.open(p.song.url,"_blank","noopener,noreferrer");else askPost(p);}
    else openSheet("details",{post:p});
  }
  async function releaseMediaReference(id){
    if(!id)return;
    let remaining;
    try{
      remaining=await adjustMediaReferences(id,-1);
    }catch(error){
      if(String(error?.message||error).includes("Media reference count is already zero"))return;
      throw error;
    }
    if(remaining===0)await deleteMediaRecord(id);
  }
  async function syncMediaReferences(previousIds=[],nextIds=[]){
    const previous=new Set(previousIds.map(String).filter(Boolean));
    const next=new Set(nextIds.map(String).filter(Boolean));
    for(const id of previous){
      if(!next.has(id))await releaseMediaReference(id);
    }
    for(const id of next){
      if(!previous.has(id))await adjustMediaReferences(id,1);
    }
  }
  async function publishMock(){
    if(createPublishLockRef.current)return;
    createPublishLockRef.current=true;
    const config=POST_TYPES[createType]||POST_TYPES.ordinary;
    const selected=selectedMedia.map(id=>mediaItems.find(item=>item.id===id)).filter(Boolean);
    const errors={};
    if(selected.length>LIMITS.itemsPerPost)errors.media="Choose up to 10 photos or videos.";
    if(selected.some(item=>item.kind==="video"&&Number(item.duration||item.durationSec)>LIMITS.videoDurationSeconds))errors.media="Videos must be 90 seconds or shorter.";
    if(createDraft.format==="reel"&&(selected.length!==1||!String(selected[0]?.type||"").startsWith("video/")))errors.media="A Reel must contain exactly one video.";
    if(createDraft.format==="story"&&!selected.length)errors.media="Choose a photo or video before sharing your story.";
    if(config.titleRequired&&!createTitle.trim())errors.title="A title is required for this post type.";
    if(config.priceRequired&&(!createPrice.trim()||!Number.isFinite(Number(createPrice))||Number(createPrice)<=0))errors.price="Enter a valid price in RWF.";
    if(config.stockRequired&&(!createStock.trim()||!Number.isFinite(Number(createStock))||Number(createStock)<0))errors.stock="Enter a valid stock quantity.";
    if(config.locationRequired&&!createLocation.trim())errors.location="A venue or location is required.";
    if(config.dateTime&&(!createEventDate||new Date(createEventDate).getTime()<=Date.now()))errors.dateTime="Choose a future event date and time.";
    if(config.songRequired&&!songService)errors.song="A valid song link is required for Music posts.";
    if(config.song&&createSong.url&&!songService)errors.song="Use an HTTPS link from Spotify, YouTube, YouTube Music, Apple Music or SoundCloud.";
    if(config.poll&&createPoll.question&&(!createPoll.question.trim()||createPoll.options.filter(value=>value.trim()).length<2))errors.poll="Add a question and at least two poll options.";
    if(createOptions.scheduleAt&&new Date(createOptions.scheduleAt).getTime()<=Date.now())errors.schedule="Choose a future date and time.";
    if(Object.keys(errors).length){setCreateErrors(errors);setCreateSaveBusy(false);createPublishLockRef.current=false;return;}
    setCreateErrors({});
    setCreateSaveBusy(true);
    const media=selected[0]||editingPostMedia||null;
    if(createDraft.format==="story"){
      const storyMedia=selected.length?selected:[media].filter(Boolean);
      try{await syncMediaReferences([],storyMedia.map(item=>item.mediaId||item.id));}
      catch(error){setCreateErrors({media:"Failed to upload media."});setCreateSaveBusy(false);createPublishLockRef.current=false;return;}
      const now=Date.now();
      const storyItems=storyMedia.map((item,index)=>({id:"story-"+createDraft.id+"-"+index,name:"My story",accountId:user?.id||username,initials,tone:"mint",seen:false,own:true,mediaItemId:item.mediaId||item.id,mediaType:item.type,mediaWidth:item.width,mediaHeight:item.height,mediaDuration:item.duration||0,fit:"contain",edit:createDraft.items?.find(row=>String(row.id)===String(item.id)||String(row.mediaRef)===String(item.id))?.edit||null,format:"story",createdAt:now+index,expiresAt:now+24*60*60*1000,audio:createDraft.audio||null}));
      setUserStories(rows=>[...rows,...storyItems]);
      if(addStoryToMood){const ids=storyMedia.map(item=>item.id);setMoodMediaIds(rows=>Array.from(new Set([...rows,...ids])));const boardId=moodBoards[0]?.id;if(boardId)setMoodBoardMedia(rows=>({...rows,[boardId]:Array.from(new Set([...(rows[boardId]||[]),...ids]))}));}
      const groupItems=storyAddOrigin==="viewer"&&storyGroup.length?[...storyGroup,...storyItems]:[...userStories,...storyItems];
      if(storyAddOrigin==="viewer"&&storyGroup.length)setCurrentStoryItem({items:groupItems},groupItems.length-1,storyAccountIndex);
      setStoryMenuOpen(false);setStoryDialog("");setStoryAddMode(false);setSelectedMedia([]);setCreateCaption("");setCreateSaveBusy(false);createPublishLockRef.current=false;clearCreateDraft(storageAccountId).catch(()=>{});announceStory("Your new story is ready.");go("/home");return;
    }
    const now=Date.now();
    const idempotencyKey=String(editingPostId||createDraft.id);
    if(postsAdded.some(item=>item.idempotencyKey===idempotencyKey)){setCreateSaveBusy(false);createPublishLockRef.current=false;setSheet(null);go("/home");return;}
    const category=createType==="music"?"Music":createType==="event"||createType==="education"?"Tech":["product","hotel","service"].includes(createType)?"Local business":"For you";
    const price=config.priceRequired||config.priceOptional?Number(createPrice||0):config.ticketPrice?Number(createTicketPrice||0):config.startingPrice?Number(createStartingPrice||0):0;
    const song=config.song&&songService?{title:createSong.title.trim(),url:createSong.url.trim(),service:songService,label:"Listen"}:null;
    const poll=config.poll&&createPoll.question.trim()?{question:createPoll.question.trim(),options:createPoll.options.map(value=>value.trim()).filter(Boolean),duration:createPoll.duration,endsAt:now+({"1 hour":3600000,"1 day":86400000,"3 days":259200000,"7 days":604800000}[createPoll.duration]||86400000),votes:{}}:null;
    const post={
      id:editingPostId||("local-"+now),idempotencyKey,format:createDraft.format||"post",isReel:createDraft.format==="reel",kind:createType,type:createType,category,account:profileName,ownerId:user?.id||storageAccountId,accountId:storageAccountId,
      initials,tone:"forest",detail:"Just now"+(config.location&&createLocation?" · "+createLocation:""),verified:false,likes:"0",comments:"0",
      media:createType==="ordinary"?"match":createType,headline:createTitle||createCaption||"A new moment from Nodemia",
      caption:createCaption.trim(),suggested:false,aiAssisted:createAiLabel,audience:createAudience,audio:createDraft.audio||null,audioReuseAllowed,
      ...(createType==="product"?{productDisplayPlacement:createProductDisplayPlacement==="details-below"?"details-below":"media-overlay"}:{}),
      ...(createAudience==="Close friends"?{closeFriends:[...createCloseFriends]}:{}),
      ...(config.title&&createTitle.trim()?{title:createTitle.trim()}:{}),
      ...(config.location&&createLocation.trim()?{location:createLocation.trim(),venue:createLocation.trim()}:{}),
      ...(config.priceRequired||config.priceOptional||config.ticketPrice||config.startingPrice?{price}:{}),
      ...(config.stockRequired?{stock:Number(createStock)}:{}),
      ...(config.variants&&createVariants.trim()?{variants:createVariants.split(",").map(value=>value.trim()).filter(Boolean)}:{}),
      ...(config.amenities?{amenities:createAmenities,rating:"4.8"}:{}),
      ...(config.dateTime?{eventDate:createEventDate,detail:"Event · "+createEventDate+" · "+createLocation}:{}),
      ...(config.ticketPrice?{ticketPrice:Number(createTicketPrice||0)}:{}),
      ...(config.artist&&createArtist.trim()?{artist:createArtist.trim()}:{}),
      ...(config.startingPrice?{response:"Usually replies in 1 hour"}:{}),
      ...(song?{song}:{}),
      ...(config.tags&&createTags.length?{tags:createTags.map(item=>({id:item.id,handle:item.handle,name:item.name}))}:{}),
      ...(poll?{poll}:{}),
      ...(config.prompt&&createPrompt.trim()?{prompt:{text:createPrompt.trim()}}:{}),
      postOptions:{hideLikes:!!createOptions.hideLikes,commentsOn:createOptions.commentsOn!==false,allowDownloads:createOptions.allowDownloads!==false,allowReplies:createOptions.commentsOn!==false,allowAudioReuse:audioReuseAllowed,altText:createOptions.altText||[],pinned:!!createOptions.pin},
      ...(media?.id||media?.mediaId?{
        mediaId:media.mediaId||media.id,
        mediaType:media.type,
        mediaWidth:media.width,
        mediaHeight:media.height,
        mediaDuration:media.duration||0,
        durationSec:media.duration||0,
        fit:cropFill?"cover":"contain"
      }:media?{
        mediaUrl:media.url,
        mediaType:media.type,
        mediaWidth:media.width,
        mediaHeight:media.height,
        mediaThumb:media.thumb,
        mediaDuration:media.duration
      }:{}),
      ...(selected.length?{
        mediaItems:selected.map(item=>({
          id:item.mediaId||item.id,
          mediaId:item.mediaId||item.id,
          type:item.type,
          width:item.width,
          height:item.height,
          durationSec:Number(item.duration)||0,
          edit:createDraft.items?.find(row=>String(row.id)===String(item.id)||String(row.mediaRef)===String(item.id))?.edit||null,
          fit:"contain"
        }))
      }:{})
    };
    const destinationSnapshot=[...createShareDestinations];
    const previousPost=editingPostId?postsAdded.find(item=>item.id===editingPostId):null;
    const previousMediaIds=(previousPost?.mediaItems||[])
      .map(item=>String(item.mediaId||item.id||""))
      .filter(Boolean);
    if(previousPost?.mediaId&&!previousMediaIds.includes(String(previousPost.mediaId)))previousMediaIds.push(String(previousPost.mediaId));
    const nextMediaIds=selected.map(item=>String(item.mediaId||item.id||"")).filter(Boolean);
    try{await syncMediaReferences(previousMediaIds,nextMediaIds);}
    catch(error){setCreateErrors({media:"Failed to upload media."});setCreateSaveBusy(false);createPublishLockRef.current=false;return;}
    if(createOptions.scheduleAt){
      const scheduled={...post,status:"scheduled",scheduledAt:new Date(createOptions.scheduleAt).toISOString()};
      setScheduledPosts(rows=>[scheduled,...rows]);
      notify("Your post is scheduled. It will publish when the scheduled time arrives.");
    }else{
      const nextPosts=editingPostId?postsAdded.map(item=>item.id===editingPostId?{...item,...post,id:editingPostId,updatedAt:now}:item):[post,...postsAdded];
      saveSharedPosts(storageAccountId,nextPosts);
      setPostsAdded(nextPosts);
      const taggedNotifications=createTags.map((tag,index)=>({id:"tag-"+now+"-"+index,kind:"tagged",title:"You were tagged in a post",detail:profileName+" tagged you in a post.",postId:post.id,handle:tag.handle,createdAt:now,unread:true}));
      if(taggedNotifications.length){setNotificationRows(rows=>[...taggedNotifications,...rows].slice(0,200));setUnread(rows=>[...taggedNotifications.map(item=>item.id),...rows]);}
      setPostOptionsStore(rows=>({...rows,[post.id]:post.postOptions}));
      notify("Your post is now on Home and your profile.");
    }
    setSelectedMedia([]);setEditingPostMedia(null);setCreateDraft(createEmptyDraft());setCreateProductDisplayPlacement("media-overlay");setCreateCaption("");setCreateTitle("");setCreateSong({title:"",url:""});setSongPanelOpen(false);setCreateTags([]);setCreatePoll({question:"",options:["",""],duration:"1 day"});setCreatePrompt("");setCreateVariants("");setCreateEventDate("");setCreateTicketPrice("");setCreateArtist("");setCreateStartingPrice("");setCreateShareDestinations([]);setEditingDraftId("");setEditingPostId("");setCreateErrors({});setCreateSaveBusy(false);
    setSheet(null);
    createPublishLockRef.current=false;
    clearCreateDraft(storageAccountId).catch(()=>{});
    go("/home");
    if(destinationSnapshot.length&&!createOptions.scheduleAt){
      const url=buildShareLink("post",post.id);
      openSheet("custom",{title:"Share now",render:()=> <div className="nd-share-now-list">
        {destinationSnapshot.includes("whatsapp")?<button type="button" onClick={()=>window.open("https://wa.me/?text="+encodeURIComponent((post.title||post.caption||"A post on Nodemia")+" "+url),"_blank","noopener,noreferrer")}>Share on WhatsApp</button>:null}
        {destinationSnapshot.includes("native")&&typeof navigator!=="undefined"&&navigator.share?<button type="button" onClick={()=>navigator.share({title:post.title||"Nodemia post",text:post.caption||"",url}).catch(()=>{})}>Share to…</button>:null}
        {destinationSnapshot.includes("copy")?<button type="button" onClick={()=>navigator.clipboard?.writeText(url).then(()=>notify("Link copied."))}>Copy link</button>:null}
        <Button className="nd-full" onClick={()=>setSheet(null)}>Done</Button>
      </div>});
    }
  }

  function startHold(){if(normalizeRoutePath(route).split("?")[0]==="/publish")return;holdTriggeredRef.current=false;holdStart.current=Date.now();holdTimer.current=window.setInterval(()=>{const v=Math.min(1,(Date.now()-holdStart.current)/4000);setFabProgress(v);if(v===1){window.clearInterval(holdTimer.current);holdTimer.current=null;holdTriggeredRef.current=true;setFabProgress(0);openAssistant();}},60);}
  function endHold(event){if(holdTimer.current)window.clearInterval(holdTimer.current);holdTimer.current=null;setFabProgress(0);if(event?.type==="pointerleave")holdTriggeredRef.current=false;}
  function openAssistantFromTap(){if(holdTriggeredRef.current){holdTriggeredRef.current=false;return;}openAssistant();}
  function approve(){
    const a=sheet;
    if(a?.action==="ai-proposal"){
      const proposal=a.proposal||{};
      if(proposal.type==="post_draft"){
        const businessKinds=["product","hotel","event","service","education"];
        if(businessKinds.includes(proposal.kind)&&accountType!=="Business"){
          notify("Switch to a business profile before using this business post draft.");
          return;
        }
        setSheet(null);
        setCreateType(proposal.kind||"ordinary");
        setCreateCaption(proposal.caption||"");
        setCreateTitle(proposal.title||"");
        if(proposal.price)setCreatePrice(proposal.price);
        if(proposal.location)setCreateLocation(proposal.location);
        if(proposal.artist)setCreateArtist(proposal.artist);
        if(proposal.eventDate)setCreateEventDate(proposal.eventDate);
        if(proposal.price&&proposal.kind==="event")setCreateTicketPrice(proposal.price);
        if(proposal.price&&proposal.kind==="service")setCreateStartingPrice(proposal.price);
        setCreateDraft(current=>({...current,format:"post",step:"details",updatedAt:Date.now()}));
        go("/create/details");
        notify("Draft loaded. Review it before sharing.");
        return;
      }
      if(proposal.type==="feed_preferences"){
        setSheet(null);
        setAiExcluded(Array.isArray(proposal.excludedTopics)?proposal.excludedTopics:[]);
        setDiscovery(Math.max(0,Math.min(100,Number(proposal.discovery)||0)));
        setAiFormats(Array.isArray(proposal.formats)?proposal.formats:[]);
        go("/ai");
        notify("Feed proposal applied to the controls. Review the settings before leaving.");
        return;
      }
      if(proposal.type==="profile_copy"){
        setSheet(null);
        if(proposal.displayName)setProfileName(proposal.displayName);
        setProfileBio(proposal.bio||"");
        go("/profile");
        notify("Profile copy filled in. Review and save it from your profile settings.");
        return;
      }
      notify("This proposal format is not supported.");
      return;
    }
    setSheet(null);
    if(a?.action==="publish"){setPublished(true);notify("Publishing state approved in this mock session.");return;}
    if(a?.action==="profile"&&supabase){supabase.auth.updateUser({data:{full_name:profileName,bio:profileBio,username:handle,website:domainName,gender:profileGender,show_community_badge:showCommunityBadge,ai_generated_profile_badge:aiProfileBadge,show_account_suggestions:showAccountSuggestions}}).then(({error})=>notify(error?error.message:"Profile metadata updated."));return;}
    notify("Approved in this mock session.");
  }
  function openPhotoPicker(kind,mode="gallery"){const id="nd-photo-"+kind+"-"+mode;document.getElementById(id)?.click();}
  function handlePhotoFile(kind,e){const file=e.target.files?.[0];e.target.value="";if(!file)return;if(!file.type.startsWith("image/")){notify("Choose an image file.");return;}const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const max=1600,scale=Math.min(1,max/Math.max(image.width,image.height));const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale));const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0,w,h);const src=canvas.toDataURL("image/jpeg",.85);setCropData({kind,src,zoom:1,x:0,y:0,blur:coverBlur});setSheet({kind:"crop-photo"});};image.onerror=()=>notify("This image could not be opened.");image.src=String(reader.result);};reader.onerror=()=>notify("Unable to read this image.");reader.readAsDataURL(file);}
  function saveCroppedPhoto(){
    if(!cropData?.src)return;
    const image=new Image();
    image.onload=async()=>{
      const uploadedKeys=[];
      try{
        const isProfile=cropData.kind==="profile";
        const ratio=isProfile?1:(window.matchMedia("(min-width: 1024px)").matches?3:1.6);
        const width=isProfile?1000:1600,height=Math.round(width/ratio);
        const canvas=document.createElement("canvas");
        canvas.width=width;canvas.height=height;
        const context=canvas.getContext("2d");
        if(!context)throw new Error("Photo processing is unavailable in this browser.");
        const scale=Math.max(width/image.width,height/image.height)*(cropData.zoom||1);
        const drawWidth=image.width*scale,drawHeight=image.height*scale;
        const dx=(width-drawWidth)/2+(cropData.x||0)*(width/320);
        const dy=(height-drawHeight)/2+(cropData.y||0)*(height/(isProfile?320:200));
        context.drawImage(image,dx,dy,drawWidth,drawHeight);
        const croppedBlob=await new Promise((resolve,reject)=>{
          canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Photo compression failed.")),"image/jpeg",0.85);
        });
        const filename=isProfile?"profile-photo.jpg":"cover-photo.jpg";
        const file=new File([croppedBlob],filename,{type:"image/jpeg"});
        const ownerId=String(user?.id||storageAccountId||"local-owner");
        const prepared=await createImageVariants(file,{ownerId,quality:"standard"});
        const metadata={
          id:prepared.id,name:filename,ownerId,kind:"image",status:"ready",mime:"image/jpeg",
          width:prepared.width,height:prepared.height,bytesOriginal:prepared.bytesOriginal,
          bytesStored:prepared.bytesStored,sha256:prepared.sha256,variants:prepared.variants,
          posterKey:null,refs:0,createdAt:Date.now(),storageMode:"supabase"
        };
        const reservation=await reserveMediaRecord(metadata,{
          batchId:"profile-"+metadata.id,
          reservedBytes:prepared.objects.reduce((total,object)=>total+(Number(object.blob?.size)||0),0)
        });
        metadata.id=String(reservation.id||metadata.id);
        if(Array.isArray(reservation.variants)&&reservation.variants.length)metadata.variants=reservation.variants;
        if(reservation.status==="failed")throw new Error("This photo upload previously failed. Choose it again to retry.");
        if(!(reservation.duplicate&&["ready","uploaded"].includes(reservation.status))){
          for(const object of prepared.objects){
            await putObject(object.key,object.blob,{
              contentType:object.contentType,
              cacheControl:"public, max-age=31536000, immutable"
            });
            uploadedKeys.push(object.key);
          }
        }
        await putMediaRecord(metadata);
        uploadedKeys.length=0;
        const byName=Object.fromEntries(prepared.variants.map(variant=>[variant.name,variant]));
        const photoUrl=await getUrl((byName.large||byName.feed)?.key);
        const thumbUrl=await getUrl((byName.thumb||byName.feed)?.key);
        if(!photoUrl)throw new Error("The saved photo could not be reopened.");
        const runtimeMedia={
          ...metadata,mediaId:metadata.id,type:metadata.mime,url:photoUrl,large:photoUrl,thumb:thumbUrl||photoUrl
        };
        setMediaItems(rows=>[runtimeMedia,...rows.filter(row=>row.id!==runtimeMedia.id)]);
        const storageIdKey=isProfile?"nodemia.profilePhotoId":"nodemia.coverPhotoId";
        const previousMediaId=window.localStorage.getItem(storageIdKey);
        if(previousMediaId!==metadata.id){
          if(previousMediaId)await releaseMediaReference(previousMediaId).catch(error=>console.warn("Could not release previous profile media reference:",error));
          await adjustMediaReferences(metadata.id,1).catch(error=>console.warn("Could not record profile media reference:",error));
        }
        if(isProfile){
          window.localStorage.setItem("nodemia.profilePhotoId",metadata.id);
          if(user?.id)window.localStorage.setItem("nodemia.profileSettingsOwner",String(user.id));
          window.localStorage.removeItem("nodemia.profilePhoto");
          setProfilePhoto(photoUrl);
          if(supabase?.auth?.updateUser){
            const {error:metadataError}=await supabase.auth.updateUser({data:{avatar_url:photoUrl}});
            if(metadataError)console.warn("Could not sync profile photo metadata:",metadataError);
          }
        }else{
          window.localStorage.setItem("nodemia.coverPhotoId",metadata.id);
          window.localStorage.removeItem("nodemia.coverPhoto");
          window.localStorage.setItem("nodemia.coverBlur",String(cropData.blur));
          setCoverPhoto(photoUrl);
          setCoverBlur(cropData.blur);
          if(supabase?.auth?.updateUser){
            const {error:metadataError}=await supabase.auth.updateUser({data:{cover_photo_url:photoUrl}});
            if(metadataError)console.warn("Could not sync profile cover metadata.");
          }
        }
        setSheet(null);
        setCropData(null);
        notify("Profile photo updated.");
      }catch(error){
        if(uploadedKeys.length){
          await Promise.all(uploadedKeys.map(key=>deleteObject(key).catch(cleanupError=>{
            console.warn("Could not clean up failed profile media:",cleanupError);
          })));
        }
        notify(error?.code==="MEDIA_DEVICE_QUOTA_EXCEEDED"?"Not enough space on this device":"Failed to upload media.");
      }
    };
    image.onerror=()=>notify("Unable to crop this image.");
    image.src=cropData.src;
  }

  function StoryViewer(){
    if(!story||route.startsWith("/create/")&&storyAddMode)return null;
    const storyId=story.id||story.mediaItemId||story.name;
    const storyToken=storyGenerationRef.current;
    const itemCount=Math.max(1,storyGroup.length);
    const menuOpen=storyMenuOpen;
    const ownStory=!!story.own;
    const resolveMedia=item=>{
      if(!item)return null;
      const media=mediaItems.find(row=>row.id===item.mediaItemId);
      if(item.mediaUrl)return {url:item.mediaUrl,type:item.mediaType,thumb:item.mediaThumb||media?.thumb||""};
      if(media)return {url:media.url,type:media.type,thumb:media.thumb||""};
      if(item.mediaThumb)return {url:item.mediaThumb,type:"image",thumb:item.mediaThumb};
      return null;
    };
    const storyMedia=resolveMedia(story);
    const isVideo=String(storyMedia?.type||"").startsWith("video");
    const nextItem=storyGroup[storyIndex+1]||storyAccounts[storyAccountIndex+1]?.items?.[firstUnseenIndex(storyAccounts[storyAccountIndex+1])];
    const nextMedia=resolveMedia(nextItem);
    const accountNeighbor=(offset)=>{
      const index=storyAccountIndex+offset;
      const group=storyAccounts[index];
      if(!group)return null;
      const latest=group.items?.[group.items.length-1];
      const media=resolveMedia(latest);
      const name=group.name||group.handle||"Account";
      return <button type="button" key={group.id||index} className={"nd-story-neighbor-card nd-story-neighbor-"+(offset<0?"left":"right")} aria-label={"Open "+name+"'s story"} onClick={event=>{event.stopPropagation();setCurrentStoryItem(group,firstUnseenIndex(group),index);}}>
        <span className="nd-story-neighbor-media">{media?.url?<img src={media.thumb||media.url} alt=""/>:<span className="nd-story-neighbor-text"/>}</span>
        <Avatar initials={group.initials||"ND"} tone={group.tone||"mint"} size="md"/>
        <strong>{name}</strong>
      </button>;
    };
    const openStoryReport=()=>{
      setStoryMenuOpen(false);
      const reasons=["Spam or misleading","Harassment or bullying","Hate speech","Violence or dangerous content","Other"];
      openSheet("custom",{title:"Report story",render:()=> <div className="nd-story-report-reasons">{reasons.map(reason=><button type="button" key={reason} onClick={()=>{setReportReason(reason);openSheet("custom",{title:"Confirm report",render:()=> <div className="nd-story-report-confirm"><p>Submit a report for: <strong>{reason}</strong>?</p><div><button type="button" onClick={()=>{setSheet(null);announceStory("Story report submitted.");switchStoryAccount(1,false);}}>Confirm report</button><button type="button" onClick={()=>setSheet(null)}>Cancel</button></div></div>});}}>{reason}</button>)}</div>});
    };
    const copyStoryLink=()=>{
      const link=buildShareLink("story",storyId);
      try{navigator.clipboard.writeText(link).then(()=>announceStory("Story link copied.")).catch(()=>announceStory("Unable to copy story link."));}
      catch(e){announceStory("Unable to copy story link.");}
      setStoryMenuOpen(false);
    };
    const storyLabel="Story by "+(story.own?(profileName||"you"):story.name||"account")+", "+(storyIndex+1)+" of "+itemCount;
    const paused=storyMenuOpen||!!storyDialog||!!sheet||storyAddMode||storyHeld||storyManualPaused||storyInputFocused||!storyWindowActive;
    const transitionClass=storyDrag.transition?" is-transitioning":"";
    const stageStyle={
      transform:"translate3d("+storyDrag.x+"px,"+storyDrag.y+"px,0) scale("+Math.max(.9,1-Math.max(0,storyDrag.y)/1800)+")",
      opacity:Math.max(.78,1-Math.max(0,storyDrag.y)/650)
    };
    const onVideoEnd=()=>advanceStory(storyId,storyToken);
    const onVideoTime=e=>{
      const duration=Math.min(60,Math.max(1,Number(e.currentTarget.duration)||60));
      const current=Math.min(60,Math.max(0,Number(e.currentTarget.currentTime)||0));
      setStoryVideoProgress(Math.min(1,current/duration));
    };
    const storyHandle=String(story.handle||story.accountId||story.id||story.name||"creator").replace(/^@/,"").toLowerCase();
    const storyPost={id:"story-"+String(storyId),type:"ordinary",category:"Story",account:story.name||storyHandle,initials:story.initials||"ND",tone:story.tone||"forest",title:"Story by "+(story.name||storyHandle),caption:story.caption||story.text||"",mediaUrl:storyMedia?.url||"",mediaType:storyMedia?.type||"image",mediaThumb:storyMedia?.thumb||"",audio:story.audio||null,likes:0,comments:0,own:false};
    const shareDisabled=story.audience==="Close friends"||story.closeFriends===true||story.isCloseFriends===true;
    const storyText=story.text||"A moment shared with the Nodemia community.";
    return <div className="nd-story-overlay" role="dialog" aria-modal="true" aria-label={storyLabel} onClick={()=>closeStoryViewer()} style={{"--story-bg-top":storyPalette.top,"--story-bg-bottom":storyPalette.bottom,"--story-frame-bg":storyPalette.frame}}>
      <div className="nd-story-ambient" aria-hidden="true">
        <div className={"nd-story-ambient-layer"+(storyPaletteActive==="a"?" is-active":"")} style={{"--story-bg-top":storyPaletteLayers.a.top,"--story-bg-bottom":storyPaletteLayers.a.bottom}}/>
        <div className={"nd-story-ambient-layer"+(storyPaletteActive==="b"?" is-active":"")} style={{"--story-bg-top":storyPaletteLayers.b.top,"--story-bg-bottom":storyPaletteLayers.b.bottom}}/>
      </div>
      <button type="button" className="nd-story-sr-close" onClick={event=>{event.stopPropagation();closeStoryViewer();}} aria-label="Close story">Close story</button>
      <div className="nd-story-desktop-brand" aria-hidden="true">{APP_WORDMARK}</div>
      <button type="button" className="nd-story-desktop-close" aria-label="Close story viewer" onClick={event=>{event.preventDefault();event.stopPropagation();closeStoryViewer();}}><Icon name="close" size={20}/></button>
      <div className="nd-story-desktop-account-controls">
        {storyAccountIndex>0?<button type="button" className="is-previous" aria-label="Previous account" onClick={event=>{event.stopPropagation();switchStoryAccount(-1,false);}}><Icon name="arrowLeft" size={15}/></button>:null}
        {storyAccountIndex<storyAccounts.length-1?<button type="button" className="is-next" aria-label="Next account" onClick={event=>{event.stopPropagation();switchStoryAccount(1,false);}}><Icon name="arrowRight" size={15}/></button>:null}
      </div>
      <div className="nd-story-desktop-neighbors">
        <div className="nd-story-neighbor-column">{accountNeighbor(-1)}{accountNeighbor(-2)}</div>
        <div className="nd-story-neighbor-column">{accountNeighbor(1)}{accountNeighbor(2)}</div>
      </div>
      <div className={"nd-story-full"+(storyHeld?" is-held":"")} onClick={event=>event.stopPropagation()}>
        <div className={"nd-story-stage"+transitionClass} style={stageStyle}
          onPointerDown={beginStoryPointer}
          onPointerMove={moveStoryPointer}
          onPointerUp={endStoryPointer}
          onPointerCancel={cancelStoryPointer}>
        <div className="nd-story-frame">
          <div className={"nd-story-progress"+(paused?" is-paused":"")} aria-label={itemCount+" stories"}>
            {storyGroup.map((item,index)=><i key={item.id||index}
              className={(index<storyIndex?"is-done":index===storyIndex?"is-current":"is-upcoming")+(paused?" is-paused":"")+(index===storyIndex&&isVideo?" is-video":"")}
              style={index===storyIndex&&isVideo?{"--story-progress":(storyVideoProgress*100)+"%"}:undefined}/>)}
          </div>
          <header className="nd-story-viewer-header">
            <Avatar initials={story.initials} tone={story.tone} size="xs" photo={story.avatarUrl||story.profilePhoto}/>
            <strong>{story.own?"My story":story.name}</strong><time className="nd-story-creator-time">{story.createdAt?formatPostRelativeTime(story.createdAt,Date.now()):(story.relativeTime||story.time||"3h")}</time>
            <span className="nd-story-header-spacer"/>
            {isVideo||story.audio?<button type="button" className="nd-story-control nd-story-mute-control" aria-label={storyMuted?"Unmute story":"Mute story"} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.preventDefault();e.stopPropagation();toggleStoryMute();}}><Icon name={storyMuted?"volumeMute":"volume"} size={21}/></button>:null}
            <button ref={storyMenuButtonRef} type="button" className="nd-story-owner-menu-trigger" aria-label="Story options" aria-haspopup="menu" aria-expanded={menuOpen} onPointerDown={e=>e.stopPropagation()} onClick={event=>{event.preventDefault();event.stopPropagation();setStoryMenuOpen(value=>!value);}}><Icon name="moreVertical"/></button>
            {menuOpen?<div ref={storyMenuRef} className="nd-story-owner-menu" role="menu" tabIndex={-1} onPointerDown={e=>e.stopPropagation()}>
              {ownStory?<><button type="button" role="menuitem" onClick={()=>startStoryPicker("viewer")}>Add another story</button>
              <button type="button" role="menuitem" onClick={requestAddToMoodBoards}>Add to Mood boards</button>
              <button type="button" role="menuitem" className="is-danger" onClick={()=>{closeStoryMenu(false);openDialog({title:"Delete this story?",message:"This story will be removed from your tray.",alert:true,onClose:()=>window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus()),actions:[{label:"Cancel",variant:"outline",onClick:()=>window.requestAnimationFrame(()=>storyMenuButtonRef.current?.focus())},{label:"Delete",variant:"danger",onClick:removeCurrentStory}]});}}>Delete story</button></>:<><button type="button" role="menuitem" onClick={copyStoryLink}>Copy link</button><button type="button" role="menuitem" onClick={openStoryReport}>Report</button>{isVideo||story.audio?<button type="button" role="menuitem" onClick={()=>{toggleStoryMute();closeStoryMenu(false);}}>{storyMuted?"Unmute":"Mute"}</button>:null}</>}
              <button type="button" role="menuitem" onClick={()=>closeStoryViewer()}>Close</button>
            </div>:null}
          </header>
          <div className="nd-story-stage-content">
            {storyMedia?.url?
              <div className="nd-story-media">
                {isVideo?
                  <><video key={storyId+"-"+storyToken} ref={storyVideoRef} src={storyMedia.url} poster={storyMedia.thumb||undefined}
                    playsInline autoPlay={!paused} muted={storyMuted} preload="auto"
                    onLoadedMetadata={event=>{const el=event.currentTarget;const ratio=el.videoWidth/el.videoHeight;el.classList.toggle("is-story-fill",Number.isFinite(ratio)&&Math.abs(ratio-9/16)/(9/16)<=.08);}}
                    onEnded={onVideoEnd} onTimeUpdate={onVideoTime} onClick={e=>e.stopPropagation()}/><StoryVideoAudioBridge videoRef={storyVideoRef} audio={story.audio} muted={storyMuted} active={!paused}/></>
                  :<><img src={storyMedia.url} alt="Uploaded story" draggable="false" onLoad={event=>{const el=event.currentTarget;const ratio=el.naturalWidth/el.naturalHeight;el.classList.toggle("is-story-fill",Number.isFinite(ratio)&&Math.abs(ratio-9/16)/(9/16)<=.08);}}/>{story.audio?<AudioImagePlayer audio={story.audio} muted={storyMuted} onMutedChange={next=>{setStoryMuted(next);setHomeVideoMuted(next);}} candidateId={"story-"+String(storyId)}/>:null}</>}
              </div>:
              <div className={"nd-story-content nd-story-"+(story.tone||"forest")} style={{background:"linear-gradient(145deg,var(--story-bg-top),var(--story-bg-bottom))"}}>
                <strong>{storyText}</strong>
                <small>Tap to continue</small>
              </div>}
            {storyMedia?.url?<div className="nd-story-watermark" aria-hidden="true"><Icon name="audio-lines" size={14}/><span>nodemia • @{storyHandle}</span></div>:null}
            {storyBurstId===storyId?<span className="nd-story-like-burst" aria-hidden="true">♥</span>:null}
          </div>
          {storyHeld||storyManualPaused?<span className="nd-story-paused-indicator" aria-hidden="true"><Icon name="play" size={27}/></span>:null}
          {nextMedia?.url?(nextMedia.type?.startsWith("video")?<video className="nd-story-preload" src={nextMedia.url} poster={nextMedia.thumb||undefined} preload="auto" muted/>:<img className="nd-story-preload" src={nextMedia.url} alt="" />):null}
        </div>

        <div className={"nd-story-viewer-footer"+(storyHeld?" is-hidden":"")}>
          <StoryReplyInput own={ownStory} recipientName={story.name||storyHandle} liked={!!storyLikes[storyId]} onLike={toggleStoryLike}
            onFocus={()=>setStoryInputFocused(true)} onBlur={()=>setStoryInputFocused(false)}
            onMessage={()=>{closeStoryViewer();window.setTimeout(()=>askPost(storyPost),0);}}
            onShare={()=>openShareSheet({type:"story",id:storyId})}
            shareDisabled={shareDisabled}
            onSubmit={text=>{
              if(ownStory){closeStoryViewer("Story reply saved locally.");return;}
              let contact=chatItems.find(row=>String(row.name||"").toLowerCase()===String(story.name||storyHandle).toLowerCase());
              if(!contact){contact={id:"story-"+storyHandle,name:story.name||storyHandle,handle:storyHandle,initials:story.initials||"ND",tone:story.tone||"forest",kind:"person",preview:"",time:"Now",unread:0,messages:[]};setChatItems(rows=>[contact,...rows]);}
              closeStoryViewer();
              window.setTimeout(()=>{
                openChat(contact,storyPost);
                sendCustomerMessage(contact,text,storyPost);
                announceStory("Message sent");
              },0);
            }}/>
        </div>
        <button type="button" className="nd-story-desktop-nav is-previous" aria-label="Previous story" onPointerDown={e=>e.stopPropagation()} onClick={event=>{event.preventDefault();event.stopPropagation();previousStory();}}><Icon name="back" size={26}/></button>
        <button type="button" className="nd-story-desktop-nav is-next" aria-label="Next story" onPointerDown={e=>e.stopPropagation()} onClick={event=>{event.preventDefault();event.stopPropagation();advanceStory(storyId,storyGenerationRef.current);}}><Icon name="arrowRight" size={26}/></button>
      </div>
    </div>
    </div>;
  }

    function Sheet(){if(!sheet)return null;const p=sheet.post||{};let title=sheet.title||"Details",body=null;
    if(sheet.kind==="create"){
      title="Create new post";
      if(FLAGS.createFlow && DESKTOP_MODE){
        title="Create";
        body=createDraft.step==="details"?Create():<CreateStudioSteps step={createDraft.step==="format"?"format":createDraft.step==="edit"?"edit":"select"} draft={{...createDraft,dialogMode:true}} onDraftChange={setCreateDraft} selectedMedia={selectedMedia} onSelectedChange={setSelectedMedia} mediaItems={mediaItems} onImportFiles={files=>{void importMediaFiles(files);}} mediaFileErrors={mediaFileErrors} onRetryUpload={retryMediaUpload} onSaveDraft={()=>saveCreateDraft(storageAccountId,createDraft).then(()=>notify("Draft saved.")).catch(error=>notify(error.message||"Draft could not be saved."))} onClose={requestCloseSheet} onBack={changeCreateFlowStep} onNext={changeCreateFlowStep} onFormatChange={()=>{}} mediaAlbum={mediaAlbum} setMediaAlbum={setMediaAlbum} multiSelect={multiSelect} setMultiSelect={setMultiSelect} ownerId={storageAccountId} flags={FLAGS} onUploadAudio={uploadAudioFromCreate} onReportAudio={reportAudioAsset} audioSources={audioOriginalSources}/>;
      } else if(DESKTOP_MODE){
        body=<div className="nd-create-dialog">
          <div className="nd-create-dialog-modes">{["Post","Story","Reel"].map(item=><button type="button" key={item} className={(createType===(item==="Post"?"ordinary":item.toLowerCase()))?"is-active":""} onClick={()=>setCreateType(item==="Post"?"ordinary":item.toLowerCase())}>{item}</button>)}</div>
          <div className={"nd-create-dropzone"+(multiSelect?" is-dragging":"")} onDragOver={event=>{event.preventDefault();event.currentTarget.classList.add("is-dragging");}} onDragLeave={event=>event.currentTarget.classList.remove("is-dragging")} onDrop={event=>{event.preventDefault();event.currentTarget.classList.remove("is-dragging");importMedia({target:{files:event.dataTransfer.files,value:""}});}}>
            <span className="nd-create-drop-icons"><Icon name="image" size={34}/><Icon name="play" size={30}/></span>
            <strong>Drag photos and videos here</strong>
            <p>Choose up to 10 items. Videos must be 90 seconds or shorter.</p>
            {selectedMedia.length?<div className="nd-create-selected-strip" aria-label="Selected media, drag to reorder">
              {selectedMedia.map((id,index)=>{const item=mediaItems.find(media=>media.id===id);return <div className="nd-create-selected-item" key={id} draggable onDragStart={event=>event.dataTransfer.setData("text/plain",String(index))} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const from=Number(event.dataTransfer.getData("text/plain"));if(!Number.isInteger(from)||from===index)return;setSelectedMedia(rows=>{const next=[...rows],value=next.splice(from,1)[0];next.splice(index,0,value);return next;});}}>
                {item?.thumb?<img src={item.thumb} alt={item.name||"Selected media"}/>:<span>{item?.name||"Media"}</span>}
                <small>{index+1}</small>
                <div><button type="button" aria-label={"Move item "+(index+1)+" earlier"} disabled={index===0} onClick={()=>setSelectedMedia(rows=>{const next=[...rows];[next[index-1],next[index]]=[next[index],next[index-1]];return next;})}><Icon name="arrowLeft" size={14}/></button><button type="button" aria-label={"Remove item "+(index+1)} onClick={()=>setSelectedMedia(rows=>rows.filter(value=>value!==id))}><Icon name="close" size={14}/></button></div>
              </div>;})}
            </div>:null}
            <button type="button" onClick={()=>document.getElementById("nd-create-desktop-file")?.click()}>Select from computer</button>
            <input id="nd-create-desktop-file" hidden type="file" multiple accept="image/*,video/*" onChange={importMedia}/>
          </div>
          {Object.values(createErrors).filter(Boolean).map((message,index)=><small className="nd-field-error" key={index}>{message}</small>)}
          <div className="nd-create-dialog-footer"><span>{selectedMedia.length} selected</span><Button disabled={!selectedMedia.length||(createType==="reel"&&(selectedMedia.length!==1||!String(mediaItems.find(item=>item.id===selectedMedia[0])?.type||"").startsWith("video/")))} onClick={()=>{setSheet({kind:"create-details",title:"Post details"});}}>Next</Button></div>
        </div>;
      }else{
        body=FLAGS.createFlow?<div className="nd-create-menu">{[["Post","post","image"],["Reel","reel","reels"],["Story","story","image"]].map(([label,format,icon])=><button type="button" key={format} onClick={()=>beginCreateFlow(format)}><span><Icon name={icon} size={18}/></span><strong>{label}</strong><b>›</b></button>)}</div>:<div className="nd-create-menu">{["Post","Reel","Story","Live","Product","Service","Event","Booking slot","Highlights","Ad"].map((x,i)=><button key={x} onClick={()=>{setCreateType(x.toLowerCase()==="post"?"ordinary":x.toLowerCase());setSheet(null);go("/create/media");}}><span><Icon name={["image","reels","image","mic","cart","chat","calendar","calendar","bookmark","send"][i]} size={18}/></span><strong>{x}</strong>{i>3?<em>Business</em>:null}<b>›</b></button>)}</div>;
      }
    }
    else if(sheet.kind==="create-details"){title="Create new post";body=Create();}
    else if(sheet.kind==="comments"){title="Comments";body=<CommentSheet comments={comments} initials={initials} replyTag={sheet.replyTag||""} onNotify={notify} onAdd={text=>{const taggedText=sheet.replyTag?"Reply to prompt: "+sheet.replyTag+" — "+text:text;setComments(v=>[...v,{id:Date.now(),handle:username,initials,tone:"forest",time:"Now",text:taggedText,likes:0,author:true,replies:[]}]);notify("Comment added locally.");}}/>;}
    else if(sheet.kind==="share"){
      title="Share";
      const contacts=getContacts(chatItems,{id:user?.id,handle:username,username,name:profileName,fullName:user?.user_metadata?.full_name});
      const suggested=getRankedContacts(8,contacts);
      body=<ShareSheet post={p} contacts={contacts} suggested={suggested} link={buildShareLink(sheet.shareType||"post",sheet.shareId||p.id)} onSend={sendSharedPost} onToast={notify}/>;
    }
    else if(sheet.kind==="new-message"){
      title="New message";
      const contacts=getContacts(chatItems,{id:user?.id,handle:username,username,name:profileName,fullName:user?.user_metadata?.full_name});
      body=<NewMessageComposer contacts={contacts} onSearch={searchRealProfiles} onChoose={contact=>{
        const existing=chatItems.find(item=>String(item.id)===String(contact.id))||chatItems.find(item=>String(item.name||"").trim().toLowerCase()===String(contact.name||"").trim().toLowerCase());
        const conversation=existing||{id:String(contact.id||("new-"+Date.now())),name:contact.name,initials:contact.initials||String(contact.name||"ND").slice(0,2).toUpperCase(),tone:contact.tone||"forest",preview:"Start a conversation",time:"Now",unread:0,kind:contact.kind||"person",messages:[]};
        if(!existing)setChatItems(rows=>[conversation,...rows]);
        setSheet(null);openChat(conversation,null);
      }}/>;
    }
    else if(sheet.kind==="assistant"){title="nodemia AI";body=<><div className="nd-assistant-conversation nd-assistant-sheet-conversation">{assistantMessages.map(message=>{const isAI=message.role==="assistant"||message.from==="assistant"||message.isAI===true;return <article className={"nd-assistant-message "+(isAI?"is-assistant":"is-user")} key={message.id}><p className={isAI?"nd-assistant-plain-text"+(message.isError?" nd-assistant-error-text":""):"nd-assistant-user-text"}>{message.text}</p>{isAI&&!message.isError?<AIReplyActions messageId={message.id} sourceText={message.text}/>:null}</article>;})}{assistantBusy?<div className="nd-assistant-thinking" role="status" aria-live="polite"><span>Nodemia AI is thinking</span><i/><i/><i/></div>:null}</div>{assistantMenu?<div className="nd-assistant-menu">{[["Attach photo",()=>document.getElementById("nd-ai-photo")?.click()],["Feed preferences",()=>go("/ai")],["Customize my profile",()=>go("/customize")],["Draft a post",()=>go("/create/details")]].map(([label,action])=><button type="button" key={label} onClick={()=>{setAssistantMenu(false);action();}}>{label}</button>)}</div>:null}<input id="nd-ai-photo" hidden type="file" accept="image/*"/></>;}
    else if(sheet.kind==="menu"){title="Menu";body=<div className="nd-more-menu">{[["Settings","/settings"],["Saved","/saved"],["Notifications","/notifications"],["Orders","/orders"],["Bookings","/bookings"],["Publishing","/publish"],...(accountType==="Business"?[["Business Studio","/studio"]]:[]),["Help","/help"]].map(([label,path])=><button type="button" className="nd-more-menu-item t-row" key={path} onClick={()=>{setSheet(null);go(path);}}><Icon name={label==="Settings"?"settings":label==="Saved"?"bookmark":label==="Notifications"?"messages-square":label==="Orders"?"shopping-bag":label==="Bookings"?"calendar-check":label==="Publishing"?"globe":label==="Business Studio"?"layers":"info"} size={20}/><span>{label}</span><Icon name="arrowRight" size={16}/></button>)}</div>;}
    else if(sheet.kind==="custom"){title=sheet.title||"Details";body=typeof sheet.render==="function"?sheet.render():null;}
    else if(sheet.kind==="ui-dialog"){title=sheet.title||"Confirm";body=<><p>{sheet.message}</p><div className="nd-inline-actions">{(sheet.actions||[]).map((action,index)=><Button key={action.label||index} variant={action.variant||"outline"} onClick={()=>{setSheet(null);if(typeof action.onClick==="function")action.onClick();else sheet.onClose?.();}}>{action.label||"Continue"}</Button>)}</div></>;}

    else if(sheet.kind==="post-menu"){title="Post options";const media=downloadableItems(p);body=<PostOptionsList post={p} isOwner={isOwnPost(p)} isSaved={!!saved[p.id]} following={!!following[resolveFollowId(p.account)]} downloadDisabled={!media.length||(!isOwnPost(p)&&p.postOptions?.allowDownloads===false)} downloadReason={!media.length?"No media to download":!isOwnPost(p)&&p.postOptions?.allowDownloads===false?"The creator disabled downloads":""} onSelect={action=>handlePostMenuAction(p,action)}/>; }
    else if(sheet.kind==="why"){title="Why am I seeing this?";body=<><p>This post matches your interests, followed creators or saved feed mode ({activeFeed}).</p><div className="nd-setting-row"><b>Show more from this topic</b><Toggle checked onChange={()=>notify("Recommendation setting changed.")}/></div><div className="nd-setting-row"><b>Include discovery posts</b><Toggle checked onChange={()=>notify("Discovery setting changed.")}/></div><Button className="nd-full" onClick={()=>go("/ai")}>Adjust feed</Button></>;}
    else if(sheet.kind==="save"){title="Add to collection";body=["Saved","coding","gospel","Design inspiration"].map(x=><button className="nd-collection-row t-row" key={x} onClick={()=>saveCollection(x)}>▣ {x}<b>›</b></button>);}
    else if(sheet.kind==="order-options"){title="Order";body=<><Card><b>{p?.title||"Selected item"}</b><p>{p?.account||"Seller"}</p>{p?.price?<strong><Money value={p.price}/></strong>:null}</Card><Button className="nd-full" onClick={()=>postAction(p,"Add to cart")}><Icon name="shopping-cart" size={18}/>Add to cart</Button><Button variant="outline" className="nd-full" onClick={()=>setSheet({kind:"checkout",post:p})}>Buy now</Button></>;}
    else if(sheet.kind==="booking-options"){title="Book";body=<><Card><b>{p?.title||"Booking"}</b><p>{p?.account||"Business"}</p>{p?.price?<strong><Money value={p.price}/> / night</strong>:null}</Card><Button className="nd-full" onClick={()=>setSheet({kind:"booking",post:p,intent:"check"})}>Check availability</Button><Button variant="outline" className="nd-full" onClick={()=>setSheet({kind:"booking",post:p,intent:"book"})}>Book</Button></>;}
    else if(sheet.kind==="checkout"){title="Checkout";body=<><Card><b>{p?.title||"Selected item"}</b><p>{p?.account||"Seller"}</p><strong><Money value={sheet.total??p?.price??0}/></strong></Card><Field label="Customer name" value={profileName} onChange={setProfileName}/><Field label="Delivery area" value={createLocation} onChange={setCreateLocation}/><Button className="nd-full" onClick={()=>{const order={id:"order-"+Date.now(),reference:"ND-"+String(Date.now()).slice(-6),postId:p?.id||"",title:p?.title||p?.headline||"Selected item",account:p?.account||"Seller",amount:Number(sheet.total??p?.price??0),customer:profileName,deliveryArea:createLocation,status:"Awaiting seller confirmation",createdAt:Date.now()};setOrders(rows=>[order,...rows]);setNotificationRows(rows=>[{id:"order-notice-"+order.id,kind:"order",title:"Order request saved",detail:order.reference+" is awaiting seller confirmation.",createdAt:Date.now(),unread:true},...rows].slice(0,200));setUnread(rows=>["order-notice-"+order.id,...rows]);setCart(rows=>rows.filter(item=>item.id!==p?.id));setSheet({kind:"confirmation",order});}}>Review order</Button></>;}
    else if(sheet.kind==="confirmation"){title="Order request saved";body=<div className="nd-order-confirmation"><Icon name="check" size={32}/><strong>{sheet.order?.reference||"Request received"}</strong><p>Your order request is stored in Orders. The seller must confirm availability and delivery. Payment setup will be added in a later release.</p><Button className="nd-full" onClick={()=>{setSheet(null);go("/orders");}}>View orders</Button><Button variant="outline" className="nd-full" onClick={()=>setSheet(null)}>Done</Button></div>;}
    else if(sheet.kind==="booking"){title=sheet.intent==="book"?"Book stay":"Check availability";body=<><Field label="Check-in" type="date" value={bookingCheckIn} onChange={setBookingCheckIn}/><Field label="Check-out" type="date" value={bookingCheckOut} onChange={setBookingCheckOut}/><Field label="Guests" value={bookingGuests} onChange={setBookingGuests}/><Button className="nd-full" onClick={()=>{if(!bookingCheckIn||!bookingCheckOut||new Date(bookingCheckOut)<=new Date(bookingCheckIn)){notify("Choose a valid check-in and check-out range.");return;}const booking={id:"booking-"+Date.now(),postId:p?.id||"",title:p?.title||p?.headline||"Booking request",account:p?.account||"Business",checkIn:bookingCheckIn,checkOut:bookingCheckOut,guests:Number(bookingGuests)||1,status:"Pending",createdAt:Date.now()};setBookings(rows=>[booking,...rows]);setNotificationRows(rows=>[{id:"booking-notice-"+booking.id,kind:"booking",title:sheet.intent==="book"?"Booking request saved":"Availability request sent",detail:booking.title+" is pending confirmation.",createdAt:Date.now(),unread:true},...rows].slice(0,200));setUnread(rows=>["booking-notice-"+booking.id,...rows]);setSheet(null);go("/bookings");}}>{sheet.intent==="book"?"Send booking request":"Request availability"}</Button></>;}
    else if(sheet.kind==="details"){title=p.title||"Post details";body=<><Media post={p} mediaItems={mediaItems}/><p>{p.description||p.caption}</p>{p.price?<b><Money value={p.price}/></b>:null}<div className="nd-inline-actions"><Button onClick={()=>postAction(p,"Buy")}>Continue</Button><Button variant="outline" onClick={()=>{setSheet(null);askPost(p);}}>Ask seller</Button></div></>;}
    else if(sheet.kind==="new-feed"){title="Create saved feed";body=<><Field label="Describe your feed" value={aiPrompt} onChange={setAiPrompt} placeholder="Premier League and gospel music"/><Button className="nd-full" onClick={()=>{const x=aiPrompt.trim()||"My custom feed";setFeedModes(v=>v.includes(x)?v:[...v,x]);setActiveFeed(x);setSheet(null);notify("Saved feed created.");}}>Create feed</Button></>;}
    else if(sheet.kind==="approval"){title=sheet.title||"Review proposal";body=<><div className="nd-approval-block"><small>WHAT WILL CHANGE</small><RichText source={"Before: "+(sheet.before||"Current configuration")} className="nd-approval-rich-text"/><RichText source={"After: "+(sheet.after||"Requested configuration")} className="nd-approval-rich-text"/></div><div className="nd-approval-block"><small>ACTOR</small><p>nodemia AI proposal · You remain in control</p></div><Callout warning><RichText source={sheet.risk||"Review impact before approving. You can discard or adjust this proposal."} className="nd-approval-rich-text"/></Callout><AIReplyActions messageId={"approval-"+String(sheet.title||"proposal")} sourceText={["Before: "+(sheet.before||"Current configuration"),"After: "+(sheet.after||"Requested configuration"),sheet.risk||"Review impact before approving."].join("\n\n")}/><div className="nd-inline-actions"><Button onClick={approve}>Implement</Button><Button variant="outline" onClick={()=>setSheet(null)}>Edit</Button><Button variant="ghost" onClick={()=>{setSheet(null);notify("Proposal discarded.");}}>Discard</Button></div></>;}
    else if(sheet.kind==="product-editor"){title=sheet.product?"Edit product":"Add product";body=<><Field label="Title" value={productForm.title??sheet.product?.title??""} onChange={v=>setProductForm(f=>({...f,title:v}))}/><Field label="Description" value={productForm.description??sheet.product?.description??""} onChange={v=>setProductForm(f=>({...f,description:v}))}/><Field label="Price (RWF)" value={productForm.price??String(sheet.product?.price??"")} onChange={v=>setProductForm(f=>({...f,price:v}))}/><Field label="Stock" value={productForm.stock??String(sheet.product?.stock??"1")} onChange={v=>setProductForm(f=>({...f,stock:v}))}/><label className="nd-field"><span>Profile visibility</span><select value={productForm.status||sheet.product?.status||"Draft"} onChange={event=>setProductForm(f=>({...f,status:event.target.value}))}><option value="Draft">Draft</option><option value="Published">Published</option></select></label><Button className="nd-full" onClick={()=>{const product={id:sheet.product?.id||"product-"+Date.now(),title:productForm.title.trim()||"New product",description:productForm.description,price:Number(productForm.price)||0,stock:Number(productForm.stock)||0,status:productForm.status||"Draft",category:sheet.product?.category||"Product"};setProductItems(rows=>sheet.product?rows.map(row=>row.id===sheet.product.id?product:row):[product,...rows]);setProductForm({title:"",description:"",price:"",stock:"1",status:"Draft"});setSheet(null);notify(product.status==="Published"?"Product published to your profile.":"Product saved as a draft.");}}>{productForm.status==="Published"?"Publish product":"Save product"}</Button></>;} else if(sheet.kind==="accounts"){title="Account";body=<><div className="nd-collection-row"><span>{profileName||username}</span><b>@{username}</b></div><Button onClick={()=>{setSheet(null);go("/onboarding/type");}}>Add business profile</Button><button className="nd-sheet-option t-row" onClick={()=>go("/settings/account")}>Account settings</button></>;} 
    else if(sheet.kind==="edit-profile"){title="Edit profile";body=<><div className="nd-photo-edit-row nd-profile-identity-edit"><div className="nd-photo-edit-preview">{profilePhoto?<img src={profilePhoto} alt="Current profile photo"/>:<Avatar initials={initials}/>}</div><div><b>{profileName}</b><small>@{handle}</small><Button variant="soft" onClick={()=>openPhotoPicker("profile","gallery")}>Change photo</Button></div></div><Field label="Website" value={domainName} onChange={setDomainName} hint="Your website or portfolio link."/><label className="nd-profile-gender-field">Gender<select value={profileGender} onChange={e=>{setProfileGender(e.target.value);try{localStorage.setItem("nodemia.profileGender",e.target.value);}catch(err){}}}><option>Prefer not to say</option><option>Woman</option><option>Man</option><option>Non-binary</option></select></label><label className="nd-setting-row"><b>Show account suggestions on profiles</b><input type="checkbox" checked={showAccountSuggestions} onChange={e=>{setShowAccountSuggestions(e.target.checked);try{localStorage.setItem("nodemia.showAccountSuggestions",String(e.target.checked));}catch(err){}}}/></label><Button className="nd-full" onClick={()=>{try{localStorage.setItem("nodemia.profileGender",profileGender);localStorage.setItem("nodemia.showCommunityBadge",String(showCommunityBadge));localStorage.setItem("nodemia.aiProfileBadge",String(aiProfileBadge));localStorage.setItem("nodemia.showAccountSuggestions",String(showAccountSuggestions));}catch(e){}const before=profileName+" · @"+username;setSheet(null);openSheet("approval",{title:"Save profile changes",action:"profile",before,after:profileName+" · @"+handle,risk:"These changes update your account profile metadata."});}}>Save changes</Button></>;}
    else if(sheet.kind==="share-profile"){title="Share profile";body=<><p>{handle}.nodemia.com</p><Button className="nd-full" onClick={()=>notify("Profile link copied in the demo.")}>Copy profile link</Button><Button variant="outline" className="nd-full" onClick={()=>go("/site/"+handle)}>Open public site</Button></>;}
    else if(sheet.kind==="catalogue"){title="Product catalogue";body=productItems.filter(item=>item.status==="Published").map(item=><button className="nd-collection-row" key={item.id} onClick={()=>{setSheet(null);askPost({id:item.id,type:"product",account:profileName,title:item.title,description:item.description,price:item.price});}}>{item.title}<span><Money value={item.price}/></span></button>);if(!productItems.some(item=>item.status==="Published"))body=<Empty title="No published products yet" text="Publish a product from Business Studio to show it here."/>;}
    else if(sheet.kind==="custom-request"){title="Custom product request";body=<><Callout warning>Concept only — not confirmed by the seller. This design is not an order.</Callout><Field label="Size" value={customSize} onChange={setCustomSize}/><Field label="Quantity" value={customQuantity} onChange={setCustomQuantity}/><Field label="Graphic text" value={customGraphic} onChange={setCustomGraphic}/><div className="nd-setting-row"><b>Colour</b><span>Black</span></div><div className="nd-setting-row"><b>Graphic placement</b><span>Front centre</span></div><Card><b>Quotation preview</b><p>Black hoodie · {customSize} · Qty {customQuantity} · Gold graphic “{customGraphic}”</p><strong>Estimated: 38,000 RWF · 5–7 working days</strong><small>Delivery quoted separately by seller.</small></Card><div className="nd-inline-actions"><Button onClick={()=>{setSheet(null);notify("Custom concept shared with seller for review.");}}>Send concept</Button><Button variant="outline" onClick={()=>setSheet(null)}>Cancel</Button></div></>;}
    else if(sheet.kind==="crop-photo"){title=cropData?.kind==="profile"?"Crop profile photo":"Crop cover photo";body=cropData?<CropEditor crop={cropData} onChange={setCropData} onSave={saveCroppedPhoto} onCancel={()=>{setSheet(null);setCropData(null);}}/>:null;}
    else if(sheet.kind==="media-albums"){title="Choose album";body=["Recents","Photos","Videos","Favourites"].map(x=><button className="nd-sheet-option" key={x} onClick={()=>{setMediaAlbum(x);setSheet(null);}}>{x}</button> );}
    else if(sheet.kind==="conversation-details"){title="Conversation details";body=<>{["Chat button settings","Shared posts","Orders","Bookings","Mute","Block","Report"].map(x=><button className="nd-sheet-option" key={x} onClick={()=>{if(x==="Chat button settings"){setSheet(null);go("/studio/chat-buttons");}else notify(x+" opened for this conversation.");}}>{x}</button>)}</>; }
    else if(sheet.kind==="viewer"){title=sheet.title;body=<pre>{sheet.content}</pre>;}
    else {title=title||"Details";body=<p>This control is a local mock interaction. No external service is contacted.</p>;}
    return <div className={"nd-sheet-backdrop"+(story?" is-nested":"")} onClick={e=>{if(e.target===e.currentTarget){requestCloseSheet();}}}><section className={"nd-bottom-sheet"+(sheet.kind==="create"||sheet.kind==="create-details"?" nd-create-dialog":"")} role={sheet.alert?"alertdialog":"dialog"} aria-modal="true" aria-labelledby="nd-sheet-title"><div className="nd-sheet-handle" onTouchStart={e=>{e.currentTarget.dataset.sy=String(e.touches[0].clientY);}} onTouchEnd={e=>{const dy=e.changedTouches[0].clientY-Number(e.currentTarget.dataset.sy||0);if(dy>80){requestCloseSheet();}}}/><header className="nd-sheet-head"><h2 id="nd-sheet-title">{title}</h2><button type="button" onClick={requestCloseSheet} aria-label="Close"><Icon name="close"/></button></header><div className={"nd-sheet-body"+(sheet.kind==="share"?" is-share":sheet.kind==="assistant"?" is-assistant":"")}>{body}</div>{sheet.footer?<footer className="nd-sheet-footer">{sheet.footer}</footer>:null}</section></div>;
  }

  function Home(){
    const homeNotificationRows=[...notificationRows,...NOTIFICATIONS].filter((item,index,all)=>all.findIndex(other=>other.id===item.id)===index).sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0)).slice(0,5);
    return <div className="nd-home-desktop-layout">
      <section className="nd-home-feed-column">
        <div className="nd-page nd-main-page" data-feed-header-hidden={feedHeaderHidden?"true":"false"} onScroll={e=>setScrolled(e.currentTarget.scrollTop>90)}>
          <header className="nd-home-top">
            <button className="nd-top-icon" aria-label="Create a post" onClick={()=>openSheet("create")}><Icon name="plus" size={26}/></button>
            <Wordmark/>
            <div>
              <button type="button" className="nd-top-icon icon-btn" onClick={()=>go("/explore")} aria-label="Search" title="Search"><Icon name="search" size={24}/></button>
              <button type="button" className="nd-top-icon nd-notif-dot icon-btn" onClick={()=>go("/notifications")} aria-label="Notifications" title="Notifications"><Icon name="heart" size={24}/></button>
            </div>
          </header>
          <div className="nd-stories">{homeStories.map(group=><div className="nd-social-story-group" key={group.id}>
            <button type="button" className="nd-social-story-open" onClick={()=>openStoryGroup(group)}>
              <span className={"nd-story-box "+(group.seen?"is-seen":"is-new")}>{group.mediaUrl?<img src={group.mediaUrl} alt=""/>:<Avatar initials={group.initials} tone={group.tone} size="story"/>}</span>
              <small>{group.name}</small>
            </button>
            {group.own?<button type="button" className="nd-social-story-add" aria-label="Add another story" onClick={event=>{event.stopPropagation();startStoryPicker("home");}}><Icon name="plus"/></button>:null}
          </div>)}</div>
          <div className="nd-feed-modes">{feedModes.map(x=><Chip key={x} active={activeFeed===x} onClick={()=>setActiveFeed(x)}>{x}</Chip>)}<button className="nd-add-mode" onClick={()=>openSheet("new-feed")}>+</button></div>
          {feedPosts.length?feedPosts.map(p=><PostCard key={p.id} post={p} mediaItems={mediaItems} liked={!!liked[p.id]} saved={!!saved[p.id]} following={following} onToggleSaved={(id,value)=>setSaved(rows=>({...rows,[id]:value}))} onLike={toggleLike} onComments={post=>openSheet("comments",{post,replyTag:post.prompt?.text||""})} onShare={post=>openShareSheet({type:post.type==="product"||post.type==="hotel"?"product":"post",id:post.id,post})} onMenu={openPostMenu} onAction={postAction} onAsk={askPost} onVote={votePoll} viewerId={storageAccountId} isOwnPost={isOwnPost} onMediaDimensions={storePostMediaDimensions}/>):<Empty title="Nothing in this feed yet" text="Switch feed modes or add interests." action="For you" onAction={()=>setActiveFeed("For you")}/>}
        </div>
      </section>
      <aside className="nd-home-notifications" aria-label="Recent notifications">
        <header><h2>Notifications</h2><button type="button" onClick={()=>go("/notifications")}>View all</button></header>
        {homeNotificationRows.map(n=><button type="button" className="nd-home-notification-row" key={n.id} onClick={()=>{markNotificationRead(n.id);go("/notifications");}}>
          <span className={"nd-home-notification-avatar tone-"+n.kind}>{n.title.split(" ").slice(0,2).map(word=>word[0]).join("").toUpperCase()}</span>
          <span className="nd-home-notification-copy"><strong>{n.title}</strong><small>{n.detail}</small></span>
          {n.unread?<i aria-label="Unread"/>:null}
        </button>)}
      </aside>
    </div>;
  }

  function Explore(){
    const q=normalizeSearch(exploreQuery);
    const numberValue=value=>{
      const raw=String(value??"0").trim().toUpperCase();
      const amount=Number(raw.replace(/[^0-9.]/g,""))||0;
      return amount*(raw.includes("M")?1000000:raw.includes("K")?1000:1);
    };
    const rankedPosts=allPosts.filter(post=>canSeePost(post)&&!mutedTopics.includes(post.category)&&!mutedTopics.includes(post.account))
      .sort((a,b)=>{
        const score=post=>{
          const engagement=numberValue(post.likes)+2*numberValue(post.comments)+3*numberValue(post.shares);
          const age=Math.max(0,Date.now()-(Number(post.createdAt)||Date.now()));
          return engagement/(1+age/(1000*60*60*24*30));
        };
        return score(b)-score(a);
      });
    const peopleMatches=q?directoryPeople.map(person=>{
      const handle=normalizeSearch(person.handle),name=normalizeSearch(person.displayName||person.handle.replace(/[._]/g," "));
      const wordMatch=name.split(/\s+/).some(word=>word.startsWith(q));
      const quality=handle.startsWith(q)?0:wordMatch?1:(handle.includes(q)||name.includes(q))?2:99;
      return {...person,quality,mutuals:[],followed:!!following[resolveFollowId(person.handle)]};
    }).filter(person=>person.quality<99).sort((a,b)=>a.quality-b.quality||Number(b.followed)-Number(a.followed)):[];
    const placeMatches=q?[...new Set([...RWANDA_PLACES,...allPosts.map(post=>post.location||post.venue).filter(Boolean)])].filter(place=>normalizeSearch(place).includes(q)).slice(0,5):[];
    const productMatches=q?allPosts.filter(post=>["product","hotel","service","education"].includes(post.type)&&normalizeSearch((post.title||"")+" "+(post.account||"")).includes(q)).slice(0,5):[];
    const hashtagMatches=q?[...new Set(allPosts.flatMap(post=>[post.caption||"",post.title||"",post.headline||""].join(" ").match(/#[\p{L}\p{N}_]+/gu)||[]))].filter(tag=>normalizeSearch(tag.slice(1)).includes(q)).slice(0,5):[];
    const navigable=[
      ...peopleMatches.map(person=>({kind:"account",id:person.handle,open:()=>go("/u/"+encodeURIComponent(person.handle))})),
      ...placeMatches.map(place=>({kind:"place",id:place,open:()=>go("/place/"+encodeURIComponent(place))})),
      ...productMatches.map(post=>({kind:"product",id:post.id,open:()=>openSheet("details",{post})})),
      ...hashtagMatches.map(tag=>({kind:"hashtag",id:tag,open:()=>go("/hashtag/"+encodeURIComponent(tag.slice(1)))}))
    ];
    const openPopularPost=post=>{
      const video=String(post.mediaType||"").startsWith("video/")||!!post.videoUrl||(post.mediaItems||[]).length===1&&String(post.mediaItems[0]?.type||"").startsWith("video/");
      if(video){openReelsFromPost(post,0);return;}
      openSheet("details",{post});
    };
    const handleSearchKeyDown=event=>{
      if(event.key==="Escape"){event.preventDefault();setExploreQuery("");setSearchActiveIndex(0);setExploreFocused(false);return;}
      if(!q)return;
      if(event.key==="ArrowDown"){event.preventDefault();setSearchActiveIndex(value=>Math.min(navigable.length-1,Math.max(0,value+1)));return;}
      if(event.key==="ArrowUp"){event.preventDefault();setSearchActiveIndex(value=>Math.max(0,value-1));return;}
      if(event.key==="Enter"){event.preventDefault();navigable[searchActiveIndex]?.open();}
    };
    return <div className="nd-page nd-explore-search-page">
      <div className="nd-explore-search-row">
        {q?<button className="nd-explore-search-back" type="button" aria-label="Back to popular posts" onClick={()=>{setExploreQuery("");setSearchActiveIndex(0);setExploreFocused(false);}}><Icon name="back"/></button>:null}
        <SearchBar value={exploreQuery} onChange={value=>{setExploreQuery(value);setSearchActiveIndex(0);setExploreLimit(24);}} placeholder="Search accounts, places, products and hashtags…" onFocus={()=>setExploreFocused(true)} onKeyDown={handleSearchKeyDown} showClear={!!q} onClear={()=>{setSearchActiveIndex(0);setExploreFocused(true);}}/>
      </div>
      {q?<div className="nd-explore-search-results">
        {peopleMatches.length?<section className="nd-search-result-section"><h2>Accounts</h2>{peopleMatches.slice(0,8).map(person=>{
          const mutualText=person.mutuals.length?person.mutuals.slice(0,2).map(item=>"@"+item).join(", ")+(person.mutuals.length>2?" + "+(person.mutuals.length-2)+" more":""):"";
          return <button key={person.handle} type="button" className={"nd-search-account-result"+(navigable[searchActiveIndex]?.id===person.handle?" is-active":"")} aria-selected={navigable[searchActiveIndex]?.id===person.handle} onClick={()=>go("/u/"+encodeURIComponent(person.handle))}>
            <Avatar initials={person.initials} tone={person.tone} size="lg"/>
            <span className="nd-search-account-copy"><strong>@{person.handle}{person.verified?<Verified/>:null}</strong><small>{person.displayName}{mutualText?" · Followed by "+mutualText:""}</small></span>
          </button>;
        })}</section>:null}
        {placeMatches.length?<section className="nd-search-result-section"><h2>Places</h2>{placeMatches.map(place=><button type="button" key={place} className="nd-search-compact-result" onClick={()=>go("/place/"+encodeURIComponent(place))}><Icon name="info" size={17}/><span>{place}</span></button>)}</section>:null}
        {productMatches.length?<section className="nd-search-result-section"><h2>Products</h2>{productMatches.map(post=><button type="button" key={post.id} className="nd-search-compact-result" onClick={()=>openSheet("details",{post})}><span>{post.title||post.headline}</span><small>{post.price?new Intl.NumberFormat("en-US").format(Number(post.price))+" RWF":post.account}</small></button>)}</section>:null}
        {hashtagMatches.length?<section className="nd-search-result-section"><h2>Hashtags</h2>{hashtagMatches.map(tag=><button type="button" key={tag} className="nd-search-compact-result" onClick={()=>go("/hashtag/"+encodeURIComponent(tag.slice(1)))}><b>{tag}</b></button>)}</section>:null}
        {!navigable.length?<div className="nd-search-no-results">No results for “{exploreQuery.trim()}”.</div>:null}
      </div>:<div className="nd-explore-popular">
        <div className="nd-explore-popular-grid">
          {rankedPosts.slice(0,exploreLimit).map(post=>{
            const video=String(post.mediaType||"").startsWith("video/")||!!post.videoUrl||(post.mediaItems||[]).length===1&&String(post.mediaItems[0]?.type||"").startsWith("video/");
            const multiple=(post.mediaItems||[]).length>1;
            const cover=post.mediaThumb||post.mediaUrl||post.imageUrl||post.mediaItems?.[0]?.thumb||post.mediaItems?.[0]?.url;
            return <button type="button" className="nd-popular-post-tile" key={post.id} onClick={()=>openPopularPost(post)}>
              {cover?<img src={cover} alt={post.title||post.headline||post.account} loading="lazy"/>:<span className="nd-popular-fallback"><b>{post.initials||String(post.account||"N").slice(0,2).toUpperCase()}</b><small>{post.account}</small></span>}
              {video?<span className="nd-popular-video-badge"><Icon name="play" size={15}/></span>:null}
              {multiple?<span className="nd-popular-multiple-badge"><Icon name="image" size={15}/></span>:null}
              <span className="nd-popular-hover-stats"><b><Icon name="heart" size={14}/>{numberValue(post.likes).toLocaleString()}</b><b><Icon name="comment" size={14}/>{numberValue(post.comments).toLocaleString()}</b></span>
            </button>;
          })}
        </div>
        {rankedPosts.length>exploreLimit?<div ref={exploreSentinelRef} className="nd-explore-load-sentinel">Loading more posts…</div>:null}
        {!rankedPosts.length?<Empty title="Nothing to explore yet" text="New public posts will appear here as people share."/>:null}
      </div>}
    </div>;
  }

  function Reels(){
    const activeReel=postsAdded.find(post=>post.format==="reel"&&canSeePost(post)&&(post.mediaUrl||post.videoUrl||post.mediaItems?.length))||null;
    return <div className="nd-page nd-reels-page">
      <header className="nd-reels-top">
        <div className="nd-reels-heading"><h1>Reels</h1><span>Discover · Create · Share</span></div>
        <button type="button" onClick={()=>go("/create/media")} aria-label="Create a reel"><Icon name="plus"/></button>
      </header>
      {activeReel?<section className="nd-reels-layout">
        <div className="nd-reel-stage">
          <div className="nd-reel-media"><Media post={activeReel} mediaItems={mediaItems} videoMuted={homeVideoMuted} onVideoMute={setHomeVideoMuted} onOpenReels={()=>{}}/></div>
          <div className="nd-reel-rail">
            <button type="button" onClick={()=>toggleLike(activeReel.id)} aria-label="Like reel"><Icon name="heart" size={25}/><b>{activeReel.likes||"0"}</b></button>
            <button type="button" onClick={()=>openSheet("comments",{post:activeReel})} aria-label="Comments"><Icon name="comment" size={24}/><b>{activeReel.comments||"0"}</b></button>
            <button type="button" onClick={()=>notify("Reel reposted.")} aria-label="Repost">⟳</button>
            <button type="button" onClick={()=>openShareSheet({type:"post",id:activeReel.id,post:activeReel})} aria-label="Share reel"><Icon name="send" size={24}/></button>
            <button type="button" onClick={()=>savePost(activeReel)} aria-label="Save reel"><Icon name="bookmark" size={24}/><b>Save</b></button>
            <button type="button" className="nd-reel-more" aria-label="More reel options" title="More reel options" onClick={()=>openPostMenu(activeReel)}><Icon name="ellipsis" size={24}/></button>
          </div>
        </div>
        <div className="nd-reel-footer">
          <div className="nd-reel-author"><Avatar initials={activeReel.initials||"N"} tone={activeReel.tone||"forest"}/><strong>{activeReel.account||username}{activeReel.verified?<Verified/>:null}</strong></div>
          {activeReel.caption?<p>{activeReel.caption}</p>:null}
          {activeReel.audio?<a className="nd-reel-audio-label" href={"#/audio/"+encodeURIComponent(activeReel.audio.id||activeReel.audio.mediaRef||"")}><Icon name="audio-lines" size={14}/>{activeReel.audio.title||"Original audio"} · {activeReel.audio.artist||activeReel.account||username}</a>:null}
          {activeReel?.kind==="product"?<button type="button" className="nd-reel-shop" onClick={()=>askPost(activeReel)} aria-label="Shop featured item"><Icon name="cart" size={18}/> Shop featured item</button>:null}
        </div>
      </section>:<Empty title="No Reels yet" text="Create a reel to see it here." action="Create reel" onAction={()=>go("/create/media")}/>}
    </div>;
  }
  function Messages({listOnly=false}={}){
    const showStoryTray=chatStoryVisible;
    const setProgress=value=>{const node=chatStoriesRef.current;if(node)node.style.setProperty("--p",String(Math.max(0,Math.min(1,value))));};
    const expand=()=>{setChatStoriesExpanded(true);setProgress(1);};
    const collapse=()=>{setChatStoriesExpanded(false);setProgress(0);};
    const start=e=>{if(window.matchMedia("(min-width: 1024px)").matches||e.target.closest("input,textarea,select"))return;const t=e.touches?.[0];if(!t)return;const view=e.currentTarget.closest(".nd-app-viewport");chatTouchRef.current={y:t.clientY,x:t.clientX,time:Date.now(),scrollTop:view?.scrollTop||0};};
    const move=e=>{const t=e.touches?.[0],start=chatTouchRef.current;if(!t||!start)return;const dy=t.clientY-start.y;if(Math.abs(dy)<8)return;const view=e.currentTarget.closest(".nd-app-viewport");const top=view?.scrollTop||0;if(dy>0&&!chatStoriesExpanded&&top<=0){e.preventDefault();setProgress(Math.min(1,dy/118));}else if(dy<0&&chatStoriesExpanded){setProgress(Math.max(0,1+dy/118));}};
    const end=e=>{const start=chatTouchRef.current;if(!start)return;const t=e.changedTouches?.[0];const dy=t?t.clientY-start.y:0;const elapsed=Date.now()-start.time;const progress=Math.min(1,Math.max(0,dy/118));if(!chatStoriesExpanded&&dy>0&&(progress>=.4||(dy>32&&elapsed<220)))expand();else if(chatStoriesExpanded&&dy<0)collapse();else setProgress(chatStoriesExpanded?1:0);chatTouchRef.current=null;};
    const chooseChat=c=>{if(window.matchMedia("(min-width: 1024px)").matches){setChat(c);setContextPost(null);setPendingDraftChoice(null);setChatText(threadDrafts[c.id]||"");if(route.startsWith("/chat/")&&route.split("/")[2]?.split("?")[0]!==c.id)go("/chat/"+c.id);}else openChat(c,null);};
    return <div className={"nd-page nd-messages-page"+(chatStoriesExpanded?" is-expanded":"")+(listOnly?" is-list-only":"")} onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
      <div className="nd-messages-layout"><section className="nd-chat-list-pane">
        <header className="nd-chats-head"><div className="nd-chats-title-group"><h1 className="t-appbar">Chats<span>.</span></h1></div><button className="nd-chat-cluster" type="button" onClick={()=>chatStoriesExpanded?collapse():expand()} aria-label={chatStoriesExpanded?"Collapse stories":"Expand stories"}>{STORIES.slice(0,3).map((s,i)=><span key={s.id} className={"nd-chat-cluster-tile tone-"+s.tone+" "+(s.seen?"is-seen":"is-new")} style={{zIndex:3-i}}>{s.initials}</span>)}</button><div className="icon-pill nd-header-icon-pill"><button type="button" className="icon-btn" onClick={()=>setChatSearchOpen(value=>!value)} aria-label={chatSearchOpen?"Close chat search":"Search chats"} aria-expanded={chatSearchOpen} title={chatSearchOpen?"Close search":"Search chats"}><Icon name="search" size={24}/></button><button type="button" className="icon-btn" onClick={()=>openSheet("new-message")} aria-label="New message" title="New message"><Icon name="square-pen" size={24}/></button><button type="button" className="icon-btn" onClick={()=>openSheet("menu")} aria-label="More chat options" title="More"><Icon name="ellipsis-vertical" size={24}/></button></div></header>
        {showStoryTray?<div ref={chatStoriesRef} className="nd-chat-stories-area" style={{"--p":chatStoriesExpanded?1:0}}>
          <div className="nd-chat-stories-row">{homeStories.map((group,i)=><button key={group.id} className="nd-chat-story-tile" onClick={()=>openStoryGroup(group)}><span className={"nd-chat-story-photo tone-"+group.tone+" "+(group.seen?"is-seen":"is-new")}>{group.mediaUrl?<img src={group.mediaUrl} alt=""/>:group.initials}{group.own?<i>+</i>:null}</span><small>{group.own?"My story":group.name}</small></button>)}</div>
        </div>:null}
        {chatSearchOpen?<div className="nd-chat-search"><SearchBar value={search} onChange={setSearch} placeholder="Ask nodemia AI or Search chats…"/></div>:null}
        <div className="nd-scroll-chips">{["All","Unread","Groups","Business"].map(x=><Chip key={x} active={filter===x} onClick={()=>setFilter(x)}>{x}{x==="Business"?" · 1":""}</Chip>)}</div>
        <div className="nd-chat-list">{visibleChats.map(c=><button className={"nd-chat-row"+(chat?.id===c.id?" is-active":"")} key={c.id} onClick={()=>chooseChat(c)}><Avatar initials={c.initials} tone={c.tone} size="chat"/><span><strong>{c.name}</strong><small>{c.preview}</small>{c.kind==="business"?<em className="t-note">AI handled</em>:null}</span><time className="t-meta">{c.time}{c.unread?<i className="t-count">{c.unread}</i>:null}</time></button>)}</div>
      </section>{listOnly?null:<aside className="nd-chat-desktop-thread">{chat?<Thread embedded/>:<div className="nd-chat-empty-state"><Icon name="chat" size={34}/><strong>Select a chat to start messaging</strong><p>Choose a conversation from your inbox or start a new one.</p><Button onClick={()=>openSheet("new-message",{title:"New message"})}>New message</Button></div>}</aside>}</div>
    </div>;
  }

  function Thread({embedded=false}={}){
    const id=route.split("/")[2]?.split("?")[0]||"";
    const activeChat=chatItems.find(x=>x.id===id)||chatItems.find(x=>x.id===chat?.id)||chat||chatItems[0]||{id:"conversation",name:"Conversation",initials:"ND",tone:"forest",kind:"person",messages:[]};
    const initialDraft=chatText;
    const accountId=businessAccountId(activeChat.name);
    function openThreadAttachmentMenu({anchor,input}){
      const choose=kind=>openPicker(kind,files=>{
        addChatAttachments(files);
        window.requestAnimationFrame(()=>input?.focus?.({preventScroll:true}));
      });
      const items=[
        {label:"Camera",icon:"camera",hidden:!supportsCameraCapture(),onSelect:()=>choose("camera")},
        {label:"Photos",icon:"image",onSelect:()=>choose("photos")},
        {label:"Files",icon:"file-up",onSelect:()=>choose("files")},
        {label:"Video",icon:"video",onSelect:()=>choose("video")}
      ];
      const preserveFocus=document.activeElement===input;
      ui.openMenu({anchor,placement:"top-start",items,preserveFocus,returnFocusElement:preserveFocus?input:null});
    }
    function handleAttachmentMenuKeyDown(event){
      if(!popoverMenu?.preserveFocus)return;
      const items=Array.from(document.querySelectorAll('#overlay-root [role="menuitem"]:not([disabled])'));
      if(!items.length)return;
      let next=-1;
      if(event.key==="ArrowDown"||event.key==="Home")next=0;
      else if(event.key==="ArrowUp"||event.key==="End")next=items.length-1;
      else if(event.key==="Escape"||event.key==="Tab"){event.preventDefault();closeMenu();return;}
      if(next>=0){event.preventDefault();items[next]?.focus?.({preventScroll:true});}
    }
    function renderMessageAttachment(attachment,index){
      if((attachment.kind==="image"||attachment.kind==="video")&&attachment.mime!=="image/svg+xml"){
        return <div className={"nd-message-"+(attachment.kind==="image"?"image":"video")} key={attachment.id||index}>
          <ChatAttachmentMedia attachment={attachment}/>
        </div>;
      }
      return <button type="button" className="nd-message-file" key={attachment.id||index} aria-label={"Download "+attachment.name} onClick={()=>downloadChatFile(attachment)}>
        <Icon name="file" size={22}/>
        <span className="nd-message-file-copy"><strong>{attachment.name}</strong><small>{formatAttachmentBytes(attachment.bytes)}</small></span>
        <Icon name="download" size={20}/>
      </button>;
    }
    const threadPanel = <div className="nd-page nd-thread-page">
      <header className="nd-thread-head">
        <button className="nd-thread-back icon-btn icon-btn--soft" onClick={()=>go("/messages")} aria-label="Back to chats"><Icon name="back" size={24}/></button>
        <Avatar initials={activeChat.initials} tone={activeChat.tone}/>
        <div className="nd-thread-identity"><strong className="t-appbar">{activeChat.name}</strong><small>{activeChat.kind==="business"?"Business · AI sales agent":"Active recently"}</small></div>
        <div className="nd-thread-header-actions icon-pill">
          {FLAGS.calls?<button type="button" className="icon-btn" disabled={!canCall||callBusy} title={canCall?"Start voice call":"Calls need a linked Nodemia account"} aria-label="Start voice call" onClick={()=>startNodemiaCall(callRecipientId,"audio")}><Icon name="phone" size={21}/></button>:null}
          {FLAGS.calls?<button type="button" className="icon-btn" disabled={!canCall||callBusy} title={canCall?"Start video call":"Calls need a linked Nodemia account"} aria-label="Start video call" onClick={()=>startNodemiaCall(callRecipientId,"video")}><Icon name="video" size={21}/></button>:null}
          <button type="button" className="icon-btn" onClick={()=>openSheet("new-message")} aria-label="New message" title="New message"><Icon name="square-pen" size={24}/></button>
          <button type="button" className="icon-btn" onClick={()=>openSheet("conversation-details")} aria-label="Conversation details" title="More"><Icon name="ellipsis-vertical" size={24}/></button>
        </div>
      </header>
      <div className="nd-thread-messages" ref={threadMessagesRef} role="log" aria-live="polite" aria-relevant="additions text">
        {(activeChat.messages||[]).map((m,i)=>{
          const a=typeof m==="string"?{from:"them",text:m}:m;
          const messageAttachments=Array.isArray(a.attachments)?a.attachments:[];
          const shownAttachments=messageAttachments.slice(0,4);
          return <div key={a.id||i} className={"nd-message-group nd-message-"+(a.system?"system":a.from==="me"?"out":"in")}>
            <time className="t-meta">{a.time||"TODAY"}</time>
            {a.from!=="me"&&!a.system&&!a.businessMessage?<Avatar initials={activeChat.initials} tone={activeChat.tone} size="xs"/>:null}
            {a.text||a.attachedPost||messageAttachments.length?<div className={"nd-bubble prose nd-bubble-"+(a.from==="me"?"out":"in")}>{a.text?(a.from!=="me"&&["AI takeover","AI sales agent"].includes(a.source)?<RichText source={a.text} className="nd-bubble-rich-text"/>:<span>{a.text}</span>):null}
              {a.attachedPost?<div className="nd-attached-post-in-bubble">
                {isSafeUrl(a.attachedPost.imageUrl,"https:")?<img src={a.attachedPost.imageUrl} alt={a.attachedPost.title||"Attached post"}/>:null}
                <span><strong>{a.attachedPost.title||"Shared post"}</strong><small>{a.attachedPost.account||activeChat.name}</small>{a.attachedPost.price!=null?<b><Money value={a.attachedPost.price}/></b>:null}</span>
              </div>:null}
              {messageAttachments.length>0?(
                <div className={"nd-message-attachments"+(messageAttachments.length>1?" is-grid":"")}>
                  {shownAttachments.map((attachment,index)=>renderMessageAttachment(attachment,index))}
                  {messageAttachments.length>4?<span className="nd-message-more-count">+{messageAttachments.length-4}</span>:null}
                </div>
              ):null}
              {a.from==="me"?<small>✓✓</small>:null}
            </div>:null}
            {a.text&&a.from!=="me"&&["AI takeover","AI sales agent"].includes(a.source)?<AIReplyActions messageId={a.id||activeChat.id+"-"+i} sourceText={a.text} writing={!!(a.isWriting||a.isGenerating)}/>:null}
            {a.businessMessage?<div className="nd-ai-reply-card nd-business-message-card">
              <small>{["AI sales agent","Business","Team"].includes(a.businessMessage.source)?a.businessMessage.source:(a.source||"Business")}</small>
              {renderBusinessMessage(a.businessMessage,{
                products:a.businessMessage.products||getApprovedCatalogue(accountId),
                onReply:text=>sendCustomerMessage(activeChat,text,null),
                onAction:payload=>handleBusinessAction(activeChat,payload),
                onNotify:notify,
                richText:a.businessMessage.source==="AI sales agent"||a.source==="AI sales agent",
                overlayRoot,
                onOverlayOpenChange:registerBusinessOverlay
              })}
              {(["AI sales agent","AI takeover"].includes(a.businessMessage.source||a.source))?<AIReplyActions messageId={a.id||activeChat.id+"-"+i} sourceText={[a.businessMessage.header,a.businessMessage.body,a.businessMessage.footer].filter(Boolean).join("\n\n")} writing={!!(a.businessMessage.isWriting||a.businessMessage.isGenerating)} onRegenerate={((a.businessMessage.source==="AI sales agent"||a.source==="AI sales agent")&&getButtonSets(accountId).some(item=>item.id===a.buttonSetId&&item.createdBy==="ai"))?()=>regenerateBusinessReply(activeChat,a,i,accountId):undefined}/>:null}
              {a.triggerReason?<em>Why this message: {a.triggerReason}</em>:null}
            </div>:null}
          </div>;
        })}
      </div>
      <div className="nd-thread-composer-wrap">
        {pendingDraftChoice?.threadId===activeChat.id?<div className="nd-draft-conflict-banner" role="status">
          <span>You already have an unsent draft. Replace it with the post enquiry?</span>
          <div><button type="button" onClick={replacePreparedDraft}>Replace draft</button><button type="button" onClick={keepExistingDraft}>Keep my draft</button></div>
        </div>:null}
        <div className="nd-thread-attachment-row">
          {contextPost?<div className="nd-attached-post-chip">
            {isSafeUrl(contextPost.imageUrl||contextPost.mediaThumb||contextPost.mediaUrl||"","https:")?<img src={contextPost.imageUrl||contextPost.mediaThumb||contextPost.mediaUrl} alt="Attached post thumbnail"/>:<span className="nd-attached-post-placeholder"><Icon name="image" size={18}/></span>}
            <span><small>POST ATTACHED</small><strong>{contextPost.title||contextPost.headline||"Shared post"}</strong><em>{contextPost.account}{contextPost.price!=null?<> · <Money value={contextPost.price}/></>:null}</em></span>
            <button type="button" aria-label="Remove attached post" title="Remove attached post" onClick={()=>{setContextPost(null);setPendingDraftChoice(null);}}>×</button>
          </div>:null}
          {chatAttachmentLimitError?<small className="nd-chat-attachment-limit-error" role="alert">{chatAttachmentLimitError}</small>:null}
          {chatAttachments.length?<div className="nd-chat-attachment-tray" aria-label="Pending attachments">
            {chatAttachments.map(item=><div className={"nd-chat-attachment-item is-"+item.status} key={item.id}>
              <div className="nd-chat-attachment-thumb">
                {item.kind==="image"&&item.previewUrl?<img src={item.previewUrl} alt={item.name}/>:item.kind==="video"&&item.posterUrl?<><img src={item.posterUrl} alt={item.name}/><small>{formatAttachmentDuration(item.durationSec)}</small></>:<Icon name="file" size={24}/>}
              </div>
              <div className="nd-chat-attachment-info">
                <strong>{item.name}</strong>
                <small>{formatAttachmentBytes(item.bytes)}</small>
                {item.error?<em role="status">{item.error}</em>:null}
                {item.status==="uploading"?<div className="nd-chat-upload-progress" role="progressbar" aria-label={"Uploading "+item.name} aria-valuemin="0" aria-valuemax="100" aria-valuenow={item.progress||0}><span style={{width:(item.progress||0)+"%"}}/></div>:null}
                {item.status==="failed"?<button type="button" className="nd-chat-attachment-retry" aria-label={"Retry "+item.name} onClick={()=>retryChatAttachment(item.id)}>Retry</button>:null}
              </div>
              <button type="button" className="nd-chat-attachment-remove" aria-label={"Remove "+item.name} title={"Remove "+item.name} onClick={()=>removeChatAttachment(item.id)}><Icon name="x" size={18}/></button>
            </div>)}
          </div>:null}
        </div>
        <ChatComposer key={activeChat.id+(contextPost?.id||"")} value={initialDraft} focusAtEnd={!!initialDraft||!!contextPost} canSend={chatAttachments.some(item=>item.status==="ready"||item.status==="failed"||!!item.uploadedMedia)} menuOpen={popoverMenu?.anchor?.getAttribute("aria-label")==="Attach"} onDraftChange={value=>{setChatText(value);setThreadDrafts(rows=>({...rows,[activeChat.id]:value}));}} onAttach={openThreadAttachmentMenu} onMenuKeyDown={handleAttachmentMenuKeyDown} onVoice={()=>notify("Voice message recording is not enabled yet.")} onSubmit={text=>sendChatWithAttachments(activeChat,text,contextPost)}/>
      </div>
    </div>;
    if(embedded)return threadPanel;
    return <div className="nd-thread-with-list"><aside className="nd-thread-desktop-list">{Messages({listOnly:true})}</aside>{threadPanel}</div>;
  }

  function Profile({publicProfile=false,publicHandle=""}) {
    const own=!publicProfile;
    const profileHandle=own?username:String(publicHandle||"").replace(/^@/,"").toLowerCase();
    const [publicProfileData,setPublicProfileData]=useState(null);
    useEffect(()=>{setProfileTab("Posts");},[profileHandle]);
    const [publicProfileLoading,setPublicProfileLoading]=useState(publicProfile);
    useEffect(()=>{
      if(!publicProfile){setPublicProfileLoading(false);return;}
      let active=true;
      const controller=new AbortController();
      (async()=>{
        try{
          const {data,error}=await supabase?.auth?.getSession?.()||{};
          const token=data?.session?.access_token;
          if(error||!token)throw new Error("Profile unavailable.");
          const response=await fetch("/api/profiles/"+encodeURIComponent(profileHandle),{
            method:"GET",
            signal:controller.signal,
            headers:{Authorization:"Bearer "+token,Accept:"application/json"}
          });
          const payload=await response.json().catch(()=>({}));
          if(!response.ok)throw new Error("Profile unavailable.");
          if(active)setPublicProfileData(payload.profile||null);
        }catch(error){
          if(active&&!controller.signal.aborted)setPublicProfileData(null);
        }finally{
          if(active)setPublicProfileLoading(false);
        }
      })();
      return()=>{active=false;controller.abort();};
    },[publicProfile,profileHandle,user?.id,supabase]);
    const name=own?(profileName||profileHandle):(publicProfileData?.displayName||profileHandle);
    const photo=own?profilePhoto:(publicProfileData?.avatarUrl||"");
    const profileInitials=own?initials:String(name||profileHandle||"N").split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
    const bio=own?profileBio:(publicProfileData?.bio||"");
    const location=own?String(user?.user_metadata?.location||""):(publicProfileData?.location||"");
    const website=own?domainName:(publicProfileData?.website||"");
    const ownPosts=allPosts.filter(post=>isOwnPost(post));
    const visiblePosts=own?ownPosts:(Array.isArray(publicProfileData?.posts)?publicProfileData.posts:[]);
    const savedProfilePosts=own?allPosts.filter(post=>!!saved[post.id]):[];
    const taggedProfilePosts=own?allPosts.filter(post=>canSeePost(post)&&(post.tags||[]).some(tag=>normalizeSearch(tag.handle||tag.id||tag)===normalizeSearch(username))):[];
    const profileRows=profileTab==="Saved"?savedProfilePosts:
      profileTab==="Reels"?visiblePosts.filter(post=>post.type==="reel"||post.format==="reel"||String(post.mediaType||"").startsWith("video/")||!!post.videoUrl):
      profileTab==="Products"?[]:visiblePosts;
    const boards=own?moodBoards:(Array.isArray(publicProfileData?.moodBoards)?publicProfileData.moodBoards:[]);
    const highlights=own?[{id:"work",name:"Work",icon:"✦"},{id:"music",name:"Music",icon:"♫"}]:(Array.isArray(publicProfileData?.highlights)?publicProfileData.highlights:[]);
    const products=own?productItems.filter(item=>item.status==="Published"):(Array.isArray(publicProfileData?.products)?publicProfileData.products:[]);
    const follows=own?Object.values(following).filter(Boolean).length:Number(publicProfileData?.following)||0;
    const followers=own?followerHandles.length:Number(publicProfileData?.followers)||0;
    const sayHi=()=>openChat({id:publicProfileData?.id||profileHandle,name,handle:profileHandle,initials:profileInitials,tone:"forest",kind:"person",preview:"Start a conversation",time:"Now",unread:0,messages:[]});
    const openProfileGridPost=post=>(String(post.mediaType||"").startsWith("video/")||post.videoUrl)?openReelsFromPost(post,0):openSheet("details",{post});
    if(publicProfile&&publicProfileLoading)return <div className="nr-profile-page"><div className="nr-profile-empty">Loading profile…</div></div>;
    if(publicProfile&&!publicProfileData)return <div className="nr-profile-page"><div className="nr-profile-empty">This account is not available.</div></div>;
    return <ReferenceExperience
      route={routePath}
      onNavigate={go}
      onOpenAI={openAssistant}
      onNotify={notify}
      onOpenSheet={ui.openSheet}
      onOpenDialog={ui.openDialog}
      onOpenMenu={ui.openMenu}
      onOpenShare={openShareSheet}
      profileName={name}
      profileBio={bio}
      profileHandle={profileHandle}
      profilePhoto={photo}
      profileWebsite={website}
      publicProfile={publicProfile}
      publicProfileData={publicProfileData}
      profileProducts={products}
      onSayHi={sayHi}
      onOpenProduct={product=>askPost({id:"profile-product-"+product.id,type:"product",category:"Local business",account:name,initials:profileInitials,tone:"forest",title:product.title,description:product.description,price:product.price,stock:product.stock,imageUrl:product.imageUrl||""})}
      following={following}
      onToggleFollow={onFollow}
      moodBoards={boards}
      moodBoardMedia={moodBoardMedia}
      mediaItems={mediaItems}
      posts={visiblePosts}
      profilePostCount={visiblePosts.length}
      profileFollowerCount={own?followerHandles.length:Number(publicProfileData?.followers)||0}
      profileFollowingCount={own?Object.values(following).filter(Boolean).length:Number(publicProfileData?.following)||0}
      savedPostItems={own?savedProfilePosts:[]}
      taggedPostItems={own?taggedProfilePosts:[]}
      onOpenSavedPost={openProfileGridPost}
      onOpenTaggedPost={openProfileGridPost}
      studioLinkLabel={own?"Business Studio":""}
    />;
  }

  async function regenerateBusinessReply(activeChat,message,messageIndex,accountId){
    const sourceSet=getButtonSets(accountId).find(item=>item.id===message.buttonSetId);
    if(!sourceSet||sourceSet.createdBy!=="ai"){notify("This AI reply has no saved AI button-set source to regenerate.");return;}
    const keywords=sourceSet.trigger?.keywords||[];
    const labels=(sourceSet.message?.buttons||[]).map(item=>item.label).filter(Boolean);
    if(!keywords.length||!labels.length){notify("This AI reply cannot be regenerated because its original prompt is incomplete.");return;}
    const prompt="When someone says "+keywords.join(", ")+", show "+labels.join(", ")+ ".";
    const generated=await aiProvider.draftButtonSet(prompt,{accountId,accountType,businessType:sourceSet.businessType||"Retail / products",catalogue:getApprovedCatalogue(accountId)});
    if(!generated?.set?.message)throw new Error("The AI provider returned no replacement message.");
    const nextMessage=resolveBusinessMessage(generated.set.message,null,activeChat.name);
    nextMessage.source="AI sales agent";
    nextMessage.triggerReason=message.triggerReason||sourceSet.trigger?.keywords?.join(", ")||"";
    setChatItems(rows=>rows.map(row=>{
      if(row.id!==activeChat.id)return row;
      const messages=[...(row.messages||[])];
      if(!messages[messageIndex]?.businessMessage)return row;
      messages[messageIndex]={...messages[messageIndex],businessMessage:nextMessage,source:"AI sales agent"};
      return {...row,messages,preview:nextMessage.body||"AI reply regenerated",time:"Now"};
    }));
    setChat(current=>current?.id===activeChat.id?{...current,messages:(current.messages||[]).map((item,index)=>index===messageIndex?{...item,businessMessage:nextMessage,source:"AI sales agent"}:item)}:current);
    notify("AI sales-agent reply regenerated.");
  }
  function markNotificationRead(id){
    const readAt=Date.now();
    setUnread(rows=>rows.filter(value=>value!==id));
    setNotificationRows(rows=>{const existing=rows.find(item=>item.id===id);const source=existing||NOTIFICATIONS.find(item=>item.id===id);if(!source)return rows;return [...rows.filter(item=>item.id!==id),{...source,unread:false,readAt}].sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));});
  }
  function Notifications(){
    const all=[...notificationRows,...NOTIFICATIONS].sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
    const list=all.filter(item=>notificationTab==="All"||(notificationTab==="Follows"&&item.kind==="follow")||(notificationTab==="Comments"&&(item.kind==="comment"||item.kind==="tagged"))||(notificationTab==="Orders"&&(item.kind==="order"||item.kind==="booking")));
    const today=list.filter(item=>item.group==="Today"||(item.createdAt&&Date.now()-Number(item.createdAt)<86400000));
    const older=list.filter(item=>!today.includes(item));
    const renderNotification=item=><div className="nd-notification-row" key={item.id} role="button" tabIndex={0} onClick={()=>markNotificationRead(item.id)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();markNotificationRead(item.id);}}}>
      <span aria-hidden="true"><Icon name={item.kind==="follow"?"user":item.kind==="order"?"shopping-bag":item.kind==="security"?"lock":item.kind==="ai"?"sparkles":"heart"} size={20}/></span>
      <div><b>{item.title}</b><p>{item.detail}</p><small>{item.time||(item.createdAt?new Date(item.createdAt).toLocaleString():"Recently")}</small>
        {item.kind==="security"?<div className="nd-inline-actions"><Button onClick={event=>{event.stopPropagation();openSheet("approval",{title:"Permission request",risk:"Private scopes require your explicit approval."});}}>Approve</Button><Button variant="outline" onClick={event=>{event.stopPropagation();notify("Permission denied.");}}>Deny</Button></div>:null}
      </div>{unread.includes(item.id)?<i className="nd-unread-dot"/>:null}
    </div>;
    return <div className="nd-page nd-notifications-page">
      <Header title="Notifications" subtitle="Follows, comments and orders." onMenu={()=>openSheet("menu")} onNew={()=>openSheet("new-message")} onMore={()=>openSheet("menu")}/>
      <div className="nd-tabs">{["All","Follows","Comments","Orders"].map(value=><button key={value} className={notificationTab===value?"is-active":""} onClick={()=>setNotificationTab(value)}>{value}</button>)}</div>
      {today.length?<section><Title title="Today"/>{today.map(renderNotification)}</section>:null}
      {older.length?<section><Title title="Earlier"/>{older.map(renderNotification)}</section>:null}
      {!list.length?<Empty title="You’re all caught up" text="New follows, comments and order updates will appear here." action="Explore" onAction={()=>go("/explore")}/>:null}
      <Button variant="outline" className="nd-full" onClick={()=>{setUnread([]);setNotificationRows(rows=>rows.map(item=>({...item,unread:false,readAt:Date.now()})));notify("All notifications marked read.");}}>Mark all as read</Button>
    </div>;
  }


  function CallOverlay(){
    if(!FLAGS.calls)return null;
    if(activeCall){
      const video=activeCall.call_type==="video",name=activeCall.otherUsername||"Nodemia user";
      return <div className="nd-call-layer" role="dialog" aria-modal="true" aria-labelledby="nd-call-title">
        <div className="nd-call-stage">
          <header className="nd-call-topbar"><span className="nd-call-live-indicator"/><span>{video?"Video call":"Voice call"}</span><button type="button" aria-label="End call" title="End call" onClick={endNodemiaCall}><Icon name="phone-off" size={20}/></button></header>
          <div className="nd-call-participant">
            {video?(remoteCallStream?<video ref={callRemoteVideoRef} autoPlay playsInline muted={!callSpeakerEnabled} aria-label="Remote video"/>:null):(remoteCallStream?<audio ref={callRemoteAudioRef} autoPlay muted={!callSpeakerEnabled} aria-label="Remote caller audio"/>:null)}
            {video&&localCallStream?<video ref={callLocalVideoRef} autoPlay playsInline muted className="nd-call-local-video" aria-label="Your camera preview"/>:null}
            {(!video||!remoteCallStream)?<div className="nd-call-avatar" aria-hidden="true">{name.slice(0,1).toUpperCase()}</div>:null}
            <h1 id="nd-call-title">{name}</h1><p>{activeCall.status==="accepted"?callDurationLabel(callElapsed):"Calling…"}</p>
            {callBusy?<small>Connecting…</small>:null}{callError?<p className="nd-call-error" role="alert">{callError}</p>:null}
          </div>
          <div className="nd-call-controls">
            <button type="button" aria-label={callMuted?"Unmute microphone":"Mute microphone"} aria-pressed={callMuted} onClick={toggleCallMicrophone}><Icon name={callMuted?"mic-off":"mic"} size={22}/><span>{callMuted?"Unmute":"Mute"}</span></button>
            {video?<button type="button" aria-label={callCameraEnabled?"Turn camera off":"Turn camera on"} aria-pressed={!callCameraEnabled} onClick={toggleCallCamera}><Icon name={callCameraEnabled?"video":"video-off"} size={22}/><span>Camera</span></button>:null}
            <button type="button" aria-label={callSpeakerEnabled?"Mute call audio":"Unmute call audio"} aria-pressed={!callSpeakerEnabled} onClick={toggleCallSpeaker}><Icon name={callSpeakerEnabled?"volume-2":"volume-x"} size={22}/><span>Speaker</span></button>
            <button type="button" className="nd-call-end" aria-label="End call" onClick={endNodemiaCall}><Icon name="phone-off" size={22}/><span>End</span></button>
          </div>
        </div>
      </div>;
    }
    if(incomingCall)return <div className="nd-call-incoming-backdrop" role="presentation">
      <section className="nd-call-incoming" role="alertdialog" aria-modal="true" aria-labelledby="nd-call-incoming-title">
        <div className="nd-call-avatar" aria-hidden="true">N</div><p>Incoming {incomingCall.call_type==="video"?"video":"voice"} call</p>
        <h2 id="nd-call-incoming-title">{incomingCall.otherUsername||"Nodemia user"}</h2>
        {callError?<p className="nd-call-error" role="alert">{callError}</p>:null}
        <div className="nd-call-incoming-actions"><button type="button" disabled={callBusy} onClick={acceptNodemiaCall}><Icon name="phone" size={20}/>Accept</button><button type="button" className="nd-call-end" disabled={callBusy} onClick={declineNodemiaCall}><Icon name="phone-off" size={20}/>Decline</button></div>
      </section>
    </div>;
    return null;
  }

  function AssistantPage(){
    return <div className="nd-page nd-assistant-page">
      <header className="nd-assistant-page-header"><button type="button" className="nd-assistant-page-mark icon-btn icon-btn--soft" aria-label="Open menu" onClick={()=>openSheet("menu")}><Icon name="align-left" size={24}/></button><div><h1 className="t-appbar">nodemia AI</h1><p>Your assistant conversation</p></div><div className="icon-pill nd-header-icon-pill"><button type="button" className="icon-btn" aria-label="New chat" title="New chat" onClick={()=>{setAssistantMessages([]);setAssistantConversationId("");try{window.localStorage.removeItem("nodemia.ai.active."+user.id);}catch(error){}}} disabled={assistantBusy}><Icon name="square-pen" size={24}/></button><button type="button" className="icon-btn" aria-label="More AI options" title="More" onClick={()=>openSheet("menu")}><Icon name="ellipsis-vertical" size={24}/></button></div><button type="button" className="nd-assistant-minimize" aria-label="Minimize assistant" onClick={minimizeAssistant}><span aria-hidden="true">−</span>Minimize</button></header>
      <div className="nd-assistant-page-conversation" role="log" aria-live="polite" aria-relevant="additions text">
        {!assistantMessages.length?<div className="nd-assistant-page-empty"><span>✦</span><h2>What would you like to work on?</h2><p>Start a conversation with nodemia AI.</p></div>:assistantMessages.map(message=>{const isAI=message.role==="assistant"||message.from==="assistant"||message.isAI===true;return <article className={"nd-assistant-page-message "+(isAI?"is-assistant":"is-user")} key={message.id}><small>{isAI?"nodemia AI":"You"}</small><p className={isAI?"nd-assistant-plain-text"+(message.isError?" nd-assistant-error-text":""):"nd-assistant-user-text"}>{message.text}</p>{message.proposal?<div className="nd-assistant-page-proposal"><b>Proposal · review required</b><p>{message.proposal.title||message.proposal.displayName||message.proposal.caption||"Suggested settings are ready for review."}</p><button type="button" onClick={()=>openSheet("approval",{title:"Review AI proposal",action:"ai-proposal",proposal:message.proposal,before:"No changes have been applied.",after:message.proposal.caption||message.proposal.bio||message.proposal.title||message.proposal.displayName||"Review the proposed settings.",risk:"Nothing is saved or published until you approve. Publishing remains a manual action."})}>Review proposal</button></div>:null}{message.isError&&message.retryPrompt?<button type="button" className="nd-assistant-page-retry" onClick={()=>void submitAssistant(message.retryPrompt,message.retryId)} disabled={assistantBusy}>Retry</button>:null}{isAI&&!message.isError?<AIReplyActions messageId={message.id} sourceText={message.text}/>:null}</article>;})}
      </div>
      <p className="nd-assistant-page-notice t-note">AI replies may be inaccurate. Review drafts before sharing. Nodemia AI cannot publish or change account data.</p>
      {assistantBusy?<div className="nd-assistant-thinking" role="status" aria-live="polite"><span>Nodemia AI is thinking</span><i/><i/><i/></div>:null}
      {assistantMenu?<div className="nd-assistant-page-menu">{[["Attach photo",()=>document.getElementById("nd-ai-page-photo")?.click()],["Feed preferences",()=>go("/ai")],["Customize my profile",()=>go("/customize")],["Draft a post",()=>go("/create/details")]].map(([label,action])=><button type="button" key={label} onClick={()=>{setAssistantMenu(false);action();}}>{label}</button>)}</div>:null}
      <AssistantComposer onSubmit={submitAssistant} onMenu={()=>setAssistantMenu(value=>!value)} busy={assistantBusy}/><input id="nd-ai-page-photo" hidden type="file" accept="image/*"/>
    </div>;
  }

  function Ai(){return <div className="nd-page"><Header title="nodemia AI" subtitle="Your feed and profile, under your control." onMenu={()=>openSheet("menu")} onNew={()=>setAiPrompt("")} onMore={()=>openSheet("menu")}/><div className="nd-ai-greeting"><span>✦</span><h2>Hey {profileName.split(" ")[0]||"there"}.</h2><p>What would you like to shape today?</p></div><form className="nd-ai-ask" onSubmit={e=>{e.preventDefault();if(aiPrompt.trim())openSheet("approval",{title:"AI proposal",action:"feed",before:"Current feed mix",after:aiPrompt,risk:"This changes your mock feed preference only."});}}><AIInput value={aiPrompt} onChange={setAiPrompt}/><button type="button" aria-label="Dictate AI prompt" onClick={()=>notify("Voice input is available in the AI assistant composer.")}><Icon name="mic"/></button><button type="submit" aria-label="Submit AI prompt"><Icon name="arrow-up"/></button></form><div className="nd-suggestion-chips">{["Show only football","Music this week","Local businesses near me","Customize my profile","Draft a post","Why this post?"].map(x=><Chip key={x} onClick={()=>setAiPrompt(x)}>{x}</Chip>)}</div><Title title="Saved feeds" action="+ New" onAction={()=>openSheet("new-feed")}/>{feedModes.map((x,i)=><div className="nd-feed-row" key={x}><button onClick={()=>{setActiveFeed(x);go("/home");}}>{activeFeed===x?"●":"○"}</button><b>{x}</b><Toggle checked={i!==3} onChange={()=>notify("Feed toggled locally.")}/><button onClick={()=>setAiPrompt("Edit "+x)}>Edit</button><button onClick={()=>setFeedModes(v=>v.filter(y=>y!==x))}>×</button></div>)}<Title title="Feed tuner"/><Callout>Excluded topics</Callout><div className="nd-choice-chips">{aiExcluded.map(x=><Chip key={x} onClick={()=>setAiExcluded(v=>v.filter(y=>y!==x))}>{x} ×</Chip>)}<Chip onClick={()=>setAiExcluded(v=>[...v,"Celebrity news"])}>+ Add</Chip></div><div className="nd-range-label"><span>Following</span><b>{discovery}% Discovery</b></div><input className="nd-range" type="range" min="0" max="100" value={discovery} onChange={e=>setDiscovery(Number(e.target.value))}/><div className="nd-choice-chips">{["Reels","Photos","Text","Products"].map(x=><Chip key={x} active={aiFormats.includes(x)} onClick={()=>setAiFormats(v=>v.includes(x)?v.filter(y=>y!==x):[...v,x])}>{x}</Chip>)}</div><Card><b>AI proposal</b><p>Your feed is currently balanced toward followed accounts with additional discovery.</p><div className="nd-inline-actions"><Button onClick={()=>{go("/home");notify("Feed settings applied in mock mode.")}}>Apply</Button><Button variant="outline" onClick={()=>setDiscovery(70)}>Adjust</Button><Button variant="ghost" onClick={()=>setDiscovery(50)}>Undo</Button></div></Card></div>;}

  function Create(){
    if(route==="/create"){go("/create/media");return null;}
    const config=POST_TYPES[createType]||POST_TYPES.ordinary;
    const contacts=getContacts(chatItems,{id:user?.id,handle:username,username,name:profileName,fullName:user?.user_metadata?.full_name});
    const taggedIds=new Set(createTags.map(item=>item.handle||item.id));
    const songService=detectSongService(createSong.url);
    const selected=createShareDestinations;
    const previewMedia=selectedMedia.map(id=>mediaItems.find(item=>item.id===id)).filter(Boolean);
    if(!previewMedia.length&&editingPostMedia)previewMedia.push(editingPostMedia);
    const productPreviewBelow=createType==="product"&&(createProductDisplayPlacement==="details-below"||previewMedia.length===0);
    const setOption=(key,value)=>setCreateOptions(current=>({...current,[key]:value}));
    const errorFor=key=>createErrors[key]?<small className="nd-field-error" role="alert">{createErrors[key]}</small>:null;
    if(createDraft.format==="story"){
      const saveStoryDraft=()=>{
        const draft={id:editingDraftId||createDraft.id,type:"ordinary",format:"story",items:createDraft.items||[],mediaIds:selectedMedia,details:{kind:"ordinary",audience:createAudience,allowReplies:createOptions.commentsOn!==false},updatedAt:Date.now()};
        setPostDrafts(rows=>[draft,...rows.filter(item=>item.id!==draft.id)]);
        setEditingDraftId(draft.id);
        setCreateDraft(current=>({...current,details:draft.details,step:"details",updatedAt:Date.now()}));
        notify("Draft saved.");
      };
      return <div className="nd-page nd-create-details-page nd-story-create-details" data-create-format={createDraft.format}>
        <Header title="New story" subtitle="" onBack={()=>changeCreateFlowStep("edit")}/>
        <section className="nd-story-details-options">
          <div className="nd-setting-row"><div><b>Audience</b><small>Who can see this story?</small></div><div className="nd-story-audience-options">{["Everyone","Close friends"].map(value=><button type="button" key={value} className={createAudience===value?"is-active":""} aria-pressed={createAudience===value} onClick={()=>setCreateAudience(value)}>{value}</button>)}</div></div>
          <div className="nd-setting-row"><div><b>Allow replies</b><small>Let people reply to your story.</small></div><Toggle checked={createOptions.commentsOn!==false} onChange={value=>setCreateOptions(current=>({...current,commentsOn:value}))}/></div>
        </section>
        <div className="nd-story-details-actions"><Button variant="outline" onClick={saveStoryDraft}>Save draft</Button><Button disabled={createSaveBusy} onClick={()=>void publishMock()}>{createSaveBusy?"Saving…":"Add to story"}</Button></div>
      </div>;
    }
    const closeCreate=()=>{
      const dirty=!!(selectedMedia.length||(createDraft.items||[]).length||createCaption||createTitle||createSong.url||createPoll.question||createPrompt);
      if(!dirty){go("/home");return;}
      openSheet("ui-dialog",{title:"Discard post?",message:"You have unsaved changes. Keep editing or discard this post.",actions:[{label:"Keep editing",variant:"outline"},{label:"Discard",variant:"danger",onClick:()=>{setSelectedMedia([]);setCreateCaption("");setCreateTitle("");setCreateErrors({});setEditingDraftId("");setCreateDraft(createEmptyDraft());clearCreateDraft(storageAccountId).catch(()=>{});go("/home");}}]});
    };
    const toggleTagged=contact=>{
      const key=contact.handle||contact.id;
      setCreateTags(rows=>rows.some(item=>(item.handle||item.id)===key)?rows.filter(item=>(item.handle||item.id)!==key):rows.length>=20?rows:[...rows,contact]);
    };
    const openTagPicker=()=>openSheet("custom",{title:"Tag people",render:()=> <div className="nd-tag-picker">
      <SearchBar value={tagSearch} onChange={setTagSearch} placeholder="Search your contacts…"/>
      <div className="nd-tag-selected">{createTags.map(item=><button type="button" key={item.handle||item.id} onClick={()=>toggleTagged(item)}>@{item.handle||item.name} ×</button>)}</div>
      <p>{createTags.length}/20 tagged</p>
      <div className="nd-tag-results">{contacts.filter(item=>!tagSearch||((item.name+" "+item.handle).toLowerCase().includes(tagSearch.toLowerCase()))).slice(0,40).map(item=><button type="button" key={item.id} onClick={()=>toggleTagged(item)}><Avatar initials={item.initials} tone={item.tone} size="xs"/><span><b>@{item.handle}</b><small>{item.name}</small></span>{taggedIds.has(item.handle||item.id)?<Icon name="check" size={17}/>:null}</button>)}</div>
      <Button className="nd-full" onClick={()=>setSheet(null)}>Done</Button>
    </div>});
    const openShareDestinations=()=>openSheet("custom",{title:"Also share on…",render:()=> <div className="nd-share-destinations">
      <p>Choose destinations available from this browser. Nodemia will not connect external accounts.</p>
      <label><input type="checkbox" checked={selected.includes("whatsapp")} onChange={event=>setCreateShareDestinations(rows=>event.target.checked?[...rows.filter(x=>x!=="whatsapp"),"whatsapp"]:rows.filter(x=>x!=="whatsapp"))}/> WhatsApp</label>
      {typeof navigator!=="undefined"&&!!navigator.share?<label><input type="checkbox" checked={selected.includes("native")} onChange={event=>setCreateShareDestinations(rows=>event.target.checked?[...rows.filter(x=>x!=="native"),"native"]:rows.filter(x=>x!=="native"))}/> Share to…</label>:null}
      <label><input type="checkbox" checked={selected.includes("copy")} onChange={event=>setCreateShareDestinations(rows=>event.target.checked?[...rows.filter(x=>x!=="copy"),"copy"]:rows.filter(x=>x!=="copy"))}/> Copy link</label>
      <Button className="nd-full" onClick={()=>setSheet(null)}>Done</Button>
    </div>});
    const openMoreOptions=()=>openSheet("custom",{title:"More options",render:()=> <div className="nd-post-option-editor">
      <div className="nd-setting-row"><b>Hide like count</b><Toggle checked={createOptions.hideLikes} onChange={value=>setOption("hideLikes",value)}/></div>
      <div className="nd-setting-row"><b>Allow comments</b><Toggle checked={createOptions.commentsOn} onChange={value=>setOption("commentsOn",value)}/></div>
      <div className="nd-setting-row"><b>Allow downloads</b><Toggle checked={createOptions.allowDownloads} onChange={value=>setOption("allowDownloads",value)}/></div>
      <div className="nd-setting-row"><b>Pin to profile</b><Toggle checked={createOptions.pin} onChange={value=>setOption("pin",value)}/></div>
      <label className="nd-field"><span>Schedule date and time</span><input type="datetime-local" value={createOptions.scheduleAt} onChange={event=>setOption("scheduleAt",event.target.value)}/></label>
      <Title title="Alt text for each media item"/>
      {selectedMedia.map((id,index)=>{const item=mediaItems.find(media=>media.id===id);return <label className="nd-field" key={id}><span>{item?.name||"Media "+(index+1)}</span><input value={createOptions.altText[index]||""} maxLength={180} onChange={event=>setOption("altText",createOptions.altText.map((value,i)=>i===index?event.target.value:value).concat(index>=createOptions.altText.length?[event.target.value]:[]))}/></label>;})}
      <Button className="nd-full" onClick={()=>{setPostOptionsStore(rows=>({...rows,[editingDraftId||"composer"]:createOptions}));setSheet(null);}}>Save options</Button>
    </div>});
    const updatePollOption=(index,value)=>setCreatePoll(current=>({...current,options:current.options.map((item,i)=>i===index?cleanPostText(value,40):item)}));
    const saveDraft=()=>{
      const draft={id:editingDraftId||createDraft.id,type:createType,format:createDraft.format||"post",items:createDraft.items||[],details:{kind:createType,caption:createCaption,title:createTitle,location:createLocation,price:createPrice,stock:createStock,audience:createAudience,aiLabel:createAiLabel},productDisplayPlacement:createProductDisplayPlacement,caption:createCaption,title:createTitle,location:createLocation,price:createPrice,stock:createStock,mediaIds:selectedMedia,song:createSong,tags:createTags,poll:createPoll,prompt:createPrompt,variants:createVariants,amenities:createAmenities,eventDate:createEventDate,ticketPrice:createTicketPrice,artist:createArtist,startingPrice:createStartingPrice,aiAssisted:createAiLabel,audience:createAudience,options:createOptions,updatedAt:Date.now()};
      setPostDrafts(rows=>[draft,...rows.filter(item=>item.id!==draft.id)]);
      setEditingDraftId(draft.id);
      notify("Draft saved.");
    };
    const shareDestinationsNow=(post)=>{
      const url=buildShareLink(post.isReel?"reel":"post",post.id);
      const text=post.title||post.caption||"A post on Nodemia";
      openSheet("custom",{title:"Share now",render:()=> <div className="nd-share-now-list">
        {selected.includes("whatsapp")?<button type="button" onClick={()=>window.open("https://wa.me/?text="+encodeURIComponent(text+" "+url),"_blank","noopener,noreferrer")}>Share on WhatsApp</button>:null}
        {selected.includes("native")&&typeof navigator!=="undefined"&&navigator.share?<button type="button" onClick={()=>navigator.share({title:text,text:post.caption||"",url}).catch(()=>{})}>Share to…</button>:null}
        {selected.includes("copy")?<button type="button" onClick={()=>navigator.clipboard?.writeText(url).then(()=>notify("Link copied."))}>Copy link</button>:null}
        <Button className="nd-full" onClick={()=>setSheet(null)}>Done</Button>
      </div>});
    };
    if(FLAGS.createFlow&&["/create/media","/create/format","/create/edit"].includes(route))return <CreateStudioSteps step={route==="/create/media"?"select":route==="/create/format"?"format":"edit"} draft={createDraft} onDraftChange={setCreateDraft} selectedMedia={selectedMedia} onSelectedChange={setSelectedMedia} mediaItems={mediaItems} onImportFiles={files=>{void importMediaFiles(files);}} mediaFileErrors={mediaFileErrors} onRetryUpload={retryMediaUpload} onSaveDraft={saveDraft} onClose={closeCreate} onBack={changeCreateFlowStep} onNext={changeCreateFlowStep} onFormatChange={()=>{}} mediaAlbum={mediaAlbum} setMediaAlbum={setMediaAlbum} multiSelect={multiSelect} setMultiSelect={setMultiSelect} ownerId={storageAccountId} flags={FLAGS} onUploadAudio={uploadAudioFromCreate} onReportAudio={reportAudioAsset} audioSources={audioOriginalSources}/>;
    if(route==="/create/media")return <div className="nd-media-picker"><header><button type="button" aria-label="Close media picker" onClick={closeCreate}><Icon name="close"/></button><b>{storyAddMode?"Add story":"Create new post"}</b><button type="button" onClick={()=>go("/create/details")} disabled={!selectedMedia.length||selectedMedia.some(id=>{const item=mediaItems.find(media=>media.id===id);return !item||!["ready","uploaded"].includes(item.status);})}>Next ({selectedMedia.length})</button></header>
      <div className="nd-picker-preview">{mediaItems.find(x=>selectedMedia.includes(x.id))?<img src={mediaItems.find(x=>selectedMedia.includes(x.id)).thumb} style={{objectFit:cropFill?"cover":"contain"}} alt="Selected media preview"/>:<div className="nd-picker-empty"><b>Drag photos and videos here</b><button type="button" onClick={()=>document.getElementById("nd-gallery-picker")?.click()}>Select from computer</button></div>}<button type="button" aria-label="Toggle fit and fill" onClick={()=>setCropFill(v=>!v)}>⛶</button></div>
      <div className="nd-picker-toolbar"><button type="button" onClick={()=>openSheet("media-albums")}>{mediaAlbum} ⌄</button><button type="button" onClick={()=>setMultiSelect(v=>!v)}>{multiSelect?"Done":"Select"}</button></div>
      {mediaFileErrors.length?<div className="nd-picker-file-errors" role="status">{mediaFileErrors.map(item=><div key={item.id}>{item.name?<strong>{item.name}</strong>:null}<span>{item.message}</span>{item.mediaId?<button type="button" onClick={()=>retryMediaUpload(item.mediaId)}>Retry upload</button>:null}</div>)}</div>:null}
      <input id="nd-gallery-picker" hidden type="file" accept="image/*,video/*" multiple onChange={importMedia}/><input id="nd-camera-picker" hidden type="file" accept="image/*" capture="environment" onChange={importMedia}/>
      <div className="nd-picker-grid"><button type="button" onClick={()=>document.getElementById("nd-camera-picker")?.click()}><Icon name="image"/><small>Camera</small></button>{mediaItems.filter(x=>mediaAlbum==="Recents"||(mediaAlbum==="Photos"&&x.type.startsWith("image/"))||(mediaAlbum==="Videos"&&x.type.startsWith("video/"))).map(x=><button type="button" key={x.id} className={selectedMedia.includes(x.id)?"is-selected":""} onClick={()=>setSelectedMedia(v=>multiSelect?(v.includes(x.id)?v.filter(y=>y!==x.id):v.length<LIMITS.itemsPerPost?[...v,x.id]:v):[x.id])}><img src={x.thumb} alt={x.name||"Media item"}/>{x.duration>0?<small>{Math.floor(x.duration/60)}:{String(Math.floor(x.duration%60)).padStart(2,"0")}</small>:null}{selectedMedia.includes(x.id)?<b>{selectedMedia.indexOf(x.id)+1}</b>:null}</button>)}</div>
      <div className="nd-picker-modes">{["POST","STORY","REEL"].map(x=><button type="button" key={x} className={createType.toUpperCase()===(x==="POST"?"ORDINARY":x)?"is-active":""} onClick={()=>setCreateType(x==="POST"?"ordinary":x.toLowerCase())}>{x}</button>)}</div>{errorFor("media")}
    </div>;
    return <div className="nd-page nd-create-details-page" data-create-format={createDraft.format}>
      <Header title={createDraft.format==="story"?"New story":createDraft.format==="reel"?"New reel":"New post"} subtitle="Prepare your post before sharing." onBack={createDraft.dialogMode?()=>changeCreateFlowStep("edit"):sheet?.kind==="create-details"?()=>setSheet({kind:"create"}):closeCreate}/>
      <div className="nd-create-type-chips"><strong>What is this?</strong>{Object.entries(POST_TYPES).filter(([type])=>type!=="story").map(([type,item])=>{const businessOnly=["product","hotel","event","service","education"].includes(type),locked=businessOnly&&accountType!=="Business";return <button type="button" key={type} className={"nd-chip t-chip"+(createType===type?" is-active":"")+(locked?" is-locked":"")} aria-label={item.label} aria-pressed={createType===type} disabled={locked} onClick={()=>setCreateType(type)}>{item.label}{locked?<span aria-hidden="true"> 🔒</span>:null}</button>;})}{accountType!=="Business"?<button type="button" className="nd-create-business-lock" onClick={()=>openSheet("accounts",{returnToCreate:true})}>Switch to a business profile</button>:null}</div>
      {FLAGS.aiAgent&&createAiSuggestion?.confidence>=0.7&&!createAiSuggestionDismissed?<div className="nd-create-ai-suggestion" role="status"><span>nodemia AI suggests: {({ordinary:"Just sharing",hotel:"Stay",education:"Course"}[createAiSuggestion.kind]||createAiSuggestion.kind)}</span><small>{createAiSuggestion.reason}</small><div><button type="button" onClick={()=>{const kind=createAiSuggestion.kind;if(["product","hotel","event","service","education"].includes(kind)&&accountType!=="Business"){openSheet("accounts",{returnToCreate:true});return;}setCreateType(kind);setCreateAiSuggestionDismissed(true);}}>Accept</button><button type="button" onClick={()=>setCreateAiSuggestionDismissed(true)}>Dismiss</button></div></div>:null}
      <div className="nd-create-layout">
        <section className="nd-create-fields">
          <label className="nd-field"><span>Caption</span><textarea value={createCaption} maxLength={2200} onChange={event=>setCreateCaption(cleanPostText(event.target.value,2200))} rows={4} placeholder="Write a caption…"/></label>
          {createCaption.length>1800?<small className="nd-field-counter">{createCaption.length}/2,200</small>:null}
          {config.title?<label className="nd-field"><span>Title {config.titleRequired?"· required":"· optional"}</span><input value={createTitle} maxLength={80} onChange={event=>setCreateTitle(cleanPostText(event.target.value,80))} placeholder="Add a title"/></label>:null}
          {config.title?errorFor("title"):null}
          {config.priceRequired||config.priceOptional||config.startingPrice||config.ticketPrice?<label className="nd-field"><span>{createType==="hotel"?"Price per night (RWF)":createType==="event"?"Ticket price (RWF)":createType==="service"?"Starting price (RWF)":"Price (RWF)"} {config.priceRequired?"· required":"· optional"}</span><input inputMode="numeric" type="number" min="0" value={createType==="service"?createStartingPrice:createType==="event"?createTicketPrice:createPrice} onChange={event=>createType==="service"?setCreateStartingPrice(event.target.value):createType==="event"?setCreateTicketPrice(event.target.value):setCreatePrice(event.target.value)}/></label>:null}
          {createType==="product"?<section className="nd-product-placement-field" aria-labelledby="nd-product-placement-label"><strong id="nd-product-placement-label">Show title and price</strong><div className="nd-product-placement-options" role="radiogroup" aria-labelledby="nd-product-placement-label"><button type="button" role="radio" aria-checked={createProductDisplayPlacement==="media-overlay"} className={"nd-product-placement-option"+(createProductDisplayPlacement==="media-overlay"?" is-selected":"")} onClick={()=>setCreateProductDisplayPlacement("media-overlay")}><span>On the image</span><small>Title and price over the image or video</small></button><button type="button" role="radio" aria-checked={createProductDisplayPlacement==="details-below"} className={"nd-product-placement-option"+(createProductDisplayPlacement==="details-below"?" is-selected":"")} onClick={()=>setCreateProductDisplayPlacement("details-below")}><span>In the description</span><small>Show title and price above the caption</small></button></div></section>:null}
          {errorFor("price")}
          {config.stockRequired?<><label className="nd-field"><span>Stock · required</span><input type="number" min="0" value={createStock} onChange={event=>setCreateStock(event.target.value)}/></label>{errorFor("stock")}</>:null}
          {config.variants?<label className="nd-field"><span>Variants · optional</span><input value={createVariants} onChange={event=>setCreateVariants(event.target.value)} placeholder="e.g. Matte black, Warm brass"/></label>:null}
          {config.artist?<label className="nd-field"><span>Artist</span><input value={createArtist} onChange={event=>setCreateArtist(cleanPostText(event.target.value,80))} placeholder="Artist or performer"/></label>:null}
          {config.dateTime?<><label className="nd-field"><span>Date and time · required</span><input type="datetime-local" value={createEventDate} onChange={event=>setCreateEventDate(event.target.value)}/></label>{errorFor("dateTime")}</>:null}
          {config.location?<><label className="nd-field"><span>{createType==="event"?"Venue":createType==="hotel"?"Location":"Location"}</span><input list="nodemia-rwanda-places" value={createLocation} onChange={event=>setCreateLocation(event.target.value)} placeholder="Search or enter a location"/><datalist id="nodemia-rwanda-places">{RWANDA_PLACES.map(place=><option key={place} value={place}/>)}</datalist><button type="button" className="nd-text-clear" onClick={()=>setCreateLocation("")}>Clear location</button></label>{errorFor("location")}</>:null}
          {config.amenities?<div className="nd-field"><span>Amenities</span><div className="nd-choice-chips">{HOTEL_AMENITIES.map(item=><Chip key={item} active={createAmenities.includes(item)} onClick={()=>setCreateAmenities(rows=>rows.includes(item)?rows.filter(x=>x!==item):[...rows,item])}>{item}</Chip>)}</div></div>:null}
          {config.song?<div className="nd-create-section">
            <div className="nd-inline-actions"><Button variant="soft" onClick={()=>setSongPanelOpen(value=>!value)}>{createSong.url?<><span>Song: {createSong.title||songService||"Listen"}</span><Icon name="pencil" size={15}/></>:"Add song"}</Button>{createSong.url?<Button variant="ghost" onClick={()=>setCreateSong({title:"",url:""})}>Remove song</Button>:null}</div>
            {songPanelOpen?<div className="nd-song-panel"><label className="nd-field"><span>Song title · optional (60 max)</span><input maxLength={60} value={createSong.title} onChange={event=>setCreateSong(current=>({...current,title:event.target.value.slice(0,60)}))}/></label><label className="nd-field"><span>Song link · required</span><input type="url" value={createSong.url} onChange={event=>setCreateSong(current=>({...current,url:event.target.value}))} placeholder="https://open.spotify.com/…"/></label>{createSong.url&&!songService?<small className="nd-field-error">Use an HTTPS link from Spotify, YouTube, YouTube Music, Apple Music or SoundCloud.</small>:null}{songService?<span className="nd-song-service-chip">{songService} · link verified</span>:null}<Button variant="soft" onClick={()=>{if(!songService){setCreateErrors(rows=>({...rows,song:"Enter a supported HTTPS song link."}));return;}setCreateErrors(rows=>({...rows,song:""}));setSongPanelOpen(false);}}>Save song</Button>{errorFor("song")}</div>:null}
          </div>:null}
          {config.tags?<div className="nd-create-section"><div className="nd-inline-actions"><Button variant="soft" onClick={openTagPicker}>Tag people</Button><span>{createTags.length} tagged</span></div><div className="nd-tag-selected">{createTags.map(tag=><button type="button" key={tag.id} onClick={()=>toggleTagged(tag)}>@{tag.handle||tag.name} ×</button>)}</div></div>:null}
          {config.poll?<div className="nd-create-section"><div className="nd-setting-row"><b>Poll</b><Toggle checked={!!createPoll.question} onChange={value=>setCreatePoll(current=>({...current,question:value?current.question||"What do you think?":""}))}/></div>{createPoll.question!==""?<><label className="nd-field"><span>Question (100 max)</span><input maxLength={100} value={createPoll.question} onChange={event=>setCreatePoll(current=>({...current,question:event.target.value.slice(0,100)}))}/></label>{createPoll.options.map((option,index)=><label className="nd-field" key={index}><span>Option {index+1}</span><input maxLength={40} value={option} onChange={event=>updatePollOption(index,event.target.value)}/></label>)}<div className="nd-inline-actions">{createPoll.options.length<4?<Button variant="soft" onClick={()=>setCreatePoll(current=>({...current,options:[...current.options,""]}))}>Add option</Button>:null}{createPoll.options.length>2?<Button variant="ghost" onClick={()=>setCreatePoll(current=>({...current,options:current.options.slice(0,-1)}))}>Remove option</Button>:null}</div><label className="nd-field"><span>Duration</span><select value={createPoll.duration} onChange={event=>setCreatePoll(current=>({...current,duration:event.target.value}))}>{["1 hour","1 day","3 days","7 days"].map(item=><option key={item}>{item}</option>)}</select></label></>:null}</div>:null}
          {config.prompt?<div className="nd-create-section"><div className="nd-setting-row"><b>Prompt</b><Toggle checked={!!createPrompt} onChange={value=>setCreatePrompt(value?createPrompt||"What would you like to know?":"")}/></div>{createPrompt!==""?<label className="nd-field"><span>Question for your audience (80 max)</span><input maxLength={80} value={createPrompt} onChange={event=>setCreatePrompt(event.target.value.slice(0,80))}/></label>:null}</div>:null}
          <div className="nd-setting-row"><div><b>AI label</b><small>Required for realistic photos and videos made with AI.</small></div><Toggle checked={createAiLabel} onChange={setCreateAiLabel}/></div>
          <section className="nd-create-section"><Title title="Audience"/><div className="nd-choice-chips">{["Everyone","Followers","Close friends"].map(item=><Chip key={item} active={createAudience===item} onClick={()=>setCreateAudience(item)}>{item}</Chip>)}</div>{createAudience==="Close friends"? <Button variant="soft" onClick={()=>openSheet("custom",{title:"Close friends",render:()=> <div className="nd-close-friends-editor">{contacts.map(item=><label key={item.id}><input type="checkbox" checked={createCloseFriends.includes(item.handle)} onChange={event=>setCreateCloseFriends(rows=>event.target.checked?[...rows,item.handle]:rows.filter(value=>value!==item.handle))}/><span>@{item.handle}</span></label>)}</div>})}>Edit close friends ({createCloseFriends.length})</Button>:null}</section>
          <div className="nd-create-section"><div className="nd-setting-row"><b>Also share on…</b><button type="button" className="nd-text-action" onClick={openShareDestinations}>{selected.length?selected.length+" selected":"Off"}</button></div></div>
          <div className="nd-create-section"><Button variant="soft" onClick={openMoreOptions}>More options</Button></div>
          <div className="nd-inline-actions"><Button variant="outline" onClick={saveDraft}>Save draft</Button><Button onClick={()=>publishMock()} disabled={createSaveBusy}>{createSaveBusy?"Saving…":createOptions.scheduleAt?"Schedule":createDraft.format==="reel"?"Share reel":createDraft.format==="story"?"Add to story":"Share"}</Button></div>
          <div className="nd-create-errors" aria-live="polite">{Object.values(createErrors).filter(Boolean).map((message,index)=><small className="nd-field-error" key={index}>{message}</small>)}</div>
        </section>
        <aside className="nd-create-preview">
          <Title title="Live preview"/>
          <article className="nd-create-preview-card">
            <small>{config.label}</small>
            {createType!=="product"&&createTitle&&config.title?<strong>{createTitle}</strong>:null}
            {previewMedia.length?previewMedia.map((item,index)=><div className="nd-create-preview-media" key={item.id||item.url||index}><img src={item.thumb||item.url} alt={item.name||"Selected post media"}/>{createType==="product"&&!productPreviewBelow?<div className="nd-create-preview-product-overlay"><strong>{createTitle}</strong>{Number(createPrice||0)>0?<b><Money value={Number(createPrice)}/></b>:null}</div>:null}</div>):null}
            {createType==="product"&&productPreviewBelow?<div className="nd-create-preview-product-details">{createTitle?<strong>{createTitle}</strong>:null}{Number(createPrice||0)>0?<b><Money value={Number(createPrice)}/></b>:null}{config.stockRequired&&String(createStock).trim()!==""?<small>{createStock} in stock</small>:null}</div>:null}
            <p>{createCaption||"Your caption will appear here."}</p>
            {createSong.url&&songService?<button type="button" className="nd-post-song-link" onClick={()=>window.open(createSong.url,"_blank","noopener,noreferrer")}>Listen · {createSong.title||songService}</button>:null}
            {createPoll.question?<div className="nd-post-poll-preview"><b>{createPoll.question}</b>{createPoll.options.filter(Boolean).map(option=><span key={option}>{option}</span>)}</div>:null}
            {createPrompt?<div className="nd-post-prompt"><b>{createPrompt}</b></div>:null}
            {createLocation&&config.location?<small>{createLocation}</small>:null}
            {createTags.length?<small>{createTags.map(tag=>"@"+tag.handle).join(" ")}</small>:null}
            {createAiLabel?<span className="nd-ai-generated-chip">AI-generated</span>:null}
          </article>
        </aside>
      </div>
    </div>;
  }

  
  function Customize(){return <div className="nd-page"><Header title="Customize with AI" subtitle="Your profile is a programmable space."/><div className="nd-custom-preview" style={{background:profileTheme==="Warm orange"?"linear-gradient(145deg,#F28C28,#F5B50A)":"linear-gradient(145deg,#528A74,#1F5242)"}}><Avatar initials={initials} tone="sunset" size="xl"/><h2>{profileName}</h2><p>{profileBio}</p><small>{handle}.nodemia.com</small></div><div className="nd-tabs">{["AI builder","Manual","History"].map(x=><button key={x} className={customTab===x?"is-active":""} onClick={()=>setCustomTab(x)}>{x}</button>)}</div>{customTab==="AI builder"?<><Field label="Describe the change you want…" value={aiPrompt} onChange={setAiPrompt} multiline placeholder="Make my profile feel like a digital design portfolio…"/><div className="nd-choice-chips">{["Make it a portfolio","Add a booking button","Use a warm orange theme","Show my products first"].map(x=><Chip key={x} onClick={()=>setAiPrompt(x)}>{x}</Chip>)}</div><Button className="nd-full" onClick={()=>setProposal(true)}>Generate proposal</Button>{proposal?<Card><Title title="Before / after proposal"/><p>Before: {profileBio}</p><p>After: {aiPrompt||"A portfolio-led profile with featured work and contact options."}</p><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Approve profile changes",action:"profile",before:profileBio,after:aiPrompt,risk:"Only the profile fields shown will be updated."})}>Approve</Button><Button variant="outline" onClick={()=>setProposal(false)}>Discard</Button></div></Card>:null}</>:customTab==="Manual"?<><Title title="Theme swatches"/><div className="nd-choice-chips">{["Evergreen","Warm orange","Minimal","Midnight"].map(x=><Chip key={x} active={profileTheme===x} onClick={()=>setProfileTheme(x)}>{x}</Chip>)}</div><Title title="Layout"/><div className="nd-choice-chips">{["Grid","List","Magazine"].map(x=><Chip key={x} onClick={()=>notify(x+" layout selected.")}>{x}</Chip>)}</div><Title title="Widgets"/>{["Links","Mood boards","Products","Booking","Music","Map"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={x==="Links"||x==="Mood boards"} onChange={()=>notify(x+" widget changed.")}/></div>)}<Title title="Navigation items"/>{["Posts","Reels","Storefront"].map(x=><div className="nd-list-row" key={x}>{x} <span>☷</span></div>)}<Button variant="soft" onClick={()=>go("/integrations")}>Developer mode ↗</Button></>:<Card><Title title="Version history"/>{["Current · Evergreen","Portfolio layout · 18 Dec","Original profile · 12 Dec"].map(x=><div className="nd-list-row" key={x}>{x}<button onClick={()=>notify("Version restored in preview.")}>Restore</button></div>)}</Card>}</div>;}


  function StudioChatButtons(){
    const studioAccountId=accountType==="Business"?businessAccountId(profileName):String(user?.id||username||"individual");
    const [sets,setSets]=useState([]);
    const [selectedId,setSelectedId]=useState("");
    const [draft,setDraft]=useState(null);
    const [templates,setTemplates]=useState(getPostTemplates(studioAccountId));
    const [templateSaved,setTemplateSaved]=useState(false);
    const [testMessage,setTestMessage]=useState("How much does it cost?");
    const [testPostId,setTestPostId]=useState("");
    const [testResult,setTestResult]=useState(null);
    const [deleteConfirmId,setDeleteConfirmId]=useState("");
    const [prompt,setPrompt]=useState("");
    const [aiDraft,setAiDraft]=useState(null);
    const [aiSelectedSuggestions,setAiSelectedSuggestions]=useState([]);
    const [aiPriority,setAiPriority]=useState(50);
    const [aiNotice,setAiNotice]=useState("");
    const [demoView,setDemoView]=useState("Owner");
    const [builderMode,setBuilderMode]=useState("Editor");
    const [validationErrors,setValidationErrors]=useState([]);
    const [studioNotice,setStudioNotice]=useState("");
    const showNotice=message=>setStudioNotice(String(message||""));
    const [keywordInput,setKeywordInput]=useState("");
    const [showNewSetMenu,setShowNewSetMenu]=useState(false);
    const isBusiness=accountType==="Business";
    const allowedActions=isBusiness
      ?["reply","url","call","copy","catalogue","addToCart","order","book","location","flow","handoff","goToSet","aiCustom","list"]
      :["reply","url","call","copy","goToSet"];
    const postsForTest=POSTS.filter(post=>["product","hotel","service","event","education","business"].includes(post.type));
    const cloneValue=value=>JSON.parse(JSON.stringify(value));
    const selectedSet=sets.find(item=>item.id===selectedId)||null;
    const errors=draft?validateForAccount(draft):[];
    const testPost=postsForTest.find(post=>post.id===testPostId)||null;
    const draftButtons=group=>draft?.message?.[group]||[];
    function validateForAccount(set){
      const base=validateButtonSet(set);
      if(isBusiness)return base;
      const unsupported=[
        ...(set?.message?.buttons||[]),
        ...(set?.message?.secondaryButtons||[]),
        ...((set?.message?.cards||[]).flatMap(card=>card.buttons||[]))
      ].filter(item=>!allowedActions.includes(item.action?.type||"reply"));
      const restrictedTypes=["catalogue","orderSummary","order-summary","bookingRequest","booking-request","productCarousel","product-carousel"];
      const typeErrors=restrictedTypes.includes(set?.message?.type)?["This message type is available to business accounts only."]:[];
      return [...base,...unsupported.map(item=>"Action '"+(item.action?.type||"reply")+"' is not available on individual accounts."),...typeErrors];
    }

    useEffect(()=>{
      const loaded=getButtonSets(studioAccountId);
      const nextSets=loaded.length?loaded:[{
        id:"new-button-set-"+Date.now(),name:"Welcome",accountId:studioAccountId,businessType:"Retail / products",
        enabled:false,priority:50,status:"draft",version:1,createdBy:"owner",
        trigger:{kind:"firstMessage",categories:[],postIds:[],keywords:[],matchMode:"any",appliesTo:"allChats",cooldownMinutes:10},
        message:{type:"text",header:"",body:"Hello! How can we help?",footer:"",buttons:[],rows:[],cards:[]}
      }];
      setSets(nextSets);setSelectedId(nextSets[0]?.id||"");setDraft(nextSets[0]?cloneValue(nextSets[0]):null);
      setTemplates(getPostTemplates(studioAccountId));
    },[studioAccountId]);

    const updateDraft=updater=>setDraft(current=>{
      if(!current)return current;
      return typeof updater==="function"?updater(cloneValue(current)):{...current,...updater};
    });
    function persistSets(next){setSets(next);saveButtonSets(studioAccountId,next);}
    function selectSet(item){setSelectedId(item.id);setDraft(cloneValue(item));setValidationErrors([]);setTestResult(null);setBuilderMode("Editor");}
    function newSet(){
      const item={id:"button-set-"+Date.now(),name:"New button set",accountId:studioAccountId,businessType:"Retail / products",enabled:false,priority:50,status:"draft",version:1,
        trigger:{kind:"keyword",categories:[],postIds:[],keywords:[],matchMode:"any",appliesTo:"allChats",cooldownMinutes:10},
        message:{type:"text",header:"",body:"",footer:"",buttons:[],rows:[],cards:[]},createdBy:"owner"};
      persistSets([...sets,item]);selectSet(item);
    }
    function saveDraft(){
      if(!draft)return;
      const next={...cloneValue(draft),status:"draft",enabled:false,updatedAt:new Date().toISOString()};
      const all=sets.some(item=>item.id===next.id)?sets.map(item=>item.id===next.id?next:item):[...sets,next];
      persistSets(all);setDraft(next);setValidationErrors([]);showNotice("Draft saved. It will not run until published.");
    }
    function publishDraft(){
      if(!draft)return;
      const restrictions=validateForAccount(draft);
      if(restrictions.length){setValidationErrors(restrictions);return;}
      const result=publishButtonSet(studioAccountId,{...draft,enabled:true});
      if(!result.ok){setValidationErrors(result.errors);return;}
      setSets(result.sets);setDraft(cloneValue(result.set));setSelectedId(result.set.id);setValidationErrors([]);showNotice("Button set published.");
    }
    function unpublish(){
      if(!draft)return;
      const next=unpublishButtonSet(studioAccountId,draft.id);
      if(!next)return;
      const all=sets.map(item=>item.id===next.id?next:item);
      setSets(all);setDraft(cloneValue(next));showNotice("Button set unpublished.");
    }
    function duplicateSet(item){
      const copy=cloneValue(item);
      copy.id="copy-"+Date.now();copy.name=item.name+" copy";copy.status="draft";copy.enabled=false;copy.priority=Math.min(100,Number(item.priority||50)+1);copy.version=1;copy.versions=[];copy.createdBy="owner";copy.updatedAt=new Date().toISOString();
      persistSets([...sets,copy]);selectSet(copy);showNotice("Button set duplicated as a draft.");
    }
    function deleteSet(){
      if(!deleteConfirmId)return;
      const next=sets.filter(item=>item.id!==deleteConfirmId);
      persistSets(next);setDeleteConfirmId("");
      if(selectedId===deleteConfirmId){setSelectedId(next[0]?.id||"");setDraft(next[0]?cloneValue(next[0]):null);}
      showNotice("Button set deleted.");
    }
    function movePriority(item,direction){
      const value=Math.max(1,Math.min(100,Number(item.priority||50)+direction));
      const next=sets.map(row=>row.id===item.id?{...row,priority:value,updatedAt:new Date().toISOString()}:row);
      persistSets(next);if(draft?.id===item.id)setDraft(current=>({...current,priority:value}));
    }
    function loadPreset(type){
      const buttons=getBusinessTypePreset(type).filter(item=>allowedActions.includes(item.action.type));
      updateDraft(current=>({...current,businessType:type,message:{...current.message,buttons,secondaryButtons:[]}}));
    }
    function updateButton(index,patch,group="buttons"){
      updateDraft(current=>({...current,message:{...current.message,[group]:(current.message[group]||[]).map((item,i)=>i===index?{...item,...patch}:item)}}));
    }
    function addButton(group="buttons"){
      updateDraft(current=>({...current,message:{...current.message,[group]:[...(current.message[group]||[]),{id:"button-"+Date.now(),label:"New action",action:{type:"reply",params:{text:"New action"}},requiresApproval:false}]}}));
    }
    function removeButton(index,group="buttons"){
      updateDraft(current=>({...current,message:{...current.message,[group]:(current.message[group]||[]).filter((item,i)=>i!==index)}}));
    }
    function moveButton(index,direction,group="buttons"){
      updateDraft(current=>{
        const rows=[...(current.message[group]||[])],target=index+direction;
        if(target<0||target>=rows.length)return current;
        [rows[index],rows[target]]=[rows[target],rows[index]];
        return {...current,message:{...current.message,[group]:rows}};
      });
    }
    function updateCard(index,patch){
      updateDraft(current=>({...current,message:{...current.message,cards:(current.message.cards||[]).map((item,i)=>i===index?{...item,...patch}:item)}}));
    }
    function updateCardButton(cardIndex,buttonIndex,patch){
      updateDraft(current=>({...current,message:{...current.message,cards:(current.message.cards||[]).map((card,i)=>i===cardIndex?{...card,buttons:(card.buttons||[]).map((item,j)=>j===buttonIndex?{...item,...patch}:item)}:card)}}));
    }
    function addCardButton(cardIndex){
      updateDraft(current=>({...current,message:{...current.message,cards:(current.message.cards||[]).map((card,i)=>i===cardIndex?{...card,buttons:[...(card.buttons||[]),{id:"card-button-"+Date.now(),label:"Details",action:{type:"reply",params:{text:""}}}]}:card)}}));
    }
    function actionParams(buttonValue){
      const type=buttonValue.action?.type||"reply",params=buttonValue.action?.params||{},index=buttonValue.index,group=buttonValue.group||"buttons";
      if(type==="url")return <Field label="HTTPS URL" value={params.url||""} onChange={value=>updateButton(index,{action:{type,params:{...params,url:value}}},group)} placeholder="https://example.com"/>;
      if(type==="call")return <Field label="Phone number" value={params.phone||""} onChange={value=>updateButton(index,{action:{type,params:{...params,phone:value}}},group)} placeholder="+250…"/>;
      if(type==="copy")return <Field label="Code / text to copy" value={params.code||params.text||""} onChange={value=>updateButton(index,{action:{type,params:{...params,code:value}}},group)}/>;
      if(type==="reply")return <Field label="Reply text" value={params.text||""} onChange={value=>updateButton(index,{action:{type,params:{...params,text:value}}},group)}/>;
      if(type==="goToSet")return <label className="nd-field"><span>Open published set</span><select value={params.setId||""} onChange={event=>updateButton(index,{action:{type,params:{...params,setId:event.target.value}}},group)}><option value="">Choose set…</option>{sets.filter(item=>item.id!==draft?.id&&item.status==="published").map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;
      if(type==="addToCart"||type==="order")return <label className="nd-field"><span>Approved product</span><select value={params.productId||""} onChange={event=>updateButton(index,{action:{type,params:{...params,productId:event.target.value}}},group)}><option value="">Attached post / choose…</option>{getApprovedCatalogue(studioAccountId).map(item=><option key={item.id} value={item.id}>{item.title} · {Number(item.price||0).toLocaleString("en-US")} RWF</option>)}</select></label>;
      return null;
    }
    function testTrigger(){
      if(!draft)return;
      const candidates=[...sets.filter(item=>item.status==="published"),...(draft&&draft.status!=="published"?[{...draft,status:"published",enabled:true}]:[])];
      const result=matchTrigger(testMessage,testPost,candidates,{
        sender:"customer",isCustomerMessage:true,isFirstMessage:true,isNewChat:true,isFirstMessageWithPost:!!testPost,
        isBusinessOpen:true,now:Date.now(),cooldowns:{},accountId:studioAccountId
      });
      setTestResult(result?{name:result.set.name,reason:result.reason}:{name:"No match",reason:"No set matched. Fallback order: default set → "+(agentOn?"AI assistant → Talk to team":"Talk to team")});
    }
    function saveTemplates(){
      savePostTemplates(studioAccountId,templates);setTemplateSaved(true);window.setTimeout(()=>setTemplateSaved(false),2200);showNotice("Post enquiry templates saved.");
    }
    async function generateAiDraft(){
      const currentPrompt=prompt.trim();
      if(!currentPrompt){setAiNotice("Describe the trigger and the buttons you want first.");return;}
      setAiNotice("");
      const changeMatch=currentPrompt.match(/^\s*add\s+(?:a|an)\s+(.+?)\s+button\b/i);
      if(changeMatch&&draft){
        const label=changeMatch[1].trim(),text=normaliseTriggerText(label);
        let action={type:"reply",params:{text:label}};
        if(text.includes("share location"))action={type:"location",params:{requestConsent:true}};
        else if(text.includes("talk to team"))action={type:"handoff",params:{}};
        else if(text.includes("catalogue"))action={type:"catalogue",params:{}};
        else if(text==="order")action={type:"order",params:{}};
        if(!allowedActions.includes(action.type)){
          setAiDraft(null);setAiNotice("That action is not available for this account type. Choose reply, URL, call, copy or another permitted action.");
          return;
        }
        const before=cloneValue(draft);
        const after={...cloneValue(draft),status:"draft",enabled:false,createdBy:"ai",message:{...draft.message,buttons:[...(draft.message.buttons||[]),{id:"ai-"+Date.now(),label,action,requiresApproval:action.type==="order"}]}};
        const errors=validateForAccount(after);
        if(errors.length){setValidationErrors(errors);setAiNotice("The proposed change failed validation and was not shown.");return;}
        setAiDraft({set:after,before,mode:"change",keywords:after.trigger.keywords||[],suggestions:[],rejectedActions:[]});setAiSelectedSuggestions([]);
        setAiNotice("Review this before / after change. It has not been published.");return;
      }
      const result=await aiProvider.draftButtonSet(currentPrompt,{accountId:studioAccountId,accountType,businessType:draft?.businessType||"Retail / products",catalogue:getApprovedCatalogue(studioAccountId)});
      const draftErrors=validateForAccount(result.set);
      if(draftErrors.length){
        setAiDraft(null);setValidationErrors(draftErrors);setAiNotice("The generated set failed validation and was not shown.");return;
      }
      setValidationErrors([]);
      setAiDraft(result);setAiPriority(50);setAiSelectedSuggestions([]);
      setAiNotice((result.rejectedActions||[]).length?"Unavailable actions were skipped for this account: "+result.rejectedActions.join(", "):"AI generated a draft. It is not live until you approve and publish it.");
    }
    function applySuggestedKeywords(){
      if(!aiDraft)return;
      const current=aiDraft.set.trigger.keywords||[];
      const seen=new Set(current.map(item=>normaliseTriggerText(item)));
      const additions=aiSelectedSuggestions.filter(item=>{const key=normaliseTriggerText(item);if(!key||seen.has(key))return false;seen.add(key);return true;});
      setAiDraft(value=>({...value,set:{...value.set,trigger:{...value.set.trigger,keywords:[...current,...additions]}}}));setAiSelectedSuggestions([]);
    }
    function publishAiDraft(){
      if(!aiDraft)return;
      const restrictions=validateForAccount(aiDraft.set);
      if(restrictions.length){setValidationErrors(restrictions);setAiNotice("Some actions are not available for this account type.");return;}
      const result=publishButtonSet(studioAccountId,{...aiDraft.set,priority:aiPriority,enabled:true,status:"draft"});
      if(!result.ok){setValidationErrors(result.errors);setAiNotice("Fix these validation errors before publishing.");return;}
      setSets(result.sets);setSelectedId(result.set.id);setDraft(cloneValue(result.set));setAiDraft(null);setBuilderMode("Editor");setValidationErrors([]);showNotice("Approved and published. AI did not publish without your action.");
    }
    function editAiDraft(){
      if(!aiDraft)return;
      setDraft(cloneValue(aiDraft.set));setSelectedId(aiDraft.set.id);
      if(!sets.some(item=>item.id===aiDraft.set.id))setSets(rows=>[...rows,cloneValue(aiDraft.set)]);
      setBuilderMode("Editor");setAiNotice("Edit the draft and publish it when ready.");
    }
    const conflicts=aiDraft?(aiDraft.set.trigger.keywords||[]).filter(keyword=>sets.some(item=>item.id!==aiDraft.set.id&&item.status==="published"&&(item.trigger.keywords||[]).some(existing=>normaliseTriggerText(existing)===normaliseTriggerText(keyword)))):[];
    return <div className="nd-page nd-chat-buttons-studio">
      <Header title="Chat buttons" subtitle="Control the business actions customers see in a conversation." onBack={()=>go("/studio")} onNew={()=>openSheet("new-message")} onMore={()=>openSheet("menu")}/>
      {studioNotice?<div className="nd-chat-studio-notice" role="status">{studioNotice}</div>:null}
      <div className="nd-chat-studio-demo-switch"><span>Viewing as</span>{["Customer","Owner"].map(value=><button key={value} type="button" className={demoView===value?"is-active":""} aria-pressed={demoView===value} onClick={()=>setDemoView(value)}>{value}</button>)}</div>
      <div className="nd-chat-studio-top-actions"><span>{isBusiness?"Business account · commerce and booking actions enabled":"Individual account · basic actions only"}</span><Button variant="soft" onClick={()=>go("/studio/agent")}>AI assistant settings</Button></div>
      <div className="nd-tabs nd-chat-studio-tabs">{["Editor","AI builder","Templates"].map(value=><button key={value} type="button" className={builderMode===value?"is-active":""} onClick={()=>setBuilderMode(value)}>{value}</button>)}</div>
      {builderMode==="Templates"?<section className="nd-chat-template-editor">
        <Title title="Prepared post enquiry messages"/><p>These messages are prepared in the composer. They are never sent until the customer taps Send.</p>
        {Object.entries(templates).map(([key,value])=><Field key={key} label={key==="localBusiness"?"Local business":key[0].toUpperCase()+key.slice(1)} value={value} onChange={next=>setTemplates(current=>({...current,[key]:next}))} multiline/>)}
        <div className="nd-chat-variable-row">{["{business_name}","{post_title}","{post_price}","{post_description}","{post_url}"].map(value=><span key={value}>{value}</span>)}</div>
        <Button onClick={saveTemplates}>Save templates</Button>{templateSaved?<small role="status">Saved on this device.</small>:null}
      </section>:null}
      {builderMode==="AI builder"?<section className="nd-ai-button-builder">
        <Title title="Tell AI to make one"/>
        <Field label="Describe the buttons you want and when they should appear" value={prompt} onChange={setPrompt} multiline placeholder="When someone says price, cost or igiciro, show Order, View catalogue and Talk to team."/>
        <button type="button" className="nd-chat-prompt-example" onClick={()=>setPrompt("When someone says price, cost or igiciro, show Order, View catalogue and Talk to team.")}>Example: When someone says price, cost or igiciro, show Order, View catalogue and Talk to team.</button>
        <Button onClick={generateAiDraft}>Generate draft</Button>
        {aiNotice?<Callout warning>{aiNotice}</Callout>:null}
        {aiDraft?<div className="nd-ai-button-draft">
          <div className="nd-row-between"><b>{aiDraft.mode==="change"?"Proposed change":"AI generated draft"}</b><span className="nd-status">DRAFT · NOT PUBLISHED</span></div>
          {aiDraft.mode==="change"&&aiDraft.before?<div className="nd-ai-before-after"><section><small>Before</small><p>{(aiDraft.before.message.buttons||[]).map(item=>item.label).join(" · ")||"No buttons"}</p></section><section><small>After</small><p>{(aiDraft.set.message.buttons||[]).map(item=>item.label).join(" · ")}</p></section></div>:null}
          <b>{aiDraft.set.name}</b>
          <div className="nd-chat-keyword-chips">{(aiDraft.set.trigger.keywords||[]).map(keyword=><button type="button" key={keyword} onClick={()=>setAiDraft(value=>({...value,set:{...value.set,trigger:{...value.set.trigger,keywords:value.set.trigger.keywords.filter(item=>item!==keyword)}}}))}>{keyword} <span>×</span></button>)}</div>
          {aiDraft.suggestions?.length?<div className="nd-ai-synonym-suggestions"><b>Suggested synonyms and translations · start unchecked</b>
            {aiDraft.suggestions.flatMap(row=>[...(row.synonyms||[]).map(value=>({value,language:"Suggested"})),...(row.translations||[]).map(item=>({...item}))]).filter(item=>item.value).map((item,index)=><label key={item.language+"-"+item.value+"-"+index}><input type="checkbox" checked={aiSelectedSuggestions.includes(item.value)} onChange={event=>setAiSelectedSuggestions(current=>event.target.checked?[...current,item.value]:current.filter(value=>value!==item.value))}/>{item.value} <small>{item.language}</small></label>)}
            {aiSelectedSuggestions.length?<Button variant="soft" onClick={applySuggestedKeywords}>Add selected keywords</Button>:null}
          </div>:null}
          <div className="nd-ai-live-preview">{renderBusinessMessage(aiDraft.set.message,{richText:true,products:getApprovedCatalogue(studioAccountId),onNotify:showNotice,onReply:text=>setTestMessage(text),onAction:()=>showNotice("Preview action only.")})}<AIReplyActions messageId={aiDraft.set.id} sourceText={[aiDraft.set.message.header,aiDraft.set.message.body,aiDraft.set.message.footer].filter(Boolean).join("\n\n")} onRegenerate={generateAiDraft}/></div>
          {conflicts.length?<Callout warning>Keyword conflict: {conflicts.join(", ")} already appears in a published set. Choose a priority before publishing.</Callout>:null}
          <Field label="Priority (1 runs first)" type="number" value={String(aiPriority)} onChange={value=>setAiPriority(Math.max(1,Math.min(100,Number(value)||50)))}/>
          {validationErrors.map((error,index)=><small className="nd-chat-validation-error" key={index}>{error}</small>)}
          <div className="nd-inline-actions"><Button onClick={publishAiDraft}>Approve and publish</Button><Button variant="outline" onClick={editAiDraft}>Edit</Button><Button variant="soft" onClick={generateAiDraft}>Regenerate</Button><Button variant="ghost" onClick={()=>{setAiDraft(null);setAiNotice("Draft discarded.");setValidationErrors([]);}}>Discard</Button></div>
        </div>:null}
      </section>:null}
      {builderMode==="Editor"?<div className="nd-chat-studio-layout">
        <aside className="nd-chat-set-list">
          <div className="nd-row-between"><Title title="Button sets"/><Button onClick={newSet}>＋ New</Button></div>
          <div className="nd-chat-business-types">{Object.keys(BUSINESS_TYPE_PRESETS).map(type=><button type="button" key={type} onClick={()=>draft?loadPreset(type):newSet()}>{type}</button>)}</div>
          {sets.map(item=><article className={"nd-chat-set-row"+(selectedId===item.id?" is-selected":"")} key={item.id}>
            <button type="button" className="nd-chat-set-select" onClick={()=>selectSet(item)}><strong>{item.name}</strong><small>{item.trigger.kind}{item.trigger.keywords?.length?" · "+item.trigger.keywords.join(", "):item.trigger.categories?.length?" · "+item.trigger.categories.join(", "):""}</small><em>{item.status==="published"?"Published":"Draft"} · Priority {item.priority}</em></button>
            <div className="nd-chat-set-tools">
              <Toggle checked={!!item.enabled&&item.status==="published"} label={"Enable "+item.name} onChange={checked=>{
                if(checked){
                  const restrictions=validateForAccount(item);
                  if(restrictions.length){setValidationErrors(restrictions);showNotice("This set has validation errors. Open it to fix them.");return;}
                  const result=publishButtonSet(studioAccountId,item);
                  if(!result.ok){setValidationErrors(result.errors);showNotice("This set has validation errors. Open it to fix them.");return;}
                  setSets(result.sets);if(selectedId===item.id)setDraft(cloneValue(result.set));
                }else{
                  const unpublished=unpublishButtonSet(studioAccountId,item.id);
                  const next=sets.map(row=>row.id===item.id?unpublished:row);persistSets(next);
                  if(selectedId===item.id)setDraft(cloneValue(unpublished));
                }
              }}/>
              <button type="button" aria-label={"Increase priority for "+item.name} onClick={()=>movePriority(item,-1)}>↑</button>
              <button type="button" aria-label={"Decrease priority for "+item.name} onClick={()=>movePriority(item,1)}>↓</button>
              <button type="button" aria-label={"Duplicate "+item.name} onClick={()=>duplicateSet(item)}>⧉</button>
              <button type="button" aria-label={"Delete "+item.name} onClick={()=>setDeleteConfirmId(item.id)}>×</button>
            </div>
            {deleteConfirmId===item.id?<div className="nd-chat-delete-confirm"><span>Delete {item.name}?</span><button type="button" onClick={deleteSet}>Delete</button><button type="button" onClick={()=>setDeleteConfirmId("")}>Cancel</button></div>:null}
          </article>)}
        </aside>
        {draft?<div className="nd-chat-editor-column">
          <Card className="nd-chat-editor-card">
            <div className="nd-row-between"><b>Set details</b><span className="nd-status">{draft.status==="published"?"PUBLISHED":"DRAFT"}</span></div>
            <Field label="Set name" value={draft.name} onChange={value=>updateDraft(current=>({...current,name:value}))}/>
            <label className="nd-field"><span>Business type preset</span><select value={draft.businessType||"Retail / products"} onChange={event=>loadPreset(event.target.value)}>{Object.keys(BUSINESS_TYPE_PRESETS).map(type=><option key={type}>{type}</option>)}</select></label>
            <label className="nd-field"><span>Message type</span><select value={draft.message.type||"text"} onChange={event=>updateDraft(current=>({...current,message:{...current.message,type:event.target.value}}))}>{["text","quickReplies","list","productCarousel","catalogue","orderSummary","bookingRequest","location","form"].map(type=><option key={type}>{type}</option>)}</select></label>
            <Field label="Header" value={draft.message.header||""} onChange={value=>updateDraft(current=>({...current,message:{...current.message,header:value}}))}/>
            <Field label="Body (max 1,024 characters)" value={draft.message.body||""} onChange={value=>updateDraft(current=>({...current,message:{...current.message,body:value}}))} multiline/>
            <small className="nd-chat-counter">{(draft.message.body||"").length}/1024</small>
            <Field label="Footer" value={draft.message.footer||""} onChange={value=>updateDraft(current=>({...current,message:{...current.message,footer:value}}))}/>
            <div className="nd-chat-variable-row">{["{customer_name}","{business_name}","{post_title}","{post_price}","{post_stock}"].map(value=><button type="button" key={value} onClick={()=>updateDraft(current=>({...current,message:{...current.message,body:(current.message.body||"")+value}}))}>{value}</button>)}</div>
            <Title title="Buttons" action="+ Add button" onAction={()=>addButton("buttons")}/>
            {draftButtons("buttons").map((item,index)=><div className="nd-chat-button-editor" key={item.id||index}>
              <div className="nd-chat-button-editor-top"><Field label={"Button "+(index+1)+" label"} value={item.label} onChange={value=>updateButton(index,{label:value})} hint={(item.label||"").length+"/20 characters"}/><div><button type="button" aria-label="Move button up" onClick={()=>moveButton(index,-1)} disabled={index===0}>↑</button><button type="button" aria-label="Move button down" onClick={()=>moveButton(index,1)} disabled={index===draftButtons("buttons").length-1}>↓</button><button type="button" aria-label="Remove button" onClick={()=>removeButton(index)}>×</button></div></div>
              <label className="nd-field"><span>Action</span><select value={item.action?.type||"reply"} onChange={event=>{const type=event.target.value;updateButton(index,{action:{type,params:{}}});}}>{allowedActions.map(type=><option key={type}>{type}</option>)}</select></label>
              {actionParams({ ...item,index })}
              <label className="nd-setting-row"><b>Requires owner approval</b><Toggle checked={!!item.requiresApproval} onChange={checked=>updateButton(index,{requiresApproval:checked})}/></label>
              {(item.label||"").length>20?<small className="nd-chat-validation-error">Label exceeds 20 characters.</small>:null}
            </div>)}
            <Title title="Secondary button group" action="+ Add secondary" onAction={()=>addButton("secondaryButtons")}/>
            {draftButtons("secondaryButtons").map((item,index)=><div className="nd-chat-button-editor" key={item.id||index}>
              <Field label="Label" value={item.label} onChange={value=>updateButton(index,{label:value},"secondaryButtons")} hint={(item.label||"").length+"/20 characters"}/>
              <label className="nd-field"><span>Action</span><select value={item.action?.type||"reply"} onChange={event=>updateButton(index,{action:{type:event.target.value,params:{}}},"secondaryButtons")}>{allowedActions.map(type=><option key={type}>{type}</option>)}</select></label>
              {actionParams({...item,index,group:"secondaryButtons"})}
              <button type="button" className="nd-inline-remove" onClick={()=>removeButton(index,"secondaryButtons")}>Remove</button>
            </div>)}
            {draft.message.type==="productCarousel"?<><Title title="Product carousel cards" action="+ Add card" onAction={()=>updateDraft(current=>({...current,message:{...current.message,cards:[...(current.message.cards||[]),{id:"card-"+Date.now(),title:"Product",price:0,stock:0,description:"",imageUrl:"",buttons:[{id:"card-add-"+Date.now(),label:"Add to cart",action:{type:"addToCart",params:{}}},{id:"card-details-"+Date.now(),label:"Details",action:{type:"reply",params:{text:""}}}] }]}}))}/>{(draft.message.cards||[]).map((card,index)=><div className="nd-chat-row-editor" key={card.id||index}>
              <Field label="Card title" value={card.title||""} onChange={value=>updateCard(index,{title:value})}/>
              <Field label="Price (approved catalogue only)" type="number" value={String(card.price??"")} onChange={value=>updateCard(index,{price:value===""?"":Number(value)})}/>
              <Field label="Stock" type="number" value={String(card.stock??"")} onChange={value=>updateCard(index,{stock:value===""?"":Number(value)})}/>
              <Field label="Description" value={card.description||""} onChange={value=>updateCard(index,{description:value})}/>
              <Field label="Image URL (https only)" value={card.imageUrl||""} onChange={value=>updateCard(index,{imageUrl:value})}/>
              <div className="nd-chat-card-buttons"><div className="nd-row-between"><b>Card buttons (max 2)</b><button type="button" disabled={(card.buttons||[]).length>=2} onClick={()=>addCardButton(index)}>＋ Add</button></div>
                {(card.buttons||[]).map((item,buttonIndex)=><div className="nd-chat-card-button" key={item.id||buttonIndex}>
                  <Field label="Button label (20 max)" value={item.label||""} onChange={value=>updateCardButton(index,buttonIndex,{label:value})} hint={(item.label||"").length+"/20"}/>
                  <label className="nd-field"><span>Card action</span><select value={item.action?.type||"reply"} onChange={event=>updateCardButton(index,buttonIndex,{action:{type:event.target.value,params:{}}})}>{["reply","addToCart","url","call","copy"].filter(type=>allowedActions.includes(type)).map(type=><option key={type}>{type}</option>)}</select></label>
                  {item.action?.type==="reply"?<Field label="Reply text" value={item.action?.params?.text||""} onChange={value=>updateCardButton(index,buttonIndex,{action:{type:"reply",params:{text:value}}})}/>:null}
                  {item.action?.type==="url"?<Field label="HTTPS URL" value={item.action?.params?.url||""} onChange={value=>updateCardButton(index,buttonIndex,{action:{type:"url",params:{url:value}}})}/>:null}
                  {item.action?.type==="call"?<Field label="Phone number" value={item.action?.params?.phone||""} onChange={value=>updateCardButton(index,buttonIndex,{action:{type:"call",params:{phone:value}}})}/>:null}
                  {item.action?.type==="copy"?<Field label="Code" value={item.action?.params?.code||""} onChange={value=>updateCardButton(index,buttonIndex,{action:{type:"copy",params:{code:value}}})}/>:null}
                  <button type="button" className="nd-inline-remove" onClick={()=>updateCard(index,{buttons:(card.buttons||[]).filter((_,i)=>i!==buttonIndex)})}>Remove button</button>
                </div>)}
              </div>
              <button type="button" className="nd-inline-remove" onClick={()=>updateDraft(current=>({...current,message:{...current.message,cards:current.message.cards.filter((_,i)=>i!==index)}}))}>Remove card</button>
            </div>)}</>:null}
            {draft.message.type==="list"?<>
              <Field label="List title" value={draft.message.listTitle||""} onChange={value=>updateDraft(current=>({...current,message:{...current.message,listTitle:value}}))}/>
              <Field label="List button label (20 max)" value={draft.message.listButtonLabel||"Choose an option"} onChange={value=>updateDraft(current=>({...current,message:{...current.message,listButtonLabel:value}}))}/>
              <Title title="List rows" action="+ Add row" onAction={()=>updateDraft(current=>({...current,message:{...current.message,rows:[...(current.message.rows||[]),{id:"row-"+Date.now(),title:"Option",description:"Description",replyText:"Option"}]}}))}/>{(draft.message.rows||[]).map((row,index)=><div className="nd-chat-row-editor" key={row.id||index}><Field label="Row title (24 max)" value={row.title} onChange={value=>updateDraft(current=>({...current,message:{...current.message,rows:current.message.rows.map((item,i)=>i===index?{...item,title:value}:item)}}))}/><Field label="Description (72 max)" value={row.description} onChange={value=>updateDraft(current=>({...current,message:{...current.message,rows:current.message.rows.map((item,i)=>i===index?{...item,description:value}:item)}}))}/><Button variant="ghost" onClick={()=>updateDraft(current=>({...current,message:{...current.message,rows:current.message.rows.filter((_,i)=>i!==index)}}))}>Remove row</Button></div>)}</>:null}
            <Title title="Trigger"/>
            <label className="nd-field"><span>Trigger kind</span><select value={draft.trigger.kind} onChange={event=>updateDraft(current=>({...current,trigger:{...current.trigger,kind:event.target.value}}))}>{["postContext","keyword","firstMessage","afterHours"].map(type=><option key={type}>{type}</option>)}</select></label>
            {draft.trigger.kind==="postContext"?<>
              <Field label="Categories (comma separated)" value={(draft.trigger.categories||[]).join(", ")} onChange={value=>updateDraft(current=>({...current,trigger:{...current.trigger,categories:value.split(",").map(item=>item.trim()).filter(Boolean)}}))} placeholder="product, hotel, service"/>
              <Field label="Specific post IDs (optional)" value={(draft.trigger.postIds||[]).join(", ")} onChange={value=>updateDraft(current=>({...current,trigger:{...current.trigger,postIds:value.split(",").map(item=>item.trim()).filter(Boolean)}}))}/>
            </>:null}
            {draft.trigger.kind==="keyword"?<div className="nd-chat-keyword-editor">
              <label className="nd-field"><span>Keyword chips</span><div className="nd-chat-keyword-chip-wrap">{(draft.trigger.keywords||[]).map(keyword=><button type="button" key={keyword} onClick={()=>updateDraft(current=>({...current,trigger:{...current.trigger,keywords:current.trigger.keywords.filter(item=>item!==keyword)}}))}>{keyword} <span aria-hidden="true">×</span></button>)}</div></label>
              <div className="nd-chat-keyword-add"><input value={keywordInput} aria-label="Add keyword" placeholder="Type a keyword and press Add" onChange={event=>setKeywordInput(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();const value=keywordInput.trim();if(value){updateDraft(current=>({...current,trigger:{...current.trigger,keywords:[...current.trigger.keywords.filter(item=>normaliseTriggerText(item)!==normaliseTriggerText(value)),value]}}));setKeywordInput("");}}}}/><button type="button" onClick={()=>{const value=keywordInput.trim();if(value){updateDraft(current=>({...current,trigger:{...current.trigger,keywords:[...current.trigger.keywords.filter(item=>normaliseTriggerText(item)!==normaliseTriggerText(value)),value]}}));setKeywordInput("");}}}>Add</button></div>
            </div>:null}
            {draft.trigger.kind==="keyword"?<label className="nd-field"><span>Match mode</span><select value={draft.trigger.matchMode||"any"} onChange={event=>updateDraft(current=>({...current,trigger:{...current.trigger,matchMode:event.target.value}}))}>{["any","all","phrase","exact"].map(type=><option key={type}>{type}</option>)}</select></label>:null}
            <label className="nd-field"><span>Applies to</span><select value={draft.trigger.appliesTo||"allChats"} onChange={event=>updateDraft(current=>({...current,trigger:{...current.trigger,appliesTo:event.target.value}}))}><option value="allChats">All chats</option><option value="newChatsOnly">New chats only</option></select></label>
            <Field label="Cooldown (minutes)" type="number" value={String(draft.trigger.cooldownMinutes??10)} onChange={value=>updateDraft(current=>({...current,trigger:{...current.trigger,cooldownMinutes:Math.max(0,Number(value)||0)}}))}/>
            <Field label="Priority (1 runs first)" type="number" value={String(draft.priority)} onChange={value=>updateDraft(current=>({...current,priority:Math.max(1,Math.min(100,Number(value)||1))}))}/>
            {errors.map((error,index)=><small className="nd-chat-validation-error" key={index}>{error}</small>)}
            <div className="nd-chat-editor-actions"><Button variant="outline" onClick={saveDraft}>Save draft</Button>{draft.status==="published"?<Button variant="soft" onClick={unpublish}>Unpublish</Button>:<Button onClick={publishDraft}>Publish</Button>}</div>
            <div className="nd-chat-rollback"><b>Last published versions</b>{(draft.versions||[]).slice(-5).reverse().map(item=><div key={item.version}><span>Version {item.version}</span><button type="button" onClick={()=>{const result=rollbackButtonSet(studioAccountId,draft.id,item.version);if(result.ok){setSets(result.sets);setDraft(cloneValue(result.set));showNotice("Published version restored.");}}}>Rollback</button></div>)}</div>
          </Card>
          <Card className="nd-chat-test-panel">
            <Title title="Test as a customer"/>
            <Field label="Customer message" value={testMessage} onChange={setTestMessage}/>
            <label className="nd-field"><span>Post context</span><select value={testPostId} onChange={event=>setTestPostId(event.target.value)}><option value="">No attached post</option>{postsForTest.map(post=><option key={post.id} value={post.id}>{post.title||post.headline} · {post.type}</option>)}</select></label>
            <Button onClick={testTrigger}>Run test</Button>
            {testResult?<div className="nd-chat-test-result"><b>{testResult.name}</b><small>{testResult.reason}</small></div>:null}
          </Card>
        </div>:<Empty title="No button set selected" text="Create a set to start." action="New set" onAction={newSet}/>}
        <aside className="nd-chat-preview-column">
          <Title title={demoView==="Customer"?"Customer preview":"Owner preview"}/>
          <div className="nd-chat-preview-window"><div className="nd-chat-preview-head"><b>{demoView==="Customer"?"Customer conversation":(profileName||"Your business")}</b><small>Preview only · nothing is sent</small></div>
            {draft?renderBusinessMessage(draft.message,{products:getApprovedCatalogue(studioAccountId),onNotify:showNotice,onReply:text=>setTestMessage(text),onAction:()=>showNotice("Preview action only.")}):null}
          </div><small>Changes update in this preview as you edit.</small>
        </aside>
      </div>:null}
    </div>;
  }

  function Studio(){
    const sub=route.split("/")[2];
    if(sub==="chat-buttons")return <StudioChatButtons/>;
    const publishedPosts=postsAdded.filter(post=>post.status!=="draft"&&post.status!=="scheduled");
    const publishedProducts=productItems.filter(product=>product.status==="Published");
    if(!sub)return <div className="nd-page nd-business-studio-page">
      <Header title="Business Studio" subtitle="Manage your business activity." onMenu={()=>openSheet("menu")} onNew={()=>openSheet("new-message")} onMore={()=>openSheet("menu")}/>
      <Button variant="soft" onClick={()=>go("/studio/chat-buttons")}>Chat buttons & automations</Button>
      <div className="nd-stat-grid">{[["Published posts",publishedPosts.length],["Published products",publishedProducts.length],["Orders",orders.length],["Bookings",bookings.length]].map(([label,value])=><Card key={label}><small>{label}</small><b>{value}</b></Card>)}</div>
      <Title title="Needs attention"/>{orders.length||bookings.length?<div className="nd-list-row"><span>{orders.length} order requests · {bookings.length} booking requests</span><b>›</b></div>:<p className="nd-profile-section-empty">No pending activity yet.</p>}
      <Title title="Business modules"/><div className="nd-module-grid">{STUDIO_MODULES.map(module=><button key={module.id} onClick={()=>go("/studio/"+module.id)}><span>{module.icon}</span><b>{module.title}</b><small>{module.detail}</small></button>)}</div>
    </div>;
    if(sub==="products")return <div className="nd-page"><Header title="Products & catalogue" subtitle="Manage your products and their public visibility." action="+ Add" onAction={()=>{setProductForm({title:"",description:"",price:"",stock:"1",status:"Draft"});openSheet("product-editor");}}/>
      {productItems.map(product=><Card key={product.id}><div className="nd-row-between"><b>{product.title}</b><span className="nd-status">{product.status}</span></div><p>{product.category||"Product"} · {product.stock??0} in stock</p><strong><Money value={product.price}/></strong><Button variant="soft" onClick={()=>{setProductForm({title:product.title||"",description:product.description||"",price:String(product.price??""),stock:String(product.stock??1),status:product.status||"Draft"});openSheet("product-editor",{product});}}>Edit</Button></Card>)}
      {!productItems.length?<Empty title="No products yet" text="Add your first product to make it available on your profile." action="Add product" onAction={()=>{setProductForm({title:"",description:"",price:"",stock:"1",status:"Draft"});openSheet("product-editor");}}/>:null}
    </div>;
    if(sub==="agent")return <div className="nd-page"><Header title="AI sales agent" subtitle="You control what the agent can say and do." onBack={()=>go("/studio")} onNew={()=>openSheet("new-message")} onMore={()=>openSheet("menu")}/>
      <div className="nd-setting-row"><div><b>AI sales agent</b><small>Answer catalogue and policy questions.</small></div><Toggle checked={agentOn} onChange={setAgentOn}/></div>
      <Title title="Tone"/><div className="nd-choice-chips">{["Helpful","Professional","Friendly","Concise"].map(value=><Chip key={value} active={agentTone===value} onClick={()=>setAgentTone(value)}>{value}</Chip>)}</div>
      <Title title="Knowledge sources"/>{["Catalogue","Returns and delivery policies","Availability","Published website"].map(value=><div className="nd-setting-row" key={value}><b>{value}</b><Toggle checked={value!=="Published website"} onChange={()=>notify("Knowledge source changed.")}/></div>)}
      <Callout warning>The business retains control of prices, availability and fulfilment.</Callout>
      <Title title="Escalation rules"/>{["Customer asks for a human","Refund or complaint","Out-of-stock request","Custom product request"].map(value=><div className="nd-setting-row" key={value}><b>{value}</b><Toggle checked onChange={()=>notify("Escalation rule changed.")}/></div>)}
      <Button variant="soft" onClick={()=>chatItems[0]?openChat(chatItems[0]):notify("No conversations yet. Start a customer conversation to test the agent.")}>Test an existing conversation</Button>
    </div>;
    if(sub==="orders")return <div className="nd-page"><Header title="Orders & payments" subtitle="Order requests received by this account."/>
      <div className="nd-scroll-chips">{["All",...ORDER_STATUSES].filter((value,index,array)=>array.indexOf(value)===index).map(value=><Chip key={value} active={studioStatus===value} onClick={()=>setStudioStatus(value)}>{value}</Chip>)}</div>
      {orders.filter(order=>studioStatus==="All"||order.status===studioStatus).map(order=><Card key={order.id}><div className="nd-row-between"><b>{order.reference||order.id}</b><span className="nd-status">{order.status}</span></div><strong>{order.title}</strong><p>{order.account} · {order.customer}</p><Money value={order.amount}/><small>{order.deliveryArea} · {order.createdAt?new Date(order.createdAt).toLocaleString():""}</small></Card>)}
      {!orders.length?<Empty title="No orders yet" text="Order requests for your products will appear here."/>:null}
    </div>;
    if(sub==="bookings")return <div className="nd-page"><Header title="Bookings" subtitle="Booking and availability requests received by this account."/>
      {bookings.map(item=><Card key={item.id}><div className="nd-row-between"><b>{item.title}</b><span className="nd-status">{item.status}</span></div><p>{item.account}</p><p>{item.checkIn} — {item.checkOut} · {item.guests} guests</p></Card>)}
      {!bookings.length?<Empty title="No bookings yet" text="Booking requests will appear here."/>:null}
    </div>;
    if(sub==="content")return <div className="nd-page"><Header title="Content studio" subtitle="Your saved content drafts." onAction={()=>go("/create/media")} action="+ Create"/>
      {postDrafts.map(draft=><Card key={draft.id}><span className="nd-status">Draft</span><h3>{draft.title||draft.caption||"Untitled draft"}</h3><p>{draft.caption||"No caption added."}</p><Button variant="soft" onClick={()=>go("/create/details")}>Continue editing</Button></Card>)}
      {!postDrafts.length?<Empty title="No content drafts" text="Save a post draft and it will appear here." action="Create post" onAction={()=>go("/create/media")}/>:null}
    </div>;
    if(sub==="analytics")return <div className="nd-page"><Header title="Analytics" subtitle="Account activity totals. Detailed traffic analytics are not connected yet."/>
      <div className="nd-stat-grid">{[["Published posts",publishedPosts.length],["Reels",publishedPosts.filter(post=>post.format==="reel").length],["Products",publishedProducts.length],["Orders",orders.length],["Bookings",bookings.length]].map(([label,value])=><Card key={label}><small>{label}</small><b>{value}</b></Card>)}</div>
    </div>;
    return <div className="nd-page"><Header title="Studio integrations" subtitle="Connect the services your business uses."/><Button onClick={()=>go("/integrations")}>Open integrations and developer</Button></div>;
  }

  function CreatorSurface({handle:publicHandle,onChat,onBook,showDomainControls=false,preview=false}) {
  const name=profileName||"Creator";
  const subline=accountType==="Business"?"Business owner":"Creator & Designer";
  const items=preview?productItems:productItems.filter(p=>p.status==="Published");
  return <div className="nd-creator-store">
    <header className="nd-creator-web-header"><Wordmark/><span>@{publicHandle}</span></header>
    <section className="nd-creator-hero">
      <div className="nd-creator-identity">
        <span className="nd-creator-avatar">{profilePhoto?<img src={profilePhoto} alt={name+" avatar"}/>:initials}</span>
        <div><h1>{name}</h1><p>{subline} · Kigali, Rwanda</p></div>
      </div>
      <p className="nd-creator-bio">{profileBio||"Building digital spaces and custom experiences."}</p>
      <div className="nd-creator-stats"><span><b>24</b><small>Posts</small></span><span><b>536</b><small>Followers</small></span><span><b>965</b><small>Following</small></span></div>
      <div className="nd-creator-hero-actions">
        <button type="button" className="nd-creator-chat" onClick={onChat}><Icon name="chat" size={16}/> Chat on nodemia</button>
        <button type="button" className="nd-creator-book" onClick={onBook}><Icon name="calendar" size={16}/> Book Consultation</button>
      </div>
    </section>
    {showDomainControls?<div className="nd-domain-pills">
      <span><Icon name="globe" size={14}/> Custom Domain: {domainName}</span>
      <button type="button" onClick={()=>go("/publish/domain")}>Edit Custom Domain / DNS</button>
    </div>:null}
    
    <section className="nd-creator-section">
      <div className="nd-creator-section-title"><h2>Highlights</h2><button type="button" onClick={()=>notify("Highlight editor opened in the preview.")}>New</button></div>
      <div className="nd-creator-highlights">
        <div><span>＋</span><small>New</small></div>
        <div><span>✦</span><small>Work</small></div>
        <div><span>♫</span><small>Music</small></div>
      </div>
    </section>
    <section className="nd-creator-section nd-creator-products-section">
      <div className="nd-creator-section-title"><h2>Products</h2><span>{items.filter(p=>p.status==="Published").length} published</span></div>
      <div className="nd-creator-products">
        {items.map(p=><article className={"nd-creator-product "+(p.status==="Draft"?"is-draft":"")} key={p.id}>
          <div className={"nd-creator-product-art nd-product-art-"+p.id}><span>{p.id==="lamp"?"L":p.id==="chair"?"A":p.id==="tray"?"S":"N"}</span></div>
          <div className="nd-creator-product-copy">
            {p.status==="Draft"?<small className="nd-product-draft-label">Draft · not public</small>:null}
            <strong>{p.title}</strong>
            <b><Money value={p.price}/></b>
            <button type="button" disabled={p.status==="Draft"} onClick={onChat}>Ask about item</button>
          </div>
        </article>)}
      </div>
      {preview&&items.some(p=>p.status==="Draft")?<p className="nd-draft-note">Draft items are visible in this editor preview only. They are hidden from visitors until published.</p>:null}
    </section>
    <footer className="nd-creator-footer">© Nodemia · {publicHandle}.nodemia.com</footer>
  </div>;
}

function Publishing(){
  if(FLAGS.publishSite){
    const preflight=Array.isArray(siteState?.preflight)?siteState.preflight:[];
    const blockers=Number(siteState?.blockers)||0;
    const design={
      version:1,sections:siteSections,
      profile:{displayName:profileName,username:handle,bio:profileBio,avatarUrl:profilePhoto,accountType},
      seo:{title:profileName,description:profileBio,indexable:siteIndexable}
    };
    const selectedPosts=postsAdded.filter(post=>siteSelectedPostIds.includes(String(post.id)));
    const selectedProducts=productItems.filter(product=>siteSelectedProductIds.includes(String(product.id)));
    const api=async(path,method="GET",body=null)=>{
      const {data,error}=await supabase?.auth?.getSession?.()||{};
      const token=data?.session?.access_token;
      if(error||!token)throw new Error("Sign in again to manage your website.");
      const response=await fetch(path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(payload.error||"Website request failed.");
      return payload;
    };
    const refresh=async()=>{
      const result=await api("/api/sites/state");
      setSiteState(result);
      if(result.site?.draftSlug)setSiteSlug(result.site.draftSlug);
      if(result.draftDesign?.sections)setSiteSections(result.draftDesign.sections);
      return result;
    };
    const saveDraft=async()=>{
      const result=await api("/api/sites/draft","POST",{slug:siteSlug,design});
      await refresh();
      return result;
    };
    const saveContent=async()=>{
      await saveDraft();
      const posts=selectedPosts.map(post=>({
        id:post.id,title:post.title||post.headline||"Post",caption:post.caption||"",audience:post.audience||post.postOptions?.audience||"Everyone",
        media:Array.isArray(post.mediaItems)?post.mediaItems:Array.isArray(post.media)?post.media:post.mediaId?[{id:post.mediaId,kind:post.mediaType}]:[],
        links:Array.isArray(post.links)?post.links:[]
      }));
      const products=selectedProducts.map(product=>({
        id:product.id,title:product.title,description:product.description||"",price:product.price,
        stock:product.stock,currency:product.currency||"RWF",unit:product.unit||product.unitLabel||"",
        mediaId:product.mediaId||product.imageMediaId||"",imageUrl:product.imageUrl||"",links:product.links||[]
      }));
      await api("/api/sites/content","POST",{posts,products});
      return refresh();
    };
    const publishLive=async()=>{
      setSiteSaving(true);setSiteError("");setSiteNotice("");
      try{
        await saveContent();
        if(!sitePublishKeyRef.current)sitePublishKeyRef.current=window.crypto?.randomUUID?.()||("site-"+Date.now()+"-"+Math.random().toString(36).slice(2));
        await api("/api/sites/publish","POST",{slug:siteSlug,design,idempotencyKey:sitePublishKeyRef.current});
        await refresh();
        sitePublishKeyRef.current="";
        setSiteNotice("Website published.");
      }catch(error){setSiteError(error.message||"Website publishing failed.");}
      finally{setSiteSaving(false);}
    };
    const unpublish=async()=>{
      setSiteSaving(true);setSiteError("");
      try{await api("/api/sites/unpublish","POST",{});await refresh();setSiteNotice("Website unpublished.");}
      catch(error){setSiteError(error.message||"Could not unpublish website.");}
      finally{setSiteSaving(false);}
    };
    const rollback=async()=>{
      if(!siteRollbackId)return;
      setSiteSaving(true);setSiteError("");
      try{await api("/api/sites/rollback","POST",{versionId:siteRollbackId});await refresh();setSiteNotice("Previous version restored.");}
      catch(error){setSiteError(error.message||"Could not restore that version.");}
      finally{setSiteSaving(false);}
    };
    const addDomain=async()=>{
      setSiteSaving(true);setSiteError("");
      try{await saveDraft();const result=await api("/api/sites/domains","POST",{hostname:siteDomainInput});setSiteDomainInput("");await refresh();setSiteNotice("Domain added. Add its TXT record, then check DNS and HTTPS.");}
      catch(error){setSiteError(error.message||"Could not add the domain.");}
      finally{setSiteSaving(false);}
    };
    const verifyDomain=async(domainId)=>{
      setSiteSaving(true);setSiteError("");
      try{const result=await api("/api/sites/domains/verify","POST",{domainId});await refresh();setSiteNotice(result.ok?"Custom domain is active.":result.error||"Domain verification is still pending.");}
      catch(error){setSiteError(error.message||"Could not verify the domain.");}
      finally{setSiteSaving(false);}
    };
    const liveUrl=siteState?.liveUrl||"";
    const copyLive=()=>{if(liveUrl)navigator.clipboard?.writeText(liveUrl).then(()=>notify("Website link copied.")).catch(()=>notify("Could not copy website link."));};
    const openLive=()=>{if(liveUrl)window.open(liveUrl,"_blank","noopener,noreferrer");};
    const shareLive=()=>{if(liveUrl&&navigator.share)navigator.share({title:profileName||"Nodemia website",url:liveUrl}).catch(()=>{});};
    if(route==="/publish/domain")return <div className="nd-page nd-domain-setup nd-site-domain">
      <Header title="Custom domain" subtitle="Only server-confirmed DNS and HTTPS states are shown." onBack={()=>go("/publish")}/>
      <label>Domain name<input value={siteDomainInput} onChange={event=>setSiteDomainInput(event.target.value)} placeholder="www.example.com" autoCapitalize="none" spellCheck={false}/></label>
      <Button disabled={siteSaving||!siteDomainInput.trim()} onClick={addDomain}>Add custom domain</Button>
      {(siteState?.domains||[]).map(domain=><Card key={domain.id}>
        <div className="nd-row-between"><b>{domain.hostname}</b><span className="nd-status">{domain.status.replace("_"," ")}</span></div>
        <p>{domain.error||"Domain state will update after a server check."}</p>
        <p><b>TXT host</b><br/><code>_nodemia-verification.{domain.hostname}</code></p>
        <p><b>TXT value</b><br/><code>{domain.verify_token}</code></p>
        <p><b>DNS target</b><br/><code>{siteState?.domainTarget||"APP_HOST environment setting"}</code></p>
        <Button variant="outline" disabled={siteSaving||domain.status==="active"} onClick={()=>verifyDomain(domain.id)}>Check DNS and HTTPS</Button>
      </Card>)}
      <Button variant="soft" onClick={()=>go("/publish")}>Back to publishing</Button>
      {siteError?<p role="alert">{siteError}</p>:null}{siteNotice?<p role="status">{siteNotice}</p>:null}
    </div>;
    return <div className="nd-page nd-publish-page nd-site-publishing">
      <header className="nd-publish-toolbar"><button className="nd-publish-back" onClick={()=>go("/profile")} aria-label="Back to profile"><Icon name="back"/></button><div className="nd-publish-brand"><Wordmark/><small>Website publishing</small></div><div className="nd-publish-domain-card"><div><b>{siteState?.site?.status||"Draft"}</b><small>{liveUrl||siteState?.targetUrl||"Address is not confirmed yet."}</small></div><button type="button" disabled={siteSaving||!siteState||blockers>0||(siteState?.site?.status==="live"&&!siteState?.hasChanges)} onClick={publishLive}>{siteState?.site?.status==="live"?(siteState?.hasChanges?"Publish changes":"Already live"):"Publish Live"}</button></div></header>
      {liveUrl?<section className="nd-card nd-site-live-card"><b>Live at {liveUrl}</b><div className="nd-inline-actions"><Button onClick={copyLive}>Copy link</Button><Button variant="outline" onClick={openLive}>Open</Button><Button variant="soft" onClick={shareLive}>Share</Button></div></section>:null}
      <section className="nd-card nd-site-controls"><label>Website address<input value={siteSlug} maxLength={30} onChange={event=>setSiteSlug(event.target.value.toLowerCase())} autoCapitalize="none" spellCheck={false}/></label><div className="nd-inline-actions"><Button variant="outline" disabled={siteSaving} onClick={()=>{setSiteError("");saveDraft().then(()=>setSiteNotice("Website draft saved.")).catch(error=>setSiteError(error.message));}}>Save draft</Button><Button variant="outline" disabled={siteSaving} onClick={()=>go("/publish/domain")}>Custom domains</Button></div><label><input type="checkbox" checked={siteIndexable} onChange={event=>setSiteIndexable(event.target.checked)}/> Allow search engines to index this website</label></section>
      <section className="nd-card nd-site-controls"><b>Visible sections</b><div className="nd-site-section-options">{[["profile","Profile"],["about","About"],["posts","Posts"],["catalogue","Catalogue"],["contact","Contact"]].map(([id,label])=><label key={id}><input type="checkbox" checked={siteSections.includes(id)} onChange={event=>setSiteSections(rows=>event.target.checked?[...rows,id]:rows.filter(x=>x!==id))}/>{label}</label>)}</div></section>
      <section className="nd-card nd-site-content-picker"><b>Posts on website</b>{postsAdded.length?postsAdded.map(post=><label key={post.id}><input type="checkbox" checked={siteSelectedPostIds.includes(String(post.id))} onChange={event=>setSiteSelectedPostIds(rows=>event.target.checked?[...rows,String(post.id)]:rows.filter(id=>id!==String(post.id)))}/><span>{post.title||String(post.caption||"Post").slice(0,100)}</span></label>):<p>No account posts are available to select.</p>}<b>Approved catalogue items</b>{productItems.map(product=><label key={product.id}><input type="checkbox" checked={siteSelectedProductIds.includes(String(product.id))} onChange={event=>setSiteSelectedProductIds(rows=>event.target.checked?[...rows,String(product.id)]:rows.filter(id=>id!==String(product.id)))}/><span>{product.title} · {product.currency||"RWF"} {Number(product.price||0).toLocaleString("en")}</span></label>)}<Button variant="outline" disabled={siteSaving} onClick={()=>{setSiteSaving(true);setSiteError("");saveContent().then(()=>setSiteNotice("Selected website content saved.")).catch(error=>setSiteError(error.message)).finally(()=>setSiteSaving(false));}}>Save selected content</Button></section>
      <section className="nd-card nd-site-preflight"><div className="nd-row-between"><b>Preflight</b><span>{siteState?blockers+" blocker(s)":"Not checked"}</span></div>{preflight.length?preflight.map(item=><div className={"nd-site-preflight-row is-"+item.status} key={item.key}><span aria-hidden="true">{item.status==="pass"?"✓":item.status==="warning"?"!":"×"}</span><div><b>{item.label}</b><small>{item.detail}</small></div></div>):<p>Save the draft to run server-side checks.</p>}{siteError?<p role="alert">{siteError}</p>:null}{siteNotice?<p role="status">{siteNotice}</p>:null}</section>
      {siteState?.hasChanges?<p>{siteState.draftDiffCount} section or profile change(s) since the live version.</p>:null}
      <section className="nd-card nd-site-history"><b>Version history · last 10</b><select aria-label="Version to restore" value={siteRollbackId} onChange={event=>setSiteRollbackId(event.target.value)}><option value="">Choose a version</option>{(siteState?.versions||[]).map(version=><option key={version.id} value={version.id}>{new Date(version.created_at).toLocaleString()} · {version.summary||version.id.slice(0,8)}{version.isLive?" · Live":""}</option>)}</select><Button variant="outline" disabled={siteSaving||!siteRollbackId} onClick={rollback}>Roll back</Button>{siteState?.site?.status==="live"?<button type="button" className="nd-site-danger" disabled={siteSaving} onClick={unpublish}>Unpublish website</button>:null}</section>
      <section className="nd-card nd-site-publish-action"><b>Ready to publish?</b><p>Publishing uses the saved draft and owner-approved website content. The AI agent cannot publish on your behalf.</p><Button disabled={siteSaving||!siteState||blockers>0||(siteState?.site?.status==="live"&&!siteState?.hasChanges)} onClick={publishLive}>Publish to Web</Button></section>
      {siteSaving?<p role="status">Saving website changes…</p>:null}
    </div>;
  }
  if(route==="/publish/domain")return <div className="nd-page nd-domain-setup">
    <Header title="Custom domain" subtitle="Connect a domain you own." onBack={()=>go("/publish")}/>
    <Field label="Domain name" value={domainName} onChange={setDomainName}/>
    <div className="nd-steps">{["Domain","Verify","DNS","HTTPS"].map((x,i)=><span className={domainStep>=i?"is-active":""} key={x}>{i+1}. {x}</span>)}</div>
    <Card>
      <b>{["Add your domain","Verify ownership","Update DNS records","Connection status"][domainStep]}</b>
      <p>{["Enter the domain you control.","Add the TXT record shown below.","Add the DNS records with your provider.","DNS and HTTPS status have not been verified by Nodemia yet."][domainStep]}</p>
      {domainStep===1?<pre>TXT nodemia-verification=demo-8f40</pre>:null}
      {domainStep===2?<div className="nd-table"><b>Type</b><b>Name</b><b>Value</b><span>CNAME</span><span>www</span><span>sites.nodemia.com</span><span>TXT</span><span>@</span><span>nodemia-domain=demo</span></div>:null}
    </Card>
    <Callout warning>DNS records and status on this screen are illustrative demo values. Nodemia has not queried your DNS provider or issued an SSL certificate.</Callout>
    <div className="nd-inline-actions"><Button variant="outline" onClick={()=>setDomainStep(v=>Math.max(0,v-1))}>Back</Button><Button onClick={()=>setDomainStep(v=>Math.min(3,v+1))}>{domainStep===3?"Done":"Continue"}</Button></div>
    <Button variant="soft" className="nd-full" onClick={()=>go("/publish")}>Back to preview</Button>
  </div>;
  if(route==="/publish/preview")return <PublicSite handle={username} onChat={()=>{if(chatItems[0])openChat(chatItems[0]);else go("/messages");}}/>;
  const chatCreator=()=>{if(chatItems[0]){setContextPost(null);openChat(chatItems[0]);}else go("/messages");};
  const bookCreator=()=>notify("Booking requests are a visual preview only; connect a booking provider to accept real bookings.");
  const publishNotice=()=>notify("Live publishing is not connected yet. Complete real DNS/SSL verification and connect the publishing backend first.");
  return <div className="nd-page nd-publish-page">
    <div className="nd-publish-statusbar">
      <div><Icon name="info" size={16}/><span>Reviewing preview for <b>{domainName}</b> before publishing. All changes remain staged.</span></div>
      <span className="nd-publish-status-pending">DNS &amp; SSL not verified</span>
    </div>
    <header className="nd-publish-toolbar">
      <button className="nd-publish-back" onClick={()=>go("/profile")} aria-label="Back to profile"><Icon name="back"/></button>
      <div className="nd-publish-brand"><Wordmark/><small>Domain Preview · Publishing Draft</small></div>
      <div className="nd-publish-domain-card">
        <div><b>{domainName}</b><small>Verification required</small></div>
        <button type="button" onClick={publishNotice}>Publish Live</button>
      </div>
    </header>
    <div className="nd-publish-device-switch">
      <button className={publishDevice==="mobile"?"is-active":""} onClick={()=>setPublishDevice("mobile")}><Icon name="smartphone" size={16}/> Mobile Preview</button>
      <button className={publishDevice==="desktop"?"is-active":""} onClick={()=>setPublishDevice("desktop")}><Icon name="monitor" size={16}/> Desktop Preview</button>
    </div>
    <section className={"nd-publish-preview-stage "+(publishDevice==="desktop"?"is-desktop":"is-mobile")}>
      <div className="nd-publish-device">
        <div className="nd-publish-device-top"><span/><i/><span/></div>
        <div className="nd-publish-device-screen">
          <CreatorSurface handle={username} onChat={chatCreator} onBook={bookCreator} showDomainControls preview/>
        </div>
      </div>
      <p className="nd-publish-device-caption">{publishDevice==="mobile"?"Mobile preview · 390 × 844":"Desktop preview · responsive layout"}</p>
    </section>
    <footer className="nd-publish-footer">
      <div><b>Ready to publish to: {domainName}</b><small>Subdomain: {username}.nodemia.com · DNS and SSL verification still required.</small></div>
      <div className="nd-publish-footer-actions">
        <button className="is-primary" onClick={publishNotice}><Icon name="check" size={15}/> Publish to Web</button>
        <button onClick={()=>go("/customize")}>Edit Customizations</button>
        <button onClick={()=>go("/settings")}>Settings</button>
      </div>
    </footer>
  </div>;
}

function PublicSite({handle:publicHandle,onChat}){
  const onBook=()=>notify("Booking requests are a preview only; connect a booking provider before accepting appointments.");
  return <div className="nd-public-page nd-live-creator-page">
    <CreatorSurface handle={publicHandle} onChat={onChat} onBook={onBook}/>
  </div>;
}

  function Import(){return <div className="nd-page"><Header title="Import a website" subtitle="Import only content you own or may use."/><Field label="Website URL" value={importUrl} onChange={setImportUrl} placeholder="https://example.com"/><Card><Title title="1. Verify ownership"/><p>Choose an ownership proof: HTML meta tag, sitemap, official API or authorized connector.</p><Button onClick={()=>{if(!importUrl.startsWith("https://"))notify("Enter a valid HTTPS URL.");else{setImportVerified(true);notify("Ownership marked verified in demo.");}}}>Verify website</Button><span className="nd-status">{importVerified?"Verified · demo":"Needs verification"}</span></Card><Card><Title title="2. AI scan"/><Callout warning>Unverified websites are not scanned. This prototype does not crawl external pages.</Callout><Button disabled={!importVerified} onClick={()=>setImportScanned(true)}>Start mock scan</Button>{importScanned?<div className="nd-progress-meter"><i/></div>:null}<small>Respects robots rules and site terms; no external site has been fetched.</small></Card>{importScanned?<><Title title="3. Asset picker"/>{["Homepage hero image","Minimal desk lamp","About page photograph"].map(x=><div className="nd-setting-row" key={x}><label><input type="checkbox" defaultChecked/> {x}</label><small>Source URL retained · Attribution required</small></div>)}<Title title="4. Draft posts"/><Card><b>Draft from imported content</b><p>Nothing publishes without approval.</p><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Approve imported draft",risk:"No imported content is published before approval."})}>Approve</Button><Button variant="outline" onClick={()=>notify("Draft editor opened.")}>Edit</Button><Button variant="ghost" onClick={()=>notify("Draft discarded.")}>Discard</Button></div></Card><div className="nd-setting-row"><b>Keep approved price and availability in sync</b><Toggle checked={false} onChange={()=>notify("Sync is a mock control.")}/></div></>:null}</div>;}

  function Integrations(){const id=route.split("/")[2];const map={connected:"Connected",api:"API and keys",webhooks:"Webhooks",mcp:"MCP",extensions:"Extensions",secrets:"Secrets",audit:"Audit",consent:"OAuth consent"};const cur=map[id]||integrationTab;return <div className="nd-page"><Header title="Integrations & developer" subtitle="Scoped, visible and revocable access."/><div className="nd-scroll-chips">{INTEGRATION_TABS.map(x=><Chip key={x} active={integrationTab===x} onClick={()=>{setIntegrationTab(x);go("/integrations/"+({"Connected":"connected","API and keys":"api","Webhooks":"webhooks","MCP":"mcp","Extensions":"extensions","Secrets":"secrets","Audit":"audit"}[x]));}}>{x}</Chip>)}</div><Callout warning>A public profile URL is not authorization. Private messages and customer data require sign-in and explicit permission.</Callout>{cur==="OAuth consent"?<><Card><b>Studio Connector</b><p>Review exactly what this app is requesting before connecting it to Nodemia.</p></Card><Title title="Public scopes · read only"/>{["Public profile","Published posts","Public product catalogue"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><span className="nd-status">Read</span></div>)}<Title title="Private scopes"/><Callout warning>Messages, drafts, customer records, commerce and files are private. Enable each scope only when required. Public access does not imply private authorization.</Callout>{["Messages","Drafts","Customer records","Commerce and orders","Private files"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={false} onChange={()=>notify(x+" scope toggled for review.")}/></div>)}<Title title="Permission expiry"/><div className="nd-choice-chips">{["24 hours","7 days","30 days"].map(x=><Chip key={x} onClick={()=>notify("Expiry set to "+x+".")}>{x}</Chip>)}</div><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Allow Studio Connector",risk:"Grant only explicitly selected scopes. Access can be revoked later."})}>Allow</Button><Button variant="outline" onClick={()=>go("/integrations")}>Deny</Button></div></>:cur==="Connected"?<>{CONNECTIONS.map(c=><Card key={c.id}><div className="nd-row-between"><b>{c.name}</b><span className="nd-status">{c.status}</span></div><p>{c.scope}</p><small>Last used: {c.used}</small><div className="nd-inline-actions"><Button variant="soft" onClick={()=>go("/integrations/consent")}>Review</Button><Button variant="outline" onClick={()=>openSheet("approval",{title:"Revoke "+c.name,risk:"Revoking access stops this integration from accessing the selected scopes."})}>Revoke</Button></div></Card>)}</>:cur==="API and keys"?<><Card><b>Public API</b><p>GET /v1/public/profile · Public profile and published content.</p><b>Private API</b><p>GET /v1/private/messages · Requires authenticated identity and explicit scopes.</p></Card><Title title="Scoped tokens"/><Card><b>nodemia-demo-token</b><small>profile:read · content:read · Expires in 7 days</small><Button variant="outline" onClick={()=>notify("Token revoked in demo.")}>Revoke token</Button></Card><div className="nd-progress-meter"><i/></div></>:cur==="Webhooks"?<><Field label="Endpoint URL" value={importUrl} onChange={setImportUrl} placeholder="https://your-service.example/webhook"/><Title title="Events"/>{["New enquiry","New order","New booking"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked onChange={()=>notify(x+" event toggled.")}/></div>)}<Card><small>Signing secret</small><b>whsec_••••••••••••</b><p>Masked; never exposed in client code.</p></Card>{["200 · order.created","202 · enquiry.created","500 · booking.created"].map(x=><div className="nd-list-row" key={x}>{x}<button onClick={()=>notify("Webhook retry queued in demo.")}>Retry</button></div>)}</>:cur==="MCP"?<><Field label="MCP server URL" value={importUrl} onChange={setImportUrl}/><Title title="Exposed tools"/>{["search_catalogue","check_availability","create_draft"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={x!=="create_draft"} onChange={()=>notify(x+" permission changed.")}/></div>)}<Card><b>Connected AI clients</b><p>nodemia AI · Local test client</p></Card></>:cur==="Extensions"?<>{["Catalogue Sync · v1.2.0","Booking Helper · v0.8.4"].map(x=><Card key={x}><div className="nd-row-between"><b>{x}</b><span className="nd-status">Sandboxed</span></div><p>CPU 14% · Memory 96 MB · Exec 82 ms · Storage 12 MB · Network egress 0 MB · API rate 8/min</p><small>Outbound allow-list: api.nodemia.com</small><div className="nd-inline-actions"><Button variant="soft" onClick={()=>notify("Extension disabled.")}>Disable</Button><Button variant="outline" onClick={()=>notify("Previous version restored.")}>Roll back</Button><Button variant="ghost" onClick={()=>notify("Extension uninstalled.")}>Uninstall</Button></div></Card>)}</>:cur==="Secrets"?<><Card><b>Secrets vault</b><p>Secrets are stored in a vault and never exposed to client code or AI prompts.</p></Card>{["PAYMENT_PROVIDER_KEY","WEBHOOK_SIGNING_SECRET","STORE_SYNC_TOKEN"].map(x=><div className="nd-list-row" key={x}>{x}<span>••••••••••••</span></div>)}</>:<>{["Permission grant · public content read · 10:23","Tool call · catalogue search · 09:44","Admin change · AI agent enabled · Yesterday"].map(x=><div className="nd-list-row" key={x}>{x}<small>Actor: Ba Rouk</small></div>)}</>}</div>;}

  async function saveProfileSettings(){
    const cleanName=String(profileName||"").trim()||"Your Name";
    const cleanWebsite=String(domainName||"").trim();
    setProfileName(cleanName);
    setDomainName(cleanWebsite);
    try{
      localStorage.setItem("nodemia.profileName",cleanName);
      localStorage.setItem("nodemia.profileWebsite",cleanWebsite);
      if(user?.id)localStorage.setItem("nodemia.profileSettingsOwner",String(user.id));
      localStorage.setItem("nodemia.profileBio",String(profileBio||"").trim().slice(0,60));
      localStorage.setItem("nodemia.profileShadowIntensity",String(profileShadowIntensity));
      localStorage.setItem("nodemia.profileShadowBlur",String(profileShadowBlur));
      localStorage.setItem("nodemia.profileGender",profileGender);
      localStorage.setItem("nodemia.showCommunityBadge",String(showCommunityBadge));
      localStorage.setItem("nodemia.aiProfileBadge",String(aiProfileBadge));
      localStorage.setItem("nodemia.showAccountSuggestions",String(showAccountSuggestions));
    }catch(error){}
    if(!supabase?.auth?.updateUser){
      notify("Profile settings saved on this device.");
      return;
    }
    try{
      const {error}=await supabase.auth.updateUser({data:{
        full_name:cleanName,
        username:String(handle||"").trim().toLowerCase(),
        bio:String(profileBio||"").trim().slice(0,60),
        website:cleanWebsite,
        avatar_url:profilePhoto,
        cover_photo_url:coverPhoto,
        gender:profileGender,
        account_type:accountType,
        mood_boards:moodBoards.slice(0,12).map(board=>({id:String(board.id||"").slice(0,60),name:String(board.name||"").trim().slice(0,40)})).filter(board=>board.name),
        highlights:[{id:"work",name:"Work",icon:"✦"},{id:"music",name:"Music",icon:"♫"}],
        show_community_badge:showCommunityBadge,
        ai_generated_profile_badge:aiProfileBadge,
        show_account_suggestions:showAccountSuggestions,
        profile_shadow_intensity:profileShadowIntensity,
        profile_shadow_blur:profileShadowBlur
      }});
      if(error){notify("Saved on this device. Account sync failed.");return;}
      const normalizedHandle=String(handle||"").trim().toLowerCase();
      if(user?.id&&supabase?.from&&/^[a-z0-9_]{3,24}$/.test(normalizedHandle)){
        const {error:profileError}=await supabase.from("profiles").update({username:normalizedHandle}).eq("id",user.id);
        if(profileError){notify("Profile saved, but its username could not be published.");return;}
      }
      notify("Profile settings updated.");
    }catch(error){
      notify("Saved on this device. Account sync failed.");
    }
  }

  function Settings(){const sub=route.split("/")[2];const groups=[["DISPLAY",[[ "desktop-mode","Desktop mode","Choose how this device opens Nodemia" ]]],["PREFERENCES",[["appearance","Appearance","Light or dark mode"],["audio-reuse","Allow audio reuse",audioReuseAllowed?"On":"Off"]]],["YOUR ACCOUNT",[["account","Nodemia Account","Password, security, personal details"],["privacy","Profile privacy","Public"],["close-friends","Close friends",String(createCloseFriends.length)]]],["HOW YOU USE NODEMIA",[["saved","Saved",""],["drafts","Drafts",String(postDrafts.length)],["scheduled","Scheduled",String(scheduledPosts.length)],["activity","Your activity",""],["notifications","Notifications",""],["ai-assistant","AI assistant",activeFeed]]],["YOUR INSIGHTS AND TOOLS",[["studio","Professional dashboard",""],["catalogue","Catalogue manager",""],["cart","Cart",String(cart.length)],["orders","Orders",String(orders.length)],["bookings","Bookings",String(bookings.length)],["analytics","Analytics",""],["publish","Publishing and domains",""],["domain","Domain",""],["connected-apps","Connected apps",""]]],["WHO CAN SEE YOUR CONTENT",[["privacy","Privacy",""],["followers","Followers",String(followerHandles.length)],["following","Following",String(Object.values(following).filter(Boolean).length)],["muted","Muted topics",String(mutedTopics.length)]]],["WHAT YOU SEE",[["favourites","Favourites",""],["content","Content preferences",""],["counts","Like and share counts",""],["language","Language",""],["accessibility","Accessibility",""]]],["ABOUT AND SUPPORT",[["help","Help",""],["about","About Nodemia",""],["terms","Terms of use",""],["policy","Privacy information",""]]],["YOUR DATA",[["export","Export your data",""]]]];const titles=Object.fromEntries(groups.flatMap(g=>g[1].map(r=>[r[0],r[1]])));if(sub==="audio-reuse")return <div className="nd-page nd-settings-page"><Header title="Allow audio reuse" onBack={()=>go("/settings")}/><p>When enabled, public videos from this account may be used as original audio by other people. Your own videos remain available to you.</p><div className="nd-setting-row"><div><b>Allow audio reuse</b><small>Default is on. Changes apply to future reuse.</small></div><Toggle checked={audioReuseAllowed} onChange={setAudioReuseAllowed}/></div></div>;if(sub==="appearance")return <div className="nd-page nd-settings-page nd-appearance-page"><Header title="Appearance" onBack={()=>go("/settings")}/><p>Choose the appearance used throughout Nodemia.</p><fieldset className="nd-appearance-options"><legend className="sr-only">Appearance</legend>{[["system","System","Follow your device setting"],["light","Light","Use the light theme"],["dark","Dark","Use the dark theme"]].map(([value,label,detail])=><label key={value} className={"nd-appearance-option"+(appearance===value?" is-selected":"")}><input type="radio" name="nodemia-theme" value={value} checked={appearance===value} onChange={()=>{try{window.localStorage.setItem("nodemia.theme",value);window.localStorage.setItem("nodemia.appearance",value);}catch(error){}setAppearance(value);}}/><span><b>{label}</b><small>{detail}</small></span></label>)}</fieldset></div>;if(sub==="profile")return <div className="nd-page nd-settings-page nd-edit-profile-settings">
    <Header title="Edit profile" onBack={()=>go("/profile")}/>
    <div className="nd-settings-two-column nd-edit-profile-layout">
      <main className="nd-settings-detail nd-profile-edit-container">
        <section className="nd-profile-edit-preview-card" aria-label="Live profile preview" style={{"--profile-shadow-opacity":profileShadowIntensity/100}}>
          <div className="nd-profile-edit-card-shadow" aria-hidden="true" style={{backgroundImage:`url("${profilePhoto}")`,opacity:profileShadowIntensity/100,filter:`blur(${profileShadowBlur}px) saturate(1.4)`}}/>
          <div className="nd-profile-edit-avatar-wrap">
            <img className="nd-profile-edit-avatar" src={profilePhoto} alt="Profile photo preview"/>
          </div>
          <div className="nd-profile-edit-preview-info">
            <h2 className="nd-profile-edit-name-preview">{profileName.trim()||"Your Name"}</h2>
            <p className="nd-profile-edit-bio-preview">{String(profileBio||"").trim()||"Add a short bio"}</p>
            <p className="nd-profile-edit-handle-preview">@{username}</p>
          </div>
        </section>

        <section className="nd-profile-edit-form-group" aria-labelledby="nd-profile-photo-heading">
          <h2 id="nd-profile-photo-heading" className="nd-profile-edit-label">Profile photo</h2>
          <div className="nd-profile-edit-photo-controls">
            <input id="nd-photo-profile-gallery" className="nd-hidden-file" type="file" accept="image/*" onChange={e=>handlePhotoFile("profile",e)}/>
            <Button type="button" variant="soft" onClick={()=>openPhotoPicker("profile","gallery")}>Change photo</Button>
            <span className="nd-profile-edit-sub-label">Any image format supported</span>
          </div>
        </section>

        <section className="nd-profile-edit-form-group">
          <label className="nd-profile-edit-label" htmlFor="nd-profile-name">Profile name</label>
          <input id="nd-profile-name" name="profileName" type="text" autoComplete="name" value={profileName} placeholder="Enter your name" onChange={event=>setProfileName(event.target.value)}/>
        </section>

        <section className="nd-profile-edit-form-group">
          <label className="nd-profile-edit-label" htmlFor="nd-profile-bio">Bio</label>
          <input id="nd-profile-bio" name="profileBio" type="text" maxLength={60} value={profileBio} placeholder="A few words about you" onChange={event=>setProfileBio(event.target.value)}/>
        </section>

        <section className="nd-profile-edit-form-group">
          <label className="nd-profile-edit-label" htmlFor="nd-profile-website">Website</label>
          <input id="nd-profile-website" name="website" type="text" autoComplete="url" value={domainName} placeholder="Your website or portfolio link" onChange={event=>setDomainName(event.target.value)}/>
        </section>

        <section className="nd-profile-edit-form-group" aria-labelledby="nd-profile-shadow-heading">
          <h2 id="nd-profile-shadow-heading" className="nd-profile-edit-label">Background image shadow</h2>
          <div className="nd-profile-shadow-box">
            <div className="nd-profile-shadow-control">
              <div className="nd-profile-shadow-row">
                <label htmlFor="nd-profile-shadow-intensity">Shadow intensity</label>
                <output id="nd-profile-shadow-intensity-value" htmlFor="nd-profile-shadow-intensity">{profileShadowIntensity}%</output>
              </div>
              <input id="nd-profile-shadow-intensity" type="range" min="0" max="100" step="1" value={profileShadowIntensity} onChange={event=>setProfileShadowIntensity(Number(event.target.value))}/>
            </div>
            <div className="nd-profile-shadow-control">
              <div className="nd-profile-shadow-row">
                <label htmlFor="nd-profile-shadow-blur">Glass blur</label>
                <output id="nd-profile-shadow-blur-value" htmlFor="nd-profile-shadow-blur">{profileShadowBlur}px</output>
              </div>
              <input id="nd-profile-shadow-blur" type="range" min="8" max="60" step="1" value={profileShadowBlur} onChange={event=>setProfileShadowBlur(Number(event.target.value))}/>
            </div>
          </div>
        </section>

        <Button variant="outline" className="nd-full nd-profile-edit-share" onClick={async()=>{const url=window.location.origin+"/#/u/"+encodeURIComponent(username);try{if(navigator.share){await navigator.share({title:profileName||username,url});}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);notify("Profile link copied.");}else notify("Sharing is unavailable on this device.");}catch(error){if(error?.name!=="AbortError")notify("Unable to share the profile link.");}}}>Share profile</Button>
        <Button className="nd-full nd-profile-edit-save" onClick={saveProfileSettings}>Save changes</Button>
      </main>
    </div>
  </div>;if(sub==="desktop-mode")return <div className="nd-page nd-settings-page"><Header title="Desktop mode" onBack={()=>go("/settings")}/><p className="nd-shell-mode-description">Choose the application shell for this device. Automatic detection uses mouse/trackpad hover and pointer capabilities and is locked until the next reload.</p><div className="nd-shell-mode-options"><Button onClick={()=>{try{localStorage.setItem("nodemia.shell","desktop");}catch(e){}window.location.reload();}}>Use desktop shell</Button><Button variant="outline" onClick={()=>{try{localStorage.setItem("nodemia.shell","mobile");}catch(e){}window.location.reload();}}>Use mobile shell</Button><Button variant="ghost" onClick={()=>{try{localStorage.removeItem("nodemia.shell");}catch(e){}window.location.reload();}}>Automatic detection</Button></div></div>;if(!sub)return <div className="nd-page nd-settings-page"><Header title="Settings and activity" onBack={()=>go("/profile")} onNew={()=>openSheet("new-message")} onMore={()=>openSheet("menu")}/><SearchBar value={search} onChange={setSearch} placeholder="Search settings"/>{groups.map(([group,rows])=>{const visible=rows.filter(r=>r.join(" ").toLowerCase().includes(search.toLowerCase()));return visible.length?<section className="nd-settings-group" key={group}><h3 className="t-section">{group}</h3>{visible.map(([id,label,value])=><button className="nd-settings-row t-row" key={id} onClick={()=>go(({studio:"/studio",publish:"/publish",integrations:"/integrations","connected-apps":"/integrations",notifications:"/notifications",saved:"/saved",drafts:"/drafts",scheduled:"/scheduled",catalogue:"/catalogue",cart:"/cart",orders:"/orders",bookings:"/bookings",analytics:"/analytics",domain:"/domain",followers:"/followers",following:"/following",help:"/help",about:"/about",terms:"/terms",policy:"/privacy",privacy:"/privacy","ai-assistant":"/ai","audio-reuse":"/settings/audio-reuse"}[id])||"/settings/"+id)}><span><b>{label}</b>{id==="account"?<small>Password, security, personal details, switching or adding business accounts</small>:null}</span>{value?<em className="t-value">{value}</em>:null}<strong>›</strong></button>)}</section>:null;})}<button className="nd-settings-logout" onClick={onSignOut}>Log out</button></div>;const title=titles[sub]||sub.replace(/-/g," ").replace(/^./,x=>x.toUpperCase());if(sub==="studio"){go("/studio");return null;}if(sub==="publish"){go("/publish");return null;}if(sub==="integrations"){go("/integrations");return null;}if(sub==="notifications"){go("/notifications");return null;}if(sub==="saved"){go("/saved");return null;}if(sub==="drafts"){go("/drafts");return null;}if(sub==="scheduled"){go("/scheduled");return null;}if(sub==="domain"){go("/domain");return null;}if(sub==="help"){go("/help");return null;}if(sub==="about"){go("/about");return null;}if(sub==="terms"){go("/terms");return null;}if(sub==="policy"){go("/privacy");return null;}if(sub==="ai-assistant"||sub==="ai"){go("/ai");return null;}if(sub==="connected-apps"){go("/integrations");return null;}if(sub==="catalogue"){go("/catalogue");return null;}if(sub==="orders"){go("/orders");return null;}if(sub==="bookings"){go("/bookings");return null;}if(sub==="analytics"){go("/analytics");return null;}if(sub==="followers"){go("/followers");return null;}if(sub==="following"){go("/following");return null;}if(sub==="export")return <div className="nd-page"><Header title="Export your data" onBack={()=>go("/settings")}/><Callout>Your account export can be requested here.</Callout><Button onClick={()=>notify("Export request recorded in this prototype.")}>Request export</Button></div>;return <div className="nd-page"><Header title={title} onBack={()=>go("/settings")}/><Card>{["Enable","Personalized recommendations","Show activity","Allow interactions"].map((x,i)=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={i!==1} onChange={()=>notify(x+" updated.")}/></div>)}</Card><Callout>These settings are prototype controls.</Callout></div>;}function Onboarding(){if(route==="/welcome")return <div className="nd-page nd-welcome"><Wordmark/><div className="nd-welcome-art">n.</div><h1>Your account.<br/>Your experience.<br/>Your AI. Your connections.</h1><p>A social network where your profile can become a programmable storefront.</p><Button className="nd-full" onClick={()=>go("/onboarding/type")}>Continue with phone / email ↗</Button><Button variant="outline" className="nd-full" onClick={onSignOut}>Log in</Button></div>;
    const step=route.split("/")[2];if(step==="type")return <div className="nd-page"><Header title="Choose your account" subtitle="You can add another account later."/><div className="nd-choice-grid">{["Individual","Business"].map(x=><button className={accountType===x?"is-selected":""} key={x} onClick={()=>setAccountType(x)}><Avatar initials={x==="Individual"?"BR":"MS"} tone={x==="Individual"?"sunset":"forest"} size="xl"/><b>{x}</b><small>{x==="Individual"?"Creator, friend, portfolio":"Storefront, bookings, AI sales agent"}</small></button>)}</div><Button className="nd-full" onClick={()=>go("/onboarding/handle")}>Continue</Button></div>;
    if(step==="handle")return <div className="nd-page"><Header title="Choose your handle"/><Field label="Your handle" value={handle} onChange={setHandle} hint="Availability is simulated in this demo."/><div className="nd-handle-preview">{handle||"yourname"}<b>.nodemia.com</b></div><Button className="nd-full" onClick={()=>go("/onboarding/interests")}>Check and continue</Button></div>;
    if(step==="interests")return <div className="nd-page"><Header title="What are you into?" subtitle="Select interests to seed your first feed."/><div className="nd-choice-chips">{INTERESTS.map(x=><Chip key={x} active={interestList.includes(x)} onClick={()=>setInterestList(v=>v.includes(x)?v.filter(y=>y!==x):[...v,x])}>{x}</Chip>)}</div><Button className="nd-full" onClick={()=>go("/onboarding/profile")}>Continue</Button></div>;
    return <div className="nd-page"><Header title="Describe your profile" subtitle="Nodemia AI can propose a profile layout."/><Field label="Describe yourself or your business" value={aiPrompt} onChange={setAiPrompt} multiline placeholder="I'm a designer in Kigali who builds digital products…"/><Callout>AI proposes profile changes. You review and approve every update before it goes live.</Callout><Button onClick={()=>go("/customize")}>Build my profile with AI</Button><Button variant="ghost" onClick={()=>go("/home")}>Skip for now</Button></div>;}

  function Saved(){
    const rows=allPosts.filter(post=>canSeePost(post)&&!!saved[post.id]&&(filter==="All"||(filter==="Reels"?(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl):!(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl))));
    return <div className="nd-page nd-saved-page"><Header title="Saved" subtitle="Only you can see what you’ve saved." onBack={()=>go("/profile")}/>
      <div className="nd-scroll-chips">{["All","Posts","Reels"].map(value=><Chip key={value} active={filter===value} onClick={()=>setFilter(value)}>{value}</Chip>)}</div>
      {rows.length?rows.map(post=><PostCard key={post.id} post={post} mediaItems={mediaItems} liked={!!liked[post.id]} saved={!!saved[post.id]} following={following} onToggleSaved={(id,value)=>setSaved(rows=>({...rows,[id]:value}))} onLike={toggleLike} onComments={item=>openSheet("comments",{post:item})} onShare={item=>openShareSheet({type:item.type==="product"||item.type==="hotel"?"product":"post",id:item.id,post:item})} onMenu={openPostMenu} onAction={postAction} onAsk={askPost} onVote={votePoll} viewerId={storageAccountId} isOwnPost={isOwnPost} onMediaDimensions={storePostMediaDimensions}/>):<Empty title="Nothing saved yet" text="Save posts and reels to keep them here. Only you can see this collection." action="Explore" onAction={()=>go("/explore")}/>}
    </div>;
  }

  function ExtraPages(){
    const path=routePath;
    const segment=decodeURIComponent(path.split("/").slice(2).join("/")||"");
    const goBack=()=>go("/settings");
    const renderPosts=rows=>rows.map(post=><PostCard key={post.id} post={post} mediaItems={mediaItems} liked={!!liked[post.id]} saved={!!saved[post.id]} following={following} onToggleSaved={(id,value)=>setSaved(rows=>({...rows,[id]:value}))} onLike={toggleLike} onComments={item=>openSheet("comments",{post:item,replyTag:item.prompt?.text||""})} onShare={item=>openShareSheet({type:item.type==="product"||item.type==="hotel"?"product":"post",id:item.id,post:item})} onMenu={openPostMenu} onAction={postAction} onAsk={askPost} onVote={votePoll} onOpenReels={openReelsFromPost} viewerId={storageAccountId} isOwnPost={isOwnPost} onMediaDimensions={storePostMediaDimensions}/>);
    const personList=directoryPeople.filter(person=>!search||normalizeSearch((person.handle||"")+" "+(person.displayName||"")).includes(normalizeSearch(search)));
    if(path==="/followers"||path==="/following"){
      const list=path==="/followers"?directoryPeople.filter(person=>followerHandles.includes(person.handle)):directoryPeople.filter(person=>!!following[resolveFollowId(person.handle)]);
      const rows=list.filter(person=>!search||normalizeSearch(person.handle+" "+(person.name||"")).includes(normalizeSearch(search)));
      return <div className="nd-page nd-relationship-page"><Header title={path==="/followers"?"Followers":"Following"} onBack={()=>go("/profile")}/>
        <SearchBar value={search} onChange={setSearch} placeholder="Search people…" showClear={!!search} onClear={()=>setSearch("")}/>
        {rows.map(person=><div className="nd-person-list-row" key={person.handle}><Avatar initials={person.initials} tone={person.tone} size="md"/><button type="button" className="nd-person-list-copy" onClick={()=>go("/u/"+encodeURIComponent(person.handle))}><b>@{person.handle}</b><small>{person.displayName||person.handle}</small></button><Button variant={following[resolveFollowId(person.handle)]?"outline":"soft"} onClick={()=>toggleFollow(person.handle)}>{following[resolveFollowId(person.handle)]?"Following":"Follow"}</Button></div>)}
        {!rows.length?<Empty title={search?"No matches":"No people here yet"} text={path==="/followers"?"People who follow you will appear here.":"Accounts you follow will appear here."} action="Explore" onAction={()=>go("/explore")}/>:null}
      </div>;
    }
    if(path.startsWith("/u/"))return <Profile key={path} publicProfile publicHandle={segment.replace(/^@/,"")}/>;
    if(path==="/tagged"){
      const tagged=allPosts.filter(post=>canSeePost(post)&&(post.tags||[]).some(tag=>normalizeSearch(tag.handle||tag.id||tag)===normalizeSearch(username)||normalizeSearch(tag.id)===normalizeSearch(user?.id)));
      return <div className="nd-page"><Header title="Tagged" onBack={()=>go("/profile")}/>{tagged.length?renderPosts(tagged):<Empty title="No tagged posts yet" text="Posts that mention your Nodemia account will appear here." action="Explore" onAction={()=>go("/explore")}/>}</div>;
    }
    if(path==="/drafts"){
      return <div className="nd-page"><Header title="Drafts" onBack={goBack} subtitle="Saved post details from this account."/>
        {postDrafts.map(draft=><Card key={draft.id}><div className="nd-row-between"><b>{draft.title||draft.caption||"Untitled draft"}</b><span className="nd-status">Draft</span></div><small>{POST_TYPES[draft.type]?.label||draft.type} · {new Date(draft.updatedAt||Date.now()).toLocaleString()}</small><p>{draft.caption||"No caption yet."}</p><div className="nd-inline-actions"><Button onClick={()=>{setCreateType(draft.type||"ordinary");setCreateProductDisplayPlacement(draft.productDisplayPlacement==="details-below"?"details-below":"media-overlay");setEditingPostMedia(null);setCreateCaption(draft.caption||"");setCreateTitle(draft.title||"");setCreateLocation(draft.location||"");setCreatePrice(String(draft.price||""));setCreateStock(String(draft.stock||""));setCreateSong(draft.song||{title:"",url:""});setCreateTags(draft.tags||[]);setCreatePoll(draft.poll||{question:"",options:["",""],duration:"1 day"});setCreatePrompt(draft.prompt||"");setCreateVariants(draft.variants||"");setCreateAmenities(draft.amenities||[]);setCreateEventDate(draft.eventDate||"");setCreateTicketPrice(draft.ticketPrice||"");setCreateArtist(draft.artist||"");setCreateStartingPrice(draft.startingPrice||"");setCreateAiLabel(!!draft.aiAssisted);setCreateAudience(draft.audience||"Everyone");setCreateOptions(draft.options||createOptions);setSelectedMedia(draft.mediaIds||[]);setEditingDraftId(draft.id);go("/create/details");}}>Continue editing</Button><Button variant="outline" onClick={()=>setPostDrafts(rows=>rows.filter(item=>item.id!==draft.id))}>Delete draft</Button></div></Card>)}
        {!postDrafts.length?<Empty title="No drafts yet" text="Save a post as a draft to come back to it later." action="Create post" onAction={()=>openSheet("create")}/>:null}
      </div>;
    }
    if(path==="/scheduled"){
      return <div className="nd-page"><Header title="Scheduled" onBack={goBack} subtitle="Posts waiting for their scheduled time."/>
        {scheduledPosts.map(post=><Card key={post.id}><div className="nd-row-between"><b>{post.title||post.caption||"Scheduled post"}</b><span className="nd-status">Scheduled</span></div><small>{new Date(post.scheduledAt).toLocaleString()}</small><div className="nd-inline-actions"><Button onClick={()=>{const {scheduledAt,status,...publishedPost}=post;setPostsAdded(rows=>[...rows,{...publishedPost,status:"published",publishedAt:Date.now()}]);setScheduledPosts(rows=>rows.filter(item=>item.id!==post.id));notify("Post published.");}}>Publish now</Button><Button variant="outline" onClick={()=>setScheduledPosts(rows=>rows.filter(item=>item.id!==post.id))}>Cancel schedule</Button></div></Card>)}
        {!scheduledPosts.length?<Empty title="Nothing scheduled" text="Choose a future date in More options when creating a post." action="Create post" onAction={()=>openSheet("create")}/>:null}
      </div>;
    }
    if(path.startsWith("/audio")){
      const query=normalizeSearch(segment);
      const rows=allPosts.filter(post=>canSeePost(post)&&(post.song&&(!query||normalizeSearch([post.song.title,post.song.service,post.song.url].join(" ")).includes(query))||post.audio&&(!query||normalizeSearch([post.audio.id,post.audio.title,post.audio.artist].join(" ")).includes(query))));
      return <div className="nd-page"><Header title={segment||"Audio"} subtitle="Posts using this audio or song." onBack={()=>go("/explore")}/>{rows.length?renderPosts(rows):<Empty title="No posts use this audio yet" text="Choose audio or add a verified song link to a post to see it here." action="Explore" onAction={()=>go("/explore")}/>}</div>;
    }
    if(path.startsWith("/hashtag/")){
      const tag=normalizeSearch(segment.replace(/^#/,""));
      const rows=allPosts.filter(post=>canSeePost(post)&&(normalizeSearch([post.caption,post.title,post.headline].join(" ")).includes("#"+tag)||(post.hashtags||[]).some(item=>normalizeSearch(item)===tag)));
      return <div className="nd-page"><Header title={"#"+segment.replace(/^#/,"")} subtitle="Posts tagged with this topic." onBack={()=>go("/explore")}/>{rows.length?renderPosts(rows):<Empty title="No posts with this hashtag" text="When someone uses this hashtag, their public posts will appear here." action="Explore" onAction={()=>go("/explore")}/>}</div>;
    }
    if(path.startsWith("/place/")){
      const place=segment;
      const rows=allPosts.filter(post=>canSeePost(post)&&normalizeSearch(post.location||post.venue||"").includes(normalizeSearch(place)));
      return <div className="nd-page"><Header title={place} subtitle="Public posts from this place." onBack={()=>go("/explore")}/><Card><b>{place}</b><p>Discover posts, businesses and experiences associated with this place.</p></Card>{rows.length?renderPosts(rows):<Empty title="No posts from this place yet" text="New public posts with this location will appear here." action="Explore" onAction={()=>go("/explore")}/>}</div>;
    }
    if(path==="/orders"){
      return <div className="nd-page"><Header title="Orders" subtitle="Your locally saved order requests." onBack={goBack}/>
        {orders.map(order=><Card key={order.id}><div className="nd-row-between"><b>{order.reference}</b><span className="nd-status">{order.status}</span></div><strong>{order.title}</strong><p>{order.account} · {order.customer}</p><Money value={order.amount}/><small>{order.deliveryArea} · {new Date(order.createdAt).toLocaleString()}</small></Card>)}
        {!orders.length?<Empty title="No orders yet" text="Order requests you prepare from product posts will be listed here. Payments are not processed by this demo." action="Explore products" onAction={()=>go("/explore")}/>:null}
      </div>;
    }
    if(path==="/bookings"){
      return <div className="nd-page"><Header title="Bookings" subtitle="Your saved booking requests." onBack={goBack}/>
        {bookings.map(item=><Card key={item.id}><div className="nd-row-between"><b>{item.title}</b><span className="nd-status">{item.status}</span></div><p>{item.account}</p><p>{item.checkIn} — {item.checkOut} · {item.guests} guests</p></Card>)}
        {!bookings.length?<Empty title="No bookings yet" text="Booking requests created from hotel and service posts will appear here." action="Explore" onAction={()=>go("/explore")}/>:null}
      </div>;
    }
    if(path==="/catalogue"){go("/studio/products");return null;}
    if(path==="/analytics"){
      const products=allPosts.filter(post=>["product","hotel","service","education"].includes(post.type));
      return <div className="nd-page"><Header title="Analytics" subtitle="Counts calculated from your Nodemia workspace." onBack={()=>go("/studio")}/>
        <div className="nd-stat-grid">{[["Published posts",allPosts.length],["Products and services",products.length],["Saved items",Object.values(saved).filter(Boolean).length],["Scheduled posts",scheduledPosts.length],["Orders",orders.length],["Bookings",bookings.length]].map(([label,value])=><Card key={label}><small>{label}</small><b>{value}</b></Card>)}</div>
      </div>;
    }
    if(path==="/domain"){
      return <div className="nd-page"><Header title="Domain" subtitle="Manage the link connected to your Nodemia profile." onBack={()=>go("/settings")}/><Card><b>barouk.nodemia.com</b><p>Your profile domain is available in the current preview. DNS and SSL changes are managed from Publishing.</p><Button className="nd-full" onClick={()=>go("/publish")}>Open publishing settings</Button></Card></div>;
    }
    if(path==="/help"){
      return <div className="nd-page"><Header title="Help and support" onBack={()=>go("/settings")}/><Card><div className="prose"><b>Account and sign-in</b><p>Use Forgot password on the login screen to recover access with your account email.</p></div></Card><Card><div className="prose"><b>Posts and media</b><p>Photos and videos are selected from your device. Videos are limited to 90 seconds and up to 10 media items per post.</p></div></Card><Card><div className="prose"><b>Orders and bookings</b><p>Requests are saved in your account workspace. Payment and seller confirmation are not processed by this preview.</p></div></Card><Button variant="outline" className="nd-full" onClick={()=>openSheet("custom",{title:"Support request",render:()=> <div className="nd-support-request"><Field label="What do you need help with?" value={aiPrompt} onChange={setAiPrompt}/><Button className="nd-full" onClick={()=>{const text=aiPrompt.trim();if(!text){notify("Describe the issue first.");return;}navigator.clipboard?.writeText("Nodemia support request: "+text).then(()=>notify("Support request copied. Share it with the support team."));setSheet(null);}}>Copy support request</Button></div>})}>Contact support</Button></div>;
    }
    if(path==="/about"||path==="/terms"||path==="/privacy"){
      const copy=path==="/about"?["About Nodemia","Nodemia is a social space where people, creators and local businesses can share posts, stories, products and conversations. You control your audience and how your content is used."]:path==="/terms"?["Terms of use","Use Nodemia respectfully and only share content you have rights to publish. Business availability, prices and fulfilment are confirmed by the seller. Preview transactions are not processed as payments."]:["Privacy","Your Saved items, drafts, audience settings and workspace preferences are stored in your account-scoped app data. Close friends and audience settings are intended to limit post visibility in supported screens."];
      return <div className="nd-page"><Header title={copy[0]} onBack={()=>go("/settings")}/><Card><div className="prose"><p>{copy[1]}</p></div></Card></div>;
    }
    return <div className="nd-page"><Header title="Page not found" onBack={()=>go("/home")}/><Empty title="This page doesn’t exist" text="The link may be outdated or the page may have moved." action="Go home" onAction={()=>go("/home")}/><Button variant="outline" className="nd-full" onClick={()=>go("/explore")}>Explore Nodemia</Button></div>;
  }

  function Cart(){
    const total=cart.reduce((sum,item)=>sum+Number(item.price||0),0);
    return <div className="nd-page"><Header title="Your cart" subtitle="Review items before checkout." onBack={()=>go("/home")}/>
      {cart.map((p,i)=><Card key={p.id+i}><div className="nd-row-between"><b>{p.title||p.headline}</b><button type="button" onClick={()=>setCart(rows=>rows.filter((_,index)=>index!==i))}>Remove</button></div><p>{p.account} · Qty 1</p><Money value={p.price||0}/></Card>)}
      {cart.length?<><Card><div className="nd-row-between"><b>Total</b><b><Money value={total}/></b></div></Card><Button className="nd-full" onClick={()=>openSheet("checkout",{post:cart[0],total})}>Checkout</Button><Callout warning>Payments are simulated. No payment provider is contacted.</Callout></>:<Empty title="Your cart is empty" text="Add a product from a post to keep it here while you browse." action="Explore products" onAction={()=>go("/explore")}/>}
    </div>;
  }

  const routePath=normalizeRoutePath(route).split("?")[0];
  useEffect(()=>{
    if(routePath!=="/reels"){
      document.body.classList.remove("nd-reels-active");
      document.documentElement.style.removeProperty("--nav-h");
      document.documentElement.style.removeProperty("--nr-nav-height");
      return;
    }
    document.body.classList.add("nd-reels-active");
    const root=document.documentElement;
    let frame=0;
    const measure=()=>{
      window.cancelAnimationFrame(frame);
      frame=window.requestAnimationFrame(()=>{
        const nav=document.querySelector(".nd-unified-nav-wrap");
        const height=nav?Math.ceil(nav.getBoundingClientRect().height):0;
        root.style.setProperty("--nav-h",height+"px");
        root.style.setProperty("--nr-nav-height",height+"px");
      });
    };
    measure();
    const nav=document.querySelector(".nd-unified-nav-wrap");
    const observer=typeof ResizeObserver!=="undefined"&&nav?new ResizeObserver(measure):null;
    observer?.observe(nav);
    window.addEventListener("resize",measure);
    return ()=>{
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize",measure);
      document.body.classList.remove("nd-reels-active");
      root.style.removeProperty("--nav-h");
      root.style.removeProperty("--nr-nav-height");
    };
  },[routePath]);
  useEffect(()=>{
    if(!routePath.startsWith("/chat/"))return;
    const appViewport=document.querySelector(".nd-app-viewport");
    if(appViewport)appViewport.scrollTop=0;
    const node=threadMessagesRef.current;
    if(!node)return;
    const frame=window.requestAnimationFrame(()=>{node.scrollTo({top:node.scrollHeight,behavior:"auto"});});
    return ()=>window.cancelAnimationFrame(frame);
  },[routePath,chatItems,contextPost]);

  useEffect(()=>{
    if(!routePath.startsWith("/chat/")){
      document.documentElement.style.removeProperty("--nd-chat-vh");
      document.documentElement.style.removeProperty("--nd-chat-vv-top");
      return;
    }
    const viewport=window.visualViewport;
    const syncViewport=()=>{
      document.documentElement.style.setProperty("--nd-chat-vh",(viewport?.height||window.innerHeight)+"px");
      document.documentElement.style.setProperty("--nd-chat-vv-top",(viewport?.offsetTop||0)+"px");
    };
    syncViewport();
    viewport?.addEventListener("resize",syncViewport);
    viewport?.addEventListener("scroll",syncViewport);
    window.addEventListener("resize",syncViewport);
    return ()=>{
      viewport?.removeEventListener("resize",syncViewport);
      viewport?.removeEventListener("scroll",syncViewport);
      window.removeEventListener("resize",syncViewport);
      document.documentElement.style.removeProperty("--nd-chat-vh");
      document.documentElement.style.removeProperty("--nd-chat-vv-top");
    };
  },[routePath]);

  useEffect(()=>()=>{window.clearTimeout(storyTapRef.current.timer);window.clearTimeout(storyBurstTimerRef.current);window.clearTimeout(storyHoldTimerRef.current);window.clearTimeout(storySwipeTimerRef.current);},[]);
  useEffect(()=>()=>{window.clearTimeout(storyTapRef.current.timer);},[story?.id]);

  useEffect(()=>{
    if(routePath==="/publish"){
      document.body.dataset.route="publish";
      setAssistantState("closed");
      setAssistantMenu(false);
      setSheet(null);
      setStory(null);
      setToast("");
      endHold();
    }else if(document.body.dataset.route==="publish"){
      delete document.body.dataset.route;
    }
    return ()=>{
      if(document.body.dataset.route==="publish")delete document.body.dataset.route;
    };
  },[routePath]);
  const referenceScreen = ["/home", "/profile", "/publish", "/reels"].includes(routePath);
  function Screen(){
    const devTypeQuery=typeof window!=="undefined"&&(new URLSearchParams(window.location.search).get("dev")==="1"||new URLSearchParams(String(window.location.hash).split("?")[1]||"").get("dev")==="1");
    if(routePath==="/dev/type"&&devTypeQuery)return <DevTypographyPage/>;
    if(referenceScreen)return <ReferenceExperience
      route={routePath}
      onNavigate={go}
      onOpenAI={openAssistant}
      onNotify={notify}
      onOpenSheet={ui.openSheet}
      onOpenDialog={ui.openDialog}
      onOpenMenu={ui.openMenu}
      onHomeMediaPicked={handleHomeMediaPicked}
      onOpenShare={openShareSheet}
      profileName={profileName}
      profileBio={profileBio}
      profileHandle={username}
      profilePhoto={profilePhoto}
      profileWebsite={domainName}
      profileProducts={productItems.filter(item=>item.status==="Published")}
      following={following}
      onToggleFollow={toggleFollow}
      followSuggestions={followSuggestions}
      feedModes={feedModes}
      activeFeed={activeFeed}
      onFeedChange={setActiveFeed}
      notifications={[...notificationRows,...NOTIFICATIONS].filter((item,index,all)=>all.findIndex(other=>other.id===item.id)===index)}
      onMarkNotificationRead={markNotificationRead}
      initialReelPost={reelStartPost}
      initialReelTime={reelStartPost?.startTime||0}
      onCloseReels={()=>{setReelStartPost(null);go(reelReturnRoute||"/home");window.requestAnimationFrame(()=>{const viewport=document.querySelector(".nd-app-viewport");if(viewport)viewport.scrollTop=reelReturnScrollTop;});}}
      savedPostIds={Object.keys(saved).filter(id=>saved[id])}
      onToggleSaved={(id,next)=>setSaved(rows=>({...rows,[id]:typeof next==="boolean"?next:!rows[id]}))}
      onOpenPostMenu={openPostMenu}
      onAddToCart={kind=>{const product=allPosts.find(item=>item.id===String(kind))||allPosts.find(item=>item.type===kind)||allPosts.find(item=>item.type==="product"||item.type==="hotel");if(product){setCart(rows=>[...rows,product]);notify(product.title+" added to cart.");}}}
      onCommerceAction={(item,action)=>{const post=item?.sourcePost||allPosts.find(row=>String(row.id)===String(item?.id))||allPosts.find(row=>String(row.account||"").toLowerCase()===String(item?.account||"").toLowerCase()&&row.type===item?.type);if(post)postAction(post,action);else notify("This post is no longer available.");}}
      onToggleSuggestionFollow={toggleSuggestionFollow}
      onDismissSuggestion={dismissSuggestion}
      onCloseSheet={()=>setSheet(null)}
      onChat={(target)=>{
        const query=String(target||"creator").trim().toLowerCase();
        const targetPost=allPosts.find(post=>[post.id,post.account,post.ownerHandle].some(value=>String(value||"").trim().toLowerCase()===query))
          ||allPosts.find(post=>String(post.type||"").toLowerCase()===query)
          ||allPosts[0];
        if(!targetPost)return;
        const accountName=targetPost.account||"Creator";
        const kind=["product","hotel","service","event","education","business"].includes(targetPost.type)?"business":"person";
        const conversationId=targetPost.conversationId||("account-"+String(targetPost.ownerHandle||accountName||targetPost.id).toLowerCase().replace(/[^a-z0-9]+/g,"-"));
        const seed={id:conversationId,name:accountName,initials:targetPost.initials||accountName.slice(0,2).toUpperCase(),tone:targetPost.tone||"mint",preview:targetPost.title?"Ask about "+targetPost.title:"Start a conversation",kind};
        let conversation=chatItems.find(item=>item.id===conversationId);
        if(!conversation){conversation={...seed,time:"Now",unread:0,messages:[]};setChatItems(rows=>[conversation,...rows]);}
        openChat(conversation,targetPost);
      }}
      stories={homeStories}
      moodBoards={moodBoards}
      moodBoardMedia={moodBoardMedia}
      mediaItems={mediaItems}
      studioLinkLabel="Business Studio"
      posts={feedPosts}
      savedPostItems={allPosts.filter(post=>!!saved[post.id])}
      taggedPostItems={allPosts.filter(post=>(post.tags||[]).some(tag=>(tag.handle||tag)===username))}
      onOpenTaggedPost={post=>openSheet("details",{post})}
      profilePostCount={allPosts.filter(post=>isOwnPost(post)).length}
      onOpenSavedPost={(post,anchor)=>post.openMenu?openPostMenu(post,anchor):openSheet("details",{post})}
      renderPost={post=><PostCard key={post.id} post={post} mediaItems={mediaItems} liked={!!liked[post.id]} saved={!!saved[post.id]} following={following} onToggleSaved={(id,value)=>setSaved(rows=>({...rows,[id]:value}))} videoMuted={homeVideoMuted} onVideoMute={setHomeVideoMuted} onLike={toggleLike} onComments={post=>openSheet("comments",{post,replyTag:post.prompt?.text||""})} onShare={post=>openShareSheet({type:post.type==="product"||post.type==="hotel"?"product":"post",id:post.id,post})} onMenu={openPostMenu} onAction={postAction} onAsk={askPost} onVote={votePoll} onOpenReels={openReelsFromPost} viewerId={storageAccountId} isOwnPost={isOwnPost} onMediaDimensions={storePostMediaDimensions}/>}
      onOpenStory={story=>openStoryGroup(story)}
      onAddStory={()=>startStoryPicker("home")}
      published={published}
      setPublished={setPublished}
    />;
    if(routePath==="/home")return Home();
    if(routePath==="/explore")return Explore();
    if(routePath==="/reels")return Reels();
    if(routePath==="/messages")return Messages();
    if(routePath.startsWith("/chat/"))return Thread();
    if(routePath==="/profile")return <Profile key="own-profile"/>;
    if(routePath.startsWith("/u/"))return <Profile key={routePath} publicProfile publicHandle={routePath.split("/")[2]||username}/>;
    if(routePath==="/notifications")return Notifications();
    if(routePath==="/saved")return Saved();
    if(routePath.startsWith("/onboarding/")||routePath==="/welcome")return Onboarding();
    if(routePath.startsWith("/create"))return Create();
    if(routePath==="/assistant")return <AssistantPage/>;
    if(routePath==="/ai")return Ai();
    if(routePath==="/customize")return Customize();
    if(routePath.startsWith("/studio"))return Studio();
    if(routePath.startsWith("/publish"))return Publishing();
    if(routePath==="/import")return Import();
    if(routePath.startsWith("/integrations"))return Integrations();
    if(routePath.startsWith("/settings"))return Settings();
    if(routePath==="/cart")return Cart();
    if(routePath==="/followers"||routePath==="/following"||routePath==="/tagged"||routePath==="/drafts"||routePath==="/scheduled"||routePath.startsWith("/audio")||routePath.startsWith("/hashtag/")||routePath.startsWith("/place/")||routePath==="/orders"||routePath==="/bookings"||routePath==="/analytics"||routePath==="/domain"||routePath==="/help"||routePath==="/about"||routePath==="/terms"||routePath==="/privacy"||routePath==="/catalogue")return ExtraPages();
    if(routePath.startsWith("/site/"))return PublicSite({handle:routePath.split("/")[2],onChat:()=>{if(chatItems[0])openChat(chatItems[0]);else go("/messages");}});
    return ExtraPages();
  }

  const mainTab=["/home","/reels","/messages","/profile"].includes(routePath);
  const sharedNavRoute=mainTab||routePath==="/publish";
  const hideNav=!routeReady||routePath==="/publish"||!sharedNavRoute||routePath.startsWith("/create")||routePath.startsWith("/chat/");
  const hideSidebar=routePath==="/welcome"||routePath.startsWith("/onboarding")||routePath.startsWith("/create")||routePath.startsWith("/studio/")||routePath.startsWith("/site/")||routePath==="/publish/preview";
  const navItems=[["home","Home","home"],["reels","Reels","reels"],["messages","Messages","send"],["search","Search","search"],["notifications","Notifications","heart"],["create","Create/Post","plus"]];
  function onViewportScroll(e){const top=e.currentTarget.scrollTop;if(["/home","/reels","/messages","/profile"].includes(routePath)&&scrolled!==(top>90))setScrolled(top>90);if(routePath==="/messages"&&top>0&&chatStoriesExpanded){setChatStoriesExpanded(false);const node=chatStoriesRef.current;if(node)node.style.setProperty("--p","0");}}
  function DesktopSidebar(){
    const toggle=()=>{
      const root=document.documentElement;
      if(window.matchMedia("(hover: hover) and (pointer: fine)").matches)return;
      const next=root.dataset.sidebar==="open"?"rail":"open";
      root.dataset.sidebar=next;
      setSidebarExpanded(next==="open");
    };
    const isActive=id=>id==="home"?routePath==="/home":id==="reels"?routePath==="/reels":id==="messages"?routePath==="/messages"||routePath.startsWith("/chat/"):id==="search"?routePath==="/explore":id==="notifications"?routePath==="/notifications":false;
    const navigate=id=>id==="create"?openSheet("create"):id==="search"?go("/explore"):id==="notifications"?go("/notifications"):go("/"+id);
    return <aside className="nd-desktop-sidebar">
      <div className="nd-sidebar-header"><span className="nd-sidebar-wordmark" aria-label="Nodemia">n.</span></div>
      <button type="button" className="nd-sidebar-collapse" aria-expanded={sidebarExpanded} aria-controls="nd-primary-navigation" aria-label={sidebarExpanded?"Collapse sidebar":"Expand sidebar"} onClick={toggle}><span><Icon name={sidebarExpanded?"arrowLeft":"arrowRight"} size={16}/></span></button>
      <nav id="nd-primary-navigation" aria-label="Primary">{navItems.map(([id,label,icon])=><button type="button" key={id} aria-label={label} className={isActive(id)?"is-active":""} aria-current={isActive(id)?"page":undefined} onClick={()=>navigate(id)}><Icon name={icon} size={20} filled={isActive(id)}/><span>{label}</span>{id==="notifications"&&unread.length?<i className="nd-sidebar-unread" aria-label={unread.length+" unread notifications"}/>:null}</button>)}</nav>
      <div className="nd-sidebar-bottom-group">
        <button type="button" className={"nd-sidebar-bottom-link"+(routePath==="/profile"||routePath.startsWith("/u/")?" is-active":"")} aria-label="Profile" aria-current={routePath==="/profile"?"page":undefined} onClick={()=>go("/profile")}><Icon name="user" size={20}/><span>Profile</span></button>
        <button type="button" className="nd-sidebar-bottom-link nd-sidebar-assistant" onClick={openAssistant} aria-label="Open AI assistant"><span className="nd-sidebar-ai-mark">n</span><span>AI assistant</span></button>
        <button type="button" className="nd-sidebar-bottom-link" aria-label="Menu/More" onClick={()=>openSheet("menu")}><Icon name="more" size={20}/><span>Menu/More</span></button>
      </div>
    </aside>;
  }
  return <main data-route={routePath==="/publish"?"publish":routePath} className={"nd-app-shell"+(sharedNavRoute?" nd-reference-shell":"")+(routePath==="/reels"?" nd-reels-shell":"")+(routePath.startsWith("/site/")||routePath==="/publish/preview"?" nd-public-shell":"")+(routePath.startsWith("/publish")?" nd-publish-shell":"")+(sidebarExpanded||sheet?.kind==="menu"?" nd-sidebar-expanded":"")+(hideSidebar?" nd-no-sidebar":"")}>
    {!hideSidebar?DesktopSidebar():null}
    <div className="nd-app-viewport" onScroll={onViewportScroll}><RouteErrorBoundary key={routePath} onError={e=>setGlobalError(e)} onRetry={()=>setGlobalError(null)} onHome={()=>go("/home")}>{Screen()}</RouteErrorBoundary></div>
    {!hideNav?<div className="nd-unified-nav-wrap"><nav className="nd-unified-bottom-nav" aria-label="Primary navigation">{[["home","Home","home",routePath==="/home"],["reels","Reels","reels",routePath==="/reels"],["messages","Messages","send",routePath==="/messages"||routePath.startsWith("/chat/")],["profile","Profile","user",routePath==="/profile"||routePath==="/publish"]].map(([id,label,icon,active])=><button key={id} type="button" className={active?"is-active":""} aria-label={label} aria-current={active?"page":undefined} onClick={()=>go("/"+id)}><Icon name={icon} size={24}/></button>)}<button type="button" className="nd-unified-ai" aria-label="Open nodemia AI" onClick={openAssistantFromTap} onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold} onContextMenu={e=>e.preventDefault()}><span>n</span></button></nav></div>:null}
    {overlayRoot?createPortal(<>
      {globalError?<div className="nd-global-error"><div className="nd-error-card"><b>Something went wrong</b><p>A rendering error stopped this screen. Retry it or return to Home.</p><button type="button" onClick={()=>{setGlobalError(null);window.location.reload();}}>Reload app</button><button type="button" onClick={()=>go("/home")}>Back to Home</button><button type="button" onClick={()=>navigator.clipboard?.writeText((globalError?.message||String(globalError))+"\\n"+(globalError?.stack||""))}>Copy error</button><pre>{globalError?.message||String(globalError)}\\n{globalError?.stack||""}</pre></div></div>:null}
      {popoverMenu?<MenuPopover menu={popoverMenu} onClose={closeMenu}/>:null}
      {anchoredMenu?<AnchoredMenuOverlay menu={anchoredMenu} onClose={closeAnchored}/>:null}
      {routePath!=="/publish"?Sheet():null}
      {routePath!=="/publish"?StoryViewer():null}
      {FLAGS.calls?<CallOverlay/>:null}

      {!story&&toast?<div className="nd-toast" role="status">{toast}</div>:null}
      {DESKTOP_MODE&&assistantMinimized&&routePath!=="/assistant"&&routePath!=="/publish"?<FloatingAssistantLauncher onOpen={reopenAssistant}/>:null}
      <span className="nd-sr-only" aria-live="polite" aria-atomic="true">{storyAnnouncement}</span>
      <span className="nd-sr-only" aria-live="polite" aria-atomic="true">{followAnnouncement}</span>
      <span className="nd-sr-only" aria-live="polite" aria-atomic="true">{attachmentAnnouncement}</span>
    </>,overlayRoot):null}
  </main>;
}

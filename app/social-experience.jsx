"use client";

import { Component, useEffect, useMemo, useRef, useState } from "react";
import {
  CHATS, COMMENTS, CONNECTIONS, DEMO_USER, FEED_MODES, INTEGRATION_TABS,
  INTERESTS, NOTIFICATIONS, ORDER_STATUSES, PEOPLE, POSTS, PRODUCTS, STUDIO_MODULES, STORIES,
} from "../lib/mock-data";


const PROFILE_PHOTO_SEED = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#F28C28"/><stop offset="1" stop-color="#F5B50A"/></linearGradient><linearGradient id="shirt" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0F5C42"/><stop offset="1" stop-color="#1F7A5C"/></linearGradient></defs><rect width="640" height="640" fill="url(#bg)"/><circle cx="500" cy="130" r="95" fill="#ffffff" opacity=".18"/><path d="M92 640c18-154 112-228 228-228s210 74 228 228" fill="url(#shirt)"/><ellipse cx="320" cy="278" rx="136" ry="160" fill="#8A5438"/><path d="M184 281c-28-152 51-219 148-219 104 0 158 76 129 223-28-47-58-82-117-94-66-14-106 18-160 90Z" fill="#17251e"/><path d="M268 309c15 12 30 18 52 18 22 0 38-6 53-18" fill="none" stroke="#542f25" stroke-width="12" stroke-linecap="round"/><circle cx="270" cy="261" r="10" fill="#17251e"/><circle cx="369" cy="261" r="10" fill="#17251e"/><path d="M278 368c24 26 64 28 88 0" fill="none" stroke="#fff1e3" stroke-width="12" stroke-linecap="round"/></svg>');
const OTHER_PROFILE_PHOTO = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1F7A5C"/><stop offset="1" stop-color="#0A2A1E"/></linearGradient></defs><rect width="640" height="640" fill="url(#bg)"/><circle cx="90" cy="120" r="110" fill="#E8F0EC" opacity=".14"/><path d="M80 640c24-160 110-226 240-226s216 66 240 226" fill="#F28C28"/><ellipse cx="320" cy="272" rx="135" ry="158" fill="#9b6549"/><path d="M180 268c-9-124 49-207 151-207 107 0 152 81 129 218-36-66-85-96-151-96-48 0-91 26-129 85Z" fill="#17251e"/><circle cx="271" cy="270" r="10" fill="#17251e"/><circle cx="370" cy="270" r="10" fill="#17251e"/><path d="M278 367c25 22 58 22 84 0" stroke="#542f25" stroke-width="12" fill="none" stroke-linecap="round"/></svg>');

function SearchBar({ value, onChange, placeholder = "Search", rightAction, rightLabel = "Open saved items" }) {
  const [draft,setDraft]=useState(value||"");
  useEffect(()=>{setDraft(value||"");},[value]);
  useEffect(()=>{if(draft===(value||""))return;const timer=setTimeout(()=>onChange(draft),160);return()=>clearTimeout(timer);},[draft,value,onChange]);
  return <div className="nd-search-line nd-stable-search"><Icon name="search"/><input key="stable-search-input" type="search" value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>onChange(draft)} placeholder={placeholder} autoComplete="off"/>{rightAction?<button type="button" onClick={rightAction} aria-label={rightLabel}><Icon name="bookmark"/></button>:null}</div>;
}
function CaptionField(props) { return <Field {...props}/>; }
function AIInput({ value, onChange }) {
  const [draft,setDraft]=useState(value||"");
  useEffect(()=>{setDraft(value||"");},[value]);
  useEffect(()=>{if(draft===(value||""))return;const timer=setTimeout(()=>onChange(draft),180);return()=>clearTimeout(timer);},[draft,value,onChange]);
  return <input key="stable-ai-input" type="text" value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>onChange(draft)} placeholder="Ask nodemia AI…" autoComplete="off"/>;
}
function CommentInput({ initials, onSubmit, onNotify }) {
  const [draft,setDraft]=useState("");
  function submit(e){e.preventDefault();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  return <div className="nd-comment-composer">
    <div className="nd-emoji-bar">{["❤️","🔥","👏","😂","⚽","✨"].map(x=><button type="button" key={x} onClick={()=>setDraft(v=>v+x)}>{x}</button>)}</div>
    <form className="nd-sheet-input" onSubmit={submit}><Avatar initials={initials} size="xs"/><input key="stable-comment-input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Add a comment…" autoComplete="off"/><button type="button" onClick={()=>onNotify("Image picker opened.")}><Icon name="image"/></button><button type="button" onClick={()=>onNotify("GIF picker opened.")}>GIF</button><button type="submit" className="nd-composer-send" aria-label="Post comment"><Icon name="send"/></button><button type="button" className="nd-composer-mic" aria-label="Voice input"><Icon name="mic"/></button></form>
  </div>;
}
function StoryReplyInput({ onSubmit }) {
  const [draft,setDraft]=useState("");
  function submit(e){e.preventDefault();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  return <form className="nd-story-reply-form" onSubmit={submit}><input key="stable-story-reply-input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Reply to story…" autoComplete="off"/><button type="submit" aria-label="Send story reply"><Icon name="send"/></button></form>;
}
function CommentSheet({ comments, initials, onAdd, onNotify }) {
  return <><div className="nd-comment-items">{comments.map(c=><div className="nd-comment" key={c.id}><Avatar initials={c.initials} tone={c.tone} size="xs"/><div><strong>@{c.handle} <small>{c.time}</small>{c.pinned?<span className="nd-comment-pin">⌖</span>:null}{c.author?<em>Author</em>:null}</strong><p>{c.text}</p><div><button type="button" onClick={()=>onNotify("Reply selected.")}>Reply</button><button type="button" onClick={()=>onNotify("Translation shown in demo.")}>See translation</button></div>{c.replies?.[0]?<aside>↳ @{c.replies[0].handle}: {c.replies[0].text}</aside>:null}{c.replies?.length>1?<button className="nd-more-replies" onClick={()=>onNotify("More replies expanded.")}>View {c.replies.length-1} more replies</button>:null}</div><button type="button" onClick={()=>onNotify("Comment liked.")}>♡ {c.likes}</button></div>)}</div><CommentInput initials={initials} onNotify={onNotify} onSubmit={onAdd}/></>;
}
function ChatComposer({ initialValue = "", onSubmit, onAttach, onCamera }) {
  const [draft,setDraft]=useState(initialValue);
  const cameraRef=useRef(null);
  useEffect(()=>{setDraft(initialValue||"");},[initialValue]);
  function submit(e){e.preventDefault();const text=draft.trim();if(!text)return;onSubmit(text);setDraft("");}
  const typed=!!draft.trim();
  return <form className={"nd-chat-composer"+(typed?" has-text":"")} onSubmit={submit}>
    <button type="button" className="nd-dm-camera" onClick={()=>cameraRef.current?.click()} aria-label="Open camera"><Icon name="camera"/></button>
    <input key="stable-chat-input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Message…" autoComplete="off"/>
    <div className="nd-dm-composer-tools"><button type="button" onClick={()=>onAttach("voice")} aria-label="Voice message"><Icon name="mic"/></button><button type="button" onClick={()=>cameraRef.current?.click()} aria-label="Choose from gallery"><Icon name="image"/></button><button type="button" onClick={()=>setDraft(v=>v+" ✨")} aria-label="Stickers"><Icon name="sticker"/></button><button type="button" onClick={()=>onAttach("more")} aria-label="More attachments"><Icon name="plus"/></button></div>
    <button className="nd-dm-send-text" type="submit" aria-label="Send message">Send</button>
    <input ref={cameraRef} className="nd-hidden-file" type="file" accept="image/*,video/*" multiple onChange={e=>{onCamera?.(e.target.files);e.target.value="";}}/>
  </form>;
}
function ProfileImage({ src, name, initials, tone="sunset", className="" }) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>{setFailed(false);},[src]);
  if(!src||failed)return <Avatar initials={initials||"ND"} tone={tone} size="xl"/>;
  return <img className={className} src={src} alt={name||"Profile photo"} onError={()=>setFailed(true)}/>;
}
function ProfileHeader({ handle, name, bio, location, initials, profilePhoto, coverPhoto, coverBlur = 16, own = false, verified = true, followers = "536", following = "965", posts = "24", onAccount, onMenu, onPhoto, onEdit, onShare, onCustomize, onFollow, onSayHi }) {
  const cover = coverPhoto || profilePhoto;
  return <section className="nd-profile-hero">
    <div className="nd-profile-cover"><div className="nd-profile-cover-fallback"/>{cover?<img src={cover} alt="" style={{filter:"blur("+coverBlur+"px)",transform:"scale(1.15)"}} onError={e=>{e.currentTarget.style.display="none";}}/>:null}<div className="nd-profile-cover-overlay"/></div>
    <div className="nd-profile-mobile-layout">
      <div className="nd-profile-top"><button onClick={onAccount}>@{handle} ▾</button><button className="nd-profile-menu" onClick={onMenu} aria-label="Profile menu"><Icon name="menu" size={25}/></button></div>{own?<button className="nd-photo-camera nd-cover-camera-mobile" onClick={()=>onPhoto("cover","camera")} aria-label="Change cover photo">⌖</button>:null}
      <div className="nd-profile-avatar-wrap"><button type="button" className="nd-profile-avatar" onClick={()=>own&&onPhoto("profile","gallery")} aria-label={own?"Choose profile photo":"Profile photo"}><ProfileImage src={profilePhoto} name={name+" profile photo"} initials={initials}/></button>{own?<button className="nd-photo-camera nd-avatar-camera" onClick={()=>onPhoto("profile","camera")} aria-label="Take profile photo">⌖</button>:null}</div>
      <h1>{name} {verified?<Verified/>:null}</h1>
      <p className="nd-profile-role">{bio}</p>
      <div className="nd-profile-location"><Icon name="user" size={17}/><span>{location}</span></div>
      <p className="nd-profile-bio">{own?"Creator & Builder in Kigali, building digital products and connected experiences.":bio}</p>
      <div className="nd-profile-stats"><span><b>{posts}</b><small>Posts</small></span><span><b>{followers}</b><small>Followers</small></span><span><b>{following}</b><small>Following</small></span></div>
      <div className="nd-profile-buttons">{own?<><Button variant="accent" onClick={onEdit}>Edit profile</Button><Button variant="white" onClick={onShare}>Share profile</Button><Button variant="soft" onClick={onCustomize}>Customize with AI</Button></>:<><Button variant="accent" onClick={onFollow}>Follow</Button><Button variant="white" onClick={onSayHi}>Say hi</Button></>}</div>
    </div>
    <div className="nd-profile-desktop-layout">
      <div className="nd-profile-desktop-top"><button onClick={onAccount}>@{handle} ▾</button>{own?<button onClick={onMenu} aria-label="Profile menu"><Icon name="menu" size={26}/></button>:null}</div>
      <div className="nd-profile-desktop-row">
        <button type="button" className="nd-profile-desktop-avatar" onClick={()=>own&&onPhoto("profile","gallery")} aria-label={own?"Choose profile photo":"Profile photo"}><ProfileImage src={profilePhoto} name={name+" profile photo"} initials={initials}/>{own?<span className="nd-photo-camera" onClick={e=>{e.stopPropagation();onPhoto("profile","camera");}}>⌖</span>:null}</button>
        <div className="nd-profile-desktop-details"><h1>{name} {verified?<Verified/>:null}</h1><b>@{handle}</b><p>{bio}</p><span><Icon name="user" size={16}/> {location}</span></div>
        <div className="nd-profile-desktop-actions"><div className="nd-profile-stats"><span><b>{posts}</b><small>Posts</small></span><span><b>{followers}</b><small>Followers</small></span><span><b>{following}</b><small>Following</small></span></div><div className="nd-profile-buttons">{own?<><Button variant="accent" onClick={onEdit}>Edit profile</Button><Button variant="white" onClick={onShare}>Share profile</Button><Button variant="soft" onClick={onCustomize}>Customize with AI</Button></>:<><Button variant="accent" onClick={onFollow}>Follow</Button><Button variant="white" onClick={onSayHi}>Say hi</Button></>}</div></div>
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


const MEDIA_DB_NAME = "nodemia-media-library";
const MEDIA_STORE_NAME = "items";
const MEDIA_META_STORE = "meta";
const MEDIA_SCHEMA_VERSION = 1;
const PROFILE_STORAGE_VERSION = "4";

function normalizeNodemiaRoute(raw) {
  const clean = String(raw || "").replace(/^#/, "").split("?")[0].replace(/\/+$/, "") || "/home";
  if (clean === "/profile" || clean.startsWith("/profile/")) return "/profile";
  if (clean === "/u" || clean === "/u/") return "/profile";
  if (clean.startsWith("/u/")) {
    const id = clean.slice(3).trim();
    return id ? "/u/" + id : "/profile";
  }
  return clean;
}

function safeErrorText(error) {
  if (!error) return "Unknown error";
  if (typeof error === "string") return error;
  return String(error.message || error.reason || error.toString?.() || "Unknown error");
}
function copyErrorText(error) {
  const text = [safeErrorText(error), error?.stack || ""].filter(Boolean).join("\n\n");
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(()=>{});
  } else if (typeof document !== "undefined") {
    const node=document.createElement("textarea");node.value=text;document.body.appendChild(node);node.select();
    try{document.execCommand("copy");}catch(e){}document.body.removeChild(node);
  }
}
function ErrorCard({ error, onRetry }) {
  return <section className="nd-error-card" role="alert">
    <div className="nd-error-icon">!</div>
    <h2>Something went wrong</h2>
    <p>Nodemia could not display this screen. Retry it or copy the error details.</p>
    <pre>{safeErrorText(error)}{error?.stack?"\n"+error.stack:""}</pre>
    <div><button onClick={onRetry}>Retry</button><button className="is-secondary" onClick={()=>copyErrorText(error)}>Copy error</button></div>
  </section>;
}
class RouteErrorBoundary extends Component {
  constructor(props){super(props);this.state={error:null};}
  static getDerivedStateFromError(error){return {error};}
  componentDidCatch(error,info){this.props.onError?.(error,info);}
  render(){return this.state.error?<ErrorCard error={this.state.error} onRetry={this.props.onRetry}/>:this.props.children;}
}
function RouteRenderer({ renderRoute }) { return renderRoute(); }

function openMediaDb() {
  return new Promise((resolve,reject)=>{
    try{
      if(typeof indexedDB==="undefined"){reject(new Error("IndexedDB is unavailable."));return;}
      const request=indexedDB.open(MEDIA_DB_NAME,2);
      request.onupgradeneeded=()=>{try{const db=request.result;if(!db.objectStoreNames.contains(MEDIA_STORE_NAME))db.createObjectStore(MEDIA_STORE_NAME,{keyPath:"id"});if(!db.objectStoreNames.contains(MEDIA_META_STORE))db.createObjectStore(MEDIA_META_STORE,{keyPath:"key"});}catch(e){reject(e);}};
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("Could not open media library."));
      request.onblocked=()=>reject(new Error("Media library is blocked by another tab."));
    }catch(error){reject(error);}
  });
}
async function readMediaLibrary() {
  try{
    const db=await openMediaDb();
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction([MEDIA_STORE_NAME,MEDIA_META_STORE],"readwrite");
      const itemsStore=tx.objectStore(MEDIA_STORE_NAME),metaStore=tx.objectStore(MEDIA_META_STORE);
      const metaRequest=metaStore.get("schema"),rowsRequest=itemsStore.getAll();
      let meta=null,rows=[];
      metaRequest.onsuccess=()=>{meta=metaRequest.result||null;};
      rowsRequest.onsuccess=()=>{rows=rowsRequest.result||[];};
      tx.oncomplete=()=>{
        if(meta?.version!==MEDIA_SCHEMA_VERSION){
          try{
            const reset=db.transaction([MEDIA_STORE_NAME,MEDIA_META_STORE],"readwrite");
            reset.objectStore(MEDIA_STORE_NAME).clear();
            reset.objectStore(MEDIA_META_STORE).put({key:"schema",version:MEDIA_SCHEMA_VERSION});
            reset.oncomplete=()=>resolve([]);
            reset.onerror=()=>reject(reset.error);
            reset.onabort=()=>reject(reset.error||new Error("Media schema reset aborted."));
          }catch(error){reject(error);}
        }else resolve(rows);
      };
      metaRequest.onerror=()=>reject(metaRequest.error);
      rowsRequest.onerror=()=>reject(rowsRequest.error);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error||new Error("Media library read aborted."));
    });
    db.close();
    return result.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).map(row=>({...row,url:row.blob?URL.createObjectURL(row.blob):""}));
  }catch(error){return [];}
}
async function writeMediaLibrary(items) {
  try{
    const db=await openMediaDb();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction([MEDIA_STORE_NAME,MEDIA_META_STORE],"readwrite");
      const store=tx.objectStore(MEDIA_STORE_NAME),meta=tx.objectStore(MEDIA_META_STORE);
      items.forEach(item=>store.put({id:item.id,name:item.name,type:item.type,blob:item.blob,duration:item.duration||0,thumbnail:item.thumbnail||"",createdAt:item.createdAt||Date.now(),favourite:!!item.favourite}));
      meta.put({key:"schema",version:MEDIA_SCHEMA_VERSION});
      tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Media library write aborted."));
    });
    db.close();return true;
  }catch(error){return false;}
}
function canvasThumbnail(source,width,height) {
  try{
    const canvas=document.createElement("canvas"),ratio=Math.min(1,270/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
    const ctx=canvas.getContext("2d");if(!ctx)return "";
    ctx.drawImage(source,0,0,canvas.width,canvas.height);return canvas.toDataURL("image/jpeg",.76);
  }catch(error){return "";}
}
async function buildMediaItem(file) {
  const url=URL.createObjectURL(file),isVideo=file.type.startsWith("video/");
  let thumbnail="",duration=0;
  try{
    if(isVideo){
      const video=document.createElement("video");video.preload="metadata";video.muted=true;video.playsInline=true;video.src=url;
      await new Promise(resolve=>{
        const finish=()=>resolve();
        video.onloadedmetadata=()=>{duration=Number.isFinite(video.duration)?video.duration:0;try{video.currentTime=Math.min(1,Math.max(.05,duration/5));}catch(e){finish();}};
        video.onseeked=()=>{thumbnail=canvasThumbnail(video,video.videoWidth||270,video.videoHeight||270);finish();};
        video.onerror=finish;setTimeout(finish,3500);
      });
      video.removeAttribute("src");video.load();
    }else{
      const image=new Image();image.src=url;
      await new Promise(resolve=>{image.onload=()=>{thumbnail=canvasThumbnail(image,image.naturalWidth,image.naturalHeight);resolve();};image.onerror=resolve;setTimeout(resolve,3500);});
    }
  }catch(error){}
  const id=(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():("media-"+Date.now()+"-"+Math.random().toString(36).slice(2));
  return {id,name:file.name||"Media",type:file.type||"application/octet-stream",isVideo,duration,thumbnail,url,blob:file,createdAt:Date.now()};
}
function formatDuration(seconds) {
  const safe=Math.max(0,Math.floor(Number(seconds)||0));
  return Math.floor(safe/60)+":"+String(safe%60).padStart(2,"0");
}

function NewPostPicker({ mediaItems, selectedIds, album, multi, fit, mode, business, onFiles, onToggle, onAlbum, onMulti, onFit, onMode, onNext, onClose, onCamera, onFavourite }) {
  const [albumOpen,setAlbumOpen]=useState(false);
  const cameraRef=useRef(null),galleryRef=useRef(null);
  const chosen=mediaItems.filter(x=>selectedIds.includes(x.id));
  const preview=chosen[0]||mediaItems[0]||null;
  const items=mediaItems.filter(x=>album==="Videos"?x.isVideo:album==="Photos"? !x.isVideo:album==="Favourites"?x.favourite:true);
  return <div className="nd-media-picker">
    <header className="nd-media-header"><button onClick={onClose} aria-label="Close picker"><Icon name="close"/></button><strong>New post</strong><button className="nd-media-next" onClick={onNext} disabled={!chosen.length}>Next</button></header>
    <div className={"nd-media-preview "+(fit?"is-fit":"is-fill")}>
      {preview?(preview.isVideo?<video src={preview.url} muted loop autoPlay playsInline/>:<img src={preview.url} alt="Selected media preview" onError={e=>{e.currentTarget.style.visibility="hidden";}}/>):<div className="nd-media-preview-placeholder"><Icon name="image"/><span>Choose a photo or video</span></div>}
      <button className="nd-media-fit-toggle" onClick={onFit} aria-label="Toggle fit and fill crop"><Icon name="expand"/></button>
    </div>
    <div className="nd-media-recent-row">
      <button className="nd-recents-button" onClick={()=>setAlbumOpen(v=>!v)}>{album}⌄</button>
      <button className={"nd-media-select"+(multi?" is-active":"")} onClick={onMulti}><Icon name="select"/>Select</button>
    </div>
    {albumOpen?<div className="nd-media-album-menu">{["Recents","Photos","Videos","Favourites"].map(x=><button key={x} className={album===x?"is-active":""} onClick={()=>{onAlbum(x);setAlbumOpen(false);}}>{x}</button>)}</div>:null}
    <div className="nd-media-grid">
      <button className="nd-media-grid-tile nd-media-camera-tile" onClick={()=>cameraRef.current?.click()}><Icon name="camera"/><span>Camera</span></button>
      <button className="nd-media-grid-tile nd-media-access-tile" onClick={()=>galleryRef.current?.click()}><Icon name="image"/><strong>Allow access to photos and videos</strong><small>Choose from your device</small></button>
      {items.map(item=>{
        const index=selectedIds.indexOf(item.id);
        return <button key={item.id} className={"nd-media-grid-tile"+(index>=0?" is-selected":"")} onClick={()=>onToggle(item.id)}>
          {item.thumbnail?<img src={item.thumbnail} alt={item.name}/>:<div className="nd-media-thumb-fallback"><Icon name={item.isVideo?"reels":"image"}/></div>}
          {item.isVideo?<small className="nd-media-duration">{formatDuration(item.duration)}</small>:null}<i className={"nd-media-favourite"+(item.favourite?" is-favourite":"")} onClick={e=>{e.stopPropagation();onFavourite(item.id);}} aria-label="Toggle favourite">★</i>
          {index>=0&&multi?<i className="nd-media-number">{index+1}</i>:index>=0?<i className="nd-media-selected-dot"><Icon name="check"/></i>:null}
        </button>;
      })}
    </div>
    <div className="nd-media-mode-wrap"><div className="nd-media-mode-switch">{["POST","STORY","REEL","LIVE",...(business?["PRODUCT","SERVICE","EVENT"]:[])].map(label=><button key={label} className={mode===label?"is-active":""} onClick={()=>onMode(label)}>{label}</button>)}</div></div>
    <input ref={cameraRef} className="nd-hidden-file" type="file" accept="image/*" capture="environment" onChange={e=>{onCamera(e.target.files);e.target.value="";}}/>
    <input ref={galleryRef} className="nd-hidden-file" type="file" accept="image/*,video/*" multiple onChange={e=>{onFiles(e.target.files);e.target.value="";}}/>
  </div>;
}

function AssistantComposer({ onSend, onPlus, full=false }) {
  const [draft,setDraft]=useState("");
  function submit(e){e.preventDefault();const text=draft.trim();if(!text)return;onSend(text);setDraft("");}
  return <form className={"nd-assistant-composer"+(full?" is-full":"")} onSubmit={submit}>
    <button type="button" className="nd-assistant-plus" onClick={onPlus} aria-label="Assistant actions"><Icon name="plus"/></button>
    <input key="stable-assistant-input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Ask nodemia AI" autoComplete="off"/>
    <button type="button" className="nd-assistant-mic" aria-label="Voice input"><Icon name="mic"/></button>
    <button type="submit" className="nd-assistant-send" aria-label="Send message"><Icon name={draft.trim()?"send":"waveform"}/></button>
  </form>;
}
function AssistantOverlay({ mode, onMode, messages, onSend, onPlus, onNew, onClose }) {
  const gesture=useRef(null),cardRef=useRef(null),[historyOpen,setHistoryOpen]=useState(false);
  const setProgress=value=>{if(cardRef.current)cardRef.current.style.setProperty("--ai-progress",String(Math.max(0,Math.min(1,value))));};
  const start=e=>{if(e.target.closest("input,textarea,button"))return;const t=e.touches?.[0];if(!t)return;gesture.current={y:t.clientY,time:Date.now(),mode};};
  const move=e=>{const t=e.touches?.[0],g=gesture.current;if(!t||!g)return;const dy=t.clientY-g.y;if(Math.abs(dy)<5)return;if(g.mode==="popup"&&dy<0){e.preventDefault();setProgress(Math.min(1,Math.abs(dy)/window.innerHeight));if(cardRef.current)cardRef.current.style.transform="translate3d(0,"+dy+"px,0)";}else if(g.mode==="full"&&dy>0){setProgress(Math.max(0,1-dy/window.innerHeight));if(cardRef.current)cardRef.current.style.transform="translate3d(0,"+dy+"px,0)";}};
  const end=e=>{const g=gesture.current;if(!g)return;const t=e.changedTouches?.[0],dy=t?t.clientY-g.y:0,elapsed=Date.now()-g.time,flick=Math.abs(dy)>50&&elapsed<230;const change=(g.mode==="popup"&&dy<0&&(Math.abs(dy)/Math.max(1,window.innerHeight)>.35||flick))||(g.mode==="full"&&dy>0&&(dy/Math.max(1,window.innerHeight)>.35||flick));if(cardRef.current)cardRef.current.style.transform="";if(g.mode==="popup"&&change)onMode("full");else if(g.mode==="full"&&change)onMode("popup");else setProgress(mode==="full"?1:0);gesture.current=null;};
  return <div className={"nd-assistant-overlay is-"+mode} onClick={onClose}>
    <div ref={cardRef} className="nd-assistant-card" onClick={e=>e.stopPropagation()} onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
      <button className="nd-assistant-grabber" onClick={()=>onMode(mode==="full"?"popup":"full")} aria-label="Expand or collapse assistant"><i/></button>
      {mode==="full"?<header className="nd-assistant-full-header"><button onClick={()=>setHistoryOpen(v=>!v)} aria-label="Chat history"><Icon name="menu"/></button><div/><button onClick={onNew} aria-label="New chat"><Icon name="plus"/></button><button onClick={onClose} aria-label="Close assistant"><Icon name="close"/></button></header>:null}
      {mode==="full"&&historyOpen?<aside className="nd-assistant-history"><strong>History</strong><p>No chats yet</p></aside>:null}
      {messages.length?<div className="nd-assistant-conversation">{messages.map((m,i)=><div key={i} className={"nd-assistant-message is-"+m.role}>{m.content}</div>)}</div>:null}
      <AssistantComposer full={mode==="full"} onSend={onSend} onPlus={onPlus}/>
    </div>
  </div>;
}

function Icon({ name, size = 21, filled = false }) {
  const p = { viewBox: "0 0 24 24", width: size, height: size, fill: filled ? "currentColor" : "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  const path = {
    plus:<path d="M12 5v14M5 12h14"/>, search:<><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></>,
    heart:<path d="M20.8 8.7c0 4.6-8.8 10.1-8.8 10.1S3.2 13.3 3.2 8.7a4.5 4.5 0 0 1 8.8-1.3 4.5 4.5 0 0 1 8.8 1.3Z"/>,
    comment:<path d="M20 11.5a7.8 7.8 0 0 1-8 7.5 8.6 8.6 0 0 1-3.1-.6L4 20l1.2-4A7.2 7.2 0 0 1 4 11.5 7.8 7.8 0 0 1 12 4a7.8 7.8 0 0 1 8 7.5Z"/>,
    send:<path d="m21 3-7.5 18-3.2-7.3L3 10.5 21 3Z"/>, bookmark:<path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z"/>,
    home:<><path d="m3 10 9-7 9 7v9.5A1.5 1.5 0 0 1 19.5 21h-15A1.5 1.5 0 0 1 3 19.5V10Z"/><path d="M9 21v-6.5A1.5 1.5 0 0 1 10.5 13h3a1.5 1.5 0 0 1 1.5 1.5V21"/></>,
    reels:<><circle cx="12" cy="12" r="9"/><path d="m10 8.5 6 3.5-6 3.5v-7Z" fill="currentColor" stroke="none"/></>,
    user:<><circle cx="12" cy="8" r="3.7"/><path d="M4.5 20c.7-3.5 3.2-5.3 7.5-5.3s6.8 1.8 7.5 5.3"/></>,
    edit:<><path d="m4 16.8-.8 4 4-.8L20 7.2 16.8 4 4 16.8Z"/><path d="m14.8 6 3.2 3.2"/></>,
    menu:<path d="M4 6h16M4 12h16M4 18h16"/>, close:<path d="m6 6 12 12M18 6 6 18"/>, back:<path d="M19 12H5m7 7-7-7 7-7"/>, check:<path d="m5 12 4 4L19 6"/>,
    cart:<><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
    image:<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>,
    more:<><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/></>,
    spark:<path d="m12 2 1.8 7.2L21 12l-7.2 1.8L12 21l-1.8-7.2L3 12l7.2-2.8L12 2Z"/>,
    eye:<><path d="M2.5 12s3.4-7 9.5-7 9.5 7 9.5 7-3.4 7-9.5 7-9.5-7-9.5-7Z"/><circle cx="12" cy="12" r="2.7"/></>,
    mic:<><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/></>,
    attach:<path d="m8 12.5 6.9-6.9a3 3 0 0 1 4.2 4.2L10 19a4.5 4.5 0 0 1-6.4-6.4l9.2-9.2"/>,
    camera:<><path d="M4 8.5h3l1.5-2h7l1.5 2h3A1.5 1.5 0 0 1 21.5 10v9A1.5 1.5 0 0 1 20 20.5H4A1.5 1.5 0 0 1 2.5 19v-9A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="14" r="3.5"/></>,
    video:<><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></>,
    phone:<path d="M7 3H4.5A1.5 1.5 0 0 0 3 4.5C3 13.6 10.4 21 19.5 21a1.5 1.5 0 0 0 1.5-1.5V17l-5-2-2 2c-3-1.1-5.3-3.4-6.5-6.5l2-2L7 3Z"/>,
    tag:<><path d="M3 12V4h8l10 10-7 7L3 12Z"/><circle cx="8" cy="8" r="1"/></>,
    expand:<><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><path d="m3 3 6 6m12-6-6 6M3 21l6-6m12 6-6-6"/></>,
    select:<><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 2.5 2.5L16 9"/></>,
    waveform:<path d="M3 12h2l2-6 4 12 3-9 2 6 2-3h3"/>,
    "arrow-up":<path d="M12 19V5m-7 7 7-7 7 7"/>,
    sticker:<><path d="M20 13V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7"/><path d="M20 13h-5a2 2 0 0 0-2 2v5l7-7Z"/></>,
    archive:<><path d="M4 4h16v4H4z"/><path d="M5 8v12h14V8m-9 4h4"/></>,
    activity:<><path d="M3 12h4l3-7 4 14 3-7h4"/></>,
    clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    chart:<><path d="M4 20V4m0 16h17"/><path d="m7 15 4-5 3 2 5-7"/></>,
    sliders:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/></>,
    globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></>,
    plug:<><path d="M8 3v5m8-5v5M6 8h12v3a6 6 0 0 1-12 0V8Zm6 9v4"/></>,
    card:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/></>,
    lock:<><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
    users:<><circle cx="9" cy="8" r="3"/><path d="M3 20c.5-3.5 2.5-5.3 6-5.3s5.5 1.8 6 5.3M16 5.5a3 3 0 0 1 0 5.8m2 3.5c2 .7 3 2.3 3.5 5.2"/></>,
    ban:<><circle cx="12" cy="12" r="9"/><path d="m5.5 5.5 13 13"/></>,
    volume:<><path d="M3 9v6h4l5 4V5L7 9H3Z"/><path d="M16 9a5 5 0 0 1 0 6m2.5-9a9 9 0 0 1 0 12"/></>,
    "message-square":<><path d="M4 4h16v13H9l-5 4V4Z"/></>,
    star:<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>,
    accessibility:<><circle cx="12" cy="4" r="2"/><path d="M5 8h14m-7 0v6m-4 7 4-7 4 7"/></>,
    download:<><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 19v2h16v-2"/></>,
    help:<><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.3 2c-1.3 1-1.8 1.5-1.8 3m0 3h.01"/></>,
    "chevron-right":<path d="m9 5 7 7-7 7"/> ,
  };
  return <svg {...p}>{path[name] || <circle cx="12" cy="12" r="8"/>}</svg>;
}
function Avatar({ initials="ND", tone="forest", size="md" }) { return <span className={"nd-avatar nd-avatar-"+tone+" nd-avatar-"+size}>{initials}</span>; }
function Verified() { return <i className="nd-verified"><Icon name="check" size={10}/></i>; }
function Wordmark() { return <span className="nd-wordmark">nodemia<span>.</span></span>; }
function Button({ children, onClick, variant="primary", className="", disabled=false, type="button" }) { return <button type={type} disabled={disabled} onClick={onClick} className={"nd-btn nd-btn-"+variant+" "+className}>{children}</button>; }
function Chip({ children, active=false, onClick }) { return <button className={"nd-chip"+(active?" is-active":"")} onClick={onClick}>{children}</button>; }
function Toggle({ checked, onChange, label }) { return <button type="button" role="switch" aria-label={label||"Toggle"} aria-checked={checked} className={"nd-toggle"+(checked?" is-on":"")} onClick={()=>onChange(!checked)}><i/></button>; }
function Card({ children, className="" }) { return <section className={"nd-card "+className}>{children}</section>; }
function Title({ title, action, onAction }) { return <div className="nd-section-title"><h2>{title}</h2>{action?<button onClick={onAction}>{action}</button>:null}</div>; }
function Header({ title, subtitle, onBack, action, onAction }) { return <header className="nd-screen-header">{onBack?<button className="nd-back" onClick={onBack} aria-label="Back"><Icon name="back"/></button>:null}<div><h1>{title}</h1>{subtitle?<p>{subtitle}</p>:null}</div>{action?<button className="nd-header-action" onClick={onAction}>{action}</button>:null}</header>; }
function Field({ label, value, onChange, placeholder, type="text", multiline=false, hint }) {
  const [draft,setDraft]=useState(value==null?"":String(value));
  useEffect(()=>{setDraft(value==null?"":String(value));},[value]);
  useEffect(()=>{const current=value==null?"":String(value);if(draft===current)return;const timer=setTimeout(()=>onChange(draft),160);return()=>clearTimeout(timer);},[draft,value,onChange]);
  const inputProps={value:draft,onChange:e=>setDraft(e.target.value),onBlur:()=>onChange(draft),placeholder};
  return <label className="nd-field"><span>{label}</span>{multiline?<textarea rows={3} {...inputProps}/>:<input type={type} {...inputProps}/>}{hint?<small>{hint}</small>:null}</label>;
}
function Callout({ children, warning=false }) { return <div className={"nd-callout"+(warning?" is-warning":"")}>{children}</div>; }
function Empty({ title, text, action, onAction }) { return <div className="nd-empty"><span>✦</span><strong>{title}</strong><p>{text}</p>{action?<Button onClick={onAction}>{action}</Button>:null}</div>; }
function Money({ value }) { return <>{Number(value||0).toLocaleString("en-US")} RWF</>; }

function Media({ post }) {
  const m=post.media;
  if(m==="match") return <div className="nd-media nd-media-match"><span>LIVE MATCHDAY</span><strong>{post.headline}</strong></div>;
  if(m==="product") return <div className="nd-media nd-media-product"><div className="nd-lamp-art"><i/><b/></div><span>MOSSGROVE OBJECTS</span></div>;
  if(m==="hotel") return <div className="nd-media nd-media-hotel"><small>LAKE KIVU · RWANDA</small><strong>Escape to the water</strong></div>;
  if(m==="music") return <div className="nd-media nd-media-music"><b>▶</b><strong>{post.title}</strong><div className="nd-wave">{Array.from({length:25},(_,i)=><i key={i} style={{height:(8+(i*11)%24)+"px"}}/>)}</div></div>;
  if(m==="event") return <div className="nd-media nd-media-event"><small>UP NEXT · KIGALI</small><strong>DESIGN<br/>SYSTEMS</strong><span>01 / 18 · KIGALI</span></div>;
  if(m==="service") return <div className="nd-media nd-media-service"><strong>MAKE YOUR<br/>BRAND MEAN<br/>SOMETHING.</strong></div>;
  return <div className="nd-media nd-media-education"><small>DESIGN LAB RWANDA</small><strong>Learn to<br/>design better.</strong></div>;
}
function DmSharedPostCard({ post, outgoing=false, onForward, onAsk }) {
  return <div className={"nd-dm-shared-wrap"+(outgoing?" is-outgoing":"")}>
    <article className="nd-dm-shared-card"><header><Avatar initials={post.initials||"ND"} tone={post.tone||"forest"} size="xs"/><strong>{post.account||"Nodemia creator"}</strong></header><Media post={post}/><div className="nd-dm-shared-play">▶</div><div className="nd-dm-shared-caption">{post.title||post.headline||post.caption||"Shared post"}</div></article>
    <div className="nd-dm-shared-tools"><button onClick={onForward} aria-label="Forward post"><Icon name="send"/></button><button onClick={onAsk} aria-label="Ask AI about post"><Icon name="spark"/></button></div>
    <span className="nd-dm-reaction">♡</span>
  </div>;
}
function PostCard({ post, liked, saved, onLike, onSave, onComments, onShare, onMenu, onAction, onAsk }) {
  const commerce=post.type!=="ordinary";
  const actions={product:["View details","Add to cart","Buy"],hotel:["Check availability","Book"],music:["Listen","Open playlist"],event:["Register","Buy ticket"],service:["Request a quote","Book appointment","Contact"],education:["Explore course","Enrol","Ask for information"]};
  return <article className="nd-post-card"><header className="nd-post-head"><Avatar initials={post.initials} tone={post.tone}/><div className="nd-post-who"><strong>{post.account} {post.verified?<Verified/>:null}</strong><small>{post.detail}</small></div>{post.suggested?<span className="nd-suggested-pill">Suggested</span>:null}{commerce?<span className="nd-storefront-pill">Storefront</span>:<button className="nd-follow-pill" onClick={()=>onAction(post,"Follow")}>Follow</button>}<button className="nd-icon-quiet" onClick={()=>onMenu(post)} aria-label="More"><Icon name="more"/></button></header><Media post={post}/>
    {post.type==="product"?<div className="nd-product-inline"><div><small>MOSSGROVE OBJECTS</small><strong>{post.title}</strong><span>{post.description}</span><b><Money value={post.price}/></b></div><em>{post.stock} in stock</em></div>:null}
    {post.type==="hotel"?<div className="nd-post-extra"><strong>★ {post.rating} · {post.title}</strong><span><Money value={post.price}/> / night</span><p>{post.amenities.join(" · ")}</p></div>:null}
    {post.type==="music"?<div className="nd-post-extra"><strong>{post.title}</strong><span>{post.description}</span></div>:null}
    {post.type==="event"?<div className="nd-post-extra"><strong>{post.title}</strong><span>18 Jan · 10:00 · {post.venue}</span><b><Money value={post.price}/></b></div>:null}
    {post.type==="service"?<div className="nd-post-extra"><strong>{post.title}</strong><span>{post.description}</span><small>{post.response}</small><b><Money value={post.price}/></b></div>:null}
    {post.type==="education"?<div className="nd-post-extra"><strong>{post.title}</strong><span>{post.description}</span><b><Money value={post.price}/></b></div>:null}
    <div className="nd-post-actions"><div><button className={liked?"is-liked":""} onClick={()=>onLike(post.id)}><Icon name="heart" size={22} filled={liked}/><span>{post.likes}</span></button><button onClick={()=>onComments(post)}><Icon name="comment" size={22}/><span>{post.comments}</span></button><button onClick={()=>onShare(post)}><Icon name="send" size={22}/></button></div><button className={saved?"is-saved":""} onClick={()=>onSave(post)}><Icon name="bookmark" size={22} filled={saved}/></button></div><p className="nd-post-caption"><strong>{post.account}</strong> {post.caption}</p>
    {commerce?<div className="nd-transaction-actions"><button className="nd-transaction-primary" onClick={()=>onAction(post,actions[post.type][0])}>{actions[post.type][0]} <b>›</b></button><div>{actions[post.type].slice(1).map(x=><button key={x} onClick={()=>onAction(post,x)}>{x}</button>)}<button className="nd-ask-round" onClick={()=>onAsk(post)} aria-label="Ask about this post"><Icon name="spark"/></button></div></div>:null}
  </article>;
}

export default function SocialExperience({ user, supabase, onSignOut, busy }) {
  const [route,setRoute]=useState("/home"),[toast,setToast]=useState(""),[sheet,setSheet]=useState(null);
  const [activeFeed,setActiveFeed]=useState("For you"),[feedModes,setFeedModes]=useState(FEED_MODES),[liked,setLiked]=useState({}),[saved,setSaved]=useState({}),[following,setFollowing]=useState({});
  const [filter,setFilter]=useState("All"),[search,setSearch]=useState(""),[story,setStory]=useState(null),[storyIndex,setStoryIndex]=useState(0);
  const [comments,setComments]=useState(COMMENTS),[chat,setChat]=useState(null),[chatText,setChatText]=useState(""),[contextPost,setContextPost]=useState(null),[chatItems,setChatItems]=useState(CHATS);
  const [cart,setCart]=useState([]),[notificationTab,setNotificationTab]=useState("All"),[unread,setUnread]=useState(NOTIFICATIONS.filter(n=>n.unread).map(n=>n.id)),[customRequest,setCustomRequest]=useState(false),[customSize,setCustomSize]=useState("M"),[customQuantity,setCustomQuantity]=useState("1"),[customGraphic,setCustomGraphic]=useState("Nodemia");
  const [createType,setCreateType]=useState("ordinary"),[createCaption,setCreateCaption]=useState(""),[createTitle,setCreateTitle]=useState(""),[createLocation,setCreateLocation]=useState("Kigali, Rwanda"),[createPrice,setCreatePrice]=useState("75000"),[createStock,setCreateStock]=useState("8"),[createAiLabel,setCreateAiLabel]=useState(false),[createAudience,setCreateAudience]=useState("Everyone"),[createFile,setCreateFile]=useState(""),[postsAdded,setPostsAdded]=useState([]);
  const [accountType,setAccountType]=useState("Individual"),[handle,setHandle]=useState(DEMO_USER.handle),[profileName,setProfileName]=useState(DEMO_USER.name),[profileBio,setProfileBio]=useState(DEMO_USER.bio),[interestList,setInterestList]=useState(["Football","Music"]);
  const [aiPrompt,setAiPrompt]=useState(""),[aiExcluded,setAiExcluded]=useState(["Celebrity gossip"]),[aiFormats,setAiFormats]=useState(["Reels","Photos"]),[discovery,setDiscovery]=useState(55);
  const [customTab,setCustomTab]=useState("AI builder"),[proposal,setProposal]=useState(false),[profileTheme,setProfileTheme]=useState("Evergreen"),[approval,setApproval]=useState(null);
  const [profilePhoto,setProfilePhoto]=useState(PROFILE_PHOTO_SEED),[profileBlurPhoto,setProfileBlurPhoto]=useState(PROFILE_PHOTO_SEED),[coverPhoto,setCoverPhoto]=useState(null),[coverBlurPhoto,setCoverBlurPhoto]=useState(null),[coverBlur,setCoverBlur]=useState(16),[cropData,setCropData]=useState(null),[profileTab,setProfileTab]=useState("Posts");
  const [chatStoriesExpanded,setChatStoriesExpanded]=useState(false),[sidebarExpanded,setSidebarExpanded]=useState(false);
  const [mediaItems,setMediaItems]=useState([]),[mediaSelected,setMediaSelected]=useState([]),[mediaAlbum,setMediaAlbum]=useState("Recents"),[mediaMulti,setMediaMulti]=useState(false),[mediaFit,setMediaFit]=useState(false),[createMode,setCreateMode]=useState("POST");
  const [assistantMode,setAssistantMode]=useState("closed"),[assistantMessages,setAssistantMessages]=useState([]),[assistantProvider,setAssistantProvider]=useState("gemini"),[assistantBusy,setAssistantBusy]=useState(false),[assistantMenu,setAssistantMenu]=useState(false);
  const [settingsQuery,setSettingsQuery]=useState(""),[settingsReturnTo,setSettingsReturnTo]=useState("/profile"),[settingsValues,setSettingsValues]=useState({});
  const [activeMessageActions,setActiveMessageActions]=useState(null),[globalError,setGlobalError]=useState(null),[routeRetry,setRouteRetry]=useState(0);
  const chatStoriesRef=useRef(null),chatTouchRef=useRef(null),longPressRef=useRef(null),assistantLongFired=useRef(false);
  const [productItems,setProductItems]=useState(PRODUCTS),[productForm,setProductForm]=useState({title:"",description:"",price:"",stock:"1"}),[agentOn,setAgentOn]=useState(true),[agentTone,setAgentTone]=useState("Helpful");
  const [studioStatus,setStudioStatus]=useState("All"),[integrationTab,setIntegrationTab]=useState("Connected"),[domainName,setDomainName]=useState("barouk.nodemia.com"),[published,setPublished]=useState(false),[domainStep,setDomainStep]=useState(0),[importUrl,setImportUrl]=useState(""),[importVerified,setImportVerified]=useState(false),[importScanned,setImportScanned]=useState(false);
  const [fabProgress,setFabProgress]=useState(0),[scrolled,setScrolled]=useState(false);
  const holdTimer=useRef(null),holdStart=useRef(0);

  const username=user?.user_metadata?.username || user?.email?.split("@")[0] || handle;
  const initials=(profileName||"Ba Rouk").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
  function notify(s){setToast(s);window.clearTimeout(notify.timer);notify.timer=window.setTimeout(()=>setToast(""),2600);}
  function go(p){window.location.hash="#"+(p.startsWith("/")?p:"/"+p);}
  useEffect(()=>{const read=()=>setRoute(normalizeNodemiaRoute(window.location.hash));if(!window.location.hash)window.location.hash="#/home";read();window.addEventListener("hashchange",read);return()=>window.removeEventListener("hashchange",read);},[]);
  useEffect(()=>{try{const version=window.localStorage.getItem("nodemia.profile.storageVersion");if(version!==PROFILE_STORAGE_VERSION){window.localStorage.removeItem("nodemia.profilePhoto");window.localStorage.removeItem("nodemia.profileBlurPhoto");window.localStorage.removeItem("nodemia.coverPhoto");window.localStorage.removeItem("nodemia.coverBlurPhoto");window.localStorage.removeItem("nodemia.coverBlur");window.localStorage.setItem("nodemia.profile.storageVersion",PROFILE_STORAGE_VERSION);setProfilePhoto(PROFILE_PHOTO_SEED);setProfileBlurPhoto(PROFILE_PHOTO_SEED);setCoverPhoto(null);setCoverBlurPhoto(null);setCoverBlur(16);}else{const p=window.localStorage.getItem("nodemia.profilePhoto"),pb=window.localStorage.getItem("nodemia.profileBlurPhoto"),cover=window.localStorage.getItem("nodemia.coverPhoto"),cb=window.localStorage.getItem("nodemia.coverBlurPhoto"),blur=window.localStorage.getItem("nodemia.coverBlur"),provider=window.localStorage.getItem("nodemia.ai.provider");setProfilePhoto(p===null?PROFILE_PHOTO_SEED:(p||""));setProfileBlurPhoto(pb||p||PROFILE_PHOTO_SEED);setCoverPhoto(cover||null);setCoverBlurPhoto(cb||null);setCoverBlur(Math.max(0,Math.min(20,Number(blur??16)||0)));if(provider==="xai"||provider==="gemini")setAssistantProvider(provider);}}catch(error){setProfilePhoto(PROFILE_PHOTO_SEED);setProfileBlurPhoto(PROFILE_PHOTO_SEED);setCoverPhoto(null);setCoverBlurPhoto(null);setCoverBlur(16);}},[]);
  useEffect(()=>{let alive=true;readMediaLibrary().then(items=>{if(alive){setMediaItems(items);if(items.length)setMediaSelected([items[0].id]);}}).catch(()=>{});return()=>{alive=false;};},[]);
  useEffect(()=>{const onError=event=>setGlobalError(event.error||new Error(event.message||"Uncaught browser error"));const onReject=event=>setGlobalError(event.reason||new Error("Unhandled promise rejection"));window.addEventListener("error",onError);window.addEventListener("unhandledrejection",onReject);return()=>{window.removeEventListener("error",onError);window.removeEventListener("unhandledrejection",onReject);};},[]);
  useEffect(()=>{const node=chatStoriesRef.current;if(node)node.style.setProperty("--p",chatStoriesExpanded?"1":"0");},[chatStoriesExpanded]);
  useEffect(()=>{const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",route==="/reels"?"#0F5C42":"#FFFFFF");const viewport=window.visualViewport;let raf=0;const setViewportVars=()=>{window.cancelAnimationFrame(raf);raf=window.requestAnimationFrame(()=>{const height=viewport?.height||window.innerHeight;const keyboard=Math.max(0,window.innerHeight-height-(viewport?.offsetTop||0));document.documentElement.style.setProperty("--nd-vh",window.innerHeight+"px");document.documentElement.style.setProperty("--kb",keyboard+"px");});};setViewportVars();viewport?.addEventListener("resize",setViewportVars);viewport?.addEventListener("scroll",setViewportVars);window.addEventListener("resize",setViewportVars);return()=>{window.cancelAnimationFrame(raf);viewport?.removeEventListener("resize",setViewportVars);viewport?.removeEventListener("scroll",setViewportVars);window.removeEventListener("resize",setViewportVars);document.documentElement.style.removeProperty("--nd-vh");document.documentElement.style.removeProperty("--kb");};},[route]);
  const allPosts=useMemo(()=>[...postsAdded,...POSTS],[postsAdded]);
  const feedPosts=useMemo(()=>activeFeed==="For you"?allPosts.filter(p=>["mancity-88","mossgrove-lamp"].includes(p.id)||p.suggested):allPosts.filter(p=>p.category===activeFeed),[allPosts,activeFeed]);
  const visibleChats=chatItems.filter(c=>(!search||(c.name+" "+c.preview).toLowerCase().includes(search.toLowerCase()))&&(filter==="All"||(filter==="Unread"&&c.unread)||(filter==="Groups"&&c.kind==="group")||(filter==="Business"&&c.kind==="business")));
  function openSheet(kind,data={}){setSheet({kind,...data});}
  function toggleLike(id){setLiked(v=>({...v,[id]:!v[id]}));}
  function savePost(post){if(saved[post.id]){setSaved(v=>({...v,[post.id]:false}));notify("Removed from Saved.");}else openSheet("save",{post});}
  function saveCollection(name){if(sheet?.post)setSaved(v=>({...v,[sheet.post.id]:true}));setSheet(null);notify("Saved to "+name+".");}
  function openChat(c,p){setChat(c);setContextPost(p||null);setChatText(p?(p.type==="product"?"Hi, is the "+p.title+" still available?":"Hi, I'd like more information about "+(p.title||p.account)+"."):"");go("/chat/"+c.id+(p?"?post="+p.id:""));}
  function askPost(p){openChat(chatItems.find(c=>c.id==="mossgrove")||chatItems[0],p);}
  function sendChat(){if(!chatText.trim()||!chat)return;const m={from:"me",text:chatText.trim(),time:"Now"};setChatItems(rows=>rows.map(c=>c.id===chat.id?{...c,messages:[...(c.messages||[]),m],preview:m.text,time:"Now"}:c));setChatText("");notify("Message added to this mock conversation.");}
  function postAction(p,a){
    if(a==="Follow"){setFollowing(v=>({...v,[p.id]:!v[p.id]}));notify("Follow changed in this demo.");}
    else if(a==="Add to cart"){setCart(v=>[...v,p]);notify(p.title+" added to cart.");}
    else if(["Buy","Book","Enrol","Buy ticket","Register"].includes(a))openSheet("checkout",{post:p});
    else if(a==="Check availability")openSheet("booking",{post:p});
    else if(["Request a quote","Book appointment","Contact","Ask for information"].includes(a))askPost(p);
    else openSheet("details",{post:p});
  }
  function publishMock(){const p={id:"local-"+Date.now(),type:createType,category:"Local business",account:profileName,initials,tone:"forest",detail:"Just now · "+createLocation,verified:false,likes:"0",comments:"0",media:createType==="ordinary"?"match":createType,headline:createTitle||createCaption||"A new moment from Nodemia",title:createTitle||"New "+createType,description:createCaption||"A new item from Nodemia.",price:Number(createPrice)||75000,stock:Number(createStock)||1,caption:createCaption||"A new moment shared with my community.",suggested:false,response:"Usually replies in 1 hour",rating:"4.8",amenities:["Wi-Fi","Breakfast"],venue:createLocation,aiAssisted:createAiLabel};setPostsAdded(v=>[p,...v]);go("/home");notify("Your draft post is visible in this preview.");}
  function startHold(){assistantLongFired.current=false;holdStart.current=Date.now();holdTimer.current=window.setInterval(()=>{const v=Math.min(1,(Date.now()-holdStart.current)/4000);setFabProgress(v);if(v===1){window.clearInterval(holdTimer.current);setFabProgress(0);assistantLongFired.current=true;setAssistantMode("full");}},60);}
  function endHold(){if(holdTimer.current)window.clearInterval(holdTimer.current);setFabProgress(0);}
  function approve(){const a=sheet;setSheet(null);if(a?.action==="publish"){setPublished(true);notify("Publishing state approved in this mock session.");return;}if(a?.action==="profile"&&supabase){supabase.auth.updateUser({data:{full_name:profileName,bio:profileBio,username:handle}}).then(({error})=>notify(error?error.message:"Profile metadata updated."));return;}notify("Approved in this mock session.");}
  function openPhotoPicker(kind,mode="gallery"){const id="nd-photo-"+kind+"-"+mode;document.getElementById(id)?.click();}
  function handlePhotoFile(kind,e){const file=e.target.files?.[0];e.target.value="";if(!file)return;if(!file.type.startsWith("image/")){notify("Choose an image file.");return;}const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const max=1600,scale=Math.min(1,max/Math.max(image.width,image.height));const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale));const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0,w,h);const src=canvas.toDataURL("image/jpeg",.85);setCropData({kind,src,zoom:1,x:0,y:0,blur:coverBlur});setSheet({kind:"crop-photo"});};image.onerror=()=>notify("This image could not be opened.");image.src=String(reader.result);};reader.onerror=()=>notify("Unable to read this image.");reader.readAsDataURL(file);}
  function saveCroppedPhoto(){if(!cropData?.src)return;const image=new Image();image.onload=()=>{const isProfile=cropData.kind==="profile";const ratio=isProfile?1:(window.matchMedia("(min-width: 1024px)").matches?3:1.6);const width=isProfile?1000:1600,height=Math.round(width/ratio);const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d");const scale=Math.max(width/image.width,height/image.height)*(cropData.zoom||1);const dw=image.width*scale,dh=image.height*scale;const dx=(width-dw)/2+(cropData.x||0)*(width/320);const dy=(height-dh)/2+(cropData.y||0)*(height/(isProfile?320:200));ctx.drawImage(image,dx,dy,dw,dh);const result=canvas.toDataURL("image/jpeg",.85);const thumbCanvas=document.createElement("canvas");const thumbWidth=isProfile?240:480,thumbHeight=Math.max(1,Math.round(thumbWidth/ratio));thumbCanvas.width=thumbWidth;thumbCanvas.height=thumbHeight;const thumbCtx=thumbCanvas.getContext("2d");thumbCtx.drawImage(canvas,0,0,thumbWidth,thumbHeight);const blurredSource=thumbCanvas.toDataURL("image/jpeg",.72);try{if(isProfile){window.localStorage.setItem("nodemia.profilePhoto",result);window.localStorage.setItem("nodemia.profileBlurPhoto",blurredSource);setProfilePhoto(result);setProfileBlurPhoto(blurredSource);}else{window.localStorage.setItem("nodemia.coverPhoto",result);window.localStorage.setItem("nodemia.coverBlurPhoto",blurredSource);window.localStorage.setItem("nodemia.coverBlur",String(cropData.blur));setCoverPhoto(result);setCoverBlurPhoto(blurredSource);setCoverBlur(cropData.blur);}}catch(e){notify("Photo is ready, but browser storage is full. Try a smaller image.");return;}setSheet(null);setCropData(null);notify("Profile photo updated on this device.");};image.onerror=()=>notify("Unable to crop this image.");image.src=cropData.src;}


  function openSettings() { setSettingsReturnTo(normalizeNodemiaRoute(route)==="/settings"?"/profile":normalizeNodemiaRoute(route));setSettingsQuery("");setSheet(null);go("/settings"); }
  function importMediaFiles(fileList) {
    const files=Array.from(fileList||[]).filter(file=>file&&(/^(image|video)\//).test(file.type||""));
    if(!files.length)return;
    Promise.all(files.map(buildMediaItem)).then(async imported=>{
      const sorted=[...imported,...mediaItems].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
      setMediaItems(sorted);
      setMediaAlbum("Recents");
      setMediaSelected(imported.slice(0,1).map(item=>item.id));
      await writeMediaLibrary(sorted);
    }).catch(()=>notify("Some selected files could not be imported."));
  }
  function toggleMediaItem(id) {
    setMediaSelected(current=>{
      if(!mediaMulti)return [id];
      return current.includes(id)?current.filter(x=>x!==id):[...current,id];
    });
  }
  async function toggleMediaFavourite(id) {
    const updated=mediaItems.map(item=>item.id===id?{...item,favourite:!item.favourite}:item);
    setMediaItems(updated);await writeMediaLibrary(updated);
  }
  function chooseCreateMode(label) {
    setCreateMode(label);
    if(label==="PRODUCT")setCreateType("product");
    else if(label==="SERVICE")setCreateType("service");
    else if(label==="EVENT")setCreateType("event");
    else if(label==="REEL")setCreateType("reel");
    else if(label==="STORY")setCreateType("story");
    else if(label==="LIVE")setCreateType("live");
    else setCreateType("ordinary");
  }
  async function sendAssistantMessage(text) {
    const clean=String(text||"").trim();if(!clean||assistantBusy)return;
    const history=[...assistantMessages,{role:"user",content:clean}];
    setAssistantMessages(history);setAssistantBusy(true);
    try{
      if(!supabase?.functions?.invoke)throw new Error("Nodemia AI requires an authenticated Supabase session.");
      const {data,error}=await supabase.functions.invoke("nodemia-ai",{body:{provider:assistantProvider,messages:history.map(m=>({role:m.role,content:m.content}))}});
      if(error)throw error;
      if(data?.error)throw new Error(data.error);
      const reply=String(data?.reply||"The AI provider returned an empty response.");
      setAssistantMessages(rows=>[...rows,{role:"assistant",content:reply}]);
    }catch(error){setAssistantMessages(rows=>[...rows,{role:"assistant",content:"AI connection error: "+safeErrorText(error)}]);}
    finally{setAssistantBusy(false);}
  }
  function handleAssistantMenu(action) {
    setAssistantMenu(false);setAssistantMode("closed");
    if(action==="Attach photo")go("/create");
    else if(action==="Feed preferences")go("/ai");
    else if(action==="Customize my profile")go("/customize");
    else if(action==="Draft a post"){setCreateType("ordinary");setCreateMode("POST");go("/create/details");}
  }
  function resetAssistant() { setAssistantMessages([]);setAssistantBusy(false); }
  function retryCurrentRoute() { setGlobalError(null);setRouteRetry(v=>v+1);setRoute(normalizeNodemiaRoute(window.location.hash)); }
  function onMessageLongPress(message,index) {
    if(longPressRef.current)window.clearTimeout(longPressRef.current);
    longPressRef.current=window.setTimeout(()=>setActiveMessageActions({message,index}),450);
  }
  function cancelMessageLongPress() { if(longPressRef.current)window.clearTimeout(longPressRef.current); }

  function StoryViewer(){if(!story)return null;return <div className="nd-story-overlay" onClick={()=>setStory(null)}><div className="nd-story-full" onClick={e=>e.stopPropagation()}><div className="nd-story-progress">{STORIES.slice(0,5).map((s,i)=><i key={s.id} className={i<=storyIndex?"is-done":""}/>)}</div><header><Avatar initials={story.initials} tone={story.tone} size="xs"/><strong>{story.name}</strong><button onClick={()=>setStory(null)}><Icon name="close"/></button></header><div className={"nd-story-content nd-story-"+story.tone} onClick={()=>setStoryIndex(i=>(i+1)%5)}><strong>{story.name==="mancity"?"What a finish in the 88th minute ⚽":"A moment shared with the Nodemia community."}</strong><small>Tap to continue</small></div><StoryReplyInput onSubmit={()=>{setStory(null);notify("Story reply saved locally.");}}/></div></div>;}

  function Sheet(){if(!sheet)return null;const p=sheet.post||POSTS[1];let title=sheet.title||"Details",body=null;
    if(sheet.kind==="comments"){title="Comments";body=<CommentSheet comments={comments} initials={initials} onNotify={notify} onAdd={text=>{setComments(v=>[...v,{id:Date.now(),handle:username,initials,tone:"forest",time:"Now",text,likes:0,author:true,replies:[]}]);notify("Comment added locally.");}}/>;}
    else if(sheet.kind==="conversation-details"){title="Conversation details";const active=sheet.chat||chatItems[0];body=<><Card><div className="nd-dm-details-person"><Avatar initials={active.initials} tone={active.tone} size="xl"/><b>{active.name}</b></div></Card><Title title="Shared"/><button className="nd-sheet-option" onClick={()=>notify("Shared posts opened.")}>Shared posts <b>›</b></button><button className="nd-sheet-option" onClick={()=>notify("Shared orders opened.")}>Orders <b>›</b></button><button className="nd-sheet-option" onClick={()=>notify("Bookings opened.")}>Bookings <b>›</b></button><Title title="Privacy and support"/><button className="nd-sheet-option" onClick={()=>notify("Conversation muted locally.")}>Mute messages</button><button className="nd-sheet-option" onClick={()=>notify("Account blocked in this demo.")}>Block account</button><button className="nd-sheet-option" onClick={()=>notify("Report received in this demo.")}>Report conversation</button></>;}
    else if(sheet.kind==="share"){title="Share";body=<><Field label="Search people" value={search} onChange={setSearch} placeholder="Find a person or chat"/><div className="nd-share-people">{chatItems.map(c=><button key={c.id} onClick={()=>{setSheet(null);openChat(c);}}><Avatar initials={c.initials} tone={c.tone}/><small>{c.name}</small></button>)}</div>{["Copy link","Share to…","Add to story"].map(x=><button className="nd-sheet-option" key={x} onClick={()=>notify(x+" selected in demo.")}>{x}</button>)}</>;}
    else if(sheet.kind==="post-menu"){title="Post options";body=<div className="nd-sheet-option-list">{["Why am I seeing this?","Show more like this","Show less","Mute topic","Save","Copy link","Report"].map(x=><button key={x} onClick={()=>{if(x==="Why am I seeing this?")setSheet({kind:"why",post:p});else if(x==="Save"){setSheet(null);savePost(p);}else{setSheet(null);notify(x+" setting updated locally.");}}}>{x}</button>)}</div>;}
    else if(sheet.kind==="why"){title="Why am I seeing this?";body=<><p>This post matches your interests, followed creators or saved feed mode ({activeFeed}).</p><div className="nd-setting-row"><b>Show more from this topic</b><Toggle checked onChange={()=>notify("Recommendation setting changed.")}/></div><div className="nd-setting-row"><b>Include discovery posts</b><Toggle checked onChange={()=>notify("Discovery setting changed.")}/></div><Button className="nd-full" onClick={()=>go("/ai")}>Adjust feed</Button></>;}
    else if(sheet.kind==="save"){title="Add to collection";body=["Saved","coding","gospel","Design inspiration"].map(x=><button className="nd-collection-row" key={x} onClick={()=>saveCollection(x)}>▣ {x}<b>›</b></button>);}
    else if(sheet.kind==="checkout"){title="Checkout";body=<><Card><b>{p?.title||"Selected item"}</b><p>{p?.account||"Mossgrove Studio"}</p><strong><Money value={sheet.total||p?.price||75000}/></strong></Card><Field label="Customer name" value={profileName} onChange={setProfileName}/><Field label="Delivery area" value={createLocation} onChange={setCreateLocation}/><div className="nd-choice-chips"><Chip active>Mobile money</Chip><Chip>Card</Chip></div><Callout warning>This is a payment UI simulation. No money will be charged and no payment provider is contacted.</Callout><Button className="nd-full" onClick={()=>{setSheet({kind:"confirmation"});}}>Review order</Button></>;}
    else if(sheet.kind==="confirmation"){title="Request prepared";body=<Empty title="Ready for seller confirmation" text="The sample order was not transmitted. The seller would confirm stock, delivery and payment instructions here." action="Done" onAction={()=>setSheet(null)}/>;}
    else if(sheet.kind==="booking"){title="Check availability";body=<><Field label="Check-in" type="date" value="2026-12-24" onChange={()=>{}}/><Field label="Check-out" type="date" value="2026-12-26" onChange={()=>{}}/><Field label="Guests" value="2" onChange={()=>{}}/><Button className="nd-full" onClick={()=>{setSheet(null);notify("Dates selected in the booking preview.");}}>Check dates</Button></>;}
    else if(sheet.kind==="details"){title=p.title||"Post details";body=<><Media post={p}/><p>{p.description||p.caption}</p>{p.price?<b><Money value={p.price}/></b>:null}<div className="nd-inline-actions"><Button onClick={()=>postAction(p,"Buy")}>Continue</Button><Button variant="outline" onClick={()=>{setSheet(null);askPost(p);}}>Ask seller</Button></div></>;}
    else if(sheet.kind==="new-feed"){title="Create saved feed";body=<><Field label="Describe your feed" value={aiPrompt} onChange={setAiPrompt} placeholder="Premier League and gospel music"/><Button className="nd-full" onClick={()=>{const x=aiPrompt.trim()||"My custom feed";setFeedModes(v=>v.includes(x)?v:[...v,x]);setActiveFeed(x);setSheet(null);notify("Saved feed created.");}}>Create feed</Button></>;}
    else if(sheet.kind==="approval"){title=sheet.title||"Review proposal";body=<><div className="nd-approval-block"><small>WHAT WILL CHANGE</small><p>Before: {sheet.before||"Current configuration"}</p><p>After: {sheet.after||"Requested configuration"}</p></div><div className="nd-approval-block"><small>ACTOR</small><p>nodemia AI proposal · You remain in control</p></div><Callout warning>{sheet.risk||"Review impact before approving. You can discard or adjust this proposal."}</Callout><div className="nd-inline-actions"><Button onClick={approve}>Implement</Button><Button variant="outline" onClick={()=>setSheet(null)}>Edit</Button><Button variant="ghost" onClick={()=>{setSheet(null);notify("Proposal discarded.");}}>Discard</Button></div></>;}
    else if(sheet.kind==="product-editor"){title=sheet.product?"Edit product":"Add product";body=<><Field label="Title" value={productForm.title||sheet.product?.title||""} onChange={v=>setProductForm(f=>({...f,title:v}))}/><Field label="Description" value={productForm.description||sheet.product?.description||""} onChange={v=>setProductForm(f=>({...f,description:v}))}/><Field label="Price (RWF)" value={productForm.price||String(sheet.product?.price||"")} onChange={v=>setProductForm(f=>({...f,price:v}))}/><Field label="Stock" value={productForm.stock||"1"} onChange={v=>setProductForm(f=>({...f,stock:v}))}/><div className="nd-setting-row"><b>Publish / Draft</b><Toggle checked onChange={()=>notify("Product publish status changed.")}/></div><Button className="nd-full" onClick={()=>{setProductItems(v=>[...v,{id:"new-"+Date.now(),title:productForm.title||"New product",description:productForm.description,price:Number(productForm.price)||0,stock:Number(productForm.stock)||1,status:"Draft",category:"New"}]);setProductForm({title:"",description:"",price:"",stock:"1"});setSheet(null);notify("Product saved as draft.");}}>Save draft</Button></>;}
    else if(sheet.kind==="accounts"){title="Account switcher";body=<>{["Ba Rouk · Personal","Mossgrove Studio · Business"].map(x=><button key={x} className="nd-collection-row" onClick={()=>{setAccountType(x.includes("Business")?"Business":"Individual");setSheet(null);go("/profile");notify("Account switched locally.");}}>{x}<b>›</b></button>)}<Button onClick={()=>go("/onboarding/type")}>Add business account</Button><button className="nd-sheet-option" onClick={()=>{setSheet(null);go("/settings/nodemia-account");}}>Go to account settings</button></>;}
    else if(sheet.kind==="edit-profile"){title="Edit profile";body=<><Title title="Profile photo"/><div className="nd-photo-edit-row"><div className="nd-photo-edit-preview">{profilePhoto?<img src={profilePhoto} alt="Current profile photo"/>:<Avatar initials={initials}/>}</div><div><b>Profile photo</b><div className="nd-inline-actions"><Button variant="soft" onClick={()=>openPhotoPicker("profile","camera")}>Take photo</Button><Button variant="outline" onClick={()=>openPhotoPicker("profile","gallery")}>Choose from gallery</Button><Button variant="ghost" onClick={()=>{setProfilePhoto("");setProfileBlurPhoto("");try{localStorage.setItem("nodemia.profilePhoto","");localStorage.setItem("nodemia.profileBlurPhoto","");}catch(e){}notify("Profile photo removed.");}}>Remove</Button></div></div></div><Title title="Cover photo"/><div className="nd-photo-edit-row"><div className="nd-photo-edit-preview is-cover">{coverPhoto?<img src={coverPhoto} alt="Current cover photo"/>:<img src={profilePhoto||PROFILE_PHOTO_SEED} alt="Profile photo used as cover"/>}</div><div><b>Cover photo</b><div className="nd-inline-actions"><Button variant="soft" onClick={()=>openPhotoPicker("cover","camera")}>Take photo</Button><Button variant="outline" onClick={()=>openPhotoPicker("cover","gallery")}>Choose from gallery</Button><Button variant="ghost" onClick={()=>{setCoverPhoto(null);setCoverBlurPhoto(null);try{localStorage.removeItem("nodemia.coverPhoto");localStorage.removeItem("nodemia.coverBlurPhoto");}catch(e){}notify("Cover reset to your profile photo.");}}>Remove</Button></div></div></div><div className="nd-setting-row"><b>Cover blur · {coverBlur}</b><input className="nd-range" type="range" min="0" max="20" value={coverBlur} onChange={e=>{const v=Number(e.target.value);setCoverBlur(v);try{localStorage.setItem("nodemia.coverBlur",String(v));}catch(err){}}}/></div><Field label="Name" value={profileName} onChange={setProfileName}/><Field label="Handle" value={handle} onChange={setHandle}/><Field label="Bio" value={profileBio} onChange={setProfileBio} multiline/><Field label="Website" value={domainName} onChange={setDomainName}/><Button className="nd-full" onClick={()=>{const before=profileName+" · @"+username;setSheet(null);openSheet("approval",{title:"Save profile changes",action:"profile",before,after:profileName+" · @"+handle,risk:"These changes update your account profile metadata."});}}>Save changes</Button></>;}
    else if(sheet.kind==="share-profile"){title="Share profile";body=<><p>{handle}.nodemia.com</p><Button className="nd-full" onClick={()=>notify("Profile link copied in the demo.")}>Copy profile link</Button><Button variant="outline" className="nd-full" onClick={()=>go("/site/"+handle)}>Open public site</Button></>;}
    else if(sheet.kind==="catalogue"){title="Mossgrove catalogue";body=PRODUCTS.map(x=><button className="nd-collection-row" key={x.id} onClick={()=>{setSheet(null);askPost(POSTS[1]);}}>{x.title}<span><Money value={x.price}/></span></button>);}
    else if(sheet.kind==="custom-request"){title="Custom product request";body=<><Callout warning>Concept only — not confirmed by the seller. This design is not an order.</Callout><Field label="Size" value={customSize} onChange={setCustomSize}/><Field label="Quantity" value={customQuantity} onChange={setCustomQuantity}/><Field label="Graphic text" value={customGraphic} onChange={setCustomGraphic}/><div className="nd-setting-row"><b>Colour</b><span>Black</span></div><div className="nd-setting-row"><b>Graphic placement</b><span>Front centre</span></div><Card><b>Quotation preview</b><p>Black hoodie · {customSize} · Qty {customQuantity} · Gold graphic “{customGraphic}”</p><strong>Estimated: 38,000 RWF · 5–7 working days</strong><small>Delivery quoted separately by seller.</small></Card><div className="nd-inline-actions"><Button onClick={()=>{setSheet(null);notify("Custom concept shared with seller for review.");}}>Send concept</Button><Button variant="outline" onClick={()=>setSheet(null)}>Cancel</Button></div></>;}
    else if(sheet.kind==="crop-photo"){title=cropData?.kind==="profile"?"Crop profile photo":"Crop cover photo";body=cropData?<CropEditor crop={cropData} onChange={setCropData} onSave={saveCroppedPhoto} onCancel={()=>{setSheet(null);setCropData(null);}}/>:null;}
    else if(sheet.kind==="viewer"){title=sheet.title;body=<pre>{sheet.content}</pre>;}
    else {title=title||"Details";body=<p>This control is a local mock interaction. No external service is contacted.</p>;}
    return <div className="nd-sheet-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSheet(null);}}><section className="nd-bottom-sheet" role="dialog" aria-modal="true" aria-label={title}><div className="nd-sheet-handle"/><div className="nd-sheet-head"><h2>{title}</h2><button onClick={()=>setSheet(null)} aria-label="Close"><Icon name="close"/></button></div><div className="nd-sheet-body">{body}</div></section></div>;
  }

  function Home(){return <div className="nd-page nd-main-page" onScroll={e=>setScrolled(e.currentTarget.scrollTop>90)}><header className="nd-home-top"><button className="nd-top-icon" onClick={()=>go("/create")}><Icon name="plus" size={26}/></button><Wordmark/><div><button className="nd-top-icon" onClick={()=>go("/explore")}><Icon name="search" size={24}/></button><button className="nd-top-icon nd-notif-dot" onClick={()=>go("/notifications")}><Icon name="heart" size={24}/></button></div></header><div className="nd-stories">{STORIES.slice(0,5).map(s=><button key={s.id} onClick={()=>{if(s.own){go("/create");return;}setStory(s);setStoryIndex(0);}}><span className={"nd-story-box "+(s.seen?"is-seen":"is-new")}><Avatar initials={s.initials} tone={s.tone} size="story"/>{s.own?<i>+</i>:null}</span><small>{s.name}</small></button>)}</div><div className="nd-feed-modes">{feedModes.map(x=><Chip key={x} active={activeFeed===x} onClick={()=>setActiveFeed(x)}>{x}</Chip>)}<button className="nd-add-mode" onClick={()=>openSheet("new-feed")}>+</button></div>{feedPosts.length?feedPosts.map(p=><PostCard key={p.id} post={p} liked={!!liked[p.id]} saved={!!saved[p.id]} onLike={toggleLike} onSave={savePost} onComments={post=>openSheet("comments",{post})} onShare={post=>openSheet("share",{post})} onMenu={post=>openSheet("post-menu",{post})} onAction={postAction} onAsk={askPost}/>):<Empty title="Nothing in this feed yet" text="Switch feed modes or add interests." action="For you" onAction={()=>setActiveFeed("For you")}/>}</div>;}

  function Explore(){const results=PEOPLE.filter(p=>!search||p.handle.includes(search.toLowerCase()));return <div className="nd-page"><Header title="Explore" subtitle="Discover accounts, businesses and ideas."/><SearchBar value={search} onChange={setSearch} placeholder="Search people, places, products…" rightAction={()=>openSheet("saved-posts")}/><div className="nd-scroll-chips">{["For you","Premier League","Gospel Music","FC Barcelona","Kigali"].map(x=><Chip key={x} active={activeFeed===x} onClick={()=>setActiveFeed(x)}>{x}</Chip>)}</div>{search?<div className="nd-tabs">{["Top","Accounts","Businesses","Products","Places","Audio"].map(x=><button key={x} className={filter===x?"is-active":""} onClick={()=>setFilter(x)}>{x}</button>)}</div>:null}<div className="nd-explore-grid">{POSTS.concat(POSTS.slice(1,4)).map((p,i)=><button key={p.id+i} className={"nd-explore-tile nd-explore-"+p.media} onClick={()=>openSheet("details",{post:p})}><span>{p.account}</span><small><Icon name="eye" size={13}/> {["997K","82K","12.4K","4.1K"][i%4]}</small></button>)}</div><Title title="People to discover" action="See all" onAction={()=>setSearch("m")}/>{results.map(p=><div className="nd-person-row" key={p.handle}><Avatar initials={p.initials} tone={p.tone}/><div><b>@{p.handle}</b><small>{p.followers} followers</small></div><Button variant="soft" onClick={()=>notify("Follow saved locally.")}>Follow</Button></div>)}</div>;}

  function Reels(){return <div className="nd-page nd-reels-page"><div className="nd-reel-bg"/><header className="nd-reels-top"><h1>Reels</h1><button onClick={()=>go("/create")}><Icon name="plus"/></button></header><div className="nd-reel-stage"><div className="nd-reel-art"><span>n.</span><strong>CREATE<br/>WITHOUT<br/>LIMITS</strong></div><div className="nd-reel-rail"><button onClick={()=>notify("Reel liked.")}><Icon name="heart" size={28}/><b>223K</b></button><button onClick={()=>openSheet("comments")}><Icon name="comment" size={27}/><b>531</b></button><button onClick={()=>notify("Repost added.")}>⟳<b>8</b></button><button onClick={()=>openSheet("share")}><Icon name="send" size={27}/><b>99</b></button><button onClick={()=>notify("Reel saved.")}><Icon name="bookmark" size={27}/><b>Save</b></button></div></div><div className="nd-reel-footer"><div><Avatar initials="TJ" tone="sunset"/><strong>tristanj22 <Verified/></strong><button onClick={()=>notify("Follow saved locally.")}>Follow</button></div><p>Building programmable social storefronts in light mode ✧ #nodemia</p><small>♫ Original audio · tristanj22</small></div><div className="nd-reel-extra"><Button variant="soft" onClick={()=>askPost(POSTS[1])}>Shop</Button></div></div>;}

  function Messages(){
    const setProgress=value=>{const node=chatStoriesRef.current;if(node)node.style.setProperty("--p",String(Math.max(0,Math.min(1,value))));};
    const expand=()=>{setChatStoriesExpanded(true);setProgress(1);};
    const collapse=()=>{setChatStoriesExpanded(false);setProgress(0);};
    const start=e=>{if(window.matchMedia("(min-width: 1024px)").matches||e.target.closest("input,textarea,select"))return;const t=e.touches?.[0];if(!t)return;const view=e.currentTarget.closest(".nd-app-viewport");chatTouchRef.current={y:t.clientY,x:t.clientX,time:Date.now(),scrollTop:view?.scrollTop||0};};
    const move=e=>{const t=e.touches?.[0],start=chatTouchRef.current;if(!t||!start)return;const dy=t.clientY-start.y;if(Math.abs(dy)<8)return;const view=e.currentTarget.closest(".nd-app-viewport");const top=view?.scrollTop||0;if(dy>0&&!chatStoriesExpanded&&top<=0){e.preventDefault();setProgress(Math.min(1,dy/118));}else if(dy<0&&chatStoriesExpanded){setProgress(Math.max(0,1+dy/118));}};
    const end=e=>{const start=chatTouchRef.current;if(!start)return;const t=e.changedTouches?.[0];const dy=t?t.clientY-start.y:0;const elapsed=Date.now()-start.time;const progress=Math.min(1,Math.max(0,dy/118));if(!chatStoriesExpanded&&dy>0&&(progress>=.4||(dy>32&&elapsed<220)))expand();else if(chatStoriesExpanded&&dy<0)collapse();else setProgress(chatStoriesExpanded?1:0);chatTouchRef.current=null;};
    return <div className={"nd-page nd-messages-page"+(chatStoriesExpanded?" is-expanded":"")} onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
      <div className="nd-messages-layout"><section className="nd-chat-list-pane">
        <header className="nd-chats-head"><h1>Chats<span>.</span></h1><button className="nd-chat-cluster" type="button" onClick={()=>chatStoriesExpanded?collapse():expand()} aria-label={chatStoriesExpanded?"Collapse stories":"Expand stories"}>{STORIES.slice(0,3).map((s,i)=><span key={s.id} className={"nd-chat-cluster-tile tone-"+s.tone+" "+(s.seen?"is-seen":"is-new")} style={{zIndex:3-i}}>{s.initials}</span>)}</button><button className="nd-icon-quiet" onClick={()=>openSheet("new-message")} aria-label="New message"><Icon name="edit"/></button></header>
        <div ref={chatStoriesRef} className="nd-chat-stories-area" style={{"--p":chatStoriesExpanded?1:0}}>
          <div className="nd-chat-stories-row">{STORIES.map((s,i)=><button key={s.id} className="nd-chat-story-tile" onClick={()=>{setStory(s);setStoryIndex(i%5);}}><span className={"nd-chat-story-photo tone-"+s.tone+" "+(s.seen?"is-seen":"is-new")}>{s.initials}{s.own?<i>+</i>:null}</span><small>{s.own?"My story":s.name}</small></button>)}</div>
        </div>
        <SearchBar value={search} onChange={setSearch} placeholder="Ask nodemia AI or Search chats…"/>
        <div className="nd-scroll-chips">{["All","Unread","Groups","Business"].map(x=><Chip key={x} active={filter===x} onClick={()=>setFilter(x)}>{x}{x==="Business"?" · 1":""}</Chip>)}</div>
        <div className="nd-chat-list">{visibleChats.map(c=><button className="nd-chat-row" key={c.id} onClick={()=>{setChat(c);setContextPost(null);setChatText("");go("/chat/"+c.id);}}><Avatar initials={c.initials} tone={c.tone} size="chat"/><span><strong>{c.name}</strong><small>{c.preview}</small>{c.kind==="business"?<em>AI handled</em>:null}</span><time>{c.time}{c.unread?<i>{c.unread}</i>:null}</time></button>)}</div>
      </section><aside className="nd-chat-desktop-thread"><Empty title="Select a chat" text="Choose a conversation from the inbox to open it here."/></aside></div>
    </div>;
  }

  function Thread(){
    const id=(route.split("/")[2]||"").split("?")[0];
    const activeChat=chat||chatItems.find(x=>x.id===id)||CHATS.find(x=>x.id===id)||CHATS[0];
    const messages=Array.isArray(activeChat?.messages)?activeChat.messages:[];
    return <div className="nd-page nd-thread-page">
      <header className="nd-dm-header">
        <button className="nd-dm-back" onClick={()=>go("/messages")} aria-label="Back to chats"><Icon name="back"/></button>
        <Avatar initials={activeChat.initials||"ND"} tone={activeChat.tone||"forest"} size="chat"/>
        <div className="nd-dm-contact"><strong>{activeChat.name||"Conversation"}</strong><small>{activeChat.kind==="business"?"Business · AI sales agent":"Active recently"}</small></div>
        <button onClick={()=>notify("Voice call is not connected in this preview.")} aria-label="Voice call"><Icon name="phone"/></button>
        <button onClick={()=>notify("Video call is not connected in this preview.")} aria-label="Video call"><Icon name="video"/></button>
        <button className="nd-dm-details-button" onClick={()=>openSheet("conversation-details",{chat:activeChat})} aria-label="Conversation details"><Icon name="tag"/><i/></button>
      </header>
      <div className="nd-thread-messages nd-dm-messages">
        <div className="nd-dm-timestamp">THU 13:39</div>
        {contextPost?<DmSharedPostCard post={contextPost} outgoing onForward={()=>openSheet("share",{post:contextPost})} onAsk={()=>{setAssistantMode("popup");setAssistantMessages([{role:"user",content:"Help me understand this post: "+(contextPost.title||contextPost.headline||contextPost.account)}]);}}/>:null}
        {messages.map((raw,i)=>{
          const m=typeof raw==="string"?{from:"them",text:raw}:raw||{};
          const isMe=m.from==="me"||m.role==="user";
          const shared=m.sharedPost||m.post;
          return <div key={m.id||i} className={"nd-dm-message-row "+(isMe?"is-outgoing":"is-incoming")} onTouchStart={()=>onMessageLongPress(m,i)} onTouchEnd={cancelMessageLongPress} onTouchMove={cancelMessageLongPress} onContextMenu={e=>{e.preventDefault();onMessageLongPress(m,i);}}>
            {!isMe?<Avatar initials={activeChat.initials||"ND"} tone={activeChat.tone||"forest"} size="comment"/>:null}
            {shared?<DmSharedPostCard post={shared} outgoing={isMe} onForward={()=>openSheet("share",{post:shared})} onAsk={()=>{setAssistantMode("popup");setAssistantMessages([{role:"user",content:"Explain this shared post: "+(shared.title||shared.headline||shared.account)}]);}}/>:<div className={"nd-dm-bubble"+(isMe?" is-outgoing":" is-incoming")}>{m.text||m.content||""}{m.from==="me"?<small>✓✓</small>:null}</div>}
            {m.reaction?<span className="nd-dm-reaction">{m.reaction}</span>:null}
          </div>;
        })}
        {activeChat.kind==="business"?<div className="nd-ai-reply-card nd-dm-business-reply"><small>AI SALES AGENT · APPROVED CATALOGUE</small><p>Thanks for reaching out. The catalogue lists this item; a team member must confirm final availability and delivery.</p><div><button onClick={()=>openSheet("checkout",{post:contextPost||POSTS[1]})}>Order</button><button onClick={()=>openSheet("catalogue")}>View catalogue</button><button onClick={()=>notify("Mossgrove Studio's team has been notified.")}>Talk to team</button></div><em>AI handled · Human handoff available</em><button className="nd-custom-request-button" onClick={()=>openSheet("custom-request")}>Design a custom product</button></div>:null}
      </div>
      {activeMessageActions?<div className="nd-dm-action-backdrop" onClick={()=>setActiveMessageActions(null)}><div className="nd-dm-action-sheet" onClick={e=>e.stopPropagation()}><div className="nd-dm-reaction-bar">{["❤️","😂","😮","😢","👏","🔥"].map(emoji=><button key={emoji} onClick={()=>{setChatItems(rows=>rows.map(row=>row.id===activeChat.id?{...row,messages:(row.messages||[]).map((m,i)=>i===activeMessageActions.index?{...(typeof m==="string"?{text:m,from:"them"}:m),reaction:emoji}:m)}:row));setActiveMessageActions(null);}}>{emoji}</button>)}</div>{["Reply","Forward","Copy","Unsend"].map(action=><button key={action} onClick={()=>{const selected=activeMessageActions;setActiveMessageActions(null);if(action==="Reply"){setChatText("↩ "+(selected.message.text||selected.message.content||""));}else if(action==="Forward")openSheet("share");else if(action==="Copy"){try{navigator.clipboard?.writeText(selected.message.text||selected.message.content||"");}catch(e){}}else if(action==="Unsend"){setChatItems(rows=>rows.map(row=>row.id===activeChat.id?{...row,messages:(row.messages||[]).filter((_,i)=>i!==selected.index)}:row));}}}>{action}</button>)}</div></div>:null}
      <ChatComposer key={activeChat.id+(contextPost?.id||"")} initialValue={chatText} onAttach={kind=>kind==="voice"?notify("Voice message recording is not connected."):openSheet("attach")} onCamera={importMediaFiles} onSubmit={text=>{const message={id:"message-"+Date.now(),from:"me",text,time:"Now"};setChatItems(rows=>rows.map(x=>x.id===activeChat.id?{...x,messages:[...(x.messages||[]),message],preview:text,time:"Now"}:x));setChatText("");notify("Message stored locally.");}}/>
    </div>;
  }

  function Profile({publicProfile=false,publicHandle=""}) {
    const own=!publicProfile;
    const profileHandle=publicProfile?(publicHandle||username||DEMO_USER.handle):(username||handle||DEMO_USER.handle);
    const name=publicProfile?"Mugambi N.":(accountType==="Business"?"Mossgrove Studio":(profileName||DEMO_USER.name));
    const photo=publicProfile?OTHER_PROFILE_PHOTO:profilePhoto;
    const profileInitials=publicProfile?"MN":initials;
    const profileBio=publicProfile?"Creator & photographer":(accountType==="Business"?"Independent objects and considered design from Kigali.":"Creator & Builder");
    const openPhoto=(kind,mode)=>openPhotoPicker(kind,mode);
    return <div className="nd-page nd-profile-page"><div className="nd-profile-layout"><section className="nd-profile-main">
      <ProfileHeader handle={profileHandle} name={name} bio={profileBio} location="Kigali, Rwanda" initials={profileInitials} profilePhoto={photo} coverPhoto={publicProfile?OTHER_PROFILE_PHOTO:(coverBlurPhoto||profileBlurPhoto||coverPhoto||profilePhoto)} coverBlur={coverBlur} own={own} followers={publicProfile?"12.4K":"536"} following={publicProfile?"321":"965"} posts={publicProfile?"86":"24"} onAccount={()=>own?openSheet("accounts"):notify("Account switcher is available on your own profile.")} onMenu={own?openSettings:()=>openSheet("profile-options")} onPhoto={openPhoto} onEdit={()=>openSheet("edit-profile")} onShare={()=>openSheet("share-profile")} onCustomize={()=>go("/customize")} onFollow={()=>notify("Followed in this demo.")} onSayHi={()=>openChat(chatItems?.[0]||CHATS[0])}/>
      <div className="nd-profile-links"><button onClick={()=>go("/site/"+profileHandle)}><Icon name="globe"/> {profileHandle}.nodemia.com</button>{own?<button onClick={()=>go("/publish")}>Publish ↗</button>:null}</div>
      <section className="nd-content-section"><Title title="Mood boards"/><div className="nd-mood-scroll nd-profile-mood-grid"><button className="nd-mood mood-one">UI | UX</button><button className="nd-mood mood-two">Forms</button><button className="nd-mood mood-three">Photography</button><button className="nd-mood mood-four">Type</button></div></section>
      {own?<section className="nd-content-section"><Title title="Highlights" action="New" onAction={()=>go("/create")}/><div className="nd-highlight-row"><button onClick={()=>go("/create")}>＋<small>New</small></button><button>✦<small>Work</small></button><button>♫<small>Music</small></button></div></section>:null}
      <div className="nd-tabs nd-profile-tabs">{["Posts","Reels","Tagged",...(accountType==="Business"||!own?["Storefront"]:[])].map(x=><button key={x} className={profileTab===x?"is-active":""} onClick={()=>setProfileTab(x)}>{x}</button>)}</div>
      {profileTab==="Storefront"?<div className="nd-product-grid">{PRODUCTS.map(p=><Card key={p.id}><div className="nd-product-thumb">▧</div><b>{p.title}</b><span><Money value={p.price}/></span></Card>)}</div>:<div className="nd-profile-grid">{Array.from({length:9},(_,i)=><button key={i} className={"nd-profile-tile nd-tile-"+(i%5)} onClick={()=>openSheet("details",{post:POSTS[i%POSTS.length]})}/>)}</div>}
    </section>{!publicProfile?<aside className="nd-profile-aside"><Card><Title title="About"/><p>{profileBio} · Kigali, Rwanda</p><div className="nd-list-row">Location <b>Kigali, Rwanda</b></div><div className="nd-list-row">Website <b>{profileHandle}.nodemia.com</b></div><Button className="nd-full" onClick={()=>go("/site/"+profileHandle)}>Visit storefront</Button></Card><Card><Title title="Links"/><div className="nd-list-row">Portfolio <b>barouk.nodemia.com</b></div><div className="nd-list-row">Contact <b>Say hi</b></div></Card></aside>:null}</div>
    <input id="nd-photo-profile-camera" className="nd-hidden-file" type="file" accept="image/*" capture="environment" onChange={e=>handlePhotoFile("profile",e)}/>
    <input id="nd-photo-profile-gallery" className="nd-hidden-file" type="file" accept="image/*" onChange={e=>handlePhotoFile("profile",e)}/>
    <input id="nd-photo-cover-camera" className="nd-hidden-file" type="file" accept="image/*" capture="environment" onChange={e=>handlePhotoFile("cover",e)}/>
    <input id="nd-photo-cover-gallery" className="nd-hidden-file" type="file" accept="image/*" onChange={e=>handlePhotoFile("cover",e)}/>
    </div>;
  }

  function Notifications(){const list=NOTIFICATIONS.filter(n=>notificationTab==="All"||(notificationTab==="Business"&&n.business)||(notificationTab==="Mentions"&&n.kind==="comment"));return <div className="nd-page"><Header title="Notifications" subtitle="Activity, business and security updates."/><div className="nd-tabs">{["All","Business","Mentions"].map(x=><button key={x} className={notificationTab===x?"is-active":""} onClick={()=>setNotificationTab(x)}>{x}</button>)}</div>{["Today","This week"].map(g=><section key={g}><Title title={g}/>{list.filter(n=>n.group===g).map(n=><div className="nd-notification-row" key={n.id}><span>{n.kind==="follow"?"＋":n.kind==="order"?"▣":n.kind==="security"?"⌑":n.kind==="ai"?"✧":"♡"}</span><div><b>{n.title}</b><p>{n.detail}</p><small>{n.time}</small>{n.kind==="security"?<div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Permission request",risk:"Private scopes require your explicit approval."})}>Approve</Button><Button variant="outline" onClick={()=>notify("Permission denied.")}>Deny</Button></div>:null}</div>{unread.includes(n.id)?<i className="nd-unread-dot"/>:null}</div>)}</section>)}<Button variant="outline" className="nd-full" onClick={()=>{setUnread([]);notify("All notifications marked read.")}}>Mark all as read</Button></div>;}

  function Ai(){return <div className="nd-page"><Header title="nodemia AI" subtitle="Your feed and profile, under your control."/><Card className="nd-ai-provider-card"><span>AI provider</span><button onClick={()=>go("/settings/ai-provider")}>{assistantProvider==="xai"?"Grok by xAI":"Google Gemini"} <b>Change ›</b></button></Card><div className="nd-ai-greeting"><span>✦</span><h2>Hey {profileName.split(" ")[0]||"there"}.</h2><p>What would you like to shape today?</p></div><form className="nd-ai-ask" onSubmit={e=>{e.preventDefault();if(aiPrompt.trim())openSheet("approval",{title:"AI proposal",action:"feed",before:"Current feed mix",after:aiPrompt,risk:"This changes your mock feed preference only."});}}><AIInput value={aiPrompt} onChange={setAiPrompt}/><button type="button" onClick={()=>notify("Microphone not enabled in mock mode.")}><Icon name="mic"/></button><button><Icon name="send"/></button></form><div className="nd-suggestion-chips">{["Show only football","Music this week","Local businesses near me","Customize my profile","Draft a post","Why this post?"].map(x=><Chip key={x} onClick={()=>setAiPrompt(x)}>{x}</Chip>)}</div><Title title="Saved feeds" action="+ New" onAction={()=>openSheet("new-feed")}/>{feedModes.map((x,i)=><div className="nd-feed-row" key={x}><button onClick={()=>{setActiveFeed(x);go("/home");}}>{activeFeed===x?"●":"○"}</button><b>{x}</b><Toggle checked={i!==3} onChange={()=>notify("Feed toggled locally.")}/><button onClick={()=>setAiPrompt("Edit "+x)}>Edit</button><button onClick={()=>setFeedModes(v=>v.filter(y=>y!==x))}>×</button></div>)}<Title title="Feed tuner"/><Callout>Excluded topics</Callout><div className="nd-choice-chips">{aiExcluded.map(x=><Chip key={x} onClick={()=>setAiExcluded(v=>v.filter(y=>y!==x))}>{x} ×</Chip>)}<Chip onClick={()=>setAiExcluded(v=>[...v,"Celebrity news"])}>+ Add</Chip></div><div className="nd-range-label"><span>Following</span><b>{discovery}% Discovery</b></div><input className="nd-range" type="range" min="0" max="100" value={discovery} onChange={e=>setDiscovery(Number(e.target.value))}/><div className="nd-choice-chips">{["Reels","Photos","Text","Products"].map(x=><Chip key={x} active={aiFormats.includes(x)} onClick={()=>setAiFormats(v=>v.includes(x)?v.filter(y=>y!==x):[...v,x])}>{x}</Chip>)}</div><Card><b>AI proposal</b><p>Your feed is currently balanced toward followed accounts with additional discovery.</p><div className="nd-inline-actions"><Button onClick={()=>{go("/home");notify("Feed settings applied in mock mode.")}}>Apply</Button><Button variant="outline" onClick={()=>setDiscovery(70)}>Adjust</Button><Button variant="ghost" onClick={()=>setDiscovery(50)}>Undo</Button></div></Card></div>;}

  function Create(){
    if(route==="/create"||route==="/create/media")return <NewPostPicker mediaItems={mediaItems} selectedIds={mediaSelected} album={mediaAlbum} multi={mediaMulti} fit={mediaFit} mode={createMode} business={accountType==="Business"} onFiles={importMediaFiles} onCamera={importMediaFiles} onToggle={toggleMediaItem} onAlbum={setMediaAlbum} onMulti={()=>setMediaMulti(v=>!v)} onFit={()=>setMediaFit(v=>!v)} onMode={chooseCreateMode} onFavourite={toggleMediaFavourite} onClose={()=>go("/home")} onNext={()=>{const selected=mediaItems.filter(x=>mediaSelected.includes(x.id));if(selected[0])setCreateFile(selected[0].name);go("/create/details");}}/>;
    return <div className="nd-page"><Header title="Post details" subtitle="Select a template and prepare your post." onBack={()=>go("/create")}/>{mediaItems.filter(x=>mediaSelected.includes(x.id)).slice(0,3).map(item=><div className="nd-create-selected-media" key={item.id}>{item.isVideo?<video src={item.url} muted controls playsInline/>:<img src={item.url} alt={item.name}/>}<span>{item.name}</span></div>)}<CaptionField label="Caption" value={createCaption} onChange={setCreateCaption} multiline placeholder="Write a caption…"/><Field label="Title" value={createTitle} onChange={setCreateTitle} placeholder="Product or post title"/><Title title="Post type"/><div className="nd-choice-chips">{["ordinary","product","hotel","music","event","service","education"].map(x=><Chip key={x} active={createType===x} onClick={()=>setCreateType(x)}>{x==="ordinary"?"Ordinary":x[0].toUpperCase()+x.slice(1)}</Chip>)}</div>{createType!=="ordinary"?<><Field label="Price (RWF)" value={createPrice} onChange={setCreatePrice}/><Field label="Stock / quantity" value={createStock} onChange={setCreateStock}/></>:null}<div className="nd-inline-actions"><Button variant="soft" onClick={()=>notify("Audio picker opened.")}>＋ Add audio</Button><Button variant="soft" onClick={()=>notify("Tag people opened.")}>Tag people</Button></div><Field label="Location" value={createLocation} onChange={setCreateLocation}/><div className="nd-setting-row"><div><b>AI label</b><small>Required for realistic photos and videos made with AI.</small></div><Toggle checked={createAiLabel} onChange={setCreateAiLabel}/></div><Title title="Audience"/><div className="nd-choice-chips">{["Everyone","Followers","Close friends"].map(x=><Chip key={x} active={createAudience===x} onClick={()=>setCreateAudience(x)}>{x}</Chip>)}</div><div className="nd-setting-row"><b>Also share on…</b><span>Off</span></div><div className="nd-inline-actions"><Button variant="soft" onClick={()=>notify("Poll selected.")}>Poll</Button><Button variant="soft" onClick={()=>notify("Prompt selected.")}>Prompt</Button><Button variant="soft" onClick={()=>notify("More options selected.")}>More options</Button></div><Card><small>PREVIEW · {createType}</small><b>{createTitle||"Your post title"}</b><p>{createCaption||"Your caption will appear here."}</p></Card><Button className="nd-full" onClick={publishMock}>Share</Button></div>;}

  function Customize(){return <div className="nd-page"><Header title="Customize with AI" subtitle="Your profile is a programmable space."/><div className="nd-custom-preview" style={{background:profileTheme==="Warm orange"?"linear-gradient(145deg,#F28C28,#F5B50A)":"linear-gradient(145deg,#528A74,#1F5242)"}}><Avatar initials={initials} tone="sunset" size="xl"/><h2>{profileName}</h2><p>{profileBio}</p><small>{handle}.nodemia.com</small></div><div className="nd-tabs">{["AI builder","Manual","History"].map(x=><button key={x} className={customTab===x?"is-active":""} onClick={()=>setCustomTab(x)}>{x}</button>)}</div>{customTab==="AI builder"?<><Field label="Describe the change you want…" value={aiPrompt} onChange={setAiPrompt} multiline placeholder="Make my profile feel like a digital design portfolio…"/><div className="nd-choice-chips">{["Make it a portfolio","Add a booking button","Use a warm orange theme","Show my products first"].map(x=><Chip key={x} onClick={()=>setAiPrompt(x)}>{x}</Chip>)}</div><Button className="nd-full" onClick={()=>setProposal(true)}>Generate proposal</Button>{proposal?<Card><Title title="Before / after proposal"/><p>Before: {profileBio}</p><p>After: {aiPrompt||"A portfolio-led profile with featured work and contact options."}</p><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Approve profile changes",action:"profile",before:profileBio,after:aiPrompt,risk:"Only the profile fields shown will be updated."})}>Approve</Button><Button variant="outline" onClick={()=>setProposal(false)}>Discard</Button></div></Card>:null}</>:customTab==="Manual"?<><Title title="Theme swatches"/><div className="nd-choice-chips">{["Evergreen","Warm orange","Minimal","Midnight"].map(x=><Chip key={x} active={profileTheme===x} onClick={()=>setProfileTheme(x)}>{x}</Chip>)}</div><Title title="Layout"/><div className="nd-choice-chips">{["Grid","List","Magazine"].map(x=><Chip key={x} onClick={()=>notify(x+" layout selected.")}>{x}</Chip>)}</div><Title title="Widgets"/>{["Links","Mood boards","Products","Booking","Music","Map"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={x==="Links"||x==="Mood boards"} onChange={()=>notify(x+" widget changed.")}/></div>)}<Title title="Navigation items"/>{["Posts","Reels","Storefront"].map(x=><div className="nd-list-row" key={x}>{x} <span>☷</span></div>)}<Button variant="soft" onClick={()=>go("/integrations")}>Developer mode ↗</Button></>:<Card><Title title="Version history"/>{["Current · Evergreen","Portfolio layout · 18 Dec","Original profile · 12 Dec"].map(x=><div className="nd-list-row" key={x}>{x}<button onClick={()=>notify("Version restored in preview.")}>Restore</button></div>)}</Card>}</div>;}

  function Studio(){const sub=route.split("/")[2];if(!sub)return <div className="nd-page"><Header title="Business Studio" subtitle="Good morning, Mossgrove Studio."/><div className="nd-stat-grid">{[["Profile visits","2,840","+12%"],["Enquiries","38","+8%"],["Orders","16","+3"],["Revenue","1.24M","RWF"]].map(x=><Card key={x[0]}><small>{x[0]}</small><b>{x[1]}</b><em>{x[2]}</em></Card>)}</div><Title title="Needs attention"/>{["2 enquiries need a human reply","Minimal Desk Lamp stock is low","1 booking request is pending"].map(x=><div className="nd-list-row" key={x}><i className="nd-alert-dot"/>{x}<b>›</b></div>)}<Title title="Business modules"/><div className="nd-module-grid">{STUDIO_MODULES.map(m=><button key={m.id} onClick={()=>go("/studio/"+m.id)}><span>{m.icon}</span><b>{m.title}</b><small>{m.detail}</small></button>)}</div></div>;
    if(sub==="products")return <div className="nd-page"><Header title="Products & catalogue" subtitle="Manage items, variants, stock and policies." action="+ Add" onAction={()=>openSheet("product-editor")}/>{productItems.map(p=><Card key={p.id}><div className="nd-row-between"><b>{p.title}</b><span className="nd-status">{p.status}</span></div><p>{p.category} · {p.stock} in stock</p><strong><Money value={p.price}/></strong><Button variant="soft" onClick={()=>openSheet("product-editor",{product:p})}>Edit</Button></Card>)}<Callout>Approved catalogue data is the source of truth for AI product answers.</Callout></div>;
    if(sub==="agent")return <div className="nd-page"><Header title="AI sales agent" subtitle="You control what the agent can say and do."/><div className="nd-setting-row"><div><b>AI sales agent</b><small>Answer catalogue and policy questions.</small></div><Toggle checked={agentOn} onChange={setAgentOn}/></div><Title title="Tone"/><div className="nd-choice-chips">{["Helpful","Professional","Friendly","Concise"].map(x=><Chip key={x} active={agentTone===x} onClick={()=>setAgentTone(x)}>{x}</Chip>)}</div><Title title="Knowledge sources"/>{["Catalogue","Returns and delivery policies","Availability","Published website"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={x!=="Published website"} onChange={()=>notify("Knowledge source changed.")}/></div>)}<Callout warning>The business retains control of prices, availability and fulfilment.</Callout><Title title="Escalation rules"/>{["Customer asks for a human","Refund or complaint","Out-of-stock request","Custom product request"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked onChange={()=>notify("Escalation rule changed.")}/></div>)}<Button variant="soft" onClick={()=>{setChat(chatItems[1]);go("/chat/mossgrove");}}>Test chat</Button></div>;
    if(sub==="orders")return <div className="nd-page"><Header title="Orders & payments" subtitle="Sample order records."/><div className="nd-scroll-chips">{ORDER_STATUSES.map(x=><Chip key={x} active={studioStatus===x} onClick={()=>setStudioStatus(x)}>{x}</Chip>)}</div>{[{id:"ND-1042",name:"Nadine M.",item:"Minimal Desk Lamp",amount:75000,status:"Paid"},{id:"ND-1041",name:"Eric N.",item:"Arc Side Chair",amount:245000,status:"Packed"},{id:"ND-1040",name:"Aline K.",item:"Soko Desk Tray",amount:32000,status:"New"}].filter(x=>studioStatus==="All"||x.status===studioStatus).map(o=><Card key={o.id}><div className="nd-row-between"><b>{o.id}</b><span className="nd-status">{o.status}</span></div><p>{o.item} · {o.name}</p><b><Money value={o.amount}/></b><div className="nd-inline-actions"><Button variant="soft" onClick={()=>notify("Order marked fulfilled in demo.")}>Mark fulfilled</Button><Button variant="outline" onClick={()=>openSheet("approval",{title:"Refund "+o.id,risk:"Refunds are simulated. No payment is processed."})}>Refund</Button></div></Card>)}</div>;
    if(sub==="bookings")return <div className="nd-page"><Header title="Bookings" subtitle="Availability calendar and reservation requests."/><Card><Title title="Availability calendar" action="Edit hours" onAction={()=>notify("Availability editor opened.")}/><div className="nd-calendar">Mon　Tue　Wed　Thu　Fri　Sat　Sun<br/><b>22　23　24　25　26　27　28</b></div><div className="nd-setting-row"><b>Accept bookings</b><Toggle checked onChange={()=>notify("Booking availability changed.")}/></div></Card>{["Lake View Suite · 21 Dec","Design consultation · 22 Dec","Studio visit · 23 Dec"].map(x=><div className="nd-list-row" key={x}>{x}<div><Button onClick={()=>notify("Booking confirmed in demo.")}>Confirm</Button><Button variant="outline" onClick={()=>notify("Booking declined in demo.")}>Decline</Button></div></div>)}</div>;
    if(sub==="content")return <div className="nd-page"><Header title="Content studio" subtitle="Create drafts from approved catalogue content."/><Card><span className="nd-status">Draft campaign</span><h3>Light up focused work</h3><p>Introduce the Minimal Desk Lamp and highlight its warm finish.</p><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Approve campaign draft",risk:"Approval is required before scheduling or publishing."})}>Approve</Button><Button variant="outline" onClick={()=>notify("Draft edited.")}>Edit</Button><Button variant="soft" onClick={()=>notify("Schedule picker opened.")}>Schedule</Button></div></Card></div>;
    if(sub==="analytics")return <div className="nd-page"><Header title="Analytics" subtitle="Sample business performance."/><div className="nd-tabs">{["7 days","30 days","90 days"].map(x=><button key={x} className={filter===x?"is-active":""} onClick={()=>setFilter(x)}>{x}</button>)}</div><Card><Title title="Visits"/><div className="nd-bars">{[32,45,38,64,52,79,71].map((x,i)=><i key={i} style={{height:x+"%"}}/>)}</div></Card><div className="nd-stat-grid">{[["Engagement","8.4%"],["Enquiries","38"],["Conversion","3.2%"],["Sales","1.24M RWF"]].map(x=><Card key={x[0]}><small>{x[0]}</small><b>{x[1]}</b></Card>)}</div><Card><Title title="Conversion funnel"/>{["Visits · 2,840","Enquiries · 38","Orders · 16"].map((x,i)=><div className="nd-progress-row" key={x}>{x}<i style={{width:[100,44,24][i]+"%"}}/></div>)}</Card></div>;
    return <div className="nd-page"><Header title="Studio integrations" subtitle="Connect the services your business uses."/><Button onClick={()=>go("/integrations")}>Open integrations and developer</Button></div>;
  }

  function Publishing(){if(route==="/publish/domain")return <div className="nd-page"><Header title="Custom domain" subtitle="Connect a domain you own."/><Field label="Domain name" value={domainName} onChange={setDomainName}/><div className="nd-steps">{["Domain","Verify","DNS","HTTPS"].map((x,i)=><span className={domainStep>=i?"is-active":""} key={x}>{i+1}. {x}</span>)}</div><Card><b>{["Add your domain","Verify ownership","Update DNS records","Connection status"][domainStep]}</b><p>{["Enter the domain you control.","Add the TXT record shown below.","Add the DNS records with your provider.","DNS found · HTTPS pending · Renewal monitoring enabled."][domainStep]}</p>{domainStep===1?<pre>TXT nodemia-verification=demo-8f40</pre>:null}{domainStep===2?<div className="nd-table"><b>Type</b><b>Name</b><b>Value</b><span>CNAME</span><span>www</span><span>sites.nodemia.com</span><span>TXT</span><span>@</span><span>nodemia-domain=demo</span></div>:null}</Card><div className="nd-inline-actions"><Button variant="outline" onClick={()=>setDomainStep(v=>Math.max(0,v-1))}>Back</Button><Button onClick={()=>setDomainStep(v=>Math.min(3,v+1))}>Continue</Button></div></div>;
    if(route==="/publish/preview")return <PublicSite handle={username} onChat={()=>{setChat(chatItems[0]);go("/chat/yael");}}/>;
    return <div className="nd-page"><Header title="Publish center" subtitle="Every profile can become a website."/><Card className="nd-address-card"><small>YOUR PUBLIC ADDRESS</small><h2>{domainName}</h2><div className="nd-inline-actions"><Button variant="soft" onClick={()=>notify("Address copied.")}>Copy</Button><Button variant="outline" onClick={()=>go("/publish/preview")}>Open preview</Button></div><div className="nd-setting-row"><b>Published</b><Toggle checked={published} onChange={v=>openSheet("approval",{title:v?"Unpublish website":"Publish website",action:"publish",before:published?"Public":"Unpublished",after:v?"Unpublished":"Public",risk:"Public pages may be available to search engines. Confirm page visibility before publishing."})}/></div></Card><div className="nd-tabs"><button className="is-active">Mobile preview</button><button onClick={()=>notify("Desktop preview selected.")}>Desktop preview</button></div><Title title="Pages and visibility"/>{["Home","Products","Bookings","About"].map(x=><div className="nd-setting-row" key={x}><div><b>{x}</b><small>Public · Search indexing on</small></div><button onClick={()=>notify(x+" visibility options opened.")}>Edit</button></div>)}<div className="nd-setting-row"><b>Allow search indexing</b><Toggle checked onChange={()=>notify("Indexing preference changed.")}/></div><Title title="Custom domain"/><div className="nd-list-row">{domainName}<button onClick={()=>go("/publish/domain")}>Configure ›</button></div><Title title="SEO settings"/><Field label="SEO title" value={profileName+" — Nodemia"} onChange={()=>{}}/><Field label="Description" value={profileBio} onChange={()=>{}}/><div className="nd-setting-row"><b>Structured data</b><Toggle checked onChange={()=>notify("Structured data toggled.")}/></div><Card><b>Social share preview</b><p>{profileName} — Nodemia · https://{domainName}</p></Card><Callout>Publishing makes your page available to search engines. It does not guarantee indexing, ranking or traffic.</Callout><Button variant="soft" onClick={()=>openSheet("viewer",{title:"sitemap.xml / robots.txt",content:"https://"+domainName+"/sitemap.xml"})}>View sitemap.xml / robots.txt</Button></div>;
  }

  function PublicSite({handle:publicHandle,onChat}){const own=publicHandle===username;return <div className="nd-public-page nd-public-profile-page"><ProfileHeader handle={publicHandle} name={own?profileName:"Mugambi N."} bio={own?"Creator & Builder":"Creator & photographer"} location="Kigali, Rwanda" initials={own?initials:"MN"} profilePhoto={own?profilePhoto:OTHER_PROFILE_PHOTO} coverPhoto={own?(coverBlurPhoto||profileBlurPhoto||coverPhoto||profilePhoto):OTHER_PROFILE_PHOTO} coverBlur={coverBlur} own={false} followers={own?"536":"12.4K"} following={own?"965":"321"} posts={own?"24":"86"} onAccount={()=>openSheet("accounts")} onMenu={()=>notify("Public profile menu opened.")} onFollow={()=>notify("Followed in this demo.")} onSayHi={onChat}/><section className="nd-public-section"><Title title="Mood boards"/><div className="nd-mood-scroll nd-profile-mood-grid"><button className="nd-mood mood-one">UI | UX</button><button className="nd-mood mood-two">Forms</button><button className="nd-mood mood-three">Photography</button><button className="nd-mood mood-four">Type</button></div></section><section className="nd-public-section"><Title title="Products"/><div className="nd-public-products">{PRODUCTS.map(p=><Card key={p.id}><div className="nd-product-thumb">▧</div><b>{p.title}</b><span><Money value={p.price}/></span><Button variant="soft" onClick={onChat}>Ask about item</Button></Card>)}</div></section><section className="nd-public-cta"><Button onClick={onChat}>Chat on nodemia</Button><Button variant="white" onClick={()=>notify("Booking request is a demo.")}>Book</Button></section><footer>© Nodemia · {publicHandle}.nodemia.com</footer></div>;}

  function Import(){return <div className="nd-page"><Header title="Import a website" subtitle="Import only content you own or may use."/><Field label="Website URL" value={importUrl} onChange={setImportUrl} placeholder="https://example.com"/><Card><Title title="1. Verify ownership"/><p>Choose an ownership proof: HTML meta tag, sitemap, official API or authorized connector.</p><Button onClick={()=>{if(!importUrl.startsWith("https://"))notify("Enter a valid HTTPS URL.");else{setImportVerified(true);notify("Ownership marked verified in demo.");}}}>Verify website</Button><span className="nd-status">{importVerified?"Verified · demo":"Needs verification"}</span></Card><Card><Title title="2. AI scan"/><Callout warning>Unverified websites are not scanned. This prototype does not crawl external pages.</Callout><Button disabled={!importVerified} onClick={()=>setImportScanned(true)}>Start mock scan</Button>{importScanned?<div className="nd-progress-meter"><i/></div>:null}<small>Respects robots rules and site terms; no external site has been fetched.</small></Card>{importScanned?<><Title title="3. Asset picker"/>{["Homepage hero image","Minimal desk lamp","About page photograph"].map(x=><div className="nd-setting-row" key={x}><label><input type="checkbox" defaultChecked/> {x}</label><small>Source URL retained · Attribution required</small></div>)}<Title title="4. Draft posts"/><Card><b>Draft from imported content</b><p>Nothing publishes without approval.</p><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Approve imported draft",risk:"No imported content is published before approval."})}>Approve</Button><Button variant="outline" onClick={()=>notify("Draft editor opened.")}>Edit</Button><Button variant="ghost" onClick={()=>notify("Draft discarded.")}>Discard</Button></div></Card><div className="nd-setting-row"><b>Keep approved price and availability in sync</b><Toggle checked={false} onChange={()=>notify("Sync is a mock control.")}/></div></>:null}</div>;}

  function Integrations(){const id=route.split("/")[2];const map={connected:"Connected",api:"API and keys",webhooks:"Webhooks",mcp:"MCP",extensions:"Extensions",secrets:"Secrets",audit:"Audit",consent:"OAuth consent"};const cur=map[id]||integrationTab;return <div className="nd-page"><Header title="Integrations & developer" subtitle="Scoped, visible and revocable access."/><div className="nd-scroll-chips">{INTEGRATION_TABS.map(x=><Chip key={x} active={integrationTab===x} onClick={()=>{setIntegrationTab(x);go("/integrations/"+({"Connected":"connected","API and keys":"api","Webhooks":"webhooks","MCP":"mcp","Extensions":"extensions","Secrets":"secrets","Audit":"audit"}[x]));}}>{x}</Chip>)}</div><Callout warning>A public profile URL is not authorization. Private messages and customer data require sign-in and explicit permission.</Callout>{cur==="OAuth consent"?<><Card><b>Studio Connector</b><p>Review exactly what this app is requesting before connecting it to Nodemia.</p></Card><Title title="Public scopes · read only"/>{["Public profile","Published posts","Public product catalogue"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><span className="nd-status">Read</span></div>)}<Title title="Private scopes"/><Callout warning>Messages, drafts, customer records, commerce and files are private. Enable each scope only when required. Public access does not imply private authorization.</Callout>{["Messages","Drafts","Customer records","Commerce and orders","Private files"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={false} onChange={()=>notify(x+" scope toggled for review.")}/></div>)}<Title title="Permission expiry"/><div className="nd-choice-chips">{["24 hours","7 days","30 days"].map(x=><Chip key={x} onClick={()=>notify("Expiry set to "+x+".")}>{x}</Chip>)}</div><div className="nd-inline-actions"><Button onClick={()=>openSheet("approval",{title:"Allow Studio Connector",risk:"Grant only explicitly selected scopes. Access can be revoked later."})}>Allow</Button><Button variant="outline" onClick={()=>go("/integrations")}>Deny</Button></div></>:cur==="Connected"?<>{CONNECTIONS.map(c=><Card key={c.id}><div className="nd-row-between"><b>{c.name}</b><span className="nd-status">{c.status}</span></div><p>{c.scope}</p><small>Last used: {c.used}</small><div className="nd-inline-actions"><Button variant="soft" onClick={()=>go("/integrations/consent")}>Review</Button><Button variant="outline" onClick={()=>openSheet("approval",{title:"Revoke "+c.name,risk:"Revoking access stops this integration from accessing the selected scopes."})}>Revoke</Button></div></Card>)}</>:cur==="API and keys"?<><Card><b>Public API</b><p>GET /v1/public/profile · Public profile and published content.</p><b>Private API</b><p>GET /v1/private/messages · Requires authenticated identity and explicit scopes.</p></Card><Title title="Scoped tokens"/><Card><b>nodemia-demo-token</b><small>profile:read · content:read · Expires in 7 days</small><Button variant="outline" onClick={()=>notify("Token revoked in demo.")}>Revoke token</Button></Card><div className="nd-progress-meter"><i/></div></>:cur==="Webhooks"?<><Field label="Endpoint URL" value={importUrl} onChange={setImportUrl} placeholder="https://your-service.example/webhook"/><Title title="Events"/>{["New enquiry","New order","New booking"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked onChange={()=>notify(x+" event toggled.")}/></div>)}<Card><small>Signing secret</small><b>whsec_••••••••••••</b><p>Masked; never exposed in client code.</p></Card>{["200 · order.created","202 · enquiry.created","500 · booking.created"].map(x=><div className="nd-list-row" key={x}>{x}<button onClick={()=>notify("Webhook retry queued in demo.")}>Retry</button></div>)}</>:cur==="MCP"?<><Field label="MCP server URL" value={importUrl} onChange={setImportUrl}/><Title title="Exposed tools"/>{["search_catalogue","check_availability","create_draft"].map(x=><div className="nd-setting-row" key={x}><b>{x}</b><Toggle checked={x!=="create_draft"} onChange={()=>notify(x+" permission changed.")}/></div>)}<Card><b>Connected AI clients</b><p>nodemia AI · Local test client</p></Card></>:cur==="Extensions"?<>{["Catalogue Sync · v1.2.0","Booking Helper · v0.8.4"].map(x=><Card key={x}><div className="nd-row-between"><b>{x}</b><span className="nd-status">Sandboxed</span></div><p>CPU 14% · Memory 96 MB · Exec 82 ms · Storage 12 MB · Network egress 0 MB · API rate 8/min</p><small>Outbound allow-list: api.nodemia.com</small><div className="nd-inline-actions"><Button variant="soft" onClick={()=>notify("Extension disabled.")}>Disable</Button><Button variant="outline" onClick={()=>notify("Previous version restored.")}>Roll back</Button><Button variant="ghost" onClick={()=>notify("Extension uninstalled.")}>Uninstall</Button></div></Card>)}</>:cur==="Secrets"?<><Card><b>Secrets vault</b><p>Secrets are stored in a vault and never exposed to client code or AI prompts.</p></Card>{["PAYMENT_PROVIDER_KEY","WEBHOOK_SIGNING_SECRET","STORE_SYNC_TOKEN"].map(x=><div className="nd-list-row" key={x}>{x}<span>••••••••••••</span></div>)}</>:<>{["Permission grant · public content read · 10:23","Tool call · catalogue search · 09:44","Admin change · AI agent enabled · Yesterday"].map(x=><div className="nd-list-row" key={x}>{x}<small>Actor: Ba Rouk</small></div>)}</>}</div>;}

  const settingGroups=[
    {title:"YOUR ACCOUNT",rows:[{id:"nodemia-account",label:"Nodemia Account",subtitle:"Password, security, personal details, switching or adding business accounts",icon:"user"}]},
    {title:"HOW YOU USE NODEMIA",rows:[{id:"saved",label:"Saved",icon:"bookmark"},{id:"archive",label:"Archive",icon:"archive"},{id:"activity",label:"Your activity",icon:"activity"},{id:"notifications",label:"Notifications",icon:"heart"},{id:"time-management",label:"Time management",icon:"clock"},{id:"ai-feed",label:"AI and feed",value:activeFeed,icon:"spark"}]},
    {title:"YOUR INSIGHTS AND TOOLS",rows:[{id:"professional-dashboard",label:"Professional dashboard",icon:"chart"},{id:"profile-type-tools",label:"Profile type and tools",value:accountType,icon:"sliders"},{id:"publishing-domains",label:"Publishing and domains",icon:"globe"},{id:"integrations-developer",label:"Integrations and developer",icon:"plug"},{id:"payments",label:"Payments",icon:"card"}]},
    {title:"WHO CAN SEE YOUR CONTENT",rows:[{id:"profile-privacy",label:"Profile privacy",value:"Public",icon:"lock"},{id:"close-friends",label:"Close friends",value:"12",icon:"users"},{id:"blocked",label:"Blocked",icon:"ban"},{id:"muted",label:"Muted",icon:"volume"},{id:"hidden-words",label:"Hidden words",icon:"message-square"}]},
    {title:"WHAT YOU SEE",rows:[{id:"favourites",label:"Favourites",icon:"star"},{id:"content-preferences",label:"Content preferences",icon:"sliders"},{id:"like-share-counts",label:"Like and share counts",icon:"heart"},{id:"language-translation",label:"Language and translation",icon:"globe"},{id:"accessibility",label:"Accessibility",icon:"accessibility"}]},
    {title:"YOUR DATA",rows:[{id:"export",label:"Export your data",icon:"download"},{id:"help-support",label:"Help and support",icon:"help"}]}
  ];
  const settingLabels=Object.fromEntries(settingGroups.flatMap(group=>group.rows.map(row=>[row.id,row.label])));
  function openSettingsRow(id){
    if(id==="saved"){go("/saved");return;}
    if(id==="notifications"){go("/notifications");return;}
    if(id==="ai-feed"){go("/ai");return;}
    if(id==="professional-dashboard"){go("/studio");return;}
    if(id==="publishing-domains"){go("/publish");return;}
    if(id==="integrations-developer"){go("/integrations");return;}
    go("/settings/"+id);
  }
  function Settings(){
    const sub=route.split("/")[2]||"";
    if(!sub){
      const query=settingsQuery.trim().toLowerCase();
      const groups=settingGroups.map(group=>({...group,rows:group.rows.filter(row=>(group.title+" "+row.label+" "+(row.subtitle||"")+" "+(row.value||"")).toLowerCase().includes(query))})).filter(group=>group.rows.length);
      return <div className="nd-page nd-settings-page">
        <Header title="Settings and activity" onBack={()=>go(settingsReturnTo||"/profile")}/>
        <SearchBar value={settingsQuery} onChange={setSettingsQuery} placeholder="Search settings and activity…"/>
        {groups.map(group=><section className="nd-settings-group" key={group.title}><h2>{group.title}</h2>{group.rows.map(row=><button key={row.id} className="nd-settings-row" onClick={()=>openSettingsRow(row.id)}><span className="nd-settings-icon"><Icon name={row.icon} size={24}/></span><span className="nd-settings-copy"><strong>{row.label}</strong>{row.subtitle?<small>{row.subtitle}</small>:null}</span>{row.value?<small className="nd-settings-value">{row.value}</small>:null}<Icon name="chevron-right" size={22}/></button>)}</section>)}
        <button className="nd-settings-logout" onClick={onSignOut}>Log out</button>
      </div>;
    }
    const title=settingLabels[sub]||sub.replace(/-/g," ").replace(/\b\w/g,x=>x.toUpperCase());
    const back=()=>go("/settings");
    const isToggleGroup=["profile-privacy","time-management","content-preferences","like-share-counts","accessibility","muted","blocked","hidden-words","close-friends","favourites"].includes(sub);
    if(sub==="nodemia-account")return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card><div className="nd-account-settings-profile"><Avatar initials={initials} size="xl"/><div><b>{profileName||DEMO_USER.name}</b><small>@{username||DEMO_USER.handle}</small></div></div><div className="nd-list-row">Personal details <b>{profileName}</b></div><div className="nd-list-row">Username <b>@{username}</b></div><div className="nd-list-row">Email <b>{user?.email||"Not available"}</b></div><button className="nd-settings-row" onClick={()=>openSheet("edit-profile")}>Edit profile <Icon name="chevron-right"/></button><button className="nd-settings-row" onClick={()=>notify("Password reset flow is handled by account authentication.")}>Password and security <Icon name="chevron-right"/></button><button className="nd-settings-row" onClick={()=>openSheet("accounts")}>Switch or add accounts <Icon name="chevron-right"/></button></Card></div>;
    if(sub==="profile-type-tools")return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card><p>Select the account mode used by this preview.</p>{["Individual","Business"].map(x=><button key={x} className="nd-settings-choice" onClick={()=>{setAccountType(x);go("/profile");notify("Account type updated locally.");}}><span>{x}</span><b>{accountType===x?"✓":"○"}</b></button>)}</Card><Button onClick={()=>go("/studio")}>Open Business Studio</Button></div>;
    if(sub==="export")return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card><b>Download a copy of your Nodemia data</b><p>Export the profile and demo content currently stored in this session.</p><Button onClick={()=>{try{const blob=new Blob([JSON.stringify({profile:{name:profileName,handle:username,bio:profileBio},posts:postsAdded,settings:settingsValues},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="nodemia-export.json";a.click();URL.revokeObjectURL(url);notify("Your export was prepared.");}catch(e){notify("Export could not be created.");}}}>Download export</Button></Card></div>;
    if(sub==="help-support")return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card><b>Help centre</b><p>Find help with your profile, privacy, publishing and connected tools.</p><Button onClick={()=>notify("Help centre is available in this preview.")}>Open help centre</Button><Button variant="outline" onClick={()=>notify("Support contact options opened.")}>Contact support</Button></Card></div>;
    if(sub==="payments")return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card><b>Payment methods</b><p>No payment methods are saved in this demo.</p><Button onClick={()=>notify("Payment method setup is not connected.")}>Add payment method</Button></Card><Card><b>Orders and receipts</b><p>Payment processing is not active in this preview.</p></Card></div>;
    if(sub==="ai-provider")return <div className="nd-page nd-settings-detail"><Header title="AI provider" onBack={back}/><Card><p>Choose which configured server-side provider Nodemia AI should call.</p>{[{id:"gemini",name:"Google Gemini"},{id:"xai",name:"Grok by xAI"}].map(x=><button key={x.id} className="nd-settings-choice" onClick={()=>{setAssistantProvider(x.id);try{localStorage.setItem("nodemia.ai.provider",x.id);}catch(error){}}}><span>{x.name}</span><b>{assistantProvider===x.id?"✓":"○"}</b></button>)}</Card><Callout>API keys must be stored as Supabase Edge Function secrets. They are never placed in the browser or Render public variables.</Callout><Button onClick={()=>{go("/settings");notify("AI provider preference updated.");}}>Save provider</Button></div>;
    if(sub==="ai-feed")return Ai();
    if(isToggleGroup){
      const rows=({
        "profile-privacy":[["Private account",false],["Allow profile mentions",true],["Allow tags",true]],
        "time-management":[["Daily reminder",true],["Quiet mode",false],["Pause notifications",false]],
        "content-preferences":[["Sensitive content",true],["Suggested content",true],["Personalized feed",true]],
        "like-share-counts":[["Hide like counts",false],["Hide share counts",false]],
        "accessibility":[["Reduce motion",false],["Captions",true],["Screen reader labels",true]],
        "muted":[["Mute story updates",false],["Mute messages",false]],
        "blocked":[["Blocked accounts",false]],
        "hidden-words":[["Hide comments containing selected words",false]],
        "close-friends":[["Close friends list",false]],
        "favourites":[["Show favourites first",true]]
      })[sub]||[];
      return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card>{rows.map(([label,defaultValue])=><div className="nd-setting-row" key={label}><div><b>{label}</b></div><Toggle checked={settingsValues[sub+":"+label]??defaultValue} onChange={value=>setSettingsValues(s=>({...s,[sub+":"+label]:value}))}/></div>)}{sub==="profile-privacy"?<p>Your current profile visibility is Public.</p>:null}{sub==="close-friends"?<p>12 accounts are in your close friends list.</p>:null}</Card></div>;
    }
    const rowsByPage={
      "archive":[["Stories archive",true],["Posts archive",true],["Live archive",false]],
      "activity":[["Time spent",true],["Interactions",true],["Account history",true]],
      "password-security":[["Two-factor authentication",false],["Login alerts",true],["Saved login information",false]],
      "favourites":[["Favourite accounts",true]],
      "language-translation":[["App language",true],["Translation language",true],["Translate captions",true]]
    };
    return <div className="nd-page nd-settings-detail"><Header title={title} onBack={back}/><Card>{(rowsByPage[sub]||[["Enable "+title.toLowerCase(),true],["Show recommendations",true],["Allow updates",false]]).map(([label,defaultValue])=><div className="nd-setting-row" key={label}><div><b>{label}</b></div><Toggle checked={settingsValues[sub+":"+label]??defaultValue} onChange={value=>setSettingsValues(s=>({...s,[sub+":"+label]:value}))}/></div>)}</Card><Callout>These controls are stored locally in this prototype.</Callout></div>;
  }
  function SavedPage(){
    const rows=allPosts.filter(post=>saved[post.id]);
    return <div className="nd-page"><Header title="Saved" onBack={()=>go("/settings")}/>{rows.length?<div className="nd-profile-grid">{rows.map((post,i)=><button key={post.id} className={"nd-profile-tile nd-tile-"+(i%5)} onClick={()=>openSheet("details",{post})}/>)}</div>:<Empty title="Nothing saved yet" text="Saved posts and products will appear here."/>}</div>;
  }

  function Onboarding(){if(route==="/welcome")return <div className="nd-page nd-welcome"><Wordmark/><div className="nd-welcome-art">n.</div><h1>Your account.<br/>Your experience.<br/>Your AI. Your connections.</h1><p>A social network where your profile can become a programmable storefront.</p><Button className="nd-full" onClick={()=>go("/onboarding/type")}>Continue with phone / email ↗</Button><Button variant="outline" className="nd-full" onClick={onSignOut}>Log in</Button></div>;
    const step=route.split("/")[2];if(step==="type")return <div className="nd-page"><Header title="Choose your account" subtitle="You can add another account later."/><div className="nd-choice-grid">{["Individual","Business"].map(x=><button className={accountType===x?"is-selected":""} key={x} onClick={()=>setAccountType(x)}><Avatar initials={x==="Individual"?"BR":"MS"} tone={x==="Individual"?"sunset":"forest"} size="xl"/><b>{x}</b><small>{x==="Individual"?"Creator, friend, portfolio":"Storefront, bookings, AI sales agent"}</small></button>)}</div><Button className="nd-full" onClick={()=>go("/onboarding/handle")}>Continue</Button></div>;
    if(step==="handle")return <div className="nd-page"><Header title="Choose your handle"/><Field label="Your handle" value={handle} onChange={setHandle} hint="Availability is simulated in this demo."/><div className="nd-handle-preview">{handle||"yourname"}<b>.nodemia.com</b></div><Button className="nd-full" onClick={()=>go("/onboarding/interests")}>Check and continue</Button></div>;
    if(step==="interests")return <div className="nd-page"><Header title="What are you into?" subtitle="Select interests to seed your first feed."/><div className="nd-choice-chips">{INTERESTS.map(x=><Chip key={x} active={interestList.includes(x)} onClick={()=>setInterestList(v=>v.includes(x)?v.filter(y=>y!==x):[...v,x])}>{x}</Chip>)}</div><Button className="nd-full" onClick={()=>go("/onboarding/profile")}>Continue</Button></div>;
    return <div className="nd-page"><Header title="Describe your profile" subtitle="Nodemia AI can propose a profile layout."/><Field label="Describe yourself or your business" value={aiPrompt} onChange={setAiPrompt} multiline placeholder="I'm a designer in Kigali who builds digital products…"/><Callout>AI proposes profile changes. You review and approve every update before it goes live.</Callout><Button onClick={()=>go("/customize")}>Build my profile with AI</Button><Button variant="ghost" onClick={()=>go("/home")}>Skip for now</Button></div>;}

  function Cart(){const lines=cart.length?cart:[POSTS[1]],total=lines.reduce((s,p)=>s+Number(p.price||75000),0);return <div className="nd-page"><Header title="Your cart" subtitle="Review items before checkout."/>{lines.map((p,i)=><Card key={p.id+i}><div className="nd-row-between"><b>{p.title||p.headline}</b><button onClick={()=>setCart(v=>v.filter((_,n)=>n!==i))}>Remove</button></div><p>{p.account} · Qty 1</p><Money value={p.price||75000}/></Card>)}<Card><div className="nd-row-between"><b>Total</b><b><Money value={total}/></b></div></Card><Button className="nd-full" onClick={()=>openSheet("checkout",{post:lines[0],total})}>Checkout</Button><Callout warning>Payments are simulated. No payment provider is contacted.</Callout></div>;}

  function Screen(){if(route==="/home")return Home();if(route==="/explore")return Explore();if(route==="/reels")return Reels();if(route==="/messages")return Messages();if(route.startsWith("/chat/"))return Thread();if(route==="/profile"||route.startsWith("/profile/"))return Profile();if(route.startsWith("/u/"))return Profile({publicProfile:true,publicHandle:route.split("/")[2]||username||DEMO_USER.handle});if(route==="/notifications")return Notifications();if(route==="/saved")return SavedPage();if(route.startsWith("/onboarding/")||route==="/welcome")return Onboarding();if(route.startsWith("/create"))return Create();if(route==="/ai")return Ai();if(route==="/customize")return Customize();if(route.startsWith("/studio"))return Studio();if(route.startsWith("/publish"))return Publishing();if(route==="/import")return Import();if(route.startsWith("/integrations"))return Integrations();if(route.startsWith("/settings"))return Settings();if(route==="/cart")return Cart();if(route.startsWith("/site/"))return PublicSite({handle:route.split("/")[2]||username||DEMO_USER.handle,onChat:()=>openChat(chatItems[0]||CHATS[0])});return <div className="nd-page"><Header title="Nodemia" subtitle="Your programmable social space."/><Empty title="Route ready" text={route}/><Button onClick={()=>go("/home")}>Back home</Button></div>;}

  const mainTab=["/home","/reels","/messages","/profile"].includes(route);
  const hideNav=!mainTab||route.startsWith("/create")||route.startsWith("/chat/");
  const hideSidebar=route==="/welcome"||route.startsWith("/onboarding")||route.startsWith("/create")||route.startsWith("/chat/")||route==="/settings"||route.startsWith("/settings/")||route.startsWith("/studio/")||route.startsWith("/site/")||route==="/publish/preview";
  const navItems=[["home","Home","home"],["reels","Reels","reels"],["messages","Chats","send"],["explore","Explore","search"],["notifications","Notifications","heart"],["create","Create","plus"],["profile","Profile","user"],...(accountType==="Business"?[["studio","Business Studio","spark"]]:[])];
  function onViewportScroll(e){const top=e.currentTarget.scrollTop;if(scrolled!==(top>90))setScrolled(top>90);if(route==="/messages"&&top>0&&chatStoriesExpanded){setChatStoriesExpanded(false);const node=chatStoriesRef.current;if(node)node.style.setProperty("--p","0");}}
  function DesktopSidebar(){return <aside className={"nd-desktop-sidebar"+(sidebarExpanded?" is-expanded":"")}><div className="nd-sidebar-brand"><Wordmark/><button onClick={()=>setSidebarExpanded(v=>!v)} aria-label={sidebarExpanded?"Collapse sidebar":"Expand sidebar"}><Icon name="menu" size={24}/></button></div><nav>{navItems.map(([id,label,icon])=><button key={id} className={(route==="/"+id?"is-active":"")} onClick={()=>go(id==="create"?"/create":"/"+id)}><Icon name={icon} size={28}/><span>{label}</span></button>)}</nav><button className="nd-sidebar-ai" onClick={()=>{if(assistantLongFired.current){assistantLongFired.current=false;return;}setAssistantMode("popup");}} onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold} aria-label="Open nodemia AI"><b>n.</b></button></aside>;}
  return <main className={"nd-app-shell"+(route.startsWith("/site/")||route==="/publish/preview"?" nd-public-shell":"")+(sidebarExpanded?" nd-sidebar-expanded":"")+(hideSidebar?" nd-no-sidebar":"")}>
    {!hideSidebar?DesktopSidebar():null}
    <div className="nd-app-viewport" onScroll={onViewportScroll}><RouteErrorBoundary key={route+":"+routeRetry} onRetry={retryCurrentRoute}><RouteRenderer renderRoute={Screen}/></RouteErrorBoundary></div>
    {!hideNav?<div className={"nd-floating-controls"+(scrolled?" is-compact":"")}><nav className="nd-bottom-nav">{[["home","Home"],["reels","Reels"],["messages","Chats"],["profile","Profile"]].map(([id,label])=><button key={id} onClick={()=>go("/"+id)} className={route==="/"+id?"is-active":""} aria-label={label}><Icon name={id==="messages"?"send":id==="profile"?"user":id} size={30}/><span>{label}</span></button>)}</nav><button className="nd-ai-fab" onClick={()=>{if(assistantLongFired.current){assistantLongFired.current=false;return;}setAssistantMode("popup");}} onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold} aria-label="Open nodemia AI"><span>n</span><i>.</i><b style={{background:"conic-gradient(#F28C28 "+fabProgress*360+"deg,transparent 0)"}}/></button></div>:null}
    {toast?<div className="nd-toast" role="status">{toast}</div>:null}
    {Sheet()}
    {StoryViewer()}
    {assistantMode!=="closed"?<AssistantOverlay mode={assistantMode} onMode={setAssistantMode} messages={assistantMessages} onSend={sendAssistantMessage} onPlus={()=>setAssistantMenu(v=>!v)} onNew={resetAssistant} onClose={()=>{setAssistantMode("closed");setAssistantMenu(false);}}/>:null}
    {assistantMenu&&assistantMode!=="closed"?<div className="nd-assistant-menu-backdrop" onClick={()=>setAssistantMenu(false)}><div className="nd-assistant-menu" onClick={e=>e.stopPropagation()}>{["Attach photo","Feed preferences","Customize my profile","Draft a post"].map(x=><button key={x} onClick={()=>handleAssistantMenu(x)}>{x}</button>)}</div></div>:null}
    {globalError?<div className="nd-global-error-backdrop"><ErrorCard error={globalError} onRetry={retryCurrentRoute}/></div>:null}
  </main>;
}

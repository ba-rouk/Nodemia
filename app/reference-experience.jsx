"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { resolveFollowId } from "../lib/follow-suggestions";

const paths = {
  search: <><circle cx="11" cy="11" r="7.5"/><path d="m16.5 16.5 4 4"/></>,
  heart: <path d="M20.2 8.8c0 5.2-8.2 10.1-8.2 10.1S3.8 14 3.8 8.8A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.2 2.7Z"/>,
  heartFill: <path d="M20.2 8.8c0 5.2-8.2 10.1-8.2 10.1S3.8 14 3.8 8.8A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.2 2.7Z" fill="currentColor"/>,
  bookmark: <path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z"/>,
  bookmarkFill: <path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z" fill="currentColor"/>,
  message: <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.3-.7L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5Z"/>,
  send: <><path d="m21 3-7.2 18-3.7-7.1L3 10.2 21 3Z"/><path d="m10.1 13.9 5-5"/></>,
  cart: <><path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 1.9-1.4L21 8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
  volume: <><path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></>,
  volumeMute: <><path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="m17 9 5 6m0-6-5 6"/></>,
  play: <path d="m8 5 12 7-12 7V5Z" fill="currentColor"/>,
  chat: <path d="M20.5 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.8-.8L3 21l1.8-4.4A8.5 8.5 0 1 1 20.5 11.5Z"/>,
  home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z" fill="currentColor"/>,
  reels: <><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 9 5 3-5 3V9Z"/><path d="M7 4 10 8M14 4l3 4"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></>,
  arrowUpRight: <path d="M7 17 17 7M7 7h10v10"/>,
  arrowLeft: <path d="m15 18-6-6 6-6M9 12h12"/>,
  arrowRight: <path d="M5 12h14m-7-7 7 7-7 7"/> ,
  arrowUp: <path d="M12 19V5m-7 7 7-7 7 7"/> ,
  arrowDown: <path d="M12 5v14m-7-7 7 7 7-7"/> ,
  check: <path d="m5 12 4 4L19 6"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,
  refresh: <><path d="M20 7v5h-5"/><path d="M4.5 11a7.5 7.5 0 0 1 13-4L20 12M4 17v-5h5"/><path d="M19.5 13a7.5 7.5 0 0 1-13 4L4 12"/></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></>,
  monitor: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  sparkle: <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z"/><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z"/></>,
  music: <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  close: <path d="m18 6-12 12M6 6l12 12"/>,
  key: <><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18 5l2 2"/></>,
  wifi: <path d="M5 9a11 11 0 0 1 14 0M8 12a6.5 6.5 0 0 1 8 0M11 15a2 2 0 0 1 2 0M12 19h.01"/>,
  signal: <path d="M4 19h3V9H4zM10 19h3V6h-3zM16 19h4V3h-4z" fill="currentColor" stroke="none"/>,
  battery: <><rect x="3" y="6" width="17" height="12" rx="2"/><path d="M22 10v4M6 9h11v6H6z" fill="currentColor" stroke="none"/></>,
  pencil: <><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/><path d="M13 20h8"/></>,
  layout: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></>
};

function Icon({ name, size = 21, className = "" }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || null}</svg>;
}

function StatusBar({ profile = false }) {
  return profile
    ? <div className="nr-status nr-profile-status"><span>10:38</span><span className="nr-status-right"><Icon name="key" size={14}/><Icon name="wifi" size={15}/><Icon name="signal" size={15}/><Icon name="battery" size={17}/><span>41%</span></span><i className="nr-island"/></div>
    : <div className="nr-status"><span>9:41</span><span className="nr-status-right"><Icon name="wifi" size={16}/><Icon name="signal" size={16}/><Icon name="battery" size={18}/></span><i className="nr-punch"/></div>;
}

function LampArtwork({ post, onMore }) {
  return <div className="nr-photo nr-lamp-photo" data-slot="home-product-lamp">
    <header className="nr-post-head nr-post-head-overlay"><div className="nr-avatar nr-avatar-orange">{post.initials}</div><div className="nr-post-author"><strong>{post.account}{post.verified?<span className="nr-verified">✓</span>:null}</strong><small>{post.category} · {post.location}</small></div><button className="nr-more" aria-label="More post options" onClick={onMore}>···</button></header>
    <img className="nr-photo-real" src="https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1200&q=85" alt="Desk lamp product photograph" loading="lazy"/>
    {/* Vector fallback remains behind the photo. */}
    <svg viewBox="0 0 780 385" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="nrLampWall" x2="0" y2="1"><stop stopColor="#b9b3a9"/><stop offset=".74" stopColor="#ded3bd"/><stop offset="1" stopColor="#b48c64"/></linearGradient>
        <radialGradient id="nrLampGlow"><stop stopColor="#fff5c3" stopOpacity=".95"/><stop offset=".28" stopColor="#ffdda0" stopOpacity=".5"/><stop offset="1" stopColor="#ffd69a" stopOpacity="0"/></radialGradient>
        <linearGradient id="nrWood" x2="0" y2="1"><stop stopColor="#b4875f"/><stop offset="1" stopColor="#805b3b"/></linearGradient>
        <linearGradient id="nrMetal" x2="1" y2="1"><stop stopColor="#0c4038"/><stop offset=".5" stopColor="#176052"/><stop offset="1" stopColor="#082d29"/></linearGradient>
      </defs>
      <rect width="780" height="385" fill="url(#nrLampWall)"/><ellipse cx="560" cy="247" rx="180" ry="155" fill="url(#nrLampGlow)"/><rect y="299" width="780" height="86" fill="url(#nrWood)"/>
      <path d="M0 316Q180 307 350 322T780 315" stroke="#e1bb8f" strokeWidth="3" fill="none" opacity=".55"/>
      <path d="M580 294V140q0-12-10-19l-59-43" stroke="#123f37" strokeWidth="12" strokeLinecap="round" fill="none"/><path d="M580 294V140q0-12-10-19l-59-43" stroke="#367365" strokeWidth="3" strokeLinecap="round" fill="none"/>
      <path d="M510 80 548 93 568 40Q571 34 563 32l-25-8q-8-2-10 6Z" fill="url(#nrMetal)"/><path d="M511 82 568 102 583 137q3 10-7 8l-75-26q-8-3-4-11Z" fill="url(#nrMetal)"/>
      <ellipse cx="580" cy="295" rx="51" ry="9" fill="#0c433b"/><path d="M529 295q51 20 102 0l-8 9q-43 12-86 0Z" fill="#0b332d"/><ellipse cx="580" cy="294" rx="51" ry="7" fill="#28675a"/>
      <circle cx="560" cy="119" r="56" fill="url(#nrLampGlow)"/>
    </svg>
    <div className="nr-photo-overlay"><div className="nr-eyebrow">{post.category}</div><div className="nr-photo-title">{post.title}</div><div className="nr-photo-subtitle">{post.description}</div><div className="nr-price-line">{post.priceLabel} <span>{post.stock} in stock</span></div></div>
  </div>;
}

function LakeArtwork({ post, onMore }) {
  return <div className="nr-photo nr-lake-photo" data-slot="home-lake-kivu">
    <header className="nr-post-head nr-post-head-overlay"><div className="nr-avatar nr-avatar-green">{post.initials}</div><div className="nr-post-author"><strong>{post.account}{post.verified?<span className="nr-verified">✓</span>:null}</strong><small>{post.category} · {post.location}</small></div><button className="nr-more" aria-label="More post options" onClick={onMore}>···</button></header>
    <img className="nr-photo-real" src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=85" alt="Beach and water travel photograph" loading="lazy"/>
    {/* Vector fallback remains behind the photo. */}
    <svg viewBox="0 0 780 385" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="nrSky" y2="1"><stop stopColor="#8ec4e7"/><stop offset="1" stopColor="#dceaf0"/></linearGradient><linearGradient id="nrLake" y2="1"><stop stopColor="#4d91ae"/><stop offset="1" stopColor="#164f69"/></linearGradient><linearGradient id="nrHill" y2="1"><stop stopColor="#5a8061"/><stop offset="1" stopColor="#254f3d"/></linearGradient></defs>
      <rect width="780" height="210" fill="url(#nrSky)"/><g fill="#fff" opacity=".65"><ellipse cx="170" cy="58" rx="68" ry="13"/><ellipse cx="207" cy="50" rx="42" ry="16"/><ellipse cx="615" cy="80" rx="75" ry="12"/></g>
      <path d="M0 180Q90 120 175 155T350 150Q490 82 610 160T780 135V280H0Z" fill="#71927a"/><path d="M0 208Q110 135 205 189T390 165Q535 115 640 178T780 154V300H0Z" fill="url(#nrHill)"/>
      <path d="M0 234Q120 186 215 210T425 190Q560 151 780 200V385H0Z" fill="#254b3b"/><path d="M0 235Q160 220 310 242T780 217V385H0Z" fill="url(#nrLake)"/>
      <path d="M0 263Q120 248 230 265T490 252T780 253" stroke="#8ab5c2" strokeWidth="3" fill="none" opacity=".4"/><path d="M0 314Q160 296 310 321T780 299" stroke="#9bc0c6" strokeWidth="2" fill="none" opacity=".3"/>
      <path d="M60 187 101 164 149 190Z" fill="#a94f32"/><rect x="75" y="187" width="65" height="27" fill="#e2d7bd"/><path d="M78 187 110 169 143 187" fill="#9f4b31"/>
      <path d="M182 210 218 188 261 209Z" fill="#a84e33"/><rect x="194" y="209" width="57" height="25" fill="#ded3ba"/><path d="M192 210 221 190 255 210" fill="#8e402b"/>
      <g fill="#244d36"><circle cx="51" cy="174" r="25"/><circle cx="159" cy="186" r="30"/><circle cx="284" cy="196" r="26"/><circle cx="700" cy="191" r="32"/></g>
    </svg>
    <div className="nr-photo-overlay"><div className="nr-eyebrow">{post.category}</div><div className="nr-photo-title">{post.title}</div><div className="nr-photo-subtitle">{post.description}</div><div className="nr-price-line">{post.priceLabel}</div></div>
  </div>;
}

function ProductCard({ title, price, slot, kind, onAsk, onShare }) {
  return <article className="nr-product-card">
    <div className={"nr-product-art nr-product-art-" + kind} data-slot={slot}>
      {/* Replace this CSS illustration with the corresponding product photograph. */}
      {kind === "lamp" ? <svg viewBox="0 0 300 190" aria-hidden="true"><rect width="300" height="190" fill="#e7e1d6"/><rect y="145" width="300" height="45" fill="#a98766"/><path d="M160 146V62l-39-29" stroke="#164b3e" strokeWidth="9" fill="none" strokeLinecap="round"/><path d="m120 28 34 9-16 40-48-15Z" fill="#155444"/><ellipse cx="160" cy="148" rx="38" ry="7" fill="#0f4a35"/><rect x="32" y="95" width="44" height="50" rx="4" fill="#b9c9b9"/><path d="M42 96q11-35 22 0" fill="#54846a"/></svg> : null}
      {kind === "chair" ? <svg viewBox="0 0 300 190" aria-hidden="true"><rect width="300" height="190" fill="#e9e5db"/><rect y="151" width="300" height="39" fill="#b9a489"/><path d="M76 58Q75 19 147 20Q220 20 216 58L206 103Q149 122 90 103Z" fill="none" stroke="#805034" strokeWidth="13"/><path d="M87 100Q148 119 207 100L212 117Q146 139 81 117Z" fill="#8b5939"/><path d="M91 114 83 178M202 114 216 178M104 120 111 176M193 120 185 176" stroke="#75472c" strokeWidth="9" strokeLinecap="round"/></svg> : null}
      {kind === "tray" ? <svg viewBox="0 0 300 190" aria-hidden="true"><rect width="300" height="190" fill="#e8e3d8"/><path d="M30 125 70 66 263 70 229 143Z" fill="#6e492f"/><path d="M38 118 75 76 252 79 219 133Z" fill="#8d5c37"/><path d="m83 83 50 0-16 43-59-2ZM145 84l43 0-15 45-45-1ZM199 84l39 0-16 42-38 0Z" fill="#bd8c5a" stroke="#70492e" strokeWidth="4"/></svg> : null}
    </div>
    <div className="nr-product-copy"><strong>{title}</strong><span>{price}</span><div className="nr-product-card-actions"><button onClick={onAsk}>Ask about item</button><button type="button" className="nr-share-circle" aria-label={"Share "+title} title={"Share "+title} onClick={onShare}><Icon name="send" size={19}/></button><button type="button" className="nr-chat-circle" aria-label={"Chat about "+title} title={"Chat about "+title} onClick={onAsk}><Icon name="chat" size={19}/></button></div></div>
  </article>;
}


const REEL_ITEMS = [
  {id:"mossgrove",account:"Mossgrove Studio",initials:"MS",verified:true,title:"Minimal Desk Lamp",caption:"A considered light for focused work. Warm emerald anodized finish.",category:"Product",type:"product",likes:2230,comments:86,shares:42,scene:"lamp",price:"75,000 RWF",videoSrc:"",chatTarget:"product"},
  {id:"kivu",account:"Kivu View Lodge",initials:"KV",verified:true,title:"Escape to the water",caption:"A quiet stay on the shores of Lake Kivu. Your view is waiting.",category:"Hotel",type:"hotel",likes:1204,comments:26,shares:19,scene:"lake",price:"185,000 RWF / night",videoSrc:"",chatTarget:"hotel"},
  {id:"umurava-service",account:"Umurava Creative",initials:"UC",verified:false,title:"Brand identity package",caption:"Logo, visual system and launch kit. Build a brand system that stays consistent.",category:"Service",type:"service",likes:318,comments:9,shares:5,scene:"design",price:"350,000 RWF",videoSrc:"",chatTarget:"service"},
  {id:"kigali-design-week",account:"Kigali Design Week",initials:"KD",verified:true,title:"Design Systems Kigali",caption:"A practical day of design systems talks at Kigali Innovation City.",category:"Event",type:"event",likes:622,comments:14,shares:7,scene:"design",price:"5,000 RWF",videoSrc:"",chatTarget:"event"},
  {id:"design-lab-course",account:"Design Lab Rwanda",initials:"DL",verified:false,title:"Product Design Foundations",caption:"Beginner-friendly product design course · 6 weeks.",category:"Education",type:"education",likes:744,comments:22,shares:8,scene:"design",price:"90,000 RWF",videoSrc:"",chatTarget:"education"},
  {id:"kigali-makers",account:"Kigali Makers",initials:"KM",verified:true,title:"Made locally, made with care",caption:"Meet the independent makers building something meaningful in Kigali.",category:"Local business",type:"business",likes:391,comments:17,shares:6,scene:"local",price:"",videoSrc:"",chatTarget:"local"},
  {id:"nodemia",account:"nodemia creator",initials:"BR",verified:false,title:"UI | UX process",caption:"From the first sketch to a clear, connected digital experience.",category:"Design",type:"ordinary",likes:846,comments:32,shares:14,scene:"design",price:"",videoSrc:"",chatTarget:"creator"},
  {id:"music",account:"Aline K.",initials:"AK",verified:false,title:"A little music for the day",caption:"A sound, a moment and a reason to create.",category:"Music",type:"ordinary",likes:532,comments:21,shares:8,scene:"music",price:"",videoSrc:"",chatTarget:"music"},
  {id:"local",account:"Kigali Makers",initials:"KM",verified:true,title:"Made locally, made with care",caption:"Meet the independent makers building something meaningful in Kigali.",category:"Local business",type:"ordinary",likes:391,comments:17,shares:6,scene:"local",price:"",videoSrc:"",chatTarget:"local"},
  {id:"video-demo",account:"nodemia sample",initials:"N",verified:false,title:"Video playback test",caption:"A sample clip for checking reel playback, pause controls and sound settings.",category:"Video demo",type:"ordinary",likes:28,comments:4,shares:2,scene:"local",price:"",videoSrc:"https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",videoPoster:"https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=85",chatTarget:"creator"},
  {id:"sintel-demo",account:"Blender Foundation sample",initials:"BF",verified:false,title:"Sintel trailer sample",caption:"A public Blender Foundation trailer clip used for video testing. © Blender Foundation · CC BY 3.0.",category:"Animation",type:"ordinary",likes:14,comments:2,shares:1,scene:"design",price:"",videoSrc:"https://media.w3.org/2010/05/sintel/trailer.mp4",videoPoster:"https://images.unsplash.com/photo-1558655146-d09347e92766?auto=format&fit=crop&w=1200&q=85",chatTarget:"creator"}
];

const formatReelCount = value => {
  const amount = Math.max(0, Number(value) || 0);
  const compact = number => Number(number.toFixed(1)).toString();
  if (amount >= 1_000_000) return `${compact(amount / 1_000_000)}M`;
  if (amount >= 1_000) return `${compact(amount / 1_000)}K`;
  return String(amount);
};

function SuggestedAccountsSheet({ suggestions = [], following = {}, onToggleFollow = () => {} }) {
  const [localFollowing, setLocalFollowing] = useState(following || {});
  useEffect(() => setLocalFollowing(following || {}), [following]);
  return <div className="nr-suggestion-all-list">{suggestions.map(suggestion => {
    const id=resolveFollowId(suggestion.id);
    const isFollowing=!!localFollowing[id];
    return <div className="nr-suggestion-all-row" key={suggestion.id}>
      <span className={"nr-suggestion-avatar tone-"+(suggestion.tone||"mint")}><span>{suggestion.initials}</span>{suggestion.verified?<i aria-label="Verified"><Icon name="check" size={11}/></i>:null}</span>
      <span className="nr-suggestion-all-meta"><strong>{suggestion.name}</strong><small>{suggestion.reason}</small></span>
      <button type="button" className={"nr-suggestion-follow"+(isFollowing?" is-following":"")} aria-pressed={isFollowing}
        onClick={()=>{
          const nextState=onToggleFollow(suggestion.id);
          setLocalFollowing(current=>({...current,[id]:nextState}));
        }}>{isFollowing?"Following":"Follow"}</button>
    </div>;
  })}</div>;
}

function ReelsPage({ onChat, onNotify, onNavigate, onOpenSheet, onOpenShare, onCloseSheet, following = {}, onToggleFollow = () => {}, initialPost=null, initialTime=0, onCloseReels=()=>{}, savedPostIds=[], onToggleSaved=()=>{}, onOpenPostMenu=()=>{} }) {
  const reelItems=useMemo(()=>initialPost?[{
    id:initialPost.id,account:initialPost.account||"Creator",initials:initialPost.initials||"ND",verified:!!initialPost.verified,
    title:initialPost.title||initialPost.headline||"Video post",caption:initialPost.caption||initialPost.description||"",
    category:initialPost.category||"For you",type:initialPost.type||"ordinary",likes:Number(initialPost.likes)||0,
    comments:Number(initialPost.comments)||0,shares:Number(initialPost.shares)||0,scene:initialPost.type==="product"?"lamp":initialPost.type==="hotel"?"lake":"design",
    price:initialPost.price?Number(initialPost.price).toLocaleString("en-US")+" RWF":"",videoSrc:initialPost.videoUrl||initialPost.mediaUrl||"",
    videoPoster:initialPost.mediaThumb||initialPost.imageUrl||"",chatTarget:initialPost.account,sourcePost:initialPost
  },...REEL_ITEMS.filter(item=>item.id!==initialPost.id)]:REEL_ITEMS,[initialPost]);
  const feedRef = useRef(null);
  const itemRefs = useRef([]);
  const lastTap = useRef(0);
  const reelTapTimer = useRef(null);
  const advanceResumeTimer = useRef(null);
  const endedReelsRef = useRef({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [liked, setLiked] = useState({});
  const saved=useMemo(()=>Object.fromEntries(savedPostIds.map(id=>[String(id),true])),[savedPostIds]);
  const [paused, setPaused] = useState({});
  const [muted, setMuted] = useState(() => { try { return window.localStorage.getItem("nodemia.reels.muted") !== "false"; } catch(e) { return true; } });
  const [autoScroll, setAutoScroll] = useState(() => { try { return window.localStorage.getItem("nodemia.reels.autoScroll") !== "false"; } catch(e) { return true; } });
  const [interactionPaused, setInteractionPaused] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [tab, setTab] = useState("For you");
  const [commentReel, setCommentReel] = useState(null);
  const [comments, setComments] = useState({});
  const [commentDraft, setCommentDraft] = useState("");
  const [burstId, setBurstId] = useState("");
  const [actionSheet, setActionSheet] = useState(null);

  const scrollTo = (index) => {
    const next = ((index % reelItems.length) + reelItems.length) % reelItems.length;
    itemRefs.current[next]?.scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block:"start"});
  };
  const wheelLock=useRef(false);
  const onReelsWheel=event=>{
    if(wheelLock.current||Math.abs(event.deltaY)<18)return;
    wheelLock.current=true;
    scrollTo(activeIndex+(event.deltaY>0?1:-1));
    window.setTimeout(()=>{wheelLock.current=false;},420);
  };

  useEffect(()=>{if(!initialPost)return;setActiveIndex(0);const frame=window.requestAnimationFrame(()=>itemRefs.current[0]?.scrollIntoView({behavior:"auto",block:"start"}));return()=>window.cancelAnimationFrame(frame);},[initialPost]);

  const showHeartBurst = (item) => {
    setBurstId(item.id);
    window.setTimeout(() => setBurstId(current => current === item.id ? "" : current), 650);
  };
  const toggleLike = (item) => setLiked(v => {
    const next = !v[item.id];
    if (next) showHeartBurst(item);
    return {...v, [item.id]: next};
  });
  const like = (item) => {
    setLiked(v => ({...v, [item.id]: true}));
    showHeartBurst(item);
  };
  const togglePlayback = (item) => {
    setPaused(v => ({...v, [item.id]: !(v[item.id] ?? false)}));
  };
  const toggleMute = () => setMuted(v => { const next = !v; try { window.localStorage.setItem("nodemia.reels.muted", String(next)); } catch(e) {} return next; });
  const toggleAutoScroll = () => {
    const next = !autoScroll;
    setAutoScroll(next);
    try { window.localStorage.setItem("nodemia.reels.autoScroll", String(next)); } catch(e) {}
    onNotify?.(next ? "Auto-scroll on." : "Auto-scroll off.");
  };
  const pauseAutoAdvance = () => {
    window.clearTimeout(advanceResumeTimer.current);
    setInteractionPaused(true);
  };
  const resumeAutoAdvance = () => {
    window.clearTimeout(advanceResumeTimer.current);
    setInteractionPaused(true);
    advanceResumeTimer.current = window.setTimeout(() => setInteractionPaused(false), 1000);
  };

  useEffect(() => {
    const updateVisibility = () => setTabVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.clearTimeout(advanceResumeTimer.current);
      window.clearTimeout(reelTapTimer.current);
    };
  }, []);

  useEffect(() => {
    const root = feedRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll(".nr-reel-item"));
    if (!nodes.length) return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting || entry.intersectionRatio < .58) {
          if (entry.intersectionRatio < .4) {
            entry.target.querySelector("video")?.pause();
            if (Number(entry.target.dataset.index) === activeIndex) {
              nodes.forEach(node => node.querySelector("video")?.pause());
            }
          }
          return;
        }
        const index = Number(entry.target.dataset.index);
        setActiveIndex(index);
        nodes.forEach((node, nodeIndex) => {
          const video = node.querySelector("video");
          if (!video) return;
          const source = video.dataset.src || "";
          if (nodeIndex === index && source && tabVisible) {
            if (!video.src) video.src = source;
            video.loop = !autoScroll;
            video.muted = muted;
            if (!(paused[reelItems[index].id] ?? false)) video.play().catch(() => {});
            else video.pause();
          } else {
            video.pause();
          }
        });
        nodes.forEach((node,nodeIndex)=>{
          const scene=node.querySelector(".nr-reel-visual");
          const progress=node.querySelector(".nr-reel-progress");
          if(scene)scene.classList.toggle("is-inactive",nodeIndex!==index);
          if(progress)progress.classList.toggle("is-inactive",nodeIndex!==index);
        });
      });
    }, {root, threshold:[.4,.58,.72]});
    nodes.forEach(node => observer.observe(node));
    return () => { observer.disconnect(); nodes.forEach(node => node.querySelector("video")?.pause()); };
  }, [muted, paused, autoScroll, tabVisible]);

  useEffect(() => {
    const item = reelItems[activeIndex];
    const node = itemRefs.current[activeIndex];
    const video = node?.querySelector("video");
    if (!item || !video) return;
    video.loop = !autoScroll;
    video.muted = muted;
    if (video.dataset.src && !video.src) video.src = video.dataset.src;
    if (!tabVisible || paused[item.id] || !video.dataset.src) video.pause();
    else video.play().catch(() => {});
  }, [activeIndex, muted, paused, autoScroll, tabVisible]);

  useEffect(() => {
    const item = reelItems[activeIndex];
    if (!autoScroll || !item || item.videoSrc || interactionPaused || !tabVisible || commentReel || actionSheet || (paused[item.id] ?? false)) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden && !commentReel && !actionSheet && !interactionPaused && !(paused[item.id] ?? false)) scrollTo(activeIndex + 1);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [autoScroll, activeIndex, interactionPaused, tabVisible, commentReel, actionSheet, paused]);

  useEffect(() => {
    const item = reelItems[activeIndex];
    if (!autoScroll || !item?.videoSrc || !endedReelsRef.current[item.id] || interactionPaused || !tabVisible || commentReel || actionSheet || (paused[item.id] ?? false)) return;
    delete endedReelsRef.current[item.id];
    scrollTo(activeIndex + 1);
  }, [autoScroll, activeIndex, interactionPaused, tabVisible, commentReel, actionSheet, paused]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.target?.matches?.("input,textarea,select,[contenteditable=true]")) return;
      if (event.key === "ArrowDown" || event.key === "ArrowRight" || event.key.toLowerCase() === "j") { event.preventDefault(); scrollTo(activeIndex + 1); }
      else if (event.key === "ArrowUp" || event.key === "ArrowLeft" || event.key.toLowerCase() === "k") { event.preventDefault(); scrollTo(activeIndex - 1); }
      else if (event.code === "Space") { event.preventDefault(); togglePlayback(reelItems[activeIndex]); }
      else if (event.key.toLowerCase() === "m") { event.preventDefault(); toggleMute(); }
      else if (event.key.toLowerCase() === "l") { event.preventDefault(); like(reelItems[activeIndex]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, muted, paused]);

  const share = item => onOpenShare?.({type:"reel",id:item.id,post:item});
  const addComment = (event) => {
    event.preventDefault();
    const text = commentDraft.trim();
    if (!text || !commentReel) return;
    setComments(v => ({...v, [commentReel]: [...(v[commentReel] || []), text]}));
    setCommentDraft("");
    onNotify?.("Comment added.");
  };
  const chat = (item) => onChat?.(item.chatTarget);
  const selectAction = (action, item) => {
    if (action === "Cart") { onNotify?.(item.title + " added to cart."); return; }
    setActionSheet({action,item});
    onOpenSheet?.({
      title:action==="More"?"Reel options":action+" · "+item.title,
      render:()=> <><p>{action==="More"?"Save, share or report this reel.":item.title+" · "+(item.price||"Ask the creator for details.")}</p><div className="nr-reel-sheet-actions"><button type="button" onClick={()=>{const next=!saved[item.id];onToggleSaved(item.id,next);setActionSheet(null);onCloseSheet?.();onNotify?.(next?"Reel saved.":"Reel removed from Saved.");}}>{saved[item.id]?"Remove from Saved":"Save reel"}</button><button type="button" onClick={()=>{setActionSheet(null);onCloseSheet?.();chat(item);}}>Chat with creator</button><button type="button" onClick={()=>{setActionSheet(null);onCloseSheet?.();}}>Close</button></div></>,
      onClose:()=>setActionSheet(null)
    });
  };
  const openComments = item => {
    setCommentReel(item.id);
    onOpenSheet?.({
      title:"Comments",
      render:()=> <div className="nr-reel-comments-list">{(comments[item.id]||[]).map((comment,index)=><p key={index}><b>You</b> {comment}</p>)}{!(comments[item.id]||[]).length?<p className="nr-reel-no-comments">Be the first to comment.</p>:null}</div>,
      footer:<form onSubmit={event=>{addComment(event);setCommentReel(null);onCloseSheet?.();}}><input aria-label="Write a comment" value={commentDraft} onChange={event=>setCommentDraft(event.target.value)} placeholder="Add a comment…"/><button type="submit" disabled={!commentDraft.trim()}>Post</button></form>,
      onClose:()=>setCommentReel(null)
    });
  };

  const previousNeighbors=reelItems.length>1?Array.from(new Map([1,2].map(distance=>{const item=reelItems[(activeIndex-distance+reelItems.length)%reelItems.length];return[item.id,item];})).values()).filter(item=>item.id!==reelItems[activeIndex]?.id):[];
  const nextNeighbors=reelItems.length>1?Array.from(new Map([1,2].map(distance=>{const item=reelItems[(activeIndex+distance)%reelItems.length];return[item.id,item];})).values()).filter(item=>item.id!==reelItems[activeIndex]?.id):[];
  const neighborCard=(item,index,side)=><button type="button" key={item.id} className={"nr-reel-neighbor nr-reel-neighbor-"+side} onClick={()=>scrollTo(reelItems.findIndex(row=>row.id===item.id))}><span className={"nr-reel-neighbor-poster nr-scene-"+item.scene}/><span className="nr-reel-neighbor-person">{item.initials}</span><strong>{item.account}</strong></button>;
  return <div className="nr-reels-page">
    <div className="nr-reels-desktop-brand">nodemia<span>.</span></div>
    <button type="button" className="nr-reels-desktop-close" aria-label="Close Reels" onClick={onCloseReels}><Icon name="close" size={21}/></button>
    <div className="nr-reels-topbar">
      <h1>Reels</h1>
      <div className="nr-reels-top-tabs"><button className={tab==="For you"?"is-active":""} onClick={()=>setTab("For you")}>For you</button><span>|</span><button className={tab==="Following"?"is-active":""} onClick={()=>setTab("Following")}>Following</button></div>
      <button type="button" className="nr-auto-scroll-toggle" aria-label="Auto-scroll" aria-pressed={autoScroll} title={autoScroll ? "Auto-scroll on" : "Auto-scroll off"} onClick={toggleAutoScroll}><Icon name="refresh" size={22}/></button>
      <button type="button" aria-label="Search reels" onClick={()=>onNavigate?.("/explore")}><Icon name="search" size={23}/></button>
    </div>
    <div className="nr-reels-desktop-controls"><button type="button" aria-label="Previous reel" disabled={activeIndex===0} onClick={()=>scrollTo(activeIndex-1)}><Icon name="arrowUp" size={20}/></button><button type="button" aria-label="Next reel" disabled={activeIndex>=reelItems.length-1} onClick={()=>scrollTo(activeIndex+1)}><Icon name="arrowDown" size={20}/></button></div>
    <div className="nr-reels-desktop-stage" onWheel={onReelsWheel}>
      <aside className="nr-reels-neighbor-column nr-reels-neighbor-left">{previousNeighbors.map((item,index)=>neighborCard(item,index,"left"))}</aside>
    <main ref={feedRef} className="nr-reels-feed" aria-label="Reels feed"
      onTouchStart={pauseAutoAdvance} onTouchEnd={resumeAutoAdvance} onTouchCancel={resumeAutoAdvance}
      onPointerDown={pauseAutoAdvance} onPointerUp={resumeAutoAdvance} onPointerCancel={resumeAutoAdvance}
      onScroll={resumeAutoAdvance}>
      {reelItems.map((item,index) => <article className="nr-reel-item" key={item.id} data-index={index} ref={node=>itemRefs.current[index]=node}>
        <div className="nr-reel-frame">
          <div className="nr-reel-desktop-progress" aria-hidden="true"><span style={{width:((activeIndex+1)/Math.max(1,reelItems.length)*100)+"%"}}/></div>
          <header className="nr-reel-desktop-header">
            <div className="nr-reel-desktop-creator">
              <span className={"nr-reel-avatar nr-avatar-"+(item.type==="hotel"?"green":"orange")}>{item.initials}</span>
              <span><strong>{item.account}{item.verified?<i>✓</i>:null}</strong><small>{item.sourcePost?.createdAt?new Date(item.sourcePost.createdAt).toLocaleDateString():"Recently"}</small></span>
              <button type="button" aria-label={"Follow "+item.account} aria-pressed={!!following[resolveFollowId(item.account)]} onClick={()=>onToggleFollow(item.account)}>{following[resolveFollowId(item.account)]?"Following":"Follow"}</button>
            </div>
            <div className="nr-reel-desktop-header-actions">
              <button type="button" aria-label={muted?"Unmute reel":"Mute reel"} onClick={toggleMute}><Icon name={muted?"volumeMute":"volume"} size={20}/></button>
              <button type="button" aria-label={(paused[item.id]??false)?"Play reel":"Pause reel"} onClick={()=>togglePlayback(item)}><Icon name={(paused[item.id]??false)?"play":"pause"} size={20}/></button>
              <button type="button" aria-label="Post options" onClick={event=>onOpenPostMenu(item.sourcePost||{id:item.id,type:item.type||"ordinary",title:item.title,headline:item.title,account:item.account,initials:item.initials,category:item.category,caption:item.caption,mediaType:item.videoSrc?"video/mp4":"image/jpeg",videoUrl:item.videoSrc||"",mediaUrl:item.videoSrc||"",mediaThumb:item.videoPoster||"",likes:item.likes,comments:item.comments},event.currentTarget.closest(".nr-reel-frame"))}><Icon name="more" size={20}/></button>
            </div>
          </header>
          <div className={"nr-reel-visual nr-scene-" + item.scene + ((paused[item.id] ?? false) ? " is-paused" : "")}
            role="button" tabIndex={0} aria-label={(paused[item.id] ?? false) ? "Play reel" : "Pause reel"}
            onClick={()=>{const now=Date.now();if(now-lastTap.current<320){window.clearTimeout(reelTapTimer.current);lastTap.current=0;like(item);}else{lastTap.current=now;reelTapTimer.current=window.setTimeout(()=>{togglePlayback(item);lastTap.current=0;},320);}}}
            onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();togglePlayback(item);}}}>
            <video data-src={item.videoSrc || ""} poster={item.videoPoster||undefined} muted={muted} loop={!autoScroll} playsInline preload="metadata" aria-hidden="true"
              onLoadedMetadata={event=>{if(index===0&&initialPost&&initialTime>0){try{event.currentTarget.currentTime=Math.min(initialTime,event.currentTarget.duration||initialTime);}catch(error){}}}}
              onEnded={()=>{endedReelsRef.current[item.id]=true;if(autoScroll && tabVisible && !interactionPaused && !commentReel && !actionSheet && !(paused[item.id] ?? false) && activeIndex===index){delete endedReelsRef.current[item.id];scrollTo(index+1);}}}/>
            <div className="nr-scene-design-label">{item.scene==="lamp"?"MOSSGROVE OBJECTS":item.scene==="lake"?"LAKE KIVU · RWANDA":item.scene==="design"?"NODEMIA CREATOR":item.scene==="music"?"ORIGINAL AUDIO":"KIGALI · RWANDA"}</div>
            <div className="nr-scene-art-copy"><span>{item.scene==="lamp"?"OBJECTS FOR FOCUSED WORK":item.scene==="lake"?"A SLOWER KIND OF ESCAPE":item.scene==="design"?"DESIGN IN MOTION":item.scene==="music"?"SOUND & MOMENT":"MADE WITH INTENTION"}</span><strong>{item.scene==="lamp"?"LIGHT UP YOUR SPACE":item.scene==="lake"?"ESCAPE TO THE WATER":item.scene==="design"?"MAKE IDEAS VISIBLE":item.scene==="music"?"FEEL THE RHYTHM":"LOCAL MAKERS. REAL STORIES."}</strong></div>
            {burstId===item.id ? <span className="nr-reel-heart-burst">♥</span> : null}
          </div>
          <div className="nr-reels-gradient"/>
          {(paused[item.id] ?? false) ? <div className="nr-reel-playback-controls" aria-label="Paused reel controls">
            <button type="button" className="nr-reel-sound-control" aria-label={muted?"Unmute reel":"Mute reel"} onClick={e=>{e.stopPropagation();toggleMute();}}><Icon name={muted?"volumeMute":"volume"} size={22}/></button>
            <button type="button" className="nr-reel-resume-control" aria-label="Resume reel" onClick={e=>{e.stopPropagation();setPaused(v=>({...v,[item.id]:false}));}}><Icon name="play" size={26}/></button>
          </div> : null}
          <div className="nr-reel-bottom-overlay">
            <div className="nr-reel-content">
              <div className="nr-reel-account"><span className={"nr-reel-avatar nr-avatar-" + (item.type==="hotel"?"green":"orange")}>{item.initials}</span><strong>{item.account}{item.verified?<i>✓</i>:null}</strong><button type="button" aria-label={(following[resolveFollowId(item.account)]?"Unfollow ":"Follow ")+item.account} aria-pressed={!!following[resolveFollowId(item.account)]} onClick={()=>onToggleFollow(item.account)}>{following[resolveFollowId(item.account)]?"Following":"Follow"}</button></div>
              <p>{item.caption}</p>
              <small>{item.category} · {item.title}</small>
              <div className="nr-reel-category-actions">
                {item.type==="product" ? <><button onClick={()=>selectAction("Details",item)}>Details</button><button className="nr-cart-pill" onClick={()=>selectAction("Cart",item)}>Cart</button><button className="nr-buy-pill" onClick={()=>selectAction("Buy",item)}>Buy</button><button type="button" className="nr-reel-chat" aria-label="Chat with Mossgrove Studio" onClick={()=>chat(item)}><Icon name="chat" size={21}/></button></> : null}
                {item.type==="hotel" ? <><button onClick={()=>selectAction("Check",item)}>Check</button><button className="nr-reel-book" onClick={()=>selectAction("Book",item)}>Book</button><button type="button" className="nr-reel-chat" aria-label="Chat with Kivu View Lodge" onClick={()=>chat(item)}><Icon name="chat" size={21}/></button></> : null}
                {item.type==="service" ? <><button onClick={()=>selectAction("Quote",item)}>Quote</button><button onClick={()=>selectAction("Book",item)}>Book</button><button type="button" className="nr-reel-chat" aria-label={"Chat with "+item.account} onClick={()=>chat(item)}><Icon name="chat" size={21}/></button></> : null}
                {item.type==="event" ? <><button onClick={()=>selectAction("Register",item)}>Register</button><button onClick={()=>selectAction("Ticket",item)}>Ticket</button><button type="button" className="nr-reel-chat" aria-label={"Chat with "+item.account} onClick={()=>chat(item)}><Icon name="chat" size={21}/></button></> : null}
                {item.type==="education" ? <><button onClick={()=>selectAction("Course",item)}>Course</button><button onClick={()=>selectAction("Enrol",item)}>Enrol</button><button type="button" className="nr-reel-chat" aria-label={"Chat with "+item.account} onClick={()=>chat(item)}><Icon name="chat" size={21}/></button></> : null}
                {item.type==="business" ? <><button onClick={()=>selectAction("Details",item)}>Details</button><button type="button" className="nr-reel-chat" aria-label={"Chat with "+item.account} onClick={()=>chat(item)}><Icon name="chat" size={21}/></button></> : null}
              </div>
            </div>
            <aside className="nr-reel-action-rail" aria-label="Reel actions">
              <button className={liked[item.id]?"is-liked":""} aria-label="Like reel" aria-pressed={!!liked[item.id]} title="Like" onClick={()=>toggleLike(item)}><Icon name={liked[item.id]?"heartFill":"heart"} size={22}/><b>{formatReelCount(item.likes+(liked[item.id]?1:0))}</b></button>
              <button type="button" aria-label="Open comments" title="Comments" onClick={()=>openComments(item)}><Icon name="message" size={21}/><b>{formatReelCount(item.comments)}</b></button>
              <button type="button" aria-label="Share reel" title="Share" onClick={()=>share(item)}><Icon name="send" size={21}/><b>{formatReelCount(item.shares)}</b></button>
              <button type="button" className={saved[item.id]?"is-saved":""} aria-label={saved[item.id]?"Unsave reel":"Save reel"} aria-pressed={!!saved[item.id]} title={saved[item.id]?"Unsave reel":"Save reel"} onClick={()=>onToggleSaved(item.id,!saved[item.id])}><Icon name={saved[item.id]?"bookmarkFill":"bookmark"} size={21}/><b>{saved[item.id]?"Saved":"Save"}</b></button>
              <button type="button" className="nr-reel-more" aria-label="More" title="More" onClick={event=>onOpenPostMenu(item.sourcePost||{id:item.id,type:item.type||"ordinary",title:item.title,headline:item.title,account:item.account,initials:item.initials,category:item.category,caption:item.caption,mediaType:item.videoSrc?"video/mp4":"image/jpeg",videoUrl:item.videoSrc||"",mediaUrl:item.videoSrc||"",mediaThumb:item.videoPoster||"",likes:item.likes,comments:item.comments},event.currentTarget.closest(".nr-reel-frame"))}><span aria-hidden="true">···</span></button>
            </aside>
          </div>
          <div key={item.id+"-"+activeIndex+"-"+(interactionPaused?"paused":"active")+"-"+(autoScroll?"auto":"loop")+"-"+(tabVisible?"visible":"hidden")+"-"+(commentReel?"comments":"clear")+"-"+(actionSheet?"sheet":"clear")+"-"+((paused[item.id]??false)?"user-paused":"playing")} className={"nr-reel-progress" + ((paused[item.id] ?? false) || interactionPaused || !tabVisible || !!commentReel || !!actionSheet ? " is-paused" : "") + (autoScroll ? " is-auto" : "")}><i/></div>
        </div>
      </article>)}
    </main>
      <aside className="nr-reels-neighbor-column nr-reels-neighbor-right">{nextNeighbors.map((item,index)=>neighborCard(item,index,"right"))}</aside>
    </div>
  </div>;
}

function ScaledPhonePreview({ children }) {
  const screenRef = useRef(null);
  const canvasRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [scaledHeight, setScaledHeight] = useState(0);

  useEffect(() => {
    const screen = screenRef.current;
    const canvas = canvasRef.current;
    if (!screen || !canvas) return;

    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const nextScale = Math.min(1, (screen.clientWidth || 390) / 390);
        const contentHeight = canvas.scrollHeight || canvas.offsetHeight || 0;
        setScale(nextScale);
        setScaledHeight(Math.ceil(contentHeight * nextScale));
      });
    };

    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(screen);
    observer?.observe(canvas);
    window.addEventListener("resize", measure);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return <div className="nr-preview-scroll" ref={screenRef}>
    <div className="nr-preview-scale-wrap" style={{ width: 390 * scale, height: scaledHeight, "--s": scale }}>
      <div className="nr-preview-canvas" ref={canvasRef}>
        {children}
      </div>
    </div>
  </div>;
}

export default function ReferenceExperience({ route = "/home", onNavigate, onOpenAI, onChat, onNotify, onOpenSheet, onOpenDialog, onOpenShare, onCloseSheet, following = {}, onToggleFollow = () => {}, onToggleSuggestionFollow = onToggleFollow, followSuggestions = [], onDismissSuggestion = () => {}, stories = [], notifications = [], initialReelPost=null, initialReelTime=0, onCloseReels=()=>{}, savedPostIds=[], onToggleSaved=()=>{}, onOpenPostMenu=()=>{}, onAddToCart=()=>{}, onOpenStory, onAddStory, moodBoards = [], moodBoardMedia = {}, mediaItems = [], studioLinkLabel = "", posts = [], savedPostItems = [], onOpenSavedPost = () => {}, taggedPostItems = [], onOpenTaggedPost = () => {}, profilePostCount, renderPost, published = false, setPublished = () => {} }) {
  const productPost={id:"product",type:"product",account:"Mossgrove Studio",initials:"MS",verified:true,category:"Product",location:"Kigali, Rwanda",title:"Minimal Desk Lamp",description:"Warm emerald anodized finish",price:75000,priceLabel:"75,000 RWF",stock:8,likes:486,caption:"A considered light for focused work.",timeLabel:"2h",comments:18,shares:7,mediaUrl:"https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1200&q=85"};
  const hotelPost={id:"hotel",type:"hotel",account:"Kivu View Lodge",initials:"KV",verified:true,category:"Hotel",location:"Rubavu, Rwanda",title:"Escape to the water",description:"A quiet stay on the shores of Lake Kivu.",price:185000,priceLabel:"185,000 RWF / night",rating:"4.8",suiteTitle:"Lake Kivu Garden Suite",amenities:["Wi-Fi","Breakfast","Lake view"],likes:1204,caption:"A quiet stay on the shores of Lake Kivu.",timeLabel:"5h",comments:26,shares:19,mediaUrl:"https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=85"};
  const [category, setCategory] = useState("For you");
  const [liked, setLiked] = useState({ product: false, hotel: false });
  const [publishMode, setPublishMode] = useState("mobile");
  const [profileTab, setProfileTab] = useState("Posts");
  const [cart, setCart] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [savedPosts, setSavedPosts] = useState({});
  const [savedFilter, setSavedFilter] = useState("All");
  const suggestionsTrackRef = useRef(null);

  const go = (path) => onNavigate?.(path);
  const toggleLike = (key, initial) => setLiked(v => ({ ...v, [key]: !v[key] }));
  const closeOverlay = () => onCloseSheet?.();
  const openPostOptions = (key,event) => {
    const post=key==="product"?productPost:hotelPost;
    onOpenPostMenu(post,event?.currentTarget?.closest(".nr-post"));
  };
  const openProductDetails = kind => {
    const post=kind==="product"?productPost:hotelPost;
    return onOpenSheet?.({
      title:post.title,
      render:()=> <><p>{post.priceLabel}{post.stock!==undefined?" · "+post.stock+" in stock":""}{kind==="hotel"?" · Wi-Fi · Breakfast · Lake view":""}</p><div className="nr-dialog-actions"><button type="button" onClick={closeOverlay}>Close</button><button type="button" className="is-primary" onClick={()=>{closeOverlay();onChat?.(kind);}}>Ask seller</button></div></>
    });
  };
  const openPublishConfirm = () => onOpenDialog?.({
    title:"Publish nodemia.com?",
    message:"This updates the Nodemia preview state only. It does not configure DNS, issue SSL, or deploy a public website.",
    alert:true,
    actions:[{label:"Cancel",variant:"outline"},{label:"Confirm preview",variant:"accent",onClick:()=>setPublished(true)}]
  });
  const openBookingPreview = () => onOpenSheet?.({
    title:"Book a consultation",
    render:()=> <><p>Booking requests are a preview only. Connect a booking provider to accept real appointments.</p><div className="nr-dialog-actions"><button type="button" onClick={closeOverlay}>Close</button></div></>
  });

  const likeCount = (key, initial) => Number(initial) + (liked[key] ? 1 : 0);

  const ChatButton = ({ target, label }) => <button className="nr-chat-circle" type="button" aria-label={label} title={label} onClick={() => onChat?.(target)}><Icon name="chat" size={21}/></button>;
  const CartButton = ({kind="product"}) => <button className="nr-cart-circle" type="button" aria-label="Add to cart" title="Add to cart" onClick={() => onAddToCart(kind)}><Icon name="cart" size={19}/></button>;

  const isFollowingSuggestion = suggestion => !!following[resolveFollowId(suggestion.id)];
  const followSuggestion = suggestion => onToggleSuggestionFollow?.(suggestion.id);
  const renderSuggestionCard = suggestion => <article className="nr-suggestion-card" key={suggestion.id}>
    <button type="button" className="nr-suggestion-dismiss" aria-label={"Dismiss "+suggestion.name} onClick={()=>onDismissSuggestion?.(suggestion.id)}><Icon name="close" size={17}/></button>
    <div className={"nr-suggestion-avatar tone-"+(suggestion.tone||"mint")}>
      <span>{suggestion.initials}</span>
      {suggestion.verified?<i aria-label="Verified"><Icon name="check" size={11}/></i>:null}
    </div>
    <strong className="nr-suggestion-name" title={suggestion.name}>{suggestion.name}</strong>
    <small className="nr-suggestion-reason">{suggestion.reason}</small>
    <button type="button" className={"nr-suggestion-follow"+(isFollowingSuggestion(suggestion)?" is-following":"")} aria-pressed={isFollowingSuggestion(suggestion)} onClick={()=>followSuggestion(suggestion)}>{isFollowingSuggestion(suggestion)?"Following":"Follow"}</button>
  </article>;
  const openAllSuggestions = () => onOpenSheet?.({
    title:"Suggested for you",
    render:()=> <SuggestedAccountsSheet suggestions={followSuggestions} following={following} onToggleFollow={onToggleSuggestionFollow}/>
  });
  const scrollSuggestions = direction => {
    const node=suggestionsTrackRef.current;
    if(!node)return;
    const reduce=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    node.scrollBy({left:direction*184,behavior:reduce?"auto":"smooth"});
  };
  const SuggestedForYou = () => followSuggestions.length>=2 ? <section className="nr-suggestions-block" aria-label="Suggested for you">
    <div className="nr-suggestions-heading"><h2>Suggested for you</h2><button type="button" onClick={openAllSuggestions}>See all</button></div>
    <div className="nr-suggestions-carousel-wrap">
      <div className="nr-suggestions-track" ref={suggestionsTrackRef}>{followSuggestions.map(renderSuggestionCard)}</div>
      <div className="nr-suggestions-arrows"><button type="button" aria-label="Previous suggestions" onClick={()=>scrollSuggestions(-1)}><Icon name="arrowLeft" size={19}/></button><button type="button" aria-label="Next suggestions" onClick={()=>scrollSuggestions(1)}><Icon name="arrowUpRight" size={19}/></button></div>
    </div>
  </section> : null;



  const Home = () => <div className="nr-home-workspace"><section className="nr-home-page">
    <header className="nr-site-header">
      <div className="nr-site-header-inner">
        <button className="nr-home-create" aria-label="Create a post" onClick={() => window.matchMedia("(min-width: 700px)").matches ? onOpenSheet?.({kind:"create"}) : go("/create/media")}><Icon name="plus" size={25}/></button>
        <div className="nr-site-wordmark">nodemia<span>.</span></div>
        <div className="nr-site-tools">
          <button aria-label="Search" onClick={() => go("/explore")}><Icon name="search" size={24}/></button>
          <button aria-label="Likes and notifications" onClick={() => go("/notifications")}><Icon name="heart" size={25}/></button>
        </div>
      </div>
    </header>
    <div className="nr-stories-row" aria-label="Stories">
      {stories.map((story, index) => <div className="nr-story-tile" key={story.id}>
        <button type="button" className="nr-story-tile-open" onClick={()=>{
          const hasOwnStories=Array.isArray(story.items)&&story.items.some(item=>item.mediaItemId||item.mediaUrl);
          if(story.own&&!hasOwnStories){onAddStory?.();return;}
          onOpenStory?.(story,index);
        }}>
          <span className={"nr-story-square tone-" + (story.tone || "mint") + (story.seen ? " is-seen" : " is-new")}>
            {story.mediaUrl ? <img src={story.mediaUrl} alt="" /> : <b>{story.initials}</b>}
          </span>
          <small>{story.own ? "My story" : story.name}</small>
        </button>
        {story.own?<button type="button" className="nr-story-add" aria-label="Add another story" title="Add another story" onClick={event=>{event.stopPropagation();onAddStory?.();}}><Icon name="plus" size={14}/></button>:null}
      </div>)}
    </div>
    <nav className="nr-chip-row nr-sticky-chips" aria-label="Feed categories">
      {["For you", "Football", "Music", "Tech", "Local business", "+"].map(item =>
        <button key={item} className={"nr-chip" + (category === item ? " is-active" : "") + (item === "+" ? " nr-plus-chip" : "")}
          aria-pressed={category === item} onClick={() => item === "+" ? go("/settings/feed") : setCategory(item)}>{item}</button>
      )}
    </nav>
    <main className="nr-feed-grid">
      {(category==="For you"||category==="Local business")?<article className="nr-post">
        <LampArtwork post={productPost} onMore={event=>openPostOptions("product",event)}/>
        <div className="nr-actions">
          <div className="nr-social-actions">
            <button className={"nr-metric" + (liked.product ? " is-liked" : "")} aria-label="Like product post" aria-pressed={!!liked.product} onClick={() => toggleLike("product",productPost.likes)}><Icon name={liked.product ? "heartFill" : "heart"} size={22}/><span>{likeCount("product",productPost.likes)}</span></button>
            <button className="nr-metric" aria-label={productPost.comments+" comments"} onClick={() => onChat?.("product")}><Icon name="message" size={22}/><span>{productPost.comments}</span></button>
            <button className="nr-metric" aria-label="Share product post" onClick={() => onOpenShare?.({type:"product",id:"mossgrove-lamp"})}><Icon name="send" size={22}/><span>{productPost.shares}</span></button>
          </div>
          <div className="nr-business-actions">
            <button className="nr-action-pill" onClick={() => openProductDetails("product")}>Details</button>
            <button className="nr-action-pill nr-buy-pill" onClick={() => openProductDetails("product")}>Buy</button>
            <CartButton kind="product"/>
            <ChatButton target="product" label="Chat with Mossgrove Studio"/>
          </div>
        </div>
        <p className="nr-caption"><strong>{productPost.account}</strong> • {productPost.caption}</p><time className="nr-post-time">{productPost.timeLabel}</time>
      </article>:null}
      {(category==="For you"||category==="Local business")?<article className="nr-post">
        <LakeArtwork post={hotelPost} onMore={event=>openPostOptions("hotel",event)}/>
        <div className="nr-actions">
          <div className="nr-social-actions">
            <button className={"nr-metric" + (liked.hotel ? " is-liked" : "")} aria-label="Like hotel post" aria-pressed={!!liked.hotel} onClick={() => toggleLike("hotel",hotelPost.likes)}><Icon name={liked.hotel ? "heartFill" : "heart"} size={22}/><span>{likeCount("hotel",hotelPost.likes).toLocaleString("en-US")}</span></button>
            <button className="nr-metric" aria-label={hotelPost.comments+" comments"} onClick={() => onChat?.("hotel")}><Icon name="message" size={22}/><span>{hotelPost.comments}</span></button>
            <button className="nr-metric" aria-label="Share hotel post" onClick={() => onOpenShare?.({type:"product",id:"kivu-lodge"})}><Icon name="send" size={22}/><span>{hotelPost.shares}</span></button>
          </div>
          <div className="nr-business-actions">
            <button className="nr-action-pill" onClick={() => openProductDetails("hotel")}>Check</button>
            <button className="nr-action-pill nr-book-pill" onClick={() => openProductDetails("hotel")}>Book</button>
            <CartButton kind="hotel"/>
            <ChatButton target="hotel" label="Chat with Kivu View Lodge"/>
          </div>
        </div>
        <p className="nr-caption"><strong>{hotelPost.account}</strong> • {hotelPost.caption}</p><time className="nr-post-time">{hotelPost.timeLabel}</time>
        <div className="nr-hotel-info"><div className="nr-hotel-top"><div className="nr-rating"><span>★</span>{hotelPost.rating} • {hotelPost.suiteTitle}</div><div className="nr-hotel-price">{hotelPost.priceLabel}</div></div><div className="nr-amenities">{hotelPost.amenities.join(" • ")}</div><div className="nr-hotel-rule"/></div>
      </article>:null}
      {category==="For you"?<SuggestedForYou/>:null}
      {posts.filter(post=>category==="For you"||post.category===category).map(post => renderPost ? renderPost(post) : null)}
    </main>

    </section>
    <aside className="nr-home-notifications" aria-label="Recent notifications">
      <header><h2>Notifications</h2><button type="button" onClick={()=>go("/notifications")}>View all</button></header>
      {(notifications||[]).slice(0,5).map((notice,index)=><button type="button" className="nr-home-notification" key={notice.id||index} onClick={()=>go("/notifications")}>
        <span className={"nr-home-notification-avatar nr-notice-"+(notice.kind||"default")}>{String(notice.title||"N").split(" ").slice(0,2).map(word=>word[0]).join("").toUpperCase()}</span>
        <span className="nr-home-notification-text"><strong>{notice.title}</strong><small>{notice.detail}</small></span>
        {notice.unread?<i aria-label="Unread"/>:null}
      </button>)}
    </aside>
  </div>;

  const Profile = () => <div className="nr-profile-page">
    <header className="nr-profile-header"><div className="nr-profile-decoration"/><button className="nr-profile-menu" aria-label="Profile menu" onClick={() => go("/settings")}><Icon name="menu" size={25}/></button><div className="nr-profile-avatar">BR</div><div className="nr-profile-name">nodemia</div><div className="nr-profile-location">Creator &amp; Builder • Kigali, Rwanda</div>
      <div className="nr-profile-stats"><div><strong>{Number.isFinite(profilePostCount)?profilePostCount:24}</strong><small>Posts</small></div><button type="button" className="nr-profile-stat" onClick={()=>go("/followers")}><strong>536</strong><small>Followers</small></button><button type="button" className="nr-profile-stat" onClick={()=>go("/following")}><strong>{965+Object.values(following||{}).filter(Boolean).length}</strong><small>Following</small></button></div>
      <div className="nr-profile-buttons"><button onClick={() => go("/settings/profile")}>Edit profile</button><button onClick={() => { if (typeof navigator !== "undefined" && navigator.share) navigator.share({ title: "nodemia", url: "https://barouk.nodemia.com" }).catch(()=>{}); else if (typeof navigator !== "undefined") navigator.clipboard?.writeText("https://barouk.nodemia.com"); }}>Share profile</button>{studioLinkLabel?<button type="button" onClick={()=>go("/studio")}>{studioLinkLabel}</button>:null}</div>

    </header>
    <main className="nr-profile-sheet nr-profile-sheet-wide">
      <div className="nr-profile-url"><span><Icon name="globe" size={16}/>barouk.nodemia.com</span><button className="nr-edit-website" type="button" onClick={() => go("/customize")}><Icon name="pencil" size={15}/>Edit website</button><button className="nr-publish-website" type="button" onClick={() => go("/publish")}>Publish <Icon name="arrowUpRight" size={15}/></button></div>
      <section className="nr-profile-section"><h2>Mood boards</h2><div className="nr-mood-row">{[{id:"ui-ux",label:"UI | UX",className:"nr-mood-ui"},{id:"forms",label:"Forms",className:"nr-mood-forms"},{id:"photography",label:"Photos",className:"nr-mood-photos"},{id:"type",label:"Type",className:"nr-mood-type"}].map(board=>{const ids=moodBoardMedia[board.id]||[];const media=ids.length?mediaItems.find(item=>item.id===ids[ids.length-1]):null;return <div key={board.id} className={"nr-mood "+board.className+(media?" has-story-media":"")}>{media?<img className="nr-mood-story-preview" src={media.thumb||media.url} alt="Saved Mood board media"/>:null}<span>{board.label}</span></div>;})}</div></section>
      <section className="nr-profile-section"><div className="nr-section-heading"><h2>Highlights</h2><button onClick={() => go("/create/media")}>New</button></div><div className="nr-highlights"><button onClick={() => go("/create/media")}><span><Icon name="plus" size={23}/></span><small>New</small></button><button onClick={() => setProfileTab("Posts")}><span className="is-filled"><Icon name="sparkle" size={23}/></span><small>Work</small></button><button onClick={() => setProfileTab("Reels")}><span><Icon name="music" size={23}/></span><small>Music</small></button></div></section>
      <div className="nr-profile-tabs" role="tablist">{["Posts","Reels","Tagged","Saved"].map(tab=><button key={tab} role="tab" aria-selected={profileTab===tab} className={profileTab===tab?"is-active":""} onClick={()=>setProfileTab(tab)}>{tab==="Saved"?<><Icon name="bookmark" size={15}/><span>Saved</span></>:tab}</button>)}</div>
      {profileTab==="Saved"&&<section className="nr-saved-profile-panel">
        <p className="nr-saved-privacy">Only you can see what you’ve saved.</p>
        <div className="nr-saved-filters" role="group" aria-label="Filter saved posts">{["All","Posts","Reels"].map(value=><button key={value} type="button" className={savedFilter===value?"is-active":""} onClick={()=>setSavedFilter(value)}>{value}</button>)}</div>
        <div className="nr-profile-grid nr-saved-grid" aria-label="Saved posts">
          {savedPostItems.filter(post=>savedFilter==="All"||(savedFilter==="Reels"?(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl):!(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl))).map(post=>(
            <button type="button" className="nr-grid-tile nr-saved-grid-tile" key={post.id} onClick={()=>onOpenSavedPost(post)}>
              {(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt={post.title||post.headline||"Saved post"}/>:<span className="nr-saved-cover-fallback">{post.account||"Nodemia"}</span>}
              {(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl)?<span className="nr-saved-badge"><Icon name="play" size={15}/></span>:null}
              {(post.mediaItems||[]).length>1?<span className="nr-saved-multiple"><Icon name="image" size={15}/></span>:null}
              <span className="nr-saved-grid-menu" onClick={event=>{event.stopPropagation();onOpenSavedPost({...post,openMenu:true},event.currentTarget.closest(".nr-saved-grid-tile"));}}>•••</span>
            </button>
          ))}
        </div>
        {!savedPostItems.filter(post=>savedFilter==="All"||(savedFilter==="Reels"?(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl):!(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl))).length&&<div className="nr-saved-empty"><Icon name="bookmark" size={32}/><strong>Nothing saved yet</strong><p>Save posts and reels to find them here.</p><button type="button" onClick={()=>go("/explore")}>Explore</button></div>}
      </section>}

      {profileTab==="Tagged"&&<section className="nr-tagged-profile-section">
        <div className="nr-profile-grid nr-tagged-profile-grid" aria-label="Posts you are tagged in">
          {taggedPostItems.map(post=>(
            <button key={post.id} type="button" className="nr-grid-tile nr-saved-grid-tile" onClick={()=>onOpenTaggedPost(post)}>
              {(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt={post.title||post.caption||"Tagged post"}/>:<span className="nr-saved-cover-fallback">{post.account||"Nodemia"}</span>}
            </button>
          ))}
        </div>
        {!taggedPostItems.length&&<div className="nr-profile-empty"><p>Posts you’re tagged in will appear here.</p></div>}
      </section>}

      {profileTab==="Reels"&&<div className="nr-profile-grid">
        {posts.filter(post=>post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl).map(post=>(
          <button key={post.id} className="nr-grid-tile nr-saved-grid-tile" onClick={()=>onOpenSavedPost(post)}>
            {(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt=""/>:null}
            <span className="nr-saved-badge"><Icon name="play" size={15}/></span>
          </button>
        ))}
      </div>}

      {profileTab==="Posts"&&<div className="nr-profile-grid" aria-label="Posts grid">
        {posts.filter(post=>post.ownerId||post.account==="Ba Rouk"||post.account==="Nodemia").map(post=>(
          <button key={post.id} className="nr-grid-tile nr-saved-grid-tile" onClick={()=>onOpenSavedPost(post)}>
            {(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt=""/>:null}
          </button>
        ))}
      </div>}
    </main>
  </div>;
  const PublicProfile = () => <div className="nr-public-site">
    <div className="nr-public-top"><div className="nr-public-wordmark">nodemia<span>.</span></div><span>@nodemia</span></div>
    <section className="nr-public-hero"><div className="nr-public-avatar">BR</div><div className="nr-public-identity"><strong>Ba R</strong><small>Creator &amp; Designer</small></div><p>Building digital spaces &amp; custom components</p><div className="nr-public-buttons"><button onClick={() => onChat?.("creator")}><Icon name="chat" size={16}/>Chat on nodemia</button><button onClick={openBookingPreview}><Icon name="calendar" size={16}/>Book Consultation</button></div></section>
    <div className="nr-domain-chips"><span><Icon name="globe" size={14}/>Custom Domain: nodemia.com</span><button onClick={() => go("/publish/domain")}>Edit Custom Domain / DNS</button></div>
    <h3 className="nr-public-heading">Mood boards</h3><div className="nr-public-moods"><div className="nr-public-mood nr-mood-ui"><Icon name="layout" size={17}/>UI | UX</div><div className="nr-public-mood nr-mood-forms"><Icon name="pencil" size={17}/>Forms</div><div className="nr-public-mood nr-mood-photos"><Icon name="image" size={17}/>Photos</div></div>
    <h3 className="nr-public-heading nr-products-heading">Products</h3><div className="nr-public-products"><ProductCard kind="lamp" slot="publish-lamp" title="Minimal Desk Lamp" price="75,000 RWF" onAsk={()=>onChat?.("product")} onShare={()=>onOpenShare?.({type:"product",id:"mossgrove-lamp"})}/><ProductCard kind="chair" slot="publish-chair" title="Arc Side Chair" price="245,000 RWF" onAsk={()=>onChat?.("chair")} onShare={()=>onOpenShare?.({type:"product",id:"reference-chair",post:{id:"reference-chair",type:"product",title:"Arc Side Chair",account:"Mossgrove Studio",price:245000}})}/><ProductCard kind="tray" slot="publish-tray" title="Soko Desk Tray" price="32,000 RWF" onAsk={()=>onChat?.("tray")} onShare={()=>onOpenShare?.({type:"product",id:"reference-tray",post:{id:"reference-tray",type:"product",title:"Soko Desk Tray",account:"Mossgrove Studio",price:32000}})}/></div>
  </div>;

  const Publish = () => <div className="nr-publish-screen">
    <div className="nr-notice-strip"><span><Icon name="info" size={14}/>Reviewing preview for <b>nodemia.com</b> before publishing. All changes staged.</span><span className="nr-status-unverified">DNS &amp; SSL not verified</span></div>
    <header className="nr-publish-header"><button className="nr-back-button" aria-label="Back to profile" onClick={() => go("/profile")}><Icon name="arrowLeft" size={19}/></button><div className="nr-publish-brand"><strong>nodemia</strong><small>Domain Preview • Publishing Draft</small></div><div className="nr-domain-status"><strong>nodemia.com</strong><small><span>●</span>{published ? "Preview marked live" : "Verification required"}</small></div><button className="nr-publish-live" disabled={published} onClick={openPublishConfirm}>{published ? "Preview marked live" : "Publish Live"}</button></header>
    <div className="nr-preview-controls"><div className="nr-segmented"><button className={publishMode==="mobile"?"is-active":""} onClick={()=>setPublishMode("mobile")}><Icon name="phone" size={15}/>Mobile Preview</button><button className={publishMode==="desktop"?"is-active":""} onClick={()=>setPublishMode("desktop")}><Icon name="monitor" size={15}/>Desktop Preview</button></div></div>
    <main className={"nr-publish-workspace " + (publishMode==="desktop"?"is-desktop":"is-mobile")}>
      {publishMode==="desktop" ? <div className="nr-browser-frame"><div className="nr-browser-bar"><i/><i/><i/><span>https://nodemia.com</span></div><PublicProfile/></div> : <div className="nr-preview-phone"><div className="nr-preview-island"/><ScaledPhonePreview><PublicProfile/></ScaledPhonePreview></div>}
    </main>
    <footer className="nr-publish-action-panel"><div className="nr-ready-title">{published ? "Preview marked live at: nodemia.com" : "Ready to publish to: nodemia.com"}</div><div className="nr-ready-subline">Subdomain: nodemia.socialnetwork.com • DNS and SSL verification still required.</div><div className="nr-publish-actions"><button className="is-primary" disabled={published} onClick={openPublishConfirm}><Icon name="check" size={15}/>{published?"Preview marked live":"Publish to Web"}</button><button onClick={() => go("/customize")}>Edit Customizations</button>{published ? <a href="#/publish" className="nr-publish-unpublish-link" onClick={event => {event.preventDefault();setPublished(false);}}>Unpublish</a> : null}</div></footer>


  </div>;

  if (route === "/profile") return Profile();
  if (route === "/reels") return <ReelsPage onChat={onChat} onNotify={onNotify} onNavigate={go} onOpenSheet={onOpenSheet} onOpenShare={onOpenShare} onCloseSheet={onCloseSheet} following={following} onToggleFollow={onToggleFollow} initialPost={initialReelPost} initialTime={initialReelTime} onCloseReels={onCloseReels} savedPostIds={savedPostIds} onToggleSaved={onToggleSaved} onOpenPostMenu={onOpenPostMenu}/>;
  if (route === "/publish") return Publish();
  if (route === "/home") return Home();
  return <div className="nr-route-fallback"><button onClick={()=>go("/home")}>Back home</button></div>;
}

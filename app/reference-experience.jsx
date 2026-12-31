"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import ActionIcon from "./action-icon";
import { icon as renderIcon } from "./icon-system";
import { resolveFollowId } from "../lib/follow-suggestions";
import { openPicker, supportsCameraCapture } from "../lib/file-picker";

function Icon({ name, size = 21, className = "", filled = false }) {
  return renderIcon(name, { size, className, filled: filled || /(?:Fill|Active)$/.test(name) });
}

function StatusBar({ profile = false }) {
  return profile
    ? <div className="nr-status nr-profile-status"><span>10:38</span><span className="nr-status-right"><Icon name="key" size={14}/><Icon name="wifi" size={15}/><Icon name="signal" size={15}/><Icon name="battery" size={17}/><span>41%</span></span><i className="nr-island"/></div>
    : <div className="nr-status"><span>9:41</span><span className="nr-status-right"><Icon name="wifi" size={16}/><Icon name="signal" size={16}/><Icon name="battery" size={18}/></span><i className="nr-punch"/></div>;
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


const SMOKE_REEL_ITEMS = [
  {id:"mossgrove",account:"Mossgrove Studio",initials:"MS",verified:true,title:"Minimal Desk Lamp",caption:"A considered light for focused work. Warm emerald anodized finish.",category:"Product",type:"product",likes:2230,comments:86,shares:42,scene:"lamp",price:"75,000 RWF",videoSrc:"",chatTarget:"product"},
  {id:"kivu",account:"Kivu View Lodge",initials:"KV",verified:true,title:"Escape to the water",caption:"A quiet stay on the shores of Lake Kivu. Your view is waiting.",category:"Hotel",type:"hotel",likes:1204,comments:26,shares:19,scene:"lake",price:"185,000 RWF / night",videoSrc:"",chatTarget:"hotel"},
  {id:"umurava-service",account:"Umurava Creative",initials:"UC",verified:false,title:"Brand identity package",caption:"Logo, visual system and launch kit. Build a brand system that stays consistent.",category:"Service",type:"service",likes:318,comments:9,shares:5,scene:"design",price:"350,000 RWF",videoSrc:"",chatTarget:"service"},
  {id:"kigali-design-week",account:"Kigali Design Week",initials:"KD",verified:true,title:"Design Systems Kigali",caption:"A practical day of design systems talks at Kigali Innovation City.",category:"Event",type:"event",likes:622,comments:14,shares:7,scene:"design",price:"5,000 RWF",videoSrc:"",chatTarget:"event"},
  {id:"design-lab-course",account:"Design Lab Rwanda",initials:"DL",verified:false,title:"Product Design Foundations",caption:"Beginner-friendly product design course · 6 weeks.",category:"Education",type:"education",likes:744,comments:22,shares:8,scene:"design",price:"90,000 RWF",videoSrc:"",chatTarget:"education"},
  {id:"kigali-makers",account:"Kigali Makers",initials:"KM",verified:true,title:"Made locally, made with care",caption:"Meet the independent makers building something meaningful in Kigali.",category:"Local business",type:"business",likes:391,comments:17,shares:6,scene:"local",price:"",videoSrc:"",chatTarget:"local"},
  {id:"nodemia",account:"nodemia creator",initials:"BR",verified:false,title:"UI | UX process",caption:"From the first sketch to a clear, connected digital experience.",category:"Design",type:"ordinary",likes:846,comments:32,shares:14,scene:"design",price:"",videoSrc:"",chatTarget:"creator"},
  {id:"music",account:"Aline K.",initials:"AK",verified:false,title:"A little music for the day",caption:"A sound, a moment and a reason to create.",category:"Music",type:"music",likes:532,comments:21,shares:8,scene:"music",price:"",videoSrc:"",chatTarget:"music"},
  {id:"local",account:"Kigali Makers",initials:"KM",verified:true,title:"Made locally, made with care",caption:"Meet the independent makers building something meaningful in Kigali.",category:"Local business",type:"ordinary",likes:391,comments:17,shares:6,scene:"local",price:"",videoSrc:"",chatTarget:"local"},
  {id:"video-demo",account:"nodemia sample",initials:"N",verified:false,title:"Video playback test",caption:"A sample clip for checking reel playback, pause controls and sound settings.",category:"Video demo",type:"ordinary",likes:28,comments:4,shares:2,scene:"local",price:"",videoSrc:"https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",videoPoster:"https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=85",chatTarget:"creator"},
  {id:"sintel-demo",account:"Blender Foundation sample",initials:"BF",verified:false,title:"Sintel trailer sample",caption:"A public Blender Foundation trailer clip used for video testing. © Blender Foundation · CC BY 3.0.",category:"Animation",type:"ordinary",likes:14,comments:2,shares:1,scene:"design",price:"",videoSrc:"https://media.w3.org/2010/05/sintel/trailer.mp4",videoPoster:"https://images.unsplash.com/photo-1558655146-d09347e92766?auto=format&fit=crop&w=1200&q=85",chatTarget:"creator"}
];
const REEL_ITEMS = process.env.NEXT_PUBLIC_SMOKE_FIXTURES === "true" ? SMOKE_REEL_ITEMS : [];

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
    if(!reelItems.length)return;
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

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("dev") !== "1") return;
    const feed = feedRef.current;
    if (!feed) return;
    let frame = 0;
    const checkAlignment = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        feed.querySelectorAll(".nr-reel-bottom-overlay").forEach(overlay => {
          const more = overlay.querySelector(".nr-reel-more");
          const actionSlot = overlay.querySelector(".nr-reel-category-actions");
          if (!more || !actionSlot) return;
          const difference = Math.abs(more.getBoundingClientRect().bottom - actionSlot.getBoundingClientRect().bottom);
          if (difference > 1) {
            console.warn("[Nodemia] Reels More/action-row bottom mismatch.", {
              reel: overlay.closest(".nr-reel-item")?.dataset.index,
              difference
            });
          }
        });
      });
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(checkAlignment);
    observer?.observe(feed);
    feed.querySelectorAll(".nr-reel-bottom-overlay, .nr-reel-category-actions, .nr-reel-action-rail").forEach(node => observer?.observe(node));
    checkAlignment();
    window.addEventListener("resize", checkAlignment);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", checkAlignment);
    };
  }, [reelItems]);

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
      if (!reelItems.length || event.target?.matches?.("input,textarea,select,[contenteditable=true]")) return;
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
  const selectAction = (action, item, allLinks=[]) => {
    const complete=(nextAction)=>{setActionSheet(null);onCloseSheet?.();onCommerceAction?.(item,nextAction);};
    if(action==="Cart"){complete("Add to cart");return;}
    if(action==="Order"||action==="Book"){
      const options=action==="Order"?[
        {label:"Add to cart",value:"Add to cart"},
        {label:"Buy now",value:"Buy now"}
      ]:[
        {label:"Check availability",value:"Check availability"},
        {label:"Book",value:"Book"}
      ];
      setActionSheet({action,item});
      onOpenSheet?.({title:action+" · "+item.title,render:()=> <><p>{item.title+" · "+(item.price||"Contact the creator for details.")}</p><div className="nr-reel-sheet-actions">{options.map(option=><button type="button" key={option.value} onClick={()=>complete(option.value)}>{option.label}</button>)}</div></>,onClose:()=>setActionSheet(null)});
      return;
    }
    if(["Details","Get quote","Register","Enrol","Listen"].includes(action)){complete(action);return;}
    setActionSheet({action,item});
    onOpenSheet?.({
      title:action==="More"?"All post buttons":action+" · "+item.title,
      render:()=> action==="More" ? <><p>Actions and links available for this post.</p><div className="nr-reel-sheet-actions">
        {allLinks.map((link,index)=>{const label=String(link.label||link.title||link.type||"Open link"),href=String(link.url||link.href||"");return <button type="button" key={link.id||index} disabled={!/^https:\/\//i.test(href)} onClick={()=>{setActionSheet(null);onCloseSheet?.();if(/^https:\/\//i.test(href))window.open(href,"_blank","noopener,noreferrer");}}>{label}</button>;})}
        <button type="button" onClick={()=>{setActionSheet(null);onCloseSheet?.();}}>Close</button></div></> :
        <><p>{item.title+" · "+(item.price||"Ask the creator for details.")}</p><div className="nr-reel-sheet-actions"><button type="button" onClick={()=>{const next=!saved[item.id];onToggleSaved(item.id,next);setActionSheet(null);onCloseSheet?.();onNotify?.(next?"Reel saved.":"Reel removed from Saved.");}}>{saved[item.id]?"Remove from Saved":"Save reel"}</button><button type="button" onClick={()=>{setActionSheet(null);onCloseSheet?.();chat(item);}}>Chat with creator</button><button type="button" onClick={()=>{setActionSheet(null);onCloseSheet?.();}}>Close</button></div></>,
      onClose:()=>setActionSheet(null)
    });
  };
  const reelLinkType=link=>{
    const value=String(link.type||link.label||link.title||"link").toLowerCase();
    if(value.includes("cart")||value.includes("shopping"))return "cart";
    if(value.includes("chat")||value.includes("message"))return "chat";
    if(value.includes("listen"))return "listen";
    if(value.includes("book"))return "book";
    if(value.includes("buy")||value.includes("purchase"))return "buy";
    if(value.includes("quote"))return "quote";
    if(value.includes("register"))return "register";
    if(value.includes("course"))return "explore";
    if(value.includes("spotify"))return "spotify";
    if(value.includes("youtube music"))return "youtubeMusic";
    if(value.includes("apple music"))return "appleMusic";
    if(value.includes("soundcloud"))return "soundcloud";
    if(value.includes("youtube"))return "youtube";
    if(value.includes("whatsapp"))return "whatsapp";
    if(value.includes("call")||value.includes("phone"))return "call";
    if(value.includes("direction"))return "directions";
    if(value.includes("website"))return "website";
    return "link";
  };
  const openComments = item => {
    setCommentReel(item.id);
    onOpenSheet?.({
      title:"Comments",
      render:()=> <div className="nr-reel-comments-list">{(comments[item.id]||[]).map((comment,index)=><p className="prose" key={index}><b>You</b> {comment}</p>)}{!(comments[item.id]||[]).length?<p className="nr-reel-no-comments">Be the first to comment.</p>:null}</div>,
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
              <button type="button" aria-label="Post options" onClick={event=>onOpenPostMenu(item.sourcePost||{id:item.id,type:item.type||"ordinary",title:item.title,headline:item.title,account:item.account,initials:item.initials,category:item.category,caption:item.caption,mediaType:item.videoSrc?"video/mp4":"image/jpeg",videoUrl:item.videoSrc||"",mediaUrl:item.videoSrc||"",mediaThumb:item.videoPoster||"",likes:item.likes,comments:item.comments},event.currentTarget)}><Icon name="more" size={20}/></button>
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
                {item.type==="product" ? <><ActionIcon type="details" label="Details" textOnly onClick={()=>selectAction("Details",item)}/><ActionIcon type="order" label="Order" textOnly onClick={()=>selectAction("Order",item)}/><ActionIcon type="chat" label={"Chat with "+item.account} onClick={()=>chat(item)}/></> : null}
                {item.type==="hotel" ? <><ActionIcon type="details" label="Details" textOnly onClick={()=>selectAction("Details",item)}/><ActionIcon type="book" label="Book" textOnly onClick={()=>selectAction("Book",item)}/><ActionIcon type="chat" label={"Chat with "+item.account} onClick={()=>chat(item)}/></> : null}
                {item.type==="service" ? <><ActionIcon type="details" label="Details" textOnly onClick={()=>selectAction("Details",item)}/><ActionIcon type="quote" label="Get quote" textOnly onClick={()=>selectAction("Get quote",item)}/><ActionIcon type="chat" label={"Chat with "+item.account} onClick={()=>chat(item)}/></> : null}
                {item.type==="event" ? <><ActionIcon type="details" label="Details" textOnly onClick={()=>selectAction("Details",item)}/><ActionIcon type="register" label="Register" textOnly onClick={()=>selectAction("Register",item)}/><ActionIcon type="chat" label={"Chat with "+item.account} onClick={()=>chat(item)}/></> : null}
                {item.type==="education" ? <><ActionIcon type="details" label="Details" textOnly onClick={()=>selectAction("Details",item)}/><ActionIcon type="enrol" label="Enrol" textOnly onClick={()=>selectAction("Enrol",item)}/><ActionIcon type="chat" label={"Chat with "+item.account} onClick={()=>chat(item)}/></> : null}
                {item.type==="business" ? <><ActionIcon type="details" label="Details" textOnly onClick={()=>selectAction("Details",item)}/><ActionIcon type="chat" label={"Chat with "+item.account} onClick={()=>chat(item)}/></> : null}
                {item.type==="music" ? <ActionIcon type="listen" label={"Listen: "+item.title} onClick={()=>selectAction("Listen",item)}/> : null}
                {(item.sourcePost?.links||item.sourcePost?.linkButtons||item.links||[]).slice(0,Math.max(0,3-({product:3,hotel:3,service:3,event:2,education:3,business:2,music:1}[item.type]||0))).map((link,index)=>{const label=String(link.label||link.title||link.type||"Open link"),href=String(link.url||link.href||"");const safe=/^https:\/\//i.test(href);const linkType=reelLinkType(link);return <ActionIcon key={link.id||index} type={linkType} label={label} textOnly={!["cart","chat","listen"].includes(linkType)} href={safe?href:undefined} disabled={!safe}/>;})}
                


              </div>
            </div>
            <aside className="nr-reel-action-rail" aria-label="Reel actions">
              <button className={liked[item.id]?"is-liked":""} aria-label="Like reel" aria-pressed={!!liked[item.id]} title="Like" onClick={()=>toggleLike(item)}><Icon name={liked[item.id]?"heartFill":"heart"} size={21}/><b className="t-count">{formatReelCount(item.likes+(liked[item.id]?1:0))}</b></button>
              <button type="button" aria-label="Open comments" title="Comments" onClick={()=>openComments(item)}><Icon name="message" size={21}/><b className="t-count">{formatReelCount(item.comments)}</b></button>
              <button type="button" aria-label="Share reel" title="Share" onClick={()=>share(item)}><Icon name="send" size={21}/><b className="t-count">{formatReelCount(item.shares)}</b></button>
              <button type="button" className={saved[item.id]?"is-saved":""} aria-label={saved[item.id]?"Unsave reel":"Save reel"} aria-pressed={!!saved[item.id]} title={saved[item.id]?"Unsave reel":"Save reel"} onClick={()=>onToggleSaved(item.id,!saved[item.id])}><Icon name={saved[item.id]?"bookmarkFill":"bookmark"} size={21}/><b>{saved[item.id]?"Saved":"Save"}</b></button><button type="button" className="nr-reel-more" aria-label="More reel options" title="More reel options" onClick={event=>onOpenPostMenu({...((item.sourcePost)||{id:item.id,type:item.type||"ordinary",title:item.title,headline:item.title,account:item.account,initials:item.initials,category:item.category,caption:item.caption,mediaType:item.videoSrc?"video/mp4":"image/jpeg",videoUrl:item.videoSrc||"",mediaUrl:item.videoSrc||"",mediaThumb:item.videoPoster||"",likes:item.likes,comments:item.comments,links:item.links||[],linkButtons:item.linkButtons||[]}),isReel:true},event.currentTarget)}><Icon name="ellipsis" size={21}/></button>
              
            </aside>
          </div>
          <div key={item.id+"-"+activeIndex+"-"+(interactionPaused?"paused":"active")+"-"+(autoScroll?"auto":"loop")+"-"+(tabVisible?"visible":"hidden")+"-"+(commentReel?"comments":"clear")+"-"+(actionSheet?"sheet":"clear")+"-"+((paused[item.id]??false)?"user-paused":"playing")} className={"nr-reel-progress" + ((paused[item.id] ?? false) || interactionPaused || !tabVisible || !!commentReel || !!actionSheet ? " is-paused" : "") + (autoScroll ? " is-auto" : "")}><i/></div>
        </div>
      </article>)}
      {!reelItems.length?<div className="nr-reel-empty-state"><Icon name="video" size={30}/><strong>No Reels yet</strong><p>Reels shared by real accounts will appear here.</p><button type="button" onClick={()=>onNavigate?.("/create/media")}>Create a Reel</button></div>:null}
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

export default function ReferenceExperience({ route = "/home", onNavigate, onOpenAI, onChat, onNotify, onOpenSheet, onOpenDialog, onOpenShare, onCloseSheet, onOpenMenu=()=>{}, onHomeMediaPicked=()=>{}, profileName = "Nodemia", profileBio = "", profileHandle = "", profilePhoto = "", profileWebsite = "barouk.nodemia.com", following = {}, onToggleFollow = () => {}, onToggleSuggestionFollow = onToggleFollow, followSuggestions = [], onDismissSuggestion = () => {}, stories = [], notifications = [], initialReelPost=null, initialReelTime=0, onCloseReels=()=>{}, savedPostIds=[], onToggleSaved=()=>{}, onOpenPostMenu=()=>{}, onAddToCart=()=>{}, onCommerceAction=()=>{}, onMarkNotificationRead=()=>{}, onOpenStory, onAddStory, moodBoards = [], moodBoardMedia = {}, mediaItems = [], studioLinkLabel = "", posts = [], feedModes = ["For you","Football","Music","Tech","Local business"], activeFeed = "For you", onFeedChange, savedPostItems = [], onOpenSavedPost = () => {}, taggedPostItems = [], onOpenTaggedPost = () => {}, profilePostCount, profileFollowerCount = 0, profileFollowingCount = 0, publicProfile = false, publicProfileData = null, profileProducts = [], onSayHi = () => {}, onOpenProduct = () => {}, renderPost, published = false, setPublished = () => {} }) {
  const productPost=posts.find(post=>post.type==="product")||null;
  const hotelPost=posts.find(post=>post.type==="hotel")||null;
  const [localCategory, setLocalCategory] = useState("For you");
  const category = activeFeed || localCategory;
  const setCategory = value => { if (typeof onFeedChange === "function") onFeedChange(value); else setLocalCategory(value); };
  const [liked, setLiked] = useState({ product: false, hotel: false });
  const [publishMode, setPublishMode] = useState("mobile");
  const [profileTab, setProfileTab] = useState("Posts");
  const [cart, setCart] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [savedPosts, setSavedPosts] = useState({});
  const [savedFilter, setSavedFilter] = useState("All");
  const suggestionsTrackRef = useRef(null);
  const categoryNavRef = useRef(null);
  const siteHeaderRef = useRef(null);
  const [headerHeight,setHeaderHeight] = useState(68);
  const [feedHeaderHidden,setFeedHeaderHidden] = useState(false);
  useEffect(()=>{
    const header=siteHeaderRef.current;
    if(!header)return;
    const measure=()=>setHeaderHeight(Math.ceil(header.getBoundingClientRect().height));
    measure();
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(measure);
    observer?.observe(header);
    return ()=>observer?.disconnect();
  },[]);
  useEffect(()=>{
    if(route!=="/home"){setFeedHeaderHidden(false);return;}
    const scrollRoot=document.querySelector(".nd-app-viewport");
    const rootStyle=scrollRoot?window.getComputedStyle(scrollRoot):null;
    const rootScrolls=!!scrollRoot&&/(auto|scroll)/.test(rootStyle?.overflowY||"")&&scrollRoot.scrollHeight>scrollRoot.clientHeight+1;
    const target=rootScrolls?scrollRoot:window;
    const readScroll=()=>target===window?(window.scrollY||document.documentElement.scrollTop||0):(target.scrollTop||0);
    let lastY=readScroll();
    let pendingY=lastY;
    let accumulated=0;
    let frame=0;
    let focusFrame=0;
    let hidden=false;
    let typing=false;
    const setHidden=value=>{
      if(hidden===value)return;
      hidden=value;
      setFeedHeaderHidden(value);
    };
    const onScroll=()=>{
      pendingY=readScroll();
      if(frame)return;
      frame=window.requestAnimationFrame(()=>{
        frame=0;
        const currentY=pendingY;
        const delta=currentY-lastY;
        lastY=currentY;
        if(currentY<=4){
          accumulated=0;
          setHidden(false);
          return;
        }
        if(typing){
          setHidden(true);
          return;
        }
        if(Math.abs(delta)<1)return;
        accumulated+=delta;
        if(accumulated>=9){
          accumulated=0;
          setHidden(true);
        }else if(accumulated<=-9){
          accumulated=0;
          setHidden(false);
        }
      });
    };
    const isFeedEditor=targetNode=>!!targetNode?.matches?.("input,textarea,[contenteditable='true']")&&!!targetNode.closest?.(".nr-home-page");
    const onFocusIn=event=>{
      if(!isFeedEditor(event.target))return;
      typing=true;
      accumulated=0;
      setHidden(true);
    };
    const onFocusOut=()=>{
      if(focusFrame)window.cancelAnimationFrame(focusFrame);
      focusFrame=window.requestAnimationFrame(()=>{
        focusFrame=0;
        typing=isFeedEditor(document.activeElement);
        if(!typing){
          lastY=readScroll();
          pendingY=lastY;
          accumulated=0;
        }else{
          setHidden(true);
        }
      });
    };
    target.addEventListener("scroll",onScroll,{passive:true});
    document.addEventListener("focusin",onFocusIn,true);
    document.addEventListener("focusout",onFocusOut,true);
    setFeedHeaderHidden(false);
    return ()=>{
      target.removeEventListener("scroll",onScroll);
      document.removeEventListener("focusin",onFocusIn,true);
      document.removeEventListener("focusout",onFocusOut,true);
      if(frame)window.cancelAnimationFrame(frame);
      if(focusFrame)window.cancelAnimationFrame(focusFrame);
      setFeedHeaderHidden(false);
    };
  },[route]);
  useEffect(()=>{const rail=categoryNavRef.current,active=rail?.querySelector(".nr-chip.is-active");if(!rail||!active)return;const reduce=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;const nextLeft=Math.max(0,active.offsetLeft-(rail.clientWidth-active.offsetWidth)/2);rail.scrollTo({left:nextLeft,behavior:reduce?"auto":"smooth"});},[category,feedModes]);

  const go = (path) => onNavigate?.(path);
  const toggleLike = (key, initial) => setLiked(v => ({ ...v, [key]: !v[key] }));
  const closeOverlay = () => onCloseSheet?.();
  const openPostOptions = (key,event) => {
    const post=key==="product"?productPost:hotelPost;
    if(post)onOpenPostMenu(post,event?.currentTarget?.closest(".nr-post"));
  };
  const openProductDetails = kind => {
    const post=kind==="product"?productPost:hotelPost;
    if(!post)return;
    return onOpenSheet?.({
      title:post.title,
      render:()=> <><p>{post.priceLabel||new Intl.NumberFormat("en-RW").format(Number(post.price)||0)+" RWF"}{post.stock!==undefined?" · "+post.stock+" in stock":""}{kind==="hotel"?(post.amenities?.length?" · "+post.amenities.join(" · "):""):""}</p><div className="nr-dialog-actions"><button type="button" onClick={closeOverlay}>Close</button><button type="button" className="is-primary" onClick={()=>{closeOverlay();onChat?.(kind);}}>Ask seller</button></div></>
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



  const Home = () => { const homeNotifications=[...(notifications||[])].filter((notice,index,all)=>all.findIndex(item=>item.id===notice.id)===index).sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0)).slice(0,5); return <div className="nr-home-workspace"><section className="nr-home-page">
    <div className={"nr-home-sticky-stack"+(feedHeaderHidden?" is-header-hidden":"")} style={{"--header-h":headerHeight+"px"}}>
    <header ref={siteHeaderRef} className="nr-site-header">
      <div className="nr-site-header-inner">
        <button type="button" className="nr-home-create" aria-label="Create" aria-haspopup="menu" aria-expanded="false" onClick={event => {
          if (window.matchMedia("(max-width: 699px)").matches) {
            const anchor = event.currentTarget;
            onOpenMenu?.({
              anchor,
              placement: "bottom-start",
              items: [
                { label: "Camera", icon: "camera", hidden: !supportsCameraCapture(), onSelect: () => openPicker("camera", files => onHomeMediaPicked?.(files)) },
                { label: "Photos and videos", icon: "image", onSelect: () => openPicker("photos", files => onHomeMediaPicked?.(files)) }
              ]
            });
          } else {
            onOpenSheet?.({kind:"create"});
          }
        }}><Icon name="plus" size={24}/></button>
        <div className="nr-site-wordmark">nodemia<span>.</span></div>
        <div className="nr-site-tools">
          <button aria-label="Search" onClick={() => go("/explore")}><Icon name="search" size={22}/></button>
          <button aria-label="Likes and notifications" onClick={() => go("/notifications")}><Icon name="heart" size={22}/></button>
        </div>
      </div>
    </header>
    <nav ref={categoryNavRef} style={{"--header-h":headerHeight+"px"}} className="nr-chip-row nr-sticky-chips" aria-label="Feed categories">
      {feedModes.map(item => <button key={item} className={"nr-chip" + (category === item ? " is-active" : "")} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}<button type="button" className="nr-chip nr-plus-chip" aria-label="Add category" onClick={() => go("/settings/feed")}>+</button>
    </nav>
  </div>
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

    <main className="nr-feed-grid">
      {category==="For you"?<SuggestedForYou/>:null}
      {posts.filter(post=>category==="For you"||post.category===category).map(post => renderPost ? renderPost(post) : null)}
    </main>

    </section>
    <aside className="nr-home-notifications" aria-label="Recent notifications">
      <header><h2>Notifications</h2><button type="button" onClick={()=>go("/notifications")}>View all</button></header>
      {homeNotifications.map((notice,index)=><button type="button" className="nr-home-notification" key={notice.id||index} onClick={()=>{onMarkNotificationRead(notice.id);go("/notifications");}}>
        <span className={"nr-home-notification-avatar nr-notice-"+(notice.kind||"default")}>{String(notice.title||"N").split(" ").slice(0,2).map(word=>word[0]).join("").toUpperCase()}</span>
        <span className="nr-home-notification-text"><strong>{notice.title}</strong><small>{notice.detail}</small></span>
        {notice.unread?<i aria-label="Unread"/>:null}
      </button>)}
    </aside>
  </div>; };

  const Profile = () => {
    const name=profileName||"Nodemia";
    const photo=profilePhoto||"";
    const own=!publicProfile;
    const profileRows=Array.isArray(posts)?posts:[];
    const visibleBoards=own?moodBoards:(Array.isArray(publicProfileData?.moodBoards)?publicProfileData.moodBoards:[]);
    const visibleHighlights=own?[{id:"new",name:"New",icon:"＋"},{id:"work",name:"Work",icon:"✦"},{id:"music",name:"Music",icon:"♫"}]:(Array.isArray(publicProfileData?.highlights)?publicProfileData.highlights:[]);
    const isFollowing=!!following[resolveFollowId(profileHandle)];
    const tabs=own?["Posts","Reels","Tagged","Saved","Products"]:["Posts","Reels","Saved","Products"];
    const productRows=Array.isArray(profileProducts)?profileProducts:[];
    const openProduct=product=>onOpenProduct(product);
    return <div className="nr-profile-page">
      <header className="nr-profile-header">
        <div className="nr-profile-header-photo" aria-hidden="true">{photo?<img src={photo} alt=""/>:null}</div>
        <div className="nr-profile-decoration"/>
        {own?<button className="nr-profile-menu" aria-label="Profile menu" onClick={() => go("/settings")}><Icon name="menu" size={25}/></button>:null}
        <div className="nr-profile-avatar">{photo?<img src={photo} alt={String(name||"Profile")+" photo"} onError={event=>{event.currentTarget.style.display="none";}}/>:String(name||"Nodemia").trim().split(/\s+/).slice(0,2).map(part=>part[0]||"").join("").toUpperCase()}</div>
        <div className="nr-profile-name">{name}</div>
        {String(profileBio||"").trim()?<div className="nr-profile-location nr-profile-bio prose" title={String(profileBio).trim()}>{String(profileBio).trim()}</div>:null}
        {publicProfile&&profileHandle?<div className="nr-profile-handle">@{profileHandle}</div>:null}
        <div className="nr-profile-stats">
          <div><strong>{Number.isFinite(profilePostCount)?profilePostCount:profileRows.length}</strong><small>Posts</small></div>
          <button type="button" className="nr-profile-stat" onClick={()=>own&&go("/followers")}><strong>{own?profileFollowerCount:Number(publicProfileData?.followers)||0}</strong><small>Followers</small></button>
          <button type="button" className="nr-profile-stat" onClick={()=>own&&go("/following")}><strong>{own?profileFollowingCount:Number(publicProfileData?.following)||0}</strong><small>Following</small></button>
        </div>
        <div className="nr-profile-buttons">
          {own?<><button onClick={() => go("/settings/profile")}>Edit profile</button>{studioLinkLabel?<button type="button" onClick={()=>go("/studio")}>Business Studio</button>:null}</>:<>
            <button type="button" aria-pressed={isFollowing} onClick={()=>onToggleFollow(profileHandle)}>{isFollowing?"Following":"Follow"}</button>
            <button type="button" onClick={onSayHi}>Say hi</button>
          </>}
        </div>
      </header>
      <main className="nr-profile-sheet nr-profile-sheet-wide">
        <div className="nr-profile-url">
          {own?<><span><Icon name="globe" size={16}/>{profileWebsite||"Website not set"}</span><button className="nr-edit-website" type="button" onClick={() => go("/customize")}><Icon name="pencil" size={15}/>Edit website</button><button className="nr-publish-website" type="button" onClick={() => go("/publish")}>Publish <Icon name="arrowUpRight" size={15}/></button></>:profileWebsite?<span><Icon name="globe" size={16}/>{String(profileWebsite).replace(/^https:\/\//,"")}</span>:<span>@{profileHandle}</span>}
        </div>
        <section className="nr-profile-section">
          <h2>Mood boards</h2>
          {visibleBoards.length?<div className="nr-mood-row">{visibleBoards.map((board,index)=>{
            const ids=!own?[]:(moodBoardMedia[board.id]||[]);
            const media=ids.length?mediaItems.find(item=>item.id===ids[ids.length-1]):null;
            const classes=["nr-mood-ui","nr-mood-forms","nr-mood-photos","nr-mood-type"];
            return <div key={board.id||board.name||index} className={"nr-mood "+classes[index%classes.length]+(media?" has-story-media":"")}>{media?<img className="nr-mood-story-preview" src={media.thumb||media.url} alt="Saved Mood board media"/>:null}<span>{board.name||board.label||"Mood board"}</span></div>;
          })}</div>:<p className="nr-profile-empty">No mood boards yet.</p>}
        </section>
        <section className="nr-profile-section">
          <div className="nr-section-heading"><h2>Highlights</h2>{own?<button onClick={() => go("/create/media")}>New</button>:null}</div>
          {visibleHighlights.length?<div className="nr-highlights">{visibleHighlights.map(item=><button type="button" key={item.id||item.name} onClick={()=>own&&item.id==="new"?go("/create/media"):null}><span className={item.id==="work"?"is-filled":""}>{item.icon||"✦"}</span><small>{item.name}</small></button>)}</div>:<p className="nr-profile-empty">No highlights yet.</p>}
        </section>
        <div className="nr-profile-tabs" role="tablist">{tabs.map(tab=><button key={tab} role="tab" aria-selected={profileTab===tab} className={profileTab===tab?"is-active":""} onClick={()=>setProfileTab(tab)}>{tab==="Saved"?<><Icon name="bookmark" size={15}/><span>Saved</span></>:tab}</button>)}</div>
        {profileTab==="Saved"&&<section className="nr-saved-profile-panel">
          <p className="nr-saved-privacy">{own?"Only you can see what you’ve saved.":"Saved posts are private to this account."}</p>
          {own?<><div className="nr-saved-filters" role="group" aria-label="Filter saved posts">{["All","Posts","Reels"].map(value=><button key={value} type="button" className={savedFilter===value?"is-active":""} onClick={()=>setSavedFilter(value)}>{value}</button>)}</div><div className="nr-profile-grid nr-saved-grid" aria-label="Saved posts">
            {savedPostItems.filter(post=>savedFilter==="All"||(savedFilter==="Reels"?(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl):!(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl))).map(post=><button type="button" className="nr-grid-tile nr-saved-grid-tile" key={post.id} onClick={()=>onOpenSavedPost(post)}>{(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt={post.title||post.headline||"Saved post"}/>:<span className="nr-saved-cover-fallback">{post.account||"Nodemia"}</span>}{(post.type==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl)?<span className="nr-saved-badge"><Icon name="play" size={15}/></span>:null}</button>)}
          </div>{!savedPostItems.length?<div className="nr-saved-empty"><Icon name="bookmark" size={32}/><strong>Nothing saved yet</strong><p>Save posts and reels to find them here.</p><button type="button" onClick={()=>go("/explore")}>Explore</button></div>:null}</>:<div className="nr-saved-empty"><Icon name="lock" size={32}/><strong>Saved posts are private</strong><p>Only the account owner can view saved posts and reels.</p></div>}
        </section>}
        {profileTab==="Tagged"&&own?<section className="nr-tagged-profile-section"><div className="nr-profile-grid nr-tagged-profile-grid" aria-label="Posts you are tagged in">{taggedPostItems.map(post=><button key={post.id} type="button" className="nr-grid-tile nr-saved-grid-tile" onClick={()=>onOpenTaggedPost(post)}>{(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt={post.title||post.caption||"Tagged post"}/>:<span className="nr-saved-cover-fallback">{post.account||"Nodemia"}</span>}</button>)}</div>{!taggedPostItems.length?<div className="nr-profile-empty"><p>Posts you’re tagged in will appear here.</p></div>:null}</section>:null}
        {profileTab==="Reels"&&<div className="nr-profile-grid">{profileRows.filter(post=>post.type==="reel"||post.format==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl).map(post=><button key={post.id} className="nr-grid-tile nr-saved-grid-tile" onClick={()=>onOpenSavedPost(post)}>{(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt=""/>:null}<span className="nr-saved-badge"><Icon name="play" size={15}/></span></button>)}</div>}
        {profileTab==="Posts"&&<div className="nr-profile-grid" aria-label="Posts grid">{profileRows.filter(post=>post.type!=="reel"&&post.format!=="reel"&&!post.mediaType?.startsWith("video/")&&!post.videoUrl).map(post=><button key={post.id} className="nr-grid-tile nr-saved-grid-tile" onClick={()=>onOpenSavedPost(post)}>{(post.mediaThumb||post.mediaUrl||post.imageUrl)?<img src={post.mediaThumb||post.mediaUrl||post.imageUrl} alt=""/>:<span className="nr-saved-cover-fallback">{post.title||post.caption||post.account}</span>}</button>)}</div>}
        {profileTab==="Products"&&<div className="nr-profile-grid nr-profile-products">{productRows.map(product=><button type="button" className="nr-grid-tile nr-saved-grid-tile" key={product.id} onClick={()=>openProduct(product)}>{product.imageUrl?<img src={product.imageUrl} alt={product.title||"Product"}/>:<span className="nr-saved-cover-fallback">{product.title||"Product"}</span>}<span className="nr-profile-product-label"><b>{product.title||"Product"}</b><small>{Number(product.price)>0?new Intl.NumberFormat("en-RW").format(Number(product.price))+" RWF":""}</small></span></button>)}</div>}
        {profileTab==="Products"&&!productRows.length?<div className="nr-profile-empty"><p>No published products yet.</p></div>:null}
        {profileTab==="Posts"&&!profileRows.filter(post=>post.type!=="reel"&&post.format!=="reel"&&!post.mediaType?.startsWith("video/")&&!post.videoUrl).length?<div className="nr-profile-empty"><p>No posts yet.</p></div>:null}
        {profileTab==="Reels"&&!profileRows.some(post=>post.type==="reel"||post.format==="reel"||post.mediaType?.startsWith("video/")||post.videoUrl)?<div className="nr-profile-empty"><p>No Reels yet.</p></div>:null}
      </main>
    </div>;
  };
  const PublicProfile = () => <div className="nr-public-site">
    <div className="nr-public-top"><div className="nr-public-wordmark">nodemia<span>.</span></div><span>@nodemia</span></div>
    <section className="nr-public-hero"><div className="nr-public-avatar">BR</div><div className="nr-public-identity"><strong>Ba R</strong><small>Creator &amp; Designer</small></div><p>Building digital spaces &amp; custom components</p><div className="nr-public-buttons"><button onClick={() => onChat?.("creator")}><Icon name="chat" size={16}/>Chat on nodemia</button><button onClick={openBookingPreview}><Icon name="calendar" size={16}/>Book Consultation</button></div></section>
    <div className="nr-domain-chips"><span><Icon name="globe" size={14}/>Custom Domain: nodemia.com</span><button onClick={() => go("/publish/domain")}>Edit Custom Domain / DNS</button></div>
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

  if (route === "/profile" || route.startsWith("/u/")) return Profile();
  if (route === "/reels") return <ReelsPage onChat={onChat} onNotify={onNotify} onNavigate={go} onOpenSheet={onOpenSheet} onOpenShare={onOpenShare} onCloseSheet={onCloseSheet} following={following} onToggleFollow={onToggleFollow} initialPost={initialReelPost} initialTime={initialReelTime} onCloseReels={onCloseReels} savedPostIds={savedPostIds} onToggleSaved={onToggleSaved} onOpenPostMenu={onOpenPostMenu}/>;
  if (route === "/publish") return Publish();
  if (route === "/home") return Home();
  return <div className="nr-route-fallback"><button onClick={()=>go("/home")}>Back home</button></div>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const ACTIONS = {
  chat:["message-circle","green"], details:["info","slate"], cart:["shopping-cart","violet"], buy:["shopping-bag","blue"],
  check:["calendar-search","teal"], book:["calendar-check","orange"], appointment:["calendar-check","orange"],
  register:["ticket","indigo"], tickets:["ticket","indigo"], quote:["file-text","cyan"], enrol:["graduation-cap","amber"],
  explore:["compass","slate"], listen:["headphones","magenta"], spotify:["audio-lines","magenta"], youtubeMusic:["music-2","magenta"],
  appleMusic:["music","magenta"], soundcloud:["cloud","magenta"], youtube:["play-circle","red"], website:["globe","blue"],
  link:["link","slate"], call:["phone","lime"], whatsapp:["message-circle-more","teal"], directions:["navigation","amber"]
};
const PATHS = {
  "message-circle":<><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.3a8.4 8.4 0 1 1 16.1-4.2Z"/></>,
  info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  "shopping-cart":<><circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/><path d="M2 3h2l2.4 12.2a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 1.9-1.4L22 8H5"/></>,
  "shopping-bag":<><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></>,
  "calendar-search":<><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h12"/><circle cx="16.5" cy="15.5" r="2.5"/><path d="m18.3 17.3 2 2"/></>,
  "calendar-check":<><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18m4 5-3 3-2-2"/></>,
  ticket:<><path d="M3 7a2 2 0 0 0 0 4v2a2 2 0 0 0 0 4h18a2 2 0 0 0 0-4v-2a2 2 0 0 0 0-4H3Z"/><path d="M13 7v2m0 3v2m0 3v1"/></>,
  "file-text":<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
  "graduation-cap":<><path d="m2 10 10-5 10 5-10 5-10-5Z"/><path d="M6 12v5c4 3 8 3 12 0v-5m4-2v6"/></>,
  compass:<><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 5-4.8 2 2-4.8 5-2.2Z"/></>,
  headphones:<><path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M3 14h4v7H5a2 2 0 0 1-2-2v-5Zm18 0h-4v7h2a2 2 0 0 0 2-2v-5Z"/></>,
  "audio-lines":<><path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-10v6"/></>,
  "music-2":<><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
  music:<><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
  cloud:<><path d="M20 16.5a4.5 4.5 0 0 0-4.5-4.5 6 6 0 0 0-11.7 1.7A3.5 3.5 0 0 0 5 20h11a4 4 0 0 0 4-3.5Z"/></>,
  "play-circle":<><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/></>,
  globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></>,
  link:<><path d="M10 13a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 2.9l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7"/></>,
  phone:<><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1A19.4 19.4 0 0 1 5.2 13 19.8 19.8 0 0 1 2.1 4.4 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.7a2 2 0 0 1-.6 1.8L7.7 9.5a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.8-.6l2.7.5a2 2 0 0 1 1.5 2Z"/></>,
  "message-circle-more":<><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.3a8.4 8.4 0 1 1 16.1-4.2Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/></>,
  navigation:<><path d="m3 11 18-8-8 18-2-8-8-2Z"/></>
};
const SHORT_ACTION_LABELS = {
  chat:"Chat", details:"Details", cart:"Cart", buy:"Buy", check:"Check", book:"Book", appointment:"Book",
  register:"Join", tickets:"Ticket", quote:"Quote", enrol:"Enrol", explore:"Course", listen:"Listen",
  spotify:"Listen", youtubeMusic:"Listen", appleMusic:"Listen", soundcloud:"Listen", youtube:"Watch",
  website:"Site", link:"Link", call:"Call", whatsapp:"Chat", directions:"Map"
};

export default function ActionIcon({type,label,onClick,href,disabled=false,className="",showLabel=false,textOnly=false}){
  const [icon,tone]=ACTIONS[type]||ACTIONS.link;
  const [tooltip,setTooltip]=useState(null);
  const controlRef=useRef(null);
  const timerRef=useRef(null);
  const longPressRef=useRef(false);
  useEffect(()=>()=>window.clearTimeout(timerRef.current),[]);
  function showTooltip(){
    const rect=controlRef.current?.getBoundingClientRect();
    if(!rect)return;
    setTooltip({left:rect.left+rect.width/2,top:rect.top});
  }
  function hideTooltip(){window.clearTimeout(timerRef.current);setTooltip(null);}
  function pointerDown(event){
    if(event.pointerType==="touch"){
      longPressRef.current=false;
      window.clearTimeout(timerRef.current);
      timerRef.current=window.setTimeout(()=>{longPressRef.current=true;showTooltip();},520);
    }
  }
  function pointerUp(){window.clearTimeout(timerRef.current);if(longPressRef.current)timerRef.current=window.setTimeout(hideTooltip,1400);}
  function activate(event){
    event.stopPropagation();
    if(longPressRef.current){longPressRef.current=false;event.preventDefault();hideTooltip();return;}
    hideTooltip();
    onClick?.(event);
  }
  const visibleLabel=SHORT_ACTION_LABELS[type]||"Link";
  const contents=textOnly
    ? <span className="nd-action-text">{visibleLabel}</span>
    : <><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[icon]}</svg>{showLabel?<span className="nd-action-icon-label">{visibleLabel}</span>:null}</>;
  const tooltipNode=tooltip&&typeof document!=="undefined"&&document.getElementById("overlay-root")?createPortal(<div className="nd-action-tooltip" role="tooltip" style={{left:tooltip.left,top:tooltip.top,transform:"translate(-50%,calc(-100% - 9px))"}}>{label}</div>,document.getElementById("overlay-root")):null;
  const common={
    ref:controlRef,
    className:"nd-action-icon"+(showLabel?" has-label":"")+(textOnly?" is-text-only":"")+" "+className,
    "data-tone":tone,
    "aria-label":label,
    title:label,
    onMouseEnter:showTooltip,
    onMouseLeave:hideTooltip,
    onFocus:showTooltip,
    onBlur:hideTooltip,
    onPointerDown:pointerDown,
    onPointerUp:pointerUp,
    onPointerCancel:pointerUp
  };
  if(href&&!disabled)return <>{<a {...common} href={href} target="_blank" rel="noopener noreferrer" onClick={activate}>{contents}</a>}{tooltipNode}</>;
  return <>{<button type="button" {...common} disabled={disabled} onClick={activate}>{contents}</button>}{tooltipNode}</>;
}

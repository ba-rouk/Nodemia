"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { icon as renderIcon } from "./icon-system";

const ACTIONS = {
  chat:["chat-dots","chat"], details:["info","details"], order:["shopping-bag","primary"], cart:["shopping-cart","violet"], buy:["shopping-bag","blue"],
  check:["calendar-search","teal"], book:["calendar-check","primary"], appointment:["calendar-check","orange"],
  register:["ticket","primary"], tickets:["ticket","indigo"], quote:["file-text","primary"], enrol:["graduation-cap","primary"],
  explore:["compass","slate"], listen:["speaker-wave","listen"], spotify:["audio-lines","magenta"], youtubeMusic:["music-2","magenta"],
  appleMusic:["music","magenta"], soundcloud:["cloud","magenta"], youtube:["play-circle","red"], website:["globe","blue"],
  link:["link","slate"], call:["phone","lime"], whatsapp:["message-circle-more","teal"], directions:["navigation","amber"]
};
const SHORT_ACTION_LABELS = {
  chat:"Chat", details:"Details", order:"Order", cart:"Cart", buy:"Buy", check:"Check", book:"Book", appointment:"Book",
  register:"Register", tickets:"Ticket", quote:"Get quote", enrol:"Enrol", explore:"Course", listen:"Listen",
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
    : <>{renderIcon(icon,{size:type==="listen"?22:20})}{showLabel?<span className="nd-action-icon-label">{visibleLabel}</span>:null}</>;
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

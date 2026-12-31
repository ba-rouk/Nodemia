"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { icon as renderIcon } from "./icon-system";
import { getCreateDraftBlob, saveCreateDraftBlob } from "../lib/create-draft-store";
import { LIMITS } from "../lib/media/limits";
import { synthesizeDemoTracks, audioTrackFromMedia } from "../lib/audio/catalog";
import { getAudioPeaks } from "../lib/audio/peaks";

function Icon({ name, size = 21, filled = false, className = "" }) {
  return renderIcon(name, { size, filled, className });
}

const FILTERS = ["Original","Warm","Cool","Fade","Mono","Noir","Vivid","Matte","Sunset","Forest","Dusk","Film"];
const RATIOS = ["original","1:1","4:5","9:16","16:9"];
const TOOLS = [["text","Text","type"],["overlay","Overlay","layers"],["filter","Filter","sliders"],["edit","Edit","adjustments"],["ratio","Ratio","crop"]];
const EMPTY_EDIT = () => ({v:1,crop:{ratio:"original",x:0,y:0,w:1,h:1},rotate:0,flipX:false,filter:{id:"original",amount:100},adjust:{brightness:0,contrast:0,saturation:0,warmth:0,fade:0,vignette:0},texts:[],overlays:[],trim:null});
const newId = () => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "layer-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
const clamp = value => Math.max(0,Math.min(255,value));
const FILTERS_MATRICES = {
  original:[1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,1,0],
  warm:[1.05,0,0,0,4,0,1,0,0,1,0,0,.91,0,-4,0,0,0,1,0],
  cool:[.94,0,0,0,-2,0,1,0,0,0,0,0,1.08,0,5,0,0,0,1,0],
  fade:[.9,0,0,0,18,0,.9,0,0,18,0,0,.9,0,18,0,0,0,1,0],
  mono:[.299,.587,.114,0,0,.299,.587,.114,0,0,.299,.587,.114,0,0,0,0,0,1,0],
  noir:[.26,.62,.12,0,-12,.26,.62,.12,0,-12,.26,.62,.12,0,-12,0,0,0,1,0],
  vivid:[1.18,0,0,0,0,0,1.18,0,0,0,0,0,1.18,0,0,0,0,0,1,0],
  matte:[.9,.03,.01,0,9,.03,.9,.03,0,9,.01,.03,.9,0,9,0,0,0,1,0],
  sunset:[1.08,.02,0,0,4,.03,.97,0,0,1,0,0,.84,0,-3,0,0,0,1,0],
  forest:[.9,.03,0,0,0,.02,1.04,.02,0,3,0,.04,.91,0,0,0,0,0,1,0],
  dusk:[.94,0,.04,0,2,0,.9,.06,0,0,.04,.02,1.06,0,5,0,0,0,1,0],
  film:[.95,.02,0,0,7,.02,.95,.02,0,4,0,.02,.91,0,2,0,0,0,1,0]
};

function isUnmodifiedImageEdit(edit) {
  const crop=edit?.crop||{};
  const filter=edit?.filter||{};
  const adjustment=edit?.adjust||{};
  return (Number(edit?.rotate)||0)%360===0
    && edit?.flipX!==true
    && (crop.ratio||"original")==="original"
    && Number(crop.x||0)===0
    && Number(crop.y||0)===0
    && Number(crop.w??1)===1
    && Number(crop.h??1)===1
    && (filter.id||"original")==="original"
    && Number(filter.amount??100)===100
    && ["brightness","contrast","saturation","warmth","fade","vignette"].every(key=>Number(adjustment[key]||0)===0)
    && !(Array.isArray(edit?.texts)&&edit.texts.length)
    && !(Array.isArray(edit?.overlays)&&edit.overlays.length);
}

function ratioForPreview(value) {
  const ratios={"1:1":"1 / 1","4:5":"4 / 5","9:16":"9 / 16","16:9":"16 / 9"};
  return ratios[value]||"auto";
}

async function decodeOverlayBlob(blob) {
  if(typeof createImageBitmap==="function"){
    try{
      const bitmap=await createImageBitmap(blob);
      return {image:bitmap,release:()=>bitmap.close()};
    }catch(error){}
  }
  const url=URL.createObjectURL(blob);
  try{
    const image=await new Promise((resolve,reject)=>{
      const node=new Image();
      node.onload=()=>resolve(node);
      node.onerror=()=>reject(new Error("An image overlay could not be opened."));
      node.src=url;
    });
    return {image,release:()=>URL.revokeObjectURL(url)};
  }catch(error){
    URL.revokeObjectURL(url);
    throw error;
  }
}

function drawTextLayer(context,layer,width,height,scale){
  const text=String(layer?.text||"");
  if(!text)return;
  const size=Math.max(12,Number(layer.size)||32)*scale;
  const weight=layer.font==="inter-extrabold"?800:layer.font==="inter-bold"?700:400;
  const family=layer.font==="mono"?"monospace":"Arial, sans-serif";
  context.save();
  context.translate(width*(Number(layer.x??50)/100),height*(Number(layer.y??50)/100));
  context.rotate((Number(layer.rot)||0)*Math.PI/180);
  context.scale(Number(layer.scale)||1,Number(layer.scale)||1);
  context.font=weight+" "+size+"px "+family;
  context.textBaseline="middle";
  context.textAlign="center";
  const maxWidth=width*.9;
  const words=text.split(/\s+/);
  const lines=[];
  let line="";
  for(const word of words){
    const candidate=line?line+" "+word:word;
    if(line&&context.measureText(candidate).width>maxWidth){
      lines.push(line);
      line=word;
    }else line=candidate;
  }
  if(line)lines.push(line);
  const lineHeight=size*1.18;
  const measured=lines.map(value=>context.measureText(value).width);
  const widest=Math.min(maxWidth,Math.max(0,...measured));
  const totalHeight=lines.length*lineHeight;
  if(layer.style==="pill"){
    context.fillStyle=getComputedStyle(document.documentElement).getPropertyValue("--studio-surface-2").trim()||"rgba(0,0,0,.72)";
    const paddingX=size*.34,paddingY=size*.22;
    const left=-widest/2-paddingX,top=-totalHeight/2-paddingY;
    const boxWidth=widest+paddingX*2,boxHeight=totalHeight+paddingY*2,radius=Math.min(boxHeight/2,size*.35);
    context.beginPath();
    context.roundRect(left,top,boxWidth,boxHeight,radius);
    context.fill();
  }
  lines.forEach((value,index)=>{
    const y=(index-(lines.length-1)/2)*lineHeight;
    if(layer.style==="outline"){
      context.lineWidth=Math.max(1.5,size*.045);
      context.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue("--studio-bg").trim()||"#111";
      context.strokeText(value,0,y,maxWidth);
    }
    context.fillStyle=String(layer.color||"").startsWith("var(")
      ?(getComputedStyle(document.documentElement).getPropertyValue(layer.color.slice(4,-1).trim()).trim()||"#fff")
      :String(layer.color||"#fff");
    context.fillText(value,0,y,maxWidth);
  });
  context.restore();
}

function matrixFor(edit) {
  const adjustment=edit?.adjust||{};
  const brightness=Number(adjustment.brightness||0)*2.55;
  const contrast=Number(adjustment.contrast||0);
  const contrastFactor=(259*(contrast+255))/(255*(259-contrast));
  const saturation=1+Number(adjustment.saturation||0)/100;
  const warmth=Number(adjustment.warmth||0)*.45;
  const fade=Number(adjustment.fade||0)/100;
  const luma=[.2126,.7152,.0722];
  const s=[
    (1-saturation)*luma[0]+saturation,(1-saturation)*luma[1],(1-saturation)*luma[2],
    (1-saturation)*luma[0],(1-saturation)*luma[1]+saturation,(1-saturation)*luma[2],
    (1-saturation)*luma[0],(1-saturation)*luma[1],(1-saturation)*luma[2]+saturation
  ];
  const base=[
    contrastFactor*s[0],contrastFactor*s[1],contrastFactor*s[2],0,128*(1-contrastFactor)+brightness+warmth+fade*22,
    contrastFactor*s[3],contrastFactor*s[4],contrastFactor*s[5],0,128*(1-contrastFactor)+brightness+fade*22,
    contrastFactor*s[6],contrastFactor*s[7],contrastFactor*s[8],0,128*(1-contrastFactor)+brightness-warmth+fade*22,
    0,0,0,1,0
  ];
  const selected=FILTERS_MATRICES[edit?.filter?.id]||FILTERS_MATRICES.original;
  const amount=Math.max(0,Math.min(1,Number(edit?.filter?.amount??100)/100));
  return base.map((value,index)=>value*(1-amount)+selected[index]*amount);
}

async function renderEdited(item,{mode="preview",blob=null,ownerId="local-owner"}={}) {
  const edit=item?.edit||EMPTY_EDIT();
  const isVideo=String(item?.type||"").startsWith("video/");
  const angle=((Number(edit.rotate)||0)%360+360)%360;
  const matrix=matrixFor(edit);
  if(isVideo) {
    const supported=typeof CSS!=="undefined"&&CSS.supports?.("filter","url(#nodemia-studio-filter)");
    return {kind:"video",supported,matrix,style:{transform:"rotate("+angle+"deg) scaleX("+(edit.flipX?-1:1)+")",filter:supported?"url(#nodemia-studio-filter)":"none"}};
  }
  const source=blob||item?.url||item?.thumb;
  if(!source)throw new Error("The original image is unavailable.");
  if(mode==="preview"){
    const ownsUrl=source instanceof Blob;
    const url=ownsUrl?URL.createObjectURL(source):String(source);
    const crop=edit.crop||{};
    const edited=!isUnmodifiedImageEdit(edit);
    return {
      kind:"image",
      url,
      width:Number(item?.width)||0,
      height:Number(item?.height)||0,
      matrix,
      ownsUrl,
      original:true,
      aspectRatio:ratioForPreview(crop.ratio),
      style:edited?{
        transform:"rotate("+angle+"deg) scaleX("+(edit.flipX?-1:1)+")",
        filter:"url(#nodemia-studio-filter)",
        objectFit:crop.ratio&&crop.ratio!=="original"?"cover":"contain"
      }:{objectFit:"contain"}
    };
  }

  const objectUrl=source instanceof Blob?URL.createObjectURL(source):"";
  const overlays=[];
  try {
    const image=await new Promise((resolve,reject)=>{
      const node=new Image();
      node.onload=()=>resolve(node);
      node.onerror=()=>reject(new Error("The original image could not be opened for final export."));
      if(typeof source==="string")node.crossOrigin="anonymous";
      node.src=objectUrl||source;
    });
    const sw=image.naturalWidth||image.width,sh=image.naturalHeight||image.height;
    const crop=edit.crop||{};
    const sx=Math.round(Math.max(0,Math.min(.999,Number(crop.x)||0))*sw);
    const sy=Math.round(Math.max(0,Math.min(.999,Number(crop.y)||0))*sh);
    const cw=Math.max(1,Math.round(Math.max(.001,Math.min(1-sx/sw,Number(crop.w)||1))*sw));
    const ch=Math.max(1,Math.round(Math.max(.001,Math.min(1-sy/sh,Number(crop.h)||1))*sh));
    const scale=Math.min(1,2048/Math.max(cw,ch));
    const rotated=angle%180!==0;
    const width=Math.max(1,Math.round((rotated?ch:cw)*scale));
    const height=Math.max(1,Math.round((rotated?cw:ch)*scale));
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext("2d",{willReadFrequently:true});
    if(!context)throw new Error("Canvas image editing is unavailable.");
    context.translate(width/2,height/2);
    context.rotate(angle*Math.PI/180);
    context.scale(edit.flipX?-scale:scale,scale);
    context.drawImage(image,sx,sy,cw,ch,-cw/2,-ch/2,cw,ch);
    const imageData=context.getImageData(0,0,width,height),data=imageData.data;
    const vignette=Number(edit.adjust?.vignette||0)/100;
    for(let p=0;p<data.length;p+=4){
      const r=data[p],g=data[p+1],b=data[p+2],a=data[p+3];
      const out=[
        matrix[0]*r+matrix[1]*g+matrix[2]*b+matrix[3]*a+matrix[4],
        matrix[5]*r+matrix[6]*g+matrix[7]*b+matrix[8]*a+matrix[9],
        matrix[10]*r+matrix[11]*g+matrix[12]*b+matrix[13]*a+matrix[14],
        matrix[15]*r+matrix[16]*g+matrix[17]*b+matrix[18]*a+matrix[19]
      ];
      let shade=1;
      if(vignette>0){
        const x=((p/4)%width)/Math.max(1,width-1)-.5;
        const y=Math.floor(p/4/width)/Math.max(1,height-1)-.5;
        shade=Math.max(.35,1-(x*x+y*y)*4*vignette*.7);
      }
      data[p]=clamp(out[0]*shade);
      data[p+1]=clamp(out[1]*shade);
      data[p+2]=clamp(out[2]*shade);
      data[p+3]=clamp(out[3]);
    }
    context.putImageData(imageData,0,0);
    context.setTransform(1,0,0,1,0,0);

    for(const overlay of Array.isArray(edit.overlays)?edit.overlays:[]){
      const overlayBlob=await getCreateDraftBlob(ownerId,overlay.mediaId);
      if(!overlayBlob)throw new Error("An image overlay is no longer available. Add it again before publishing.");
      const decoded=await decodeOverlayBlob(overlayBlob);
      overlays.push(decoded);
      const overlayWidth=Math.max(1,Math.round(width*.32*(Number(overlay.scale)||1)));
      const ratio=(decoded.image.naturalHeight||decoded.image.height||1)/(decoded.image.naturalWidth||decoded.image.width||1);
      const overlayHeight=Math.max(1,Math.round(overlayWidth*ratio));
      context.save();
      context.globalAlpha=Math.max(0,Math.min(1,Number(overlay.opacity??100)/100));
      context.translate(width*(Number(overlay.x??50)/100),height*(Number(overlay.y??50)/100));
      context.rotate((Number(overlay.rot)||0)*Math.PI/180);
      context.drawImage(decoded.image,-overlayWidth/2,-overlayHeight/2,overlayWidth,overlayHeight);
      context.restore();
    }

    const textScale=Math.max(.1,width/360);
    for(const layer of Array.isArray(edit.texts)?edit.texts:[]){
      drawTextLayer(context,layer,width,height,textScale);
    }

    const output=await new Promise((resolve,reject)=>
      canvas.toBlob(value=>value?resolve(value):reject(new Error("Edited image export failed.")),"image/webp",0.84)
    );
    return {kind:"image",blob:output,url:URL.createObjectURL(output),width,height,matrix,ownsUrl:true,original:false};
  } finally {
    for(const overlay of overlays)overlay.release?.();
    if(objectUrl)URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareEditedImageForUpload(file,edit={},ownerId="local-owner") {
  if(!(file instanceof Blob))throw new Error("The original photo is unavailable.");
  if(["image/gif","image/svg+xml"].includes(String(file.type||"").toLowerCase())&&isUnmodifiedImageEdit(edit)){
    return {blob:file,width:0,height:0,wasCompressed:false};
  }
  try{
    const result=await renderEdited(
      {type:file.type||"image/jpeg",name:file.name||"photo",edit},
      {mode:"export",blob:file,ownerId}
    );
    try{
      let output=result.blob||file;
      if(isUnmodifiedImageEdit(edit)&&output.size>=file.size)output=file;
      return {
        blob:output,
        width:Number(result.width)||0,
        height:Number(result.height)||0,
        wasCompressed:output!==file
      };
    }finally{
      if(result.ownsUrl&&result.url)URL.revokeObjectURL(result.url);
    }
  }catch(error){
    if(isUnmodifiedImageEdit(edit))return {blob:file,width:0,height:0,wasCompressed:false};
    throw error;
  }
}


function AudioPicker({visible,tracks=[],originalTracks=[],initialTrack=null,trimOnly=false,mediaDuration=90,onUploadAudio,onReportAudio,onDone,onCancel,ownerId="local-owner"}){
  const [tab,setTab]=useState("For you"),[query,setQuery]=useState(""),[generated,setGenerated]=useState([]),[generating,setGenerating]=useState(false);
  const [uploading,setUploading]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState(""),[rightsAccepted,setRightsAccepted]=useState(false);
  const [savedIds,setSavedIds]=useState(()=>{try{return JSON.parse(window.localStorage.getItem("nodemia.audio.saved."+ownerId)||"[]");}catch{return [];}});
  const [selectedTrack,setSelectedTrack]=useState(initialTrack||null),[trimOpen,setTrimOpen]=useState(!!trimOnly);
  const [clipSec,setClipSec]=useState(Math.min(30,Number(initialTrack?.clipSec||initialTrack?.durationSec)||30)),[startSec,setStartSec]=useState(Number(initialTrack?.startSec)||0);
  const [peaks,setPeaks]=useState([]),[playing,setPlaying]=useState(false),[volumeAdded,setVolumeAdded]=useState(Number(initialTrack?.volumeAdded??100)),[volumeOriginal,setVolumeOriginal]=useState(Number(initialTrack?.volumeOriginal??100));
  const fileRef=useRef(null),previewRef=useRef(null),previewTimer=useRef(null),waveRef=useRef(null),waveDragging=useRef(false),generatedRef=useRef(false);
  const maxDuration=Math.max(.5,Math.min(90,Number(mediaDuration)||90,Number(selectedTrack?.durationSec)||90));
  const time=value=>{const n=Math.max(0,Math.floor(Number(value)||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
  const stopPreview=()=>{window.clearTimeout(previewTimer.current);if(previewRef.current){previewRef.current.pause();previewRef.current.removeAttribute("src");previewRef.current.load();previewRef.current=null;}setPlaying(false);};
  useEffect(()=>{const stopWhenHidden=()=>{if(document.hidden)stopPreview();};document.addEventListener("visibilitychange",stopWhenHidden);if(!visible){stopPreview();}else if(initialTrack){setSelectedTrack(initialTrack);setStartSec(Number(initialTrack.startSec)||0);setClipSec(Number(initialTrack.clipSec)||Math.min(30,Number(initialTrack.durationSec)||30));setVolumeAdded(Number(initialTrack.volumeAdded??100));setVolumeOriginal(Number(initialTrack.volumeOriginal??100));setTrimOpen(!!trimOnly);}return()=>{document.removeEventListener("visibilitychange",stopWhenHidden);stopPreview();};},[visible,initialTrack?.id,trimOnly]);
  useEffect(()=>{try{window.localStorage.setItem("nodemia.audio.saved."+ownerId,JSON.stringify(savedIds));}catch(error){}},[savedIds,ownerId]);
  useEffect(()=>{
    if(!visible||generatedRef.current)return;generatedRef.current=true;let cancelled=false;setGenerating(true);
    (async()=>{
      try{
        const specs=await synthesizeDemoTracks(),rows=[];
        for(const spec of specs){
          const known=tracks.find(track=>track.license==="demo"&&String(track.title||"").toLowerCase()===spec.title.toLowerCase());
          if(known){rows.push(known);continue;}
          if(!onUploadAudio)continue;
          const file=new File([spec.blob],spec.key+".wav",{type:"audio/wav"});
          const uploaded=await onUploadAudio(file,{license:"demo",title:spec.title,artist:spec.artist,onProgress:()=>{}});
          rows.push({...audioTrackFromMedia(uploaded),title:spec.title,artist:spec.artist,source:"demo",license:"demo",coverKey:spec.coverKey});
        }
        if(!cancelled)setGenerated(rows);
      }catch(error){if(!cancelled)setError(error?.message||"Demo tracks could not be prepared.");}
      finally{if(!cancelled)setGenerating(false);}
    })();
    return()=>{cancelled=true;};
  },[visible,ownerId]);
  useEffect(()=>{if(!selectedTrack){setPeaks([]);return;}let active=true;getAudioPeaks(selectedTrack).then(value=>{if(active)setPeaks(value);}).catch(()=>{if(active)setPeaks([]);});return()=>{active=false;};},[selectedTrack?.id,selectedTrack?.url]);
  const merged=[...tracks,...generated].filter((track,index,all)=>track?.id&&all.findIndex(row=>row.id===track.id)===index&&!track.takedown&&!track.audioTakedown);
  const sourceRows=tab==="Original audio"?originalTracks.filter(track=>["reuse","user-owned"].includes(track.license)&&!track.takedown&&!track.audioTakedown):tab==="Saved"?merged.filter(track=>savedIds.includes(track.id)):tab==="Trending"?merged.filter(track=>track.trending===true):merged;
  const rows=sourceRows.filter(track=>!query||[track.title,track.artist,track.source].join(" ").toLowerCase().includes(query.toLowerCase()));
  const bars=peaks.length?peaks:Array.from({length:48},(_,i)=>.18+((i*19)%62)/100);
  function playPreview(track,start=0,clip=10,timeout=10000){
    stopPreview();
    if(!track?.url){setError("This audio is not playable.");return;}
    const audio=new Audio(track.url);
    const declaredDuration=Math.max(.5,Number(track.durationSec)||Number(clip)||10);
    const begin=Math.max(0,Math.min(declaredDuration-.1,Number(start)||0));
    const requestedClip=Math.max(.5,Number(clip)||10);
    const end=Math.min(declaredDuration,begin+requestedClip);
    let started=false;
    audio.preload="metadata";audio.volume=.9;previewRef.current=audio;
    const loop=()=>{
      const actualEnd=Number.isFinite(audio.duration)&&audio.duration>0?Math.min(end,audio.duration):end;
      if(audio.currentTime>=actualEnd-.04)audio.currentTime=begin;
    };
    const startPlayback=()=>{
      if(started||previewRef.current!==audio)return;
      started=true;
      const actualEnd=Number.isFinite(audio.duration)&&audio.duration>0?Math.min(end,audio.duration):end;
      if(begin>=actualEnd-.05){setError("This audio clip is outside the track duration.");stopPreview();return;}
      audio.currentTime=begin;
      audio.play().then(()=>setPlaying(true)).catch(()=>setError("Your browser blocked audio playback."));
    };
    audio.addEventListener("loadedmetadata",startPlayback,{once:true});
    audio.addEventListener("timeupdate",loop);
    audio.addEventListener("error",()=>setError("This audio could not be played."));
    if(audio.readyState>=1)startPlayback();
    if(timeout>0)previewTimer.current=window.setTimeout(stopPreview,timeout);
  }
  function selectTrack(track){
    if(track.takedown||track.audioTakedown||!["demo","user-owned","licensed","royalty-free","reuse"].includes(track.license)){setError("This audio is unavailable for reuse.");return;}
    setSelectedTrack(track);setStartSec(0);setClipSec(Math.min(30,Number(track.durationSec)||30,90,Number(mediaDuration)||90));setTrimOpen(true);setError("");playPreview(track,0,10,10000);
  }
  function beginWaveDrag(event){const rect=waveRef.current?.getBoundingClientRect();if(!rect||!selectedTrack)return;waveDragging.current={x:event.clientX,start:startSec,width:Math.max(1,rect.width)};event.currentTarget.setPointerCapture?.(event.pointerId);}
  function moveWaveDrag(event){const origin=waveDragging.current;if(!origin||!selectedTrack)return;const span=Math.max(0,maxDuration-clipSec),delta=(origin.x-event.clientX)/origin.width*span;setStartSec(Math.max(0,Math.min(span,origin.start+delta)));}
  function cycleClip(){const nexts=[15,30,60,90].map(n=>Math.min(n,maxDuration)).filter((n,i,a)=>n>0&&a.indexOf(n)===i),next=nexts.find(n=>n>clipSec+.01)||nexts[0]||maxDuration;setClipSec(next);setStartSec(value=>Math.min(value,Math.max(0,maxDuration-next)));}
  async function uploadDeviceFile(file){
    if(!file)return;if(!rightsAccepted){setError("Confirm that you have the right to use this audio.");return;}if(!onUploadAudio){setError("Audio upload is unavailable.");return;}
    setUploading(true);setProgress(0);setError("");
    try{const uploaded=await onUploadAudio(file,{license:"user-owned",title:file.name.replace(/\.[^.]+$/,""),artist:"Original audio",onProgress:setProgress});const track={...audioTrackFromMedia(uploaded),source:"upload",license:"user-owned"};setGenerated(rows=>[track,...rows.filter(item=>item.id!==track.id)]);setRightsAccepted(false);selectTrack(track);}
    catch(error){setError(error?.message||"Audio upload failed.");}finally{setUploading(false);setProgress(0);}
  }
  async function report(track){
    if(!onReportAudio||!track?.id)return;
    stopPreview();
    try{
      await onReportAudio(track.mediaRef||track.id);
      setGenerated(rows=>rows.filter(item=>item.id!==track.id));
      if(String(selectedTrack?.id)===String(track.id)){setSelectedTrack(null);setTrimOpen(false);}
      setError("Audio reported and muted.");
    }catch(error){setError(error?.message||"Audio report failed.");}
  }
  function done(){if(!selectedTrack)return;stopPreview();onDone({id:selectedTrack.id,title:selectedTrack.title,artist:selectedTrack.artist,source:selectedTrack.source||"library",coverKey:selectedTrack.coverKey||"waveform:audio",startSec,clipSec:Math.min(clipSec,maxDuration),volumeAdded,volumeOriginal,license:selectedTrack.license,mediaRef:selectedTrack.mediaRef||selectedTrack.id,url:selectedTrack.url,durationSec:Number(selectedTrack.durationSec)||0});}
  return <div className="nd-audio-sheet" role="dialog" aria-modal="true" aria-label="Choose audio">
    <div className="nd-audio-sheet-handle" aria-hidden="true"/>
    <header className="nd-audio-sheet-header"><button type="button" aria-label="Close audio picker" onClick={()=>{stopPreview();onCancel();}}><Icon name="close" size={22}/></button><strong>Audio</strong><span/></header>
    {trimOpen&&selectedTrack?<section className="nd-audio-trim-panel">
      <div className="nd-audio-trim-cover"><Icon name="audio-lines" size={25}/></div><strong>{selectedTrack.title}</strong><small>{selectedTrack.artist} · {time(selectedTrack.durationSec)}</small>
      <div className="nd-audio-trim-controls"><button type="button" className="nd-audio-length" aria-label={"Clip length "+time(clipSec)+", change clip length"} onClick={cycleClip}>{Math.round(clipSec)}</button><div className="nd-audio-playhead" aria-hidden="true"><i style={{left:(Math.max(0,Math.min(1,startSec/Math.max(.1,maxDuration-clipSec)))*100)+"%"}}/></div><button type="button" className="nd-audio-play" aria-label={playing?"Stop audio preview":"Play audio clip"} onClick={()=>playing?stopPreview():playPreview(selectedTrack,startSec,clipSec,0)}><Icon name={playing?"pause":"play"} size={20}/></button></div>
      <div className="nd-audio-wave-wrap" ref={waveRef} onPointerDown={beginWaveDrag} onPointerMove={moveWaveDrag} onPointerUp={()=>{waveDragging.current=null;}} onPointerCancel={()=>{waveDragging.current=null;}}>
        <div className="nd-audio-wave-bars">{bars.map((height,index)=><i key={index} style={{height:(Math.max(.08,Math.min(1,height))*40)+"px"}}/>)}</div>
        <div className="nd-audio-wave-window" style={{width:Math.max(18,Math.min(100,clipSec/Math.max(.1,Number(selectedTrack.durationSec)||clipSec)*100))+"%"}}/>
        <input type="range" aria-label="Audio clip start" min="0" max={Math.max(0,maxDuration-clipSec)} step=".1" value={Math.min(startSec,Math.max(0,maxDuration-clipSec))} onChange={event=>setStartSec(Number(event.target.value))}/>
      </div>
      <div className="nd-audio-time-range"><span>{time(startSec)}</span><span>{time(startSec+clipSec)}</span></div>
      <div className="nd-audio-volume-controls"><label>Original sound <input type="range" min="0" max="100" value={volumeOriginal} onChange={event=>setVolumeOriginal(Number(event.target.value))}/></label><label>Added audio <input type="range" min="0" max="100" value={volumeAdded} onChange={event=>setVolumeAdded(Number(event.target.value))}/></label></div>
      <footer className="nd-audio-trim-footer"><button type="button" onClick={()=>{stopPreview();onCancel();}}>Cancel</button><strong>Audio</strong><button type="button" className="nd-studio-primary" onClick={done}>Done</button></footer>
      {selectedTrack.source==="original"?<button type="button" className="nd-audio-report-selected" onClick={()=>void report(selectedTrack)}>Report audio</button>:null}
    </section>:<>
      <label className="nd-audio-search"><Icon name="search" size={18}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search…"/></label>
      <div className="nd-audio-source-chips">{["For you","Trending","Saved","Original audio"].map(value=><button type="button" key={value} className={tab===value?"is-active":""} aria-pressed={tab===value} onClick={()=>{stopPreview();setTab(value);}}>{value}</button>)}</div>
      <div className="nd-audio-track-list">{rows.map(track=><div className="nd-audio-track-row" key={track.id}>
        <button type="button" className="nd-audio-track-select" onClick={()=>selectTrack(track)}><span className="nd-audio-track-cover"><Icon name="audio-lines" size={21}/></span><span><strong>{track.title}</strong><small>{track.artist} · {time(track.durationSec)}</small></span></button>
        <button type="button" className="nd-audio-save-track" aria-label={savedIds.includes(track.id)?"Remove from saved audio":"Save audio"} aria-pressed={savedIds.includes(track.id)} onClick={()=>setSavedIds(current=>current.includes(track.id)?current.filter(id=>id!==track.id):[...current,track.id])}><Icon name="bookmark" size={19}/></button>
        <button type="button" className="nd-audio-report-track" aria-label={"Report audio "+track.title} onClick={()=>void report(track)}><Icon name="flag" size={17}/></button>
      </div>)}{!rows.length?<p className="nd-audio-empty">{generating?"Preparing demo audio…":tab==="Original audio"?"No reusable original audio is available.":tab==="Trending"?"No trending audio is available yet.":"No audio matches this search."}</p>:null}</div>
      <div className="nd-audio-upload"><input ref={fileRef} hidden type="file" accept=".mp3,.m4a,.wav,.ogg,audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/ogg" onChange={event=>{const file=event.target.files?.[0];event.target.value="";void uploadDeviceFile(file);}}/><label><input type="checkbox" checked={rightsAccepted} onChange={event=>setRightsAccepted(event.target.checked)}/> I have the right to use this audio.</label><button type="button" disabled={!rightsAccepted||uploading} onClick={()=>fileRef.current?.click()}>{uploading?"Uploading "+progress+"%":"Upload audio from device"}</button></div>
    </>}
    {error?<p className="nd-audio-error" role="status">{error}</p>:null}
    {uploading?<p className="nd-audio-loading" role="status">Uploading audio: {progress}%</p>:null}
  </div>;
}
export default function CreateStudioSteps({
  step="select",draft,onDraftChange,selectedMedia=[],onSelectedChange,mediaItems=[],onImportFiles,
  mediaFileErrors=[],onSaveDraft,onClose,onBack,onNext,onFormatChange=()=>{},
  mediaAlbum="Recents",setMediaAlbum=()=>{},multiSelect=false,setMultiSelect=()=>{},
  ownerId="local-owner",flags={audio:false},onUploadAudio,onReportAudio,audioSources=[]
}) {
  const [focusedId,setFocusedId]=useState(selectedMedia[0]||"");
  const [tool,setTool]=useState("");
  const [toolOriginal,setToolOriginal]=useState(null);
  const [preview,setPreview]=useState(null);
  const [previewError,setPreviewError]=useState("");
  const [validation,setValidation]=useState("");
  const [history,setHistory]=useState({});
  const [held,setHeld]=useState(false);
  const [audioOpen,setAudioOpen]=useState(false);
  const [audioMode,setAudioMode]=useState("change");
  const [audioMenuOpen,setAudioMenuOpen]=useState(false);
  const [audioVolumeOpen,setAudioVolumeOpen]=useState(false);
  const [volumeAdded,setVolumeAdded]=useState(Number(draft?.audio?.volumeAdded??100));
  const [volumeOriginal,setVolumeOriginal]=useState(Number(draft?.audio?.volumeOriginal??100));
  const fileInput=useRef(null);
  const cameraInput=useRef(null);
  const overlayInput=useRef(null);
  const active=mediaItems.find(item=>item.id===focusedId)||mediaItems.find(item=>selectedMedia.includes(item.id))||null;
  const selected=useMemo(()=>selectedMedia.map(id=>mediaItems.find(item=>item.id===id)).filter(Boolean),[selectedMedia,mediaItems]);
  const itemDraft=draft?.items?.find(item=>String(item.id)===String(active?.id)||String(item.mediaRef)===String(active?.id));
  const edit=itemDraft?.edit||EMPTY_EDIT();
  const audioTracks=useMemo(()=>mediaItems.filter(item=>item.kind==="audio"&&!item.audioTakedown).map(audioTrackFromMedia),[mediaItems]);
  const isVideo=String(active?.type||"").startsWith("video/");
  const matrix=matrixFor(edit);

  useEffect(()=>{if(!selectedMedia.includes(focusedId))setFocusedId(selectedMedia[0]||"");},[selectedMedia,focusedId]);
  useEffect(()=>{
    if(step!=="format"||draft?.preselectedFormat||draft?.formatSelected||selected.length!==1)return;
    const item=selected[0];
    if(String(item.type||"").startsWith("video/")&&Number(item.height)>Number(item.width)&&Number(item.duration||item.durationSec)<=LIMITS.videoDurationSeconds){
      onFormatChange("reel");
      onDraftChange(current=>({...current,format:"reel",updatedAt:Date.now()}));
    }
  },[step,selected.length,selected[0]?.id,draft?.preselectedFormat,draft?.formatSelected]);
  useEffect(()=>{
    let cancelled=false,outputUrl="";
    setPreview(null);setPreviewError("");
    if(!active)return()=>{cancelled=true;};
    (async()=>{
      try{
        const blob=await getCreateDraftBlob(ownerId,itemDraft?.mediaRef||active.id).catch(()=>null);
        const result=await renderEdited({...active,edit},{mode:"preview",blob,ownerId});
        if(cancelled){if(result.ownsUrl&&result.url)URL.revokeObjectURL(result.url);return;}
        outputUrl=result.ownsUrl?(result.url||""):"";setPreview(result);
      }catch(error){if(!cancelled)setPreviewError(error?.message||"Preview unavailable.");}
    })();
    return()=>{cancelled=true;if(outputUrl)URL.revokeObjectURL(outputUrl);};
  },[active?.id,active?.url,JSON.stringify(edit),ownerId]);

  function setDraft(update){onDraftChange(current=>({...((typeof update==="function")?update(current):update),updatedAt:Date.now()}));}
  function syncItems(ids){
    setDraft(current=>{
      const old=new Map();
      (current.items||[]).forEach(item=>{old.set(String(item.id),item);old.set(String(item.mediaRef||item.id),item);});
      const items=ids.map(id=>{
        const previous=old.get(String(id));if(previous)return previous;
        const media=mediaItems.find(item=>item.id===id);
        return media?{id:media.id,mediaRef:media.mediaId||media.id,kind:media.kind||(String(media.type||"").startsWith("video/")?"video":"image"),width:media.width||0,height:media.height||0,durationSec:media.duration||0,edit:EMPTY_EDIT()}:null;
      }).filter(Boolean);
      return {...current,items};
    });
  }
  function chooseMedia(id){
    const next=multiSelect?(selectedMedia.includes(id)?selectedMedia.filter(value=>value!==id):selectedMedia.length<LIMITS.itemsPerPost?[...selectedMedia,id]:selectedMedia):[id];
    onSelectedChange(next);setFocusedId(id);syncItems(next);setValidation("");
  }
  function snapshot(){
    if(!active)return;
    setHistory(current=>{const row=current[active.id]||{past:[],future:[]};return {...current,[active.id]:{past:[...row.past,JSON.parse(JSON.stringify(edit))].slice(-30),future:[]}};});
  }
  function updateEdit(updater,record=true){
    if(!active)return;
    if(record)snapshot();
    setDraft(current=>({...current,items:(current.items||[]).map(item=>(String(item.id)===String(active.id)||String(item.mediaRef)===String(active.id))?{...item,edit:typeof updater==="function"?updater(JSON.parse(JSON.stringify(item.edit||EMPTY_EDIT()))):updater}:item)}));
  }
  function undo(){
    const row=history[active?.id]||{past:[],future:[]};if(!row.past.length)return;
    const prior=row.past[row.past.length-1];
    setHistory(current=>({...current,[active.id]:{past:row.past.slice(0,-1),future:[edit,...row.future].slice(0,30)}}));
    setDraft(current=>({...current,items:current.items.map(item=>(String(item.id)===String(active.id)||String(item.mediaRef)===String(active.id))?{...item,edit:prior}:item)}));
  }
  function redo(){
    const row=history[active?.id]||{past:[],future:[]};if(!row.future.length)return;
    const next=row.future[0];
    setHistory(current=>({...current,[active.id]:{past:[...row.past,edit].slice(-30),future:row.future.slice(1)}}));
    setDraft(current=>({...current,items:current.items.map(item=>(String(item.id)===String(active.id)||String(item.mediaRef)===String(active.id))?{...item,edit:next}:item)}));
  }
  function changeEdit(updater){updateEdit(updater,true);}
  function changeFormat(format){
    onFormatChange(format);
    setDraft(current=>({...current,format,formatSelected:true,items:(current.items||[]).map(item=>({...item,edit:{...(item.edit||EMPTY_EDIT()),crop:{...(item.edit?.crop||EMPTY_EDIT().crop),ratio:format==="post"?"original":"9:16"}}}))}));
    setValidation("");
  }
  function nextStep(target){setDraft(current=>({...current,step:target}));onNext(target);}
  function nextFormat(){
    if(!selected.length){setValidation("Choose at least one photo or video.");return;}
    if(draft.format==="reel"&&(selected.length!==1||!String(selected[0].type||"").startsWith("video/"))){setValidation("Reels need one video");return;}
    if(selected.length>LIMITS.itemsPerPost||selected.some(item=>Number(item.duration||item.durationSec)>LIMITS.videoDurationSeconds)){setValidation("Choose up to 10 items. Videos must be 90 seconds or shorter.");return;}
    setValidation("");nextStep("edit");
  }
  function useFirstVideo(){
    const video=selected.find(item=>String(item.type||"").startsWith("video/"));if(!video)return;
    onSelectedChange([video.id]);setFocusedId(video.id);syncItems([video.id]);changeFormat("reel");
  }
  function addText(){
    if(edit.texts.length>=10){setValidation("You can add up to 10 text layers.");return;}
    changeEdit(current=>({...current,texts:[...current.texts,{id:newId(),text:"Add your text",font:"inter",size:32,color:"var(--studio-text)",align:"center",style:"plain",x:50,y:50,rot:0,scale:1}]}));
  }
  function changeText(id,key,value){changeEdit(current=>({...current,texts:current.texts.map(layer=>layer.id===id?{...layer,[key]:value}:layer)}));}
  async function addOverlay(file){
    if(!file)return;
    if(!file.type.startsWith("image/")||file.size>LIMITS.imageBytes){setValidation("Use a supported image up to 25 MB.");return;}
    if(edit.overlays.length>=3){setValidation("You can add up to 3 overlays.");return;}
    const mediaId=newId();
    try{await saveCreateDraftBlob(ownerId,mediaId,file);changeEdit(current=>({...current,overlays:[...current.overlays,{id:newId(),mediaId,x:50,y:50,rot:0,scale:1,opacity:100}]}));}
    catch(error){setValidation(error?.message||"Overlay upload failed.");}
  }
  function cancelTool(){
    if(active&&toolOriginal)setDraft(current=>({...current,items:current.items.map(item=>(String(item.id)===String(active.id)||String(item.mediaRef)===String(active.id))?{...item,edit:toolOriginal}:item)}));
    setTool("");setToolOriginal(null);
  }
  function openTool(id){
    if(id==="audio"&&flags.audio){setAudioMode("change");setAudioOpen(true);setTool("");return;}
    if(tool===id){setTool("");return;}
    setToolOriginal(JSON.parse(JSON.stringify(edit)));setTool(id);
  }
  function saveSelectedAudio(audio){
    const nextAdded=Math.max(0,Math.min(100,Number(audio?.volumeAdded??100)));
    const nextOriginal=Math.max(0,Math.min(100,Number(audio?.volumeOriginal??100)));
    setVolumeAdded(nextAdded);
    setVolumeOriginal(nextOriginal);
    setDraft(current=>({...current,audio:{...audio,volumeAdded:nextAdded,volumeOriginal:nextOriginal}}));
    setAudioOpen(false);setAudioMenuOpen(false);setTool("");
  }
  const format=draft?.format||"post";
  const helper=format==="reel"?"One vertical video, up to 1:30.":format==="story"?"Disappears after 24 hours.":"Appears on your profile and in feeds. Up to 10 photos or videos.";
  const supportsVideoMatrix=typeof CSS!=="undefined"&&CSS.supports?.("filter","url(#nodemia-studio-filter)");

  return <div className={"nd-create-flow"+(step==="edit"?" nd-create-flow--edit":"")+(draft?.dialogMode?" nd-create-flow--dialog":"")}>
    <header className="nd-studio-header">
      <button type="button" aria-label={step==="select"?"Close create flow":"Go back"} onClick={()=>step==="select"?onClose():onBack(step==="edit"?"format":"select")}><Icon name={step==="select"?"close":"back"} size={22}/></button>
      <>{step==="edit"&&flags.audio?<div className="nd-studio-audio-header"><button type="button" className="nd-studio-audio-pill" aria-label={draft?.audio?"Audio options":"Add audio"} onClick={()=>draft?.audio?setAudioMenuOpen(value=>!value):(setAudioMode("change"),setAudioOpen(true))}><span>{draft?.audio?.title||"Add audio"}</span><Icon name={draft?.audio?"x":"plus"} size={22}/></button>{(audioTracks.length||audioSources.length)?<small>Suggested audio</small>:null}{audioMenuOpen&&draft?.audio?<div className="nd-audio-action-menu"><button type="button" onClick={()=>{setAudioMode("change");setAudioOpen(true);setAudioMenuOpen(false);}}>Change</button><button type="button" onClick={()=>{setAudioMode("trim");setAudioOpen(true);setAudioMenuOpen(false);}}>Trim</button><button type="button" onClick={()=>{setAudioVolumeOpen(value=>!value);setAudioMenuOpen(false);}}>Volume</button><button type="button" onClick={()=>{setDraft(current=>({...current,audio:null}));setAudioMenuOpen(false);}}>Remove</button></div>:null}</div>:<strong>{step==="select"?"Create":step==="format"?"Choose type":"Edit"}</strong>}</>
      <div className="nd-studio-header-actions">
        <button type="button" aria-label="Save draft" className="nd-studio-save" onClick={onSaveDraft}><Icon name="more" size={20}/></button>
        {step==="select"?<button type="button" className="nd-studio-primary" disabled={!selected.length} onClick={()=>nextStep("format")}>Next ({selected.length})</button>:
         step==="format"?<button type="button" className="nd-studio-primary" disabled={!selected.length} onClick={nextFormat}>Next</button>:null}
      </div>
    </header>

    {step==="select"?<>
      <div className="nd-studio-album-bar"><button type="button" onClick={()=>setMediaAlbum(mediaAlbum==="Recents"?"Photos":mediaAlbum==="Photos"?"Videos":"Recents")}>{mediaAlbum}⌄</button><button type="button" aria-pressed={multiSelect} onClick={()=>setMultiSelect(!multiSelect)}>{multiSelect?"Done":"Select"}</button></div>
      <div className="nd-studio-grid">
        <button type="button" onClick={()=>cameraInput.current?.click()}><Icon name="camera" size={24}/><small>Camera</small></button>
        <button type="button" onClick={()=>fileInput.current?.click()}><Icon name="plus" size={24}/><small>Add photos and videos</small></button>
        {mediaItems.filter(item=>mediaAlbum==="Recents"||(mediaAlbum==="Photos"&&String(item.type||"").startsWith("image/"))||(mediaAlbum==="Videos"&&String(item.type||"").startsWith("video/"))).map(item=><button type="button" key={item.id} className={selectedMedia.includes(item.id)?"nd-create-selected-item is-selected":""} aria-pressed={selectedMedia.includes(item.id)} onClick={()=>chooseMedia(item.id)}><img src={item.thumb||item.url} alt={item.name||"Media item"}/>{item.duration>0?<small>{Math.floor(item.duration/60)}:{String(Math.floor(item.duration%60)).padStart(2,"0")}</small>:null}{selectedMedia.includes(item.id)?<b>{selectedMedia.indexOf(item.id)+1}</b>:null}</button>)}
      </div>
      <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value="";onImportFiles(files);}}/>
      <input ref={fileInput} id="nd-create-desktop-file" hidden type="file" accept="image/*,video/*" multiple onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value="";onImportFiles(files);}}/>
      <div className="nd-studio-select-footer"><button type="button" onClick={()=>fileInput.current?.click()}>Choose photos and videos</button><p className="nd-studio-desktop-drop">Drag photos and videos here, or choose files.</p><p>Original photos stay untouched while selecting and editing. Compression happens only after you publish.</p>{mediaFileErrors.map(row=><small key={row.id}>{row.name}: {row.message}</small>)}</div>
      <footer className="nd-create-dialog-footer nd-studio-step-footer"><button type="button" className="nd-studio-primary" disabled={!selected.length} onClick={()=>nextStep("format")}>Next</button></footer>
    </>:null}

    {step==="format"?<>
      <div className="nd-studio-format-content">
        {active?(String(active.type||"").startsWith("video/")?<video src={active.url} poster={active.thumb} muted playsInline/>:<img src={active.url||active.thumb} alt={active.name||"Selected media"}/>):<p>Choose media first.</p>}
        {selected.length>1?<div className="nd-studio-thumbnails">{selected.map(item=><button type="button" key={item.id} className={active?.id===item.id?"is-active":""} onClick={()=>setFocusedId(item.id)}><img src={item.thumb||item.url} alt={item.name||"Selected thumbnail"}/></button>)}</div>:null}
      </div>
      <div className="nd-studio-formats" role="group" aria-label="Choose post type">{["post","reel","story"].map(value=><button key={value} type="button" className={format===value?"is-active":""} aria-pressed={format===value} onClick={()=>changeFormat(value)}>{value[0].toUpperCase()+value.slice(1)}</button>)}</div>
      <p className="nd-studio-helper">{helper}</p>
      <footer className="nd-create-dialog-footer nd-studio-step-footer"><button type="button" className="nd-studio-primary" disabled={!selected.length} onClick={nextFormat}>Next</button></footer>
      {format==="reel"&&(selected.length!==1||!String(selected[0]?.type||"").startsWith("video/"))?<div className="nd-studio-validation" role="alert">Reels need one video <button type="button" disabled={!selected.some(item=>String(item.type||"").startsWith("video/"))} onClick={useFirstVideo}>Use first video</button></div>:null}
    </>:null}

    {step==="edit"?<>
      <div className="nd-studio-canvas-region">
        {active?<div className="nd-studio-canvas" style={{aspectRatio:preview?.aspectRatio||"auto"}} onPointerDown={()=>setHeld(true)} onPointerUp={()=>setHeld(false)} onPointerLeave={()=>setHeld(false)}>
          {isVideo?<video src={active.url} poster={active.thumb} muted playsInline style={preview?.style||{}}/>:<img src={held?(active.url||active.thumb):(preview?.url||active.url||active.thumb)} alt={active.name||"Media editor preview"} style={held?{}:(preview?.style||{})}/>}
          {(edit.texts||[]).map(layer=><div key={layer.id} className={"nd-studio-text nd-studio-text--"+layer.style} style={{left:layer.x+"%",top:layer.y+"%",fontSize:layer.size+"px",color:layer.color,textAlign:layer.align,fontWeight:layer.font==="inter-bold"?700:layer.font==="inter-extrabold"?800:400,fontFamily:layer.font==="mono"?"var(--font-mono, monospace)":"var(--font-ui)"}}>{layer.text}</div>)}
          <div className="nd-studio-canvas-controls"><button type="button" aria-label="Undo edit" disabled={!(history[active.id]?.past||[]).length} onClick={undo}><Icon name="undo" size={17}/></button><button type="button" aria-label="Redo edit" disabled={!(history[active.id]?.future||[]).length} onClick={redo}><Icon name="redo" size={17}/></button></div>
        </div>:<p>No media selected.</p>}
      </div>
      {previewError?<p className="nd-studio-validation" role="status">{previewError}</p>:null}
      {tool?<section className="nd-studio-tool-panel">
        <header><b>{tool[0].toUpperCase()+tool.slice(1)}</b><button type="button" onClick={cancelTool}>Cancel</button></header>
        {tool==="text"?<>
          <button type="button" onClick={addText} disabled={edit.texts.length>=10}>+ Add text</button>
          {edit.texts.map(layer=><div className="nd-studio-tool-fields" key={layer.id}><textarea aria-label="Text layer content" maxLength={500} value={layer.text} onChange={event=>changeText(layer.id,"text",event.target.value)}/><select aria-label="Font" value={layer.font} onChange={event=>changeText(layer.id,"font",event.target.value)}><option value="inter">Inter</option><option value="inter-bold">Inter bold</option><option value="inter-extrabold">Inter extra-bold</option><option value="mono">Mono</option></select><input aria-label="Text size" type="range" min="12" max="96" value={layer.size} onChange={event=>changeText(layer.id,"size",Number(event.target.value))}/><select aria-label="Alignment" value={layer.align} onChange={event=>changeText(layer.id,"align",event.target.value)}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select><select aria-label="Text style" value={layer.style} onChange={event=>changeText(layer.id,"style",event.target.value)}><option value="plain">Plain</option><option value="outline">Outline</option><option value="pill">Pill background</option></select><input aria-label="Custom text color" type="color" value={typeof window!=="undefined"?getComputedStyle(document.documentElement).getPropertyValue("--studio-text").trim():undefined} onChange={event=>changeText(layer.id,"color",event.target.value)}/><button type="button" onClick={()=>changeEdit(current=>({...current,texts:current.texts.filter(row=>row.id!==layer.id)}))}>Delete</button></div>)}
        </>:null}
        {tool==="overlay"?<><button type="button" onClick={()=>overlayInput.current?.click()} disabled={edit.overlays.length>=3}>Add image overlay</button><input ref={overlayInput} hidden type="file" accept="image/*" onChange={event=>{const file=event.target.files?.[0];event.target.value="";void addOverlay(file);}}/>{edit.overlays.map(item=><label key={item.id}>Opacity <input type="range" min="0" max="100" value={item.opacity} onChange={event=>changeEdit(current=>({...current,overlays:current.overlays.map(row=>row.id===item.id?{...row,opacity:Number(event.target.value)}:row)}))}/><button type="button" onClick={()=>changeEdit(current=>({...current,overlays:current.overlays.filter(row=>row.id!==item.id)}))}>Remove</button></label>)}</>:null}
        {tool==="filter"?isVideo&&!supportsVideoMatrix?<p>Video filters are not supported in this browser.</p>:<><div className="nd-studio-filter-grid">{FILTERS.map(name=><button type="button" key={name} className={edit.filter.id===name.toLowerCase()?"is-active":""} onClick={()=>changeEdit(current=>({...current,filter:{...current.filter,id:name.toLowerCase()}}))}>{name}</button>)}</div><label>Intensity <input type="range" min="0" max="100" value={edit.filter.amount} onChange={event=>changeEdit(current=>({...current,filter:{...current.filter,amount:Number(event.target.value)}}))}/></label><button type="button" onClick={()=>setDraft(current=>({...current,items:current.items.map(row=>({...row,edit:{...row.edit,filter:{...edit.filter}}}))}))}>Apply to all items</button></>:null}
        {tool==="edit"?<>{["brightness","contrast","saturation","warmth","fade","vignette"].map(key=><label className="nd-studio-slider" key={key}>{key[0].toUpperCase()+key.slice(1)} <input type="range" min="-100" max="100" disabled={isVideo&&!supportsVideoMatrix} value={edit.adjust[key]} onChange={event=>changeEdit(current=>({...current,adjust:{...current.adjust,[key]:Number(event.target.value)}}))}/><button type="button" onClick={()=>changeEdit(current=>({...current,adjust:{...current.adjust,[key]:0}}))}>Reset</button></label>)}<button type="button" onClick={()=>changeEdit(current=>({...current,rotate:(current.rotate+90)%360}))}>Rotate 90°</button><button type="button" onClick={()=>changeEdit(current=>({...current,flipX:!current.flipX}))}>Flip</button>{isVideo&&!supportsVideoMatrix?<p>Video adjustments disabled because this browser does not support the required filter.</p>:null}{isVideo?<label>Trim start <input type="number" min="0" max={active.duration||active.durationSec||90} value={edit.trim?.startSec||0} onChange={event=>changeEdit(current=>({...current,trim:{startSec:Math.max(0,Number(event.target.value)||0),endSec:current.trim?.endSec??(active.duration||active.durationSec||90)}}))}/></label>:null}</>:null}
        {tool==="ratio"?<div className="nd-studio-ratios">{RATIOS.map(value=><button type="button" key={value} className={edit.crop.ratio===value?"is-active":""} onClick={()=>changeEdit(current=>({...current,crop:{...current.crop,ratio:value}}))}>{value==="original"?"Original":value}</button>)}</div>:null}
        <button type="button" onClick={()=>{setTool("");setToolOriginal(null);}}>Done</button>
      </section>:null}
      <div className="nd-studio-tools">{(flags.audio?[["audio","Audio","music"],...TOOLS]:TOOLS).map(([id,label,icon])=><button type="button" key={id} className={tool===id?"is-active":""} onClick={()=>openTool(id)}><Icon name={icon} size={24}/><span>{label}</span></button>)}</div>
      <footer className="nd-studio-bottom nd-create-dialog-footer"><div className="nd-studio-strip">{selected.map((item,index)=><button type="button" key={item.id} className={active?.id===item.id?"is-active":""} draggable onDragStart={event=>event.dataTransfer.setData("text/plain",String(index))} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const from=Number(event.dataTransfer.getData("text/plain"));if(!Number.isInteger(from)||from===index)return;const next=[...selectedMedia];const value=next.splice(from,1)[0];next.splice(index,0,value);onSelectedChange(next);}} onClick={()=>setFocusedId(item.id)}><img src={item.thumb||item.url} alt={item.name||"Media item"}/><small>{index+1}</small></button>)}</div><button type="button" className="nd-studio-add-item" aria-label="Add media" disabled={selectedMedia.length>=LIMITS.itemsPerPost} onClick={()=>fileInput.current?.click()}>+</button><input ref={fileInput} id="nd-create-desktop-file" hidden type="file" accept="image/*,video/*" multiple onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value="";onImportFiles(files);}}/><button type="button" className="nd-studio-primary" disabled={!selected.length} onClick={()=>nextStep("details")}>Next</button></footer>
      {audioVolumeOpen&&draft?.audio?<section className="nd-studio-tool-panel nd-audio-volume-panel"><header><b>Audio volume</b><button type="button" onClick={()=>setAudioVolumeOpen(false)}>Done</button></header><label>Original sound <input type="range" min="0" max="100" value={volumeOriginal} onChange={event=>{const value=Number(event.target.value);setVolumeOriginal(value);setDraft(current=>({...current,audio:{...current.audio,volumeOriginal:value}}));}}/></label><label>Added audio <input type="range" min="0" max="100" value={volumeAdded} onChange={event=>{const value=Number(event.target.value);setVolumeAdded(value);setDraft(current=>({...current,audio:{...current.audio,volumeAdded:value}}));}}/></label></section>:null}
      <svg className="nd-studio-svg"><filter id="nodemia-studio-filter"><feColorMatrix type="matrix" values={matrix.join(" ")}/></filter></svg>
    </>:null}
    {audioOpen&&flags.audio?<AudioPicker visible tracks={[...audioTracks,...audioSources]} originalTracks={audioSources} initialTrack={audioMode==="trim"?draft?.audio:null} trimOnly={audioMode==="trim"} mediaDuration={isVideo?Number(active?.duration||active?.durationSec)||90:90} ownerId={ownerId} onUploadAudio={onUploadAudio} onReportAudio={onReportAudio} onCancel={()=>setAudioOpen(false)} onDone={saveSelectedAudio}/>:null}
    {validation?<p className="nd-studio-validation" role="alert">{validation}</p>:null}
  </div>;
}

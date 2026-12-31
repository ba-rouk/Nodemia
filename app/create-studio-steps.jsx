"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { icon as renderIcon } from "./icon-system";
import { getCreateDraftBlob, saveCreateDraftBlob } from "../lib/create-draft-store";
import { LIMITS } from "../lib/media/limits";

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

async function renderEdited(item,{mode="preview",blob=null}={}) {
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
  const objectUrl=source instanceof Blob?URL.createObjectURL(source):"";
  try {
    const image=await new Promise((resolve,reject)=>{const node=new Image();node.onload=()=>resolve(node);node.onerror=()=>reject(new Error("The image preview could not be rendered."));if(typeof source==="string")node.crossOrigin="anonymous";node.src=objectUrl||source;});
    const sw=image.naturalWidth||image.width,sh=image.naturalHeight||image.height;
    const crop=edit.crop||{};
    const sx=Math.round(Math.max(0,Math.min(.999,Number(crop.x)||0))*sw);
    const sy=Math.round(Math.max(0,Math.min(.999,Number(crop.y)||0))*sh);
    const cw=Math.max(1,Math.round(Math.max(.001,Math.min(1-sx/sw,Number(crop.w)||1))*sw));
    const ch=Math.max(1,Math.round(Math.max(.001,Math.min(1-sy/sh,Number(crop.h)||1))*sh));
    const scale=mode==="preview"?Math.min(1,1440/Math.max(cw,ch)):1;
    const rotated=angle%180!==0;
    const width=Math.max(1,Math.round((rotated?ch:cw)*scale));
    const height=Math.max(1,Math.round((rotated?cw:ch)*scale));
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    const context=canvas.getContext("2d",{willReadFrequently:true});
    if(!context)throw new Error("Canvas image editing is unavailable.");
    context.translate(width/2,height/2);context.rotate(angle*Math.PI/180);context.scale(edit.flipX?-scale:scale,scale);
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
      if(vignette>0){const x=((p/4)%width)/Math.max(1,width-1)-.5;const y=Math.floor(p/4/width)/Math.max(1,height-1)-.5;shade=Math.max(.35,1-(x*x+y*y)*4*vignette*.7);}
      data[p]=clamp(out[0]*shade);data[p+1]=clamp(out[1]*shade);data[p+2]=clamp(out[2]*shade);data[p+3]=clamp(out[3]);
    }
    context.putImageData(imageData,0,0);
    const output=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Edited image export failed.")),"image/webp",.92));
    return {kind:"image",blob:output,url:URL.createObjectURL(output),width,height,matrix};
  } finally { if(objectUrl)URL.revokeObjectURL(objectUrl); }
}

export default function CreateStudioSteps({
  step="select",draft,onDraftChange,selectedMedia=[],onSelectedChange,mediaItems=[],onImportFiles,
  mediaFileErrors=[],onSaveDraft,onClose,onBack,onNext,onFormatChange=()=>{},
  mediaAlbum="Recents",setMediaAlbum=()=>{},multiSelect=false,setMultiSelect=()=>{},
  ownerId="local-owner",flags={audio:false}
}) {
  const [focusedId,setFocusedId]=useState(selectedMedia[0]||"");
  const [tool,setTool]=useState("");
  const [toolOriginal,setToolOriginal]=useState(null);
  const [preview,setPreview]=useState(null);
  const [previewError,setPreviewError]=useState("");
  const [validation,setValidation]=useState("");
  const [history,setHistory]=useState({});
  const [held,setHeld]=useState(false);
  const fileInput=useRef(null);
  const cameraInput=useRef(null);
  const overlayInput=useRef(null);
  const active=mediaItems.find(item=>item.id===focusedId)||mediaItems.find(item=>selectedMedia.includes(item.id))||null;
  const selected=useMemo(()=>selectedMedia.map(id=>mediaItems.find(item=>item.id===id)).filter(Boolean),[selectedMedia,mediaItems]);
  const itemDraft=draft?.items?.find(item=>String(item.id)===String(active?.id)||String(item.mediaRef)===String(active?.id));
  const edit=itemDraft?.edit||EMPTY_EDIT();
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
        const result=await renderEdited({...active,edit},{mode:"preview",blob});
        if(cancelled){if(result.url)URL.revokeObjectURL(result.url);return;}
        outputUrl=result.url||"";setPreview(result);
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
    if(tool===id){setTool("");return;}
    setToolOriginal(JSON.parse(JSON.stringify(edit)));setTool(id);
  }
  const format=draft?.format||"post";
  const helper=format==="reel"?"One vertical video, up to 1:30.":format==="story"?"Disappears after 24 hours.":"Appears on your profile and in feeds. Up to 10 photos or videos.";
  const supportsVideoMatrix=typeof CSS!=="undefined"&&CSS.supports?.("filter","url(#nodemia-studio-filter)");

  return <div className={"nd-create-flow"+(step==="edit"?" nd-create-flow--edit":"")+(draft?.dialogMode?" nd-create-flow--dialog":"")}>
    <header className="nd-studio-header">
      <button type="button" aria-label={step==="select"?"Close create flow":"Go back"} onClick={()=>step==="select"?onClose():onBack(step==="edit"?"format":"select")}><Icon name={step==="select"?"close":"back"} size={22}/></button>
      <strong>{step==="select"?"Create":step==="format"?"Choose type":"Edit"}</strong>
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
      <div className="nd-studio-select-footer"><button type="button" onClick={()=>fileInput.current?.click()}>Choose photos and videos</button><p className="nd-studio-desktop-drop">Drag photos and videos here, or choose files.</p><p>Re-encoding images removes EXIF metadata, including GPS location.</p>{mediaFileErrors.map(row=><small key={row.id}>{row.name}: {row.message}</small>)}</div>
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
        {active?<div className="nd-studio-canvas" onPointerDown={()=>setHeld(true)} onPointerUp={()=>setHeld(false)} onPointerLeave={()=>setHeld(false)}>
          {isVideo?<video src={active.url} poster={active.thumb} muted playsInline style={preview?.style||{}}/>:<img src={held?(active.url||active.thumb):(preview?.url||active.url||active.thumb)} alt={active.name||"Media editor preview"}/>}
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
      <svg className="nd-studio-svg"><filter id="nodemia-studio-filter"><feColorMatrix type="matrix" values={matrix.join(" ")}/></filter></svg>
    </>:null}
    {validation?<p className="nd-studio-validation" role="alert">{validation}</p>:null}
  </div>;
}

let node=null,key="",syncTimer=null,cleanup=null,video=null;
const candidates=new Map();let winnerKey="";
function audioNode(){if(typeof Audio==="undefined")return null;if(!node){node=new Audio();node.preload="auto";node.addEventListener("ended",()=>{if(node?.duration){node.currentTime=Number(node.dataset.start)||0;node.play().catch(()=>{});}});document.addEventListener("visibilitychange",()=>{if(document.hidden)node?.pause();});}return node;}
function normalize(track){
 let locallyReported=false;
 try{locallyReported=JSON.parse(localStorage.getItem("nodemia.audio.takedown")||"[]").includes(String(track?.id||track?.mediaRef||""));}catch(error){}
 if(!track||locallyReported||track.takedown||track.audioTakedown||!track.url||(!/^https:\/\//i.test(track.url)&&!/^(?:blob:)/i.test(track.url))||!["demo","user-owned","licensed","royalty-free","reuse"].includes(track.license))return null;
 const sourceDuration=Math.max(.5,Number(track.durationSec)||Number(track.clipSec)||15);
 const start=Math.max(0,Math.min(sourceDuration-.5,Number(track.startSec)||0));
 const duration=Math.max(.5,Math.min(Number(track.clipSec)||sourceDuration,sourceDuration-start));
 return {key:String(track.id||track.mediaRef||track.url),url:track.url,start,end:start+duration,duration,volume:Math.max(0,Math.min(1,Number(track.volumeAdded??100)/100))};
}
function prepare(track,muted){const audio=audioNode(),t=normalize(track);if(!audio||!t)return null;if(key!==t.key||audio.src!==t.url){audio.pause();audio.src=t.url;audio.dataset.start=String(t.start);audio.currentTime=t.start;key=t.key;}audio.volume=t.volume;audio.muted=!!muted;return {audio,t};}
export function stopSharedAudio(){if(syncTimer)clearInterval(syncTimer);syncTimer=null;if(cleanup)cleanup();cleanup=null;video=null;node?.pause();}
export function playAudioForImage(track,{muted=true,visible=true}={}){
 const result=prepare(track,muted);if(!result||!visible){stopSharedAudio();return()=>{};}
 const {audio,t}=result;
 if(cleanup)cleanup();if(syncTimer)clearInterval(syncTimer);video=null;
 const loop=()=>{const end=Math.min(t.end,Number(audio.duration)||t.end);if(audio.currentTime>=end-.03)audio.currentTime=t.start;};
 const onVisibility=()=>{
  if(document.hidden){audio.pause();return;}
  if(!audio.muted&&visible){if(audio.currentTime<t.start||audio.currentTime>=t.end)audio.currentTime=t.start;audio.play().catch(()=>{});}
 };
 audio.addEventListener("timeupdate",loop);
 document.addEventListener("visibilitychange",onVisibility);
 if(!audio.muted&&!document.hidden)audio.play().catch(()=>{});
 syncTimer=setInterval(loop,180);
 cleanup=()=>{audio.removeEventListener("timeupdate",loop);document.removeEventListener("visibilitychange",onVisibility);audio.pause();};
 return()=>{if(cleanup)cleanup();if(syncTimer)clearInterval(syncTimer);syncTimer=null;cleanup=null;};
}
export function syncAudioWithVideo(videoNode,track,muted=true){stopSharedAudio();const result=prepare(track,muted);if(!videoNode||!result)return()=>{};const {audio,t}=result;video=videoNode;const sync=()=>{if(document.hidden||videoNode.paused||videoNode.ended||audio.muted){audio.pause();return;}const expected=t.start+((Number(videoNode.currentTime)||0)%t.duration),end=Math.min(t.end,Number(audio.duration)||t.end),safe=expected>=end?t.start:expected;if(Math.abs((Number(audio.currentTime)||0)-safe)>.15)audio.currentTime=safe;if(audio.paused)audio.play().catch(()=>{});};const onPlay=()=>sync(),onPause=()=>audio.pause(),onSeek=()=>sync();videoNode.addEventListener("play",onPlay);videoNode.addEventListener("pause",onPause);videoNode.addEventListener("seeking",onSeek);videoNode.addEventListener("timeupdate",sync);syncTimer=setInterval(sync,200);cleanup=()=>{videoNode.removeEventListener("play",onPlay);videoNode.removeEventListener("pause",onPause);videoNode.removeEventListener("seeking",onSeek);videoNode.removeEventListener("timeupdate",sync);audio.pause();};return()=>{if(cleanup)cleanup();if(syncTimer)clearInterval(syncTimer);syncTimer=null;cleanup=null;};}
export function setSharedAudioMuted(muted){const audio=audioNode();if(audio){audio.muted=!!muted;if(!muted&&!document.hidden&&(!video||!video.paused))audio.play().catch(()=>{});}}
export function updateVisibleAudioCandidate(id,track,muted,ratio){if(video&&!video.paused)return;const candidateKey=String(id);if(!track||track.takedown||track.audioTakedown||ratio<.4)candidates.delete(candidateKey);else candidates.set(candidateKey,{track,muted,ratio:Number(ratio)||0});let best=null,bestKey="";for(const [k,v] of candidates)if(!best||v.ratio>best.ratio){best=v;bestKey=k;}if(bestKey!==winnerKey){if(cleanup)cleanup();cleanup=null;winnerKey=bestKey;if(best)playAudioForImage(best.track,{muted:best.muted,visible:true});else stopSharedAudio();}else if(best){const audio=audioNode();if(audio){audio.muted=!!best.muted;if(!best.muted&&audio.paused&&!video)audio.play().catch(()=>{});}}}
export function removeVisibleAudioCandidate(id){candidates.delete(String(id));if(winnerKey!==String(id))return;winnerKey="";if(cleanup)cleanup();cleanup=null;let best=null,bestKey="";for(const [k,v] of candidates)if(!best||v.ratio>best.ratio){best=v;bestKey=k;}if(best){winnerKey=bestKey;playAudioForImage(best.track,{muted:best.muted,visible:true});}else stopSharedAudio();}

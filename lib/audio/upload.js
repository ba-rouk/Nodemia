import { makeMediaId, sha256Blob } from "../media/image-compression";
import { failMediaUpload, getUrl, putMediaRecord, putObject, reserveMediaRecord } from "../media/client-storage";
export const AUDIO_UPLOAD_LIMITS=Object.freeze({maxBytes:20*1024*1024,maxDurationSeconds:600,mimes:Object.freeze({"audio/mpeg":"mp3","audio/mp3":"mp3","audio/mp4":"m4a","audio/x-m4a":"m4a","audio/wav":"wav","audio/x-wav":"wav","audio/wave":"wav","audio/ogg":"ogg","application/ogg":"ogg"})});
function contextConstructor(){return typeof window!=="undefined"?(window.AudioContext||window.webkitAudioContext):null;}
export async function inspectAudioFile(file){
 if(!file||typeof file.arrayBuffer!=="function")throw new Error("Choose an audio file.");
 if(file.size<=0||file.size>AUDIO_UPLOAD_LIMITS.maxBytes)throw new Error("Audio files must be 20 MB or smaller.");
 const extension=String(file.name||"").split(".").pop().toLowerCase(),mime=String(file.type||"").toLowerCase();
 if(!["mp3","m4a","wav","ogg"].includes(extension)||(mime&&!AUDIO_UPLOAD_LIMITS.mimes[mime]&&mime!=="application/octet-stream"))throw new Error("Use an MP3, M4A, WAV or OGG file.");
 const canonicalMime=AUDIO_UPLOAD_LIMITS.mimes[mime]||({mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav",ogg:"audio/ogg"}[extension]);
 const C=contextConstructor();if(!C)throw new Error("Audio decoding is not supported in this browser.");
 const context=new C();
 try{const decoded=await context.decodeAudioData(await file.arrayBuffer());const durationSec=Number(decoded.duration)||0;if(!durationSec||durationSec>600)throw new Error("Audio must be 10 minutes or shorter.");return {durationSec,mime:canonicalMime};}
 catch(error){if(error?.message==="Audio must be 10 minutes or shorter.")throw error;throw new Error("This audio file could not be decoded. Choose a valid MP3, M4A, WAV or OGG file.");}
 finally{await context.close?.().catch?.(()=>{});}
}
function fileExt(file,mime){const ext=String(file?.name||"").split(".").pop().toLowerCase();return ["mp3","m4a","wav","ogg"].includes(ext)?ext:AUDIO_UPLOAD_LIMITS.mimes[mime]||"bin";}
export async function uploadAudioFile(file,ownerId,{license="user-owned",title="",artist="Original audio",onProgress=()=>{},batchId=""}={}){
 const owner=String(ownerId||"local-owner"),inspected=await inspectAudioFile(file),mime=inspected.mime,sha256=await sha256Blob(file),id=await makeMediaId(owner,sha256);
 const key="media/"+owner.replace(/[^a-zA-Z0-9_-]/g,"_")+"/"+sha256+"-original."+fileExt(file,mime);
 const metadata={id,name:String(file.name||"Audio upload").slice(0,180),ownerId:owner,kind:"audio",status:"uploaded",mime,width:0,height:0,durationSec:inspected.durationSec,bytesOriginal:file.size,bytesStored:file.size,sha256,
  variants:[{name:"original",key,mime,width:0,height:0,bytes:file.size}],posterKey:null,refs:0,createdAt:Date.now(),storageMode:"cloudflare-r2",audioLicense:license,audioTitle:String(title||file.name||"Audio").slice(0,120),audioArtist:String(artist||"Original audio").slice(0,120),audioTakedown:false,audioReuseAllowed:true};
 const reservation=await reserveMediaRecord(metadata,{batchId:batchId||"audio-"+id,reservedBytes:file.size});metadata.id=String(reservation.id||metadata.id);
 if(reservation.duplicate&&["ready","uploaded"].includes(reservation.status))metadata.status=reservation.status;
 else{
  if(reservation.status==="failed")throw new Error("This audio upload previously failed. Remove it and try again.");
  let reserved=true;
  try{onProgress(8);await putObject(key,file,{contentType:mime,cacheControl:"public, max-age=31536000, immutable",onProgress:value=>onProgress(8+Math.round(value*.82))});onProgress(92);await putMediaRecord(metadata);reserved=false;onProgress(100);}
  catch(error){if(reserved)await failMediaUpload(metadata.id,error?.message||"Audio upload failed.").catch(()=>{});throw error;}
 }
 const url=await getUrl(key);if(!url)throw new Error("The uploaded audio could not be reopened.");
 return {...metadata,mediaId:metadata.id,type:mime,url,duration:inspected.durationSec};
}

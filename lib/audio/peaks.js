const PREFIX="nodemia.audio.peaks.v1.";
const fallback=()=>Array.from({length:72},(_,i)=>.18+((i*17)%67)/100);
export async function getAudioPeaks(track){
 const id=String(track?.id||"");if(!id)return fallback();try{const saved=localStorage.getItem(PREFIX+id);if(saved)return JSON.parse(saved);}catch(error){}
 if(!track?.url)return fallback();const C=window.AudioContext||window.webkitAudioContext;if(!C||typeof Worker==="undefined")return fallback();let ctx;
 try{const response=await fetch(track.url);if(!response.ok)throw new Error("Waveform fetch failed");ctx=new C();const decoded=await ctx.decodeAudioData(await response.arrayBuffer()),samples=decoded.getChannelData(0).slice();
  const bars=await new Promise((resolve,reject)=>{const worker=new Worker("/audio-peaks-worker.js");const timer=setTimeout(()=>{worker.terminate();reject(new Error("Waveform worker timeout"));},10000);worker.onmessage=e=>{clearTimeout(timer);worker.terminate();resolve(e.data?.peaks||[]);};worker.onerror=e=>{clearTimeout(timer);worker.terminate();reject(e);};worker.postMessage({id,samples:samples.buffer,count:96},[samples.buffer]);});if(bars.length){try{localStorage.setItem(PREFIX+id,JSON.stringify(bars));}catch(error){}return bars;}
 }catch(error){}finally{await ctx?.close?.().catch?.(()=>{});}return fallback();
}

/**
 * @typedef {import('./types').Track} Track
 * @typedef {Object} AudioTrack
 * @property {string} id Stable media or catalogue id.
 * @property {string} title Display title.
 * @property {string} artist Creator or rights-holder attribution.
 * @property {number} durationSec Decoded source duration in seconds.
 * @property {"demo"|"user-owned"|"licensed"|"royalty-free"|"reuse"} license Playback license checked before use.
 * @property {"demo"|"upload"|"original"|"catalogue"} source Source class.
 * @property {string} [url] HTTPS or current-session blob playback URL.
 * @property {string} [mediaRef] Persistent Nodemia media reference.
 */
const DEMO_TRACK_SPECS=Object.freeze([
 {key:"warm-circles",title:"Warm Circles",artist:"Nodemia Audio Lab",base:[130.81,164.81,196,261.63],wave:"sine",pulse:.42},
 {key:"soft-motion",title:"Soft Motion",artist:"Nodemia Audio Lab",base:[110,146.83,174.61,220],wave:"triangle",pulse:.58},
 {key:"open-sky",title:"Open Sky",artist:"Nodemia Audio Lab",base:[146.83,185,220,293.66],wave:"sine",pulse:.34},
 {key:"night-transit",title:"Night Transit",artist:"Nodemia Audio Lab",base:[98,123.47,146.83,196],wave:"triangle",pulse:.66}
]);
function wavBlob(buffer){
 const samples=buffer.getChannelData(0),bytes=new ArrayBuffer(44+samples.length*2),v=new DataView(bytes),write=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
 write(0,"RIFF");v.setUint32(4,36+samples.length*2,true);write(8,"WAVE");write(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);write(36,"data");v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]));v.setInt16(44+i*2,x<0?x*32768:x*32767,true);}return new Blob([bytes],{type:"audio/wav"});
}
async function createTrack(spec){
 const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Offline)throw new Error("Offline audio synthesis is unavailable.");
 const sampleRate=22050,duration=60,ctx=new Offline(1,sampleRate*duration,sampleRate),master=ctx.createGain();
 master.gain.setValueAtTime(.0001,0);master.gain.linearRampToValueAtTime(.23,1);master.gain.setValueAtTime(.23,duration-1.5);master.gain.linearRampToValueAtTime(.0001,duration);master.connect(ctx.destination);
 spec.base.forEach((frequency,index)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();osc.type=spec.wave;osc.frequency.setValueAtTime(frequency,0);osc.detune.setValueAtTime((index-1.5)*3,0);filter.type="lowpass";filter.frequency.setValueAtTime(850+index*260,0);gain.gain.setValueAtTime(spec.pulse/(index+2),0);osc.connect(filter);filter.connect(gain);gain.connect(master);osc.start(0);osc.stop(duration);});
 const pulse=ctx.createOscillator(),gain=ctx.createGain();pulse.type="sine";pulse.frequency.setValueAtTime(1.6+spec.pulse,0);gain.gain.setValueAtTime(.018,0);pulse.connect(gain);gain.connect(master);pulse.start(0);pulse.stop(duration);
 return wavBlob(await ctx.startRendering());
}
export async function synthesizeDemoTracks(){const rows=[];for(const spec of DEMO_TRACK_SPECS)rows.push({id:"demo-"+spec.key,title:spec.title,artist:spec.artist,durationSec:60,source:"demo",license:"demo",coverKey:"waveform:"+spec.key,blob:await createTrack(spec)});return rows;}
export function audioTrackFromMedia(media){return {id:String(media?.id||media?.mediaId||""),mediaRef:String(media?.id||media?.mediaId||""),url:media?.url||"",title:String(media?.audioTitle||media?.name||"Original audio").replace(/\.[^.]+$/,""),artist:String(media?.audioArtist||"Original audio"),durationSec:Number(media?.durationSec||media?.duration)||0,source:"upload",license:media?.audioLicense||"user-owned",coverKey:"waveform:uploaded",takedown:!!media?.audioTakedown};}
export { DEMO_TRACK_SPECS };

const FALLBACK = { top:"hsl(160 18% 17%)", bottom:"hsl(160 18% 8%)", frame:"hsl(160 18% 6%)", neutral:true };
const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
function rgbToHsl(r,g,b){
  r/=255;g/=255;b/=255;const max=Math.max(r,g),min=Math.min(r,g),d=max-min;let h=0,s=0,l=(max+min)/2;
  if(d){s=d/(1-Math.abs(2*l-1));switch(max){case r:h=((g-b)/d+(g<b?6:0))/6;break;case g:h=((b-r)/d+2)/6;break;default:h=((r-g)/d+4)/6;}}
  return {h:h*360,s:s*100,l:l*100};
}
function hsl(h,s,l){return "hsl("+Math.round((h%360+360)%360)+" "+Math.round(clamp(s,0,55))+"% "+Math.round(clamp(l,0,100))+"%)";}
function luminanceFromHsl(h,s,l){
  const a=s/100,b=l/100,c=(1-Math.abs(2*b-1))*a;
  const x=c*(1-Math.abs((h/60)%2-1)),m=b-c/2;
  const [r,g,bl]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  const lin=v=>{v=(v+m);return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2);};
  return .2126*lin(r)+.7152*lin(g)+.0722*lin(bl);
}
function cssTokenColor(value){
  if(typeof value!=="string"||!value.trim())return null;
  try{const probe=document.createElement("span");probe.style.color=value.trim();if(!probe.style.color)return null;document.body.appendChild(probe);const color=getComputedStyle(probe).color;probe.remove();const m=color.match(/[\d.]+/g);return m&&m.length>=3?m.slice(0,3).map(Number):null;}catch{return null;}
}
export function getStoryPalette(item, mediaElement=null, fallback=FALLBACK){
  try{
    if(item?.type==="text"||item?.kind==="text"||item?.textStory){
      const a=cssTokenColor(item.backgroundTop||item.colors?.top),b=cssTokenColor(item.backgroundBottom||item.colors?.bottom);
      if(a&&b){const pa=rgbToHsl(...a),pb=rgbToHsl(...b);if(pa.s<8||pb.s<8)return fallback;return derive(pa,pb);}
    }
    const source=mediaElement;
    if(!source)return fallback;
    const canvas=document.createElement("canvas");canvas.width=32;canvas.height=32;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return fallback;
    ctx.drawImage(source,0,0,32,32);const pixels=ctx.getImageData(0,0,32,32).data;
    const buckets=new Map();
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i+3]<128)continue;
      const rgb=[Math.floor(pixels[i]/16)*17,Math.floor(pixels[i+1]/16)*17,Math.floor(pixels[i+2]/16)*17];
      const p=rgbToHsl(...rgb);
      const key=rgb.map(v=>Math.round(v)).join(",");
      const row=buckets.get(key)||{rgb,count:0,weight:0,h:p.h,s:p.s,l:p.l};
      row.count++;row.weight+=.3+p.s/100;buckets.set(key,row);
    }
    const allRows=[...buckets.values()].sort((a,b)=>b.weight-a.weight);
    let rows=allRows.filter(row=>row.l>=8&&row.l<=92);
    if(!rows.length)rows=allRows;
    if(!rows.length)return fallback;
    const primary=rows[0];if(primary.s<8)return fallback;
    const secondary=rows.find(row=>{let d=Math.abs(row.h-primary.h);d=Math.min(d,360-d);return d>=40;})||{...primary,h:(primary.h+20)%360};
    return derive(primary,secondary);
  }catch{return fallback;}
}
function derive(primary,secondary){
  const sat=Math.min(55,primary.s);
  let topL=17;while(topL>0&&luminanceFromHsl(primary.h,sat,topL)>.12)topL--;
  return {top:hsl(primary.h,sat,topL),bottom:hsl(secondary.h,Math.min(55,secondary.s),8),frame:hsl(primary.h,sat,6),neutral:false};
}
export const STORY_PALETTE_FALLBACK=FALLBACK;
export const storyPaletteCache=new Map();

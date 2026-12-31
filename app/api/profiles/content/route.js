import { SiteError, clean, https, jsonBody, requireUser, responseError } from "../../../../lib/sites/server";

const AUDIENCES=new Set(["Everyone","Followers","Close friends","Only me"]);
function object(value){return value&&typeof value==="object"&&!Array.isArray(value)?value:{};}
function text(value,max=500){return clean(value,max);}
function number(value,min=0,max=1000000000000){const n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):0;}
function mediaItem(value){
  const item=object(value),id=text(item.mediaId||item.id,128);
  return id?{id,mediaId:id,type:text(item.type,80),width:number(item.width,0,20000),height:number(item.height,0,20000),durationSec:number(item.durationSec,0,90),fit:item.fit==="cover"?"cover":"contain"}:null;
}
function postRow(value,ownerId){
  const p=object(value),id=text(p.id,128);
  if(!id)throw new SiteError("A post id is required.",422);
  const audience=AUDIENCES.has(p.audience)?p.audience:"Everyone";
  const requested=String(p.status||"published").toLowerCase();
  const status=["published","draft","scheduled"].includes(requested)?requested:"published";
  const mediaItems=Array.isArray(p.mediaItems)?p.mediaItems.slice(0,10).map(mediaItem).filter(Boolean):[];
  const content={
    id,format:p.format==="reel"?"reel":"post",isReel:p.format==="reel"||p.isReel===true,
    type:text(p.type||p.kind||"ordinary",40),kind:text(p.kind||p.type||"ordinary",40),
    category:text(p.category,50),account:text(p.account,80),initials:text(p.initials,4),
    title:text(p.title,160),headline:text(p.headline||p.title,180),caption:text(p.caption,5000),
    location:text(p.location,160),venue:text(p.venue,160),audience,
    createdAt:number(p.createdAt||p.publishedAt||Date.now(),0,9007199254740991),
    likes:"0",comments:"0",mediaId:text(p.mediaId,128),mediaType:text(p.mediaType,80),
    mediaWidth:number(p.mediaWidth,0,20000),mediaHeight:number(p.mediaHeight,0,20000),
    mediaDuration:number(p.mediaDuration||p.durationSec,0,90),durationSec:number(p.durationSec||p.mediaDuration,0,90),mediaItems,
    tags:Array.isArray(p.tags)?p.tags.slice(0,12).map(t=>({id:text(object(t).id,128),handle:text(object(t).handle,24),name:text(object(t).name,60)})):[]
  };
  if(p.price!==undefined)content.price=number(p.price);
  if(p.stock!==undefined)content.stock=number(p.stock,0,10000000);
  if(p.productDisplayPlacement)content.productDisplayPlacement=p.productDisplayPlacement==="details-below"?"details-below":"media-overlay";
  if(p.song&&https(object(p.song).url))content.song={title:text(object(p.song).title,120),url:https(object(p.song).url)};
  if(p.audio&&typeof p.audio==="object")content.audio={title:text(object(p.audio).title,120),artist:text(object(p.audio).artist,120),id:text(object(p.audio).id||object(p.audio).mediaRef,128)};
  if(p.poll&&typeof p.poll==="object")content.poll={question:text(object(p.poll).question,300),options:Array.isArray(object(p.poll).options)?object(p.poll).options.slice(0,8).map(v=>text(v,120)):[]};
  if(p.prompt&&typeof p.prompt==="object")content.prompt={text:text(object(p.prompt).text,600)};
  return {owner_id:ownerId,id,status,audience,content};
}
function productRow(value,ownerId){
  const p=object(value),id=text(p.id,128);
  if(!id)throw new SiteError("A product id is required.",422);
  const status=p.status==="Published"?"Published":"Draft";
  return {owner_id:ownerId,id,status,content:{id,title:text(p.title,160),description:text(p.description,3000),price:number(p.price),currency:text(p.currency||"RWF",8),stock:number(p.stock,0,10000000),category:text(p.category,80),imageUrl:https(p.imageUrl)}};
}
export async function GET(request){
  try{
    const {client,user}=await requireUser(request,"profiles.content.read",30,60);
    const [posts,products]=await Promise.all([
      client.from("profile_posts").select("id,status,audience,content").eq("owner_id",user.id).order("created_at",{ascending:false}).limit(100),
      client.from("profile_products").select("id,status,content").eq("owner_id",user.id).order("created_at",{ascending:false}).limit(100)
    ]);
    if(posts.error||products.error)throw new SiteError("Could not load profile content.",503);
    return Response.json({posts:(posts.data||[]).map(r=>({...object(r.content),id:r.id,status:r.status,audience:r.audience})),products:(products.data||[]).map(r=>({...object(r.content),id:r.id,status:r.status}))},{headers:{"Cache-Control":"no-store"}});
  }catch(error){return responseError(error);}
}
export async function PUT(request){
  try{
    const {client,user}=await requireUser(request,"profiles.content.write",12,60);
    const body=await jsonBody(request,2*1024*1024);
    if(!Array.isArray(body.posts)||!Array.isArray(body.products)||body.posts.length>100||body.products.length>100)throw new SiteError("Profile content is invalid or exceeds the account limit.",422);
    const posts=body.posts.map(p=>postRow(p,user.id)).filter(p=>p.status==="published");
    const products=body.products.map(p=>productRow(p,user.id));
    if(posts.length){const {error}=await client.from("profile_posts").upsert(posts,{onConflict:"owner_id,id"});if(error)throw new SiteError("Could not save published posts.",503);}
    if(products.length){const {error}=await client.from("profile_products").upsert(products,{onConflict:"owner_id,id"});if(error)throw new SiteError("Could not save profile products.",503);}
    const [oldPosts,oldProducts]=await Promise.all([
      client.from("profile_posts").select("id").eq("owner_id",user.id),
      client.from("profile_products").select("id").eq("owner_id",user.id)
    ]);
    if(oldPosts.error||oldProducts.error)throw new SiteError("Could not reconcile profile content.",503);
    const keepPosts=new Set(posts.map(p=>p.id)),keepProducts=new Set(products.map(p=>p.id));
    const removePosts=(oldPosts.data||[]).map(r=>r.id).filter(id=>!keepPosts.has(id));
    const removeProducts=(oldProducts.data||[]).map(r=>r.id).filter(id=>!keepProducts.has(id));
    if(removePosts.length){const {error}=await client.from("profile_posts").delete().eq("owner_id",user.id).in("id",removePosts);if(error)throw new SiteError("Could not remove deleted posts.",503);}
    if(removeProducts.length){const {error}=await client.from("profile_products").delete().eq("owner_id",user.id).in("id",removeProducts);if(error)throw new SiteError("Could not remove deleted products.",503);}
    return Response.json({ok:true,posts:posts.length,products:products.length},{headers:{"Cache-Control":"no-store"}});
  }catch(error){return responseError(error);}
}

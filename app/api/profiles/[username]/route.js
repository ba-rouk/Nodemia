import { SiteError, clean, https, requireUser, responseError } from "../../../../lib/sites/server";

function plainObject(value){return value&&typeof value==="object"&&!Array.isArray(value)?value:{ };}

function safeImage(value) {
  const raw=String(value||"").trim();
  const secure=https(raw);
  if(secure)return secure;
  if(raw.length<=1200000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw))return raw;
  return "";
}
function safeList(value,limit=12) {
  if(!Array.isArray(value))return [];
  return value.slice(0,limit).map((item,index)=>{
    if(typeof item==="string")return {id:"item-"+index,name:clean(item,40),icon:"✦"};
    return {id:clean(item?.id||"item-"+index,60),name:clean(item?.name||"",40),icon:clean(item?.icon||"✦",8)};
  }).filter(item=>item.name);
}
export async function GET(request,{params}) {
  try {
    const {client}=await requireUser(request,"profiles.read",40,60);
    const route=await params;
    const username=clean(route?.username,24).toLowerCase();
    if(!/^[a-z0-9_]{3,24}$/.test(username))throw new SiteError("Profile not found.",404);
    const {data,error}=await client.from("profiles").select("id,username").eq("username",username).maybeSingle();
    if(error)throw new SiteError("Profile lookup failed.",503);
    if(!data)throw new SiteError("Profile not found.",404);
    const {data:authResult,error:authError}=await client.auth.admin.getUserById(data.id);
    if(authError||!authResult?.user)throw new SiteError("Profile lookup failed.",503);
    const metadata=authResult.user.user_metadata||{};
    const [postsResult,productsResult]=await Promise.all([
      client.from("profile_posts").select("id,content,created_at").eq("owner_id",data.id).eq("status","published").eq("audience","Everyone").order("created_at",{ascending:false}).limit(100),
      client.from("profile_products").select("id,content,created_at").eq("owner_id",data.id).eq("status","Published").order("created_at",{ascending:false}).limit(100)
    ]);
    if(postsResult.error||productsResult.error)throw new SiteError("Could not load public profile content.",503);
    const postRows=postsResult.data||[];
    const mediaIds=[...new Set(postRows.flatMap(row=>{
      const post=plainObject(row.content);
      return [post.mediaId,...(Array.isArray(post.mediaItems)?post.mediaItems.map(item=>item?.mediaId||item?.id):[])]
        .map(value=>String(value||"")).filter(Boolean);
    }))].slice(0,500);
    const mediaById=new Map();
    if(mediaIds.length){
      const {data:mediaRows,error:mediaError}=await client.from("media")
        .select("id,kind,mime,width,height,duration_sec,variants,poster_key")
        .eq("owner_id",data.id).eq("status","ready").in("id",mediaIds);
      if(mediaError)throw new SiteError("Could not load public profile media.",503);
      for(const media of mediaRows||[]){
        const variants=Array.isArray(media.variants)?media.variants:[];
        const feed=variants.find(item=>item?.name==="feed")||variants.find(item=>item?.name==="large")||variants[0];
        const thumb=variants.find(item=>item?.name==="thumb")||null;
        const publicUrl=key=>key?client.storage.from("nodemia-media").getPublicUrl(key).data?.publicUrl||"":"";
        const url=publicUrl(feed?.key);
        const thumbUrl=publicUrl(thumb?.key||media.poster_key)||url;
        mediaById.set(String(media.id),{id:String(media.id),mediaId:String(media.id),type:media.mime||((media.kind==="video")?"video/mp4":"image/jpeg"),url,thumb:thumbUrl,width:Number(media.width)||0,height:Number(media.height)||0,durationSec:Number(media.duration_sec)||0});
      }
    }
    const posts=postRows.map(row=>{
      const post={...plainObject(row.content),id:row.id,ownerId:data.id,accountId:data.id,account:clean(plainObject(row.content).account||metadata.full_name||data.username,80)};
      const items=Array.isArray(post.mediaItems)?post.mediaItems.map(item=>mediaById.get(String(item?.mediaId||item?.id||""))).filter(Boolean):[];
      if(items.length){post.mediaItems=items;post.mediaUrl=items[0].url;post.mediaThumb=items[0].thumb;if(String(items[0].type).startsWith("video/"))post.videoUrl=items[0].url;}
      else if(post.mediaId&&mediaById.has(String(post.mediaId))){
        const item=mediaById.get(String(post.mediaId));post.mediaUrl=item.url;post.mediaThumb=item.thumb;
        if(String(item.type).startsWith("video/"))post.videoUrl=item.url;
      }
      return post;
    });
    const products=(productsResult.data||[]).map(row=>({...plainObject(row.content),id:row.id,status:"Published"}));
    const profile={
      id:data.id,
      username:data.username,
      displayName:clean(metadata.full_name||metadata.name||data.username,80),
      bio:clean(metadata.bio||"",320),
      avatarUrl:safeImage(metadata.avatar_url),
      coverUrl:safeImage(metadata.cover_photo_url),
      website:https(metadata.website),
      location:clean(metadata.location||"",80),
      accountType:metadata.account_type==="Business"?"Business":"Individual",
      profileSettings:(()=>{
        const value=plainObject(metadata.nodemia_profile_settings);
        const theme=["Evergreen","Warm orange","Minimal","Midnight"].includes(value.theme)?value.theme:"Evergreen";
        const layout=["Grid","List","Magazine"].includes(value.layout)?value.layout:"Grid";
        const source=plainObject(value.widgets);
        const widgets={};
        for(const key of ["links","products","booking","music","map"])widgets[key]=source[key]===true||(source[key]!==false&&key==="links");
        const bookingUrl=https(value.bookingUrl||metadata.booking_url||"");
        const musicUrl=https(value.musicUrl||metadata.music_url||"");
        const mapUrl=https(value.mapUrl||metadata.map_url||"")||(metadata.location?"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(clean(metadata.location,120)):"");
        return {theme,layout,tagline:clean(value.tagline||"",80),widgets,bookingUrl,musicUrl,mapUrl};
      })(),
      verified:metadata.verified===true,
      followers:0,
      following:0,
      moodBoards:safeList(metadata.mood_boards),
      highlights:safeList(metadata.highlights),
      posts,
      products
    };
    return Response.json({profile},{headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  } catch(error) {
    return responseError(error);
  }
}

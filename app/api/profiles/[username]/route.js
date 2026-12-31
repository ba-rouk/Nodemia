import { SiteError, clean, https, requireUser, responseError } from "../../../../lib/sites/server";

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
      verified:metadata.verified===true,
      followers:0,
      following:0,
      moodBoards:safeList(metadata.mood_boards),
      highlights:safeList(metadata.highlights),
      posts:[],
      products:[]
    };
    return Response.json({profile},{headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  } catch(error) {
    return responseError(error);
  }
}

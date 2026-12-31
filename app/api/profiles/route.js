import { SiteError, clean, https, requireUser, responseError } from "../../../lib/sites/server";

function safeImage(value) {
  const raw=String(value||"").trim();
  const secure=https(raw);
  if(secure)return secure;
  if(raw.length<=1200000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw))return raw;
  return "";
}
export async function GET(request) {
  try {
    const {client,user}=await requireUser(request,"profiles.search",40,60);
    const url=new URL(request.url);
    const query=clean(url.searchParams.get("q"),24).toLowerCase().replace(/[^a-z0-9_]/g,"");
    if(query.length<2)return Response.json({profiles:[]},{headers:{"Cache-Control":"no-store"}});
    const {data,error}=await client.from("profiles").select("id,username")
      .ilike("username","%"+query+"%").neq("id",user.id).order("username",{ascending:true}).limit(25);
    if(error)throw new SiteError("Profile search failed.",503);
    const profiles=await Promise.all((data||[]).map(async row=>{
      const {data:authResult,error:authError}=await client.auth.admin.getUserById(row.id);
      if(authError||!authResult?.user)return null;
      const metadata=authResult.user.user_metadata||{};
      const displayName=clean(metadata.full_name||metadata.name||row.username,80);
      return {
        id:row.id,
        handle:row.username,
        displayName,
        initials:displayName.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"N",
        avatarUrl:safeImage(metadata.avatar_url),
        tone:"forest",
        verified:metadata.verified===true,
        followers:0
      };
    }));
    return Response.json({profiles:profiles.filter(Boolean)},{headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  } catch(error) {
    return responseError(error);
  }
}

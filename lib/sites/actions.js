import { randomUUID } from "node:crypto";
import { lookup, resolveTxt } from "node:dns/promises";
import { revalidatePath } from "next/cache";
import {
  SiteError, responseError, requireUser, jsonBody, clean, slugValid, normalizeDesign,
  https, reachableHttps, siteUrl, admin, SITE_BUCKET
} from "./server";
import { renderSiteHtml } from "./render";

async function endpoint(request,scope,max,seconds,work) {
  try { const {client,user}=await requireUser(request,scope,max,seconds); return await work(client,user); }
  catch(error) { return responseError(error); }
}
async function ownedSite(client,ownerId) {
  const {data,error}=await client.from("sites").select("*").eq("owner_id",ownerId).maybeSingle();
  if(error)throw new SiteError("Could not load website settings.",503);
  return data;
}
async function selectedContent(client,ownerId) {
  const {data,error}=await client.from("site_content_items").select("kind,payload,source_id")
    .eq("owner_id",ownerId).eq("is_selected",true).not("approved_at","is",null).order("created_at");
  if(error)throw new SiteError("Could not load approved content.",503);
  return data||[];
}
async function targetHostReady(url) {
  try {
    const health=new URL("/api/health",url);
    const response=await fetch(health,{redirect:"manual",signal:AbortSignal.timeout(5000)});
    return response.ok;
  } catch { return false; }
}
async function makePreflight(request,site,design,content) {
  const slug=slugValid(site?.draft_slug||site?.slug||"");
  const profile=design.profile||{};
  const media=(content||[]).flatMap(row=>row.payload?.media||[]);
  const links=[profile.website,...(content||[]).flatMap(row=>(row.payload?.links||[]).map(link=>link.url))].filter(Boolean);
  let badLinks=!!profile.websiteInvalid||links.some(link=>!https(link));
  for(const value of [...new Set(links.map(https).filter(Boolean))].slice(0,20)) {
    if(!await reachableHttps(value)) badLinks=true;
  }
  const missingMedia=media.some(item=>item.ready!==true||!https(item.url));
  const url=slug?siteUrl(slug,request):"";
  const hostReady=!!url&&await targetHostReady(url);
  const sections=design.sections||[];
  const checks=[
    {key:"profile",label:"Display name and avatar",status:profile.displayName&&profile.avatarUrl?"pass":"blocker",detail:profile.displayName&&profile.avatarUrl?"Profile identity is present.":"Add a display name and a valid HTTPS avatar."},
    {key:"sections",label:"Visible sections",status:sections.length?"pass":"blocker",detail:sections.length?"At least one section is enabled.":"Enable at least one section."},
    {key:"media",label:"Linked media",status:missingMedia?"blocker":"pass",detail:missingMedia?"Some selected media is not ready or is not HTTPS.":"Selected media is ready."},
    {key:"links",label:"Links",status:badLinks?"blocker":"pass",detail:badLinks?"Remove unreachable or non-HTTPS links.":"Selected links passed server checks."},
    {key:"contrast",label:"Contrast",status:"pass",detail:"The published template uses the built-in high-contrast palette."},
    {key:"slug",label:"Website address",status:slug?"pass":"blocker",detail:slug?"The address follows the slug rules.":"Use 3–30 lowercase letters, numbers and hyphens; reserved names are unavailable."},
    {key:"domain",label:"Default domain",status:hostReady?"pass":"blocker",detail:hostReady?url:"The server has not confirmed that the default host resolves over HTTPS."}
  ];
  return {checks,blockers:checks.filter(item=>item.status==="blocker").length,url};
}
function changedSections(before={},after={}) {
  const a=new Set(before.sections||[]),b=new Set(after.sections||[]);
  let count=[...new Set([...a,...b])].filter(x=>a.has(x)!==b.has(x)).length;
  if(JSON.stringify(before.profile||{})!==JSON.stringify(after.profile||{}))count++;
  if(JSON.stringify(before.seo||{})!==JSON.stringify(after.seo||{}))count++;
  if(JSON.stringify(before.content||{})!==JSON.stringify(after.content||{}))count++;
  return count;
}
export async function getState(request) {
  return endpoint(request,"state",60,60,async(client,user)=>{
    const site=await ownedSite(client,user.id);
    if(!site)return Response.json({site:null,draftDesign:null,domains:[],versions:[],preflight:[],blockers:0,hasChanges:false,draftDiffCount:0});
    const [v,d,c]=await Promise.all([
      client.from("site_versions").select("id,design,summary,created_at").eq("site_id",site.id).order("created_at",{ascending:false}).limit(10),
      client.from("site_domains").select("id,hostname,status,verify_token,last_checked_at,error,created_at").eq("site_id",site.id).order("created_at",{ascending:false}),
      selectedContent(client,user.id)
    ]);
    if(v.error||d.error)throw new SiteError("Could not load website history.",503);
    const design=normalizeDesign(site.draft_design||{}),versions=v.data||[],live=versions.find(row=>row.id===site.live_version_id);
    const preflight=await makePreflight(request,site,design,c);
    const contentSnapshot={...design,content:{posts:c.filter(row=>row.kind==="post").map(row=>row.payload),products:c.filter(row=>row.kind==="product").map(row=>row.payload)}};
    const diff=live?changedSections(live.design||{},contentSnapshot):changedSections({},contentSnapshot);
    const domainPass=preflight.checks.some(item=>item.key==="domain"&&item.status==="pass");
    const liveUrl=site.status==="live"&&domainPass?siteUrl(site.slug,request):"";
    return Response.json({
      site:{id:site.id,slug:site.slug,draftSlug:site.draft_slug||site.slug,status:site.status,liveVersionId:site.live_version_id,publishedAt:site.published_at,indexable:site.indexable},
      draftDesign:design,liveUrl,targetUrl:preflight.blockers? "":preflight.url,domains:d.data||[],
      versions:versions.map(row=>({id:row.id,summary:row.summary,created_at:row.created_at,isLive:row.id===site.live_version_id})),
      content:{posts:c.filter(row=>row.kind==="post").length,products:c.filter(row=>row.kind==="product").length},
      preflight:preflight.checks,blockers:preflight.blockers,draftDiffCount:diff,hasChanges:!!live&&diff>0,
      domainTarget:process.env.APP_HOST||process.env.RENDER_EXTERNAL_HOSTNAME||process.env.VERCEL_URL||new URL(request.url).host
    });
  });
}
export async function saveDraft(request) {
  return endpoint(request,"draft",20,3600,async(client,user)=>{
    const body=await jsonBody(request),slug=slugValid(body.slug),design=normalizeDesign(body.design);
    if(!slug)throw new SiteError("Use a unique 3–30 character slug with lowercase letters, numbers or hyphens.",422);
    const collision=await client.from("sites").select("id,owner_id").eq("slug",slug).maybeSingle();
    if(collision.error)throw new SiteError("Could not validate the website address.",503);
    if(collision.data&&collision.data.owner_id!==user.id)throw new SiteError("That website address is already in use.",409);
    const site=await ownedSite(client,user.id);
    const values={draft_slug:slug,draft_design:design,seo:design.seo,updated_at:new Date().toISOString()};
    const result=site
      ? await client.from("sites").update(values).eq("id",site.id).eq("owner_id",user.id).select("id,slug,draft_slug,status").single()
      : await client.from("sites").insert({id:randomUUID(),owner_id:user.id,slug,draft_slug:slug,draft_design:design,seo:design.seo,status:"draft",indexable:false}).select("id,slug,draft_slug,status").single();
    if(result.error)throw new SiteError(result.error.code==="23505"?"That website address is already in use.":"Could not save the website draft.",result.error.code==="23505"?409:503);
    return Response.json({ok:true,site:result.data});
  });
}
async function ownedMedia(client,ownerId,id) {
  const {data,error}=await client.from("media").select("id,kind,status,variants,object_key,original_key").eq("id",String(id)).eq("owner_id",ownerId).maybeSingle();
  if(error||!data||!["uploaded","ready"].includes(data.status)||!["image","video"].includes(data.kind))throw new SiteError("A selected media file is not ready or does not belong to this account.",422);
  const variants=Array.isArray(data.variants)?data.variants:[];
  const variant=variants.find(x=>x.name==="feed")||variants.find(x=>x.name==="large")||variants.find(x=>x.name==="original")||variants[0];
  const key=variant?.key||data.object_key||data.original_key;
  if(!key)throw new SiteError("Selected media has no uploaded object.",422);
  const {data:publicData}=client.storage.from("nodemia-media").getPublicUrl(key);
  const url=https(publicData?.publicUrl);
  if(!url)throw new SiteError("Selected media has no valid HTTPS address.",422);
  return {id:data.id,kind:data.kind,url,ready:true};
}
function safeLinks(value) {
  if(!Array.isArray(value))return [];
  return value.slice(0,5).map(row=>{
    const raw=String(row?.url||row?.href||""),url=https(raw);
    if(raw&&!url)throw new SiteError("All website links must use HTTPS.",422);
    return url?{label:clean(row?.label||"Open link",60),url}:null;
  }).filter(Boolean);
}
async function postRow(client,user,post) {
  const id=clean(post?.id,120);
  if(!id)throw new SiteError("Every selected post needs an id.",422);
  if(post.audience&&!["everyone","public"].includes(String(post.audience).toLowerCase()))throw new SiteError("Only public posts can appear on a website.",422);
  const input=Array.isArray(post.media)?post.media:Array.isArray(post.mediaItems)?post.mediaItems:post.mediaId||post.mediaItemId?[{id:post.mediaId||post.mediaItemId,kind:post.mediaType}]:[];
  if(input.length>10)throw new SiteError("A post cannot contain more than 10 media files.",422);
  const media=[];
  for(const item of input) {
    if(item.id||item.mediaId||item.mediaRef)media.push(await ownedMedia(client,user.id,item.mediaRef||item.mediaId||item.id));
    else if(item.url) {
      const url=https(item.url);
      if(!url||!await reachableHttps(url))throw new SiteError("Every post media URL must be reachable over HTTPS.",422);
      media.push({id:"",kind:String(item.kind||item.type||"").startsWith("video")?"video":"image",url,ready:true});
    } else throw new SiteError("A selected media item is missing its uploaded file.",422);
  }
  return {owner_id:user.id,kind:"post",source_id:id,is_selected:true,approved_at:new Date().toISOString(),updated_at:new Date().toISOString(),payload:{
    title:clean(post.title||"Post",80),caption:clean(post.caption,2200),media,links:safeLinks(post.links)
  }};
}
async function productRow(client,user,product) {
  const id=clean(product?.id,120),title=clean(product?.title,80);
  const amount=Number(product?.priceAmount??product?.price),stock=product?.stock===""||product?.stock===undefined||product?.stock===null?null:Number(product.stock);
  const currency=String(product.currency||"RWF").toUpperCase();
  if(!id||!title||!Number.isFinite(amount)||amount<0||amount>1000000000000)throw new SiteError("Catalogue items need a title and valid price.",422);
  if(stock!==null&&(!Number.isInteger(stock)||stock<0||stock>1000000000))throw new SiteError("Catalogue stock must be a non-negative whole number.",422);
  if(!["RWF","USD","EUR"].includes(currency))throw new SiteError("Choose a supported catalogue currency.",422);
  let imageUrl="";
  if(product.mediaId||product.imageMediaId)imageUrl=(await ownedMedia(client,user.id,product.mediaId||product.imageMediaId)).url;
  else if(product.imageUrl){imageUrl=https(product.imageUrl);if(!imageUrl||!await reachableHttps(imageUrl))throw new SiteError("Catalogue images must use reachable HTTPS URLs.",422);}
  return {owner_id:user.id,kind:"product",source_id:id,is_selected:true,approved_at:new Date().toISOString(),updated_at:new Date().toISOString(),payload:{
    title,description:clean(product.description,1000),priceAmount:amount,currency,stock,unit:clean(product.unit||product.unitLabel,30),imageUrl,links:safeLinks(product.links)
  }};
}
export async function saveContent(request) {
  return endpoint(request,"content",20,3600,async(client,user)=>{
    if(!await ownedSite(client,user.id))throw new SiteError("Save the website draft first.",409);
    const body=await jsonBody(request,2*1024*1024),posts=Array.isArray(body.posts)?body.posts:[],products=Array.isArray(body.products)?body.products:[];
    if(posts.length>24||products.length>50)throw new SiteError("Select up to 24 posts and 50 catalogue items.",422);
    const rows=[];
    for(const post of posts)rows.push(await postRow(client,user,post));
    for(const product of products)rows.push(await productRow(client,user,product));
    const now=new Date().toISOString();
    const cleared=await client.from("site_content_items").update({is_selected:false,updated_at:now}).eq("owner_id",user.id);
    if(cleared.error)throw new SiteError("Could not update website content selection.",503);
    if(rows.length){const saved=await client.from("site_content_items").upsert(rows,{onConflict:"owner_id,kind,source_id"});if(saved.error)throw new SiteError("Could not save selected website content.",503);}
    return Response.json({ok:true,posts:posts.length,products:products.length});
  });
}
export async function publish(request) {
  return endpoint(request,"publish",3,60,async(client,user)=>{
    const body=await jsonBody(request,128*1024);
    const key=clean(body.idempotencyKey||request.headers.get("idempotency-key"),120);
    if(!/^[a-zA-Z0-9._:-]{8,120}$/.test(key))throw new SiteError("A valid idempotency key is required.",422);
    const previous=await client.from("site_publish_requests").select("response").eq("owner_id",user.id).eq("idempotency_key",key).maybeSingle();
    if(previous.error)throw new SiteError("Could not check the publish request.",503);
    if(previous.data?.response)return Response.json({...previous.data.response,duplicate:true});
    const site=await ownedSite(client,user.id);
    if(!site)throw new SiteError("Save a website draft first.",409);
    const slug=slugValid(body.slug||site.draft_slug||site.slug);
    if(!slug)throw new SiteError("The website address is invalid or reserved.",422);
    const design=normalizeDesign(body.design||site.draft_design||{});
    const collision=await client.from("sites").select("owner_id").eq("slug",slug).maybeSingle();
    if(collision.error)throw new SiteError("Could not validate the website address.",503);
    if(collision.data&&collision.data.owner_id!==user.id)throw new SiteError("That website address is already in use.",409);
    const content=await selectedContent(client,user.id),preflight=await makePreflight(request,{...site,draft_slug:slug},design,content);
    if(preflight.blockers)throw new SiteError("Fix all website preflight blockers before publishing.",422,{preflight:preflight.checks});
    const posts=content.filter(row=>row.kind==="post").map(row=>row.payload);
    const products=content.filter(row=>row.kind==="product").map(row=>row.payload);
    const versionId=randomUUID(),designSnapshot={...design,content:{posts,products}};
    const html=renderSiteHtml({design,posts,products,canonicalUrl:preflight.url});
    const htmlKey="sites/"+user.id+"/"+versionId+".html";
    const upload=await client.storage.from(SITE_BUCKET).upload(htmlKey,new Blob([html],{type:"text/html;charset=utf-8"}),{upsert:true,contentType:"text/html",cacheControl:"60"});
    if(upload.error)throw new SiteError("Could not store the published page.",503);
    const now=new Date().toISOString();
    const response={ok:true,slug,url:preflight.url,versionId,publishedAt:now};
    const finalized=await client.rpc("finalize_site_publish",{
      p_owner_id:user.id,p_site_id:site.id,p_slug:slug,p_version_id:versionId,p_design:designSnapshot,
      p_html_key:htmlKey,p_summary:design.sections.join(", ").slice(0,240),p_idempotency_key:key,p_response:response
    });
    if(finalized.error){
      await client.storage.from(SITE_BUCKET).remove([htmlKey]);
      throw new SiteError(finalized.error.code==="23505"?"The website address is already in use.":"The website could not be published.",finalized.error.code==="23505"?409:503);
    }
    try { revalidatePath("/s/"+slug); revalidatePath("/publish"); } catch {}
    const value=Array.isArray(finalized.data)?finalized.data[0]:finalized.data;
    return Response.json(value||response);
  });
}
export async function unpublish(request) {
  return endpoint(request,"unpublish",10,60,async(client,user)=>{
    const {data,error}=await client.rpc("unpublish_site",{p_owner_id:user.id});
    if(error)throw new SiteError("Could not unpublish the website.",503);
    revalidatePath("/publish");
    return Response.json({ok:true,status:"unpublished"});
  });
}
export async function rollback(request) {
  return endpoint(request,"rollback",10,60,async(client,user)=>{
    const body=await jsonBody(request),versionId=clean(body.versionId,80);
    if(!versionId)throw new SiteError("Choose a version to restore.",422);
    const result=await client.rpc("rollback_site_version",{p_owner_id:user.id,p_version_id:versionId});
    if(result.error)throw new SiteError("That website version could not be restored.",422);
    revalidatePath("/publish");
    return Response.json({ok:true,status:"live",versionId});
  });
}
export async function addDomain(request) {
  return endpoint(request,"domain.add",10,3600,async(client,user)=>{
    const body=await jsonBody(request),hostname=clean(body.hostname,253).toLowerCase().replace(/\.$/,"");
    if(!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hostname))throw new SiteError("Enter a valid custom domain.",422);
    const site=await ownedSite(client,user.id);if(!site)throw new SiteError("Save the website draft first.",409);
    const base=String(process.env.PUBLIC_BASE_DOMAIN||"").toLowerCase(),appHost=String(process.env.APP_HOST||process.env.RENDER_EXTERNAL_HOSTNAME||"").toLowerCase();
    if(hostname===base||hostname===appHost||(base&&hostname.endsWith("."+base)))throw new SiteError("That is already a Nodemia publishing domain.",422);
    const row=await client.from("site_domains").insert({id:randomUUID(),site_id:site.id,hostname,status:"pending",verify_token:randomUUID()}).select("id,hostname,status,verify_token").single();
    if(row.error)throw new SiteError(row.error.code==="23505"?"That domain is already connected.":"Could not add the domain.",row.error.code==="23505"?409:503);
    return Response.json({ok:true,domain:row.data,txtHost:"_nodemia-verification."+hostname,txtValue:row.data.verify_token,targetHost:appHost||process.env.VERCEL_URL||"your app host"});
  });
}
export async function verifyDomain(request) {
  return endpoint(request,"domain.verify",10,3600,async(client,user)=>{
    const body=await jsonBody(request),domainId=clean(body.domainId,80),site=await ownedSite(client,user.id);
    if(!site||!domainId)throw new SiteError("Choose a domain to verify.",422);
    const {data:domain,error}=await client.from("site_domains").select("*").eq("id",domainId).eq("site_id",site.id).maybeSingle();
    if(error||!domain)throw new SiteError("Domain not found.",404);
    let txtOk=false;
    try { const rows=await resolveTxt("_nodemia-verification."+domain.hostname);txtOk=rows.some(row=>row.join("")===domain.verify_token); } catch {}
    if(!txtOk){await client.from("site_domains").update({status:"pending",last_checked_at:new Date().toISOString(),error:"Verification TXT record not found."}).eq("id",domain.id);return Response.json({ok:false,status:"pending",error:"Verification TXT record not found."});}
    try { await lookup(domain.hostname); } catch { await client.from("site_domains").update({status:"failed",last_checked_at:new Date().toISOString(),error:"Domain DNS does not resolve."}).eq("id",domain.id);return Response.json({ok:false,status:"failed",error:"Domain DNS does not resolve."}); }
    let tlsOk=false;
    try { const result=await fetch("https://"+domain.hostname+"/api/health",{redirect:"manual",signal:AbortSignal.timeout(7000)});tlsOk=result.ok; } catch {}
    const status=tlsOk?"active":"tls_pending";
    const update=await client.from("site_domains").update({status,last_checked_at:new Date().toISOString(),error:tlsOk?null:"HTTPS is not ready yet."}).eq("id",domain.id);
    if(update.error)throw new SiteError("Could not save the domain status.",503);
    return Response.json({ok:tlsOk,status,error:tlsOk?null:"HTTPS is not ready yet."});
  });
}

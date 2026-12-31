import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const SITE_BUCKET = process.env.SITE_STORAGE_BUCKET || "nodemia-sites";
const RESERVED = new Set(["www","app","api","admin","mail","support","help","status","blog","static","assets","cdn","login","nodemia"]);
let adminClient;

export class SiteError extends Error {
  constructor(message, status = 500, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
export function responseError(error) {
  const status = Number(error?.status) || 500;
  return Response.json({ error: status >= 500 ? "Website service is temporarily unavailable." : error.message, ...(error?.extra || {}) }, { status });
}
export function admin() {
  if (adminClient) return adminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new SiteError("Website publishing is not configured.",503);
  adminClient = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  return adminClient;
}
const hash=value=>createHash("sha256").update(String(value)).digest("hex");
function ip(request) { return (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown").split(",")[0].trim().slice(0,96); }
async function rateLimit(client,bucket,max,seconds) {
  const {data,error}=await client.rpc("consume_site_rate_limit",{p_bucket:hash(bucket),p_max_hits:max,p_window_seconds:seconds});
  if(error) throw new SiteError("Website rate limiter is unavailable.",503);
  if(data!==true) throw new SiteError("Too many requests. Try again later.",429);
}
export async function requireUser(request,scope,max=20,seconds=60) {
  const client=admin();
  await rateLimit(client,"ip:"+scope+":"+ip(request),Math.max(30,max*3),seconds);
  const authorization=request.headers.get("authorization")||"";
  if(!authorization.startsWith("Bearer ")) throw new SiteError("Sign in to manage your website.",401);
  const {data,error}=await client.auth.getUser(authorization.slice(7).trim());
  if(error||!data?.user) throw new SiteError("Your session has expired.",401);
  await rateLimit(client,"owner:"+scope+":"+data.user.id,max,seconds);
  return {client,user:data.user};
}
export async function publicClient(request,scope) {
  const client=admin(); await rateLimit(client,"public:"+scope+":"+ip(request),90,60); return client;
}
export async function jsonBody(request,maxBytes=1024*1024) {
  const declaredLength=Number(request.headers.get("content-length")||0);
  if(Number.isFinite(declaredLength)&&declaredLength>maxBytes) throw new SiteError("Request body too large.",413);
  const reader=request.body?.getReader?.();
  if(!reader) throw new SiteError("A valid JSON body is required.",400);
  const chunks=[];
  let totalBytes=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      totalBytes+=value?.byteLength||0;
      if(totalBytes>maxBytes){
        await reader.cancel().catch(()=>{});
        throw new SiteError("Request body too large.",413);
      }
      if(value)chunks.push(value);
    }
  }catch(error){
    if(error instanceof SiteError)throw error;
    throw new SiteError("A valid JSON body is required.",400);
  }
  const bytes=new Uint8Array(totalBytes);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try {
    const value=JSON.parse(new TextDecoder().decode(bytes));
    if(!value||typeof value!=="object"||Array.isArray(value))throw new Error();
    return value;
  }catch{
    throw new SiteError("A valid JSON body is required.",400);
  }
}
export const clean=(value,max=500)=>String(value??"").replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,max);
export function slugValid(value) {
  const slug=String(value||"").toLowerCase().trim();
  return slug.length>=3&&slug.length<=30&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])$/.test(slug)&&!RESERVED.has(slug)?slug:"";
}
export function https(value) {
  try { const u=new URL(String(value||"")); return u.protocol==="https:"&&!u.username&&!u.password&&u.hostname!=="localhost"?u.toString():""; }
  catch { return ""; }
}
export function normalizeDesign(value={}) {
  const raw=value&&typeof value==="object"?value:{},p=raw.profile||{},s=raw.seo||{};
  const allowed=new Set(["profile","about","posts","catalogue","contact"]);
  return {
    version:1,
    sections:[...new Set((Array.isArray(raw.sections)?raw.sections:["profile","about","posts","catalogue","contact"]).filter(x=>allowed.has(x)))],
    profile:{
      displayName:clean(p.displayName,80),username:clean(p.username,30).toLowerCase().replace(/[^a-z0-9_]/g,""),
      bio:clean(p.bio,500),avatarUrl:https(p.avatarUrl),website:https(p.website),websiteInvalid:!!p.website&&!https(p.website),
      accountType:p.accountType==="Business"?"Business":"Person"
    },
    seo:{title:clean(s.title||p.displayName,120),description:clean(s.description||p.bio,320),indexable:s.indexable===true}
  };
}
function isPrivate(address) {
  if(isIP(address)===4){const [a,b]=address.split(".").map(Number);return a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a>=224||a===100&&b>=64&&b<=127;}
  const v=address.toLowerCase();return v==="::"||v==="::1"||v.startsWith("fc")||v.startsWith("fd")||v.startsWith("fe8")||v.startsWith("fe9")||v.startsWith("fea")||v.startsWith("feb")||v.startsWith("::ffff:127.");
}
export async function reachableHttps(value) {
  const normalized=https(value); if(!normalized)return false;
  try {
    const url=new URL(normalized),addresses=await lookup(url.hostname,{all:true});
    if(!addresses.length||addresses.some(x=>isPrivate(x.address)))return false;
    const response=await fetch(url,{method:"HEAD",redirect:"manual",signal:AbortSignal.timeout(3500)});
    return response.status>=200&&response.status<400;
  } catch { return false; }
}
export function siteUrl(slug,request) {
  const base=String(process.env.PUBLIC_BASE_DOMAIN||"").trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/+$/,"");
  if(base)return "https://"+slug+"."+base;
  const host=String(process.env.APP_HOST||process.env.RENDER_EXTERNAL_HOSTNAME||process.env.VERCEL_URL||new URL(request.url).host).replace(/^https?:\/\//,"").split("/")[0].split(":")[0].toLowerCase();
  return "https://"+host+"/s/"+encodeURIComponent(slug);
}
export function hostName(request) { return String(request.headers.get("host")||new URL(request.url).host).split(":")[0].toLowerCase(); }
function headers(html,id,protocol) {
  return new Headers({
    "content-type":"text/html; charset=utf-8",
    "cache-control":"public, max-age=60, stale-while-revalidate=300",
    "etag":'"'+hash(id+":"+html)+'"',
    "x-content-type-options":"nosniff",
    "referrer-policy":"strict-origin-when-cross-origin",
    "content-security-policy":"default-src 'self'; img-src 'self' https: data:; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https:"
  ,...(protocol==="https:"?{"strict-transport-security":"max-age=31536000; includeSubDomains"}:{})});
}
async function serve(client,site,request) {
  if(site.status==="unpublished"||site.status==="suspended")return new Response("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>Website unavailable</title><body><h1>This website is not available.</h1></body></html>",{status:410,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'","x-content-type-options":"nosniff"}});
  if(site.status!=="live"||!site.live_version_id)return new Response("Website not found.",{status:404});
  const {data:version,error}=await client.from("site_versions").select("id,html_key").eq("id",site.live_version_id).eq("site_id",site.id).maybeSingle();
  if(error||!version)return new Response("Published page not found.",{status:404});
  const {data:blob,error:downloadError}=await client.storage.from(SITE_BUCKET).download(version.html_key);
  if(downloadError||!blob)return new Response("Published page temporarily unavailable.",{status:503});
  const html=await blob.text(),responseHeaders=headers(html,version.id,new URL(request.url).protocol);
  if(request.headers.get("if-none-match")===responseHeaders.get("etag"))return new Response(null,{status:304,headers:responseHeaders});
  return new Response(request.method==="HEAD"?null:html,{status:200,headers:responseHeaders});
}
async function oldSlugRedirect(client,slug,request) {
  const {data}=await client.from("site_slug_redirects").select("new_slug").eq("old_slug",slug).gt("expires_at",new Date().toISOString()).maybeSingle();
  return data?.new_slug?new Response(null,{status:301,headers:{location:siteUrl(data.new_slug,request),"cache-control":"public, max-age=60"}}):null;
}
export async function serveSlug(request,rawSlug) {
  try {
    const client=await publicClient(request,"slug"),slug=String(rawSlug||"").toLowerCase();
    const {data,error}=await client.from("sites").select("id,slug,status,live_version_id").eq("slug",slug).maybeSingle();
    if(error)throw new SiteError("Website lookup failed.",503);
    if(!data)return await oldSlugRedirect(client,slug,request)||new Response("Website not found.",{status:404});
    return await serve(client,data,request);
  } catch(error) { return responseError(error); }
}
export async function serveHost(request) {
  try {
    const client=await publicClient(request,"host"),host=hostName(request);
    const base=String(process.env.PUBLIC_BASE_DOMAIN||"").trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/+$/,"");
    let site=null;
    if(base&&host.endsWith("."+base)){
      const slug=host.slice(0,-(base.length+1));
      if(slug&&!slug.includes(".")){
        const result=await client.from("sites").select("id,slug,status,live_version_id").eq("slug",slug).maybeSingle();
        if(result.error)throw new SiteError("Website lookup failed.",503);
        site=result.data;
        if(!site){const redirect=await oldSlugRedirect(client,slug,request);if(redirect)return redirect;}
      }
    } else {
      const domain=await client.from("site_domains").select("site_id").eq("hostname",host).eq("status","active").maybeSingle();
      if(domain.error)throw new SiteError("Domain lookup failed.",503);
      if(domain.data){const result=await client.from("sites").select("id,slug,status,live_version_id").eq("id",domain.data.site_id).maybeSingle();if(result.error)throw new SiteError("Website lookup failed.",503);site=result.data;}
    }
    return site?await serve(client,site,request):new Response("Website not found.",{status:404});
  } catch(error) { return responseError(error); }
}

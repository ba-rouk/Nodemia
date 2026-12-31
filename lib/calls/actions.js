import { createHmac } from "node:crypto";
import { SiteError, responseError, requireUser, jsonBody } from "../sites/server";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIVE=["ringing","accepted"];
function enabled(){if(process.env.FEATURE_CALLS!=="true")throw new SiteError("Calling is not enabled.",404);}
async function iceServers(){
  const domain=String(process.env.METERED_DOMAIN||"").trim().toLowerCase();
  const apiKey=String(process.env.METERED_TURN_API_KEY||"").trim();
  if(!/^[a-z0-9][a-z0-9-]*\\.metered\\.live$/.test(domain)||!apiKey)throw new SiteError("Calling is not configured. Add METERED_DOMAIN and METERED_TURN_API_KEY to the server environment.",503);
  const endpoint=new URL("https://"+domain+"/api/v1/turn/credentials");
  endpoint.searchParams.set("apiKey",apiKey);
  let response;
  try{
    response=await fetch(endpoint,{method:"GET",cache:"no-store",signal:AbortSignal.timeout(10000)});
  }catch{
    throw new SiteError("Could not reach the Metered TURN service.",503);
  }
  if(!response.ok)throw new SiteError(response.status===401?"Metered rejected the TURN API key. Check METERED_TURN_API_KEY.":"Could not load TURN servers from Metered.",503);
  let servers;
  try{servers=await response.json();}catch{
    throw new SiteError("Metered returned an invalid TURN server response.",503);
  }
  if(!Array.isArray(servers)||!servers.length)throw new SiteError("Metered returned no ICE servers.",503);
  const hasAuthenticatedTurn=servers.some(server=>{
    const urls=Array.isArray(server?.urls)?server.urls:[server?.urls];
    return urls.some(url=>typeof url==="string"&&/^turns?:/i.test(url))&&typeof server.username==="string"&&typeof server.credential==="string";
  });
  if(!hasAuthenticatedTurn)throw new SiteError("Metered did not return an authenticated TURN server.",503);
  return servers;
}
async function callForUser(client,id,userId){
  if(!UUID.test(String(id||"")))throw new SiteError("Invalid call id.",400);
  const {data,error}=await client.from("call_sessions").select("*").eq("id",id).or("caller_id.eq."+userId+",callee_id.eq."+userId).maybeSingle();
  if(error)throw new SiteError("Could not load this call.",503);
  if(!data)throw new SiteError("Call not found.",404);return data;
}
async function usernameFor(client,id){
  const {data,error}=await client.from("profiles").select("username").eq("id",id).maybeSingle();
  if(error)throw new SiteError("Could not load the caller profile.",503);return data?.username||"Nodemia user";
}
export async function listCalls(request){
  try{
    enabled();const {client,user}=await requireUser(request,"calls.list",30,60);
    const {error:expireError}=await client.rpc("expire_stale_calls");
    if(expireError)throw new SiteError("Could not refresh call status.",503);
    const {data,error}=await client.from("call_sessions").select("*").or("caller_id.eq."+user.id+",callee_id.eq."+user.id).in("status",ACTIVE).order("created_at",{ascending:false}).limit(10);
    if(error)throw new SiteError("Could not load active calls.",503);
    const calls=await Promise.all((data||[]).map(async row=>({ ...row,otherUserId:row.caller_id===user.id?row.callee_id:row.caller_id,otherUsername:await usernameFor(client,row.caller_id===user.id?row.callee_id:row.caller_id)})));
    return Response.json({calls});
  }catch(error){return responseError(error);}
}
export async function startCall(request){
  try{
    enabled();const {client,user}=await requireUser(request,"calls.start",6,60),body=await jsonBody(request,4096);
    const recipientId=String(body.recipientId||""),type=body.callType==="video"?"video":body.callType==="audio"?"audio":"";
    if(!UUID.test(recipientId)||recipientId===user.id)throw new SiteError("Choose another valid Nodemia account.",422);
    if(!type)throw new SiteError("Choose voice or video calling.",422);
    const {data:recipient,error:recipientError}=await client.from("profiles").select("id,username").eq("id",recipientId).maybeSingle();
    if(recipientError)throw new SiteError("Could not verify the recipient.",503);
    if(!recipient)throw new SiteError("That account is not available for calls.",404);
    const servers=await iceServers();
    const {data,error}=await client.rpc("start_call_session",{p_caller_id:user.id,p_callee_id:recipientId,p_call_type:type});
    if(error)throw new SiteError(error.code==="23505"?"One of you is already in a call.":"The call could not be started.",error.code==="23505"?409:503);
    return Response.json({call:data,otherUsername:recipient.username||"Nodemia user",iceServers:servers},{status:201,headers:{"Cache-Control":"no-store"}});
  }catch(error){return responseError(error);}
}
export async function getCall(request,id){
  try{
    enabled();const {client,user}=await requireUser(request,"calls.read",60,60),call=await callForUser(client,id,user.id);
    const {data:signals,error}=await client.from("call_signals").select("id,sender_id,signal_kind,payload,created_at").eq("call_id",call.id).order("created_at",{ascending:true}).limit(80);
    if(error)throw new SiteError("Could not load call signaling.",503);
    const otherUserId=call.caller_id===user.id?call.callee_id:call.caller_id;
    const servers=await iceServers();
    return Response.json({call,signals:signals||[],otherUserId,otherUsername:await usernameFor(client,otherUserId),iceServers:servers},{headers:{"Cache-Control":"no-store"}});
  }catch(error){return responseError(error);}
}
export async function transitionCall(request,id){
  try{
    enabled();const {client,user}=await requireUser(request,"calls.transition",18,60),body=await jsonBody(request,2048),action=String(body.action||"");
    const call=await callForUser(client,id,user.id);let update=null;
    if(action==="accept"&&call.callee_id===user.id&&call.status==="ringing")update={status:"accepted",accepted_at:new Date().toISOString()};
    else if(action==="reject"&&call.callee_id===user.id&&call.status==="ringing")update={status:"rejected",ended_at:new Date().toISOString(),ended_by:user.id};
    else if(action==="cancel"&&call.caller_id===user.id&&call.status==="ringing")update={status:"cancelled",ended_at:new Date().toISOString(),ended_by:user.id};
    else if(action==="end"&&ACTIVE.includes(call.status)){
      const now=new Date();update={status:"ended",ended_at:now.toISOString(),ended_by:user.id,duration_seconds:call.accepted_at?Math.max(0,Math.floor((now.getTime()-Date.parse(call.accepted_at))/1000)):0};
    }
    if(!update)throw new SiteError("This call can no longer perform that action.",409);
    const {data,error}=await client.from("call_sessions").update(update).eq("id",call.id).eq("status",call.status).select("*").maybeSingle();
    if(error)throw new SiteError("Could not update this call.",503);
    if(!data)throw new SiteError("The call state changed. Refresh and try again.",409);
    return Response.json({call:data});
  }catch(error){return responseError(error);}
}
export async function addCallSignal(request,id){
  try{
    enabled();const {client,user}=await requireUser(request,"calls.signal",120,60),body=await jsonBody(request,32*1024),call=await callForUser(client,id,user.id);
    if(!ACTIVE.includes(call.status))throw new SiteError("This call is no longer active.",409);
    const kind=String(body.kind||"");
    if(!["offer","answer","ice-candidate"].includes(kind))throw new SiteError("Unsupported call signal.",422);
    if(kind==="offer"&&(call.caller_id!==user.id||!ACTIVE.includes(call.status)))throw new SiteError("Only the caller can send the initial offer.",403);
    if(kind==="answer"&&(call.callee_id!==user.id||call.status!=="accepted"))throw new SiteError("Only the accepted recipient can answer.",403);
    const payload=body.payload&&typeof body.payload==="object"&&!Array.isArray(body.payload)?body.payload:null;
    if(!payload)throw new SiteError("Invalid signaling payload.",422);
    if(kind==="ice-candidate"){
      const candidate=String(payload.candidate||"");
      if(candidate.length>2048||(!candidate&&payload.candidate!==null))throw new SiteError("ICE candidate is invalid.",422);
    }else{
      const sdp=String(payload.sdp||"");
      if(!sdp||sdp.length>24000||!["offer","answer"].includes(String(payload.type||"")))throw new SiteError("Session description is invalid.",422);
    }
    const {data,error}=await client.from("call_signals").insert({call_id:call.id,sender_id:user.id,signal_kind:kind,payload}).select("id,created_at").single();
    if(error)throw new SiteError("Could not send signaling data.",503);
    return Response.json({ok:true,signal:data},{status:201});
  }catch(error){return responseError(error);}
}

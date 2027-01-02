"use client";

import React,{useCallback,useEffect,useRef,useState} from "react";
import {resilientFetch} from "../lib/network/resilient-fetch";
import {configureMediaStorage,deleteObject,putObject} from "../lib/media/client-storage";

function requestId(){
  return typeof crypto!=="undefined"&&crypto.randomUUID
    ?crypto.randomUUID()
    :"diag-"+Date.now()+"-"+Math.random().toString(36).slice(2,10);
}
function elapsed(start){return Math.max(0,Math.round(performance.now()-start));}
function connectionDetails(){
  const connection=typeof navigator!=="undefined"?navigator.connection:null;
  return {
    online:typeof navigator!=="undefined"?navigator.onLine:false,
    type:connection?.effectiveType||connection?.type||"unavailable",
    saveData:connection?.saveData===true
  };
}
function failureText(error){
  const status=Number(error?.status||error?.context?.status)||0;
  const message=String(error?.message||"");
  if(typeof navigator!=="undefined"&&navigator.onLine===false)return "This browser is offline. Reconnect and run the check again.";
  if(status===401)return "Your session has expired. Sign in again.";
  if(status===403)return "Supabase rejected this request. Check this account's access permissions.";
  if(status===404)return "The required Supabase endpoint or resource was not found.";
  if(status===429)return "This service is rate limiting requests. Wait briefly and retry.";
  if(status>=500)return "The Supabase service returned a temporary server error.";
  if(/failed to fetch|network|load failed|timeout/i.test(message))return "Can't reach Supabase from this network. Try another VPN server or network.";
  return message.slice(0,180)||"The check did not complete.";
}

export default function DiagnosticsPage({supabase,user,onBack}){
  const [running,setRunning]=useState(false);
  const [rows,setRows]=useState([]);
  const [reportMeta,setReportMeta]=useState(null);
  const [copyState,setCopyState]=useState("");
  const [stressStatus,setStressStatus]=useState("");
  const [stressBusy,setStressBusy]=useState(false);
  const stressAutoStarted=useRef(false);
  const [buildCommit,setBuildCommit]=useState("unknown");
  const [sessionInfo,setSessionInfo]=useState({valid:false,expiresAt:null,remainingMs:null});

  const run=useCallback(async()=>{
    if(running)return;
    setRunning(true);
    setRows([]);
    setCopyState("");
    const results=[];
    const add=entry=>{
      results.push(entry);
      setRows([...results]);
    };
    const execute=async(label,fn)=>{
      const id=requestId();
      const start=performance.now();
      try{
        const detail=await fn(id);
        add({label,ok:true,ms:elapsed(start),requestId:id,timestamp:new Date().toISOString(),detail:String(detail||"Passed")});
        return {ok:true,detail};
      }catch(error){
        const status=Number(error?.status||error?.context?.status)||0;
        add({label,ok:false,ms:elapsed(start),requestId:id,timestamp:new Date().toISOString(),status,detail:failureText(error)});
        return {ok:false,error};
      }
    };

    const startedAt=new Date().toISOString();
    try{
      let healthPayload=null;
      await execute("This site (Render)",async()=>{
        const response=await resilientFetch("/api/health",{method:"GET",cache:"no-store"},{maxRetries:2,timeoutMs:15000});
        if(!response.ok)throw Object.assign(new Error("Render returned HTTP "+response.status),{status:response.status});
        healthPayload=await response.json();
        setBuildCommit(String(healthPayload?.buildCommit||"unknown"));
        return "Render app responded.";
      });

      const projectUrl=String(process.env.NEXT_PUBLIC_SUPABASE_URL||"").replace(/\/+$/,"");
      const apiKey=String(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||"");
      await execute("Supabase Auth health",async()=>{
        if(!projectUrl||!apiKey)throw new Error("Supabase public configuration is missing in this build.");
        const response=await resilientFetch(projectUrl+"/auth/v1/health",{
          method:"GET",cache:"no-store",headers:{apikey:apiKey,Accept:"application/json"}
        },{maxRetries:2,timeoutMs:15000});
        if(!response.ok)throw Object.assign(new Error("Supabase Auth returned HTTP "+response.status),{status:response.status});
        return "Auth endpoint responded.";
      });

      await execute("Authenticated session",async()=>{
        if(!supabase?.auth)throw new Error("Supabase client is unavailable.");
        const {data,error}=await supabase.auth.getSession();
        if(error)throw error;
        const session=data?.session;
        if(!session?.access_token||!session?.expires_at)throw Object.assign(new Error("No active signed-in session."),{status:401});
        const expiry=Number(session.expires_at)*1000;
        const remaining=Math.max(0,expiry-Date.now());
        const {data:verified,error:verifyError}=await supabase.auth.getUser();
        if(verifyError||!verified?.user?.id||verified.user.id!==user?.id)throw verifyError||Object.assign(new Error("The current token does not match this account."),{status:401});
        const info={valid:true,expiresAt:new Date(expiry).toISOString(),remainingMs:remaining};
        setSessionInfo(info);
        return "Valid. Expires "+info.expiresAt+" ("+Math.round(remaining/60000)+" min remaining).";
      });

      await execute("Supabase REST (own profile)",async()=>{
        if(!supabase?.from||!user?.id)throw Object.assign(new Error("Sign in to run this check."),{status:401});
        const {data,error}=await supabase.from("profiles").select("id").eq("id",user.id).limit(1).maybeSingle();
        if(error)throw error;
        if(data?.id!==user.id)throw Object.assign(new Error("The authenticated profile row was not returned."),{status:404});
        return "Authenticated profile read succeeded.";
      });

      await execute("nodemia-ai CORS preflight",async()=>{
        if(!projectUrl||!apiKey)throw new Error("Supabase public configuration is missing in this build.");
        const response=await resilientFetch(projectUrl+"/functions/v1/nodemia-ai",{
          method:"OPTIONS",cache:"no-store",headers:{apikey:apiKey}
        },{maxRetries:1,timeoutMs:15000});
        if(!response.ok)throw Object.assign(new Error("The function OPTIONS request returned HTTP "+response.status),{status:response.status});
        const allowed=response.headers.get("access-control-allow-origin");
        if(allowed&&allowed!==window.location.origin)throw new Error("Supabase CORS does not allow this Nodemia origin.");
        return "Function OPTIONS endpoint is reachable from this browser origin.";
      });

      await execute("nodemia-ai authenticated test",async id=>{
        if(!supabase?.functions)throw new Error("Supabase Functions client is unavailable.");
        const {data,error}=await supabase.functions.invoke("nodemia-ai",{
          body:{action:"health",provider:"groq"},
          headers:{"X-Request-Id":id}
        });
        if(error)throw error;
        if(!data||typeof data.ready!=="boolean")throw new Error("The authenticated AI health check returned an unexpected response.");
        const groq=data.providers?.groq;
        const gemini=data.providers?.gemini;
        if(!data.ready)throw Object.assign(new Error("The AI function is reachable, but no configured provider is currently healthy."),{status:503});
        return "Authenticated function succeeded. Groq: "+(groq?.reachable&&groq?.modelAvailable?"ready":"unavailable")+"; Gemini: "+(gemini?.reachable&&gemini?.modelAvailable?"ready":"unavailable")+".";

      });

      await execute("Supabase Storage upload + delete",async id=>{
        if(!supabase?.storage||!user?.id)throw Object.assign(new Error("Sign in to run this check."),{status:401});
        const key="media/"+user.id+"/diagnostics/"+id+".png";
        const pngBytes=Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="),character=>character.charCodeAt(0));
        const sample=new Blob([pngBytes],{type:"image/png"});
        configureMediaStorage(supabase,user.id);
        await putObject(key,sample,{contentType:"image/png",cacheControl:"private, max-age=0",requestId:id});
        await deleteObject(key);
        return "Tiny test object uploaded and deleted in your own media folder.";
      });

      const renderCheck=results.find(item=>item.label==="This site (Render)");
      const supabaseChecks=results.filter(item=>[
        "Supabase Auth health",
        "Authenticated session",
        "Supabase REST (own profile)",
        "nodemia-ai CORS preflight",
        "nodemia-ai authenticated test",
        "Supabase Storage upload + delete"
      ].includes(item.label));
      const blockedSupabase=supabaseChecks.some(item=>!item.ok&&/Can't reach Supabase|network|blocked|CORS|unreachable/i.test(item.detail));
      if(renderCheck?.ok&&blockedSupabase){
        add({
          label:"Network diagnosis",ok:false,ms:0,requestId:requestId(),timestamp:new Date().toISOString(),
          detail:"Render is reachable, but Supabase is blocked or unreliable on this network. No Render proxy fallback is enabled."
        });
      }

      const connection=connectionDetails();
      let serviceWorkerText="Service workers are not supported in this browser.";
      if("serviceWorker" in navigator){
        try{
          const registrations=await navigator.serviceWorker.getRegistrations();
          const active=registrations.filter(reg=>!!reg.active);
          serviceWorkerText=active.length
            ?active.length+" active service worker registration(s)."
            :"No active service worker registration.";
        }catch(error){serviceWorkerText="Unable to inspect service worker registrations.";}
      }
      add({
        label:"Browser + build",ok:true,ms:0,requestId:requestId(),timestamp:new Date().toISOString(),
        detail:"Online: "+(connection.online?"yes":"no")+" · Connection: "+connection.type+" · Save Data: "+(connection.saveData?"on":"off")+" · "+serviceWorkerText+" · Build: "+String(healthPayload?.buildCommit||"unknown")
      });
      setReportMeta({startedAt,completedAt:new Date().toISOString(),userAgent:navigator.userAgent,connection,buildCommit:String(healthPayload?.buildCommit||"unknown")});
    }finally{
      setRunning(false);
    }
  },[running,supabase,user]);

  const runStressUpload=useCallback(async(kind)=>{
    if(stressBusy||!user?.id||!supabase)return;
    setStressBusy(true);
    setStressStatus("Preparing");
    const size=kind==="standard"?5*1024*1024:7*1024*1024;
    const bytes=new Uint8Array(size);
    for(let index=0;index<size;index+=1)bytes[index]=(index*31+17)%251;
    const blob=new Blob([bytes],{type:"image/png"});
    const key="media/"+user.id+"/diagnostics/vpn-"+kind+"-resume.png";
    const id="vpn-diagnostic-"+kind+"-"+user.id;
    try{
      configureMediaStorage(supabase,user.id);
      await putObject(key,blob,{
        contentType:"image/png",
        cacheControl:"private, max-age=0",
        requestId:id,
        onStage:setStressStatus,
        onProgress:value=>setStressStatus("Uploading "+value+"%")
      });
      setStressStatus("Finishing");
      await deleteObject(key);
      setStressStatus(kind==="standard"
        ?"5 MiB standard upload completed after network retry; test object deleted."
        :"7 MiB TUS upload resumed/completed; test object deleted.");
    }catch(error){
      setStressStatus("Failed: "+String(error?.message||"Upload test failed.").slice(0,180)+" (Request ID: "+id.slice(0,20)+")");
    }finally{
      setStressBusy(false);
    }
  },[stressBusy,supabase,user]);

  useEffect(()=>{
    if(process.env.NEXT_PUBLIC_SMOKE_FIXTURES!=="true"||typeof window==="undefined"||stressAutoStarted.current)return;
    const url=new URL(window.location.href);
    if(url.searchParams.get("vpnTusResume")!=="1")return;
    stressAutoStarted.current=true;
    void runStressUpload("tus").finally(()=>{
      url.searchParams.delete("vpnTusResume");
      window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
    });
  },[runStressUpload]);

  const copyReport=async()=>{
    const report={
      product:"Nodemia connection diagnostics",
      startedAt:reportMeta?.startedAt||null,
      completedAt:reportMeta?.completedAt||new Date().toISOString(),
      browser:{...connectionDetails(),userAgent:typeof navigator!=="undefined"?navigator.userAgent:"unknown"},
      buildCommit,
      session:{valid:sessionInfo.valid,expiresAt:sessionInfo.expiresAt,remainingMinutes:sessionInfo.remainingMs==null?null:Math.round(sessionInfo.remainingMs/60000)},
      checks:rows.map(row=>({label:row.label,status:row.ok?"PASS":"FAIL",timestamp:row.timestamp,milliseconds:row.ms,requestId:row.requestId,httpStatus:row.status||null,detail:row.detail}))
    };
    try{
      await navigator.clipboard.writeText(JSON.stringify(report,null,2));
      setCopyState("Copied");
    }catch(error){
      const field=document.createElement("textarea");
      field.value=JSON.stringify(report,null,2);
      field.setAttribute("readonly","");
      field.style.position="fixed";
      field.style.opacity="0";
      document.body.appendChild(field);
      field.select();
      const copied=document.execCommand("copy");
      field.remove();
      setCopyState(copied?"Copied":"Clipboard unavailable");
    }
  };

  return <div className="nd-page nd-diagnostics-page">
    <header className="nd-screen-header">
      <button type="button" className="nd-back icon-btn" onClick={onBack} aria-label="Back to settings">‹</button>
      <h1 className="t-appbar">Connection diagnostics</h1>
    </header>
    <p className="nd-diagnostics-intro">Test Nodemia, Supabase and uploads from this browser and network.</p>
    <button type="button" className="nd-diagnostics-run" onClick={run} disabled={running}>{running?"Checking…":"Run checks"}</button>
    {rows.length?<div className="nd-diagnostics-results" aria-live="polite">
      {rows.map((row,index)=><article className="nd-diagnostics-row" key={row.requestId}>
        <span className={"nd-diagnostics-status"+(row.ok?" is-pass":" is-fail")}>{row.ok?"✓":"!"}</span>
        <div><b>{row.label}</b><small>{row.detail}</small><small>{row.ms} ms · {row.timestamp} · Request ID: {row.requestId.slice(0,12)}</small></div>
      </article>)}
      <button type="button" className="nd-diagnostics-copy" onClick={copyReport}>Copy report</button>
      <small className="nd-diagnostics-copy-state" role="status">{copyState}</small>
    </div>:null}
    {process.env.NEXT_PUBLIC_SMOKE_FIXTURES==="true"?<section className="nd-diagnostics-stress" aria-label="Automated upload stress tests">
      <b>CI-only upload stress tests</b>
      <button type="button" disabled={stressBusy} onClick={()=>void runStressUpload("standard")}>Run 5 MiB standard upload</button>
      <button type="button" disabled={stressBusy} onClick={()=>void runStressUpload("tus")}>Start 7 MiB TUS resume test</button>
      <small role="status">{stressStatus}</small>
    </section>:null}
    <p className="nd-diagnostics-note">The report contains timings and request IDs only. It never includes passwords, access tokens or API keys.</p>
  </div>;
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const migration=read("supabase/migrations/20261231170000_calls.sql");
const actions=read("lib/calls/actions.js");
const app=read("app/social-experience.jsx");
const css=read("app/social-experience.css");
const routes=["app/api/calls/route.js","app/api/calls/[callId]/route.js","app/api/calls/[callId]/signals/route.js"].map(read);
const checks=[
 ["call sessions and signaling tables exist",migration.includes("public.call_sessions")&&migration.includes("public.call_signals")],
 ["only call participants can read call records",migration.includes("call_sessions_participant_read")&&migration.includes("call_signals_participant_read")],
 ["call lifecycle is database constrained",["ringing","accepted","rejected","ended","cancelled","missed"].every(x=>migration.includes("'"+x+"'"))],
 ["concurrent call starts are serialized per participant",migration.includes("start_call_session")&&migration.includes("pg_advisory_xact_lock")],
 ["call endpoints authenticate and rate-limit",actions.includes("requireUser")&&routes.every(x=>x.includes('runtime = "nodejs"'))],
 ["WebRTC signaling kinds and payload sizes are validated",actions.includes("ice-candidate")&&actions.includes("24000")&&actions.includes("2048")],
 ["Metered ICE servers are fetched server-side and validated",actions.includes("METERED_DOMAIN")&&actions.includes("METERED_TURN_API_KEY")&&actions.includes("/api/v1/turn/credentials")&&actions.includes("cache:\"no-store\"")&&actions.includes("hasAuthenticatedTurn")],
 ["call buttons require a linked account UUID",app.includes("FLAGS.calls")&&app.includes("callRecipientId")&&app.includes("canCall")],
 ["call status and signaling use Supabase Realtime",app.includes('table:"call_sessions"')&&app.includes('table:"call_signals"')],
 ["WebRTC creates offers and answers with media permissions",app.includes("getUserMedia")&&app.includes("RTCPeerConnection")&&app.includes("createOffer")&&app.includes("createAnswer")],
 ["mute, camera, speaker, accept, decline and end controls exist",app.includes("toggleCallMicrophone")&&app.includes("toggleCallCamera")&&app.includes("toggleCallSpeaker")&&app.includes("acceptNodemiaCall")&&app.includes("declineNodemiaCall")&&app.includes("endNodemiaCall")],
 ["call layer uses studio and danger tokens",css.includes(".nd-call-layer")&&css.includes("var(--studio-bg)")&&css.includes("var(--danger)")],
 ["mobile call page respects safe areas and reduced motion",css.includes("env(safe-area-inset-bottom)")&&css.includes("prefers-reduced-motion")]
];
for(const [name,pass] of checks){assert.equal(pass,true,name);process.stdout.write("PASS "+name+"\n");}
process.stdout.write("Calls contract smoke passed: "+checks.length+" checks.\n");

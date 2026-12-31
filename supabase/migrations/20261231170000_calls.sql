-- Authenticated one-to-one voice/video calls and private WebRTC signaling.
create table if not exists public.call_sessions (
 id uuid primary key default gen_random_uuid(),
 caller_id uuid not null references auth.users(id) on delete cascade,
 callee_id uuid not null references auth.users(id) on delete cascade,
 call_type text not null check(call_type in ('audio','video')),
 status text not null default 'ringing' check(status in ('ringing','accepted','rejected','ended','cancelled','missed')),
 created_at timestamptz not null default now(),accepted_at timestamptz,ended_at timestamptz,
 ended_by uuid references auth.users(id) on delete set null,
 duration_seconds integer not null default 0 check(duration_seconds>=0),
 constraint call_sessions_no_self_call check(caller_id<>callee_id)
);
create index if not exists call_sessions_caller_recent_idx on public.call_sessions(caller_id,created_at desc);
create index if not exists call_sessions_callee_recent_idx on public.call_sessions(callee_id,created_at desc);
create index if not exists call_sessions_active_caller_idx on public.call_sessions(caller_id,status) where status in ('ringing','accepted');
create index if not exists call_sessions_active_callee_idx on public.call_sessions(callee_id,status) where status in ('ringing','accepted');
create table if not exists public.call_signals(
 id uuid primary key default gen_random_uuid(),call_id uuid not null references public.call_sessions(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 signal_kind text not null check(signal_kind in ('offer','answer','ice-candidate')),payload jsonb not null,created_at timestamptz not null default now()
);
create index if not exists call_signals_call_created_idx on public.call_signals(call_id,created_at);
alter table public.call_sessions enable row level security;
alter table public.call_signals enable row level security;
revoke all on public.call_sessions,public.call_signals from public,anon,authenticated;
grant select on public.call_sessions,public.call_signals to authenticated;
drop policy if exists call_sessions_participant_read on public.call_sessions;
create policy call_sessions_participant_read on public.call_sessions for select to authenticated
using((select auth.uid())=caller_id or (select auth.uid())=callee_id);
drop policy if exists call_signals_participant_read on public.call_signals;
create policy call_signals_participant_read on public.call_signals for select to authenticated
using(exists(select 1 from public.call_sessions c where c.id=call_id and ((select auth.uid())=c.caller_id or (select auth.uid())=c.callee_id)));

create or replace function public.expire_stale_calls()
returns integer language plpgsql security definer set search_path=public,pg_temp
as $function$
declare v_count integer;
begin
 if auth.role()<>'service_role' then raise exception 'Server authorization required'; end if;
 update public.call_sessions set status='missed',ended_at=now()
 where status='ringing' and created_at<now()-interval '60 seconds';
 get diagnostics v_count=row_count;return v_count;
end;$function$;
revoke all on function public.expire_stale_calls() from public,anon,authenticated;
grant execute on function public.expire_stale_calls() to service_role;

create or replace function public.start_call_session(p_caller_id uuid,p_callee_id uuid,p_call_type text)
returns public.call_sessions language plpgsql security definer set search_path=public,pg_temp
as $function$
declare v_call public.call_sessions%rowtype;
begin
 if auth.role()<>'service_role' then raise exception 'Server authorization required'; end if;
 if p_caller_id=p_callee_id then raise exception 'Cannot call yourself' using errcode='22023'; end if;
 if p_call_type not in ('audio','video') then raise exception 'Invalid call type' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(p_caller_id::text,p_callee_id::text),0));
 perform pg_advisory_xact_lock(hashtextextended(greatest(p_caller_id::text,p_callee_id::text),0));
 update public.call_sessions set status='missed',ended_at=now() where status='ringing' and created_at<now()-interval '60 seconds';
 if exists(select 1 from public.call_sessions where status in ('ringing','accepted') and
   (caller_id in (p_caller_id,p_callee_id) or callee_id in (p_caller_id,p_callee_id))) then
   raise exception 'A participant is already in a call' using errcode='23505';
 end if;
 insert into public.call_sessions(caller_id,callee_id,call_type,status) values(p_caller_id,p_callee_id,p_call_type,'ringing') returning * into v_call;
 return v_call;
end;$function$;
revoke all on function public.start_call_session(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.start_call_session(uuid,uuid,text) to service_role;

do $publication$ begin alter publication supabase_realtime add table public.call_sessions;
exception when duplicate_object then null;when undefined_object then null;end $publication$;
do $publication$ begin alter publication supabase_realtime add table public.call_signals;
exception when duplicate_object then null;when undefined_object then null;end $publication$;

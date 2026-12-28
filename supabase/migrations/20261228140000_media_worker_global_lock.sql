-- Serialize media processing globally across all running Next.js instances.
create table if not exists public.media_worker_locks (
  singleton boolean primary key default true check (singleton = true),
  lock_token uuid,
  locked_at timestamptz
);
alter table public.media_worker_locks enable row level security;
revoke all on table public.media_worker_locks from public, anon, authenticated;

drop function if exists public.claim_next_media_job();
create function public.claim_next_media_job()
returns table(id uuid, media_id text, owner_id uuid, attempts integer, worker_lock_token uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.media_processing_jobs%rowtype;
  v_token uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'Server authorization required'; end if;
  insert into public.media_worker_locks(singleton) values(true) on conflict (singleton) do nothing;
  update public.media_worker_locks l
    set lock_token=gen_random_uuid(), locked_at=now()
    where l.singleton=true
      and (l.locked_at is null or l.locked_at < now() - interval '15 minutes')
    returning l.lock_token into v_token;
  if v_token is null then return; end if;

  select j.* into v_job from public.media_processing_jobs j
   join public.media m on m.id = j.media_id
   where m.status = 'processing'
     and ((j.status = 'queued' and j.available_at <= now())
       or (j.status = 'processing' and j.locked_at < now() - interval '12 minutes'))
   order by j.created_at
   for update of j skip locked limit 1;
  if not found then
    update public.media_worker_locks set lock_token=null,locked_at=null
      where singleton=true and lock_token=v_token;
    return;
  end if;

  update public.media_processing_jobs j
    set status='processing', locked_at=now(), attempts=j.attempts+1, updated_at=now()
    where j.id=v_job.id
    returning * into v_job;
  return query select v_job.id,v_job.media_id,v_job.owner_id,v_job.attempts,v_token;
end;
$$;
revoke all on function public.claim_next_media_job() from public, anon, authenticated;
grant execute on function public.claim_next_media_job() to service_role;

create or replace function public.release_media_worker_lock(p_lock_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_released boolean := false;
begin
  if auth.role() <> 'service_role' then raise exception 'Server authorization required'; end if;
  update public.media_worker_locks
    set lock_token=null,locked_at=null
    where singleton=true and lock_token=p_lock_token;
  v_released := found;
  return v_released;
end;
$$;
revoke all on function public.release_media_worker_lock(uuid) from public, anon, authenticated;
grant execute on function public.release_media_worker_lock(uuid) to service_role;

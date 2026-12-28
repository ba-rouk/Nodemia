create table if not exists public.media (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  status text not null default 'uploaded'
    check (status in ('uploading', 'uploaded', 'processing', 'ready', 'failed', 'deleted')),
  mime text,
  width integer,
  height integer,
  duration_sec real,
  bytes_original bigint,
  bytes_stored bigint,
  sha256 text,
  variants jsonb not null default '[]'::jsonb,
  poster_key text,
  error text,
  refs integer not null default 0 check (refs >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  object_key text,
  original_key text,
  batch_id text,
  bytes_reserved bigint not null default 0,
  processing_mode text check (processing_mode in ('copied', 'transcoded'))
);

create index if not exists media_owner_idx on public.media(owner_id);
create index if not exists media_status_created_idx on public.media(status, created_at);
create index if not exists media_batch_idx on public.media(owner_id, batch_id) where batch_id is not null;
create unique index if not exists media_owner_hash_idx
  on public.media(owner_id, sha256)
  where sha256 is not null and status <> 'deleted';

alter table public.media enable row level security;

revoke all on table public.media from anon;
revoke insert, update, delete on table public.media from authenticated;
grant select on table public.media to authenticated;

drop policy if exists "Owners can create their media metadata" on public.media;
drop policy if exists "Owners can update their media metadata" on public.media;
drop policy if exists "Owners can delete their media metadata" on public.media;
drop policy if exists "Owners can read their media metadata" on public.media;
create policy "Owners can read their media metadata"
  on public.media for select to authenticated
  using ((select auth.uid()) = owner_id);

create table if not exists public.media_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  media_id text not null references public.media(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists media_jobs_ready_idx
  on public.media_processing_jobs(status, available_at, created_at);
create index if not exists media_jobs_owner_idx
  on public.media_processing_jobs(owner_id, created_at);

alter table public.media_processing_jobs enable row level security;
revoke all on table public.media_processing_jobs from anon, authenticated;

create table if not exists public.media_worker_locks (
  singleton boolean primary key default true check (singleton),
  lock_token uuid,
  locked_at timestamptz
);

alter table public.media_worker_locks enable row level security;
revoke all on table public.media_worker_locks from anon, authenticated;

create or replace function public.adjust_media_refs(p_media_id text, p_delta integer)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_owner uuid := auth.uid();
  v_refs integer;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_delta not in (-1, 1) then raise exception 'Invalid reference adjustment'; end if;
  if p_delta = -1 then
    update public.media m
      set refs = m.refs - 1
      where m.id = p_media_id and m.owner_id = v_owner
        and m.status <> 'deleted' and m.refs > 0
      returning m.refs into v_refs;
    if not found then
      if exists (
        select 1 from public.media m
        where m.id = p_media_id and m.owner_id = v_owner
          and m.status <> 'deleted' and m.refs = 0
      ) then
        raise exception 'Media reference count is already zero';
      end if;
      raise exception 'Media not found';
    end if;
  else
    update public.media m
      set refs = m.refs + 1
      where m.id = p_media_id and m.owner_id = v_owner and m.status <> 'deleted'
      returning m.refs into v_refs;
    if not found then raise exception 'Media not found'; end if;
  end if;
  return v_refs;
end;
$function$;

revoke all on function public.adjust_media_refs(text, integer) from public, anon;
grant execute on function public.adjust_media_refs(text, integer) to authenticated;

create or replace function public.claim_next_media_job()
returns table(id uuid, media_id text, owner_id uuid, attempts integer, worker_lock_token uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_job public.media_processing_jobs%rowtype;
  v_token uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'Server authorization required'; end if;
  insert into public.media_worker_locks(singleton) values(true) on conflict (singleton) do nothing;
  update public.media_worker_locks l
    set lock_token = gen_random_uuid(), locked_at = now()
    where l.singleton = true
      and (l.locked_at is null or l.locked_at < now() - interval '15 minutes')
    returning l.lock_token into v_token;
  if v_token is null then return; end if;

  select j.* into v_job
    from public.media_processing_jobs j
    join public.media m on m.id = j.media_id
    where m.status = 'processing'
      and ((j.status = 'queued' and j.available_at <= now())
        or (j.status = 'processing' and j.locked_at < now() - interval '12 minutes'))
    order by j.created_at
    limit 1 for update of j skip locked;
  if not found then
    update public.media_worker_locks
      set lock_token = null, locked_at = null
      where singleton = true and lock_token = v_token;
    return;
  end if;

  update public.media_processing_jobs j
    set status = 'processing', locked_at = now(), attempts = j.attempts + 1, updated_at = now()
    where j.id = v_job.id
    returning * into v_job;
  return query select v_job.id, v_job.media_id, v_job.owner_id, v_job.attempts, v_token;
end;
$function$;

revoke all on function public.claim_next_media_job() from public, anon, authenticated;
grant execute on function public.claim_next_media_job() to service_role;

create or replace function public.release_media_worker_lock(p_lock_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_released boolean := false;
begin
  if auth.role() <> 'service_role' then raise exception 'Server authorization required'; end if;
  update public.media_worker_locks
    set lock_token = null, locked_at = null
    where singleton = true and lock_token = p_lock_token;
  v_released := found;
  return v_released;
end;
$function$;

revoke all on function public.release_media_worker_lock(uuid) from public, anon, authenticated;
grant execute on function public.release_media_worker_lock(uuid) to service_role;

-- Durable media uploads, video processing queue, owner quotas and reference counts.
alter table public.media
  add column if not exists object_key text,
  add column if not exists original_key text,
  add column if not exists batch_id text,
  add column if not exists bytes_reserved bigint not null default 0;

alter table public.media drop constraint if exists media_status_check;
alter table public.media add constraint media_status_check
  check (status in ('uploading','uploaded','processing','ready','failed','deleted'));

create index if not exists media_owner_batch_idx on public.media(owner_id, batch_id)
  where status <> 'deleted';
create index if not exists media_status_created_idx on public.media(status, created_at);

drop policy if exists "Owners can read their media metadata" on public.media;
drop policy if exists "Owners can insert their media metadata" on public.media;
drop policy if exists "Owners can update their media metadata" on public.media;
drop policy if exists "Owners can delete their media metadata" on public.media;
grant select, insert, update, delete on table public.media to authenticated;
create policy "Owners can read their media metadata" on public.media
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners can insert their media metadata" on public.media
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Owners can update their media metadata" on public.media
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Owners can delete their media metadata" on public.media
  for delete to authenticated using ((select auth.uid()) = owner_id);

create table if not exists public.media_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  media_id text not null unique references public.media(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','failed','done')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists media_jobs_queue_idx on public.media_processing_jobs(status, available_at, created_at);
alter table public.media_processing_jobs enable row level security;
revoke all on table public.media_processing_jobs from anon, authenticated;
grant select, insert, update, delete on table public.media_processing_jobs to authenticated;
create policy "Owners can read media jobs" on public.media_processing_jobs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners can create media jobs" on public.media_processing_jobs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Owners can update media jobs" on public.media_processing_jobs
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create or replace function public.reserve_media(
  p_id text,
  p_kind text,
  p_mime text,
  p_bytes_original bigint,
  p_sha256 text,
  p_object_key text,
  p_original_key text,
  p_batch_id text,
  p_variants jsonb,
  p_reserved_bytes bigint,
  p_quota_bytes bigint
) returns table(id text, status text, object_key text, variants jsonb, duplicate boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_existing public.media%rowtype;
  v_used bigint;
  v_batch_count integer;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_kind not in ('image','video') then raise exception 'Unsupported media kind'; end if;
  if p_bytes_original <= 0 or p_reserved_bytes <= 0 then raise exception 'Invalid media byte count'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));

  if p_sha256 is not null then
    select * into v_existing from public.media m
      where m.owner_id = v_owner and m.sha256 = p_sha256 and m.status <> 'deleted'
      limit 1;
    if found then
      return query select v_existing.id, v_existing.status, v_existing.object_key, v_existing.variants, true;
      return;
    end if;
  end if;

  select count(*) into v_batch_count from public.media m
    where m.owner_id = v_owner and m.batch_id = p_batch_id and m.status <> 'deleted';
  if v_batch_count >= 10 then raise exception 'A post may contain at most 10 media items'; end if;

  select coalesce(sum(coalesce(m.bytes_reserved, m.bytes_stored, 0)),0) into v_used
    from public.media m where m.owner_id = v_owner and m.status <> 'deleted';
  if v_used + p_reserved_bytes > p_quota_bytes then raise exception 'Account media quota exceeded'; end if;

  insert into public.media(id,owner_id,kind,status,mime,bytes_original,bytes_stored,bytes_reserved,sha256,object_key,original_key,batch_id,variants)
    values(p_id,v_owner,p_kind,'uploading',p_mime,p_bytes_original,0,p_reserved_bytes,p_sha256,p_object_key,p_original_key,p_batch_id,coalesce(p_variants,'{}'::jsonb));
  return query select p_id, 'uploading'::text, p_object_key, coalesce(p_variants,'{}'::jsonb), false;
end;
$$;
revoke all on function public.reserve_media(text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) from public, anon;
grant execute on function public.reserve_media(text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) to authenticated;

create or replace function public.claim_next_media_job()
returns table(id uuid, media_id text, owner_id uuid, attempts integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.media_processing_jobs%rowtype;
begin
  select j.* into v_job from public.media_processing_jobs j
   join public.media m on m.id = j.media_id
   where m.status = 'processing'
     and ((j.status = 'queued' and j.available_at <= now())
       or (j.status = 'processing' and j.locked_at < now() - interval '12 minutes'))
   order by j.created_at
   for update skip locked limit 1;
  if not found then return; end if;
  update public.media_processing_jobs j
    set status='processing', locked_at=now(), attempts=j.attempts+1, updated_at=now()
    where j.id=v_job.id
    returning * into v_job;
  return query select v_job.id,v_job.media_id,v_job.owner_id,v_job.attempts;
end;
$$;
revoke all on function public.claim_next_media_job() from public, anon, authenticated;
grant execute on function public.claim_next_media_job() to service_role;

create or replace function public.adjust_media_refs(p_media_id text, p_delta integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_refs integer;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_delta not in (-1,1) then raise exception 'Invalid reference adjustment'; end if;
  update public.media m set refs = greatest(0,m.refs+p_delta)
    where m.id=p_media_id and m.owner_id=v_owner and m.status <> 'deleted'
    returning m.refs into v_refs;
  if not found then raise exception 'Media not found'; end if;
  return v_refs;
end;
$$;
revoke all on function public.adjust_media_refs(text,integer) from public, anon;
grant execute on function public.adjust_media_refs(text,integer) to authenticated;

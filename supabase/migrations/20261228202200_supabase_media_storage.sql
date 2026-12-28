-- Supabase Storage backend for Nodemia media uploads.
-- The bucket is public because these assets are used by public posts, stories and profiles.
-- Upload, listing and deletion remain scoped to the owning authenticated account.

alter table public.media
  add column if not exists object_key text,
  add column if not exists original_key text,
  add column if not exists batch_id text,
  add column if not exists bytes_reserved bigint not null default 0,
  add column if not exists processing_mode text;

alter table public.media drop constraint if exists media_status_check;
alter table public.media add constraint media_status_check
  check (status in ('uploading', 'uploaded', 'processing', 'ready', 'failed', 'deleted'));

alter table public.media drop constraint if exists media_processing_mode_check;
alter table public.media add constraint media_processing_mode_check
  check (processing_mode is null or processing_mode in ('copied', 'transcoded'));

create index if not exists media_owner_idx on public.media(owner_id);
create index if not exists media_status_created_idx on public.media(status, created_at);
create index if not exists media_batch_idx on public.media(owner_id, batch_id) where batch_id is not null;
create unique index if not exists media_owner_hash_idx
  on public.media(owner_id, sha256)
  where sha256 is not null and status <> 'deleted';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'nodemia-media', 'nodemia-media', true, 52428800,
  array[
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'image/svg+xml','image/heic','image/heif',
    'video/mp4','video/webm','video/quicktime','video/x-m4v'
  ]::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types,
    updated_at = now();

drop policy if exists "Nodemia media owners can read object metadata" on storage.objects;
create policy "Nodemia media owners can read object metadata"
on storage.objects for select to authenticated
using (
  bucket_id = 'nodemia-media'
  and (storage.foldername(name))[1] = 'media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia media owners can upload objects" on storage.objects;
create policy "Nodemia media owners can upload objects"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'nodemia-media'
  and (storage.foldername(name))[1] = 'media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia media owners can update objects" on storage.objects;
create policy "Nodemia media owners can update objects"
on storage.objects for update to authenticated
using (
  bucket_id = 'nodemia-media'
  and (storage.foldername(name))[1] = 'media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
)
with check (
  bucket_id = 'nodemia-media'
  and (storage.foldername(name))[1] = 'media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia media owners can delete objects" on storage.objects;
create policy "Nodemia media owners can delete objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'nodemia-media'
  and (storage.foldername(name))[1] = 'media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

-- Keep quota reservations server-controlled while allowing an account to reserve
-- media only for its own auth.uid(). Service-role callers remain supported.
create or replace function public.reserve_media(
  p_owner_id uuid,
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
)
returns table(id text, status text, object_key text, variants jsonb, duplicate boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_owner uuid := p_owner_id;
  v_existing public.media%rowtype;
  v_used bigint;
  v_batch_count integer;
  v_variant jsonb;
  v_account_quota_bytes bigint := 268435456;
begin
  if v_owner is null
     or (auth.role() <> 'service_role' and auth.uid() is distinct from v_owner) then
    raise exception 'Media reservation is not authorized';
  end if;
  if p_kind not in ('image','video') then raise exception 'Unsupported media kind'; end if;
  if p_id is null or length(p_id) < 3 or length(p_id) > 128 then raise exception 'Invalid media id'; end if;
  if p_bytes_original <= 0 or p_reserved_bytes <= 0 then raise exception 'Invalid media byte count'; end if;
  if p_quota_bytes <> v_account_quota_bytes then raise exception 'Invalid storage quota'; end if;
  if coalesce(p_batch_id,'') = '' then raise exception 'A media batch id is required'; end if;
  if split_part(coalesce(p_object_key,''),'/',1) <> 'media'
     or split_part(p_object_key,'/',2) <> v_owner::text then
    raise exception 'Invalid media object path';
  end if;
  if coalesce(p_original_key,'') <> ''
     and (split_part(p_original_key,'/',1) <> 'media'
       or split_part(p_original_key,'/',2) <> v_owner::text) then
    raise exception 'Invalid original media path';
  end if;
  if jsonb_typeof(coalesce(p_variants,'[]'::jsonb)) <> 'array' then
    raise exception 'Media variants must be an array';
  end if;
  for v_variant in select value from jsonb_array_elements(coalesce(p_variants,'[]'::jsonb))
  loop
    if coalesce(v_variant->>'key','') <> ''
       and (split_part(v_variant->>'key','/',1) <> 'media'
         or split_part(v_variant->>'key','/',2) <> v_owner::text) then
      raise exception 'Invalid media variant path';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));

  select * into v_existing from public.media m
    where m.owner_id = v_owner and m.sha256 = p_sha256
      and m.status <> 'deleted'
    limit 1 for update;
  if found then
    if v_existing.status = 'failed' then
      select coalesce(sum(
        case when coalesce(m.bytes_reserved,0) > 0
          then m.bytes_reserved else coalesce(m.bytes_stored,0) end
      ),0) into v_used
      from public.media m
      where m.owner_id = v_owner and m.status <> 'deleted' and m.id <> v_existing.id;
      if v_used + p_reserved_bytes > v_account_quota_bytes then raise exception 'Account media quota exceeded'; end if;
      update public.media m set
        status = 'uploading',
        mime = p_mime,
        bytes_original = p_bytes_original,
        bytes_stored = 0,
        bytes_reserved = p_reserved_bytes,
        object_key = p_object_key,
        original_key = nullif(p_original_key,''),
        batch_id = p_batch_id,
        variants = coalesce(p_variants,'[]'::jsonb),
        error = null
      where m.id = v_existing.id
      returning m.* into v_existing;
      return query select v_existing.id, v_existing.status, v_existing.object_key, v_existing.variants, false;
      return;
    end if;
    return query select v_existing.id, v_existing.status, v_existing.object_key, v_existing.variants, true;
    return;
  end if;

  select * into v_existing from public.media m
    where m.id = p_id and m.owner_id = v_owner
    limit 1 for update;
  if found and v_existing.status <> 'deleted' then
    return query select v_existing.id, v_existing.status, v_existing.object_key, v_existing.variants, true;
    return;
  elsif found then
    select coalesce(sum(
      case when coalesce(m.bytes_reserved,0) > 0
        then m.bytes_reserved else coalesce(m.bytes_stored,0) end
    ),0) into v_used
    from public.media m
    where m.owner_id = v_owner and m.status <> 'deleted';
    if v_used + p_reserved_bytes > v_account_quota_bytes then raise exception 'Account media quota exceeded'; end if;
    update public.media m set
      status = 'uploading', mime = p_mime, bytes_original = p_bytes_original,
      bytes_stored = 0, bytes_reserved = p_reserved_bytes, sha256 = p_sha256,
      object_key = p_object_key, original_key = nullif(p_original_key,''),
      batch_id = p_batch_id, variants = coalesce(p_variants,'[]'::jsonb), error = null
    where m.id = p_id and m.owner_id = v_owner
    returning m.* into v_existing;
    return query select v_existing.id, v_existing.status, v_existing.object_key, v_existing.variants, false;
    return;
  elsif exists(select 1 from public.media m where m.id = p_id) then
    raise exception 'Media id is already owned by another account';
  end if;

  select count(*) into v_batch_count from public.media m
    where m.owner_id = v_owner and m.batch_id = p_batch_id and m.status <> 'deleted';
  if v_batch_count >= 10 then raise exception 'A post may contain at most 10 media items'; end if;

  select coalesce(sum(
    case when coalesce(m.bytes_reserved,0) > 0
      then m.bytes_reserved else coalesce(m.bytes_stored,0) end
  ),0) into v_used
  from public.media m where m.owner_id = v_owner and m.status <> 'deleted';
  if v_used + p_reserved_bytes > v_account_quota_bytes then raise exception 'Account media quota exceeded'; end if;

  insert into public.media(
    id,owner_id,kind,status,mime,bytes_original,bytes_stored,bytes_reserved,
    sha256,object_key,original_key,batch_id,variants
  )
  values(
    p_id,v_owner,p_kind,'uploading',p_mime,p_bytes_original,0,p_reserved_bytes,
    p_sha256,p_object_key,nullif(p_original_key,''),p_batch_id,coalesce(p_variants,'[]'::jsonb)
  );

  return query select p_id, 'uploading'::text, p_object_key, coalesce(p_variants,'[]'::jsonb), false;
end;
$function$;

create or replace function public.complete_media_upload(
  p_media_id text,
  p_bytes_stored bigint,
  p_variants jsonb,
  p_poster_key text,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_owner uuid;
  v_caller uuid := auth.uid();
  v_updated boolean := false;
  v_variant jsonb;
  v_actual_bytes bigint := 0;
  v_expected_objects integer := 0;
  v_found_objects integer := 0;
  v_used_bytes bigint := 0;
begin
  if p_status not in ('ready','uploaded') then raise exception 'Invalid completed media status'; end if;
  if p_bytes_stored < 0 then raise exception 'Invalid stored media size'; end if;
  if jsonb_typeof(coalesce(p_variants,'[]'::jsonb)) <> 'array' then
    raise exception 'Media variants must be an array';
  end if;

  select m.owner_id into v_owner
  from public.media m
  where m.id = p_media_id
  for update;
  if not found then raise exception 'Media reservation not found'; end if;
  if auth.role() <> 'service_role' and v_caller is distinct from v_owner then
    raise exception 'Media completion is not authorized';
  end if;

  for v_variant in select value from jsonb_array_elements(coalesce(p_variants,'[]'::jsonb))
  loop
    if coalesce(v_variant->>'key','') <> ''
       and (split_part(v_variant->>'key','/',1) <> 'media'
         or split_part(v_variant->>'key','/',2) <> v_owner::text) then
      raise exception 'Invalid media variant path';
    end if;
  end loop;
  if coalesce(p_poster_key,'') <> ''
     and (split_part(p_poster_key,'/',1) <> 'media'
       or split_part(p_poster_key,'/',2) <> v_owner::text) then
    raise exception 'Invalid media poster path';
  end if;

  with object_keys as (
    select distinct value->>'key' as key
    from jsonb_array_elements(coalesce(p_variants,'[]'::jsonb))
    where coalesce(value->>'key','') <> ''
    union
    select p_poster_key where coalesce(p_poster_key,'') <> ''
  )
  select count(*), count(o.name), coalesce(sum(coalesce(nullif(o.metadata->>'size','')::bigint,0)),0)
    into v_expected_objects, v_found_objects, v_actual_bytes
  from object_keys k
  left join storage.objects o
    on o.bucket_id = 'nodemia-media' and o.name = k.key;

  if v_expected_objects = 0 or v_expected_objects <> v_found_objects then
    raise exception 'One or more media objects are missing from Storage';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  select coalesce(sum(
    case when coalesce(m.bytes_reserved,0) > 0
      then m.bytes_reserved else coalesce(m.bytes_stored,0) end
  ),0) into v_used_bytes
  from public.media m
  where m.owner_id = v_owner and m.id <> p_media_id and m.status <> 'deleted';
  if v_used_bytes + v_actual_bytes > 268435456 then
    raise exception 'Account media quota exceeded';
  end if;

  update public.media m set
    status = p_status,
    bytes_stored = v_actual_bytes,
    bytes_reserved = 0,
    variants = coalesce(p_variants,'[]'::jsonb),
    poster_key = nullif(p_poster_key,''),
    error = null
  where m.id = p_media_id
    and m.owner_id = v_owner
    and m.status in ('uploading','uploaded','ready','processing');
  v_updated := found;
  if not v_updated then raise exception 'Media reservation not found or no longer active'; end if;
  return v_updated;
end;
$function$;

create or replace function public.fail_media_upload(
  p_media_id text,
  p_error text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_owner uuid := auth.uid();
  v_updated boolean := false;
begin
  if auth.role() <> 'service_role' and v_owner is null then
    raise exception 'Authentication required';
  end if;
  update public.media m set
    status = 'failed',
    bytes_reserved = 0,
    error = left(coalesce(p_error,'Media upload failed.'),500)
  where m.id = p_media_id
    and (auth.role() = 'service_role' or m.owner_id = v_owner)
    and m.status = 'uploading';
  v_updated := found;
  return v_updated;
end;
$function$;

create or replace function public.delete_media_record(p_media_id text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_owner uuid := auth.uid();
  v_updated boolean := false;
begin
  if auth.role() <> 'service_role' and v_owner is null then
    raise exception 'Authentication required';
  end if;
  update public.media m set
    status = 'deleted',
    bytes_reserved = 0
  where m.id = p_media_id
    and (auth.role() = 'service_role' or m.owner_id = v_owner)
    and m.status <> 'deleted'
    and m.refs = 0;
  v_updated := found;
  if not v_updated then raise exception 'Media is missing or still referenced'; end if;
  return v_updated;
end;
$function$;

revoke all on function public.reserve_media(uuid,text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) from public, anon;
grant execute on function public.reserve_media(uuid,text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) to authenticated, service_role;
revoke all on function public.complete_media_upload(text,bigint,jsonb,text,text) from public, anon;
grant execute on function public.complete_media_upload(text,bigint,jsonb,text,text) to authenticated, service_role;
revoke all on function public.fail_media_upload(text,text) from public, anon;
grant execute on function public.fail_media_upload(text,text) to authenticated, service_role;
revoke all on function public.delete_media_record(text) from public, anon;
grant execute on function public.delete_media_record(text) to authenticated, service_role;

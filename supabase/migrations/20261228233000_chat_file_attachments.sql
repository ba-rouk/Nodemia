-- Extend the media store for chat file attachments.
alter table public.media drop constraint if exists media_kind_check;
alter table public.media add constraint media_kind_check
  check (kind in ('image', 'video', 'file'));

update storage.buckets
set file_size_limit = 104857600,
    allowed_mime_types = null,
    updated_at = now()
where id = 'nodemia-media';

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
  if p_kind not in ('image','video','file') then raise exception 'Unsupported media kind'; end if;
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


revoke all on function public.reserve_media(uuid,text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) from public, anon;
grant execute on function public.reserve_media(uuid,text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) to authenticated, service_role;

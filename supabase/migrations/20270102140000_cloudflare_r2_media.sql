-- Store Nodemia media objects in Cloudflare R2; retain Supabase media metadata.
-- Only the authenticated R2 Edge Function can complete a media reservation after
-- verifying every object exists in the R2 bucket and reporting its measured size.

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
  v_updated boolean := false;
  v_variant jsonb;
  v_used_bytes bigint := 0;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Server authorization required';
  end if;
  if p_status not in ('ready','uploaded') then
    raise exception 'Invalid completed media status';
  end if;
  if p_bytes_stored is null or p_bytes_stored <= 0 or p_bytes_stored > 524288000 then
    raise exception 'Invalid stored media size';
  end if;
  if jsonb_typeof(coalesce(p_variants,'[]'::jsonb)) <> 'array' then
    raise exception 'Media variants must be a JSON array';
  end if;
  if jsonb_array_length(coalesce(p_variants,'[]'::jsonb)) < 1
     or jsonb_array_length(coalesce(p_variants,'[]'::jsonb)) > 20 then
    raise exception 'Media variants must contain between 1 and 20 entries';
  end if;

  select m.owner_id into v_owner
  from public.media m
  where m.id = p_media_id
  for update;
  if not found then raise exception 'Media reservation not found'; end if;

  for v_variant in select value from jsonb_array_elements(coalesce(p_variants,'[]'::jsonb))
  loop
    if coalesce(v_variant->>'key','') = ''
       or split_part(v_variant->>'key','/',1) <> 'media'
       or split_part(v_variant->>'key','/',2) <> v_owner::text
       or (v_variant->>'key') like '%//%'
       or (v_variant->>'key') like '%/../%'
       or (v_variant->>'key') like '%/./%' then
      raise exception 'Invalid media variant path';
    end if;
  end loop;

  if coalesce(p_poster_key,'') <> ''
     and (split_part(p_poster_key,'/',1) <> 'media'
       or split_part(p_poster_key,'/',2) <> v_owner::text
       or p_poster_key like '%//%'
       or p_poster_key like '%/../%'
       or p_poster_key like '%/./%') then
    raise exception 'Invalid media poster path';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  select coalesce(sum(
    case when coalesce(m.bytes_reserved,0) > 0
      then m.bytes_reserved else coalesce(m.bytes_stored,0) end
  ),0) into v_used_bytes
  from public.media m
  where m.owner_id = v_owner and m.id <> p_media_id and m.status <> 'deleted';

  if v_used_bytes + p_bytes_stored > 268435456 then
    raise exception 'Account media quota exceeded';
  end if;

  update public.media m set
    status = p_status,
    bytes_stored = p_bytes_stored,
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

revoke all on function public.complete_media_upload(text,bigint,jsonb,text,text) from public, anon, authenticated;
grant execute on function public.complete_media_upload(text,bigint,jsonb,text,text) to service_role;

-- Remove the old Supabase object buckets only when they are still empty.
-- Published website storage remains in nodemia-sites.
do $cleanup$
begin
  if exists (
    select 1 from storage.objects
    where bucket_id in ('nodemia-media','nodemia-chat-files')
  ) then
    raise exception 'Supabase media buckets are not empty; migrate remaining objects before deleting them.';
  end if;
end
$cleanup$;

drop policy if exists "Nodemia media owners can read object metadata" on storage.objects;
drop policy if exists "Nodemia media owners can upload objects" on storage.objects;
drop policy if exists "Nodemia media owners can update objects" on storage.objects;
drop policy if exists "Nodemia media owners can delete objects" on storage.objects;
drop policy if exists "Nodemia chat files owners can read" on storage.objects;
drop policy if exists "Nodemia chat files owners can upload" on storage.objects;
drop policy if exists "Nodemia chat files owners can update" on storage.objects;
drop policy if exists "Nodemia chat files owners can delete" on storage.objects;
drop policy if exists "Nodemia chat media owners can read" on storage.objects;
drop policy if exists "Nodemia chat media owners can upload" on storage.objects;
drop policy if exists "Nodemia chat media owners can update" on storage.objects;
drop policy if exists "Nodemia chat media owners can delete" on storage.objects;

-- Bucket deletion is performed through the Supabase Storage API after cutover.
-- The migration drops legacy object policies but does not bypass Storage's delete guard.

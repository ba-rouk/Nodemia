-- Prevent authenticated clients from bypassing server-side media quotas and queue state.
revoke all on table public.media from anon, authenticated;
grant select on table public.media to authenticated;
drop policy if exists "Owners can insert their media metadata" on public.media;
drop policy if exists "Owners can update their media metadata" on public.media;
drop policy if exists "Owners can delete their media metadata" on public.media;

revoke all on table public.media_processing_jobs from anon, authenticated;

drop function if exists public.reserve_media(text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint);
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
) returns table(id text, status text, object_key text, variants jsonb, duplicate boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := p_owner_id;
  v_existing public.media%rowtype;
  v_used bigint;
  v_batch_count integer;
begin
  if auth.role() <> 'service_role' or v_owner is null then raise exception 'Server authorization required'; end if;
  if p_kind not in ('image','video') then raise exception 'Unsupported media kind'; end if;
  if p_bytes_original <= 0 or p_reserved_bytes <= 0 then raise exception 'Invalid media byte count'; end if;
  if p_quota_bytes < 1 or p_quota_bytes > 1099511627776 then raise exception 'Invalid storage quota'; end if;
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

  select coalesce(sum(case when coalesce(m.bytes_reserved,0)>0 then m.bytes_reserved else coalesce(m.bytes_stored,0) end),0) into v_used
    from public.media m where m.owner_id = v_owner and m.status <> 'deleted';
  if v_used + p_reserved_bytes > p_quota_bytes then raise exception 'Account media quota exceeded'; end if;

  insert into public.media(id,owner_id,kind,status,mime,bytes_original,bytes_stored,bytes_reserved,sha256,object_key,original_key,batch_id,variants)
    values(p_id,v_owner,p_kind,'uploading',p_mime,p_bytes_original,0,p_reserved_bytes,p_sha256,p_object_key,p_original_key,p_batch_id,coalesce(p_variants,'{}'::jsonb));
  return query select p_id, 'uploading'::text, p_object_key, coalesce(p_variants,'{}'::jsonb), false;
end;
$$;
revoke all on function public.reserve_media(uuid,text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) from public, anon, authenticated;
grant execute on function public.reserve_media(uuid,text,text,text,bigint,text,text,text,text,jsonb,bigint,bigint) to service_role;

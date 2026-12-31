-- Private, owner-scoped data for published Nodemia websites.
create table if not exists public.sites (
  id text primary key,
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique,
  draft_slug text,
  status text not null default 'draft' check (status in ('draft','live','unpublished','suspended')),
  live_version_id text,
  indexable boolean not null default false,
  seo jsonb not null default '{}'::jsonb,
  draft_design jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint sites_slug_format check (slug ~ '^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$')
);
create table if not exists public.site_versions (
  id text primary key,
  site_id text not null references public.sites(id) on delete cascade,
  design jsonb not null,
  html_key text not null,
  summary text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists site_versions_site_created_idx on public.site_versions(site_id,created_at desc);
alter table public.sites drop constraint if exists sites_live_version_fk;
alter table public.sites add constraint sites_live_version_fk
  foreign key (live_version_id) references public.site_versions(id) on delete set null deferrable initially deferred;

create table if not exists public.site_domains (
  id text primary key,
  site_id text not null references public.sites(id) on delete cascade,
  hostname text not null unique,
  status text not null default 'pending' check (status in ('pending','dns_verified','tls_pending','active','failed','removed')),
  verify_token text not null,
  last_checked_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists site_domains_site_status_idx on public.site_domains(site_id,status);

create table if not exists public.site_slug_redirects (
  old_slug text primary key,
  site_id text not null references public.sites(id) on delete cascade,
  new_slug text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists site_slug_redirects_expiry_idx on public.site_slug_redirects(expires_at);

create table if not exists public.site_publish_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  unique(owner_id,idempotency_key)
);
create table if not exists public.site_content_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('post','product')),
  source_id text not null,
  payload jsonb not null default '{}'::jsonb,
  is_selected boolean not null default false,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,kind,source_id)
);
create index if not exists site_content_owner_selected_idx on public.site_content_items(owner_id,is_selected,kind);

create table if not exists public.site_api_rate_limits (
  bucket text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count>0),
  updated_at timestamptz not null default now()
);
alter table public.site_api_rate_limits enable row level security;
alter table public.sites enable row level security;
alter table public.site_versions enable row level security;
alter table public.site_domains enable row level security;
alter table public.site_slug_redirects enable row level security;
alter table public.site_publish_requests enable row level security;
alter table public.site_content_items enable row level security;
revoke all on public.site_api_rate_limits,public.sites,public.site_versions,public.site_domains,
  public.site_slug_redirects,public.site_publish_requests,public.site_content_items from public,anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nodemia-sites','nodemia-sites',false,10485760,array['text/html']::text[])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types,updated_at=now();

create or replace function public.consume_site_rate_limit(p_bucket text,p_max_hits integer,p_window_seconds integer)
returns boolean language plpgsql security definer set search_path=public,pg_temp
as $function$
declare
  v_count integer;
  v_window integer:=greatest(1,least(coalesce(p_window_seconds,60),86400));
  v_max integer:=greatest(1,least(coalesce(p_max_hits,10),1000));
begin
  if auth.role()<>'service_role' then raise exception 'Server authorization required'; end if;
  insert into public.site_api_rate_limits(bucket,window_started_at,request_count,updated_at)
  values(p_bucket,now(),1,now())
  on conflict(bucket) do update set
    window_started_at=case when public.site_api_rate_limits.window_started_at<=now()-make_interval(secs=>v_window) then now() else public.site_api_rate_limits.window_started_at end,
    request_count=case when public.site_api_rate_limits.window_started_at<=now()-make_interval(secs=>v_window) then 1 else public.site_api_rate_limits.request_count+1 end,
    updated_at=now()
  returning request_count into v_count;
  delete from public.site_api_rate_limits where updated_at<now()-interval '2 days' and bucket<>p_bucket;
  return v_count<=v_max;
end;
$function$;
revoke all on function public.consume_site_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_site_rate_limit(text,integer,integer) to service_role;

create or replace function public.finalize_site_publish(
  p_owner_id uuid,p_site_id text,p_slug text,p_version_id text,p_design jsonb,p_html_key text,
  p_summary text,p_idempotency_key text,p_response jsonb
) returns jsonb language plpgsql security definer set search_path=public,pg_temp
as $function$
declare
  v_site public.sites%rowtype;
  v_response jsonb;
begin
  if auth.role()<>'service_role' then raise exception 'Server authorization required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner_id::text,0));
  select response into v_response from public.site_publish_requests
    where owner_id=p_owner_id and idempotency_key=p_idempotency_key;
  if found then return v_response||jsonb_build_object('duplicate',true); end if;
  select * into v_site from public.sites where owner_id=p_owner_id for update;
  if not found then raise exception 'Website draft not found'; end if;
  if exists(select 1 from public.sites where slug=p_slug and owner_id<>p_owner_id) then
    raise exception 'Website slug already exists' using errcode='23505';
  end if;
  if v_site.slug<>p_slug then
    insert into public.site_slug_redirects(old_slug,site_id,new_slug,expires_at)
    values(v_site.slug,v_site.id,p_slug,now()+interval '30 days')
    on conflict(old_slug) do update set site_id=excluded.site_id,new_slug=excluded.new_slug,expires_at=excluded.expires_at;
  end if;
  insert into public.site_versions(id,site_id,design,html_key,summary,created_by)
  values(p_version_id,v_site.id,p_design,p_html_key,left(coalesce(p_summary,''),240),p_owner_id);
  update public.sites set slug=p_slug,draft_slug=p_slug,draft_design=p_design,
    live_version_id=p_version_id,status='live',indexable=coalesce((p_design->'seo'->>'indexable')::boolean,false),
    seo=coalesce(p_design->'seo','{}'::jsonb),published_at=now(),updated_at=now()
    where id=v_site.id and owner_id=p_owner_id;
  v_response:=coalesce(p_response,'{}'::jsonb)||jsonb_build_object('ok',true,'slug',p_slug,'versionId',p_version_id);
  insert into public.site_publish_requests(owner_id,idempotency_key,response)
    values(p_owner_id,p_idempotency_key,v_response);
  return v_response;
end;
$function$;
revoke all on function public.finalize_site_publish(uuid,text,text,text,jsonb,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_site_publish(uuid,text,text,text,jsonb,text,text,text,jsonb) to service_role;

create or replace function public.unpublish_site(p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp
as $function$
begin
  if auth.role()<>'service_role' then raise exception 'Server authorization required'; end if;
  update public.sites set status='unpublished',updated_at=now() where owner_id=p_owner_id and status in ('live','unpublished');
  return found;
end;
$function$;
revoke all on function public.unpublish_site(uuid) from public,anon,authenticated;
grant execute on function public.unpublish_site(uuid) to service_role;

create or replace function public.rollback_site_version(p_owner_id uuid,p_version_id text)
returns boolean language plpgsql security definer set search_path=public,pg_temp
as $function$
declare v_site public.sites%rowtype;
begin
  if auth.role()<>'service_role' then raise exception 'Server authorization required'; end if;
  select * into v_site from public.sites where owner_id=p_owner_id for update;
  if not found then raise exception 'Website not found'; end if;
  if not exists(
    select 1 from (
      select id,row_number() over(order by created_at desc) as position
      from public.site_versions where site_id=v_site.id
    ) recent where recent.id=p_version_id and recent.position<=10
  ) then raise exception 'Version is not in the last 10 published versions'; end if;
  update public.sites set live_version_id=p_version_id,status='live',published_at=now(),updated_at=now() where id=v_site.id;
  return true;
end;
$function$;
revoke all on function public.rollback_site_version(uuid,text) from public,anon,authenticated;
grant execute on function public.rollback_site_version(uuid,text) to service_role;

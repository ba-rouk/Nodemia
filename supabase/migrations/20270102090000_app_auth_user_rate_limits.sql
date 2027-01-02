-- Persistent authentication attempt limits without coupling authenticated users to source IPs.
-- Pre-account signup uses a digest of the normalized email; username login uses the known user UUID.
create table if not exists public.app_auth_rate_limits (
  key_hash text primary key check (key_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null,
  hit_count integer not null check (hit_count > 0),
  updated_at timestamptz not null default now()
);

create index if not exists app_auth_rate_limits_updated_idx
  on public.app_auth_rate_limits(updated_at);

alter table public.app_auth_rate_limits enable row level security;
revoke all on public.app_auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.app_auth_rate_limits to service_role;

create or replace function public.consume_app_auth_rate_limit(
  p_key_hash text,
  p_max_attempts integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Authentication rate limiter is service-role only';
  end if;
  if p_key_hash is null or p_key_hash !~ '^[a-f0-9]{64}$'
     or p_max_attempts < 1 or p_max_attempts > 100
     or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid authentication rate limit parameters';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_key_hash, 0));

  insert into public.app_auth_rate_limits(key_hash, window_started_at, hit_count, updated_at)
  values (p_key_hash, v_now, 1, v_now)
  on conflict (key_hash) do update
    set window_started_at = case
          when public.app_auth_rate_limits.window_started_at
            + make_interval(secs => p_window_seconds) <= v_now
          then v_now
          else public.app_auth_rate_limits.window_started_at
        end,
        hit_count = case
          when public.app_auth_rate_limits.window_started_at
            + make_interval(secs => p_window_seconds) <= v_now
          then 1
          else public.app_auth_rate_limits.hit_count + 1
        end,
        updated_at = v_now
  returning hit_count into v_count;

  -- Expire abandoned identity buckets so random invalid usernames cannot grow this table indefinitely.
  delete from public.app_auth_rate_limits
  where updated_at < v_now - interval '7 days';

  return v_count <= p_max_attempts;
end;
$function$;

revoke all on function public.consume_app_auth_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_app_auth_rate_limit(text, integer, integer) to service_role;

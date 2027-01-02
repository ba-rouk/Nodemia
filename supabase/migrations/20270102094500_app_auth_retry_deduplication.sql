-- Make network retries of a single login/signup attempt idempotent.
alter table public.app_auth_rate_limits
  add column if not exists last_request_hash text
    check (last_request_hash is null or last_request_hash ~ '^[a-f0-9]{64}$'),
  add column if not exists last_request_at timestamptz;

create or replace function public.consume_app_auth_rate_limit(
  p_key_hash text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_request_hash text default null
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
     or p_window_seconds < 1 or p_window_seconds > 86400
     or (p_request_hash is not null and p_request_hash !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid authentication rate limit parameters';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_key_hash, 0));

  insert into public.app_auth_rate_limits(
    key_hash, window_started_at, hit_count, updated_at, last_request_hash, last_request_at
  )
  values (p_key_hash, v_now, 1, v_now, p_request_hash, case when p_request_hash is not null then v_now else null end)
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
          when p_request_hash is not null
            and public.app_auth_rate_limits.last_request_hash = p_request_hash
            and public.app_auth_rate_limits.last_request_at >= v_now - make_interval(secs => p_window_seconds)
          then public.app_auth_rate_limits.hit_count
          else public.app_auth_rate_limits.hit_count + 1
        end,
        updated_at = v_now,
        last_request_hash = coalesce(p_request_hash, public.app_auth_rate_limits.last_request_hash),
        last_request_at = case
          when p_request_hash is not null then v_now
          else public.app_auth_rate_limits.last_request_at
        end
  returning hit_count into v_count;

  delete from public.app_auth_rate_limits
  where updated_at < v_now - interval '7 days';

  return v_count <= p_max_attempts;
end;
$function$;

revoke all on function public.consume_app_auth_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.consume_app_auth_rate_limit(text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.consume_app_auth_rate_limit(text, integer, integer, text) to service_role;

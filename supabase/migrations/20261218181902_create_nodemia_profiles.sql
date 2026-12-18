create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$')
);

create unique index profiles_username_ci_idx
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select, update on table public.profiles to authenticated;

create policy "Users can read their own Nodemia profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own Nodemia profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function private.handle_new_nodemia_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_username text;
begin
  normalized_username := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if normalized_username !~ '^[a-z0-9_]{3,24}$' then
    normalized_username := 'user_' || replace(new.id::text, '-', '');
  end if;

  insert into public.profiles (id, username, email)
  values (new.id, normalized_username, new.email);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_nodemia on auth.users;
create trigger on_auth_user_created_nodemia
  after insert on auth.users
  for each row execute function private.handle_new_nodemia_user();

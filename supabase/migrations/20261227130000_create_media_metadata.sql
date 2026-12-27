create table if not exists public.media (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  status text not null default 'uploaded'
    check (status in ('uploaded', 'processing', 'ready', 'failed', 'deleted')),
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
  expires_at timestamptz
);

create index if not exists media_owner_idx on public.media(owner_id);
create unique index if not exists media_owner_hash_idx
  on public.media(owner_id, sha256)
  where sha256 is not null and status <> 'deleted';

alter table public.media enable row level security;

revoke all on table public.media from anon;
grant select, insert, update, delete on table public.media to authenticated;

drop policy if exists "Owners can read their media metadata" on public.media;
create policy "Owners can read their media metadata"
  on public.media for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can create their media metadata" on public.media;
create policy "Owners can create their media metadata"
  on public.media for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can update their media metadata" on public.media;
create policy "Owners can update their media metadata"
  on public.media for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their media metadata" on public.media;
create policy "Owners can delete their media metadata"
  on public.media for delete to authenticated
  using ((select auth.uid()) = owner_id);

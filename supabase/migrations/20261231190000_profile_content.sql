create table if not exists public.profile_posts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  status text not null default 'published' check (status in ('published','draft','scheduled')),
  audience text not null default 'Everyone' check (audience in ('Everyone','Followers','Close friends','Only me')),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id,id)
);
create index if not exists profile_posts_public_idx on public.profile_posts(owner_id,created_at desc) where status='published' and audience='Everyone';

create table if not exists public.profile_products (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  status text not null default 'Draft' check (status in ('Published','Draft')),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id,id)
);
create index if not exists profile_products_public_idx on public.profile_products(owner_id,created_at desc) where status='Published';

alter table public.profile_posts enable row level security;
alter table public.profile_products enable row level security;
revoke all on table public.profile_posts from anon,public;
revoke all on table public.profile_products from anon,public;
grant select,insert,update,delete on table public.profile_posts to authenticated;
grant select,insert,update,delete on table public.profile_products to authenticated;

drop policy if exists "Profile posts are public when published" on public.profile_posts;
create policy "Profile posts are public when published" on public.profile_posts for select to authenticated
using ((status='published' and audience='Everyone') or owner_id=(select auth.uid()));
drop policy if exists "Owners manage their profile posts" on public.profile_posts;
create policy "Owners manage their profile posts" on public.profile_posts for all to authenticated
using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

drop policy if exists "Published profile products are visible" on public.profile_products;
create policy "Published profile products are visible" on public.profile_products for select to authenticated
using (status='Published' or owner_id=(select auth.uid()));
drop policy if exists "Owners manage their profile products" on public.profile_products;
create policy "Owners manage their profile products" on public.profile_products for all to authenticated
using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

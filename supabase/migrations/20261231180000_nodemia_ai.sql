create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat' check (char_length(title) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_conversations_id_owner_unique unique (id, owner_id)
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  client_message_id text not null check (char_length(client_message_id) between 1 and 100),
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  status text not null default 'complete' check (status in ('pending', 'complete', 'failed')),
  processing_until timestamptz,
  reply_to_message_id uuid references public.ai_messages(id) on delete set null,
  proposal jsonb,
  model text,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  created_at timestamptz not null default now(),
  constraint ai_messages_conversation_owner_fk
    foreign key (conversation_id, owner_id)
    references public.ai_conversations(id, owner_id)
    on delete cascade,
  constraint ai_messages_owner_client_message_unique unique (owner_id, client_message_id)
);

create unique index if not exists ai_messages_one_assistant_reply_idx
  on public.ai_messages(reply_to_message_id)
  where role = 'assistant' and reply_to_message_id is not null;

create index if not exists ai_messages_conversation_created_idx
  on public.ai_messages(conversation_id, created_at desc);

create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  user_message_id uuid not null references public.ai_messages(id) on delete cascade,
  assistant_message_id uuid not null references public.ai_messages(id) on delete cascade,
  model text not null,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  total_tokens integer not null default 0 check (total_tokens >= 0),
  created_at timestamptz not null default now(),
  constraint ai_usage_conversation_owner_fk
    foreign key (conversation_id, owner_id)
    references public.ai_conversations(id, owner_id)
    on delete cascade,
  constraint ai_usage_user_message_unique unique (user_message_id),
  constraint ai_usage_assistant_message_unique unique (assistant_message_id)
);

create index if not exists ai_usage_owner_created_idx
  on public.ai_usage_events(owner_id, created_at desc);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage_events enable row level security;

drop policy if exists ai_conversations_select_owner on public.ai_conversations;
create policy ai_conversations_select_owner
  on public.ai_conversations for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists ai_messages_select_owner on public.ai_messages;
create policy ai_messages_select_owner
  on public.ai_messages for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists ai_usage_events_select_owner on public.ai_usage_events;
create policy ai_usage_events_select_owner
  on public.ai_usage_events for select to authenticated
  using (owner_id = auth.uid());

revoke all on public.ai_conversations, public.ai_messages, public.ai_usage_events from anon, authenticated;
grant select on public.ai_conversations, public.ai_messages, public.ai_usage_events to authenticated;
grant all on public.ai_conversations, public.ai_messages, public.ai_usage_events to service_role;

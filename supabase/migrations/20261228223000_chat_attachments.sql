-- Chat attachments: private owner-scoped file storage and 100 MB media video limit.
update storage.buckets
set file_size_limit = 104857600
where id = 'nodemia-media';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nodemia-chat-files', 'nodemia-chat-files', false, 26214400, null)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types,
    updated_at = now();

drop policy if exists "Nodemia chat files owners can read" on storage.objects;
create policy "Nodemia chat files owners can read"
on storage.objects for select to authenticated
using (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-files'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia chat files owners can upload" on storage.objects;
create policy "Nodemia chat files owners can upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-files'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia chat files owners can update" on storage.objects;
create policy "Nodemia chat files owners can update"
on storage.objects for update to authenticated
using (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-files'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
)
with check (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-files'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia chat files owners can delete" on storage.objects;
create policy "Nodemia chat files owners can delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-files'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

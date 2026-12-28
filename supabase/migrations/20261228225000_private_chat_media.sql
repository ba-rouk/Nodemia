-- Keep all direct-message attachments private, including compressed image/video variants.
update storage.buckets
set file_size_limit = 104857600
where id = 'nodemia-chat-files';

drop policy if exists "Nodemia chat media owners can read" on storage.objects;
create policy "Nodemia chat media owners can read"
on storage.objects for select to authenticated
using (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia chat media owners can upload" on storage.objects;
create policy "Nodemia chat media owners can upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia chat media owners can update" on storage.objects;
create policy "Nodemia chat media owners can update"
on storage.objects for update to authenticated
using (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
)
with check (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Nodemia chat media owners can delete" on storage.objects;
create policy "Nodemia chat media owners can delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'nodemia-chat-files'
  and (storage.foldername(name))[1] = 'chat-media'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

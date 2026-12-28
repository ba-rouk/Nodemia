-- Record whether video bytes were transcoded or retained from a compatible source.
alter table public.media
  add column if not exists processing_mode text
  check (processing_mode in ('copied','transcoded'));

# Nodemia

Nodemia is a social platform. Its first release provides a responsive sign-in and account-creation experience backed by Supabase Auth.

## Stack
- Next.js and React
- Supabase Auth and Postgres
- Supabase Edge Function for username-based sign-in
- Render Web Service deployment

## Authentication
Sign-up asks for a username, email address, and password. Email supports verification and account recovery. The login screen asks for username and password; the `username-login` Edge Function resolves the private email mapping server-side and delegates password verification to Supabase Auth.

The `profiles` table has Row Level Security enabled. Users can read or update only their own profile. Email addresses are not publicly readable.

## Deployment
Render builds with `npm install && npm run build` and runs with `npm run start`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Render. Never put a Supabase secret key in browser code or source control.

Add the deployed site URL to Supabase Auth's Site URL and Redirect URLs so account verification returns to Nodemia.


## Media storage and processing

Apply the Supabase migrations in timestamp order, including `20261227210000_create_media_metadata.sql`, `20261228090000_media_processing_pipeline.sql`, `20261228130000_secure_media_mutations.sql`, `20261228140000_media_worker_global_lock.sql`, and `20261228150000_media_processing_mode.sql`.

### Backblaze B2 (recommended)

The `backblaze-media` Supabase Edge Function is the server-side S3-compatible bridge. Deploy it from `supabase/functions/backblaze-media` with `deno.json` included and `verify_jwt=false`; the function performs its own credential check on every request. Keep the B2 application key in Supabase Edge Function Secrets only.

Configure these Supabase Edge Function secrets (the function also accepts the documented `B2_*` aliases):

- `BACKBLAZE_S3_ENDPOINT` — the S3 endpoint for the bucket's B2 region, for example `https://s3.eu-central-003.backblazeb2.com`.
- `BACKBLAZE_BUCKET_NAME` — the exact bucket name.
- `BACKBLAZE_KEY_ID` — the B2 application key ID.
- `BACKBLAZE_APPLICATION_KEY` — the B2 application key.
- `BACKBLAZE_REGION` — the region code matching the endpoint.
- `BACKBLAZE_PUBLIC_BASE_URL` — the public bucket URL prefix or CDN prefix, including the bucket path when required by the chosen download URL format.

On Render, set `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `MEDIA_STORAGE_BRIDGE=true`. The service-role key is server-only and is used by the app server to authenticate its internal bridge requests; never add a `NEXT_PUBLIC_` prefix. Do not copy the B2 application key to Render or browser variables. The bridge requires the Render service-role key to match the Supabase project's built-in `SUPABASE_SERVICE_ROLE_KEY`.

The B2 bucket must allow browser-origin `PUT` requests from the Nodemia site for signed uploads and public `GET` playback. Allow the `Content-Type` request header and expose `ETag` where supported. Restrict allowed origins to the deployed Nodemia origin(s). The public base URL means uploaded media objects are publicly readable by URL; this is not suitable for private/close-friends-only media until post-audience authorization is added to the media delivery layer.

### Alternative S3-compatible storage

Instead of the B2 bridge, set `MEDIA_STORAGE_BRIDGE=false` and configure these server-only Render variables: `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, and `PUBLIC_MEDIA_BASE_URL`.

- `STORAGE_QUOTA_BYTES=2147483648` — default 2 GiB per account.
- `KEEP_ORIGINALS=false` and `KEEP_ORIGINALS_DAYS=7` — original retention policy.
- Optional `FFMPEG_PATH` and `FFPROBE_PATH` overrides when system binaries are installed.

The Next.js Node server starts a single-concurrency video worker through `instrumentation.js`. Videos are probed and converted to H.264 MP4 with a poster image. The worker requires the service-role key and configured server storage. The app's hosting must run the Node server (not a static export).

For local development, the adapter can use `.data/media`; those files are local and are lost when the server filesystem is replaced. Do not use local disk as production storage on Render unless a persistent disk is deliberately attached.

Set `MEDIA_STATIC_ONLY=true` to store media in the browser's IndexedDB instead. That mode uses a 2 GiB ceiling and browser storage quota checks, but it does not upload to the server, share files across devices, or transcode videos.

`ffmpeg-static` and its bundled FFmpeg executable have separate licensing considerations. Review the exact binary build configuration and its licensing obligations before distributing a commercial deployment.

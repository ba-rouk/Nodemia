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

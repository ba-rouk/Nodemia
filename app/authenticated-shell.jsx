"use client";

import SocialExperience from "./social-experience";

export default function AuthenticatedShell({ session, onSignOut, busy, supabase }) {
  return (
    <SocialExperience
      user={session?.user}
      supabase={supabase}
      onSignOut={onSignOut}
      busy={busy}
    />
  );
}

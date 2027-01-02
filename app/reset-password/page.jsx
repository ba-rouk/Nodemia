"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/client";
import "./reset-password.css";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [supabase, setSupabase] = useState(null);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let subscription;

    async function validateLink() {
      try {
        const client = createSupabaseBrowserClient({ detectSessionInUrl: false });
        if (!active) return;
        setSupabase(client);

        const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
          if (!active) return;
          if (event === "PASSWORD_RECOVERY" && session) {
            setAuthorized(true);
            setChecking(false);
            setError("");
          }
        });
        subscription = authListener.subscription;

        const url = new URL(window.location.href);
        const errorCode = url.searchParams.get("error_code") || url.searchParams.get("error");
        if (errorCode) throw new Error("This reset link has expired or is invalid. Request a new one.");

        const code = url.searchParams.get("code");
        if (code) {
          const { data, error: exchangeError } = await client.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          if (!data?.session) throw new Error("This reset link has expired or is invalid. Request a new one.");
          if (!active) return;
          window.history.replaceState({}, document.title, "/reset-password");
          setAuthorized(true);
          setChecking(false);
          return;
        }

        const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
        if (hash.get("type") === "recovery" && hash.get("access_token") && hash.get("refresh_token")) {
          const { data, error: sessionError } = await client.auth.setSession({
            access_token: hash.get("access_token"),
            refresh_token: hash.get("refresh_token"),
          });
          if (sessionError) throw sessionError;
          if (!data?.session) throw new Error("This reset link has expired or is invalid. Request a new one.");
          if (!active) return;
          window.history.replaceState({}, document.title, "/reset-password");
          setAuthorized(true);
          setChecking(false);
          return;
        }

        throw new Error("This reset link has expired or is invalid. Request a new one.");
      } catch {
        if (!active) return;
        setError("This reset link has expired or is invalid. Request a new one.");
        setChecking(false);
      }
    }

    validateLink();
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  async function savePassword(event) {
    event.preventDefault();
    if (!supabase || busy || !authorized) return;
    setError("");
    if (password.length < 8 || password.length > 72) {
      setError("Use a password between 8 and 72 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      router.replace("/");
      router.refresh();
    } catch {
      setError("The password could not be saved. Your reset link may have expired. Request a new one.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <main className="reset-plain"><p role="status">Checking reset link…</p></main>;

  return (
    <main className="reset-plain">
      {authorized ? (
        <form className="reset-plain-form" onSubmit={savePassword}>
          <input aria-label="New password" name="new-password" type="password"
            placeholder="New password" autoComplete="new-password" minLength={8} maxLength={72}
            value={password} onChange={event => setPassword(event.target.value)} required disabled={busy} />
          <input aria-label="Confirm password" name="confirm-password" type="password"
            placeholder="Re-enter new password" autoComplete="new-password" minLength={8} maxLength={72}
            value={confirmation} onChange={event => setConfirmation(event.target.value)} required disabled={busy} />
          {error ? <p className="reset-plain-error" role="alert">{error}</p> : null}
          <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
        </form>
      ) : (
        <div className="reset-plain-message">
          <p role="alert">{error || "This reset link has expired or is invalid. Request a new one."}</p>
          <a href="/">Return to log in</a>
        </div>
      )}
    </main>
  );
}

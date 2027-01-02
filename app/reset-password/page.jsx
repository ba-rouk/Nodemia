"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/client";
import "./reset-password.css";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [supabase, setSupabase] = useState(null);
  const [ready, setReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    let subscription;
    try {
      const client = createSupabaseBrowserClient();
      setSupabase(client);
      const url = new URL(window.location.href);
      const hasRecoveryCallback =
        url.searchParams.has("code") ||
        url.searchParams.get("type") === "recovery" ||
        window.location.hash.includes("type=recovery");

      const authState = client.auth.onAuthStateChange((event, session) => {
        if (!mounted) return;
        if (event === "PASSWORD_RECOVERY" && session) {
          setAuthorized(true);
          setError("");
          setReady(true);
        }
      });
      subscription = authState.data.subscription;

      client.auth.getSession().then(({ data, error: sessionError }) => {
        if (!mounted) return;
        if (sessionError) throw sessionError;
        if (hasRecoveryCallback && data?.session) {
          setAuthorized(true);
        } else {
          setError("This password reset link is invalid or has expired. Request a new one.");
        }
        setReady(true);
      }).catch(() => {
        if (!mounted) return;
        setError("This password reset link is invalid or has expired. Request a new one.");
        setReady(true);
      });
    } catch {
      setError("Nodemia could not initialize. Refresh and try again.");
      setReady(true);
    }

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  async function handleSubmit(event) {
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
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your password could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="password-reset-screen">
      <section className="password-reset-card" aria-labelledby="reset-title">
        <a className="password-reset-brand" href="/" aria-label="Nodemia home">n<span>.</span></a>
        <p className="password-reset-eyebrow">ACCOUNT SECURITY</p>
        <h1 id="reset-title">Create a new password</h1>
        <p className="password-reset-copy">Choose a new password for your Nodemia account.</p>

        {!ready ? (
          <div className="password-reset-status" role="status">Checking your reset link…</div>
        ) : authorized ? (
          <form className="password-reset-form" onSubmit={handleSubmit}>
            <label htmlFor="new-password">New password</label>
            <input id="new-password" name="new-password" type="password" value={password}
              onChange={event => setPassword(event.target.value)} autoComplete="new-password"
              minLength={8} maxLength={72} required disabled={busy} />
            <label htmlFor="confirm-password">Re-enter password</label>
            <input id="confirm-password" name="confirm-password" type="password" value={confirmation}
              onChange={event => setConfirmation(event.target.value)} autoComplete="new-password"
              minLength={8} maxLength={72} required disabled={busy} />
            <p className="password-reset-hint">Use 8–72 characters. Both entries must match.</p>
            {error ? <div className="password-reset-error" role="alert">{error}</div> : null}
            <button type="submit" disabled={busy || !supabase}>
              {busy ? "Saving…" : "Save password"}
            </button>
          </form>
        ) : (
          <div className="password-reset-invalid">
            <p className="password-reset-error" role="alert">{error || "This password reset link is invalid or has expired."}</p>
            <a href="/">Return to log in</a>
          </div>
        )}
      </section>
    </main>
  );
}

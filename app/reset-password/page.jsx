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
    async function resolveRecoveryLink() {
      try {
        // Disable automatic URL detection here so this route can exchange the
        // one-time PKCE code exactly once and report the real Auth error.
        const client = createSupabaseBrowserClient({ detectSessionInUrl: false });
        if (!mounted) return;
        setSupabase(client);

        const url = new URL(window.location.href);
        const queryError = url.searchParams.get("error_description") || url.searchParams.get("error");
        if (queryError) throw new Error("This password reset link is invalid or has expired. Request a new one.");

        const authState = client.auth.onAuthStateChange((event, session) => {
          if (!mounted) return;
          if (event === "PASSWORD_RECOVERY" && session) {
            setAuthorized(true);
            setError("");
            setReady(true);
          }
        });
        subscription = authState.data.subscription;

        const code = url.searchParams.get("code");
        if (code) {
          const { data, error: exchangeError } = await client.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          if (!data?.session) throw new Error("The reset link could not start a recovery session.");
          if (!mounted) return;
          setAuthorized(true);
          window.history.replaceState({}, document.title, "/reset-password");
          setReady(true);
          return;
        }

        const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
        const accessToken = hash.get("access_token");
        const refreshToken = hash.get("refresh_token");
        if (hash.get("type") === "recovery" && accessToken && refreshToken) {
          const { data, error: sessionError } = await client.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
          if (!data?.session) throw new Error("The reset link could not start a recovery session.");
          if (!mounted) return;
          setAuthorized(true);
          window.history.replaceState({}, document.title, "/reset-password");
          setReady(true);
          return;
        }

        throw new Error("This password reset link is invalid or has expired. Request a new one.");
      } catch (callbackError) {
        if (!mounted) return;
        setError(callbackError instanceof Error
          ? callbackError.message
          : "This password reset link is invalid or has expired. Request a new one.");
        setReady(true);
      }
    }

    resolveRecoveryLink();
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

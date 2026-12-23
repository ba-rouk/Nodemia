"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "../lib/supabase/client";
import AuthenticatedShell from "./authenticated-shell";

function Brand() {
  return (
    <div className="brand" aria-label="Nodemia">
      <span className="brand-word" aria-hidden="true">
        <span className="brand-letter brand-letter--n">n</span><span className="brand-period">.</span>
      </span>
    </div>
  );
}

function Spinner({ small = false }) {
  return <span className={"button-spinner" + (small ? " button-spinner--small" : "")} aria-hidden="true" />;
}

function LoadingScreen() {
  return (
    <main className="loading-screen" aria-live="polite" aria-label="Loading Nodemia">
      <div className="loading-content">
        <div className="loading-wordmark" aria-label="Nodemia"><span className="loading-letter loading-letter--sun">n</span>od<span className="loading-letter loading-letter--orange">e</span>mia<span className="loading-letter loading-letter--orange">.</span></div>
        <div className="loading-indicator" aria-hidden="true"><i /><i /><i /></div>
      </div>
    </main>
  );
}

export default function Home() {
  const [supabase, setSupabase] = useState(null);
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState(null);
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [recoveryConfirm, setRecoveryConfirm] = useState("");

  useEffect(() => {
    let mounted = true;
    let subscription;

    try {
      const client = createSupabaseBrowserClient();
      setSupabase(client);
      const recoveryRequested = new URLSearchParams(window.location.search).get("recovery") === "1";

      client.auth.getSession().then(({ data, error: sessionError }) => {
        if (!mounted) return;
        if (sessionError) setError("We could not restore your session. Please sign in again.");
        setSession(data && data.session ? data.session : null);
        if (recoveryRequested && data && data.session) setRecoveryMode(true);
        if (recoveryRequested && !(data && data.session)) setError("This password reset link is invalid or expired. Request a new one.");
        setBooting(false);
      }).catch(() => {
        if (!mounted) return;
        setBooting(false);
        setError("Nodemia could not connect to your account service. Refresh and try again.");
      });

      const authState = client.auth.onAuthStateChange((event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        if (event === "PASSWORD_RECOVERY" && nextSession) {
          setRecoveryMode(true);
          setRecoveryPassword("");
          setRecoveryConfirm("");
          setPassword("");
          setError("");
          setNotice("");
        }
      });
      subscription = authState.data.subscription;
    } catch (clientError) {
      setError(clientError instanceof Error ? clientError.message : "Nodemia could not initialize.");
      setBooting(false);
    }

    return () => {
      mounted = false;
      if (subscription) subscription.unsubscribe();
    };
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setNotice("");
    setPassword("");
    setRecoveryPassword("");
    setRecoveryConfirm("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!supabase || busy) return;

    setError("");
    setNotice("");

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();

    if (recoveryMode) {
      if (recoveryPassword.length < 8 || recoveryPassword.length > 72) {
        setError("Your new password must contain between 8 and 72 characters.");
        return;
      }
      if (recoveryPassword !== recoveryConfirm) {
        setError("The passwords do not match. Enter them again.");
        return;
      }
    } else if (mode === "forgot") {
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
        setError("Enter the email address linked to your account.");
        return;
      }
    } else {
      if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
        setError("Use 3–24 characters: lowercase letters, numbers, or underscores.");
        return;
      }
      if (password.length < 8) {
        setError("Your password must contain at least 8 characters.");
        return;
      }
    }

    setBusy(true);
    try {
      if (recoveryMode) {
        const { error: updateError } = await supabase.auth.updateUser({ password: recoveryPassword });
        if (updateError) throw updateError;
        setRecoveryMode(false);
        setRecoveryPassword("");
        setRecoveryConfirm("");
        setPassword("");
        setNotice("Your password has been updated. Welcome back.");
        window.location.replace("/#/home");
      } else if (mode === "forgot") {
        const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: window.location.origin + "/",
        });
        if (recoveryError) throw recoveryError;
        setNotice("If an account uses that email address, a password reset link has been sent.");
      } else if (mode === "login") {
        const result = await supabase.functions.invoke("username-login", {
          body: { username: normalizedUsername, password },
        });

        if (result.error || !result.data || !result.data.access_token || !result.data.refresh_token) {
          throw new Error((result.data && result.data.error) || "Incorrect username or password.");
        }

        const { error: sessionError } = await supabase.auth.setSession({
          access_token: result.data.access_token,
          refresh_token: result.data.refresh_token,
        });
        if (sessionError) throw sessionError;
      } else {
        if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
          throw new Error("Enter a valid email address.");
        }

        const { data, error: signupError } = await supabase.functions.invoke("username-signup", {
          body: {
            username: normalizedUsername,
            email: normalizedEmail,
            password,
          },
        });

        if (signupError) {
          let message = data && typeof data.error === "string" ? data.error : "";
          const response = signupError.context;
          if (!message && response && typeof response.clone === "function") {
            const payload = await response.clone().json().catch(() => null);
            if (payload && typeof payload.error === "string") message = payload.error;
          }
          throw new Error(message || signupError.message || "Your account could not be created. Please try again.");
        }

        if (!data || data.success !== true) {
          throw new Error((data && data.error) || "Your account could not be created. Please try again.");
        }

        setMode("login");
        setUsername(normalizedUsername);
        setEmail("");
        setPassword("");
        setShowPassword(false);
        setNotice("Account created. Log in with your username and password.");
      }
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Something went wrong. Please try again.";
      setError(message.includes("Failed to fetch") ? "Could not reach Nodemia. Check your connection and try again." : message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    setBusy(true);
    const { error: signoutError } = await supabase.auth.signOut();
    setBusy(false);
    if (signoutError) setError(signoutError.message);
    setSession(null);
    setMode("login");
    setPassword("");
    setNotice("");
  }

  if (booting) return <LoadingScreen />;

  if (session && !recoveryMode) {
    return <AuthenticatedShell session={session} onSignOut={handleSignOut} busy={busy} supabase={supabase} />;
  }

  return (
    <main className="auth-screen">
      <div className="ambient ambient--left" />
      <div className="ambient ambient--right" />
      <header className="topbar"><Brand /></header>

      <div className="auth-layout">
        <section className="intro-panel">
          <div className="intro-kicker"><span className="status-pulse" /> A NEW KIND OF SOCIAL SPACE</div>
          <h1>Find your people.<br /><span>Build what’s next.</span></h1>
          <p className="intro-copy">A place for your ideas, communities, and the connections that move you forward.</p>
          <div className="intro-decoration" aria-hidden="true">
            <div className="network-ring network-ring--outer" />
            <div className="network-ring network-ring--inner" />
            <div className="network-core"><span className="brand-word"><span className="brand-letter--n">n</span><span className="brand-letter--period">.</span></span></div>
            <span className="network-node network-node--one" />
            <span className="network-node network-node--two" />
            <span className="network-node network-node--three" />
            <span className="network-node network-node--four" />
          </div>
          <div className="intro-bottom"><span className="intro-line" /> CONNECT · CREATE · GROW</div>
        </section>

        <section className="auth-panel-wrap" aria-labelledby="auth-title">
          <div className="auth-panel">
            <div className="panel-mobile-brand"><Brand /></div>
            <div className="panel-heading">
              <p className="eyebrow">{recoveryMode ? "ACCOUNT RECOVERY" : mode === "forgot" ? "RESET YOUR PASSWORD" : mode === "login" ? "YOUR SPACE IS WAITING" : "START YOUR NEXT CHAPTER"}</p>
              <h2 id="auth-title">{recoveryMode ? "Welcome back." : mode === "forgot" ? "Reset your password." : mode === "login" ? "Welcome back." : "Join Nodemia."}</h2>
              <p>{recoveryMode ? "Choose a new password to get back into your space." : mode === "forgot" ? "Enter the email address connected to your Nodemia account." : mode === "login" ? "Log in to pick up where you left off." : "Create your account and find your place."}</p>
            </div>

            {recoveryMode ? (
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                <label className="field-label" htmlFor="recovery-password">New password</label>
                <div className="input-wrap input-wrap--password">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10" width="15" height="10" rx="2.2" /><path d="M8 10V7.5a4 4 0 0 1 8 0V10" /></svg>
                  <input id="recovery-password" name="new-password" type="password" value={recoveryPassword}
                    onChange={(event) => setRecoveryPassword(event.target.value)}
                    placeholder="Enter your new password" autoComplete="new-password" minLength={8} maxLength={72} required disabled={busy} />
                </div>
                <label className="field-label field-label--spaced" htmlFor="recovery-confirm">Re-enter new password</label>
                <div className="input-wrap input-wrap--password">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10" width="15" height="10" rx="2.2" /><path d="M8 10V7.5a4 4 0 0 1 8 0V10" /></svg>
                  <input id="recovery-confirm" name="confirm-new-password" type="password" value={recoveryConfirm}
                    onChange={(event) => setRecoveryConfirm(event.target.value)}
                    placeholder="Re-enter your new password" autoComplete="new-password" minLength={8} maxLength={72} required disabled={busy} />
                </div>
                <p className="field-hint">Use 8–72 characters. Both entries must match.</p>
                {error ? <div className="form-message form-message--error" role="alert">{error}</div> : null}
                <button className="primary-button" type="submit" disabled={busy || !supabase}>
                  {busy ? <><Spinner small /> Saving password…</> : <>Save password<span aria-hidden="true">↗</span></>}
                </button>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {mode !== "forgot" ? (
                  <>
                    <label className="field-label" htmlFor="username">Username</label>
                    <div className="input-wrap">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M5.5 19c.6-3.1 2.8-4.8 6.5-4.8s5.9 1.7 6.5 4.8" /></svg>
                      <input id="username" name="username" type="text" value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="Choose a username" autoComplete="username"
                        autoCapitalize="none" spellCheck="false" maxLength={24}
                        required disabled={busy} />
                    </div>
                  </>
                ) : null}

                {mode === "signup" || mode === "forgot" ? (
                  <>
                    <label className={"field-label" + (mode === "signup" ? " field-label--spaced" : "")} htmlFor="email">Email address</label>
                    <div className="input-wrap">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m5 7 7 5.5L19 7" /></svg>
                      <input id="email" name="email" type="email" value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com" autoComplete="email"
                        autoCapitalize="none" required disabled={busy} />
                    </div>
                  </>
                ) : null}

                {mode !== "forgot" ? (
                  <>
                    <label className="field-label field-label--spaced" htmlFor="password">Password</label>
                    <div className="input-wrap input-wrap--password">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10" width="15" height="10" rx="2.2" /><path d="M8 10V7.5a4 4 0 0 1 8 0V10" /></svg>
                      <input id="password" name="password" type={showPassword ? "text" : "password"}
                        value={password} onChange={(event) => setPassword(event.target.value)}
                        placeholder="Enter your password"
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        minLength={8} required disabled={busy} />
                      <button className="password-toggle" type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        aria-label={showPassword ? "Hide password" : "Show password"}>
                        {showPassword ? (
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7" /><path d="M9.9 5.3A10.7 10.7 0 0 1 12 5c5.2 0 8.8 4.4 9.5 7-.2.8-.9 2-2.1 3.1M6.2 6.2C3.8 7.7 2.7 10.2 2.5 12c.4 1.6 2.9 7 9.5 7 1.4 0 2.7-.3 3.8-.9" /></svg>
                        ) : (
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-7 9.5-7 9.5 7 9.5 7-3.4 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="2.7" /></svg>
                        )}
                      </button>
                    </div>
                    <p className="field-hint">{mode === "login" ? "Use the username you signed up with." : "Use at least 8 characters."}</p>
                    {mode === "login" ? <button className="forgot-password-link" type="button" onClick={() => switchMode("forgot")} disabled={busy}>Forgot password?</button> : null}
                  </>
                ) : (
                  <p className="field-hint">We’ll email you a secure link to choose a new password.</p>
                )}

                {error ? <div className="form-message form-message--error" role="alert">{error}</div> : null}
                {notice ? <div className="form-message form-message--success" role="status">{notice}</div> : null}

                <button className="primary-button" type="submit" disabled={busy || !supabase}>
                  {busy ? <><Spinner small /> {mode === "login" ? "Logging in…" : mode === "signup" ? "Creating account…" : "Sending reset link…"}</> :
                    <>{mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Send reset link"}<span aria-hidden="true">↗</span></>}
                </button>
              </form>
            )}
            {!recoveryMode ? (
              <div className="auth-switch">
                <span>{mode === "login" ? "New to Nodemia?" : mode === "signup" ? "Already have an account?" : "Remembered your password?"}</span>
                <button type="button" onClick={() => switchMode(mode === "login" ? "signup" : "login")} disabled={busy}>
                  {mode === "login" ? "Sign up" : "Log in"}
                </button>
              </div>
            ) : null}
            <div className="panel-divider"><span>BUILT FOR CONNECTION</span></div>
            <p className="panel-footnote">Your next connection starts here.</p>
          </div>
          <p className="auth-footnote">By continuing, you agree to use Nodemia respectfully and responsibly.</p>
        </section>
      </div>

      <footer className="page-footer">
        <span>© {new Date().getFullYear()} Nodemia</span>
        <span>WHERE PEOPLE AND IDEAS CONNECT</span>
      </footer>
    </main>
  );
}

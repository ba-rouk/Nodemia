"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "../lib/supabase/client";
import AuthenticatedShell from "./authenticated-shell";
import { icon as renderIcon } from "./icon-system";
import { isValidEmailAddress, isValidLoginIdentifier, isValidUsername, normalizeEmailAddress, normalizeLoginIdentifier } from "../supabase/functions/_shared/email-validation.mjs";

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
        <div className="loading-wordmark" aria-label="Nodemia"><span className="loading-letter loading-letter--green">n</span><span className="loading-letter loading-letter--sun">o</span>d<span className="loading-letter loading-letter--orange">e</span>mia<span className="loading-letter loading-letter--orange">.</span></div>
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
  const [recoveryComplete, setRecoveryComplete] = useState(false);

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

    const normalizedEmail = normalizeEmailAddress(email);
    const normalizedUsername = normalizeLoginIdentifier(username);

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
      if (!isValidUsername(normalizedUsername)) {
        setError("Enter the username of the account you want to recover.");
        return;
      }
      if (!isValidEmailAddress(normalizedEmail)) {
        setError("Enter a valid email address linked to your account.");
        return;
      }
    } else {
      if (mode === "login" && !isValidLoginIdentifier(normalizedUsername)) {
        setError("Enter a valid email address or username.");
        return;
      }
      if (mode === "signup" && !isValidUsername(normalizedUsername)) {
        setError("Use 3–24 characters: lowercase letters, numbers, or underscores.");
        return;
      }
      if (mode === "signup" && !isValidEmailAddress(normalizedEmail)) {
        setError("Enter a valid email address.");
        return;
      }
      if (password.length < 8 || (mode === "signup" && password.length > 72)) {
        setError(mode === "signup"
          ? "Your password must contain between 8 and 72 characters."
          : "Your password must contain at least 8 characters.");
        return;
      }
    }

    setBusy(true);
    try {
      if (recoveryMode) {
        const { error: updateError } = await supabase.auth.updateUser({ password: recoveryPassword });
        if (updateError) throw updateError;
        setRecoveryComplete(true);
        setRecoveryPassword("");
        setRecoveryConfirm("");
        setPassword("");
        setError("");
        setNotice("Your password has been updated.");
      } else if (mode === "forgot") {
        const { data: recoveryData, error: recoveryError } = await supabase.functions.invoke("username-password-reset", {
          body: { username: normalizedUsername, email: normalizedEmail },
        });
        if (recoveryError || recoveryData?.success !== true) {
          throw new Error(recoveryData?.error || "Password reset is temporarily unavailable. Try again.");
        }
        if (recoveryData?.matched === true) {
          setNotice("reset link sent to email");
        } else {
          setError("invalid email or username");
        }
      } else if (mode === "login") {
        const result = await supabase.functions.invoke("username-login", {
          body: { username: normalizedUsername, password },
        });

        if (result.error || !result.data || !result.data.access_token || !result.data.refresh_token) {
          throw new Error((result.data && result.data.error) || "Incorrect email or username or password.");
        }

        const { error: sessionError } = await supabase.auth.setSession({
          access_token: result.data.access_token,
          refresh_token: result.data.refresh_token,
        });
        if (sessionError) throw sessionError;
      } else {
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
        setNotice("Account created. Log in with your username or email and password.");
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
              recoveryComplete ? (
                <div className="auth-form">
                  <div className="form-message form-message--success" role="status">Your password has been updated successfully.</div>
                  <button className="primary-button" type="button" onClick={() => { setRecoveryMode(false); window.location.replace("/"); }}>
                    Go to home page<span aria-hidden="true">↗</span>
                  </button>
                </div>
              ) : (
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                <label className="field-label" htmlFor="recovery-password">New password</label>
                <div className="input-wrap input-wrap--password">
                  {renderIcon("lock",{size:20})}
                  <input id="recovery-password" name="new-password" type="password" value={recoveryPassword}
                    onChange={(event) => setRecoveryPassword(event.target.value)}
                    placeholder="Enter your new password" autoComplete="new-password" minLength={8} maxLength={72} required disabled={busy} />
                </div>
                <label className="field-label field-label--spaced" htmlFor="recovery-confirm">Re-enter new password</label>
                <div className="input-wrap input-wrap--password">
                  {renderIcon("lock",{size:20})}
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
              )
            ) : (
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {mode !== "forgot" ? (
                  <>
                    <label className="field-label" htmlFor="username">{mode === "login" ? "Email or username" : "Username"}</label>
                    <div className="input-wrap">
                      {renderIcon("user",{size:20})}
                      <input id="username" name="username" type="text" value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder={mode === "login" ? "Enter your email or username" : "Choose a username"} autoComplete="username"
                        autoCapitalize="none" spellCheck="false" inputMode={mode === "login" ? "email" : "text"} maxLength={mode === "login" ? 254 : 24}
                        required disabled={busy} />
                    </div>
                  </>
                ) : null}

                {mode === "forgot" ? (
                  <>
                    <label className="field-label" htmlFor="username">Account username</label>
                    <div className="input-wrap">
                      {renderIcon("user",{size:20})}
                      <input id="username" name="username" type="text" maxLength={24} value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="Enter the account username" autoComplete="username"
                        autoCapitalize="none" spellCheck="false" required disabled={busy} />
                    </div>
                  </>
                ) : null}

                {mode === "signup" || mode === "forgot" ? (
                  <>
                    <label className={"field-label" + (mode === "signup" ? " field-label--spaced" : "")} htmlFor="email">Email address</label>
                    <div className="input-wrap">
                      {renderIcon("mail",{size:20})}
                      <input id="email" name="email" type="email" maxLength={254} value={email}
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
                      {renderIcon("lock",{size:20})}
                      <input id="password" name="password" type={showPassword ? "text" : "password"}
                        value={password} onChange={(event) => setPassword(event.target.value)}
                        placeholder="Enter your password"
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        minLength={8} required disabled={busy} />
                      <button className="password-toggle" type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        aria-label={showPassword ? "Hide password" : "Show password"}>
                        {showPassword ? renderIcon("eye-off",{size:20}) : renderIcon("eye",{size:20})}
                      </button>
                    </div>
                    <p className="field-hint">{mode === "login" ? "Use the email address or username you registered with." : "Use at least 8 characters."}</p>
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

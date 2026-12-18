"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "../lib/supabase/client";

function BrandMark({ size = "normal" }) {
  return (
    <span className={"brand-mark brand-mark--" + size} aria-hidden="true">
      <svg viewBox="0 0 56 56" role="presentation">
        <defs>
          <linearGradient id="nodemia-gradient" x1="8" y1="8" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#B69CFF" />
            <stop offset="0.52" stopColor="#8B7CFF" />
            <stop offset="1" stopColor="#67C9F6" />
          </linearGradient>
        </defs>
        <path d="M14 42V14L42 42V14" fill="none" stroke="url(#nodemia-gradient)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="14" cy="14" r="4" fill="#C4B5FD" />
        <circle cx="42" cy="42" r="4" fill="#7DD3FC" />
      </svg>
    </span>
  );
}

function Brand() {
  return (
    <div className="brand">
      <BrandMark />
      <span className="brand-word">nodemia<span className="brand-period">.</span></span>
    </div>
  );
}

function Spinner({ small = false }) {
  return <span className={"button-spinner" + (small ? " button-spinner--small" : "")} aria-hidden="true" />;
}

function LoadingScreen() {
  return (
    <main className="loading-screen" aria-live="polite" aria-label="Loading Nodemia">
      <div className="loading-aura" />
      <div className="loading-content">
        <div className="loading-logo-wrap">
          <span className="loading-orbit loading-orbit--one" />
          <span className="loading-orbit loading-orbit--two" />
          <BrandMark size="large" />
        </div>
        <div className="loading-wordmark">nodemia<span>.</span></div>
        <p className="loading-caption">A space to connect.</p>
        <div className="loading-indicator" aria-hidden="true"><i /><i /><i /></div>
      </div>
      <div className="loading-footer">YOUR NEXT CONNECTION STARTS HERE</div>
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

  useEffect(() => {
    let mounted = true;
    let subscription;

    try {
      const client = createSupabaseBrowserClient();
      setSupabase(client);

      client.auth.getSession().then(({ data, error: sessionError }) => {
        if (!mounted) return;
        if (sessionError) setError("We could not restore your session. Please sign in again.");
        setSession(data && data.session ? data.session : null);
        setBooting(false);
      }).catch(() => {
        if (!mounted) return;
        setBooting(false);
        setError("Nodemia could not connect to your account service. Refresh and try again.");
      });

      const authState = client.auth.onAuthStateChange((_event, nextSession) => {
        if (mounted) setSession(nextSession);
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
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!supabase || busy) return;

    setError("");
    setNotice("");

    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
      setError("Use 3–24 characters: lowercase letters, numbers, or underscores.");
      return;
    }

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "login") {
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
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
          throw new Error("Enter a valid email address so you can verify and recover your account.");
        }

        const { data, error: signupError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { username: normalizedUsername },
            emailRedirectTo: window.location.origin + "/",
          },
        });

        if (signupError) throw signupError;

        if (data.session) {
          setSession(data.session);
        } else {
          setMode("login");
          setUsername(normalizedUsername);
          setPassword("");
          setNotice("We sent a verification link to " + normalizedEmail + ". Verify your email, then log in with your username.");
        }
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

  if (session) {
    const signedInName = (session.user && session.user.user_metadata && session.user.user_metadata.username) ||
      (session.user && session.user.email ? session.user.email.split("@")[0] : "member");
    return (
      <main className="signed-in-screen">
        <div className="ambient ambient--left" />
        <div className="ambient ambient--right" />
        <section className="signed-in-card">
          <Brand />
          <div className="signed-in-icon"><BrandMark size="large" /></div>
          <p className="eyebrow">YOU ARE CONNECTED</p>
          <h1>Welcome to Nodemia<span>.</span></h1>
          <p className="signed-in-copy">You’re signed in as <strong>@{signedInName}</strong>. Your space is ready.</p>
          <button className="secondary-button signout-button" type="button" onClick={handleSignOut} disabled={busy}>
            {busy ? <Spinner small /> : null}
            Sign out
          </button>
        </section>
        <p className="screen-footnote">Nodemia · Where people and ideas connect</p>
      </main>
    );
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
            <div className="network-core"><BrandMark size="large" /></div>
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
              <p className="eyebrow">{mode === "login" ? "YOUR SPACE IS WAITING" : "START YOUR NEXT CHAPTER"}</p>
              <h2 id="auth-title">{mode === "login" ? "Welcome back." : "Join Nodemia."}</h2>
              <p>{mode === "login" ? "Log in to pick up where you left off." : "Create your account and find your place."}</p>
            </div>

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <label className="field-label" htmlFor="username">Username</label>
              <div className="input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M5.5 19c.6-3.1 2.8-4.8 6.5-4.8s5.9 1.7 6.5 4.8" /></svg>
                <input id="username" name="username" type="text" value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Choose a username" autoComplete="username"
                  autoCapitalize="none" spellCheck="false" maxLength={24}
                  required disabled={busy} />
              </div>

              {mode === "signup" ? (
                <>
                  <label className="field-label field-label--spaced" htmlFor="email">Email address</label>
                  <div className="input-wrap">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m5 7 7 5.5L19 7" /></svg>
                    <input id="email" name="email" type="email" value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com" autoComplete="email"
                      autoCapitalize="none" required disabled={busy} />
                  </div>
                </>
              ) : null}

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

              {error ? <div className="form-message form-message--error" role="alert">{error}</div> : null}
              {notice ? <div className="form-message form-message--success" role="status">{notice}</div> : null}

              <button className="primary-button" type="submit" disabled={busy || !supabase}>
                {busy ? <><Spinner small /> {mode === "login" ? "Logging in…" : "Creating account…"}</> :
                  <>{mode === "login" ? "Log in" : "Create account"}<span aria-hidden="true">↗</span></>}
              </button>
            </form>

            <div className="auth-switch">
              <span>{mode === "login" ? "New to Nodemia?" : "Already have an account?"}</span>
              <button type="button" onClick={() => switchMode(mode === "login" ? "signup" : "login")} disabled={busy}>
                {mode === "login" ? "Sign up" : "Log in"}
              </button>
            </div>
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

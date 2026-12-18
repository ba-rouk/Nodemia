"use client";

import { useState } from "react";

const NAV_ITEMS = [
  { id: "home", label: "Home", description: "Your personalized feed" },
  { id: "reels", label: "Reels", description: "Short videos and clips" },
  { id: "send", label: "Send", description: "Your conversations" },
  { id: "profile", label: "Profile", description: "Your account and identity" },
];

function Mark() {
  return (
    <span className="shell-mark" aria-hidden="true">
      <svg viewBox="0 0 56 56">
        <defs>
          <linearGradient id="shell-nodemia-gradient" x1="8" y1="8" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#B69CFF" />
            <stop offset=".52" stopColor="#8B7CFF" />
            <stop offset="1" stopColor="#67C9F6" />
          </linearGradient>
        </defs>
        <path d="M14 42V14L42 42V14" fill="none" stroke="url(#shell-nodemia-gradient)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="14" cy="14" r="4" fill="#C4B5FD" />
        <circle cx="42" cy="42" r="4" fill="#7DD3FC" />
      </svg>
    </span>
  );
}

function NavIcon({ name }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (name === "home") {
    return <svg {...common}><path d="m3 10 9-7 9 7v9.5A1.5 1.5 0 0 1 19.5 21h-15A1.5 1.5 0 0 1 3 19.5V10Z" /><path d="M9 21v-6.5A1.5 1.5 0 0 1 10.5 13h3a1.5 1.5 0 0 1 1.5 1.5V21" /></svg>;
  }
  if (name === "reels") {
    return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="m8 4 4 5m2-5 4 5" /><path d="m10 11 5 3-5 3v-6Z" fill="currentColor" stroke="none" /></svg>;
  }
  if (name === "send") {
    return <svg {...common}><path d="m21.5 2.5-7.2 19-3.9-8-8-3.9 19.1-7.1Z" /><path d="m10.4 13.6 5-5" /></svg>;
  }
  return <svg {...common}><circle cx="12" cy="8" r="3.7" /><path d="M4.5 20c.7-3.5 3.2-5.3 7.5-5.3s6.8 1.8 7.5 5.3" /></svg>;
}

function Brand() {
  return (
    <div className="shell-brand">
      <Mark />
      <span className="shell-brand-name">nodemia<span>.</span></span>
    </div>
  );
}

function NavigationButton({ item, active, onClick, mobile = false }) {
  return (
    <button
      type="button"
      className={(mobile ? "mobile-nav-button" : "desktop-nav-button") + (active ? " is-active" : "")}
      onClick={onClick}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      title={mobile ? item.label : undefined}
    >
      <span className="navigation-icon"><NavIcon name={item.id} /></span>
      <span className="navigation-label">{item.label}</span>
      {!mobile ? <span className="navigation-description">{item.description}</span> : null}
    </button>
  );
}

function EmptyPanel({ active, username }) {
  if (active === "home") {
    return (
      <>
        <section className="feed-welcome-card">
          <div className="welcome-orb welcome-orb--one" />
          <div className="welcome-orb welcome-orb--two" />
          <p className="shell-eyebrow">YOUR SPACE, YOUR PACE</p>
          <h2>Good to have you here<span>.</span></h2>
          <p>Your Nodemia feed will live here. Follow people and interests to start shaping what you see.</p>
          <div className="welcome-signature"><span /> CONNECT <i /> CREATE <i /> GROW</div>
        </section>
        <section className="shell-empty-card">
          <div className="empty-icon"><NavIcon name="home" /></div>
          <h3>Your feed starts here</h3>
          <p>Posts from people and communities you follow will appear in this space.</p>
        </section>
      </>
    );
  }

  if (active === "reels") {
    return (
      <section className="shell-empty-card shell-empty-card--large">
        <div className="empty-icon"><NavIcon name="reels" /></div>
        <p className="shell-eyebrow">SHORT-FORM VIDEO</p>
        <h3>Reels are coming into focus.</h3>
        <p>This is where short videos and creative clips will appear. The viewing and publishing experience still needs to be built.</p>
      </section>
    );
  }

  if (active === "send") {
    return (
      <section className="shell-empty-card shell-empty-card--large">
        <div className="empty-icon"><NavIcon name="send" /></div>
        <p className="shell-eyebrow">PRIVATE CONVERSATIONS</p>
        <h3>Your conversations belong here.</h3>
        <p>Messaging is not connected yet. This section is ready for the conversation list and chat interface.</p>
      </section>
    );
  }

  return (
    <section className="profile-overview-card">
      <div className="profile-avatar">{(username || "N").slice(0, 1).toUpperCase()}</div>
      <p className="shell-eyebrow">YOUR N O D E M I A IDENTITY</p>
      <h3>@{username || "member"}</h3>
      <p>Manage your profile, personal details, and public identity here.</p>
    </section>
  );
}

export default function AuthenticatedShell({ session, onSignOut, busy }) {
  const [active, setActive] = useState("home");
  const user = session?.user;
  const username = user?.user_metadata?.username || user?.email?.split("@")[0] || "member";
  const activeItem = NAV_ITEMS.find((item) => item.id === active) || NAV_ITEMS[0];

  return (
    <main className="social-shell">
      <div className="shell-ambient shell-ambient--left" />
      <div className="shell-ambient shell-ambient--right" />

      <aside className="desktop-sidebar" aria-label="Main navigation">
        <div className="desktop-sidebar-brand"><Brand /></div>
        <div className="desktop-nav-caption">WORKSPACE</div>
        <nav className="desktop-navigation">
          {NAV_ITEMS.map((item) => (
            <NavigationButton
              key={item.id}
              item={item}
              active={active === item.id}
              onClick={() => setActive(item.id)}
            />
          ))}
        </nav>
        <div className="desktop-sidebar-bottom">
          <div className="sidebar-user">
            <span className="sidebar-avatar">{username.slice(0, 1).toUpperCase()}</span>
            <span className="sidebar-user-copy"><strong>@{username}</strong><small>Personal account</small></span>
          </div>
          <button className="sidebar-signout" type="button" onClick={onSignOut} disabled={busy}>
            <span className="signout-symbol">↗</span>
            <span className="navigation-label">Sign out</span>
          </button>
        </div>
      </aside>

      <div className="mobile-shell-topbar">
        <Brand />
        <span className="mobile-user-avatar">{username.slice(0, 1).toUpperCase()}</span>
      </div>

      <section className="shell-main-content">
        <header className="shell-page-header">
          <div>
            <p className="shell-eyebrow">N O D E M I A <span className="header-separator">/</span> {activeItem.label.toUpperCase()}</p>
            <h1>{activeItem.label}<span>.</span></h1>
            <p>{activeItem.description}</p>
          </div>
          <button className="header-profile-button" type="button" onClick={() => setActive("profile")} aria-label="Open profile">
            <span>{username.slice(0, 1).toUpperCase()}</span>
          </button>
        </header>

        <div className="shell-content-stage">
          <EmptyPanel active={active} username={username} />
          {active === "profile" ? (
            <button className="profile-signout-button" type="button" onClick={onSignOut} disabled={busy}>
              {busy ? "Signing out…" : "Sign out"}
            </button>
          ) : null}
        </div>
        <footer className="shell-footer">
          <span>© {new Date().getFullYear()} Nodemia</span>
          <span>WHERE PEOPLE AND IDEAS CONNECT</span>
        </footer>
      </section>

      <nav className="mobile-glass-navigation" aria-label="Main navigation">
        <div className="mobile-glass-sheen" aria-hidden="true" />
        {NAV_ITEMS.map((item) => (
          <NavigationButton
            key={item.id}
            item={item}
            mobile
            active={active === item.id}
            onClick={() => setActive(item.id)}
          />
        ))}
      </nav>
    </main>
  );
}

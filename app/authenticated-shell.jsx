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

  return (
    <section className="shell-empty-card shell-empty-card--large">
      <div className="empty-icon"><NavIcon name="send" /></div>
      <p className="shell-eyebrow">PRIVATE CONVERSATIONS</p>
      <h3>Your conversations belong here.</h3>
      <p>Messaging is not connected yet. This section is ready for the conversation list and chat interface.</p>
    </section>
  );
}

function ProfileEmptyState({ type }) {
  const copy = {
    Posts: ["No posts yet", "When you publish something, it will appear here."],
    Photos: ["No photos yet", "Photos you share on Nodemia will be collected here."],
    Reels: ["No reels yet", "Your short videos will appear here when publishing is available."],
  };
  const selected = copy[type] || copy.Posts;
  return (
    <section className="profile-empty-state">
      <div className="profile-empty-icon"><NavIcon name={type === "Reels" ? "reels" : "home"} /></div>
      <h3>{selected[0]}</h3>
      <p>{selected[1]}</p>
    </section>
  );
}

function ProfilePage({ user, supabase }) {
  const metadata = user?.user_metadata || {};
  const usernameSource = metadata.username || user?.email?.split("@")[0] || "member";
  const username = typeof usernameSource === "string" ? usernameSource : "member";
  const [profile, setProfile] = useState(() => ({
    full_name: typeof metadata.full_name === "string" ? metadata.full_name : typeof metadata.fullName === "string" ? metadata.fullName : "",
    bio: typeof metadata.bio === "string" ? metadata.bio : "",
    location: typeof metadata.location === "string" ? metadata.location : "",
    birthday: typeof metadata.birthday === "string" ? metadata.birthday : "",
    avatar_url: typeof metadata.avatar_url === "string" ? metadata.avatar_url : "",
  }));
  const [draft, setDraft] = useState(profile);
  const [activeTab, setActiveTab] = useState("Posts");
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const displayName = profile.full_name.trim() || username;
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "N";
  const completion = [profile.full_name, profile.bio, profile.location, profile.birthday].filter((value) => Boolean(value && value.trim())).length;

  function openEditor() {
    setDraft(profile);
    setNotice("");
    setEditOpen(true);
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!supabase || saving) return;
    setSaving(true);
    setNotice("");

    const nextProfile = {
      full_name: draft.full_name.trim(),
      bio: draft.bio.trim(),
      location: draft.location.trim(),
      birthday: draft.birthday,
      avatar_url: profile.avatar_url,
    };

    try {
      const { error } = await supabase.auth.updateUser({ data: nextProfile });
      if (error) throw error;
      setProfile(nextProfile);
      setEditOpen(false);
      setNotice("Your profile has been updated.");
    } catch (saveError) {
      setNotice(saveError instanceof Error ? saveError.message : "Your profile could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function updateDraft(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function renderTab() {
    if (activeTab === "About") {
      return (
        <section className="profile-about-details">
          <div className="profile-section-heading"><h2>About me</h2><button type="button" onClick={openEditor}>Edit</button></div>
          <p className="profile-about-copy">{profile.bio || "Add a short introduction so people know a little more about you."}</p>
          <div className="profile-about-facts">
            <div><span className="profile-fact-icon">⌖</span><span><small>Lives in</small><strong>{profile.location || "Not added yet"}</strong></span></div>
            <div><span className="profile-fact-icon">◷</span><span><small>Birthday</small><strong>{profile.birthday || "Not added yet"}</strong></span></div>
          </div>
          <button type="button" className="profile-edit-inline" onClick={openEditor}>Edit profile information</button>
        </section>
      );
    }

    if (activeTab !== "Posts") return <ProfileEmptyState type={activeTab} />;

    return (
      <>
        <section className="profile-composer">
          <div className="profile-composer-top">
            <span className="profile-mini-avatar">{initials.slice(0, 1)}</span>
            <button type="button" className="profile-composer-prompt" disabled aria-disabled="true">What’s on your mind?</button>
            <span className="profile-composer-image" aria-hidden="true">▧</span>
          </div>
          <div className="profile-composer-actions">
            <button type="button" disabled><span className="composer-action-dot composer-action-dot--pink">▶</span> Reel</button>
            <button type="button" disabled><span className="composer-action-dot composer-action-dot--red">●</span> Live</button>
          </div>
          <div className="profile-manage-row">
            <button type="button" disabled>▦ <span>Manage posts</span></button>
            <span>Posting tools are not connected yet</span>
          </div>
        </section>
        <ProfileEmptyState type="Posts" />
      </>
    );
  }

  return (
    <div className="profile-page">
      <section className="profile-cover" aria-label="Profile cover">
        <div className="profile-cover-glow profile-cover-glow--one" />
        <div className="profile-cover-glow profile-cover-glow--two" />
        <div className="profile-cover-caption">YOUR SPACE ON NODEMIA</div>
      </section>

      <section className="profile-identity-card">
        <button className="profile-avatar-button" type="button" onClick={openEditor} aria-label="Edit profile">
          {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : <span>{initials}</span>}
          <i aria-hidden="true">+</i>
        </button>
        <div className="profile-identity-copy">
          <p className="profile-eyebrow">YOUR PROFILE</p>
          <h1>{displayName}</h1>
          <p className="profile-handle">@{username}</p>
          <div className="profile-stat-line" aria-label="Profile statistics">
            <span><strong>0</strong> Friends</span>
            <span><strong>0</strong> Posts</span>
            <span><strong>0</strong> Photos</span>
          </div>
        </div>
        <div className="profile-header-actions">
          <button type="button" className="profile-edit-button" onClick={openEditor}>Edit profile</button>
          <button type="button" className="profile-share-button" onClick={() => setNotice("Public profile sharing will be available when public profile pages are enabled.")}>Share</button>
        </div>
      </section>

      <div className="profile-fact-chips">
        <button type="button" onClick={() => setActiveTab("About")}>ⓘ <span>About</span></button>
        <button type="button" onClick={openEditor}>◷ <span>{profile.birthday || "Add birthday"}</span></button>
        <button type="button" onClick={openEditor}>⌖ <span>{profile.location || "Add location"}</span></button>
      </div>

      {notice ? <p className="profile-notice" role="status">{notice}</p> : null}

      <div className="profile-content-grid">
        <div className="profile-main-column">
          <section className="profile-friends-card">
            <div className="profile-section-heading">
              <h2>Friends</h2>
              <button type="button" onClick={() => setNotice("People and friend connections will appear here when discovery is connected.")}>See all</button>
            </div>
            <div className="profile-friends-empty">
              <span className="profile-friends-symbol"><NavIcon name="profile" /></span>
              <div><strong>Your people will appear here</strong><p>Connect with people to build your friends list.</p></div>
            </div>
          </section>

          <div className="profile-tabs" role="tablist" aria-label="Profile content">
            {["Posts", "Photos", "Reels", "About"].map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                className={activeTab === tab ? "is-active" : ""}
                onClick={() => setActiveTab(tab)}
              >{tab}</button>
            ))}
            <button type="button" className="profile-filter-button" aria-label="Profile filters" onClick={() => setNotice("Filters will be available when posts and media are connected.")}>☷</button>
          </div>

          <div className="profile-posts-heading">
            <h2>{activeTab === "Posts" ? "All posts" : activeTab}</h2>
            {activeTab === "Posts" ? <span>Latest first</span> : null}
          </div>
          {renderTab()}
        </div>

        <aside className="profile-side-column">
          <section className="profile-about-card">
            <div className="profile-section-heading"><h2>About me</h2><button type="button" onClick={openEditor}>Edit</button></div>
            <p>{profile.bio || "Add a short bio to introduce yourself to the Nodemia community."}</p>
            <div className="profile-side-facts">
              <span>⌖ {profile.location || "Add your location"}</span>
              <span>◷ {profile.birthday || "Add your birthday"}</span>
            </div>
          </section>
          <section className="profile-progress-card">
            <span className="profile-progress-label">PROFILE SETUP</span>
            <strong>{completion} of 4 details added</strong>
            <div className="profile-progress-track"><span style={{ width: (completion / 4) * 100 + "%" }} /></div>
            <p>Add details to help people recognize and connect with you.</p>
            <button type="button" onClick={openEditor}>Complete profile</button>
          </section>
        </aside>
      </div>

      {editOpen ? (
        <div className="profile-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving) setEditOpen(false);
        }}>
          <section className="profile-edit-modal" role="dialog" aria-modal="true" aria-labelledby="profile-edit-title">
            <div className="profile-modal-heading">
              <div><p className="profile-eyebrow">YOUR IDENTITY</p><h2 id="profile-edit-title">Edit profile</h2></div>
              <button type="button" className="profile-modal-close" onClick={() => setEditOpen(false)} disabled={saving} aria-label="Close">×</button>
            </div>
            <form onSubmit={saveProfile}>
              <label>Display name<input value={draft.full_name} onChange={(event) => updateDraft("full_name", event.target.value)} placeholder={username} maxLength={60} /></label>
              <label>About me<textarea value={draft.bio} onChange={(event) => updateDraft("bio", event.target.value)} placeholder="Write a short introduction..." rows={3} maxLength={240} /></label>
              <div className="profile-modal-two-fields">
                <label>Location<input value={draft.location} onChange={(event) => updateDraft("location", event.target.value)} placeholder="City or country" maxLength={80} /></label>
                <label>Birthday<input type="date" value={draft.birthday} onChange={(event) => updateDraft("birthday", event.target.value)} /></label>
              </div>
              <p className="profile-modal-hint">Profile photo uploads will be added with media storage.</p>
              <div className="profile-modal-actions">
                <button type="button" className="profile-modal-cancel" onClick={() => setEditOpen(false)} disabled={saving}>Cancel</button>
                <button type="submit" className="profile-modal-save" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default function AuthenticatedShell({ session, onSignOut, busy, supabase }) {
  const [active, setActive] = useState("home");
  const user = session?.user;
  const username = user?.user_metadata?.username || user?.email?.split("@")[0] || "member";
  const activeItem = NAV_ITEMS.find((item) => item.id === active) || NAV_ITEMS[0];

  return (
    <main className={"social-shell" + (active === "profile" ? " social-shell--profile" : "")}>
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

      {active !== "profile" ? (
        <div className="mobile-shell-topbar">
          <Brand />
          <span className="mobile-user-avatar">{username.slice(0, 1).toUpperCase()}</span>
        </div>
      ) : null}

      <section className="shell-main-content">
        {active !== "profile" ? (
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
        ) : null}

        <div className="shell-content-stage">
          {active === "profile" ? <ProfilePage user={user} supabase={supabase} /> : <EmptyPanel active={active} username={username} />}
        </div>
        {active !== "profile" ? (
          <footer className="shell-footer">
            <span>© {new Date().getFullYear()} Nodemia</span>
            <span>WHERE PEOPLE AND IDEAS CONNECT</span>
          </footer>
        ) : null}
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

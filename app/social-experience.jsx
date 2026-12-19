"use client";

import { useMemo, useRef, useState } from "react";

const STORIES = [
  { id: "mugambi", name: "mugambi", initials: "MN", tone: "forest", seen: false },
  { id: "ryaanxiv", name: "ryaanxiv", initials: "RX", tone: "sunset", seen: false },
  { id: "gloria", name: "pbg.gloria", initials: "PG", tone: "green", seen: false },
  { id: "mancity", name: "mancity", initials: "MC", tone: "mint", seen: true },
  { id: "yael", name: "yael", initials: "YL", tone: "forest", seen: false },
  { id: "prince", name: "prince", initials: "PI", tone: "sunset", seen: false },
  { id: "ryan", name: "ryan.ulk", initials: "RY", tone: "green", seen: false },
];

const CHATS = [
  { id: "yael", initials: "YL", name: "Yael", preview: "Ngo tugupostinge 🚀", time: "10:42", unread: 2, tone: "forest", verified: false, kind: "person" },
  { id: "mossgrove", initials: "MS", name: "Mossgrove Studio", preview: "✓✓ Your order quote is ready.", time: "09:15", unread: 0, tone: "sunset", verified: false, kind: "business" },
  { id: "software", initials: "CS", name: "CS Software Group", preview: "Prince: Let's review the UI sprint", time: "Yesterday", unread: 0, tone: "mint", verified: false, kind: "group" },
  { id: "ryanulk", initials: "RY", name: "Ryan ULK", preview: "✓✓ Yeah for the storefront API", time: "15 Dec", unread: 0, tone: "green", verified: false, kind: "person" },
];

function Icon({ name, size = 22, filled = false, strokeWidth = 1.9 }) {
  const common = {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: filled ? "currentColor" : "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  switch (name) {
    case "plus": return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
    case "search": return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>;
    case "heart": return <svg {...common}><path d="M20.8 8.7c0 4.6-8.8 10.1-8.8 10.1S3.2 13.3 3.2 8.7a4.5 4.5 0 0 1 8.8-1.3 4.5 4.5 0 0 1 8.8 1.3Z" /></svg>;
    case "comment": return <svg {...common}><path d="M20 11.5a7.8 7.8 0 0 1-8 7.5 8.6 8.6 0 0 1-3.1-.6L4 20l1.2-4A7.2 7.2 0 0 1 4 11.5 7.8 7.8 0 0 1 12 4a7.8 7.8 0 0 1 8 7.5Z" /></svg>;
    case "send": return <svg {...common}><path d="m21 3-7.5 18-3.2-7.3L3 10.5 21 3Z" /><path d="m10.3 13.7 5-5" /></svg>;
    case "bookmark": return <svg {...common}><path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z" /></svg>;
    case "home": return <svg {...common}><path d="m3 10 9-7 9 7v9.5A1.5 1.5 0 0 1 19.5 21h-15A1.5 1.5 0 0 1 3 19.5V10Z" /><path d="M9 21v-6.5A1.5 1.5 0 0 1 10.5 13h3a1.5 1.5 0 0 1 1.5 1.5V21" /></svg>;
    case "reels": return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="m10 8.5 6 3.5-6 3.5v-7Z" fill="currentColor" stroke="none" /></svg>;
    case "user": return <svg {...common}><circle cx="12" cy="8" r="3.7" /><path d="M4.5 20c.7-3.5 3.2-5.3 7.5-5.3s6.8 1.8 7.5 5.3" /></svg>;
    case "edit": return <svg {...common}><path d="m4 16.8-.8 4 4-.8L20 7.2 16.8 4 4 16.8Z" /><path d="m14.8 6 3.2 3.2" /></svg>;
    case "menu": return <svg {...common}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
    case "close": return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
    case "check": return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    case "back": return <svg {...common}><path d="M19 12H5m7 7-7-7 7-7" /></svg>;
    case "cart": return <svg {...common}><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>;
    case "settings": return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.8-.6a7.5 7.5 0 0 1-1.5.9l-.3 1.9h-2.8l-.3-1.9a7.5 7.5 0 0 1-1.5-.9l-1.8.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8L6.1 12l1.4-2.4 1.8.6a7.5 7.5 0 0 1 1.5-.9l.3-1.9h2.8l.3 1.9a7.5 7.5 0 0 1 1.5.9l1.8-.6 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9Z" /></svg>;
    case "image": return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>;
    case "more": return <svg {...common}><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></svg>;
    case "spark": return <svg {...common}><path d="m12 2 1.8 7.2L21 12l-7.2 1.8L12 21l-1.8-7.2L3 12l7.2-2.8L12 2Z" /></svg>;
    default: return <svg {...common}><circle cx="12" cy="12" r="8" /></svg>;
  }
}

function Avatar({ initials, tone = "forest", size = "md", ring = false, className = "" }) {
  return (
    <span className={`nd-avatar nd-avatar--${tone} nd-avatar--${size}${ring ? " nd-avatar--ring" : ""} ${className}`} aria-hidden="true">
      {initials}
    </span>
  );
}

function Wordmark() {
  return <div className="nd-wordmark" aria-label="nodemia">nodemia<span>.</span></div>;
}

function StoryTile({ story, onClick, compact = false }) {
  return (
    <button className={`nd-story-item${compact ? " nd-story-item--compact" : ""}`} type="button" onClick={onClick} aria-label={`Open ${story.name} story`}>
      <span className={`nd-story-frame${story.seen ? " is-seen" : ""}`}>
        <Avatar initials={story.initials} tone={story.tone} size={compact ? "xs" : "story"} />
        {story.id === "your-story" ? <i className="nd-story-add">+</i> : null}
      </span>
      {!compact ? <span className="nd-story-name">{story.name}</span> : null}
    </button>
  );
}

export default function SocialExperience({ user, supabase, onSignOut, busy }) {
  const metadata = user?.user_metadata || {};
  const userName = metadata.full_name || metadata.fullName || "Ba Rouk";
  const username = metadata.username || user?.email?.split("@")[0] || "ba_rouk1";
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "BR";
  const [activeTab, setActiveTab] = useState("home");
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState("All");
  const [discovery, setDiscovery] = useState(55);
  const [aiPrompt, setAiPrompt] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStory, setSelectedStory] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createStep, setCreateStep] = useState(1);
  const [postCaption, setPostCaption] = useState("");
  const [postLocation, setPostLocation] = useState("");
  const [aiLabel, setAiLabel] = useState(false);
  const [selectedFile, setSelectedFile] = useState("");
  const [publishedPost, setPublishedPost] = useState(null);
  const [liked, setLiked] = useState({});
  const [saved, setSaved] = useState({});
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState(["That finish was unreal! ⚽", "The energy in this one 🔥"]);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionTarget, setCollectionTarget] = useState("matchday");
  const [selectedCollections, setSelectedCollections] = useState(["Saved"]);
  const [storyExpanded, setStoryExpanded] = useState(false);
  const [chatFilter, setChatFilter] = useState("All");
  const [chatSearch, setChatSearch] = useState("");
  const [activeChat, setActiveChat] = useState(null);
  const [chatDraft, setChatDraft] = useState("");
  const [chatMessages, setChatMessages] = useState({});
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileName, setProfileName] = useState(userName);
  const [profileBio, setProfileBio] = useState(metadata.bio || "Creator & Builder");
  const [following, setFollowing] = useState(false);
  const [reelLiked, setReelLiked] = useState(false);
  const [reelSaved, setReelSaved] = useState(false);

  function notify(message) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }

  const storyList = useMemo(() => [
    { id: "your-story", name: "Your story", initials: initials.slice(0, 2), tone: "mint", seen: true },
    ...STORIES,
  ], [initials]);

  const posts = useMemo(() => {
    const defaultPosts = [
      { id: "matchday", type: "social", account: "mancity", initials: "MC", tone: "forest", detail: "Matchday highlight · 2h", verified: true, likes: 3082, comments: 43, caption: "Full highlights now live on our profile storefront.", headline: "What a finish in the 88th minute ⚽" },
      { id: "desk-lamp", type: "product", account: "Mossgrove Studio", initials: "MS", tone: "sunset", detail: "Product · Kigali, Rwanda", verified: false, likes: 486, comments: 18, caption: "Minimal Desk Lamp · Warm emerald anodized finish.", headline: "Minimal Desk Lamp" },
    ];
    return publishedPost ? [publishedPost, ...defaultPosts] : defaultPosts;
  }, [publishedPost]);

  const filteredChats = useMemo(() => {
    const term = chatSearch.trim().toLowerCase();
    return CHATS.filter((chat) => {
      const matchTerm = !term || [chat.name, chat.preview].join(" ").toLowerCase().includes(term);
      const matchFilter = chatFilter === "All"
        || (chatFilter === "Unread" && chat.unread > 0)
        || (chatFilter === "Groups" && chat.kind === "group")
        || (chatFilter === "Business" && chat.kind === "business");
      return matchTerm && matchFilter;
    });
  }, [chatSearch, chatFilter]);

  function openCreate() {
    setCreateStep(1);
    setCreateOpen(true);
  }

  function publishPost() {
    const newPost = {
      id: `local-${Date.now()}`,
      type: "social",
      account: profileName || userName,
      initials,
      tone: "forest",
      detail: postLocation ? `Post · ${postLocation}` : "Post · Just now",
      verified: false,
      likes: 0,
      comments: 0,
      caption: postCaption.trim() || "A new moment from my Nodemia profile.",
      headline: selectedFile ? selectedFile : "A new moment, shared on Nodemia",
      local: true,
      aiAssisted: aiLabel,
    };
    setPublishedPost(newPost);
    setCreateOpen(false);
    setCreateStep(1);
    setPostCaption("");
    setPostLocation("");
    setSelectedFile("");
    setAiLabel(false);
    setActiveTab("home");
    notify("Post added to this preview session.");
  }

  function openComments(postId) {
    setCollectionTarget(postId);
    setCommentsOpen(true);
  }

  function toggleSaved(postId) {
    setCollectionTarget(postId);
    if (saved[postId]) {
      setSaved((current) => ({ ...current, [postId]: false }));
      notify("Removed from saved posts.");
    } else {
      setCollectionOpen(true);
    }
  }

  function saveCollections() {
    setSaved((current) => ({ ...current, [collectionTarget]: true }));
    setCollectionOpen(false);
    notify(`Saved to ${selectedCollections.join(", ") || "your collection"}.`);
  }

  function openChat(chat) {
    setActiveChat(chat);
    setActiveTab("chats");
  }

  function sendChatMessage() {
    const message = chatDraft.trim();
    if (!message || !activeChat) return;
    setChatMessages((current) => ({
      ...current,
      [activeChat.id]: [...(current[activeChat.id] || []), message],
    }));
    setChatDraft("");
    notify("Message added to this local preview.");
  }

  function saveProfile() {
    if (!supabase) {
      notify("Profile editing is unavailable right now.");
      return;
    }
    supabase.auth.updateUser({ data: { full_name: profileName.trim(), bio: profileBio.trim() } })
      .then(({ error }) => {
        if (error) throw error;
        setProfileEditOpen(false);
        notify("Profile details updated.");
      })
      .catch((error) => notify(error?.message || "Profile update failed."));
  }

  function sendAiPrompt() {
    if (!aiPrompt.trim()) {
      notify("Enter a topic or instruction for your feed.");
      return;
    }
    setAiOpen(false);
    notify("Feed preference applied to this preview session.");
    setAiPrompt("");
  }

  function startSellerChat() {
    const seller = CHATS.find((chat) => chat.id === "mossgrove");
    setActiveChat(seller);
    setActiveTab("chats");
    notify("Mossgrove Studio chat opened with the desk lamp attached.");
  }

  function renderHome() {
    const searchResults = posts.filter((post) => !searchTerm.trim() || [post.account, post.detail, post.caption, post.headline].join(" ").toLowerCase().includes(searchTerm.toLowerCase()));
    return (
      <div className="nd-page-scroll nd-home-page">
        <header className="nd-home-header">
          <button type="button" className="nd-icon-button" onClick={openCreate} aria-label="Create a post"><Icon name="plus" size={27} /></button>
          <Wordmark />
          <div className="nd-header-tools">
            <button type="button" className={`nd-icon-button${searchOpen ? " is-active" : ""}`} onClick={() => setSearchOpen((value) => !value)} aria-label="Search"><Icon name="search" size={23} /></button>
            <button type="button" className="nd-icon-button nd-heart-notice" onClick={() => notify("You are all caught up.")} aria-label="Notifications"><Icon name="heart" size={23} /></button>
          </div>
        </header>

        {searchOpen ? (
          <div className="nd-home-search"><Icon name="search" size={18} /><input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search posts and creators…" autoFocus /><button type="button" onClick={() => { setSearchOpen(false); setSearchTerm(""); }} aria-label="Close search"><Icon name="close" size={18} /></button></div>
        ) : null}

        <section className="nd-stories-row" aria-label="All available stories">
          {storyList.map((story) => <StoryTile key={story.id} story={story} onClick={() => story.id === "your-story" ? openCreate() : setSelectedStory(story)} />)}
        </section>

        <section className="nd-feed-list">
          {searchResults.map((post) => (
            <article className="nd-post" key={post.id}>
              <div className="nd-post-header">
                <div className="nd-post-person">
                  <Avatar initials={post.initials} tone={post.tone} size="md" />
                  <div className="nd-post-identity">
                    <strong>{post.account}{post.verified ? <i className="nd-verified">✓</i> : null}</strong>
                    <span>{post.detail}</span>
                  </div>
                </div>
                {post.type === "product"
                  ? <span className="nd-storefront-badge">Storefront</span>
                  : <button type="button" className="nd-follow-subtle" onClick={() => notify("Follow actions will sync when the social graph is connected.")}>Follow</button>}
              </div>

              {post.type === "social" ? (
                <div className="nd-match-media">
                  <span className="nd-match-label">LIVE MATCHDAY</span>
                  <strong>{post.headline}</strong>
                </div>
              ) : (
                <div className="nd-product-wrap">
                  <div className="nd-product-card">
                    <div className="nd-product-art"><div className="nd-lamp-shade" /><div className="nd-lamp-stem" /><div className="nd-lamp-base" /></div>
                    <div className="nd-product-info"><span className="nd-product-kicker">MOSSgrove OBJECTS</span><strong>{post.headline}</strong><span>Warm emerald anodized finish</span><b>$48.00</b></div>
                  </div>
                  <div className="nd-product-bottom-actions">
                    <button type="button" onClick={() => notify("Cart is a preview only; checkout is not connected.")}><Icon name="cart" size={18} /> Add to cart</button>
                    <button type="button" onClick={startSellerChat}><Icon name="send" size={17} /> Ask seller</button>
                  </div>
                </div>
              )}

              <div className="nd-post-actions">
                <div className="nd-post-action-group">
                  <button type="button" className={liked[post.id] ? "is-liked" : ""} onClick={() => setLiked((current) => ({ ...current, [post.id]: !current[post.id] }))} aria-label="Like post"><Icon name="heart" size={22} filled={!!liked[post.id]} /><span>{(post.likes + (liked[post.id] ? 1 : 0)).toLocaleString()}</span></button>
                  <button type="button" onClick={() => openComments(post.id)} aria-label="Comment"><Icon name="comment" size={22} /><span>{post.comments}</span></button>
                  <button type="button" onClick={() => notify("Share link is not available until public posts are connected.")} aria-label="Share"><Icon name="send" size={22} /></button>
                </div>
                <button type="button" className={saved[post.id] ? "is-saved" : ""} onClick={() => toggleSaved(post.id)} aria-label="Save post"><Icon name="bookmark" size={22} filled={!!saved[post.id]} /></button>
              </div>
              <p className="nd-post-caption"><strong>{post.account}</strong> {post.caption}{post.local && post.aiAssisted ? <span className="nd-ai-label">AI-assisted</span> : null}</p>
            </article>
          ))}
          {!searchResults.length ? <div className="nd-empty-search">No posts match “{searchTerm}”.</div> : null}
        </section>
      </div>
    );
  }

  function renderReels() {
    return (
      <div className="nd-page-scroll nd-reels-page">
        <div className="nd-reel-gradient" />
        <header className="nd-reels-header"><h1>Reels</h1><button type="button" onClick={openCreate} aria-label="Create reel"><Icon name="plus" size={24} /></button></header>
        <div className="nd-reel-visual"><span className="nd-reel-orbit nd-reel-orbit--one" /><span className="nd-reel-orbit nd-reel-orbit--two" /><div className="nd-reel-mark">n<span>.</span></div><p>CREATE<br />WITHOUT<br />LIMITS</p><span className="nd-reel-glow" /></div>
        <div className="nd-reel-action-rail">
          <button type="button" className={reelLiked ? "is-liked" : ""} onClick={() => setReelLiked((value) => !value)}><Icon name="heart" size={28} filled={reelLiked} /><span>{reelLiked ? "223.1K" : "223K"}</span></button>
          <button type="button" onClick={() => openComments("reel")}><Icon name="comment" size={27} /><span>531</span></button>
          <button type="button" className={reelSaved ? "is-saved" : ""} onClick={() => { setReelSaved((value) => !value); notify(reelSaved ? "Reel removed from saved." : "Reel saved to your collection."); }}><Icon name="bookmark" size={27} filled={reelSaved} /><span>Save</span></button>
        </div>
        <div className="nd-reel-copy">
          <div className="nd-reel-creator"><Avatar initials="TJ" tone="sunset" size="sm" /><strong>tristanj22 <i>✓</i></strong><button type="button" onClick={() => notify("Follow will sync when the social graph is connected.")}>Follow</button></div>
          <p>Building programmable social storefronts in light mode ✧ #nodemia</p>
        </div>
      </div>
    );
  }

  function renderProfile() {
    return (
      <div className="nd-page-scroll nd-profile-page">
        <section className="nd-profile-hero">
          <div className="nd-profile-topline">
            <button type="button" className="nd-account-switch" onClick={() => setProfileMenuOpen((value) => !value)}>@{username} <span>▾</span></button>
            <button type="button" className="nd-profile-menu-button" onClick={() => setSettingsOpen(true)} aria-label="Settings"><Icon name="menu" size={22} /></button>
          </div>
          <div className="nd-profile-intro">
            <Avatar initials={initials} tone="sunset" size="xl" className="nd-profile-avatar" />
            <h1>{profileName || "Ba Rouk"}</h1>
            <p>{profileBio || "Creator & Builder"} · Kigali, Rwanda</p>
            <div className="nd-profile-stats"><span><strong>536</strong> Followers</span><span><strong>965</strong> Following</span></div>
            <div className="nd-profile-actions"><button type="button" onClick={() => { setFollowing((value) => !value); notify(following ? "Unfollowed in this preview." : "Following in this preview."); }}>{following ? "Following" : "Follow"}</button><button type="button" onClick={() => { setActiveTab("chats"); setActiveChat(CHATS[0]); }}>Say hi</button></div>
          </div>
        </section>

        <section className="nd-mood-section">
          <div className="nd-section-title"><h2>Mood boards</h2><a href="https://barouk.nodemia.com" target="_blank" rel="noreferrer">barouk.nodemia.com</a></div>
          <div className="nd-mood-row">
            <div className="nd-mood-tile nd-mood-ui"><span>UI | UX</span></div>
            <div className="nd-mood-tile nd-mood-forms"><span>Forms</span></div>
            <div className="nd-mood-tile nd-mood-photos"><span>Photos</span></div>
            <div className="nd-mood-tile nd-mood-type"><span>Type</span></div>
          </div>
          <span className="nd-public-domain">PUBLIC DOMAIN · BAROUK.NODEMIA.COM</span>
        </section>

        <section className="nd-profile-posts">
          <div className="nd-section-title"><h2>Posts</h2><button type="button" onClick={() => notify("Post filters will be available when profile posts are connected.")}>All posts</button></div>
          <div className="nd-profile-grid">
            <div className="nd-grid-tile nd-grid-one" />
            <div className="nd-grid-tile nd-grid-two" />
            <div className="nd-grid-tile nd-grid-three" />
            <div className="nd-grid-tile nd-grid-four" />
            <div className="nd-grid-tile nd-grid-five" />
            <div className="nd-grid-tile nd-grid-six" />
          </div>
          <p className="nd-profile-preview-note">Sample profile layout · Live posts will appear here when publishing is connected.</p>
        </section>
      </div>
    );
  }

  function renderChats() {
    if (activeChat) {
      const messages = chatMessages[activeChat.id] || [];
      return (
        <div className="nd-page-scroll nd-chat-thread">
          <header className="nd-thread-header"><button type="button" onClick={() => setActiveChat(null)} aria-label="Back to chats"><Icon name="back" /></button><Avatar initials={activeChat.initials} tone={activeChat.tone} size="sm" /><div><strong>{activeChat.name}</strong><span>{activeChat.kind === "business" ? "Business account" : activeChat.kind === "group" ? "Group conversation" : "Active recently"}</span></div><button type="button" onClick={() => notify("Conversation details are part of the future messaging service.")} aria-label="More options"><Icon name="more" /></button></header>
          {activeChat.id === "mossgrove" ? <div className="nd-attached-product"><span>PRODUCT ATTACHED</span><strong>Minimal Desk Lamp · $48.00</strong></div> : null}
          <div className="nd-thread-messages"><div className="nd-message-bubble nd-message-in">{activeChat.id === "mossgrove" ? "Hello! Thanks for your interest in the Minimal Desk Lamp." : "Muraho! How are things going?"}</div><div className="nd-message-bubble nd-message-out">Hey! I wanted to connect with you here.</div>{messages.map((message, index) => <div key={index} className="nd-message-bubble nd-message-out">{message}</div>)}</div>
          <form className="nd-chat-composer" onSubmit={(event) => { event.preventDefault(); sendChatMessage(); }}><input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} placeholder="Message…" /><button type="submit" aria-label="Send message"><Icon name="send" size={19} /></button></form>
        </div>
      );
    }
    const headerStories = [
      { id: "yael", name: "Yael", initials: "YL", tone: "forest" },
      { id: "prince", name: "Prince", initials: "PI", tone: "sunset" },
      { id: "ryan", name: "Ryan", initials: "RY", tone: "green" },
    ];
    return (
      <div className="nd-page-scroll nd-chats-page" onScroll={(event) => { if (event.currentTarget.scrollTop > 24) setStoryExpanded(false); }}>
        <header className="nd-chats-header">
          <h1>Chats<span>.</span></h1>
          <button type="button" className="nd-chat-story-cluster" onClick={() => setStoryExpanded((value) => !value)} aria-label="Expand stories">
            {headerStories.map((story, index) => <Avatar key={story.id} initials={story.initials} tone={story.tone} size="xs" className={`nd-cluster-avatar nd-cluster-avatar--${index}`} />)}
          </button>
          <button type="button" className="nd-icon-button nd-chat-compose" onClick={() => notify("New message recipient search is not connected yet.")} aria-label="New message"><Icon name="edit" size={23} /></button>
        </header>

        {storyExpanded ? <div className="nd-chat-story-drawer">{storyList.slice(1).map((story) => <StoryTile key={story.id} story={story} onClick={() => setSelectedStory(story)} />)}</div> : null}

        <div className="nd-chat-search"><Icon name="search" size={19} /><input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder="Ask nodemia AI or Search chats…" /><button type="button" onClick={() => { setAiOpen(true); setAiTopic("All"); }} aria-label="Ask Nodemia AI"><span>n.</span></button></div>
        <div className="nd-chat-filters">{["All", "Unread", "Groups", "Business"].map((filter) => <button key={filter} type="button" className={chatFilter === filter ? "is-active" : ""} onClick={() => setChatFilter(filter)}>{filter}</button>)}</div>

        <div className="nd-chat-list">{filteredChats.map((chat) => <button type="button" className="nd-chat-row" key={chat.id} onClick={() => openChat(chat)}><Avatar initials={chat.initials} tone={chat.tone} size="chat" /><span className="nd-chat-row-copy"><strong>{chat.name}</strong><span className="nd-chat-preview">{chat.preview}</span></span><span className="nd-chat-row-meta"><time className={chat.unread ? "is-unread" : ""}>{chat.time}</time>{chat.unread ? <i>{chat.unread}</i> : null}</span></button>)}</div>
      </div>
    );
  }

  return (
    <main className="nd-app-shell">
      <div className="nd-phone-frame">
        <div className={`nd-phone-screen nd-screen--${activeTab}`}>
          {activeTab === "home" ? renderHome() : activeTab === "reels" ? renderReels() : activeTab === "profile" ? renderProfile() : renderChats()}

          <div className="nd-bottom-controls">
            <nav className="nd-bottom-nav" aria-label="Main navigation">
              {[
                { id: "home", label: "Home", icon: "home" },
                { id: "reels", label: "Reels", icon: "reels" },
                { id: "chats", label: "Messages", icon: "send" },
                { id: "profile", label: "Profile", icon: "user" },
              ].map((item) => <button type="button" key={item.id} className={activeTab === item.id ? "is-active" : ""} onClick={() => { setActiveTab(item.id); setActiveChat(null); }} aria-label={item.label} aria-current={activeTab === item.id ? "page" : undefined}><Icon name={item.icon} size={22} /></button>)}
            </nav>
            <button type="button" className="nd-ai-button" onClick={() => setAiOpen(true)} aria-label="Open Nodemia AI"><span>n</span><i>.</i></button>
          </div>

          {toast ? <div className="nd-toast" role="status">{toast}</div> : null}

          {aiOpen ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAiOpen(false); }}>
              <section className="nd-bottom-sheet nd-ai-sheet" role="dialog" aria-modal="true" aria-labelledby="nd-ai-title">
                <div className="nd-sheet-grabber" />
                <div className="nd-sheet-heading"><div><span className="nd-sheet-eyebrow">YOUR FEED, PROGRAMMED</span><h2 id="nd-ai-title">AI Feed Control</h2></div><button type="button" onClick={() => setAiOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
                <div className="nd-ai-topics">{["All", "Football", "Music", "Tech", "Local Business"].map((topic) => <button key={topic} type="button" className={aiTopic === topic ? "is-active" : ""} onClick={() => setAiTopic(topic)}>{topic}</button>)}</div>
                <div className="nd-range-heading"><span>Following</span><strong>Discovery</strong></div>
                <input className="nd-discovery-range" type="range" min="0" max="100" value={discovery} onChange={(event) => setDiscovery(Number(event.target.value))} aria-label="Following to Discovery balance" />
                <div className="nd-range-foot"><span>{100 - discovery}% Following</span><span>{discovery}% Discovery</span></div>
                <form className="nd-ai-prompt" onSubmit={(event) => { event.preventDefault(); sendAiPrompt(); }}><input value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} placeholder="Tell Nodemia what you want to see…" /><button type="submit"><Icon name="send" size={18} /></button></form>
                <p className="nd-sheet-disclaimer">Controls are stored for this preview session only.</p>
              </section>
            </div>
          ) : null}

          {createOpen ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
              <section className="nd-bottom-sheet nd-create-sheet" role="dialog" aria-modal="true" aria-labelledby="nd-create-title">
                <div className="nd-sheet-grabber" />
                <div className="nd-sheet-heading"><div><span className="nd-sheet-eyebrow">SHARE A MOMENT</span><h2 id="nd-create-title">New post</h2></div><button type="button" onClick={() => setCreateOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
                <div className="nd-step-indicator"><span className={createStep >= 1 ? "is-active" : ""}>1. Select media</span><i /><span className={createStep >= 2 ? "is-active" : ""}>2. Add details</span></div>
                {createStep === 1 ? <div className="nd-media-picker"><label><Icon name="image" size={30} /><strong>Select a photo or video</strong><span>Choose a file from your device</span><input type="file" accept="image/*,video/*" onChange={(event) => setSelectedFile(event.target.files?.[0]?.name || "")} /></label>{selectedFile ? <p>{selectedFile}</p> : null}<button type="button" disabled={!selectedFile} onClick={() => setCreateStep(2)}>Continue</button><button type="button" className="nd-text-button" onClick={() => setCreateStep(2)}>Continue without media</button></div> : <div className="nd-create-fields"><label>Caption<textarea rows="3" value={postCaption} onChange={(event) => setPostCaption(event.target.value)} placeholder="Write something for your community…" /></label><label>Location<input value={postLocation} onChange={(event) => setPostLocation(event.target.value)} placeholder="Add a location" /></label><label className="nd-ai-label-toggle"><input type="checkbox" checked={aiLabel} onChange={(event) => setAiLabel(event.target.checked)} /> Label as AI-assisted</label><div className="nd-create-actions"><button type="button" className="nd-text-button" onClick={() => setCreateStep(1)}>Back</button><button type="button" onClick={publishPost}>Share post</button></div></div>}
              </section>
            </div>
          ) : null}

          {selectedStory ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedStory(null); }}>
              <section className="nd-story-viewer" role="dialog" aria-modal="true" aria-label={selectedStory.name + " story"}>
                <div className="nd-story-viewer-head"><Avatar initials={selectedStory.initials} tone={selectedStory.tone} size="xs" /><strong>{selectedStory.name}</strong><button type="button" onClick={() => setSelectedStory(null)} aria-label="Close"><Icon name="close" /></button></div>
                <div className={`nd-story-viewer-content nd-story-viewer--${selectedStory.tone}`}><span>STORY</span><strong>A moment shared with the Nodemia community.</strong><p>Story playback is a visual preview until the story service is connected.</p></div>
              </section>
            </div>
          ) : null}

          {commentsOpen ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCommentsOpen(false); }}>
              <section className="nd-bottom-sheet nd-comments-sheet" role="dialog" aria-modal="true" aria-labelledby="nd-comments-title">
                <div className="nd-sheet-grabber" /><div className="nd-sheet-heading"><div><h2 id="nd-comments-title">Comments</h2><span className="nd-sheet-eyebrow">Join the conversation</span></div><button type="button" onClick={() => setCommentsOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
                <div className="nd-comment-list">{comments.map((comment, index) => <div className="nd-comment" key={index}><Avatar initials={index % 2 ? "PG" : "RX"} tone={index % 2 ? "green" : "sunset"} size="xs" /><p><strong>{index % 2 ? "pbg.gloria" : "ryaanxiv"}</strong>{comment}</p></div>)}</div>
                <div className="nd-emoji-row">{["❤️", "🔥", "👏", "😂", "⚽", "✨"].map((emoji) => <button key={emoji} type="button" onClick={() => setCommentText((value) => value + emoji)}>{emoji}</button>)}</div>
                <form className="nd-comment-composer" onSubmit={(event) => { event.preventDefault(); if (!commentText.trim()) return; setComments((current) => [...current, commentText.trim()]); setCommentText(""); notify("Comment added to this preview."); }}><input value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Add a comment…" /><button type="submit"><Icon name="send" size={18} /></button></form>
              </section>
            </div>
          ) : null}

          {collectionOpen ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCollectionOpen(false); }}>
              <section className="nd-bottom-sheet nd-collection-sheet" role="dialog" aria-modal="true" aria-labelledby="nd-collection-title">
                <div className="nd-sheet-grabber" /><div className="nd-sheet-heading"><div><span className="nd-sheet-eyebrow">KEEP IT CLOSE</span><h2 id="nd-collection-title">Add to collection</h2></div><button type="button" onClick={() => setCollectionOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
                {["Saved", "coding", "gospel"].map((collection) => <label key={collection} className="nd-collection-option"><span><i>{collection === "coding" ? "⌘" : collection === "gospel" ? "♫" : "▣"}</i>{collection}</span><input type="checkbox" checked={selectedCollections.includes(collection)} onChange={(event) => setSelectedCollections((current) => event.target.checked ? [...current, collection] : current.filter((value) => value !== collection))} /></label>)}
                <button type="button" className="nd-sheet-primary" onClick={saveCollections}>Save</button>
              </section>
            </div>
          ) : null}

          {profileMenuOpen ? (
            <div className="nd-popover-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileMenuOpen(false); }}>
              <section className="nd-account-popover"><strong>Switch account</strong><button type="button" className="is-current" onClick={() => setProfileMenuOpen(false)}><Avatar initials={initials} tone="sunset" size="xs" />@{username}<Icon name="check" size={17} /></button><button type="button" onClick={() => notify("Account switching will be available when multiple accounts are connected.")}>＋ Add account</button></section>
            </div>
          ) : null}

          {settingsOpen ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
              <section className="nd-bottom-sheet nd-settings-sheet" role="dialog" aria-modal="true" aria-labelledby="nd-settings-title">
                <div className="nd-sheet-grabber" /><div className="nd-sheet-heading"><div><span className="nd-sheet-eyebrow">ACCOUNT</span><h2 id="nd-settings-title">Settings</h2></div><button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
                <button type="button" onClick={() => { setSettingsOpen(false); setProfileEditOpen(true); }}>Edit profile</button>
                <button type="button" onClick={() => notify("Privacy controls will be added with account settings.")}>Privacy & security</button>
                <button type="button" onClick={() => notify("Account preferences will be added with account settings.")}>Preferences</button>
                <button type="button" className="nd-signout-button" disabled={busy} onClick={onSignOut}>Sign out</button>
              </section>
            </div>
          ) : null}

          {profileEditOpen ? (
            <div className="nd-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileEditOpen(false); }}>
              <section className="nd-bottom-sheet nd-edit-profile-sheet" role="dialog" aria-modal="true" aria-labelledby="nd-edit-profile-title">
                <div className="nd-sheet-grabber" /><div className="nd-sheet-heading"><h2 id="nd-edit-profile-title">Edit profile</h2><button type="button" onClick={() => setProfileEditOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
                <label>Name<input value={profileName} onChange={(event) => setProfileName(event.target.value)} /></label><label>Bio<textarea rows="3" value={profileBio} onChange={(event) => setProfileBio(event.target.value)} /></label><button className="nd-sheet-primary" type="button" onClick={saveProfile}>Save changes</button>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}

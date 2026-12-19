"use client";

import { useMemo, useState } from "react";

const STORIES = [
  { id: "mugambi", name: "mugambi", initials: "MN", tone: "emerald", note: "A new creator story preview" },
  { id: "ryaanxiv", name: "ryaanxiv", initials: "RX", tone: "orange", note: "A design and lifestyle story preview" },
  { id: "gloria", name: "pbg.gloria", initials: "PG", tone: "forest", note: "A community story preview" },
  { id: "mancity", name: "mancity", initials: "MC", tone: "seen", note: "A matchday story preview" },
];

const SUGGESTED_POSTS = [
  {
    id: "matchday",
    account: "mancity",
    initials: "MC",
    category: "Sports",
    detail: "Matchday highlight · 2h",
    headline: "What a finish in the 88th minute ⚽",
    caption: "Full highlights now live on our profile storefront.",
    likes: 3082,
    comments: 43,
    type: "match",
    verified: true,
  },
  {
    id: "desk-lamp",
    account: "Mossgrove Studio",
    initials: "MS",
    category: "Product",
    detail: "Kigali, Rwanda",
    headline: "Minimal Desk Lamp",
    caption: "Warm emerald anodized finish",
    likes: 486,
    comments: 18,
    type: "product",
    verified: false,
  },
];

function FeedIcon({ name, filled = false }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: filled ? "currentColor" : "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (name === "plus") {
    return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
  }
  if (name === "search") {
    return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>;
  }
  if (name === "heart") {
    return <svg {...common}><path d="M20.8 8.7c0 4.6-8.8 10.1-8.8 10.1S3.2 13.3 3.2 8.7a4.5 4.5 0 0 1 8.8-1.3 4.5 4.5 0 0 1 8.8 1.3Z" /></svg>;
  }
  if (name === "comment") {
    return <svg {...common}><path d="M20 11.5a7.8 7.8 0 0 1-8 7.5 8.6 8.6 0 0 1-3.1-.6L4 20l1.2-4A7.2 7.2 0 0 1 4 11.5 7.8 7.8 0 0 1 12 4a7.8 7.8 0 0 1 8 7.5Z" /></svg>;
  }
  if (name === "send") {
    return <svg {...common}><path d="m21 3-7.5 18-3.2-7.3L3 10.5 21 3Z" /><path d="m10.3 13.7 5-5" /></svg>;
  }
  if (name === "bookmark") {
    return <svg {...common}><path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z" /></svg>;
  }
  if (name === "close") {
    return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
  }
  if (name === "arrow") {
    return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
  }
  return <svg {...common}><circle cx="12" cy="12" r="8" /></svg>;
}

function Wordmark() {
  return (
    <h1 className="home-wordmark" aria-label="Nodemia">
      <span className="home-wordmark-n">n</span>od<span className="home-wordmark-e">e</span>mia<span className="home-wordmark-dot">.</span>
    </h1>
  );
}

export default function HomeFeed({ user }) {
  const username = user?.user_metadata?.username || user?.email?.split("@")[0] || "member";
  const name = user?.user_metadata?.full_name || user?.user_metadata?.fullName || username;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "N";

  const [notice, setNotice] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedStory, setSelectedStory] = useState(null);
  const [following, setFollowing] = useState({});
  const [liked, setLiked] = useState({});
  const [saved, setSaved] = useState({});

  const visiblePosts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return SUGGESTED_POSTS;
    return SUGGESTED_POSTS.filter((post) =>
      [post.account, post.category, post.detail, post.headline, post.caption].join(" ").toLowerCase().includes(term)
    );
  }, [search]);

  function toggleFollow(id) {
    setFollowing((current) => ({ ...current, [id]: !current[id] }));
  }

  function toggleLike(id) {
    setLiked((current) => ({ ...current, [id]: !current[id] }));
  }

  function toggleSave(id) {
    setSaved((current) => ({ ...current, [id]: !current[id] }));
    setNotice(saved[id] ? "Removed from saved posts." : "Saved to your collection.");
  }

  function showStory(story) {
    if (story.id === "your-story") {
      setNotice("Story publishing is not connected yet. Your story will appear here when publishing is available.");
      return;
    }
    setSelectedStory(story);
  }

  return (
    <main className="home-feed">
      <header className="home-feed-header">
        <button className="home-header-action" type="button" onClick={() => setNotice("Post publishing is not connected yet.")} aria-label="Create a post">
          <FeedIcon name="plus" />
        </button>

        <Wordmark />

        <div className="home-header-actions">
          <button
            className={"home-header-action" + (searchOpen ? " is-active" : "")}
            type="button"
            onClick={() => { setSearchOpen((open) => !open); setSearch(""); }}
            aria-label="Search suggestions"
            aria-expanded={searchOpen}
          >
            <FeedIcon name="search" />
          </button>
          <button className="home-header-action home-notification-action" type="button" onClick={() => setNotice("You are all caught up. New notifications will appear here.")} aria-label="Notifications">
            <FeedIcon name="heart" />
          </button>
        </div>
      </header>

      {notice ? (
        <div className="home-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><FeedIcon name="close" /></button>
        </div>
      ) : null}

      {searchOpen ? (
        <div className="home-search-bar">
          <FeedIcon name="search" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search suggested posts" autoFocus aria-label="Search suggested posts" />
          {search ? <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><FeedIcon name="close" /></button> : null}
        </div>
      ) : null}

      <section className="home-stories-section" aria-labelledby="stories-title">
        <div className="home-section-heading">
          <div>
            <h2 id="stories-title">Stories</h2>
            <p>Quick moments from creators</p>
          </div>
          <button type="button" onClick={() => setNotice("These are sample story previews. Live stories will appear when the story service is connected.")}>See all</button>
        </div>

        <div className="home-stories-tray">
          <button className="home-story-item" type="button" onClick={() => showStory({ id: "your-story" })}>
            <span className="home-story-tile home-story-tile--your">
              <span>{initials.slice(0, 2)}</span>
              <i>+</i>
            </span>
            <span className="home-story-name">Your story</span>
          </button>

          {STORIES.map((story) => (
            <button className="home-story-item" type="button" key={story.id} onClick={() => showStory(story)}>
              <span className={"home-story-ring" + (story.tone === "seen" ? " is-seen" : "")}>
                <span className={"home-story-tile home-story-tile--" + story.tone}>{story.initials}</span>
              </span>
              <span className="home-story-name">{story.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="home-suggested-section" aria-labelledby="suggested-posts-title">
        <div className="home-section-heading home-suggested-heading">
          <div>
            <h2 id="suggested-posts-title">Suggested posts</h2>
            <p>Discover creators and things worth seeing</p>
          </div>
          <span className="home-preview-label">PREVIEW</span>
        </div>

        {visiblePosts.length ? visiblePosts.map((post) => (
          <article className="home-post-card" key={post.id}>
            <div className="home-post-topline">
              <div className="home-post-account">
                <span className={"home-post-avatar" + (post.type === "product" ? " is-orange" : "")}>{post.initials}</span>
                <span className="home-post-account-copy">
                  <strong>{post.account}{post.verified ? <i className="home-verified" aria-label="Verified">✓</i> : null}</strong>
                  <small>{post.detail}</small>
                </span>
              </div>
              <div className="home-post-meta">
                <span className="home-suggestion-pill">Suggested</span>
                <button type="button" className="home-post-more" onClick={() => setNotice("More post options will be available when posts are connected.")} aria-label={"More options for " + post.account}>•••</button>
              </div>
            </div>

            {post.type === "match" ? (
              <div className="home-post-media home-post-media--match">
                <span className="home-media-tag">LIVE MATCHDAY</span>
                <strong>{post.headline}</strong>
                <span className="home-media-caption">A moment from the match</span>
              </div>
            ) : (
              <div className="home-post-media home-post-media--product">
                <div className="home-product-mockup">
                  <div className="home-product-lamp"><span /></div>
                  <strong>{post.headline}</strong>
                  <span>{post.caption}</span>
                  <b>$48.00</b>
                </div>
              </div>
            )}

            <div className="home-post-actions">
              <div className="home-post-actions-left">
                <button type="button" className={"home-post-action" + (liked[post.id] ? " is-liked" : "")} onClick={() => toggleLike(post.id)} aria-label={liked[post.id] ? "Unlike post" : "Like post"} aria-pressed={!!liked[post.id]}>
                  <FeedIcon name="heart" filled={!!liked[post.id]} />
                  <span>{(post.likes + (liked[post.id] ? 1 : 0)).toLocaleString()}</span>
                </button>
                <button type="button" className="home-post-action" onClick={() => setNotice("Comments will be available when the post service is connected.")} aria-label="Comments">
                  <FeedIcon name="comment" />
                  <span>{post.comments}</span>
                </button>
                <button type="button" className="home-post-action" onClick={() => setNotice("Post sharing will be available when public post links are connected.")} aria-label="Share post">
                  <FeedIcon name="send" />
                </button>
              </div>
              <button type="button" className={"home-post-action home-save-action" + (saved[post.id] ? " is-saved" : "")} onClick={() => toggleSave(post.id)} aria-label={saved[post.id] ? "Unsave post" : "Save post"} aria-pressed={!!saved[post.id]}>
                <FeedIcon name="bookmark" filled={!!saved[post.id]} />
              </button>
            </div>

            <p className="home-post-caption"><strong>{post.account}</strong> {post.type === "match" ? post.caption : "A product preview from this suggested storefront."}</p>

            {post.type === "product" ? (
              <div className="home-product-actions">
                <button type="button" onClick={() => setNotice("Cart checkout is not connected yet.")}>Add to cart</button>
                <button type="button" onClick={() => setNotice("Seller messaging is not connected yet.")}>Ask seller</button>
              </div>
            ) : null}
          </article>
        )) : (
          <div className="home-no-results">No suggested posts match “{search}”.</div>
        )}
      </section>

      <section className="home-discovery-strip">
        <div>
          <span className="home-discovery-kicker">KEEP EXPLORING</span>
          <h2>Find more of what you love<span>.</span></h2>
          <p>Stories and suggested posts help you discover new creators.</p>
        </div>
        <span className="home-discovery-spark" aria-hidden="true">✦</span>
      </section>

      {selectedStory ? (
        <div className="home-story-backdrop" role="presentation" onClick={() => setSelectedStory(null)}>
          <section className="home-story-viewer" role="dialog" aria-modal="true" aria-label={selectedStory.name + " story preview"} onClick={(event) => event.stopPropagation()}>
            <div className="home-story-progress"><span /></div>
            <div className="home-story-viewer-header">
              <span className={"home-story-viewer-avatar home-story-tile--" + selectedStory.tone}>{selectedStory.initials}</span>
              <strong>{selectedStory.name}</strong>
              <button type="button" onClick={() => setSelectedStory(null)} aria-label="Close story"><FeedIcon name="close" /></button>
            </div>
            <div className={"home-story-preview home-story-preview--" + selectedStory.tone}>
              <span>STORY PREVIEW</span>
              <strong>{selectedStory.note}</strong>
            </div>
            <p className="home-story-preview-note">Sample content · Story publishing and live story playback are not connected yet.</p>
          </section>
        </div>
      ) : null}
    </main>
  );
}

"use client";

import React, { useState } from "react";

const paths = {
  search: <><circle cx="11" cy="11" r="7.5"/><path d="m16.5 16.5 4 4"/></>,
  heart: <path d="M20.2 8.8c0 5.2-8.2 10.1-8.2 10.1S3.8 14 3.8 8.8A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.2 2.7Z"/>,
  heartFill: <path d="M20.2 8.8c0 5.2-8.2 10.1-8.2 10.1S3.8 14 3.8 8.8A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.2 2.7Z" fill="currentColor"/>,
  message: <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.3-.7L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5Z"/>,
  send: <><path d="m21 3-7.2 18-3.7-7.1L3 10.2 21 3Z"/><path d="m10.1 13.9 5-5"/></>,
  cart: <><path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 1.9-1.4L21 8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
  chat: <path d="M20.5 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.8-.8L3 21l1.8-4.4A8.5 8.5 0 1 1 20.5 11.5Z"/>,
  home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z" fill="currentColor"/>,
  reels: <><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 9 5 3-5 3V9Z"/><path d="M7 4 10 8M14 4l3 4"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></>,
  arrowUpRight: <path d="M7 17 17 7M7 7h10v10"/>,
  arrowLeft: <path d="m15 18-6-6 6-6M9 12h12"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></>,
  monitor: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  sparkle: <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z"/><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z"/></>,
  music: <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  close: <path d="m18 6-12 12M6 6l12 12"/>,
  key: <><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18 5l2 2"/></>,
  wifi: <path d="M5 9a11 11 0 0 1 14 0M8 12a6.5 6.5 0 0 1 8 0M11 15a2 2 0 0 1 2 0M12 19h.01"/>,
  signal: <path d="M4 19h3V9H4zM10 19h3V6h-3zM16 19h4V3h-4z" fill="currentColor" stroke="none"/>,
  battery: <><rect x="3" y="6" width="17" height="12" rx="2"/><path d="M22 10v4M6 9h11v6H6z" fill="currentColor" stroke="none"/></>,
  pencil: <><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/><path d="M13 20h8"/></>,
  layout: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></>
};

function Icon({ name, size = 21, className = "" }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || null}</svg>;
}

function StatusBar({ profile = false }) {
  return profile
    ? <div className="nr-status nr-profile-status"><span>10:38</span><span className="nr-status-right"><Icon name="key" size={14}/><Icon name="wifi" size={15}/><Icon name="signal" size={15}/><Icon name="battery" size={17}/><span>41%</span></span><i className="nr-island"/></div>
    : <div className="nr-status"><span>9:41</span><span className="nr-status-right"><Icon name="wifi" size={16}/><Icon name="signal" size={16}/><Icon name="battery" size={18}/></span><i className="nr-punch"/></div>;
}

function LampArtwork() {
  return <div className="nr-photo nr-lamp-photo" data-slot="home-product-lamp">
    {/* Replace this illustration with the Mossgrove desk-lamp photograph. */}
    <svg viewBox="0 0 780 385" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="nrLampWall" x2="0" y2="1"><stop stopColor="#b9b3a9"/><stop offset=".74" stopColor="#ded3bd"/><stop offset="1" stopColor="#b48c64"/></linearGradient>
        <radialGradient id="nrLampGlow"><stop stopColor="#fff5c3" stopOpacity=".95"/><stop offset=".28" stopColor="#ffdda0" stopOpacity=".5"/><stop offset="1" stopColor="#ffd69a" stopOpacity="0"/></radialGradient>
        <linearGradient id="nrWood" x2="0" y2="1"><stop stopColor="#b4875f"/><stop offset="1" stopColor="#805b3b"/></linearGradient>
        <linearGradient id="nrMetal" x2="1" y2="1"><stop stopColor="#0c4038"/><stop offset=".5" stopColor="#176052"/><stop offset="1" stopColor="#082d29"/></linearGradient>
      </defs>
      <rect width="780" height="385" fill="url(#nrLampWall)"/><ellipse cx="560" cy="247" rx="180" ry="155" fill="url(#nrLampGlow)"/><rect y="299" width="780" height="86" fill="url(#nrWood)"/>
      <path d="M0 316Q180 307 350 322T780 315" stroke="#e1bb8f" strokeWidth="3" fill="none" opacity=".55"/>
      <path d="M580 294V140q0-12-10-19l-59-43" stroke="#123f37" strokeWidth="12" strokeLinecap="round" fill="none"/><path d="M580 294V140q0-12-10-19l-59-43" stroke="#367365" strokeWidth="3" strokeLinecap="round" fill="none"/>
      <path d="M510 80 548 93 568 40Q571 34 563 32l-25-8q-8-2-10 6Z" fill="url(#nrMetal)"/><path d="M511 82 568 102 583 137q3 10-7 8l-75-26q-8-3-4-11Z" fill="url(#nrMetal)"/>
      <ellipse cx="580" cy="295" rx="51" ry="9" fill="#0c433b"/><path d="M529 295q51 20 102 0l-8 9q-43 12-86 0Z" fill="#0b332d"/><ellipse cx="580" cy="294" rx="51" ry="7" fill="#28675a"/>
      <circle cx="560" cy="119" r="56" fill="url(#nrLampGlow)"/>
    </svg>
    <div className="nr-photo-overlay"><div className="nr-eyebrow">Mossgrove Objects</div><div className="nr-photo-title">Minimal Desk Lamp</div><div className="nr-photo-subtitle">Warm emerald anodized finish</div><div className="nr-price-line">75,000 RWF <span>8 in stock</span></div></div>
  </div>;
}

function LakeArtwork() {
  return <div className="nr-photo nr-lake-photo" data-slot="home-lake-kivu">
    {/* Replace this illustration with the Lake Kivu lodge photograph. */}
    <svg viewBox="0 0 780 385" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="nrSky" y2="1"><stop stopColor="#8ec4e7"/><stop offset="1" stopColor="#dceaf0"/></linearGradient><linearGradient id="nrLake" y2="1"><stop stopColor="#4d91ae"/><stop offset="1" stopColor="#164f69"/></linearGradient><linearGradient id="nrHill" y2="1"><stop stopColor="#5a8061"/><stop offset="1" stopColor="#254f3d"/></linearGradient></defs>
      <rect width="780" height="210" fill="url(#nrSky)"/><g fill="#fff" opacity=".65"><ellipse cx="170" cy="58" rx="68" ry="13"/><ellipse cx="207" cy="50" rx="42" ry="16"/><ellipse cx="615" cy="80" rx="75" ry="12"/></g>
      <path d="M0 180Q90 120 175 155T350 150Q490 82 610 160T780 135V280H0Z" fill="#71927a"/><path d="M0 208Q110 135 205 189T390 165Q535 115 640 178T780 154V300H0Z" fill="url(#nrHill)"/>
      <path d="M0 234Q120 186 215 210T425 190Q560 151 780 200V385H0Z" fill="#254b3b"/><path d="M0 235Q160 220 310 242T780 217V385H0Z" fill="url(#nrLake)"/>
      <path d="M0 263Q120 248 230 265T490 252T780 253" stroke="#8ab5c2" strokeWidth="3" fill="none" opacity=".4"/><path d="M0 314Q160 296 310 321T780 299" stroke="#9bc0c6" strokeWidth="2" fill="none" opacity=".3"/>
      <path d="M60 187 101 164 149 190Z" fill="#a94f32"/><rect x="75" y="187" width="65" height="27" fill="#e2d7bd"/><path d="M78 187 110 169 143 187" fill="#9f4b31"/>
      <path d="M182 210 218 188 261 209Z" fill="#a84e33"/><rect x="194" y="209" width="57" height="25" fill="#ded3ba"/><path d="M192 210 221 190 255 210" fill="#8e402b"/>
      <g fill="#244d36"><circle cx="51" cy="174" r="25"/><circle cx="159" cy="186" r="30"/><circle cx="284" cy="196" r="26"/><circle cx="700" cy="191" r="32"/></g>
    </svg>
    <div className="nr-photo-overlay"><div className="nr-eyebrow">Lake Kivu • Rwanda</div><div className="nr-photo-title">Escape to the water</div></div>
  </div>;
}

function ProductCard({ title, price, slot, kind, onAsk }) {
  return <article className="nr-product-card">
    <div className={"nr-product-art nr-product-art-" + kind} data-slot={slot}>
      {/* Replace this CSS illustration with the corresponding product photograph. */}
      {kind === "lamp" ? <svg viewBox="0 0 300 190" aria-hidden="true"><rect width="300" height="190" fill="#e7e1d6"/><rect y="145" width="300" height="45" fill="#a98766"/><path d="M160 146V62l-39-29" stroke="#164b3e" strokeWidth="9" fill="none" strokeLinecap="round"/><path d="m120 28 34 9-16 40-48-15Z" fill="#155444"/><ellipse cx="160" cy="148" rx="38" ry="7" fill="#0f4a35"/><rect x="32" y="95" width="44" height="50" rx="4" fill="#b9c9b9"/><path d="M42 96q11-35 22 0" fill="#54846a"/></svg> : null}
      {kind === "chair" ? <svg viewBox="0 0 300 190" aria-hidden="true"><rect width="300" height="190" fill="#e9e5db"/><rect y="151" width="300" height="39" fill="#b9a489"/><path d="M76 58Q75 19 147 20Q220 20 216 58L206 103Q149 122 90 103Z" fill="none" stroke="#805034" strokeWidth="13"/><path d="M87 100Q148 119 207 100L212 117Q146 139 81 117Z" fill="#8b5939"/><path d="M91 114 83 178M202 114 216 178M104 120 111 176M193 120 185 176" stroke="#75472c" strokeWidth="9" strokeLinecap="round"/></svg> : null}
      {kind === "tray" ? <svg viewBox="0 0 300 190" aria-hidden="true"><rect width="300" height="190" fill="#e8e3d8"/><path d="M30 125 70 66 263 70 229 143Z" fill="#6e492f"/><path d="M38 118 75 76 252 79 219 133Z" fill="#8d5c37"/><path d="m83 83 50 0-16 43-59-2ZM145 84l43 0-15 45-45-1ZM199 84l39 0-16 42-38 0Z" fill="#bd8c5a" stroke="#70492e" strokeWidth="4"/></svg> : null}
    </div>
    <div className="nr-product-copy"><strong>{title}</strong><span>{price}</span><button onClick={onAsk}>Ask about item</button></div>
  </article>;
}

export default function ReferenceExperience({ route = "/home", onNavigate, onOpenAI, onChat, published = false, setPublished = () => {} }) {
  const [category, setCategory] = useState("For you");
  const [liked, setLiked] = useState({ product: false, hotel: false });
  const [publishMode, setPublishMode] = useState("mobile");
  const [profileTab, setProfileTab] = useState("Posts");
  const [cart, setCart] = useState(0);
  const [dialog, setDialog] = useState(null);

  const go = (path) => onNavigate?.(path);
  const toggleLike = (key, initial) => setLiked(v => ({ ...v, [key]: !v[key] }));
  const likeCount = (key, initial) => Number(initial) + (liked[key] ? 1 : 0);

  const ChatButton = ({ target, label }) => <button className="nr-chat-circle" type="button" aria-label={label} onClick={() => onChat?.(target)}><Icon name="chat" size={21}/></button>;

  const Home = () => <div className="nr-device-stage"><div className="nr-device-frame"><div className="nr-device-screen">
    <StatusBar/>
    <header className="nr-home-top"><div className="nr-wordmark">nodemia<span>.</span></div><div className="nr-top-actions"><button aria-label="Search" onClick={() => go("/explore")}><Icon name="search" size={25}/></button><button aria-label="Notifications" onClick={() => go("/notifications")}><Icon name="heart" size={26}/></button></div></header>
    <nav className="nr-chip-row" aria-label="Feed categories">{["For you", "Football", "Music", "Tech", "Local business", "+"].map(item => <button key={item} className={"nr-chip" + (category === item ? " is-active" : "") + (item === "+" ? " nr-plus-chip" : "")} aria-pressed={category === item} onClick={() => item === "+" ? go("/settings/feed") : setCategory(item)}>{item}</button>)}</nav>
    <main className="nr-feed-scroll">
      <article className="nr-post">
        <header className="nr-post-head"><div className="nr-avatar nr-avatar-orange">MS</div><div className="nr-post-author"><strong>Mossgrove Studio</strong><small>Product • Kigali, Rwanda</small></div><button className="nr-more" aria-label="More post options">···</button></header>
        <LampArtwork/>
        <div className="nr-actions"><button className={"nr-metric" + (liked.product ? " is-liked" : "")} aria-label="Like product post" aria-pressed={!!liked.product} onClick={() => toggleLike("product",486)}><Icon name={liked.product ? "heartFill" : "heart"} size={22}/><span>{likeCount("product",486)}</span></button><button className="nr-metric" aria-label="18 comments" onClick={() => onChat?.("product")}><Icon name="message" size={22}/><span>18</span></button><button className="nr-metric" aria-label="Share post"><Icon name="send" size={22}/><span>7</span></button><span className="nr-action-spacer"/><button className="nr-action-pill" onClick={() => setDialog("product-details")}>Details</button><button className="nr-action-pill nr-cart-pill" onClick={() => setCart(v=>v+1)}><Icon name="cart" size={17}/>Cart{cart ? " " + cart : ""}</button><button className="nr-action-pill nr-buy-pill" onClick={() => setDialog("product-details")}>Buy</button><ChatButton target="product" label="Chat with Mossgrove Studio"/></div>
        <p className="nr-caption">Mossgrove Studio • A considered light for focused work.</p>
      </article>
      <article className="nr-post">
        <header className="nr-post-head"><div className="nr-avatar nr-avatar-green">KV</div><div className="nr-post-author"><strong>Kivu View Lodge <span className="nr-verified">✓</span></strong><small>Hotel • Rubavu, Rwanda</small></div><button className="nr-more" aria-label="More post options">···</button></header>
        <LakeArtwork/>
        <div className="nr-hotel-info"><div className="nr-hotel-top"><div className="nr-rating"><span>★</span>4.8 • Lake Kivu Garden Suite</div><div className="nr-hotel-price">185,000 RWF <small>/ night</small></div></div><div className="nr-amenities">Wi-Fi • Breakfast • Lake view</div><div className="nr-hotel-rule"/></div>
        <div className="nr-actions"><button className={"nr-metric" + (liked.hotel ? " is-liked" : "")} aria-label="Like hotel post" aria-pressed={!!liked.hotel} onClick={() => toggleLike("hotel",1204)}><Icon name={liked.hotel ? "heartFill" : "heart"} size={22}/><span>{likeCount("hotel",1204).toLocaleString("en-US")}</span></button><button className="nr-metric" aria-label="26 comments" onClick={() => onChat?.("hotel")}><Icon name="message" size={22}/><span>26</span></button><button className="nr-metric" aria-label="Share hotel post"><Icon name="send" size={22}/></button><span className="nr-action-spacer"/><button className="nr-action-pill" onClick={() => setDialog("hotel-details")}>Check</button><button className="nr-action-pill nr-book-pill" onClick={() => setDialog("hotel-details")}>Book</button><ChatButton target="hotel" label="Chat with Kivu View Lodge"/></div>
        <p className="nr-caption">Kivu View Lodge • A quiet stay on the shores of Lake Kivu.</p>
      </article>
    </main>
    <nav className="nr-home-nav" aria-label="Main navigation"><button className="is-active" aria-label="Home" aria-current="page"><Icon name="home" size={26}/></button><button aria-label="Reels" onClick={() => go("/reels")}><Icon name="reels" size={26}/></button><button aria-label="Messages" onClick={() => go("/messages")}><Icon name="message" size={26}/></button><button aria-label="Profile" onClick={() => go("/profile")}><Icon name="user" size={26}/></button><button aria-label="Nodemia AI" onClick={onOpenAI} onPointerDown={(e)=>{e.currentTarget.dataset.holdTimer=String(window.setTimeout(()=>onOpenAI?.(),4000));}} onPointerUp={(e)=>window.clearTimeout(Number(e.currentTarget.dataset.holdTimer))} onPointerLeave={(e)=>window.clearTimeout(Number(e.currentTarget.dataset.holdTimer))}><span className="nr-nav-n">n</span></button></nav>
  </div></div></div>;

  const Profile = () => <div className="nr-device-stage"><div className="nr-device-frame"><div className="nr-device-screen nr-profile-screen">
    <StatusBar profile/>
    <header className="nr-profile-header"><div className="nr-profile-decoration"/><button className="nr-profile-menu" aria-label="Profile menu" onClick={() => go("/settings")}><Icon name="menu" size={25}/></button><div className="nr-profile-avatar">BR</div><div className="nr-profile-name">nodemia</div><div className="nr-profile-location">Creator &amp; Builder • Kigali, Rwanda</div>
      <div className="nr-profile-stats"><div><strong>24</strong><small>Posts</small></div><div><strong>536</strong><small>Followers</small></div><div><strong>965</strong><small>Following</small></div></div>
      <div className="nr-profile-buttons"><button onClick={() => go("/settings/profile")}>Edit profile</button><button onClick={() => { if (typeof navigator !== "undefined" && navigator.share) navigator.share({ title: "nodemia", url: "https://barouk.nodemia.com" }).catch(()=>{}); else if (typeof navigator !== "undefined") navigator.clipboard?.writeText("https://barouk.nodemia.com"); }}>Share profile</button></div>
      <button className="nr-customize-ai" onClick={onOpenAI}><Icon name="sparkle" size={16}/>Customize with AI</button>
    </header>
    <main className="nr-profile-sheet">
      <div className="nr-profile-url"><span><Icon name="globe" size={16}/>barouk.nodemia.com</span><button onClick={() => go("/publish")}>Publish <Icon name="arrowUpRight" size={15}/></button></div>
      <section className="nr-profile-section"><h2>Mood boards</h2><div className="nr-mood-row"><div className="nr-mood nr-mood-ui">UI | UX</div><div className="nr-mood nr-mood-forms">Forms</div><div className="nr-mood nr-mood-photos">Photos</div><div className="nr-mood nr-mood-type">Type</div></div></section>
      <section className="nr-profile-section"><div className="nr-section-heading"><h2>Highlights</h2><button onClick={() => go("/create/media")}>New</button></div><div className="nr-highlights"><button onClick={() => go("/create/media")}><span><Icon name="plus" size={23}/></span><small>New</small></button><button onClick={() => setProfileTab("Posts")}><span className="is-filled"><Icon name="sparkle" size={23}/></span><small>Work</small></button><button onClick={() => setProfileTab("Reels")}><span><Icon name="music" size={23}/></span><small>Music</small></button></div></section>
      <div className="nr-profile-tabs" role="tablist">{["Posts","Reels","Tagged"].map(tab=><button key={tab} role="tab" aria-selected={profileTab===tab} className={profileTab===tab?"is-active":""} onClick={()=>setProfileTab(tab)}>{tab}</button>)}</div>
      <div className="nr-profile-grid" aria-label={profileTab + " grid"}><div className="nr-grid-tile nr-grid-green"><div className="nr-abstract-ui"/></div><div className="nr-grid-tile nr-grid-orange"/><div className="nr-grid-tile nr-grid-grey"><div className="nr-pedestal"/></div><div className="nr-grid-tile nr-grid-green"><div className="nr-abstract-ui"/></div><div className="nr-grid-tile nr-grid-sage"/><div className="nr-grid-tile nr-grid-grey"><div className="nr-pedestal"/></div></div>
    </main>
    <div className="nr-profile-bottom"><nav className="nr-profile-dock" aria-label="Profile navigation"><button aria-label="Home" onClick={() => go("/home")}><Icon name="home" size={24}/></button><button aria-label="Reels" onClick={() => go("/reels")}><Icon name="reels" size={24}/></button><button aria-label="Messages" onClick={() => go("/messages")}><Icon name="send" size={23}/></button><button className="is-active" aria-label="Profile" aria-current="page"><Icon name="user" size={24}/></button></nav><button className="nr-profile-n" aria-label="Nodemia AI" onClick={onOpenAI} onPointerDown={(e)=>{e.currentTarget.dataset.holdTimer=String(window.setTimeout(()=>onOpenAI?.(),4000));}} onPointerUp={(e)=>window.clearTimeout(Number(e.currentTarget.dataset.holdTimer))} onPointerLeave={(e)=>window.clearTimeout(Number(e.currentTarget.dataset.holdTimer))}>n<sup>•</sup></button></div>
    <div className="nr-home-indicator"/>
  </div></div></div>;

  const PublicProfile = () => <div className="nr-public-site">
    <div className="nr-public-top"><div className="nr-public-wordmark">nodemia<span>.</span></div><span>@nodemia</span></div>
    <section className="nr-public-hero"><div className="nr-public-avatar">BR</div><div className="nr-public-identity"><strong>Ba R</strong><small>Creator &amp; Designer</small></div><p>Building digital spaces &amp; custom components</p><div className="nr-public-buttons"><button onClick={() => onChat?.("creator")}><Icon name="chat" size={16}/>Chat on nodemia</button><button onClick={() => setDialog("book") }><Icon name="calendar" size={16}/>Book Consultation</button></div></section>
    <div className="nr-domain-chips"><span><Icon name="globe" size={14}/>Custom Domain: nodemia.com</span><button onClick={() => go("/publish/domain")}>Edit Custom Domain / DNS</button></div>
    <h3 className="nr-public-heading">Mood boards</h3><div className="nr-public-moods"><div className="nr-public-mood nr-mood-ui"><Icon name="layout" size={17}/>UI | UX</div><div className="nr-public-mood nr-mood-forms"><Icon name="pencil" size={17}/>Forms</div><div className="nr-public-mood nr-mood-photos"><Icon name="image" size={17}/>Photos</div></div>
    <h3 className="nr-public-heading nr-products-heading">Products</h3><div className="nr-public-products"><ProductCard kind="lamp" slot="publish-lamp" title="Minimal Desk Lamp" price="75,000 RWF" onAsk={()=>onChat?.("product")}/><ProductCard kind="chair" slot="publish-chair" title="Arc Side Chair" price="245,000 RWF" onAsk={()=>onChat?.("chair")}/><ProductCard kind="tray" slot="publish-tray" title="Soko Desk Tray" price="32,000 RWF" onAsk={()=>onChat?.("tray")}/></div>
  </div>;

  const Publish = () => <div className="nr-publish-screen">
    <div className="nr-notice-strip"><span><Icon name="info" size={14}/>Reviewing preview for <b>nodemia.com</b> before publishing. All changes staged.</span><span className="nr-status-unverified">DNS &amp; SSL not verified</span></div>
    <header className="nr-publish-header"><button className="nr-back-button" aria-label="Back to profile" onClick={() => go("/profile")}><Icon name="arrowLeft" size={19}/></button><div className="nr-publish-brand"><strong>nodemia</strong><small>Domain Preview • Publishing Draft</small></div><div className="nr-domain-status"><strong>nodemia.com</strong><small><span>●</span>{published ? "Preview marked live" : "Verification required"}</small></div><button className="nr-publish-live" disabled={published} onClick={() => setDialog("publish")}>{published ? "Preview marked live" : "Publish Live"}</button></header>
    <div className="nr-preview-controls"><div className="nr-segmented"><button className={publishMode==="mobile"?"is-active":""} onClick={()=>setPublishMode("mobile")}><Icon name="phone" size={15}/>Mobile Preview</button><button className={publishMode==="desktop"?"is-active":""} onClick={()=>setPublishMode("desktop")}><Icon name="monitor" size={15}/>Desktop Preview</button></div></div>
    <main className={"nr-publish-workspace " + (publishMode==="desktop"?"is-desktop":"is-mobile")}>
      {publishMode==="desktop" ? <div className="nr-browser-frame"><div className="nr-browser-bar"><i/><i/><i/><span>https://nodemia.com</span></div><PublicProfile/></div> : <div className="nr-preview-phone"><div className="nr-preview-island"/><div className="nr-preview-scroll"><PublicProfile/></div></div>}
    </main>
    <footer className="nr-publish-action-panel"><div className="nr-ready-title">{published ? "Preview marked live at: nodemia.com" : "Ready to publish to: nodemia.com"}</div><div className="nr-ready-subline">Subdomain: nodemia.socialnetwork.com • DNS and SSL verification still required.</div><div className="nr-publish-actions"><button className="is-primary" disabled={published} onClick={() => setDialog("publish")}><Icon name="check" size={15}/>{published?"Preview marked live":"Publish to Web"}</button><button onClick={() => go("/customize")}>Edit Customizations</button><button onClick={() => setDialog("settings")}>Settings</button></div></footer>
    {dialog==="publish" ? <div className="nr-dialog-backdrop" role="presentation" onClick={()=>setDialog(null)}><section className="nr-dialog" role="dialog" aria-modal="true" aria-labelledby="nr-publish-confirm-title" onClick={e=>e.stopPropagation()}><h2 id="nr-publish-confirm-title">Publish nodemia.com?</h2><p>This updates the Nodemia preview state only. It does not configure DNS, issue SSL, or deploy a public website.</p><div className="nr-dialog-actions"><button onClick={()=>setDialog(null)}>Cancel</button><button className="is-primary" onClick={()=>{setPublished(true);setDialog(null);}}>Confirm preview</button></div></section></div> : null}
    {dialog==="settings" ? <div className="nr-dialog-backdrop" role="presentation" onClick={()=>setDialog(null)}><section className="nr-dialog" role="dialog" aria-modal="true" aria-labelledby="nr-settings-title" onClick={e=>e.stopPropagation()}><h2 id="nr-settings-title">Publishing settings</h2><p>Manage the current preview state. Public deployment and custom-domain verification are not connected.</p><div className="nr-dialog-actions"><button onClick={()=>setDialog(null)}>Close</button><button className="is-primary" onClick={()=>{setPublished(false);setDialog(null);}}>Unpublish preview</button></div></section></div> : null}
    {dialog==="book" ? <div className="nr-dialog-backdrop" role="presentation" onClick={()=>setDialog(null)}><section className="nr-dialog" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><h2>Book a consultation</h2><p>Booking requests are a preview only. Connect a booking provider to accept real appointments.</p><div className="nr-dialog-actions"><button onClick={()=>setDialog(null)}>Close</button></div></section></div> : null}
  </div>;

  if (route === "/profile") return <Profile/>;
  if (route === "/publish") return <Publish/>;
  if (route === "/home") return <Home/>;
  return <div className="nr-route-fallback"><button onClick={()=>go("/home")}>Back home</button></div>;
}

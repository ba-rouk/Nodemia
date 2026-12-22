"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isSafeUrl } from "../lib/chat-buttons";

function BusinessIcon({ name, size = 17 }) {
  const paths = {
    plus: <path d="M12 5v14M5 12h14"/>,
    minus: <path d="M5 12h14"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    left: <path d="m15 18-6-6 6-6"/>,
    right: <path d="m9 18 6-6-6-6"/>,
    check: <path d="m5 12 4 4L19 6"/>,
    external: <><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></>
  };
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.check}</svg>;
}

const money = item => {
  const amount = Number(item?.price);
  if (!Number.isFinite(amount)) return String(item?.price || "Price on request");
  return amount.toLocaleString("en-US") + " " + (item?.currency || "RWF") + (item?.unit === "night" ? " / night" : "");
};
const safeHref = (value, protocol) => isSafeUrl(value, protocol);
const displayLabelError = label => String(label || "").length > 20;

function BusinessMessage({ message = {}, onReply = () => {}, onAction = () => {}, products = [], onNotify = () => {}, overlayRoot = null, onOverlayOpenChange = () => {} }) {
  const [selectedReply, setSelectedReply] = useState("");
  const [copied, setCopied] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const [sheet, setSheet] = useState("");
  useEffect(()=>{onOverlayOpenChange(!!sheet);return()=>onOverlayOpenChange(false);},[sheet,onOverlayOpenChange]);
  const [search, setSearch] = useState("");
  const [selectedRow, setSelectedRow] = useState("");
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [quantities, setQuantities] = useState({});
  const [booking, setBooking] = useState({ checkIn: "", checkOut: "", date: "", time: "", guests: "2" });
  const [bookingMode, setBookingMode] = useState(message.booking?.mode || "booking");
  const [locationConsent, setLocationConsent] = useState(false);
  const [locationFallback, setLocationFallback] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const [flowValues, setFlowValues] = useState({});
  const [activeFlowId,setActiveFlowId] = useState(flowId(message));
  const [flowStep, setFlowStep] = useState(0);
  const [flowError, setFlowError] = useState("");

  const carouselRef = useRef(null);
  const [activeRows,setActiveRows] = useState(Array.isArray(message.rows) ? message.rows : []);
  const [activeListTitle,setActiveListTitle] = useState(activeListTitle || "Choose an option");
  const rowList = activeRows;
  const cards = Array.isArray(message.cards) && message.cards.length ? message.cards : (message.products || products);
  const catalogue = (message.products || products || []).filter(item => item && item.id && item.title);
  const filteredCatalogue = useMemo(() => catalogue.filter(item => (item.title + " " + (item.description || "")).toLowerCase().includes(search.toLowerCase())), [catalogue, search]);
  const allButtons = [...(message.buttons || []), ...(message.secondaryButtons || [])];
  const orderItems = message.order?.items || (message.attachedPost ? [message.attachedPost] : (message.products || products).slice(0, 1));
  const body = String(message.body || "");
  const header = String(message.header || "");
  const footer = String(message.footer || "");
  const bodyTooLong = body.length > 1024;
  const labelsTooLong = allButtons.filter(item => displayLabelError(item.label));
  const rowsInvalid = rowList.length > 10 || rowList.some(row => String(row.title || "").length > 24 || String(row.description || "").length > 72);
  const cardsInvalid = cards.length > 10;
  const buttonsTooMany = (message.type === "quickReplies" || message.type === "quick-replies") && ((message.buttons || []).length > 3 || (message.secondaryButtons || []).length > 3);
  const cardButtonsInvalid = cards.some(item => (item.buttons || []).length > 2 || (item.buttons || []).some(button => String(button.label || "").length > 20));
  const isQuickReply = message.type === "quickReplies" || message.type === "quick-replies";
  const flow = message.flow || {};
  const fields = flow.fields || (flow.id === "custom-product" || activeFlowId === "custom-product" ? [
    { id: "description", label: "Describe the product", type: "textarea", required: true },
    { id: "size", label: "Size", type: "text", required: false },
    { id: "colour", label: "Colour", type: "text", required: false },
    { id: "budget", label: "Budget", type: "text", required: true },
    { id: "deadline", label: "Deadline", type: "date", required: false }
  ] : [
    { id: "name", label: "Your name", type: "text", required: true },
    { id: "phone", label: "Phone number", type: "phone", required: true },
    { id: "choice", label: "Choose an option", type: "choice", options: ["Option A", "Option B"], required: true },
    { id: "date", label: "Preferred date", type: "date", required: false }
  ]);

  function handleButton(item) {
    const action = item?.action || { type: "reply", params: { text: item?.label } };
    const params = action.params || {};
    const type = action.type;
    if (type === "reply") {
      const text = params.text || item.label;
      setSelectedReply(item.id || item.label);
      onReply(text);
      return;
    }
    if (type === "url") {
      if (!safeHref(params.url, "https:")) { onNotify("Only secure https links can be opened."); return; }
      window.open(params.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (type === "call") {
      if (!safeHref(params.phone, "tel:")) { onNotify("Enter a valid telephone number."); return; }
      window.location.href = params.phone.startsWith("tel:") ? params.phone : "tel:" + params.phone;
      return;
    }
    if (type === "copy") {
      const value = String(params.code || params.text || "");
      copyText(value);
      return;
    }
    if (type === "catalogue") { setSearch(""); setSheet("catalogue"); return; }
    if (type === "list") { setActiveRows(Array.isArray(params.rows) ? params.rows : (message.rows || [])); setActiveListTitle(params.listTitle || message.listTitle || item.label || "Choose an option"); setSelectedRow(""); setSheet("list"); return; }
    if (type === "order") { setSheet("order"); return; }
    if (type === "book") { setBookingMode(params.mode || "booking"); setSheet("booking"); return; }
    if (type === "location") { setLocationConsent(false); setLocationStatus(""); setSheet("location"); return; }
    if (type === "flow") { setActiveFlowId(params.flowId || flowId(message)); setFlowValues({}); setFlowStep(0); setFlowError(""); setSheet("flow"); return; }
    onAction({ ...item, action, message });
  }
  async function copyText(value) {
    if (!value) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setCopyFallback("");
      window.setTimeout(() => setCopied(current => current === value ? "" : current), 2000);
    } catch (error) {
      setCopyFallback(value);
      onNotify("Clipboard access is blocked. Select and copy the code below.");
    }
  }
  function chooseRow(row) {
    const key = row.id || row.title;
    setSelectedRow(key);
    onReply(row.replyText || row.title);
    setSheet("");
  }
  function submitBooking(event) {
    event.preventDefault();
    const mode = bookingMode || "booking";
    const summary = mode === "availability"
      ? "Booking request: Check-in " + (booking.checkIn || "not selected") + ", check-out " + (booking.checkOut || "not selected") + ", guests " + booking.guests + ". Please confirm availability."
      : "Booking request: " + (booking.date || booking.checkIn || "date to be confirmed") + (booking.time ? " at " + booking.time : "") + ", party size " + booking.guests + ". Please confirm.";
    onReply(summary + "\nStatus: Request sent, awaiting confirmation.");
    setSheet("");
    onNotify("Request sent, awaiting confirmation.");
  }
  function requestLocation() {
    if (!locationConsent) { setLocationStatus("Please consent before sharing your device location."); return; }
    if (!navigator.geolocation) { setLocationStatus("Location sharing is not available here. Enter an address instead."); return; }
    setLocationStatus("Requesting location permission…");
    navigator.geolocation.getCurrentPosition(position => {
      const coords = position.coords;
      onReply("My shared location: https://maps.google.com/?q=" + coords.latitude + "," + coords.longitude);
      setLocationStatus("Location shared in this conversation.");
      setSheet("");
    }, () => setLocationStatus("Location could not be read. You can enter an address below."), { enableHighAccuracy: false, timeout: 10000 });
  }
  function submitFlow(event) {
    event.preventDefault();
    const missing = fields.find(field => field.required && !String(flowValues[field.id] || "").trim());
    if (missing) { setFlowError(missing.label + " is required."); return; }
    const summary = (message.flow?.title || (activeFlowId === "custom-product" ? "Custom product request" : "Request")) + ":\n" +
      fields.map(field => field.label + ": " + (flowValues[field.id] || "Not provided")).join("\n");
    onReply(summary + (activeFlowId === "custom-product" ? "\nA concept is only a concept until the seller confirms it." : ""));
    setSheet("");
    onNotify("Your request was sent for business review.");
  }
  function changeCarousel(direction) {
    const node = carouselRef.current;
    if (!node) return;
    const next = Math.max(0, Math.min(cards.length - 1, carouselIndex + direction));
    setCarouselIndex(next);
    const child = node.children[next];
    child?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest", inline: "start" });
  }
  function productAction(action, product) {
    const label = action === "addToCart" ? "Add to cart" : "Ask about item";
    onAction({
      action: { type: action, params: { productId: product.id, product, text: "I'd like to ask about " + product.title + "." } },
      label, product, message
    });
  }
  function renderActionButton(item, index) {
    const action = item.action || {};
    if (action.type === "url" && safeHref(action.params?.url, "https:")) {
      return <a key={item.id || index} className="nd-business-action" href={action.params.url} target="_blank" rel="noopener noreferrer">{item.label}<BusinessIcon name="external"/></a>;
    }
    if (action.type === "call" && safeHref(action.params?.phone, "tel:")) {
      const phone = String(action.params.phone || "");
      const href = phone.startsWith("tel:") ? phone : "tel:" + phone;
      return <a key={item.id || index} className="nd-business-action" href={href}>{item.label}</a>;
    }
    return <button key={item.id || index} type="button" className="nd-business-action" onClick={() => handleButton(item)}>{item.label}</button>;
  }
  const primaryActionButtons = (message.buttons || []).map(renderActionButton);
  const secondaryActionButtons = (message.secondaryButtons || []).map((item, index) => renderActionButton(item, "secondary-" + index));

  return <article className="nd-business-message">
    {header ? <small className="nd-business-message-header">{header}</small> : null}
    {body ? <p className="nd-business-message-body">{body}</p> : null}
    {message.type === "list" ? <div className="nd-business-embedded-action"><button type="button" className="nd-business-action" onClick={() => setSheet("list")}>{message.listButtonLabel || "Choose an option"}</button></div> : null}
    {message.type === "catalogue" && !allButtons.some(item => item.action?.type === "catalogue") ? <div className="nd-business-embedded-action"><button type="button" className="nd-business-action" onClick={() => { setSearch(""); setSheet("catalogue"); }}>View catalogue</button></div> : null}
    {message.type === "bookingRequest" || message.type === "booking-request" ? <div className="nd-business-embedded-action"><button type="button" className="nd-business-action" onClick={() => { setBookingMode(message.booking?.mode || "booking"); setSheet("booking"); }}>{message.booking?.buttonLabel || "Send booking request"}</button></div> : null}
    {message.type === "form" || message.type === "flow" ? <div className="nd-business-embedded-action"><button type="button" className="nd-business-action" onClick={() => { setFlowValues({}); setFlowStep(0); setFlowError(""); setSheet("flow"); }}>{message.flow?.buttonLabel || "Start request"}</button></div> : null}
    {message.type === "location" && message.location ? <div className="nd-business-location-card">
      <span className="nd-business-location-icon"><BusinessIcon name="pin" size={20}/></span>
      <div><strong>{message.location.name}</strong><p>{message.location.address}</p></div>
      {safeHref(message.location.mapsUrl, "https:") ? <a href={message.location.mapsUrl} target="_blank" rel="noopener noreferrer" className="nd-business-action">Open in maps<BusinessIcon name="external"/></a> : null}
      <button type="button" className="nd-business-action" onClick={() => handleButton({ id: "share-location", label: "Share my location", action: { type: "location", params: { requestConsent: true } } })}>Share my location</button>
    </div> : null}
    {message.type === "productCarousel" || message.type === "product-carousel" ? <div className="nd-business-carousel-wrap">
      <div className="nd-business-carousel-head"><strong>{message.carouselTitle || "Products"}</strong><div><button type="button" aria-label="Previous products" onClick={() => changeCarousel(-1)} disabled={carouselIndex <= 0}><BusinessIcon name="left"/></button><button type="button" aria-label="Next products" onClick={() => changeCarousel(1)} disabled={carouselIndex >= cards.length - 1}><BusinessIcon name="right"/></button></div></div>
      <div className="nd-business-carousel" ref={carouselRef}>
        {cards.map((item, index) => <section className="nd-business-product-card" key={item.id || index}>
          {item.imageUrl ? <img src={isSafeUrl(item.imageUrl, "https:") ? item.imageUrl : undefined} alt={item.title || "Product"} loading="lazy"/> : <div className="nd-business-product-image" aria-label="Product image unavailable"/>}
          <strong>{item.title}</strong><b>{money(item)}</b>
          <small className="nd-business-stock">{item.stock == null ? "Availability on request" : item.stock + " in stock"}</small>
          <div className="nd-business-product-actions">
            {(Array.isArray(item.buttons) && item.buttons.length ? item.buttons.slice(0, 2) : [
              { id: "add-" + item.id, label: "Add to cart", action: { type: "addToCart", params: { product: item } } },
              { id: "details-" + item.id, label: "Details", action: { type: "reply", params: { text: "I'd like details about " + item.title + "." } } }
            ]).map((cardButton, buttonIndex) => <button key={cardButton.id || buttonIndex} type="button" onClick={() => {
              const action = cardButton.action || { type: "reply", params: { text: cardButton.label || "Tell me about " + item.title } };
              handleButton({ ...cardButton, action: { ...action, params: { ...(action.params || {}), product: action.type === "addToCart" ? item : undefined } } });
            }}>{cardButton.label}</button>)}
          </div>
        </section>)}
      </div>
      <div className="nd-business-carousel-dots" aria-label={"Showing product " + (carouselIndex + 1) + " of " + cards.length}>{cards.map((item, index) => <button key={item.id || index} type="button" aria-label={"Show product " + (index + 1)} aria-pressed={carouselIndex === index} onClick={() => { setCarouselIndex(index); carouselRef.current?.children[index]?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", inline: "start", block: "nearest" }); }}/>)}</div>
    </div> : null}
    {message.type === "orderSummary" || message.type === "order-summary" ? <OrderSummary message={message} quantities={quantities} setQuantities={setQuantities} onReply={onReply} onAction={onAction} onNotify={onNotify}/> : null}
    {isQuickReply ? <div className="nd-business-quick-replies">{(message.buttons || []).map((item, index) => <button key={item.id || index} type="button" disabled={String(item.label || "").length > 20} className={selectedReply === (item.id || item.label) ? "is-selected" : ""} onClick={() => handleButton(item)}>{item.label}</button>)}</div> : null}
    {primaryActionButtons.length && !isQuickReply ? <div className="nd-business-action-group">{primaryActionButtons}</div> : null}
    {secondaryActionButtons.length ? <div className="nd-business-action-group nd-business-action-group-secondary">{secondaryActionButtons}</div> : null}
    {footer ? <small className="nd-business-message-footer">{footer}</small> : null}
    {bodyTooLong || labelsTooLong.length || rowsInvalid || cardsInvalid || buttonsTooMany || cardButtonsInvalid ? <p className="nd-business-validation" role="status">This message contains invalid limits. Review the button-set editor before publishing.</p> : null}
    {copyFallback ? <div className="nd-business-copy-fallback"><label>Copy this code</label><input value={copyFallback} readOnly onFocus={event => event.currentTarget.select()}/></div> : null}
    {copied ? <small className="nd-business-copied" role="status">Copied</small> : null}
    {sheet ? <div className="nd-business-sheet-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSheet(""); }}>
      <section className="nd-business-sheet" role="dialog" aria-modal="true" aria-label={sheet === "catalogue" ? "Business catalogue" : sheet === "list" ? "Choose an option" : sheet === "booking" ? "Booking request" : sheet === "order" ? "Order summary" : sheet === "flow" ? "Request details" : "Share location"}>
        <header><strong>{sheet === "catalogue" ? "Approved catalogue" : sheet === "list" ? (message.listTitle || "Choose an option") : sheet === "booking" ? "Booking request" : sheet === "order" ? "Order summary" : sheet === "flow" ? (flow.title || "Request details") : "Share my location"}</strong><button type="button" aria-label="Close sheet" onClick={() => setSheet("")}><BusinessIcon name="close"/></button></header>
        {sheet === "list" ? <div className="nd-business-list-options">
          {Object.entries(rowList.reduce((groups, row) => {
            const section = String(row.section || "Options");
            (groups[section] ||= []).push(row);
            return groups;
          }, {})).map(([section, sectionRows]) => <div className="nd-business-list-section" key={section}>
            <strong>{section}</strong>
            {sectionRows.map((row, index) => <button key={row.id || row.title || index} type="button" className={selectedRow === (row.id || row.title) ? "is-selected" : ""} onClick={() => chooseRow(row)}>
              <span className="nd-business-radio" aria-hidden="true">{selectedRow === (row.id || row.title) ? <i/> : null}</span>
              <span><strong>{row.title}</strong><small>{row.description}</small></span>
            </button>)}
          </div>)}
          {!rowList.length ? <p>No options have been added yet.</p> : null}
        </div> : null}
        {sheet === "catalogue" ? <div className="nd-business-catalogue-sheet">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search products…" aria-label="Search catalogue"/>
          <div className="nd-business-catalogue-grid">{filteredCatalogue.map(item => <article key={item.id}>
            {item.imageUrl ? <img src={isSafeUrl(item.imageUrl, "https:") ? item.imageUrl : undefined} alt={item.title} loading="lazy"/> : null}
            <strong>{item.title}</strong><b>{money(item)}</b><small>{item.stock == null ? "Availability on request" : item.stock + " in stock"}</small>
            <div><button type="button" onClick={() => productAction("addToCart", item)}>Add to cart</button><button type="button" onClick={() => { setSheet(""); onReply("I'd like to ask about " + item.title + "."); }}>Ask about item</button></div>
          </article>)}</div>
          {!filteredCatalogue.length ? <p>No approved products match that search.</p> : null}
        </div> : null}
        {sheet === "order" ? <div className="nd-business-order-sheet">
          <p>Review the request. The business must confirm the order. No payment is taken here.</p>
          {orderItems.map((item, index) => {
            const count = Math.max(1, Number(quantities[item.id] || item.quantity || 1));
            return <div key={item.id || index}><span><strong>{item.title}</strong><small>{money(item)}</small></span><div><button type="button" aria-label={"Decrease " + item.title + " quantity"} onClick={() => setQuantities(value => ({ ...value, [item.id]: Math.max(1, count - 1) }))}><BusinessIcon name="minus"/></button><b>{count}</b><button type="button" aria-label={"Increase " + item.title + " quantity"} onClick={() => setQuantities(value => ({ ...value, [item.id]: count + 1 }))}><BusinessIcon name="plus"/></button></div></div>;
          })}
          <div className="nd-business-order-status">Awaiting business confirmation</div>
          <div className="nd-business-sheet-actions"><button type="button" onClick={() => { const items = orderItems.map(item => ({ title: item.title, quantity: Math.max(1, Number(quantities[item.id] || item.quantity || 1)), price: item.price })); onReply("Order request: " + items.map(item => item.quantity + " × " + item.title).join(", ") + ". Awaiting business confirmation."); onAction({ action: { type: "order", params: { items, requiresConfirmation: true } }, label: "Confirm order" }); setSheet(""); }}>Confirm order</button><button type="button" onClick={() => { setSheet(""); onAction({ action: { type: "order", params: { edit: true } }, label: "Edit" }); }}>Edit</button><button type="button" onClick={() => onNotify("Payment is handled by the business and is not connected yet.")}>Pay</button></div>
        </div> : null}
        {sheet === "booking" ? <form className="nd-business-form-sheet" onSubmit={submitBooking}>
          {bookingMode === "availability" ? <>
            <label>Check-in<input type="date" value={booking.checkIn} required onChange={event => setBooking(value => ({ ...value, checkIn: event.target.value }))}/></label>
            <label>Check-out<input type="date" value={booking.checkOut} required min={booking.checkIn || undefined} onChange={event => setBooking(value => ({ ...value, checkOut: event.target.value }))}/></label>
          </> : <>
            <label>Date<input type="date" value={booking.date} required onChange={event => setBooking(value => ({ ...value, date: event.target.value }))}/></label>
            <label>Time<input type="time" value={booking.time} onChange={event => setBooking(value => ({ ...value, time: event.target.value }))}/></label>
          </>}
          <label>Guests / party size<input type="number" min="1" max="30" value={booking.guests} onChange={event => setBooking(value => ({ ...value, guests: event.target.value }))}/></label>
          <p>Submitting sends a request only. Availability and booking are not confirmed until the business replies.</p>
          <button type="submit">Send booking request</button>
        </form> : null}
        {sheet === "location" ? <div className="nd-business-form-sheet">
          <p>Share your device location only after you approve this request.</p>
          <label className="nd-business-consent"><input type="checkbox" checked={locationConsent} onChange={event => setLocationConsent(event.target.checked)}/> I consent to share my current location in this chat.</label>
          <button type="button" disabled={!locationConsent} onClick={requestLocation}>Share device location</button>
          <small>{locationStatus}</small>
          <label>Or type an address<input value={locationFallback} onChange={event => setLocationFallback(event.target.value)} placeholder="Enter your address"/></label>
          <button type="button" disabled={!locationFallback.trim()} onClick={() => { onReply("My location: " + locationFallback.trim()); setSheet(""); }}>Share typed address</button>
        </div> : null}
        {sheet === "flow" ? <form className="nd-business-form-sheet" onSubmit={submitFlow}>
          {fields.slice(flowStep, flowStep + 1).map(field => <label key={field.id}>{field.label}{field.required ? " *" : " (optional)"}
            {field.type === "choice" ? <select required={!!field.required} value={flowValues[field.id] || ""} onChange={event => setFlowValues(value => ({ ...value, [field.id]: event.target.value }))}><option value="">Choose…</option>{(field.options || []).map(option => <option key={option} value={option}>{option}</option>)}</select> : field.type === "textarea" ? <textarea required={!!field.required} value={flowValues[field.id] || ""} onChange={event => setFlowValues(value => ({ ...value, [field.id]: event.target.value }))}/> :
              <input required={!!field.required} type={field.type === "phone" ? "tel" : field.type === "date" ? "date" : "text"} value={flowValues[field.id] || ""} onChange={event => setFlowValues(value => ({ ...value, [field.id]: event.target.value }))}/>}
          </label>)}
          {flowError ? <small role="alert">{flowError}</small> : null}
          <div className="nd-business-sheet-actions">
            {flowStep > 0 ? <button type="button" onClick={() => setFlowStep(step => step - 1)}>Back</button> : null}
            {flowStep < fields.length - 1 ? <button type="button" onClick={() => { const field = fields[flowStep]; if (field.required && !String(flowValues[field.id] || "").trim()) { setFlowError(field.label + " is required."); return; } setFlowError(""); setFlowStep(step => step + 1); }}>Next</button> :
              <button type="submit">Send request</button>}
          </div>
          {activeFlowId === "custom-product" ? <small>A concept is only a concept until the seller confirms it.</small> : null}
        </form> : null}
      </section>
    </div> : null}
  </article>;
}

function flowId(message) {
  return message?.flow?.id || message?.flowId || [...(message?.buttons || []), ...(message?.secondaryButtons || [])].find(item => item.action?.type === "flow")?.action?.params?.flowId || "";
}

function OrderSummary({ message, quantities, setQuantities, onReply, onAction, onNotify }) {
  const items = message.order?.items || (message.attachedPost ? [message.attachedPost] : (message.products || []));
  const subtotal = items.reduce((total, item) => total + (Number(item.price) || 0) * Math.max(1, Number(quantities[item.id] || item.quantity || 1)), 0);
  return <section className="nd-business-order-summary">
    {items.map((item, index) => {
      const count = Math.max(1, Number(quantities[item.id] || item.quantity || 1));
      return <div key={item.id || index}><span><strong>{item.title}</strong><small>{count} × {money(item)}</small></span><div>
        <button type="button" aria-label={"Decrease " + item.title + " quantity"} onClick={() => setQuantities(value => ({ ...value, [item.id]: Math.max(1, count - 1) }))}><BusinessIcon name="minus"/></button>
        <b>{count}</b><button type="button" aria-label={"Increase " + item.title + " quantity"} onClick={() => setQuantities(value => ({ ...value, [item.id]: count + 1 }))}><BusinessIcon name="plus"/></button>
      </div></div>;
    })}
    <p>Subtotal <strong>{subtotal.toLocaleString("en-US")} RWF</strong></p>
    {message.order?.deliveryNote ? <small>{message.order.deliveryNote}</small> : null}
    <span className="nd-business-order-status">Awaiting business confirmation</span>
    <div className="nd-business-sheet-actions">
      <button type="button" onClick={() => { const summary = "Order request: " + items.map(item => Math.max(1, Number(quantities[item.id] || item.quantity || 1)) + " × " + item.title).join(", ") + ". Subtotal " + subtotal.toLocaleString("en-US") + " RWF. Awaiting business confirmation."; onReply?.(summary); onAction({ action: { type: "order", params: { items, subtotal, requiresConfirmation: true } }, label: "Confirm order" }); }}>Confirm order</button>
      <button type="button" onClick={() => onAction({ action: { type: "order", params: { edit: true } }, label: "Edit" })}>Edit</button>
      <button type="button" onClick={() => onNotify("Payment is handled by the business and is not connected yet.")}>Pay</button>
    </div>
  </section>;
}

export function renderBusinessMessage(msg, handlers = {}) {
  return <BusinessMessage message={msg || {}} {...handlers}/>;
}
export default BusinessMessage;

"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const OverlayContext = createContext(null);
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function useOverlayUI() {
  const value = useContext(OverlayContext);
  if (!value) throw new Error("useOverlayUI must be used inside OverlayProvider");
  return value;
}

function OverlayHost({ stack, close, toast, clearToast, suppressToasts, announcement }) {
  const panelRefs = useRef({});
  const touchStart = useRef(null);
  useEffect(() => {
    const top = stack[stack.length - 1];
    if (!top) return;
    const frame = requestAnimationFrame(() => {
      const panel = panelRefs.current[top.id];
      const target = panel?.querySelector("[data-overlay-autofocus], " + FOCUSABLE) || panel;
      target?.focus?.({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [stack.length, stack[stack.length - 1]?.id]);

  useEffect(() => {
    if (!stack.length) return;
    const onKeyDown = event => {
      const top = stack[stack.length - 1];
      if (!top) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close(top.id);
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRefs.current[top.id];
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll(FOCUSABLE)).filter(node => node.getClientRects().length);
      if (!items.length) { event.preventDefault(); panel.focus(); return; }
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [stack, close]);

  return <>
    {stack.map((item, index) => {
      const depth = index + 1;
      const closeTop = () => close(item.id);
      const isTop = index === stack.length - 1;
      const titleId = "nd-overlay-title-" + item.id;
      const panelClass = "nd-overlay-panel" + (item.fullScreen ? " is-fullscreen" : "") + (item.popover ? " is-popover" : "");
      return <div key={item.id} className="nd-overlay-backdrop" style={{ "--overlay-depth": depth }} onMouseDown={event => {
        if (isTop && event.target === event.currentTarget) closeTop();
      }}>
        <section
          ref={node => { panelRefs.current[item.id] = node; }}
          className={panelClass}
          role={item.alert ? "alertdialog" : "dialog"}
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          onClick={event => event.stopPropagation()}
        >
          {!item.fullScreen ? <header className="nd-overlay-header">
            <button type="button" className="nd-overlay-handle" aria-label="Close sheet" onClick={closeTop}
              onTouchStart={event => { touchStart.current = event.touches[0].clientY; }}
              onTouchEnd={event => { const dy = event.changedTouches[0].clientY - (touchStart.current || 0); if (dy > 70) closeTop(); touchStart.current = null; }}
              onPointerDown={event => { touchStart.current = event.clientY; }}
              onPointerUp={event => { const dy = event.clientY - (touchStart.current || 0); if (dy > 70) closeTop(); touchStart.current = null; }}>
              <span aria-hidden="true"/>
            </button>
            <div className="nd-overlay-title-row">
              <h2 id={titleId}>{item.title}</h2>
              <button type="button" className="nd-overlay-close" aria-label="Close" onClick={closeTop}>
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
              </button>
            </div>
          </header> : null}
          {item.fullScreen ? <h2 id={titleId} className="nd-sr-only">{item.title}</h2> : null}
          <div className="nd-overlay-body">
            {typeof item.render === "function" ? item.render() : item.render}
            {item.message ? <p>{item.message}</p> : null}
            {item.actions?.length ? <div className="nd-overlay-actions">{item.actions.map((action, actionIndex) =>
              <button key={action.id || actionIndex} type="button" className={action.variant || ""} onClick={() => action.onClick?.(closeTop)}>{action.label}</button>
            )}</div> : null}
          </div>
          {item.footer ? <footer className="nd-overlay-footer">{typeof item.footer === "function" ? item.footer(closeTop) : item.footer}</footer> : null}
        </section>
      </div>;
    })}
    {toast && !suppressToasts ? <div className="nd-overlay-toast" role="status">{toast}</div> : null}
    <span className="nd-sr-only" aria-live="polite" aria-atomic="true">{announcement || (suppressToasts ? toast : "")}</span>
  </>;
}

export default function OverlayProvider({ children }) {
  const [target, setTarget] = useState(null);
  const [stack, setStack] = useState([]);
  const [toastMessage, setToastMessage] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [suppressToasts, setSuppressToasts] = useState(false);
  const sequence = useRef(0);
  const triggers = useRef(new Map());
  const scrollState = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    setTarget(document.getElementById("overlay-root"));
    const viewport = window.visualViewport;
    const syncKeyboard = () => {
      const inset = Math.max(0, window.innerHeight - (viewport?.height || window.innerHeight) - (viewport?.offsetTop || 0));
      document.documentElement.style.setProperty("--kb-inset", inset + "px");
    };
    syncKeyboard();
    viewport?.addEventListener("resize", syncKeyboard);
    viewport?.addEventListener("scroll", syncKeyboard);
    return () => {
      viewport?.removeEventListener("resize", syncKeyboard);
      viewport?.removeEventListener("scroll", syncKeyboard);
      document.documentElement.style.removeProperty("--kb-inset");
    };
  }, []);

  useEffect(() => {
    const app = document.querySelector(".nd-app-shell");
    const nav = document.querySelector(".nd-unified-nav-wrap");
    if (stack.length) {
      if (!scrollState.current) {
        const y = window.scrollY || document.documentElement.scrollTop || 0;
        scrollState.current = { y, bodyPosition: document.body.style.position, bodyTop: document.body.style.top, bodyWidth: document.body.style.width, bodyOverflow: document.body.style.overflow, paddingRight: document.body.style.paddingRight };
        const gap = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
        document.body.style.position = "fixed";
        document.body.style.top = -y + "px";
        document.body.style.width = "100%";
        document.body.style.overflow = "hidden";
        if (gap) document.body.style.paddingRight = gap + "px";
      }
      if (app) { app.inert = true; app.setAttribute("aria-hidden", "true"); }
      if (nav) { nav.inert = true; nav.setAttribute("aria-hidden", "true"); }
    } else {
      if (app) { app.inert = false; app.removeAttribute("aria-hidden"); }
      if (nav) { nav.inert = false; nav.removeAttribute("aria-hidden"); }
      if (scrollState.current) {
        const old = scrollState.current;
        document.body.style.position = old.bodyPosition;
        document.body.style.top = old.bodyTop;
        document.body.style.width = old.bodyWidth;
        document.body.style.overflow = old.bodyOverflow;
        document.body.style.paddingRight = old.paddingRight;
        window.scrollTo(0, old.y);
        scrollState.current = null;
      }
    }
    return () => {};
  }, [stack.length]);

  useEffect(() => () => {
    window.clearTimeout(toastTimer.current);
    const old = scrollState.current;
    if (old) {
      document.body.style.position = old.bodyPosition;
      document.body.style.top = old.bodyTop;
      document.body.style.width = old.bodyWidth;
      document.body.style.overflow = old.bodyOverflow;
      document.body.style.paddingRight = old.paddingRight;
    }
  }, []);

  const close = useCallback(id => {
    setStack(current => {
      const index = id ? current.findIndex(item => item.id === id) : current.length - 1;
      if (index < 0) return current;
      const removed = current[index];
      const next = current.filter((_, itemIndex) => itemIndex !== index);
      window.requestAnimationFrame(() => {
        removed.onClose?.();
        const trigger = triggers.current.get(removed.id);
        triggers.current.delete(removed.id);
        if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      });
      return next;
    });
  }, []);

  const openSheet = useCallback(options => {
    const id = "overlay-" + (++sequence.current);
    triggers.current.set(id, document.activeElement);
    setStack(current => [...current, { ...options, id, type: "sheet" }]);
    return id;
  }, []);
  const openDialog = useCallback(options => {
    const id = "overlay-" + (++sequence.current);
    triggers.current.set(id, document.activeElement);
    setStack(current => [...current, { ...options, id, type: "dialog", alert: true }]);
    return id;
  }, []);
  const toast = useCallback(message => {
    const text = String(message || "");
    setAnnouncement(text);
    if (suppressToasts) return;
    setToastMessage(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(""), 2600);
  }, [suppressToasts]);

  const api = useMemo(() => ({
    openSheet, openDialog, toast, close,
    setStoryMode: setSuppressToasts,
    announce: message => setAnnouncement(String(message || ""))
  }), [openSheet, openDialog, toast, close]);

  return <OverlayContext.Provider value={api}>
    {children}
    {target ? createPortal(<OverlayHost stack={stack} close={close} toast={toastMessage} clearToast={() => setToastMessage("")} suppressToasts={suppressToasts} announcement={announcement}/>, target) : null}
  </OverlayContext.Provider>;
}

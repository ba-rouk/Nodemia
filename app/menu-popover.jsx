"use client";

import React, { useEffect, useRef, useState } from "react";
import { icon } from "./icon-system";

export default function MenuPopover({ menu, onClose }) {
  const menuRef = useRef(null);
  const closeRef = useRef(onClose);
  const [position, setPosition] = useState({ visibility: "hidden" });
  closeRef.current = onClose;

  useEffect(() => {
    if (!menu) return undefined;
    const anchor = menu.anchor;
    const node = menuRef.current;
    const viewport = window.visualViewport;
    if (!anchor?.isConnected || !node) {
      closeRef.current?.();
      return undefined;
    }

    function updatePosition() {
      if (!anchor.isConnected || !node.isConnected) {
        closeRef.current?.();
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const leftEdge = viewport?.offsetLeft || 0;
      const topEdge = viewport?.offsetTop || 0;
      const width = viewport?.width || document.documentElement.clientWidth || window.innerWidth;
      const height = viewport?.height || window.innerHeight;
      const rightEdge = leftEdge + width;
      const bottomEdge = topEdge + height;
      const menuWidth = node.offsetWidth;
      const menuHeight = node.offsetHeight;
      const left = Math.max(leftEdge + 8, Math.min(rect.left, rightEdge - menuWidth - 8));
      const below = rect.bottom + 8;
      const above = rect.top - menuHeight - 8;
      const fitsBelow = below + menuHeight <= bottomEdge - 8;
      const fitsAbove = above >= topEdge + 8;
      let side = menu.placement === "top-start" ? "top" : "bottom";
      if (side === "bottom" && !fitsBelow && fitsAbove) side = "top";
      else if (side === "top" && !fitsAbove && fitsBelow) side = "bottom";
      const wantedTop = side === "top" ? above : below;
      const top = Math.max(topEdge + 8, Math.min(wantedTop, bottomEdge - menuHeight - 8));
      setPosition({
        left: left + "px",
        top: top + "px",
        visibility: "visible",
        "--origin": side === "top" ? "bottom left" : "top left"
      });
    }

    const frame = window.requestAnimationFrame(() => {
      updatePosition();
      if (!menu.preserveFocus) node.querySelector('[role="menuitem"]:not([disabled])')?.focus?.({ preventScroll: true });
    });

    function onKeyDown(event) {
      const items = Array.from(node.querySelectorAll('[role="menuitem"]:not([disabled])'));
      if (event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current?.();
        return;
      }
      if (!items.length) return;
      const active = items.indexOf(document.activeElement);
      let next = active;
      if (event.key === "ArrowDown") next = active < 0 ? 0 : (active + 1) % items.length;
      else if (event.key === "ArrowUp") next = active < 0 ? items.length - 1 : (active - 1 + items.length) % items.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = items.length - 1;
      else return;
      event.preventDefault();
      items[next]?.focus?.({ preventScroll: true });
    }

    node.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    viewport?.addEventListener("resize", updatePosition);
    viewport?.addEventListener("scroll", updatePosition);
    return () => {
      window.cancelAnimationFrame(frame);
      node.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      viewport?.removeEventListener("resize", updatePosition);
      viewport?.removeEventListener("scroll", updatePosition);
    };
  }, [menu]);

  if (!menu) return null;
  const items = (menu.items || []).filter(item => item && !item.hidden);
  return (
    <>
      <button type="button" className="menu-catcher" aria-label="Close menu" tabIndex={-1} onPointerDown={event => {
        event.preventDefault();
        closeRef.current?.();
      }} />
      <div ref={menuRef} className="menu" role="menu" aria-label="Menu options" style={position}>
        {items.map((item, index) => (
          <button
            key={item.id || item.label || index}
            type="button"
            className="menu-item"
            role="menuitem"
            tabIndex={-1}
            disabled={!!item.disabled}
            aria-label={item.label}
            onClick={() => {
              // Picker launch must happen synchronously during the user's click.
              item.onSelect?.();
              closeRef.current?.();
            }}
          >
            {item.icon ? icon(item.icon, { size: 22 }) : null}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

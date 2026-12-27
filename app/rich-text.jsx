"use client";

import React, { useEffect, useRef } from "react";

export function renderRichText(source) {
  const fragment = document.createDocumentFragment();
  const input = String(source ?? "").slice(0, 8000);
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const inlinePattern = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;

  const appendInline = (parent, text) => {
    let cursor = 0;
    inlinePattern.lastIndex = 0;
    let match;
    while ((match = inlinePattern.exec(text))) {
      if (match.index > cursor) parent.appendChild(document.createTextNode(text.slice(cursor, match.index)));
      let node;
      if (match[1] !== undefined) {
        node = document.createElement("strong");
        node.textContent = match[1];
      } else if (match[2] !== undefined) {
        node = document.createElement("em");
        node.textContent = match[2];
      } else if (match[3] !== undefined) {
        node = document.createElement("code");
        node.textContent = match[3];
      } else {
        try {
          const url = new URL(match[5]);
          if (url.protocol !== "https:") throw new Error("Only HTTPS links are allowed");
          node = document.createElement("a");
          node.href = url.href;
          node.target = "_blank";
          node.rel = "noopener noreferrer";
          node.textContent = match[4];
        } catch {
          node = document.createTextNode(match[0]);
        }
      }
      parent.appendChild(node);
      cursor = match.index + match[0].length;
    }
    if (cursor < text.length) parent.appendChild(document.createTextNode(text.slice(cursor)));
  };

  const isBullet = line => /^\s*[-*]\s+/.test(line);
  const isNumbered = line => /^\s*\d+\.\s+/.test(line);
  const isQuote = line => /^\s*>\s?/.test(line);
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }

    if (/^\s*```/.test(line)) {
      const language = line.replace(/^\s*```/, "").trim().slice(0, 40);
      const codeLines = [];
      index++;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) codeLines.push(lines[index++]);
      if (index < lines.length) index++;
      const pre = document.createElement("pre");
      if (language) pre.dataset.language = language.replace(/[^a-z0-9_-]/gi, "");
      const code = document.createElement("code");
      code.textContent = codeLines.join("\n");
      pre.appendChild(code);
      fragment.appendChild(pre);
      continue;
    }

    if (isBullet(line) || isNumbered(line)) {
      const ordered = isNumbered(line);
      const list = document.createElement(ordered ? "ol" : "ul");
      while (index < lines.length && (ordered ? isNumbered(lines[index]) : isBullet(lines[index]))) {
        const raw = lines[index].replace(ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/, "");
        const item = document.createElement("li");
        appendInline(item, raw);
        list.appendChild(item);
        index++;
      }
      fragment.appendChild(list);
      continue;
    }

    if (isQuote(line)) {
      const quote = document.createElement("blockquote");
      const content = [];
      while (index < lines.length && isQuote(lines[index])) content.push(lines[index++].replace(/^\s*>\s?/, ""));
      const paragraph = document.createElement("p");
      appendInline(paragraph, content.join(" "));
      quote.appendChild(paragraph);
      fragment.appendChild(quote);
      continue;
    }

    const paragraphLines = [];
    while (index < lines.length && lines[index].trim() && !/^\s*```/.test(lines[index]) && !isBullet(lines[index]) && !isNumbered(lines[index]) && !isQuote(lines[index])) {
      paragraphLines.push(lines[index++]);
    }
    const paragraph = document.createElement("p");
    appendInline(paragraph, paragraphLines.join(" "));
    fragment.appendChild(paragraph);
  }
  return fragment;
}

export function RichText({ source, className = "", live = false, as = "div" }) {
  const elementRef = useRef(null);
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;
    while (element.firstChild) element.removeChild(element.firstChild);
    element.appendChild(renderRichText(source));
    return () => {
      while (element.firstChild) element.removeChild(element.firstChild);
    };
  }, [source]);
  return React.createElement(as, {
    ref: elementRef,
    className: ["prose", className].filter(Boolean).join(" "),
    ...(live ? { "aria-live": "polite" } : {})
  });
}

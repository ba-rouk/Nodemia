const MAX_RICH_TEXT_LENGTH = 8000;

function appendInline(parent, source) {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|\x60[^\x60]+\x60|\[[^\]]+\]\(https:\/\/[^\s)]+\))/g;
  let cursor = 0;
  let match;
  while ((match = pattern.exec(source))) {
    if (match.index > cursor) parent.appendChild(document.createTextNode(source.slice(cursor, match.index)));
    const token = match[0];
    let node;
    if (token.startsWith("**")) {
      node = document.createElement("strong");
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("*")) {
      node = document.createElement("em");
      node.textContent = token.slice(1, -1);
    } else if (token.startsWith("\x60")) {
      node = document.createElement("code");
      node.textContent = token.slice(1, -1);
    } else {
      const parts = token.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
      try {
        const url = new URL(parts[2]);
        if (url.protocol !== "https:") throw new Error("Unsupported protocol");
        node = document.createElement("a");
        node.textContent = parts[1];
        node.href = url.href;
        node.target = "_blank";
        node.rel = "noopener noreferrer";
      } catch {
        node = document.createTextNode(token);
      }
    }
    parent.appendChild(node);
    cursor = pattern.lastIndex;
  }
  if (cursor < source.length) parent.appendChild(document.createTextNode(source.slice(cursor)));
}

export function renderRichText(source) {
  const fragment = document.createDocumentFragment();
  const input = String(source ?? "").slice(0, MAX_RICH_TEXT_LENGTH);
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  let paragraph = [];
  let list = null;
  let codeLines = [];
  let inCode = false;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = document.createElement("p");
    appendInline(p, paragraph.join(" "));
    fragment.appendChild(p);
    paragraph = [];
  };
  const flushList = () => { if (list) { fragment.appendChild(list); list = null; } };

  for (const line of lines) {
    if (line.trim().startsWith("\x60\x60\x60")) {
      flushParagraph(); flushList();
      if (inCode) {
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = codeLines.join("\n");
        pre.appendChild(code);
        fragment.appendChild(pre);
        codeLines = [];
        inCode = false;
      } else inCode = true;
      continue;
    }
    if (inCode) { codeLines.push(line); continue; }
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? "ul" : "ol";
      if (!list || list.tagName.toLowerCase() !== type) {
        flushList();
        list = document.createElement(type);
      }
      const li = document.createElement("li");
      appendInline(li, (bullet || numbered)[1]);
      list.appendChild(li);
    } else if (!line.trim()) {
      flushParagraph(); flushList();
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  if (inCode) {
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.textContent = codeLines.join("\n");
    pre.appendChild(code);
    fragment.appendChild(pre);
  }
  flushParagraph();
  flushList();
  return fragment;
}

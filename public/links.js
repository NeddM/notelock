import { pathOf } from "./library.js";

const key = (value) => value.trim().normalize("NFC").toLowerCase();
const pattern = /\[\[([^[\]|\n]+?)(?:\|([^[\]\n]+))?\]\]/g;
export function references(text) {
  const titles = new Map();
  let fence;
  for (const line of text.split("\n")) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (
        marker &&
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length &&
        !line.slice(marker[0].length).trim()
      )
        fence = null;
      continue;
    }
    if (marker) {
      fence = marker[1];
      continue;
    }
    for (const match of line.replace(/(`+).*?\1/g, " ").matchAll(pattern)) {
      const title = match[1].trim();
      if (title) titles.set(key(title), title);
    }
  }
  return [...titles.values()];
}

// Keep unchanged documents out of the parser while typing in live preview.
const linkCache = new WeakMap();
function linksFor(note) {
  const cached = linkCache.get(note);
  if (cached?.text === note.text) return cached.links;
  const links = references(note.text);
  linkCache.set(note, { text: note.text, links });
  return links;
}

export function connections(notes, current) {
  const targets = new Map();
  for (const note of notes) {
    const k = key(note.title);
    if (!targets.has(k)) targets.set(k, []);
    targets.get(k).push(note);
  }
  const lookup = (title) => targets.get(key(title)) ?? [];
  const outgoing = (current ? linksFor(current) : []).map((title) => ({
    title,
    notes: lookup(title),
  }));
  const incoming =
    current && key(current.title) && lookup(current.title).length === 1
      ? notes.filter(
          (note) =>
            note !== current &&
            linksFor(note).some((title) => key(title) === key(current.title)),
        )
      : [];
  return { outgoing, incoming, lookup };
}

export function showLinks(notes, current, go, article) {
  const { outgoing, incoming, lookup } = connections(notes, current);
  const panel = document.querySelector("#links");
  const list = panel.querySelector("div");
  list.replaceChildren();
  panel.hidden = !outgoing.length && !incoming.length;
  panel.querySelector("summary").textContent =
    "Links (" + outgoing.length + ") · Backlinks (" + incoming.length + ")";
  function button(note, label) {
    const el = document.createElement("button");
    el.textContent = label;
    el.onclick = () => go(note);
    return el;
  }
  for (const { title, notes: choices } of outgoing) {
    if (choices.length === 1) {
      list.append(button(choices[0], "→ " + title));
      continue;
    }
    const row = document.createElement("p");
    row.textContent =
      title + (choices.length ? " — Multiple matches" : " — Missing note");
    list.append(row);
    for (const target of choices)
      list.append(
        button(
          target,
          [
            pathOf(target),
            target.title,
            target.text.slice(0, 40),
            target.id.slice(0, 6),
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      );
  }
  for (const note of incoming)
    list.append(button(note, "← " + (note.title || "Untitled")));
  if (!article) return;
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode())
    if (!walker.currentNode.parentElement.closest("code,pre,a,button"))
      nodes.push(walker.currentNode);
  for (const node of nodes) {
    const value = node.textContent,
      fragment = document.createDocumentFragment();
    let offset = 0;
    for (const match of value.matchAll(pattern)) {
      if (!match[1].trim()) continue;
      fragment.append(value.slice(offset, match.index));
      const choices = lookup(match[1]);
      const label = match[2] || match[1];
      if (choices.length === 1) fragment.append(button(choices[0], label));
      else {
        const hint = document.createElement("span");
        hint.textContent =
          label + (choices.length ? " (multiple matches)" : " (missing)");
        fragment.append(hint);
      }
      offset = match.index + match[0].length;
    }
    if (offset) {
      fragment.append(value.slice(offset));
      node.replaceWith(fragment);
    }
  }
}

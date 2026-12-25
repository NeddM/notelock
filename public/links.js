import { pathOf } from "./library.js";

const key = (value) => value.trim().normalize("NFC").toLowerCase();
const pattern = /\[\[([^[\]|\n]+?)(?:\|([^[\]\n]+))?\]\]/g;
function* proseLines(text) {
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
    yield line;
  }
  return fence;
}
export function inCode(before) {
  const lines = proseLines(before);
  let next = lines.next();
  while (!next.done) next = lines.next();
  const line = before.slice(before.lastIndexOf("\n") + 1);
  return Boolean(next.value || (line.match(/`+/g)?.length || 0) % 2);
}
export function references(text) {
  const titles = new Map();
  for (const line of proseLines(text)) {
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

function linkIndex(notes) {
  const titles = new Map(),
    paths = new Map();
  function add(index, name, note) {
    const k = key(name);
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(note);
  }
  for (const note of notes) {
    add(titles, note.title, note);
    add(paths, qualified(note), note);
  }
  return (title) => titles.get(key(title)) ?? paths.get(key(title)) ?? [];
}
function qualified(note) {
  return "/" + [pathOf(note), note.title.trim()].filter(Boolean).join("/");
}
export function suggestLinks(notes, query) {
  const lookup = linkIndex(notes),
    needle = key(query);
  const rows = [];
  for (const note of notes) {
    const label = note.title.trim();
    if (!label || /[[\]|\n]/.test(label) || !key(label).includes(needle))
      continue;
    const duplicates = lookup(label).length > 1;
    const full = qualified(note);
    const target =
      duplicates && !/[[\]|\n]/.test(full) && lookup(full).includes(note)
        ? full
        : label;
    const ambiguous = lookup(target).length > 1;
    rows.push({
      label,
      target,
      detail: [pathOf(note) || "Root", ambiguous ? "Multiple matches" : ""]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return rows
    .sort(
      (a, b) =>
        Number(key(b.label).startsWith(needle)) -
          Number(key(a.label).startsWith(needle)) ||
        a.label.localeCompare(b.label) ||
        a.detail.localeCompare(b.detail),
    )
    .slice(0, 8);
}

export function connections(notes, current) {
  const lookup = linkIndex(notes);
  const outgoing = (current ? linksFor(current) : []).map((title) => ({
    title,
    notes: lookup(title),
  }));
  const incoming =
    current && key(current.title)
      ? notes.filter(
          (note) =>
            note !== current &&
            linksFor(note).some((title) => {
              const resolved = lookup(title);
              return resolved.length === 1 && resolved[0] === current;
            }),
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

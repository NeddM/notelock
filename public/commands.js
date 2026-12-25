const $ = (id) => document.getElementById(id);

// Keep DOM focus in the text field while navigating either suggestion list.
export function optionList(input, list) {
  let active = 0,
    items = [],
    select;
  function highlight(index) {
    if (!items.length) return;
    active = (index + items.length) % items.length;
    for (const [i, row] of Array.from(list.children).entries())
      row.setAttribute("aria-selected", String(i === active));
    const row = list.children[active];
    input.setAttribute("aria-activedescendant", row.id);
    row.scrollIntoView({ block: "nearest" });
  }
  function update(rows, choose) {
    items = rows;
    select = choose;
    list.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    rows.forEach(({ label, detail }, i) => {
      const row = document.createElement("div");
      row.id = list.id + "-" + i;
      row.setAttribute("role", "option");
      row.textContent = label;
      if (detail) {
        const meta = document.createElement("span");
        meta.textContent = detail;
        row.append(meta);
      }
      row.onmousedown = (e) => e.preventDefault();
      row.onclick = () => choose(rows[i]);
      list.append(row);
    });
    highlight(0);
  }
  function navigate(e) {
    if (
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey ||
      !items.length
    )
      return;
    if (!["ArrowUp", "ArrowDown", "Enter"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Enter") select(items[active]);
    else highlight(active + (e.key === "ArrowUp" ? -1 : 1));
  }
  return { update, navigate };
}

export function setupCommands(showSidebar) {
  const modal = $("commands"),
    input = $("commandQuery"),
    list = optionList(input, $("commandList"));
  const search = () => {
    showSidebar();
    $("search").focus();
  };
  const open = () => {
    if (document.querySelector("dialog[open]")) return;
    input.value = "";
    modal.showModal();
    input.focus();
    render();
  };
  function render() {
    const actions = [
      ["Search notes", "search", "Ctrl / ⌘ Shift F"],
      ["New note", "add"],
      ["Sync devices", "sync"],
      ["Toggle theme", "theme"],
      ["Toggle sidebar", "panel"],
      ["Toggle Markdown preview", "mode"],
      ["Toggle live preview", "live"],
      ["Folder and tags", "organize"],
      ["Toggle favorite", "favorite"],
      ["Toggle pin", "pinned"],
      ["Version history", "history"],
      ["Import Markdown", "openImport"],
      ["Open trash", "trash"],
      ["Download Markdown", "download"],
    ];
    const words = input.value.toLowerCase().trim().split(/\s+/);
    const rows = actions
      .filter(
        ([label, id]) =>
          !$(id).disabled &&
          words.every((w) => label.toLowerCase().includes(w)),
      )
      .map(([label, id, detail]) => ({ label, id, detail }));
    $("noCommands").hidden = !!rows.length;
    list.update(rows, ({ id }) => {
      modal.close();
      if (id === "search") search();
      else $(id).click();
    });
  }
  $("openCommands").onclick = open;
  $("closeCommands").onclick = () => modal.close();
  input.oninput = render;
  input.onkeydown = list.navigate;
  document.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      !(e.ctrlKey || e.metaKey) ||
      document.querySelector("dialog[open]")
    )
      return;
    const key = e.key.toLowerCase();
    if (key === "k" && !e.shiftKey) {
      e.preventDefault();
      open();
    }
    if (key === "f" && e.shiftKey) {
      e.preventDefault();
      search();
    }
  });
}

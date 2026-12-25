import { optionList } from "./commands.js";
import { inCode, suggestLinks } from "./links.js";

export function setupCompletion(editor, notes) {
  const panel = document.getElementById("linkSuggestions");
  const list = optionList(editor, panel);
  function close() {
    panel.hidden = true;
    list.update([], null);
  }
  function update(e) {
    if (
      e?.isComposing ||
      editor.selectionStart !== editor.selectionEnd ||
      editor !== document.activeElement
    )
      return close();
    const pos = editor.selectionStart,
      source = editor.value;
    const match = source.slice(0, pos).match(/\[\[([^[\]|\n]*)$/);
    if (!match) return close();
    // Use the reader's fence rules and avoid completing examples in inline code.
    const before = source.slice(0, pos - match[0].length);
    if (inCode(before)) return close();
    const rows = suggestLinks(notes(), match[1]);
    if (!rows.length) return close();
    panel.hidden = false;
    list.update(rows, ({ target }) => {
      if (editor.value !== source || editor.selectionStart !== pos)
        return close();
      close();
      const tail = source.slice(pos);
      const suffix = tail.startsWith("|") ? "" : "]]";
      const skip = suffix ? tail.match(/^\]{1,2}/)?.[0].length || 0 : 0;
      editor.setSelectionRange(pos - match[1].length, pos + skip);
      if (!document.execCommand?.("insertText", false, target + suffix)) {
        editor.setRangeText(
          target + suffix,
          editor.selectionStart,
          editor.selectionEnd,
          "end",
        );
        editor.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
  }
  editor.addEventListener("input", update);
  editor.addEventListener("compositionend", () => update());
  editor.addEventListener("blur", close);
  editor.addEventListener("click", close);
  editor.addEventListener("keydown", (e) => {
    if (panel.hidden || e.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (
      ["ArrowLeft", "ArrowRight", "Home", "End", "Tab"].includes(e.key)
    )
      close();
    else list.navigate(e);
  });
  return close;
}

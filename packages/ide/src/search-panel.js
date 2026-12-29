// Search across all files (Ctrl+Shift+F): one query over every text file,
// with case/whole-word/regex toggles, grouped results, and replace-all.
// A dialog in the IDE's shadow root, styled with its CSS variables.
import { searchFiles, replacements, InvalidQueryError } from "./search.js";

const ICONS = {
  caseSensitive: "Aa",
  wholeWord: "ab",
  regex: ".*",
  replace: "→",
  replaceAll: "⇉",
  refresh: "↻",
  chevronDown: "▾",
  chevronRight: "▸",
};

/**
 * The project-wide search popup (Ctrl+Shift+F). Searches every text file,
 * unsaved changes included, and can replace every match.
 *
 * `root`: the shadow root the dialog goes into.
 * `texts`: the IDE's texts (this.#text), for labels.
 * `getFiles()`: returns [{ path, text }] of all searchable files.
 * `onReveal(path, match)`: jump to a match in the editor.
 * `onReplaceAll(query, replacement, result)`: apply a replacement across files.
 * `readOnly()`: whether the project is read-only (hides replace).
 */
export class SearchPanel {
  #dialog; #patternInput; #replacementInput; #resultsEl; #statusEl;
  #caseBtn; #wordBtn; #regexBtn; #replaceToggle; #replaceRow; #replaceAllBtn;
  #texts; #getFiles; #onReveal; #onReplaceAll; #readOnly;
  #caseSensitive = false; #wholeWord = false; #regex = false; #showReplace = false;
  #result = null; #error = null; #timer = 0; #collapsed = new Set();

  constructor(root, texts, { getFiles, onReveal, onReplaceAll, readOnly }) {
    this.#texts = texts;
    this.#getFiles = getFiles;
    this.#onReveal = onReveal;
    this.#onReplaceAll = onReplaceAll;
    this.#readOnly = readOnly;
    const T = texts.search;

    this.#dialog = document.createElement("dialog");
    this.#dialog.className = "search-panel";
    this.#dialog.setAttribute("part", "dialog search-panel");
    this.#dialog.innerHTML = `
      <div class="search-head">
        <button type="button" class="toggle-replace" title="${T.toggleReplace}" aria-label="${T.toggleReplace}">${ICONS.chevronRight}</button>
        <input type="text" class="pattern" placeholder="${T.placeholder}" aria-label="${T.placeholder}" autocomplete="off" spellcheck="false">
      </div>
      <div class="search-toggles">
        <button type="button" class="toggle case" title="${T.caseSensitive}" aria-label="${T.caseSensitive}" aria-pressed="false">${ICONS.caseSensitive}</button>
        <button type="button" class="toggle word" title="${T.wholeWord}" aria-label="${T.wholeWord}" aria-pressed="false">${ICONS.wholeWord}</button>
        <button type="button" class="toggle regex" title="${T.regex}" aria-label="${T.regex}" aria-pressed="false">${ICONS.regex}</button>
        <span class="space"></span>
        <button type="button" class="toggle refresh" title="${T.refresh}" aria-label="${T.refresh}">${ICONS.refresh}</button>
      </div>
      <div class="search-replace" hidden>
        <input type="text" class="replacement" placeholder="${T.replacePlaceholder}" aria-label="${T.replacePlaceholder}" autocomplete="off" spellcheck="false">
        <button type="button" class="replace-all" title="${T.replaceAll}" aria-label="${T.replaceAll}" disabled>${ICONS.replaceAll}</button>
      </div>
      <div class="search-status" role="status"></div>
      <ul class="search-results" role="listbox"></ul>
    `;

    this.#patternInput = this.#dialog.querySelector(".pattern");
    this.#replacementInput = this.#dialog.querySelector(".replacement");
    this.#resultsEl = this.#dialog.querySelector(".search-results");
    this.#statusEl = this.#dialog.querySelector(".search-status");
    this.#caseBtn = this.#dialog.querySelector(".case");
    this.#wordBtn = this.#dialog.querySelector(".word");
    this.#regexBtn = this.#dialog.querySelector(".regex");
    this.#replaceToggle = this.#dialog.querySelector(".toggle-replace");
    this.#replaceRow = this.#dialog.querySelector(".search-replace");
    this.#replaceAllBtn = this.#dialog.querySelector(".replace-all");


    this.#patternInput.addEventListener("input", () => this.#schedule());
    this.#patternInput.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); this.#run(); }
      else if (e.key === "Escape") { e.preventDefault(); this.#dialog.close(); }
    });
    this.#replacementInput.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); this.#dialog.close(); }
    });
    this.#caseBtn.addEventListener("click", () => this.#toggle("caseSensitive", this.#caseBtn));
    this.#wordBtn.addEventListener("click", () => this.#toggle("wholeWord", this.#wordBtn));
    this.#regexBtn.addEventListener("click", () => this.#toggle("regex", this.#regexBtn));
    this.#replaceToggle.addEventListener("click", () => this.#toggleReplace());
    this.#dialog.querySelector(".refresh").addEventListener("click", () => this.#run());
    this.#replaceAllBtn.addEventListener("click", () => this.#replaceAll());
    this.#dialog.addEventListener("click", e => { if (e.target === this.#dialog) this.#dialog.close(); });
    root.append(this.#dialog);
  }

  /** Shows the dialog, optionally pre-filling the pattern with `seed`. */
  show(seed = "") {
    const isLocked = this.#readOnly();
    this.#replaceToggle.hidden = isLocked;
    this.#replaceRow.hidden = isLocked || !this.#showReplace;
    if (seed && !seed.includes("\n")) this.#patternInput.value = seed;
    this.#run();
    this.#dialog.showModal();
    this.#patternInput.focus();
    this.#patternInput.select();
  }

  close() { this.#dialog.close(); }

  get isOpen() { return this.#dialog.open; }

  /** Updates the texts, e.g. when the language changes. Re-labels the controls. */
  set texts(value) {
    this.#texts = value;
    const T = value.search;
    this.#patternInput.placeholder = T.placeholder;
    this.#patternInput.setAttribute("aria-label", T.placeholder);
    this.#replacementInput.placeholder = T.replacePlaceholder;
    this.#replacementInput.setAttribute("aria-label", T.replacePlaceholder);
    this.#caseBtn.title = T.caseSensitive;
    this.#caseBtn.setAttribute("aria-label", T.caseSensitive);
    this.#wordBtn.title = T.wholeWord;
    this.#wordBtn.setAttribute("aria-label", T.wholeWord);
    this.#regexBtn.title = T.regex;
    this.#regexBtn.setAttribute("aria-label", T.regex);
    this.#replaceToggle.title = T.toggleReplace;
    this.#replaceToggle.setAttribute("aria-label", T.toggleReplace);
    this.#replaceAllBtn.title = T.replaceAll;
    this.#replaceAllBtn.setAttribute("aria-label", T.replaceAll);
    this.#dialog.querySelector(".refresh").title = T.refresh;
    this.#dialog.querySelector(".refresh").setAttribute("aria-label", T.refresh);
  }

  #toggle(field, button) {
    this[field] = !this[field];
    button.setAttribute("aria-pressed", String(this[field]));
    this.#schedule();
  }

  #toggleReplace() {
    this.#showReplace = !this.#showReplace;
    this.#replaceRow.hidden = !this.#showReplace;
    this.#replaceToggle.textContent = this.#showReplace ? ICONS.chevronDown : ICONS.chevronRight;
    this.#replaceToggle.setAttribute("aria-expanded", String(this.#showReplace));
    if (this.#showReplace) this.#replacementInput.focus();
  }

  #schedule() {
    clearTimeout(this.#timer);
    const delay = this.#patternInput.value.length < 3 ? 250 : 120;
    this.#timer = setTimeout(() => this.#run(), delay);
  }

  #query() {
    return {
      pattern: this.#patternInput.value,
      caseSensitive: this.#caseSensitive,
      wholeWord: this.#wholeWord,
      regex: this.#regex,
    };
  }

  #run() {
    clearTimeout(this.#timer);
    const query = this.#query();
    this.#error = null;
    this.#result = null;
    if (query.pattern === "") {
      this.#statusEl.textContent = "";
      this.#resultsEl.replaceChildren();
      this.#replaceAllBtn.disabled = true;
      return;
    }
    try {
      this.#result = searchFiles(this.#getFiles(), query);
    } catch (error) {
      if (error instanceof InvalidQueryError) this.#error = error.message;
      else throw error;
    }
    this.#render();
  }

  #render() {
    const T = this.#texts.search;
    if (this.#error) {
      this.#statusEl.textContent = T.invalid(this.#error);
      this.#statusEl.className = "search-status error";
      this.#resultsEl.replaceChildren();
      this.#replaceAllBtn.disabled = true;
      return;
    }
    this.#statusEl.className = "search-status";
    const result = this.#result;
    if (!result) { this.#statusEl.textContent = ""; this.#resultsEl.replaceChildren(); return; }
    this.#statusEl.textContent = result.total === 0
      ? T.noResults
      : `${T.results(result.total)} ${T.inFiles(result.files.length)}${result.truncated ? " " + T.truncated : ""}`;
    this.#replaceAllBtn.disabled = result.total === 0;

    const items = [];
    for (const file of result.files) {
      const slash = file.path.lastIndexOf("/");
      const name = file.path.slice(slash + 1);
      const dir = slash === -1 ? "" : file.path.slice(0, slash);
      const collapsed = this.#collapsed.has(file.path);

      const header = document.createElement("li");
      header.className = "file-group";
      const headerBtn = document.createElement("button");
      headerBtn.type = "button";
      headerBtn.setAttribute("aria-expanded", String(!collapsed));
      headerBtn.title = file.path;
      headerBtn.innerHTML = `<span class="chevron">${collapsed ? ICONS.chevronRight : ICONS.chevronDown}</span><span class="file-name"></span><span class="file-dir" dir="rtl"></span><span class="count"></span>`;
      headerBtn.querySelector(".file-name").textContent = name;
      headerBtn.querySelector(".file-dir").textContent = dir;
      headerBtn.querySelector(".count").textContent = String(file.matches.length);
      headerBtn.addEventListener("click", () => {
        if (this.#collapsed.has(file.path)) this.#collapsed.delete(file.path);
        else this.#collapsed.add(file.path);
        this.#render();
      });
      header.append(headerBtn);
      items.push(header);

      if (!collapsed) {
        for (const match of file.matches) {
          const li = document.createElement("li");
          li.className = "match";
          const btn = document.createElement("button");
          btn.type = "button";
          const lineNum = document.createElement("span");
          lineNum.className = "line-number";
          lineNum.textContent = String(match.line);
          const preview = document.createElement("span");
          preview.className = "preview";
          preview.append(
            document.createTextNode(match.preview.slice(0, match.previewFrom)),
          );
          const mark = document.createElement("mark");
          mark.textContent = match.preview.slice(match.previewFrom, match.previewTo);
          preview.append(mark, document.createTextNode(match.preview.slice(match.previewTo)));
          btn.append(lineNum, preview);
          btn.addEventListener("click", () => {
            this.#dialog.close();
            this.#onReveal(file.path, match);
          });
          li.append(btn);
          items.push(li);
        }
      }
    }
    this.#resultsEl.replaceChildren(...items);
  }

  #replaceAll() {
    if (!this.#result || this.#result.total === 0) return;
    const query = this.#query();
    const replacement = this.#replacementInput.value;
    this.#onReplaceAll(query, replacement, this.#result);
    this.#run();
  }
}

/** What replacing every match in each file changes, grouped by path. */
export function collectReplacements(files, query, replacement) {
  const changes = new Map();
  for (const { path, text } of files) {
    const edits = replacements(text, query, replacement);
    if (edits.length > 0) changes.set(path, edits);
  }
  return changes;
}

// Quick Open (Ctrl+P): a fuzzy file finder, and Go to Line (Ctrl+G).
// Both are dialogs in the IDE's shadow root, styled with its CSS variables.
import { rankMatches, markRuns } from "./quick-open-fuzzy.js";

/** Wraps the characters a fuzzy query matched in <mark>, so the user sees why a file is listed. */
function highlight(text, marks) {
  const runs = markRuns(marks);
  if (runs.length === 0) return document.createTextNode(text);
  const fragment = document.createDocumentFragment();
  let from = 0;
  for (const [start, end] of runs) {
    if (start > from) fragment.append(text.slice(from, start));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(start, end);
    fragment.append(mark);
    from = end;
  }
  if (from < text.length) fragment.append(text.slice(from));
  return fragment;
}

/**
 * The "open a file" popup (Ctrl+P): type to fuzzily filter the project's
 * files, arrows to choose, Enter to open. Files that are open already come
 * first; the rest follow fzf's ranking (see quick-open-fuzzy.js).
 */
export class QuickOpen {
  #dialog; #input; #list; #onOpen; #onClose; #files = []; #tabs = new Set();
  #matches = []; #selected = 0; #texts;

  /**
   * `root`: the shadow root the dialog goes into.
   * `texts`: the IDE's texts (this.#text), for labels.
   * `onOpen(path)`: called with the chosen path.
   */
  constructor(root, texts, onOpen) {
    this.#texts = texts;
    this.#onOpen = onOpen;
    this.#dialog = document.createElement("dialog");
    this.#dialog.className = "quick-open";
    this.#dialog.setAttribute("part", "dialog quick-open");
    this.#dialog.innerHTML = `
      <input type="text" autocomplete="off" spellcheck="false" part="input">
      <ul role="listbox" part="list"></ul>
    `;
    this.#input = this.#dialog.querySelector("input");
    this.#list = this.#dialog.querySelector("ul");
    this.#input.addEventListener("input", () => this.#update());
    this.#input.addEventListener("keydown", e => this.#key(e));
    this.#dialog.addEventListener("close", () => this.#onClose?.());
    this.#dialog.addEventListener("click", e => { if (e.target === this.#dialog) this.#dialog.close(); });
    root.append(this.#dialog);
  }

  /** Shows the dialog. `files`: all paths; `tabs`: the open tabs' paths. */
  show(files, tabs) {
    this.#files = files;
    this.#tabs = new Set(tabs);
    this.#input.value = "";
    this.#selected = 0;
    this.#update();
    this.#dialog.showModal();
    this.#input.focus();
  }

  close() { this.#dialog.close(); }

  get isOpen() { return this.#dialog.open; }

  set onClose(fn) { this.#onClose = fn; }

  /** Updates the texts, e.g. when the language changes. */
  set texts(value) { this.#texts = value; }

  #update() {
    const query = this.#input.value.trim().toLowerCase();
    const ranked = rankMatches(query, this.#files);
    // Open tabs come first; the stable sort keeps fzf's order within groups.
    const isOpen = path => this.#tabs.has(path);
    this.#matches = ranked
      .sort((a, b) => Number(isOpen(b.path)) - Number(isOpen(a.path)))
      .slice(0, 100);
    this.#selected = 0;
    this.#render();
  }

  #render() {
    const T = this.#texts;
    this.#list.replaceChildren(...this.#matches.map(({ path, positions }, i) => {
      const li = document.createElement("li");
      li.role = "option";
      li.setAttribute("aria-selected", i === this.#selected ? "true" : "false");
      li.className = i === this.#selected ? "selected" : "";
      const slash = path.lastIndexOf("/");
      const dir = slash === -1 ? "" : path.slice(0, slash);
      const name = path.slice(slash + 1);
      const dirMarks = positions.filter(at => at < slash);
      const nameMarks = positions.filter(at => at > slash).map(at => at - slash - 1);
      const label = document.createElement("span");
      label.className = "path";
      if (dir !== "") {
        const dirSpan = document.createElement("span");
        dirSpan.className = "dir";
        dirSpan.dir = "rtl";
        dirSpan.append(highlight(dir, dirMarks));
        label.append(dirSpan, document.createTextNode("/"));
      }
      const nameSpan = document.createElement("span");
      nameSpan.className = "name";
      nameSpan.append(highlight(name, nameMarks));
      label.append(nameSpan);
      li.append(label);
      if (this.#tabs.has(path)) {
        const badge = document.createElement("span");
        badge.className = "open-badge";
        badge.textContent = T.quickOpen.open;
        li.append(badge);
      }
      li.addEventListener("mousemove", () => { if (this.#selected !== i) { this.#selected = i; this.#render(); } });
      li.addEventListener("click", () => this.#choose(path));
      return li;
    }));
    if (this.#matches.length === 0) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = T.quickOpen.noMatches;
      this.#list.append(li);
    }
    this.#list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }

  #key(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      this.#selected = Math.min(Math.max(this.#selected + delta, 0), this.#matches.length - 1);
      this.#render();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (this.#matches[this.#selected]) this.#choose(this.#matches[this.#selected].path);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      this.#selected = e.key === "Home" ? 0 : this.#matches.length - 1;
      this.#render();
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.#dialog.close();
    }
  }

  #choose(path) {
    this.#dialog.close();
    this.#onOpen(path);
  }
}

/**
 * The "go to line" popup (Ctrl+G): type a line number, Enter jumps there.
 * `root`: the shadow root; `texts`: the IDE's texts; `onGo(line)`: 1-based.
 */
export class GoToLine {
  #dialog; #input; #onGo; #max = 1; #invalid;

  constructor(root, texts, onGo) {
    this.#invalid = texts.gotoLine.invalid;
    this.#onGo = onGo;
    this.#dialog = document.createElement("dialog");
    this.#dialog.className = "goto-line";
    this.#dialog.setAttribute("part", "dialog goto-line");
    this.#dialog.innerHTML = `
      <form method="dialog">
        <label><span></span><input type="number" min="1" autocomplete="off" part="input"></label>
        <div class="problem" role="alert"></div>
      </form>
    `;
    this.#input = this.#dialog.querySelector("input");
    this.#dialog.querySelector("label span").textContent = texts.gotoLine.label;
    this.#input.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        const line = parseInt(this.#input.value, 10);
        if (line >= 1 && line <= this.#max) {
          this.#dialog.close();
          this.#onGo(line);
        } else {
          this.#dialog.querySelector(".problem").textContent = this.#invalid(this.#max);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.#dialog.close();
      }
    });
    this.#dialog.addEventListener("click", e => { if (e.target === this.#dialog) this.#dialog.close(); });
    root.append(this.#dialog);
  }

  /** Shows the dialog. `max`: the number of lines in the current file. */
  show(max) {
    this.#max = max;
    this.#input.value = "";
    this.#input.max = String(max);
    this.#dialog.querySelector(".problem").textContent = "";
    this.#dialog.showModal();
    this.#input.focus();
  }

  close() { this.#dialog.close(); }

  get isOpen() { return this.#dialog.open; }

  /** Updates the texts, e.g. when the language changes. Re-renders the label. */
  set texts(value) {
    this.#invalid = value.gotoLine.invalid;
    this.#dialog.querySelector("label span").textContent = value.gotoLine.label;
  }
}

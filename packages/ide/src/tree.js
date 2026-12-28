// The project's files as a tree of folders.
import { kindOf } from "./files.js";

const BADGES = { java: "J", markdown: "M", map: "⊞", image: "▣", sound: "♪", font: "A", text: "≡", palette: "◐", robot: "R", calliope: "C", sprite: "S", shader: "✦", other: "·" };

/** Folders first, then names as people sort them. */
function toTree(files) {
  const root = { folders: new Map(), files: [] };
  for (const f of files) {
    const parts = f.path.split("/");
    let at = root, path = "";
    for (const name of parts.slice(0, -1)) {
      path += name + "/";
      if (!at.folders.has(name)) at.folders.set(name, { name, path, folders: new Map(), files: [] });
      at = at.folders.get(name);
    }
    at.files.push({ ...f, name: parts.at(-1) });
  }
  return root;
}
const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;
const byName = (a, b) => compare(a.name, b.name);
// the stage comes before the sprites, and the blocks before costumes and sounds
const hasBlocks = folder => folder.files.some(f => kindOf(f.path) === "sprite"), isStage = folder => folder.name === "Stage" && hasBlocks(folder);
const byFolder = (a, b) => isStage(b) - isStage(a) || byName(a, b), byFile = (a, b) => (kindOf(b.path) === "sprite") - (kindOf(a.path) === "sprite") || byName(a, b);

export class FileTree {
  #box; #onOpen; #onSelect; #files = []; #current = null; #folders = new Map();
  /** The folder that was clicked last ("levels/"), or null if a file was. */
  folder = null;

  constructor(box, { onOpen, onSelect }) {
    this.#box = box;
    this.#onOpen = onOpen;
    this.#onSelect = onSelect;
    box.addEventListener("keydown", e => this.#key(e));
  }

  /** `files`: [{ path, error, written, locked, remarked: what to say about it }]; `current`: the file on the screen. */
  show(files, current) {
    if (current !== this.#current) {
      this.folder = null;
      if (current) this.#reveal(current);
    }
    this.#files = files;
    this.#current = current;
    this.#draw();
  }

  /** Forgets which folders are open. */
  reset() {
    this.#folders.clear();
    this.folder = null;
    this.#current = null;
  }

  #reveal(path) {
    for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) this.#folders.set(path.slice(0, i + 1), true);
  }

  #draw() {
    const focused = this.#box.contains(this.#box.getRootNode().activeElement) ? this.#box.getRootNode().activeElement.dataset.path : null;
    const rows = [], few = this.#files.length <= 12;
    const row = (path, name, level) => {
      const r = document.createElement("div");
      r.role = "treeitem";
      r.dataset.path = path;
      r.ariaLevel = String(level);
      r.style.paddingInlineStart = `${level * 12 - 4}px`;
      const badge = document.createElement("span"), label = document.createElement("span");
      badge.className = "badge";
      badge.ariaHidden = "true";
      label.textContent = name;
      r.append(badge, label);
      r.title = path;
      r.ariaSelected = String(this.folder ? path === this.folder : path === this.#current);
      rows.push(r);
      return [r, badge];
    };
    const add = (node, level) => {
      for (const f of [...node.folders.values()].sort(byFolder)) {
        const open = this.#folders.get(f.path) ?? few, [r, badge] = row(f.path, f.name, level);
        r.ariaExpanded = String(open);
        badge.textContent = open ? "▾" : "▸";
        r.onclick = () => this.#toggle(f.path, !open);
        if (open) add(f, level + 1);
      }
      for (const f of [...node.files].sort(byFile)) {
        const kind = kindOf(f.path), [r, badge] = row(f.path, f.name, level);
        badge.textContent = BADGES[kind];
        r.classList.add(kind);
        for (const c of ["error", "written", "locked", "remarked"]) r.classList.toggle(c, !!f[c]);
        if (f.remarked) r.title = `${f.path} – ${f.remarked}`;
        r.onclick = () => this.#onOpen(f.path);
      }
    };
    add(toTree(this.#files), 1);
    const active = rows.find(r => r.dataset.path === focused) ?? rows.find(r => r.ariaSelected === "true") ?? rows[0];
    for (const r of rows) r.tabIndex = r === active ? 0 : -1;
    const { scrollTop } = this.#box;
    this.#box.replaceChildren(...rows);
    this.#box.scrollTop = scrollTop;
    if (focused !== null) active?.focus();
  }

  #toggle(path, open) {
    this.#folders.set(path, open);
    this.folder = path;
    this.#draw();
    this.#onSelect();
  }

  #key(e) {
    const rows = [...this.#box.children], i = rows.indexOf(e.target.closest("[role=treeitem]")), r = rows[i];
    if (!r) return;
    const go = to => {
      if (!to) return;
      for (const x of rows) x.tabIndex = x === to ? 0 : -1;
      to.focus();
    };
    if (e.key === "ArrowDown") go(rows[i + 1]);
    else if (e.key === "ArrowUp") go(rows[i - 1]);
    else if (e.key === "Home") go(rows[0]);
    else if (e.key === "End") go(rows.at(-1));
    else if (e.key === "Enter" || e.key === " ") r.click();
    else if (e.key === "ArrowRight") {
      if (r.ariaExpanded === "false") this.#toggle(r.dataset.path, true);
      else if (r.ariaExpanded === "true") go(rows[i + 1]);
    } else if (e.key === "ArrowLeft") {
      if (r.ariaExpanded === "true") this.#toggle(r.dataset.path, false);
      else go(rows.slice(0, i).findLast(x => Number(x.ariaLevel) < Number(r.ariaLevel)));
    } else return;
    e.preventDefault();
  }
}

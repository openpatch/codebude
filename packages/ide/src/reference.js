// The reference beside the code: what the libraries offer, to search and to insert.
import { signature } from "./complete.js";

const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};
const FIRST = ["Sprite", "Stage", "Window", "Text", "Pen", "Random", "Operators", "Color", "Timer", "Vector2"];

export class Reference {
  #box; #entries = []; #text; #search; #list; #onInsert;
  constructor(box, onInsert) {
    this.#box = box;
    this.#onInsert = onInsert;
    this.#search = make("input", { type: "search", spellcheck: false, oninput: () => this.#fill() });
    this.#list = make("div", { className: "entries", tabIndex: -1 });
    box.append(this.#search, this.#list);
  }

  /** `entries`: as in a library's api.json; `wanted`: what to search for. */
  show(entries, text, wanted = null) {
    const isSame = entries === this.#entries && text === this.#text;
    this.#entries = entries;
    this.#text = text;
    this.#search.placeholder = this.#search.ariaLabel = text.searchReference;
    if (wanted !== null) this.#search.value = wanted;
    if (!isSame || wanted !== null) this.#fill();
  }

  #fill() {
    const T = this.#text, words = this.#search.value.trim().toLowerCase().split(/[\s.]+/).filter(Boolean), groups = new Map();
    for (const e of this.#entries) {
      const about = (T.isGerman ? e.de ?? e.about : e.about) ?? "", text = `${e.class} ${e.name} ${about} ${e.block ?? ""}`.toLowerCase();
      if (!words.every(w => text.includes(w))) continue;
      if (!groups.has(e.class)) groups.set(e.class, []);
      groups.get(e.class).push([e, about]);
    }
    const rank = name => FIRST.includes(name) ? FIRST.indexOf(name) : 99;
    const named = name => words.length && name.toLowerCase() === words[0] ? -1 : 0;
    this.#list.replaceChildren(...[...groups].sort(([a], [b]) => named(a) - named(b) || rank(a) - rank(b) || a.localeCompare(b)).map(([name, list], i) => {
      const box = make("details", { open: words.length > 0 && (list.length < 40 || i === 0) }, make("summary", {}, make("b", { textContent: name }), make("small", { textContent: list.length })));
      const fill = () => box.childElementCount > 1 || box.append(...list.map(([e, about]) => {
        const row = make("div", { className: "entry" }, make("code", { textContent: `${e.static ? "static " : ""}${e.type === null ? "new " : e.type + " "}${signature(e)}` }));
        if (about) row.append(make("p", { textContent: about }));
        if (e.block) row.append(make("small", { textContent: "Scratch: " + e.block }));
        const insert = make("button", { textContent: T.insert, onclick: () => this.#onInsert(e) });
        row.append(make("span", { className: "choices" }, insert, ...e.url ? [make("a", { href: e.url, target: "_blank", rel: "noopener", textContent: T.more })] : []));
        return row;
      }));
      if (box.open) fill();
      box.ontoggle = fill;
      return box;
    }));
    if (!groups.size) this.#list.append(make("p", { className: "none", textContent: this.#entries.length ? T.nothingFound : T.noReference }));
    this.#list.scrollTop = 0;
  }
}

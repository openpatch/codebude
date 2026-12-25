// The editor for palettes (.gpl): colours with names, their order, and blends between two of them.
import { History, askFields, button, gap, isTyping, make, menuButton } from "./edit-parts.js";
import { brightness, fromHex, hsl, readPalette, toHex, writePalette } from "./palettes.js";
import { coloursOf } from "./pixels.js";

const MOST = 1024;
export const newPalette = () => writePalette({ name: "Palette", columns: 8, colours: ["#000000", "#ffffff"].map(c => ({ rgb: fromHex(c), name: "" })) });

export class PaletteEditor {
  #T; #o; #history; #p; #at = 0; #second = -1; #fields = {}; #grid; #status; #drag = null;

  /** `files`: text(path), image(path); `pictures()`, `palettes()`: paths; `onChange(text)`. */
  static async open(text, options) { return new PaletteEditor(text, options); }

  constructor(text, options) {
    const T = this.#T = options.T, f = this.#fields;
    this.#o = options;
    this.#history = new History(text, s => s.length * 2);
    this.#p = readPalette(text);
    f.undo = button("undo", T.undo, () => this.undo());
    f.redo = button("redo", T.redo, () => this.redo());
    f.copy = button("copy", T.copyColour, () => this.#insert([{ ...this.#p.colours[this.#at] }]));
    f.remove = button("remove", T.removeColour, () => this.#remove());
    f.left = button("left", T.colourLeft, () => this.#move(-1));
    f.right = button("right", T.colourRight, () => this.#move(1));
    f.blend = button("merge", T.blend, () => this.#blend(), { text: true });
    f.colour = make("input", { type: "color", ariaLabel: T.colour, title: T.colour, onchange: () => this.#paint(f.colour.value) });
    f.hex = make("input", { type: "text", ariaLabel: T.hex, title: T.hex, maxLength: 7, spellcheck: false, onchange: () => this.#paint(f.hex.value) });
    f.label = make("input", { type: "text", ariaLabel: T.colourName, title: T.colourName, placeholder: T.colourName, onchange: () => this.#commit(p => { p.colours[this.#at].name = f.label.value.trim(); }) });
    this.#grid = make("div", { className: "colours", role: "listbox", ariaLabel: T.palette });
    this.#listen();
    this.#status = make("span", { role: "status" });
    this.element = make("section", { className: "tool palette-editor", onkeydown: e => this.#key(e) },
      make("div", { className: "tool-bar" }, f.undo, f.redo, gap(), button("add", T.addColour, () => this.#insert([{ rgb: this.#p.colours[this.#at]?.rgb.slice() ?? [0, 0, 0], name: "" }])), f.copy, f.left, f.right, f.remove, gap(), f.blend, make("span", { className: "space" }), menuButton(T.palette, () => [
        { text: T.fromPicture, action: () => this.#fromPicture() }, { text: T.fromPalette, action: () => this.#fromPalette() }, null,
        { text: T.sortHue, action: () => this.#sort((a, b) => a[1] < 0.08 || b[1] < 0.08 ? (a[1] >= 0.08) - (b[1] >= 0.08) || a[2] - b[2] : a[0] - b[0] || a[2] - b[2], c => hsl(c.rgb)) }, { text: T.sortBrightness, action: () => this.#sort((a, b) => a - b, c => brightness(c.rgb)) }, null,
        { text: T.paletteSettings, action: () => this.#settings() },
      ])),
      make("div", { className: "tool-bar options" }, make("label", {}, T.colour, f.colour), f.hex, make("label", {}, T.name, f.label)),
      this.#grid, make("div", { className: "tool-status" }, this.#status));
    this.#show();
  }

  // ---- state: the text of the file is what can be undone

  #commit(change) {
    change(this.#p);
    const text = writePalette(this.#p);
    if (text !== this.#history.state) {
      this.#history.push(text);
      this.#o.onChange(text);
    }
    this.#show();
  }
  undo() { this.#step(this.#history.undo()); }
  redo() { this.#step(this.#history.redo()); }
  #step(isDone) {
    if (!isDone) return;
    this.#p = readPalette(this.#history.state);
    this.#o.onChange(this.#history.state);
    this.#show();
  }

  #show(message) {
    const { colours, columns } = this.#p, f = this.#fields, T = this.#T, c = colours[this.#at = Math.max(0, Math.min(this.#at, colours.length - 1))];
    if (this.#second >= colours.length || this.#second === this.#at) this.#second = -1;
    const hasFocus = this.#grid.contains(this.#grid.getRootNode().activeElement);
    this.#grid.style.gridTemplateColumns = columns ? `repeat(${columns}, minmax(18px, 44px))` : "repeat(auto-fill, 44px)";
    this.#grid.replaceChildren(...colours.map((c, i) => {
      const label = toHex(c.rgb) + (c.name && c.name !== "Untitled" ? " · " + c.name : ""), b = make("button", { type: "button", role: "option", title: label, ariaLabel: label, ariaSelected: String(i === this.#at), className: i === this.#second ? "second" : "", tabIndex: i === this.#at ? 0 : -1 });
      b.style.background = toHex(c.rgb);
      return b;
    }));
    if (hasFocus) this.#grid.children[this.#at]?.focus();
    f.undo.disabled = !this.#history.canUndo;
    f.redo.disabled = !this.#history.canRedo;
    for (const key of ["copy", "remove", "colour", "hex", "label"]) f[key].disabled = !c;
    f.left.disabled = !this.#at;
    f.right.disabled = this.#at >= colours.length - 1;
    f.blend.disabled = this.#second < 0;
    f.colour.value = f.hex.value = c ? toHex(c.rgb) : "#000000";
    f.label.value = c?.name === "Untitled" ? "" : c?.name ?? "";
    this.#status.textContent = message ?? T.paletteHint(colours.length);
  }

  // ---- changes

  #paint(hex) {
    const full = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(hex.trim())?.[1];
    if (!full) return this.#show(this.#T.badHex(hex));
    this.#commit(p => { p.colours[this.#at].rgb = fromHex("#" + (full.length === 3 ? [...full].map(d => d + d).join("") : full)); });
  }
  #insert(list, at = this.#at + 1) {
    list = list.slice(0, Math.max(0, MOST - this.#p.colours.length));
    if (!list.length) return;
    at = Math.min(at, this.#p.colours.length);
    this.#at = at + list.length - 1;
    this.#second = -1;
    this.#commit(p => p.colours.splice(at, 0, ...list));
  }
  #remove() { if (this.#p.colours.length) this.#commit(p => p.colours.splice(this.#at, 1)); }
  #move(by, from = this.#at) {
    const to = Math.max(0, Math.min(this.#p.colours.length - 1, from + by));
    if (to === from) return;
    this.#at = to;
    this.#second = -1;
    this.#commit(p => p.colours.splice(to, 0, ...p.colours.splice(from, 1)));
  }
  #sort(compare, key) {
    const chosen = this.#p.colours[this.#at];
    this.#second = -1;
    this.#commit(p => {
      p.colours = p.colours.map(c => [key(c), c]).sort(([a], [b]) => compare(a, b)).map(([, c]) => c);
      this.#at = p.colours.indexOf(chosen);
    });
  }
  async #settings() {
    const T = this.#T, answer = await askFields(this.element, { title: T.paletteSettings, ok: T.ok, cancel: T.cancel, fields: [{ name: "name", label: T.name, type: "text", value: this.#p.name }, { name: "columns", label: T.paletteColumns, type: "number", value: this.#p.columns, min: 0, max: 64 }] });
    if (answer) this.#commit(p => Object.assign(p, { name: answer.name.trim(), columns: answer.columns }));
  }
  async #blend() {
    const T = this.#T, [a, b] = [this.#at, this.#second], answer = await askFields(this.element, { title: T.blend, ok: T.ok, cancel: T.cancel, fields: [{ name: "n", label: T.blendSteps, type: "number", value: 3, min: 1, max: 64 }] });
    if (!answer || a === b) return;
    const from = Math.min(a, b), one = this.#p.colours[from].rgb, two = this.#p.colours[Math.max(a, b)].rgb;
    this.#insert(Array.from({ length: answer.n }, (_, i) => ({ rgb: one.map((v, j) => Math.round(v + (two[j] - v) * (i + 1) / (answer.n + 1))), name: "" })), from + 1);
  }
  /** Adds those that are not there yet. */
  #merge(colours) {
    const known = new Set(this.#p.colours.map(c => toHex(c.rgb))), fresh = colours.filter(c => !known.has(toHex(c.rgb)) && known.add(toHex(c.rgb))), before = this.#p.colours.length;
    this.#insert(fresh, before);
    this.#show(this.#T.coloursAdded(this.#p.colours.length - before));
  }
  async #choose(title, list) {
    const T = this.#T;
    if (!list.length) return this.#show(T.nothingToAdd), null;
    return (await askFields(this.element, { title, ok: T.ok, cancel: T.cancel, fields: [{ name: "path", label: T.name, type: "select", value: list[0], options: list.map(p => [p, p]) }] }))?.path ?? null;
  }
  async #fromPicture() {
    const path = await this.#choose(this.#T.fromPicture, this.#o.pictures()), image = path && await this.#o.files.image(path);
    if (!image) return;
    const c = make("canvas", { width: Math.min(2048, image.naturalWidth), height: Math.min(2048, image.naturalHeight) }).getContext("2d", { willReadFrequently: true });
    c.drawImage(image, 0, 0);
    this.#merge(coloursOf(c.getImageData(0, 0, c.canvas.width, c.canvas.height), 256).map(rgb => ({ rgb, name: "" })));
  }
  async #fromPalette() {
    const path = await this.#choose(this.#T.fromPalette, this.#o.palettes().filter(p => p !== this.#o.path)), text = path && await this.#o.files.text(path);
    if (text) this.#merge(readPalette(text).colours);
  }

  // ---- mouse and keys

  #listen() {
    const grid = this.#grid, indexOf = e => [...grid.children].indexOf(e.target.closest("button")), under = e => [...grid.children].findIndex(b => {
      const box = b.getBoundingClientRect();
      return e.clientX >= box.left && e.clientX < box.right && e.clientY >= box.top && e.clientY < box.bottom;
    });
    grid.onpointerdown = e => {
      const i = indexOf(e);
      if (i < 0 || e.button) return;
      if (e.shiftKey) this.#second = i === this.#at ? -1 : i;
      else {
        this.#at = i;
        this.#second = -1;
        this.#drag = e.pointerType === "touch" ? null : { from: i };
      }
      e.preventDefault();
      this.#show();
      grid.children[this.#at]?.focus();
      if (this.#drag) try { grid.setPointerCapture(e.pointerId); } catch { } // a simulated pointer
    };
    grid.onpointermove = e => {
      const to = this.#drag ? under(e) : -1;
      [...grid.children].forEach((b, i) => b.classList.toggle("target", i === to && to !== this.#drag.from));
    };
    grid.onpointerup = e => {
      const from = this.#drag?.from, to = this.#drag ? under(e) : -1;
      this.#drag = null;
      if (to >= 0 && from !== undefined) this.#move(to - from, from);
    };
    grid.onpointercancel = () => { this.#drag = null; };
    grid.ondblclick = () => this.#fields.colour.showPicker?.();
  }
  #key(e) {
    if (isTyping(e) || e.composedPath().some(n => n.localName === "dialog")) return;
    const key = e.key.toLowerCase(), isInGrid = this.#grid.contains(e.composedPath()[0]), rows = getComputedStyle(this.#grid).gridTemplateColumns.split(" ").length, by = { arrowleft: -1, arrowright: 1, arrowup: -rows, arrowdown: rows }[key];
    if (e.ctrlKey || e.metaKey) {
      const action = { z: () => e.shiftKey ? this.redo() : this.undo(), y: () => this.redo(), d: () => this.#fields.copy.click() }[key];
      if (!action) return;
      action();
    } else if (key === "delete" || key === "backspace") this.#remove();
    else if (by && isInGrid) {
      if (e.altKey) this.#move(by);
      else {
        const to = this.#at + by;
        if (to >= 0 && to < this.#p.colours.length) this.#at = to;
        this.#show();
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  async flush() { }
  hide() { }
  destroy() { }
}

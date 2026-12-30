// What the stage shows: the screen, the registers and the memory.
import { COLOURS } from "./assemble.js";
import { CELLS, DEVICES, PORTS, SCREEN, SIDE, commandOf, signed } from "./machine.js";
import { views } from "./texts.js";

const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};
/** In the order of COLOURS. */
const PAINT = ["#000000", "#ffffff", "#e5383b", "#2a9d4a", "#2f5fe0", "#ffd60a", "#25c4d9", "#d63ad6", "#ff8c1a", "#8b5a2b", "#ff9ec4", "#8d949b", "#7b3fc4", "#a4e635", "#9bd4ff", "#1b2a63"];
const RGB = PAINT.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
const PIXELS = 512, ROW = 24;
/** Commands per second; the last one is as fast as this computer is supposed to be. */
export const SPEEDS = [1, 2, 5, 20, 100, 1000, 20000, 1000000];

/** The screen alone. */
export class Screen {
  canvas = make("canvas", { width: PIXELS, height: PIXELS, tabIndex: 0 });
  #small = make("canvas", { width: SIDE, height: SIDE }); #image; #seen = null;

  constructor() {
    this.#image = this.#small.getContext("2d").createImageData(SIDE, SIDE);
    this.draw(new Uint16Array(CELLS));
  }
  draw(memory) {
    const now = memory.subarray(SCREEN, DEVICES);
    if (this.#seen?.every((v, i) => v === now[i])) return;
    this.#seen = now.slice();
    const { data } = this.#image;
    now.forEach((value, i) => {
      const [r, g, b] = RGB[value & 15];
      data[i * 4] = r;
      data[i * 4 + 1] = g;
      data[i * 4 + 2] = b;
      data[i * 4 + 3] = 255;
    });
    this.#small.getContext("2d").putImageData(this.#image, 0, 0);
    const c = this.canvas.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.drawImage(this.#small, 0, 0, PIXELS, PIXELS);
  }
}

const style = `
.asm-view { flex: 1; min-height: 0; overflow: auto; width: 100%; align-self: stretch; box-sizing: border-box; display: flex; flex-direction: column; container: asm / inline-size; background: var(--canvas, var(--panel, #ebebeb)); color: var(--text, #222); font: 14px/1.4 var(--font, system-ui, sans-serif); text-align: left; outline: none; }
.asm-view .top { flex: none; display: flex; gap: 14px; padding: 12px; align-items: flex-start; }
#stage#stage .asm-view canvas { flex: none; margin: 0; width: min(320px, 52cqw); max-width: none; height: auto; aspect-ratio: 1; image-rendering: pixelated; }
.asm-view .registers { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.asm-view dl { margin: 0; display: grid; gap: 6px; }
.asm-view dl > div { padding: 5px 9px; border: 1px solid var(--line, #ddd); border-radius: 6px; background: var(--background, #fff); }
.asm-view dt { color: var(--soft, #555); font-size: 12px; }
.asm-view dd { margin: 0; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 10px; font: 14px/1.4 var(--code-font, monospace); font-variant-numeric: tabular-nums; }
.asm-view dd b { font-size: 16px; }
.asm-view dd span { color: var(--soft, #555); }
.asm-view .phases { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0; }
.asm-view .phases span { padding: 2px 8px; border-radius: 99px; border: 1px solid var(--line, #ddd); font-size: 12.5px; }
.asm-view .phases .now { background: var(--accent, #007864); border-color: var(--accent, #007864); color: var(--on-accent, #fff); }
.asm-view button { all: unset; box-sizing: border-box; cursor: pointer; padding: 3px 11px; border: 1px solid var(--line, #ddd); border-radius: 6px; background: var(--background, #fff); }
.asm-view button:hover { background: var(--hover, #eee); }
.asm-view :is(button, input, select):focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: 1px; }
.asm-view [hidden] { display: none; }
.asm-view label { display: flex; align-items: center; gap: 8px; }
.asm-view .speed { flex-wrap: wrap; }
.asm-view .speed input { flex: 1; min-width: 70px; width: 70px; margin: 0; padding: 0; accent-color: var(--accent, #007864); }
.asm-view .speed output { flex-basis: 100%; color: var(--soft, #555); font-size: 12.5px; }
.asm-view .memory { flex: 1; min-height: 170px; display: flex; flex-direction: column; border-top: 1px solid var(--line, #ddd); background: var(--background, #fff); }
.asm-view .bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; padding: 5px 12px; background: var(--panel, #f5f5f5); border-bottom: 1px solid var(--line, #ddd); }
.asm-view .bar output { flex: 1; color: var(--soft, #555); font-size: 13px; }
.asm-view select { font: inherit; color: inherit; background: var(--background, #fff); border: 1px solid var(--line, #ddd); border-radius: 6px; padding: 2px 6px; }
.asm-view .row { display: grid; grid-template-columns: 1.4em 5ch minmax(5ch, 1fr) 17ch 7ch minmax(11ch, 1fr); gap: 0 10px; align-items: center; box-sizing: border-box; height: ${ROW}px; padding: 0 12px; font: 13px/${ROW}px var(--code-font, monospace); font-variant-numeric: tabular-nums; white-space: pre; }
.asm-view .row > * { overflow: hidden; text-overflow: ellipsis; }
.asm-view .row > :is(:nth-child(2), :nth-child(5)) { text-align: right; }
.asm-view .head > * { font: 600 12px/${ROW}px var(--font, system-ui, sans-serif); }
.asm-view .head { flex: none; color: var(--soft, #555); border-bottom: 1px solid var(--line, #ddd); overflow-y: scroll; scrollbar-gutter: stable; scrollbar-color: transparent transparent; }
.asm-view .cells { flex: 1; min-height: 0; overflow-y: scroll; scrollbar-gutter: stable; position: relative; }
.asm-view .cells .row { position: absolute; inset: 0 0 auto; }
.asm-view .cells .name { color: var(--type, #0b7285); }
.asm-view .cells .bits, .asm-view .cells .other { color: var(--soft, #555); }
.asm-view .cells .now { background: color-mix(in srgb, #ffd60a 38%, transparent); }
.asm-view .cells .touched { box-shadow: inset 4px 0 var(--accent, #007864); }
.asm-view .cells .written { box-shadow: inset 4px 0 var(--error, #b91c1c); font-weight: 700; }
.asm-view .cells i { display: inline-block; width: 1.1em; height: 1.1em; margin-right: 8px; vertical-align: -2px; border: 1px solid var(--line, #ddd); }
@container asm (max-width: 520px) {
  .asm-view .top { padding: 8px; gap: 8px; }
  .asm-view dl > div { padding: 3px 7px; }
  .asm-view dd .command { display: none; }
  .asm-view .row { grid-template-columns: 1.2em 5ch minmax(4ch, 1fr) 7ch minmax(10ch, 1fr); padding: 0 6px; gap: 0 7px; }
  .asm-view .row .bits { display: none; }
}
:host([layout="page"]) .asm-view .memory { min-height: 0; border-top: 0; }
:host(:not([layout="page"])) .asm-view .memory { height: 260px; flex: none; }
:host([layout="player"]) .asm-view :is(.registers, .memory) { display: none; }
:host([layout="player"]) .asm-view .top { padding: 0; justify-content: center; }
:host([layout="player"]) #stage#stage .asm-view canvas { width: min(100%, var(--codebude-stage-height, 65vh)); }
#stage:fullscreen .asm-view :is(.registers, .memory), :host([data-full-stage]) #stage .asm-view :is(.registers, .memory) { display: none; }
#stage:fullscreen .asm-view, :host([data-full-stage]) #stage .asm-view { grid-area: 1 / 1; width: 100cqw; height: 100cqh; background: #000; justify-content: center; container-type: normal; }
#stage:fullscreen .asm-view .top, :host([data-full-stage]) #stage .asm-view .top { padding: 0; justify-content: center; }
#stage:fullscreen .asm-view canvas, :host([data-full-stage]) #stage .asm-view canvas { width: min(100cqw, 100cqh) !important; }
`;

const bitsOf = value => {
  const b = value.toString(2).padStart(16, "0");
  return b.slice(0, 4) + " " + b.slice(4);
};
const PORT_NAMES = Object.fromEntries(Object.entries(PORTS).map(([name, address]) => [address, name]));

export class View {
  element; speed = SPEEDS.at(-1); onPhase = null; onKey = null;
  #screen = new Screen(); #isGerman; #language = null; #registers = {}; #phases = []; #phase; #output; #slider; #say; #cells; #rows = []; #head; #select; #labels = {}; #machine = null; #names = new Map(); #length = 0; #isPaused = false; #shown = -1; #drawing = 0; #memory; #panel = null; #height = 0;

  constructor(isGerman) {
    this.#isGerman = isGerman;
    const register = id => {
      const value = make("b"), more = make("span", { className: id === "instruction" ? "command" : "" });
      this.#registers[id] = [value, more];
      return make("div", {}, this.#labels[id] = make("dt"), make("dd", {}, value, more));
    };
    this.#phases = [0, 1, 2].map(() => make("span"));
    this.#phase = make("button", { type: "button", hidden: true, onclick: () => this.onPhase?.() });
    this.#slider = make("input", { type: "range", min: 0, max: SPEEDS.length - 1, step: 1, value: SPEEDS.length - 1 });
    this.#slider.oninput = () => {
      this.speed = SPEEDS[this.#slider.value];
      this.#tellSpeed();
    };
    this.#output = make("output");
    this.#select = make("select", { onchange: () => this.#reveal({ program: 0, screen: SCREEN, devices: DEVICES, stack: Math.min(this.#machine?.stack ?? CELLS, CELLS - 1) }[this.#select.value], true) });
    this.#say = make("output");
    this.#head = make("div", { className: "row head" });
    this.#cells = make("div", { className: "cells", tabIndex: 0, onscroll: () => this.#drawCells() }, make("div", { style: `height: ${CELLS * ROW}px` }));
    this.element = make("div", { className: "asm-view", tabIndex: -1 }, make("style", { textContent: style }),
      make("div", { className: "top" }, this.#screen.canvas, make("div", { className: "registers" },
        make("dl", {}, ...["accumulator", "counter", "instruction"].map(register)),
        make("p", { className: "phases" }, ...this.#phases, this.#phase),
        make("label", { className: "speed" }, this.#labels.speed = make("span"), this.#slider, this.#output))),
      this.#memory = make("div", { className: "memory" }, make("div", { className: "bar" }, this.#labels.memory = make("b"), this.#say, make("label", {}, this.#labels.jump = make("span"), this.#select)), this.#head, this.#cells));
    // the keys of a game go to the screen
    this.element.focus = options => this.#screen.canvas.focus({ preventScroll: true, ...options });
    for (const type of ["keydown", "keyup"]) this.element.addEventListener(type, e => { if (e.target === this.element || e.target === this.#screen.canvas) this.onKey?.(e); });
    this.#screen.canvas.addEventListener("blur", () => this.onKey?.(null));
    this.#screen.canvas.addEventListener("pointerdown", () => this.#screen.canvas.focus({ preventScroll: true }));
    new ResizeObserver(() => {
      // while it is hidden, it cannot scroll
      if (!this.#height && this.#cells.clientHeight && this.#machine) this.#reveal(this.#here);
      this.#height = this.#cells.clientHeight;
      this.#drawCells();
    }).observe(this.#cells);
  }

  /** The memory in a place of its own, and no longer below the screen. */
  memoryPanel() { return this.#panel ??= make("div", { className: "asm-view" }, make("style", { textContent: style }), this.#memory); }

  get #T() { return views[this.#isGerman() ? "de" : "en"]; }
  #tellSpeed() {
    this.#output.textContent = this.#slider.ariaValueText = this.speed === SPEEDS.at(-1) ? this.#T.full : this.#T.perSecond(this.speed);
  }
  #label() {
    if (this.#language === this.#isGerman()) return;
    this.#language = this.#isGerman();
    const T = this.#T;
    for (const [id, node] of Object.entries(this.#labels)) node.textContent = T[id];
    this.#phases.forEach((p, i) => { p.textContent = T.phases[i]; });
    this.#phase.textContent = T.onePhase;
    this.#screen.canvas.ariaLabel = T.screen;
    this.#cells.ariaLabel = T.memory;
    this.#select.replaceChildren(...Object.entries(T.parts).map(([value, textContent]) => make("option", { value, textContent })));
    this.#head.replaceChildren(...["", T.cell, T.name, T.bits, T.number, T.command].map((textContent, i) => make("span", { textContent, className: i === 3 ? "bits" : "" })));
    this.#tellSpeed();
  }

  /** Another program is in the memory. */
  use(machine, { names, cells }) {
    this.#machine = machine;
    this.#names = new Map();
    for (const [name, { address }] of names) this.#names.set(address, [...this.#names.get(address) ?? [], name]);
    this.#length = cells.length;
    this.#shown = -1;
    this.draw(false);
    this.#reveal(0);
  }

  /** `isPaused`: somebody looks at every step. */
  draw(isPaused = this.#isPaused) {
    const m = this.#machine;
    this.#label();
    if (!m) return;
    this.#isPaused = isPaused;
    this.#screen.draw(m.memory);
    const write = (id, value, more) => {
      this.#registers[id][0].textContent = value;
      this.#registers[id][1].textContent = more;
    };
    write("accumulator", signed(m.accumulator), bitsOf(m.accumulator).replace(" ", ""));
    write("counter", m.counter, "");
    write("instruction", bitsOf(m.instruction), commandOf(m.instruction));
    const isSlow = this.speed <= 20 || isPaused;
    this.#phases.forEach((p, i) => p.classList.toggle("now", isSlow && !m.isOver && i === m.phase));
    this.#phase.hidden = !isPaused;
    this.#say.textContent = isSlow && m.touched ? this.#T[m.touched.isWritten ? "writes" : "reads"](m.touched.address) : "";
    if (isSlow && !m.isOver && this.#shown !== this.#here) this.#reveal(this.#shown = this.#here);
    this.#drawCells();
  }
  /** The cell of the command that is being worked on. */
  get #here() { return this.#machine.phase ? this.#machine.at : this.#machine.counter; }

  /** Scrolls to a cell, if it cannot be seen. */
  #reveal(address, isFirst = false) {
    const box = this.#cells, top = address * ROW;
    if (isFirst || top < box.scrollTop) box.scrollTop = top;
    else if (top + 2 * ROW > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }

  /** Only the rows that can be seen exist. */
  #drawCells() {
    if (this.#drawing) return;
    this.#drawing = requestAnimationFrame(() => {
      this.#drawing = 0;
      const m = this.#machine, box = this.#cells;
      if (!m || !box.clientHeight) return;
      const first = Math.floor(box.scrollTop / ROW), count = Math.min(CELLS - first, Math.ceil(box.clientHeight / ROW) + 1);
      while (this.#rows.length < count) {
        const row = make("div", { className: "row" }, ...["mark", "at", "name", "bits", "number", "other"].map(className => make("span", { className })));
        this.#rows.push(row);
        box.append(row);
      }
      this.#rows.forEach((row, i) => {
        row.hidden = i >= count;
        if (row.hidden) return;
        const address = first + i, value = m.memory[address], isPixel = address >= SCREEN && address < DEVICES, [mark, at, name, bits, number, other] = row.children;
        const isNext = !m.isOver && address === m.counter, touched = m.touched?.address === address && (this.#isPaused || this.speed <= 20 || m.isOver);
        row.style.top = address * ROW + "px";
        row.className = `row${!m.isOver && address === this.#here ? " now" : ""}${touched ? m.touched.isWritten ? " written" : " touched" : ""}`;
        const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
        write(mark, isNext ? "▶" : "");
        mark.title = isNext ? this.#T.next : "";
        write(at, String(address));
        write(name, this.#names.get(address)?.join(", ") ?? PORT_NAMES[address] ?? (isPixel ? `${(address - SCREEN) % SIDE}, ${Math.floor((address - SCREEN) / SIDE)}` : ""));
        write(bits, bitsOf(value));
        write(number, String(signed(value)));
        if (isPixel) {
          if (other.firstChild?.nodeName !== "I") other.replaceChildren(make("i"), "");
          other.firstChild.style.background = PAINT[value & 15];
          write(other.lastChild, COLOURS[value & 15]);
        } else write(other, address < this.#length ? commandOf(value) : "");
      });
    });
  }
}

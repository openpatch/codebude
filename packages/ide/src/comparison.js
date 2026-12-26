// A drawing beside its template: the template before the start, how close the program has come afterwards.
import { compareImages, extractPalette, isSolved, normalize } from "./compare.js";

const make = (name, props = {}, ...children) => {
  const e = Object.assign(document.createElement(name), props);
  e.append(...children);
  return e;
};
const pixels = canvas => canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);

export class Comparison {
  view = make("div", { className: "compare-view" });
  #T; #pass; #draw; #centered; #onChange; #hasColours; #target = null; #own = null; #result = null; #mode = "target"; #failed = false; #line = 50; #isRed = false; #turn = 0; #ready = null;

  /** `draw()`: the template as { canvas, width, height }, or null; `centered`: whether drawings begin in the middle; `hasColours`: whether the colours in the template are those in the code; `onChange()`: something else is to be seen, or the score is another. */
  constructor({ words, pass = 95, draw, centered = false, hasColours = true, onChange }) {
    this.#T = words;
    this.#pass = Math.min(100, Math.max(1, Number(pass) || 95));
    this.#draw = draw;
    this.#centered = centered;
    this.#onChange = onChange;
    this.#hasColours = hasColours;
    this.render();
  }
  /** Draws the template, once. */
  ready() {
    return this.#ready ??= (async () => {
      try {
        const found = await this.#draw();
        if (found) this.#target = { ...found, canvas: normalize(found.canvas, found.width, found.height, Math.round(found.width), Math.round(found.height)) };
      } catch (e) { console.warn("Codebude: no template", e); }
      this.#failed = !this.#target;
      if (this.#failed) this.#mode = "yours";
      this.render();
    })();
  }
  /** What `draw` has answered, for drawing from the same place. */
  get target() { return this.#target; }
  get result() { return this.#result && { score: this.#result.score, pass: this.#pass, isSolved: this.#result.isSolved, parts: this.#result.parts }; }
  /** "target": the template; "yours": the stage; "both": one over the other. */
  get mode() { return this.#mode; }
  set mode(mode) {
    if (this.#mode === mode) return;
    this.#mode = mode;
    this.render();
  }
  /** The program begins: its own picture is to be seen. */
  start() {
    this.#turn++;
    this.#result = this.#own = null;
    this.#mode = "yours";
    this.render();
  }
  /** `take()`: the picture of the program, { canvas, width, height } or null. Resolves to the result; null if something newer came in between. */
  async score(take) {
    const mine = ++this.#turn;
    await this.ready();
    if (!this.#target) return null;
    const found = await take(), { canvas } = this.#target;
    if (mine !== this.#turn) return null;
    this.#own = normalize(found?.canvas ?? make("canvas", { width: 1, height: 1 }), found?.width ?? 1, found?.height ?? 1, canvas.width, canvas.height, { centered: this.#centered });
    const r = compareImages(pixels(canvas), pixels(this.#own));
    // not rounded up: 94.96 is not 95
    this.#result = { ...r, score: Math.floor(r.score * 10) / 10, isSolved: !!found && isSolved(r.score, r.parts, this.#pass) };
    this.render();
    return this.result;
  }

  /** Whether there is something to see in this mode. */
  has(mode) { return mode === "yours" || !!this.#target && (mode === "target" || !!this.#result); }
  /** Writes how close it is into the bar above. */
  label(score) {
    const T = this.#T().compare, r = this.#result, more = text => make("span", { className: "more", textContent: text }), percent = r && T.percent(r.score);
    score.className = r ? r.isSolved ? "solved" : "open" : "";
    score.style.setProperty("--score", `${r?.score ?? 0}%`);
    score.style.setProperty("--pass", `${this.#pass}%`);
    score.replaceChildren(...this.#failed ? [T.failed] : !r ? [T.goal(this.#pass)] : r.isSolved ? ["✓ ", more(T.solved), percent] : [percent, more(T.of(this.#pass))]);
    score.title = r ? T.like(r.score, this.#pass) : "";
  }

  render() {
    const T = this.#T().compare;
    this.#onChange();
    if (this.#mode === "yours") return this.view.replaceChildren();
    if (!this.#target) return this.view.replaceChildren(make("p", { className: "soft", textContent: T.drawing }));
    const { canvas } = this.#target, box = make("div", { className: "pictures" }), layer = (from, name) => {
      const copy = make("canvas", { width: canvas.width, height: canvas.height, className: name });
      from instanceof ImageData ? copy.getContext("2d").putImageData(from, 0, 0) : copy.getContext("2d").drawImage(from, 0, 0);
      return copy;
    }, show = (...about) => this.view.replaceChildren(make("div", { className: "place" }, box), ...about.length ? [make("div", { className: "legend" }, ...about)] : []);
    box.style.setProperty("--wide", canvas.width);
    box.style.setProperty("--high", canvas.height);
    if (this.#mode === "both") {
      const { parts, diff } = this.#result, red = make("input", { type: "checkbox", checked: this.#isRed });
      red.onchange = () => {
        this.#isRed = red.checked;
        this.render();
        this.view.querySelector("input[type=checkbox]").focus();
      };
      if (this.#isRed) box.append(layer(new ImageData(diff, canvas.width, canvas.height), "differences"));
      else {
        const line = make("span", { className: "line", ariaHidden: "true" }), slider = make("input", { type: "range", min: 0, max: 100, step: "any", value: this.#line, ariaLabel: T.slider }), top = layer(canvas, "target"), move = () => {
          this.#line = slider.valueAsNumber;
          top.style.clipPath = `inset(0 0 0 ${this.#line}%)`;
          line.style.left = `${this.#line}%`;
        };
        slider.oninput = move;
        box.append(layer(this.#own, "own"), top, line, slider, make("span", { className: "side", textContent: T.yours }), make("span", { className: "side", textContent: T.target }));
        move();
      }
      return show(make("label", {}, red, T.red), make("span", { className: "soft", textContent: ["colour", "outline", "area"].map(p => T[p](Math.floor(parts[p]))).join(" · ") }));
    }
    const top = layer(canvas, "target");
    top.setAttribute("role", "img");
    top.setAttribute("aria-label", T.target);
    box.append(top);
    if (!this.#hasColours) return show();
    show(make("span", { textContent: T.colours }), ...extractPalette(pixels(canvas)).map(({ color }) => {
      const chip = make("i"), name = make("code", { textContent: color });
      chip.style.background = color;
      return make("button", { type: "button", title: T.copy(color), onclick: () => navigator.clipboard?.writeText(color).then(() => {
        name.textContent = T.copied;
        setTimeout(() => { name.textContent = color; }, 1200);
      }, () => { }) }, chip, name);
    }));
  }
}

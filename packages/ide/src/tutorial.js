// A tutorial beside the program: the file tutorial.md of a project, one step at a time on a card that can be moved and folded.
import { icon } from "./icons.js";

const make = (name, properties = {}, ...children) => {
  const e = Object.assign(document.createElement(name), properties);
  e.append(...children);
  return e;
};
/** With more steps than this, the dots would be too small to hit. */
const DOTS = 12;

/** The file with the tutorial, or undefined: tutorial.de.md or tutorial.en.md in that language, otherwise tutorial.md, otherwise the other language. */
export function tutorialIn(paths, language) {
  const found = paths.filter(p => /^tutorial(\.(de|en))?\.md$/i.test(p)), named = name => found.find(p => p.toLowerCase() === name);
  return named(`tutorial.${language}.md`) ?? named("tutorial.md") ?? found[0];
}

/**
 * { title, steps: [{ title, text }] }: every heading with ## begins a step. "# …" at the start is the title of all; what stands before the first ## is a step of its own.
 * Headings inside code between ``` do not count.
 */
export function readSteps(text) {
  const steps = [{ title: "", lines: [] }];
  let title = "", fence = null;
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line), step = steps.at(-1);
    if (fence) {
      if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = null;
    } else if (mark) fence = mark[1];
    else {
      const heading = /^ {0,3}(#{1,2})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line);
      if (heading?.[1] === "##") {
        steps.push({ title: heading[2], lines: [] });
        continue;
      }
      if (heading && !title && steps.length === 1 && !step.lines.some(l => l.trim())) {
        title = heading[2];
        continue;
      }
    }
    step.lines.push(line);
  }
  return { title, steps: steps.map(s => ({ title: s.title, text: s.lines.join("\n").trim() })).filter(s => s.title || s.text) };
}

export class Tutorial {
  #box; #again; #render; #onStep; #isHidden = false; #key = null; #steps = []; #title = ""; #at = 0; #isFolded = false; #texts = null;
  /** `again`: the button that is there while the card is hidden. `render(markdown)` gives an element; `onStep()` is told when the reader goes to another step, or hides the card. */
  constructor(box, again, { render, onStep }) {
    this.#box = box;
    this.#again = again;
    again.onclick = () => {
      this.#isFolded = false;
      this.#go(0);
      this.#box.querySelector(".ways .main")?.focus({ preventScroll: true });
    };
    this.#render = render;
    this.#onStep = onStep;
    // a card that grows, with another step or a picture that arrives, moves up instead of out of the page; only the reader's hand moves it out
    new ResizeObserver(() => box.style.setProperty("--inside", box.offsetHeight + "px")).observe(box);
  }
  /** From 1, or 0 while the card is hidden; it may be set before there is a tutorial. */
  get step() { return this.#isHidden ? 0 : this.#index + 1; }
  set step(n) {
    const at = Math.floor(Number(n));
    this.#isHidden = at === 0;
    this.#at = at > 0 ? at - 1 : 0;
    this.#draw();
  }
  get #index() { return Math.min(this.#at, Math.max(0, this.#steps.length - 1)); }
  get steps() { return this.#steps.map(s => s.title); }

  /** The text of the file, or null. `key`: with the same one, nothing is drawn again. */
  show(text, key, texts) {
    if (key === this.#key) return;
    this.#key = key;
    this.#texts = texts;
    const { title, steps } = text === null ? { title: "", steps: [] } : readSteps(text);
    this.#title = title;
    this.#steps = steps;
    this.#draw();
  }

  #go(at) {
    this.#at = at;
    this.#isHidden = false;
    this.#draw();
    this.#onStep();
  }
  /** When the reader is through. */
  #hide() {
    this.#isHidden = true;
    this.#at = 0;
    this.#draw();
    this.#again.focus({ preventScroll: true });
    this.#onStep();
  }
  #draw() {
    const T = this.#texts, all = this.#steps.length;
    this.#box.hidden = !all || this.#isHidden;
    this.#again.hidden = !all || !this.#isHidden;
    if (!all) return this.#box.replaceChildren();
    this.#again.lastElementChild.textContent = T.title;
    this.#again.title = this.#again.ariaLabel = T.again;
    if (this.#isHidden) return this.#box.replaceChildren();
    const at = this.#index, { title, text } = this.#steps[at], old = this.#box.getRootNode().activeElement, held = this.#box.contains(old) ? old.dataset.go : undefined;
    const button = (go, name, content, action, more = {}) => {
      const b = make("button", { type: "button", title: name, onclick: action, ...more }, ...content);
      b.ariaLabel = name;
      b.dataset.go = go;
      return b;
    };
    const fold = button("fold", this.#isFolded ? T.unfold : T.fold, [], () => {
      this.#isFolded = !this.#isFolded;
      this.#draw();
    }, { className: "tool", innerHTML: icon("fold") });
    fold.ariaExpanded = String(!this.#isFolded);
    const head = make("div", { className: "bar" }, make("b", { textContent: this.#title || T.title }), make("span", { className: "count", textContent: `${at + 1} / ${all}` }), fold);
    this.#movedBy(head);
    this.#box.ariaLabel = this.#title || T.title;
    this.#box.classList.toggle("folded", this.#isFolded);
    if (this.#isFolded) this.#box.replaceChildren(head);
    else {
      const body = make("div", { className: "step", tabIndex: 0 }, ...title ? [make("h2", { textContent: title })] : [], this.#render(text));
      const dots = make("span", { className: "dots" }, ...all > DOTS || all < 2 ? [] : this.#steps.map((s, i) => {
        const dot = button("dot" + i, T.step(i + 1, s.title), [], () => this.#go(i));
        if (i === at) dot.ariaCurrent = "step";
        return dot;
      }));
      const ways = make("div", { className: "ways" }, ...all > 1 ? [button("back", T.back, [T.back], () => this.#go(at - 1), { disabled: at === 0 })] : [], dots, at < all - 1 ? button("next", T.next, [T.next], () => this.#go(at + 1), { className: "main" })
        // it stands where "Next" was: the second click of a double click does not count
        : button("hide", T.hide, [T.hide], e => { if (e.detail < 2) this.#hide(); }, { className: "main" }));
      this.#box.replaceChildren(head, body, ways);
    }
    // the keyboard stays where it was; at an end, on the way that is left
    if (held) (this.#box.querySelector(`[data-go="${held}"]:not(:disabled)`) ?? this.#box.querySelector(".ways button:not(:disabled)"))?.focus({ preventScroll: true });
  }
  /** By its bar, where the card floats; CSS keeps it inside when the window gets smaller. */
  #movedBy(head) {
    head.onpointerdown = e => {
      if (e.button || e.target.closest("button") || getComputedStyle(this.#box).position !== "absolute") return;
      const card = this.#box.getBoundingClientRect(), frame = this.#box.offsetParent.getBoundingClientRect(), dx = e.clientX - card.left, dy = e.clientY - card.top;
      e.preventDefault();
      head.setPointerCapture(e.pointerId);
      head.onpointermove = m => {
        this.#box.style.setProperty("--x", Math.max(0, m.clientX - frame.left - dx) + "px");
        this.#box.style.setProperty("--y", Math.max(0, m.clientY - frame.top - dy) + "px");
        this.#box.style.setProperty("--inside", "80px");
        this.#box.classList.add("moved");
      };
      head.onpointerup = head.onpointercancel = () => { head.onpointermove = null; };
    };
  }
}

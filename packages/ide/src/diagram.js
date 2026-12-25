// Draws a class or an object diagram as SVG. Boxes can be moved; the lines find their way around them.
import { place, route } from "./diagram-layout.js";

const PAD = 9, LINE = 18, SVG = "http://www.w3.org/2000/svg", LONGEST = 46;

const element = (name, attributes = {}, text) => {
  const e = document.createElementNS(SVG, name);
  for (const a in attributes) e.setAttribute(a, attributes[a]);
  if (text !== undefined) e.textContent = text;
  return e;
};
const ruler = document.createElement("canvas").getContext("2d");
const measure = (text, bold) => {
  ruler.font = `${bold ? "bold " : ""}13px system-ui, sans-serif`;
  return ruler.measureText(text).width;
};
const shorten = text => text.length > LONGEST ? text.slice(0, LONGEST - 1) + "…" : text;

export class Diagram {
  #parent; #svg = element("svg", { class: "diagram", tabindex: "-1" }); #world = element("g");
  #boxes = []; #links = []; #zoom = 1; #dragging = false; #held = false; #late = null; #clicked = null; #widths = new Map(); #key = ""; #wrap = false; #options; #margin = [0, 0]; #corner = [0, 0];
  /** Boxes that were moved by hand: id to { x, y }. */
  pinned = new Map();

  /** `onOpen(id)`: a box was double-clicked; `onMove()`: boxes were moved. */
  constructor(parent, options) {
    this.#parent = parent;
    this.#options = options;
    this.#svg.append(this.#world);
    parent.append(this.#svg);
    parent.addEventListener("wheel", e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      this.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e);
    }, { passive: false });
    // the empty space is a handle for the whole drawing; a finger scrolls it anyway
    parent.addEventListener("pointerdown", e => {
      const isEmpty = !e.target.closest?.(".box");
      if (e.pointerType === "touch" || !(e.button === 1 || e.button === 0 && isEmpty)) return;
      e.preventDefault();
      parent.focus({ preventScroll: true });
      const from = [e.clientX + parent.scrollLeft, e.clientY + parent.scrollTop];
      parent.setPointerCapture(e.pointerId);
      parent.classList.add("moving");
      const move = m => {
        parent.scrollLeft = from[0] - m.clientX;
        parent.scrollTop = from[1] - m.clientY;
      };
      const end = () => {
        parent.classList.remove("moving");
        parent.removeEventListener("pointermove", move);
        for (const type of ["pointerup", "pointercancel"]) parent.removeEventListener(type, end);
      };
      parent.addEventListener("pointermove", move);
      for (const type of ["pointerup", "pointercancel"]) parent.addEventListener(type, end);
    });
    parent.addEventListener("keydown", e => {
      const step = e.target === parent && { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] }[e.key];
      if (!step) return;
      parent.scrollBy(...step);
      e.preventDefault();
    });
    new ResizeObserver(() => this.#boxes.length && this.#resize()).observe(parent);
  }

  /**
   * `boxes`: [{ id, title, abstract, underlined, faded, stereotype, sections: [[{ text, underlined, italic }]] }];
   * `links`: [{ from, to, label, inherits, dashed }]. With `wrap`, rows end at the visible width.
   */
  show(boxes, links, { wrap = false } = {}) {
    if (this.#held) {
      this.#late = [boxes, links, { wrap }];
      return;
    }
    this.#late = null;
    this.#wrap = wrap;
    const ids = new Set(boxes.map(b => b.id));
    this.#links = links.filter(l => ids.has(l.from) && ids.has(l.to));
    this.#boxes = boxes.map(b => {
      const lines = b.sections.flat();
      let w = Math.max(90, measure(b.title, true), measure(b.stereotype ?? "", false), ...lines.map(l => measure(shorten(l.text), false))) + 2 * PAD;
      if (wrap) {
        // values change all the time: a box only grows, in steps, so that the diagram does not tremble
        w = Math.max(this.#widths.get(b.id) ?? 0, Math.ceil(w / 24) * 24);
        this.#widths.set(b.id, w);
      }
      const head = PAD * 2 + LINE + (b.stereotype ? LINE - 3 : 0);
      return { ...b, w: Math.ceil(w), head, h: head + b.sections.reduce((sum, s) => sum + (s.length ? s.length * LINE + PAD : PAD), 0) };
    });
    for (const id of this.#widths.keys()) if (!ids.has(id)) this.#widths.delete(id);
    this.arrange();
  }

  /** Computes places and lines, if anything changed that matters for them, and draws. */
  arrange() {
    const wrap = this.#wrap ? Math.max(260, this.#parent.clientWidth / this.#zoom - 24) : 0;
    const key = JSON.stringify([wrap, [...this.pinned], this.#boxes.map(b => [b.id, b.w, b.h]), this.#links.map(l => [l.from, l.to, l.label, l.inherits])]);
    if (key !== this.#key) {
      this.#key = key;
      place(this.#boxes, this.#links, { wrap, pinned: this.pinned });
      this.#route();
      this.#places = new Map(this.#boxes.map(b => [b.id, [b.x, b.y]]));
    } else for (const b of this.#boxes) [b.x, b.y] = this.#places.get(b.id);
    this.#draw();
  }
  #places = new Map(); #routes = [];

  #route() { this.#routes = route(this.#boxes, this.#links, this.#wrap ? 60 : 400); }

  /** A diagram that is too wide starts smaller, but readable; `isAll`: as small as it needs. */
  fit(isAll = false) {
    const [, , width, height] = this.#size(), { clientWidth: w, clientHeight: h } = this.#parent;
    this.#zoom = this.#wrap ? 1 : Math.min(1, isAll ? Math.max(0.3, Math.min(w / width, h / height)) : Math.max(0.6, w / width));
    this.#resize();
    [this.#parent.scrollLeft, this.#parent.scrollTop] = this.#margin;
  }

  /** `at`: the point of the window that stays where it is, otherwise the middle. */
  zoom(factor, at = null) {
    const parent = this.#parent, box = parent.getBoundingClientRect(), before = this.#zoom, x = at ? at.clientX - box.left : box.width / 2, y = at ? at.clientY - box.top : box.height / 2, inside = [(parent.scrollLeft + x - this.#margin[0]) / before, (parent.scrollTop + y - this.#margin[1]) / before];
    this.#zoom = Math.min(3, Math.max(0.3, before * factor));
    queueMicrotask(() => {
      parent.scrollLeft = inside[0] * this.#zoom + this.#margin[0] - x;
      parent.scrollTop = inside[1] * this.#zoom + this.#margin[1] - y;
    });
    if (this.#wrap) this.arrange();
    else this.#resize();
  }

  /** Scrolls to a box and selects it. */
  reveal(id) {
    const g = [...this.#world.children].find(e => e.dataset.id === id);
    g?.scrollIntoView({ block: "center", inline: "center" });
    g?.focus({ preventScroll: true });
    g?.classList.add("chosen");
  }

  /** Forgets where boxes were moved to. */
  reset() {
    this.pinned = new Map();
    this.#widths.clear();
    this.arrange();
  }

  #size() {
    const xs = [...this.#boxes.map(b => b.x + b.w), ...this.#routes.flat().map(p => p[0] + 20), ...this.#links.filter(l => l.from === l.to).map(l => this.#boxes.find(b => b.id === l.from)).map(b => b.x + b.w + 130)], ys = [...this.#boxes.map(b => b.y + b.h), ...this.#routes.flat().map(p => p[1])];
    const left = Math.min(0, ...this.#boxes.map(b => b.x - 20), ...this.#routes.flat().map(p => p[0] - 20)), top = Math.min(0, ...this.#boxes.map(b => b.y - 20), ...this.#routes.flat().map(p => p[1] - 20));
    return [left, top, Math.max(100, ...xs) + 20 - left, Math.max(60, ...ys) + 20 - top];
  }

  #resize() {
    const [x, y, w, h] = this.#size();
    this.#svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
    this.#svg.setAttribute("width", w * this.#zoom);
    this.#svg.setAttribute("height", h * this.#zoom);
    // room on all sides, so that it can be moved wherever one wants it
    const parent = this.#parent, [mx, my] = this.#margin, margin = [parent.clientWidth, parent.clientHeight].map(n => Math.max(0, Math.round(n - 60)));
    if (!parent.clientWidth) return;
    const shift = [margin[0] - mx + (this.#corner[0] - x) * this.#zoom, margin[1] - my + (this.#corner[1] - y) * this.#zoom], left = parent.scrollLeft, top = parent.scrollTop;
    this.#svg.style.margin = `${margin[1]}px ${margin[0]}px`;
    this.#margin = margin;
    this.#corner = [x, y];
    if (shift[0]) parent.scrollLeft = left + shift[0];
    if (shift[1]) parent.scrollTop = top + shift[1];
  }

  /** Makes room for a box while it is dragged. The drawing gets smaller again when it is dropped, so that nothing jumps. */
  #grow(b) {
    const { x, y, width, height } = this.#svg.viewBox.baseVal, w = Math.max(width, b.x + b.w + 20 - x), h = Math.max(height, b.y + b.h + 20 - y);
    if (w === width && h === height) return;
    this.#svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
    this.#svg.setAttribute("width", w * this.#zoom);
    this.#svg.setAttribute("height", h * this.#zoom);
  }

  #draw() {
    const focused = this.#svg.getRootNode().activeElement?.dataset?.id;
    this.#world.replaceChildren(...this.#links.map((l, i) => this.#line(l, this.#routes[i])), ...this.#boxes.map(b => this.#box(b)));
    if (focused) [...this.#world.children].find(e => e.dataset.id === focused)?.focus();
    this.#resize();
  }

  #line(link, points) {
    const g = element("g", { class: "link" }), [x, y] = points.at(-1), before = points.at(-2), angle = Math.atan2(y - before[1], x - before[0]) * 180 / Math.PI;
    const last = link.inherits ? [x - 11 * Math.cos(angle * Math.PI / 180), y - 11 * Math.sin(angle * Math.PI / 180)] : [x, y];
    g.append(element("polyline", { points: [...points.slice(0, -1), last].map(p => p.join(",")).join(" "), ...link.dashed ? { "stroke-dasharray": "6 4" } : {} }));
    g.append(element("path", { d: link.inherits ? "M0,0 L-12,-7 L-12,7 Z" : "M-10,-5 L0,0 L-10,5", transform: `translate(${x} ${y}) rotate(${angle})`, class: link.inherits ? "triangle" : "arrow" }));
    if (link.label && link.from === link.to) g.append(element("text", { x: points[1][0] + 5, y: (points[1][1] + points[2][1]) / 2 + 4 }, shorten(link.label)));
    else if (link.label) {
      // on the longest horizontal part, or beside the longest vertical one
      let best = null;
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]], flat = Math.abs(a[1] - b[1]) < 1, size = Math.hypot(a[0] - b[0], a[1] - b[1]) * (flat ? 1.5 : 1);
        if (!best || size > best.size) best = { a, b, flat, size };
      }
      const { a, b, flat } = best, middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      g.append(element("text", flat ? { x: middle[0], y: middle[1] - 5, "text-anchor": "middle" } : { x: middle[0] + 6, y: middle[1] + 4 }, shorten(link.label)));
    }
    return g;
  }

  #box(b) {
    const g = element("g", { class: "box" + (b.faded ? " faded" : "") + (b.underlined ? " object" : ""), transform: `translate(${b.x} ${b.y})`, tabindex: "0", role: "group", "aria-label": b.title, "data-id": b.id });
    g.append(element("rect", { width: b.w, height: b.h, rx: b.underlined ? 8 : 2 }));
    let y = PAD + 13;
    if (b.stereotype) {
      g.append(element("text", { x: b.w / 2, y, "text-anchor": "middle", class: "stereotype" }, `«${b.stereotype}»`));
      y += LINE - 3;
    }
    g.append(element("text", { x: b.w / 2, y, "text-anchor": "middle", class: "title" + (b.abstract ? " italic" : "") + (b.underlined ? " underlined" : "") }, b.title));
    y = b.head;
    for (const section of b.sections) {
      g.append(element("line", { x1: 0, x2: b.w, y1: y, y2: y }));
      section.forEach((l, i) => {
        const text = element("text", { x: PAD, y: y + PAD / 2 + 13 + i * LINE, class: (l.italic ? "italic " : "") + (l.underlined ? "underlined" : "") }, shorten(l.text));
        if (l.text.length > LONGEST) text.append(element("title", {}, l.text));
        g.append(text);
      });
      y += section.length ? section.length * LINE + PAD : PAD;
    }
    g.addEventListener("keydown", e => {
      const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
      if (e.key === "Enter") this.#options.onOpen(b.id);
      else if (step) {
        b.x += step[0];
        b.y += step[1];
        this.#moved();
      } else return;
      e.preventDefault();
    });
    g.addEventListener("pointerdown", e => this.#drag(e, b, g));
    return g;
  }

  #drag(e, b, g) {
    if (e.button !== 0) return;
    g.setPointerCapture(e.pointerId);
    this.#held = true;
    const grip = [e.clientX / this.#zoom - b.x, e.clientY / this.#zoom - b.y], start = [e.clientX, e.clientY];
    const move = m => {
      if (!this.#dragging && Math.hypot(m.clientX - start[0], m.clientY - start[1]) < 4) return;
      this.#dragging = true;
      b.x = Math.max(0, m.clientX / this.#zoom - grip[0]);
      b.y = Math.max(0, m.clientY / this.#zoom - grip[1]);
      g.setAttribute("transform", `translate(${b.x} ${b.y})`);
      this.#grow(b);
    };
    // Two clicks on a box open it. The browser's own dblclick event gets lost when the box is drawn again in between.
    const drop = up => {
      g.removeEventListener("pointermove", move);
      const moved = this.#dragging, last = this.#clicked;
      this.#dragging = this.#held = false;
      this.#clicked = null;
      if (moved) this.#moved();
      else if (up.type === "pointerup") {
        if (last?.id === b.id && up.timeStamp - last.time < 500) this.#options.onOpen(b.id);
        else this.#clicked = { id: b.id, time: up.timeStamp };
      }
      if (this.#late) this.show(...this.#late);
    };
    g.addEventListener("pointermove", move);
    g.addEventListener("pointerup", drop, { once: true });
    g.addEventListener("pointercancel", drop, { once: true });
  }

  /** From the first move on, every box stays where it is. */
  #moved() {
    for (const b of this.#boxes) this.pinned.set(b.id, { x: Math.round(b.x), y: Math.round(b.y) });
    this.arrange();
    this.#options.onMove();
  }

  /** The diagram as a PNG picture. */
  async toPng(scale = 2) {
    const [, , w, h] = this.#size(), copy = this.#svg.cloneNode(true);
    copy.setAttribute("width", w * scale);
    copy.setAttribute("height", h * scale);
    copy.setAttribute("xmlns", SVG);
    // a picture has no style sheet: write the colours into the elements
    const from = this.#svg.querySelectorAll("*"), to = copy.querySelectorAll("*");
    from.forEach((e, i) => {
      const s = getComputedStyle(e);
      for (const p of ["fill", "stroke", "stroke-width", "font-family", "font-size", "font-weight", "font-style", "text-decoration", "opacity"]) to[i].style.setProperty(p, s.getPropertyValue(p));
    });
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = h * scale;
    const c = canvas.getContext("2d");
    c.fillStyle = getComputedStyle(this.#parent).backgroundColor;
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(image, 0, 0);
    return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  }
}

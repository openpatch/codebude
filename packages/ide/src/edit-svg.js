// The editor for drawings (SVG). The document stays what it is: shapes are changed in place, and what this editor does not know is kept.
// Only what could do something by itself (scripts, handlers, addresses of other servers) is taken out, because projects are shared.
import { Choice, History, View, askFields, button, drawFrame, foot, gap, isTyping, make, menuButton } from "./edit-parts.js";
import { closest, pathOfShape, piecesOf, readPath, smoothPath, split, writePath } from "./svg-path.js";

const NS = "http://www.w3.org/2000/svg", LARGEST = 4096;
const SHAPES = "path,rect,circle,ellipse,line,polyline,polygon,text,image,use", GRAPHICS = new Set(["g", "a", "svg", "switch", ...SHAPES.split(",")]), HIDDEN = "defs,clipPath,mask,pattern,marker,symbol";
const KEYS = { v: "select", n: "points", p: "pencil", l: "line", r: "rectangle", e: "ellipse", g: "polygon", t: "text", f: "fill", i: "picker", c: "centre" };
const GEOMETRY = ["x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points", "d"];

/** What is drawn with next, and what was copied: the same in all drawings. */
const pen = { fill: "#ffab19", hasFill: true, stroke: "#222222", hasStroke: true, width: 2 };
let copied = null;

export const newDrawing = (width = 120, height = 120) => new TextEncoder().encode(`<svg xmlns="${NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"></svg>\n`);

const addresses = /url\((?!\s*["']?\s*(?:#|data:image\/))[^)]*\)/gi, imports = /@import[^;]*(;|$)/gi;
/** Takes out what could act by itself or ask other servers. Returns how many things that were. */
function clean(root) {
  let n = 0;
  for (const e of [...root.querySelectorAll("*")]) if (e.namespaceURI !== NS || /^(script|foreignObject|iframe|handler|listener)$/i.test(e.localName)) {
    // other programs keep their notes in namespaces of their own; without a look of their own they do no harm
    if (e.namespaceURI === NS || e.namespaceURI === "http://www.w3.org/1999/xhtml") n++;
    else if (!e.closest("metadata") && !/inkscape|sodipodi/.test(e.namespaceURI ?? "")) n++;
    else continue;
    e.remove();
  }
  for (const e of [root, ...root.querySelectorAll("*")]) {
    if (/^(set|animate.*)$/i.test(e.localName) && /^(on|(xlink:)?href$)/i.test(e.getAttribute("attributeName")?.trim() ?? "")) {
      e.remove();
      n++;
      continue;
    }
    for (const a of [...e.attributes]) {
      const value = a.value.replace(/[\0-\x20]/g, "");
      if (/^on/i.test(a.localName) || a.localName === "href" && !/^(#|data:image\/)/i.test(value) && !(e.localName === "a" && /^https?:/i.test(value))) {
        e.removeAttributeNode(a);
        n++;
      } else if (a.value.search(addresses) >= 0) {
        a.value = a.value.replace(addresses, "none");
        n++;
      }
    }
    if (e.localName === "style" && (e.textContent.search(addresses) >= 0 || e.textContent.search(imports) >= 0)) {
      e.textContent = e.textContent.replace(imports, "").replace(addresses, "none");
      n++;
    }
  }
  return n;
}

const length = text => /^\s*[\d.]+(e[+-]?\d+)?(px)?\s*$/i.test(text ?? "") ? parseFloat(text) : null;
const round = n => Number(n.toFixed(4));
const matrixText = m => {
  // small factors before large numbers need all their digits
  const n = [m.a, m.b, m.c, m.d, m.e, m.f].map((v, i) => i < 4 ? Number(v.toPrecision(9)) : round(v)).map(v => Math.abs(v) < 1e-9 ? 0 : v);
  return n.slice(0, 4).join() === "1,0,0,1" ? n[4] || n[5] ? `translate(${n[4]} ${n[5]})` : "" : `matrix(${n.join(" ")})`;
};
const through = (m, x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });
const scaleOf = m => Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
const hex = colour => {
  const n = /^rgba?\(([\d.]+),?\s+([\d.]+),?\s+([\d.]+)/.exec(colour);
  return n ? "#" + n.slice(1, 4).map(v => Math.round(Number(v)).toString(16).padStart(2, "0")).join("") : null;
};

export class SvgEditor {
  #T; #options; #view; #tools; #history; #art; #root = null; #box = [0, 0, 1, 1]; #size = [1, 1]; #scope = null; #chosen = []; #start = null; #draft = null; #corners = null; #mouse = null; #points = null;
  #fields = {}; #undo; #redo; #status; #centre = null; #notes = ""; #painting = false;

  /** `bytes`: the file; `onChange(bytes)`: after each change; `centre`: { read(), write([x, y]) } of a costume; `toPixels()`: makes a PNG of it. */
  static async open(bytes, options) { return new SvgEditor(new TextDecoder().decode(bytes), options); }

  constructor(text, options) {
    const T = this.#T = options.T, f = this.#fields;
    this.#options = options;
    this.#art = make("div", { className: "svg-art" });
    this.#art.attachShadow({ mode: "open" }).innerHTML = "<style>svg:first-of-type { display: block; width: 100% !important; height: 100% !important; overflow: visible !important; } * { animation: none !important; transition: none !important; }</style>";
    this.#view = new View({
      label: T.drawing, draw: (c, pixel) => this.#draw(c, pixel), down: (p, e) => this.#down(this.#inside(p), e), move: (p, e) => this.#move(this.#inside(p), e), up: (p, e) => this.#up(this.#inside(p), e), cancel: () => this.#cancel(),
      hover: p => {
        this.#mouse = p && this.#inside(p);
        if (this.#mouse) this.#view.canvas.style.cursor = this.#cursor(this.#mouse);
        if (this.#corners || this.#tools.value === "centre") this.#view.redraw();
      },
    });
    this.#tools = new Choice([["select", "arrow", T.selectShape], ["points", "nodes", T.points], ["pencil", "pencil", T.pencil], ["line", "line", T.line], ["rectangle", "rectangle", T.rectangle], ["ellipse", "ellipse", T.ellipse], ["polygon", "hitbox", T.polygon], ["text", "text", T.text], ["fill", "fill", T.fill], ["picker", "picker", T.picker], ["centre", "centre", T.centre]]
      .filter(([id]) => options.centre || id !== "centre").map(([id, icon, label]) => [id, icon, `${label} (${Object.keys(KEYS).find(k => KEYS[k] === id).toUpperCase()})`]), "select", id => {
      this.#corners = this.#draft = null;
      if (id === "points") this.#takePoints();
      else this.#points = null;
      if (["pencil", "line", "rectangle", "ellipse", "polygon", "text"].includes(id)) this.#choose([]);
      this.#show();
    });
    const step = action => () => {
      action();
      this.#view.canvas.focus({ preventScroll: true });
    };
    for (const [key, label] of [["fill", T.fillColour], ["stroke", T.strokeColour]]) {
      const has = key === "fill" ? "hasFill" : "hasStroke";
      f[has] = make("input", { type: "checkbox", ariaLabel: label, onchange: () => this.#paint(key, f[has].checked ? f[key].value : "none") });
      f[key] = make("input", { type: "color", title: label, ariaLabel: `${label}: ${T.colour}`, oninput: () => this.#paint(key, f[key].value, false), onchange: () => this.#paint(key, f[key].value) });
    }
    f.width = make("input", { type: "number", min: 0, max: 200, step: 0.5, title: T.strokeWidth, ariaLabel: T.strokeWidth, onchange: () => Number.isFinite(f.width.valueAsNumber) && this.#paint("stroke-width", Math.max(0, f.width.valueAsNumber)) });
    f.opacity = make("input", { type: "range", min: 0, max: 100, title: T.opacity, ariaLabel: T.opacity, oninput: () => this.#fade(false), onchange: () => this.#fade(true) });
    f.front = button("front", T.toFront, step(() => this.#arrange(Infinity)));
    f.up = button("up", T.shapeUp, step(() => this.#arrange(1)));
    f.down = button("down", T.shapeDown, step(() => this.#arrange(-1)));
    f.back = button("back", T.toBack, step(() => this.#arrange(-Infinity)));
    f.group = button("group", T.group, step(() => this.#group()));
    f.ungroup = button("ungroup", T.ungroup, step(() => this.#ungroup()));
    f.copy = button("copy", T.duplicate, step(() => this.#duplicate()));
    f.remove = button("remove", T.delete, step(() => this.#remove()));
    f.middle = button("centre", T.centreMiddle, step(() => this.#putCentre(null)), { text: true });
    for (const [i, key] of ["x", "y"].entries()) f["centre" + key] = make("input", { type: "number", step: 0.5, ariaLabel: `${T.centre}: ${key}`, onchange: () => {
      const v = f["centre" + key].valueAsNumber;
      if (Number.isFinite(v)) this.#putCentre(this.#centreNow().map((n, j) => i === j ? v : n));
    } });
    f.menu = menuButton(T.drawing, () => [
      { text: T.flipX, action: step(() => this.#flip(-1, 1)), disabled: !this.#scopeItems().length }, { text: T.flipY, action: step(() => this.#flip(1, -1)), disabled: !this.#scopeItems().length }, null,
      { text: T.resize, action: () => this.#resize() }, { text: T.fitPage, action: step(() => this.#fitPage()), disabled: !this.#scopeItems().length },
      ...options.toPixels ? [null, { text: T.toPixels, action: () => options.toPixels() }] : [],
    ]);
    this.#undo = button("undo", T.undo, step(() => this.undo()));
    this.#redo = button("redo", T.redo, step(() => this.redo()));
    this.#status = make("span", { role: "status" });
    this.element = make("section", { className: "tool svg-editor", onkeydown: e => this.#key(e) },
      make("div", { className: "tool-bar" }, this.#undo, this.#redo, gap(), f.menu, gap(), f.copy, f.remove, gap(), f.front, f.up, f.down, f.back, gap(), f.group, f.ungroup),
      make("div", { className: "tool-bar options" }, f.paints = make("span", {}, make("label", {}, f.hasFill, T.fillColour, f.fill), make("label", {}, f.hasStroke, T.strokeColour, f.stroke), make("label", {}, T.strokeWidth, f.width), make("label", {}, T.opacity, f.opacity)),
        f.centres = make("span", { className: "marks" }, f.middle, make("label", {}, "x", f.centrex), make("label", {}, "y", f.centrey))),
      make("div", { className: "tool-middle" }, make("div", { className: "tool-rail", role: "toolbar", ariaLabel: T.tools }, ...this.#tools.elements), make("div", { className: "svg-place" }, this.#art, this.#view.canvas)),
      foot(T, this.#status, { smaller: step(() => this.#view.zoomBy(1 / 1.5)), bigger: step(() => this.#view.zoomBy(1.5)), fit: step(() => this.#view.fit()) }));
    this.#view.canvas.addEventListener("dblclick", e => this.#twice(this.#inside(this.#view.fromWindow(e.clientX, e.clientY))));
    const removed = this.#load(text);
    if (removed) this.#notes = T.cleaned;
    this.#centre = options.centre?.read() ?? null;
    // the text as it came: only a change writes the file
    this.#history = new History({ text: this.#text(), centre: this.#centre }, s => s.text.length * 2);
    this.#show();
  }

  // ---- the document

  #load(text) {
    const parsed = new DOMParser().parseFromString(text, "image/svg+xml"), root = parsed.documentElement;
    if (root.localName !== "svg" || root.namespaceURI !== NS || parsed.querySelector("parsererror")) throw new Error("not an SVG");
    const removed = clean(root), w = length(root.getAttribute("width")), h = length(root.getAttribute("height"));
    let box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
    if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) {
      box = [0, 0, w || 300, h || 150];
      root.setAttribute("viewBox", box.join(" "));
    }
    this.#box = box;
    this.#size = w && h ? [w, h] : w ? [w, w * box[3] / box[2]] : h ? [h * box[2] / box[3], h] : [box[2], box[3]];
    this.#root?.remove();
    this.#root = document.importNode(root, true);
    this.#art.shadowRoot.append(this.#root);
    this.#root.pauseAnimations?.();
    this.#scope = this.#outer();
    this.#chosen = [];
    this.#points = null;
    this.#view.resize(box[2], box[3]);
    return removed;
  }
  #text() { return new XMLSerializer().serializeToString(this.#root) + "\n"; }
  /** `box`: where the picture is, in its own units; `size`: how large it is shown. */
  #setPage(box, size) {
    this.#box = box.map(round);
    this.#size = size.map(round);
    this.#root.setAttribute("viewBox", this.#box.join(" "));
    this.#root.setAttribute("width", this.#size[0]);
    this.#root.setAttribute("height", this.#size[1]);
    this.#view.resize(box[2], box[3]);
  }
  #commit() {
    const text = this.#text(), before = this.#history.state;
    if (text !== before.text || String(this.#centre) !== String(before.centre)) {
      this.#history.push({ text, centre: this.#centre });
      this.#notes = "";
      if (text !== before.text) this.#options.onChange(new TextEncoder().encode(text));
    }
    this.#show();
  }
  #restore(isMoved) {
    if (!isMoved) return;
    const { text, centre } = this.#history.state, before = this.#text(), places = this.#chosen.map(e => this.#placeOf(e)), scope = this.#placeOf(this.#scope);
    if (text !== before) {
      this.#load(text);
      const at = place => place.reduce((e, i) => e?.children[i], this.#root);
      this.#scope = at(scope) ?? this.#outer();
      this.#chosen = places.map(at).filter(e => e && GRAPHICS.has(e.localName) && e.parentNode === this.#scope);
      this.#options.onChange(new TextEncoder().encode(text));
    }
    if (String(centre) !== String(this.#centre)) this.#options.centre?.write(this.#centre = centre);
    if (this.#tools.value === "points") this.#takePoints();
    this.#show();
  }
  #placeOf(e) {
    const place = [];
    for (; e && e !== this.#root; e = e.parentNode) place.unshift([...e.parentNode.children].indexOf(e));
    return place;
  }
  undo() {
    this.#cancel();
    this.#restore(this.#history.undo());
  }
  redo() {
    this.#cancel();
    this.#restore(this.#history.redo());
  }

  // ---- where things are. All places are in the units of the document's viewBox.

  #inside(p) { return { x: p.x + this.#box[0], y: p.y + this.#box[1] }; }
  /** From the units of an element to those of the document, or null. */
  #matrix(e) {
    if (e === this.#root) return new DOMMatrix();
    const a = this.#root.getScreenCTM(), b = e.getScreenCTM?.();
    if (!a || !b) return null;
    return DOMMatrix.fromMatrix(a).inverse().multiply(DOMMatrix.fromMatrix(b));
  }
  #isShown(e) {
    const s = getComputedStyle(e);
    return s.display !== "none" && s.visibility !== "hidden";
  }
  #itemsOf(group) { return [...group.children].filter(e => GRAPHICS.has(e.localName) && this.#isShown(e)); }
  #scopeItems() { return this.#itemsOf(this.#scope); }
  /** Many files have one group around everything: work begins inside of it. */
  #outer() {
    let e = this.#root;
    for (let inner; (inner = this.#itemsOf(e)).length === 1 && inner[0].localName === "g" && inner[0].children.length;) e = inner[0];
    return e;
  }
  #leaves(e) { return e.matches(SHAPES) ? [e] : [...e.querySelectorAll(SHAPES)].filter(l => !l.closest(HIDDEN) && this.#isShown(l)); }
  #boxIn(e) {
    try {
      const b = e.getBBox();
      return Number.isFinite(b.width) ? b : null;
    } catch { return null; }
  }
  /** Around these, straight. `hasLines`: with the width of their lines. */
  #around(elements, hasLines = false) {
    let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of hasLines ? elements.flatMap(e => this.#leaves(e)) : elements) {
      const b = this.#boxIn(e), m = this.#matrix(e);
      if (!b || !m || !b.width && !b.height) continue;
      const line = hasLines && getComputedStyle(e).stroke !== "none" ? parseFloat(getComputedStyle(e).strokeWidth) * scaleOf(m) / 2 || 0 : 0;
      for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) {
        const p = through(m, x, y);
        [x1, y1, x2, y2] = [Math.min(x1, p.x - line), Math.min(y1, p.y - line), Math.max(x2, p.x + line), Math.max(y2, p.y + line)];
      }
    }
    return x1 <= x2 ? { x: x1, y: y1, width: x2 - x1, height: y2 - y1 } : null;
  }
  /** The frame around what is chosen: one shape has a frame that is turned like itself. */
  #frame() {
    if (!this.#chosen.length) return null;
    const one = this.#chosen.length === 1 ? this.#chosen[0] : null, matrix = one ? this.#matrix(one) : new DOMMatrix(), box = one ? this.#boxIn(one) : this.#around(this.#chosen);
    if (!matrix || !box || !scaleOf(matrix)) return null;
    return { matrix, box };
  }
  #handles(pixel) {
    const frame = this.#frame();
    if (!frame) return [];
    const { matrix: m, box: b } = frame, at = (u, v) => through(m, b.x + b.width * u, b.y + b.height * v), found = [];
    for (const v of [0, 0.5, 1]) for (const u of [0, 0.5, 1]) if ((u !== 0.5 || v !== 0.5) && (b.width || u === 0.5) && (b.height || v === 0.5)) found.push({ id: "scale", u, v, ...at(u, v) });
    const middle = at(0.5, 0.5), top = at(0.5, 0), size = Math.hypot(top.x - middle.x, top.y - middle.y), across = at(1, 0.5), [dx, dy] = size ? [(top.x - middle.x) / size, (top.y - middle.y) / size] : [(across.y - middle.y), -(across.x - middle.x)].map(n => n / (Math.hypot(across.x - middle.x, across.y - middle.y) || 1));
    found.push({ id: "turn", x: top.x + dx * 26 * pixel, y: top.y + dy * 26 * pixel, from: top });
    return found;
  }
  #handleAt(p, reach) { return this.#handles(1 / this.#view.zoom).filter(h => Math.hypot(h.x - p.x, h.y - p.y) < reach).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null; }
  #reach(e) { return (e?.pointerType === "touch" ? 18 : 8) / this.#view.zoom; }

  #touches(e, p, reach) {
    const m = this.#matrix(e);
    if (!m || !this.#isShown(e)) return false;
    let back;
    try { back = m.inverse(); } catch { return false; }
    const at = through(back, p.x, p.y), style = getComputedStyle(e);
    if (!Number.isFinite(at.x)) return false;
    if (!e.isPointInFill) {
      const b = this.#boxIn(e);
      return !!b && at.x >= b.x && at.y >= b.y && at.x <= b.x + b.width && at.y <= b.y + b.height;
    }
    const point = this.#root.createSVGPoint(), near = reach / scaleOf(m), isIn = (test, x, y) => {
      [point.x, point.y] = [x, y];
      return e[test](point);
    };
    if (style.fill !== "none" && isIn("isPointInFill", at.x, at.y)) return true;
    // lines are thin: a little beside them counts, too
    for (const r of [0, near / 2, near]) for (let i = 0; i < (r ? 8 : 1); i++) if (isIn("isPointInStroke", at.x + r * Math.cos(i * Math.PI / 4), at.y + r * Math.sin(i * Math.PI / 4))) return true;
    return false;
  }
  /** The uppermost shape at a point. */
  #leafAt(p, reach, within = this.#root) { return this.#leaves(within).reverse().find(e => this.#touches(e, p, reach)) ?? null; }
  /** The shape or group at a point, of those that are worked on. */
  #itemAt(p, reach) {
    let e = this.#leafAt(p, reach, this.#scope);
    while (e && e.parentNode !== this.#scope) e = e.parentNode;
    return e && e !== this.#root ? e : null;
  }

  #choose(elements) {
    this.#chosen = elements;
    if (this.#tools.value === "points") this.#takePoints();
  }

  // ---- changes

  /** Changes these by a matrix in the units of the document. `from`: how they were, from #before. */
  #apply(change, from) {
    for (const { e, inner, outer } of from) {
      const m = inner.multiply(change).multiply(outer), text = matrixText(m);
      if (![m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite)) continue;
      e.style.removeProperty("transform");
      if (!e.getAttribute("style")) e.removeAttribute("style");
      if (text) e.setAttribute("transform", text);
      else e.removeAttribute("transform");
    }
  }
  #before(elements) {
    return elements.flatMap(e => {
      const parent = this.#matrix(e.parentNode), outer = this.#matrix(e);
      return parent && outer && scaleOf(parent) ? [{ e, inner: parent.inverse(), outer }] : [];
    });
  }
  #change(change, elements = this.#chosen) {
    this.#apply(change, this.#before(elements));
    this.#commit();
  }
  #flip(x, y) {
    const elements = this.#chosen.length ? this.#chosen : this.#scopeItems(), b = this.#around(elements);
    if (!b) return;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    this.#change(new DOMMatrix().translate(cx, cy).scale(x, y).translate(-cx, -cy), elements);
  }
  #remove() {
    if (this.#points?.chosen) return this.#removePoint();
    for (const e of this.#chosen) e.remove();
    this.#choose([]);
    if (!this.#scope.children.length) this.#scope = this.#outer();
    this.#commit();
  }
  /** In the order of the drawing, whatever the order of choosing was. */
  #inOrder() { return [...this.#scope.children].filter(e => this.#chosen.includes(e)); }
  #arrange(way) {
    const chosen = this.#inOrder(), all = this.#scopeItems();
    if (way === Infinity) for (const e of chosen) this.#scope.append(e);
    else if (way === -Infinity) all.find(e => !chosen.includes(e))?.before(...chosen);
    else for (const e of way > 0 ? chosen.reverse() : chosen) {
      const next = all[all.indexOf(e) + way];
      if (!next || chosen.includes(next)) continue;
      way > 0 ? next.after(e) : next.before(e);
      all.splice(all.indexOf(e), 1);
      all.splice(all.indexOf(next) + (way > 0 ? 1 : 0), 0, e);
    }
    this.#commit();
  }
  #group() {
    const chosen = this.#inOrder();
    if (chosen.length < 2) return;
    const g = document.createElementNS(NS, "g");
    chosen.at(-1).after(g);
    g.append(...chosen);
    this.#choose([g]);
    this.#commit();
  }
  #ungroup() {
    const parts = [];
    for (const g of this.#chosen) {
      if (g.localName !== "g") {
        parts.push(g);
        continue;
      }
      const children = this.#itemsOf(g), before = this.#before(children);
      // what the group gave to all of them
      for (const a of [...g.attributes]) if (!["id", "class", "transform", "style"].includes(a.name)) for (const e of children) {
        if (a.name === "opacity") e.setAttribute("opacity", round(Number(a.value) * Number(e.getAttribute("opacity") ?? 1)));
        else if (!e.hasAttribute(a.name) && !e.style.getPropertyValue(a.name)) e.setAttribute(a.name, a.value);
      }
      for (const key of g.style) if (key !== "transform") for (const e of children) if (!e.hasAttribute(key) && !e.style.getPropertyValue(key)) e.style.setProperty(key, g.style.getPropertyValue(key));
      const outer = this.#matrix(g.parentNode).inverse();
      g.after(...children);
      this.#apply(new DOMMatrix(), before.map(b => ({ ...b, inner: outer })));
      if (!g.children.length) g.remove();
      else g.before(...[...g.children]), g.remove();
      parts.push(...children);
    }
    this.#choose(parts);
    this.#commit();
  }
  /** Copies, with the gradients and such that they use. */
  #copy() {
    if (!this.#chosen.length) return;
    const uses = new Map(), look = e => {
      for (const one of [e, ...e.querySelectorAll("*")]) for (const a of one.attributes) for (const [, id] of a.value.matchAll(/url\(\s*["']?#([^)"']+)/g)) {
        const used = uses.has(id) ? null : this.#root.getElementById(id);
        if (used) {
          uses.set(id, used.cloneNode(true));
          look(used);
        }
      }
    };
    this.#chosen.forEach(look);
    copied = { uses, shapes: this.#inOrder().map(e => ({ e: e.cloneNode(true), matrix: this.#matrix(e) })) };
  }
  #paste(shift = 10) {
    if (!copied) return;
    for (const [id, used] of copied.uses) if (!this.#root.getElementById(id)) {
      let defs = this.#root.querySelector("defs");
      if (!defs) this.#root.prepend(defs = document.createElementNS(NS, "defs"));
      defs.append(used.cloneNode(true));
    }
    const fresh = copied.shapes.map(({ e, matrix }) => {
      const shape = e.cloneNode(true);
      // an id stands for one thing
      for (const one of [shape, ...shape.querySelectorAll("[id]")]) one.removeAttribute("id");
      this.#place(shape, new DOMMatrix().translate(shift, shift).multiply(matrix));
      return shape;
    });
    this.#tools.value = "select";
    this.#choose(fresh);
    this.#commit();
  }
  #duplicate() {
    const kept = copied;
    this.#copy();
    this.#paste();
    copied = kept;
  }
  /** Adds a shape on top. `matrix`: to the units of the document. */
  #place(shape, matrix = new DOMMatrix()) {
    this.#scope.append(shape);
    this.#apply(new DOMMatrix(), [{ e: shape, inner: this.#matrix(this.#scope).inverse(), outer: matrix }]);
  }

  // ---- colours

  /** Sets what the file says, in the place where it says it. */
  #set(e, key, value) {
    e.style.removeProperty(key);
    if (!e.getAttribute("style")) e.removeAttribute("style");
    e.setAttribute(key, value);
    // a style sheet in the file is stronger than an attribute
    const now = getComputedStyle(e).getPropertyValue(key);
    if (value === "none" ? now !== "none" : key === "stroke-width" ? Math.abs(parseFloat(now) - value) > 0.01 : hex(now) !== value) {
      e.removeAttribute(key);
      e.style.setProperty(key, value);
    }
  }
  #paint(key, value, isDone = true) {
    if (key === "stroke-width") pen.width = value;
    else {
      pen[key === "fill" ? "hasFill" : "hasStroke"] = value !== "none";
      if (value !== "none") pen[key] = value;
    }
    for (const item of this.#chosen) for (const e of this.#leaves(item)) {
      if (e.localName === "image") continue;
      const paint = getComputedStyle(e).getPropertyValue(key === "stroke-width" ? "stroke" : key);
      // in a group only what has a fill gets another one: the mouth of a face stays a line
      if (paint === "none" && (item !== e || key === "stroke-width")) continue;
      if (key === "stroke-width") this.#set(e, key, round(value / scaleOf(this.#matrix(e))));
      else {
        this.#set(e, key, value);
        if (key === "stroke" && paint === "none" && value !== "none") this.#set(e, "stroke-width", round(pen.width / scaleOf(this.#matrix(e))));
      }
    }
    this.#painting = !isDone;
    if (isDone) this.#commit();
    else this.#view.redraw();
  }
  #fade(isDone) {
    for (const e of this.#chosen) {
      e.style.removeProperty("opacity");
      const value = this.#fields.opacity.valueAsNumber / 100;
      if (value < 1) e.setAttribute("opacity", value);
      else e.removeAttribute("opacity");
    }
    if (isDone) this.#commit();
  }
  #pick(e) {
    const s = getComputedStyle(e), fill = hex(s.fill), stroke = hex(s.stroke);
    pen.hasFill = s.fill !== "none";
    if (fill) pen.fill = fill;
    pen.hasStroke = s.stroke !== "none";
    if (stroke) {
      pen.stroke = stroke;
      pen.width = round(parseFloat(s.strokeWidth) * scaleOf(this.#matrix(e)));
    }
  }
  #penOn(e, isLine = false) {
    const line = pen.hasStroke ? pen.stroke : pen.fill;
    e.setAttribute("fill", isLine || !pen.hasFill ? "none" : pen.fill);
    // without fill and line nobody would see it
    if (isLine || pen.hasStroke || !pen.hasFill) {
      e.setAttribute("stroke", line);
      e.setAttribute("stroke-width", isLine ? Math.max(pen.width, 0.5) : pen.width);
      e.setAttribute("stroke-linecap", "round");
      e.setAttribute("stroke-linejoin", "round");
    }
    return e;
  }

  // ---- the points of a shape

  /** The points of the one shape that is chosen; it becomes a path with the first change. */
  #takePoints() {
    this.#points = null;
    const e = this.#chosen.length === 1 ? this.#chosen[0] : null;
    if (!e?.isPointInFill) return;
    const numbers = Object.fromEntries(GEOMETRY.slice(0, 13).filter(k => e.hasAttribute(k)).map(k => [k, e[k]?.baseVal?.value ?? parseFloat(e.getAttribute(k))]));
    const paths = e.localName === "path" ? readPath(e.getAttribute("d")) : pathOfShape(e.localName, numbers, e.getAttribute("points") ?? "");
    if (paths?.length) this.#points = { e, paths, chosen: null };
  }
  #writePoints() {
    const p = this.#points;
    if (p.e.localName !== "path") {
      const path = document.createElementNS(NS, "path");
      for (const a of p.e.attributes) if (!GEOMETRY.includes(a.name)) path.setAttributeNS(a.namespaceURI, a.name, a.value);
      path.append(...p.e.childNodes);
      p.e.replaceWith(path);
      this.#chosen = [path];
      p.e = path;
    }
    p.e.setAttribute("d", writePath(p.paths));
  }
  #dots() {
    const p = this.#points, m = p && this.#matrix(p.e);
    if (!m) return [];
    const found = [];
    for (const [i, path] of p.paths.entries()) for (const [j, node] of path.nodes.entries()) {
      const isChosen = p.chosen?.[0] === i && p.chosen[1] === j, isNear = isChosen || p.chosen?.[0] === i && [1, path.nodes.length - 1].includes(Math.abs(p.chosen[1] - j));
      if (isNear) for (const side of ["in", "out"]) if (node[side]) found.push({ side, path, node, i, j, ...through(m, ...node[side]) });
      found.push({ side: null, path, node, i, j, isChosen, ...through(m, node.x, node.y) });
    }
    return found;
  }
  #dotAt(p, reach) {
    const near = this.#dots().filter(d => Math.hypot(d.x - p.x, d.y - p.y) < reach);
    // a handle is only there because its point was chosen, so it comes first
    return near.sort((a, b) => (a.side ? 0 : 1) - (b.side ? 0 : 1) || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null;
  }
  #removePoint() {
    const { paths, chosen: [i, j] } = this.#points;
    paths[i].nodes.splice(j, 1);
    if (paths[i].nodes.length < 2) paths.splice(i, 1);
    this.#points.chosen = null;
    if (!paths.length) {
      this.#points.e.remove();
      this.#choose([]);
    } else this.#writePoints();
    this.#commit();
  }
  /** Between a corner and a curve. */
  #bend(path, j) {
    const { nodes, closed } = path, node = nodes[j];
    if (node.in || node.out) node.in = node.out = null;
    else {
      const a = nodes[j - 1] ?? (closed ? nodes.at(-1) : node), b = nodes[j + 1] ?? (closed ? nodes[0] : node), size = Math.hypot(b.x - a.x, b.y - a.y) || 1, [dx, dy] = [(b.x - a.x) / size, (b.y - a.y) / size], reach = n => Math.hypot(n.x - node.x, n.y - node.y) / 3;
      if (a !== node) node.in = [node.x - dx * reach(a), node.y - dy * reach(a)];
      if (b !== node) node.out = [node.x + dx * reach(b), node.y + dy * reach(b)];
    }
  }

  // ---- tools

  #cursor(p) {
    const tool = this.#tools.value, reach = 8 / this.#view.zoom;
    if (tool === "select") return this.#handleAt(p, reach)?.id === "turn" ? "grab" : this.#handleAt(p, reach) ? "nwse-resize" : this.#itemAt(p, reach / 2) ? "move" : "default";
    if (tool === "points") return this.#dotAt(p, reach) ? "move" : "default";
    return tool === "text" ? "text" : "crosshair";
  }
  #down(p, e) {
    const tool = this.#tools.value, reach = this.#reach(e);
    this.#start = { p, e: null };
    if (tool === "select") {
      const handle = this.#handleAt(p, reach);
      if (handle) this.#start = { p, handle, frame: this.#frame(), from: this.#before(this.#chosen) };
      else {
        const item = this.#itemAt(p, reach / 2), isMore = e.shiftKey || e.ctrlKey || e.metaKey;
        if (!item) {
          if (!isMore) this.#choose([]);
          this.#start = { p, area: p, kept: this.#chosen };
        } else {
          if (isMore) this.#choose(this.#chosen.includes(item) ? this.#chosen.filter(c => c !== item) : [...this.#chosen, item]);
          else if (!this.#chosen.includes(item)) this.#choose([item]);
          this.#start = { p, isMoving: true, from: this.#before(this.#chosen), copies: e.altKey };
        }
      }
    } else if (tool === "points") {
      const dot = this.#dotAt(p, reach);
      if (dot) {
        this.#points.chosen = [dot.i, dot.j];
        const { node } = dot, [a, b] = [node.in, node.out], isSmooth = a && b && Math.abs((a[0] - node.x) * (b[1] - node.y) - (a[1] - node.y) * (b[0] - node.x)) < 0.02 * Math.hypot(a[0] - node.x, a[1] - node.y) * Math.hypot(b[0] - node.x, b[1] - node.y) && (a[0] - node.x) * (b[0] - node.x) + (a[1] - node.y) * (b[1] - node.y) <= 0;
        this.#start = { p, dot, before: structuredClone(node), isSmooth, back: this.#matrix(this.#points.e).inverse() };
      } else {
        if (this.#points) this.#points.chosen = null;
        // on its own line the shape stays chosen
        const leaf = this.#leafAt(p, reach / 2);
        if (leaf !== this.#points?.e) {
          if (leaf) this.#scope = leaf.parentNode;
          this.#choose(leaf ? [leaf] : []);
        }
        this.#start = null;
      }
    } else if (tool === "polygon") {
      const corners = this.#corners ??= [];
      if (corners.length > 2 && Math.hypot(corners[0].x - p.x, corners[0].y - p.y) < reach) this.#closePolygon();
      else if (!corners.length || Math.hypot(corners.at(-1).x - p.x, corners.at(-1).y - p.y) > reach / 4) corners.push(p);
      this.#start = null;
    } else if (tool === "text") {
      this.#start = null;
      this.#write(p);
    } else if (tool === "fill" || tool === "picker") {
      const leaf = this.#leafAt(p, reach / 2);
      this.#start = null;
      if (leaf && tool === "picker") this.#pick(leaf);
      else if (leaf && leaf.localName !== "image") {
        // a line has no inside: its colour changes
        const isLine = getComputedStyle(leaf).fill === "none" || leaf.localName === "line";
        this.#set(leaf, isLine ? "stroke" : "fill", pen.fill);
        this.#commit();
      }
    } else if (tool === "centre") this.#centre = this.#toCostume(p);
    else if (tool === "pencil") this.#start.line = [[p.x, p.y]];
    this.#show();
  }

  #move(p, e) {
    const s = this.#start, tool = this.#tools.value;
    if (!s) return;
    let dx = p.x - s.p.x, dy = p.y - s.p.y;
    if (s.isMoving) {
      if (!s.isFar && Math.hypot(dx, dy) * this.#view.zoom < 3) return;
      if (!s.isFar && s.copies) {
        this.#chosen = this.#inOrder().map(e => {
          const copy = e.cloneNode(true);
          this.#scope.append(copy);
          return copy;
        });
        s.from = this.#before(this.#chosen);
      }
      s.isFar = true;
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
      this.#apply(new DOMMatrix().translate(dx, dy), s.from);
    } else if (s.handle?.id === "turn") {
      const { matrix: m, box: b } = s.frame, c = through(m, b.x + b.width / 2, b.y + b.height / 2);
      let degrees = (Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(s.p.y - c.y, s.p.x - c.x)) * 180 / Math.PI;
      if (e.shiftKey) degrees = Math.round(degrees / 15) * 15;
      s.degrees = Math.round((degrees % 360 + 540) % 360 - 180);
      this.#apply(new DOMMatrix().translate(c.x, c.y).rotate(degrees).translate(-c.x, -c.y), s.from);
    } else if (s.handle) {
      const { matrix: m, box: b } = s.frame, { u, v } = s.handle, q = through(m.inverse(), p.x, p.y), ax = b.x + b.width * (1 - u), ay = b.y + b.height * (1 - v), enough = n => Math.abs(n) < 0.01 ? 0.01 * (Math.sign(n) || 1) : n;
      let sx = u === 0.5 ? 1 : enough((q.x - ax) / (b.x + b.width * u - ax)), sy = v === 0.5 ? 1 : enough((q.y - ay) / (b.y + b.height * v - ay));
      if (e.shiftKey && u !== 0.5 && v !== 0.5) {
        const k = Math.max(Math.abs(sx), Math.abs(sy));
        [sx, sy] = [k * Math.sign(sx), k * Math.sign(sy)];
      }
      this.#apply(m.multiply(new DOMMatrix().translate(ax, ay).scale(sx, sy).translate(-ax, -ay)).multiply(m.inverse()), s.from);
    } else if (s.area) {
      const box = { x: Math.min(p.x, s.p.x), y: Math.min(p.y, s.p.y), width: Math.abs(dx), height: Math.abs(dy) };
      this.#draft = { area: box };
      const inside = this.#scopeItems().filter(e => {
        const b = this.#around([e]);
        return b && b.x < box.x + box.width && b.x + b.width > box.x && b.y < box.y + box.height && b.y + b.height > box.y;
      });
      this.#chosen = [...new Set([...s.kept, ...inside])];
    } else if (s.dot) {
      const { node, side } = s.dot, a = through(s.back, s.p.x, s.p.y), b = through(s.back, p.x, p.y), before = s.before, by = q => q && [q[0] + b.x - a.x, q[1] + b.y - a.y];
      if (!side) Object.assign(node, { x: before.x + b.x - a.x, y: before.y + b.y - a.y, in: by(before.in), out: by(before.out) });
      else {
        node[side] = by(before[side]);
        // the other handle follows, so that the curve stays round; Alt bends it
        const other = side === "in" ? "out" : "in";
        if (s.isSmooth && !e.altKey) {
          const length = Math.hypot(before[other][0] - node.x, before[other][1] - node.y), [hx, hy] = [node.x - node[side][0], node.y - node[side][1]], size = Math.hypot(hx, hy) || 1;
          node[other] = [node.x + hx / size * length, node.y + hy / size * length];
        } else node[other] = before[other];
      }
      s.isFar = true;
      this.#writePoints();
    } else if (tool === "centre") this.#centre = this.#toCostume(p);
    else if (tool === "pencil") {
      s.line.push([p.x, p.y]);
      this.#sketch("path", { d: "M" + s.line.map(q => q.map(round).join(" ")).join("L") }, true);
    } else if (["line", "rectangle", "ellipse"].includes(tool)) {
      if (e.shiftKey) {
        if (tool === "line") {
          const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, size = Math.hypot(dx, dy);
          [dx, dy] = [size * Math.cos(angle), size * Math.sin(angle)];
        } else [dx, dy] = [dx, dy].map(n => (Math.sign(n) || 1) * Math.max(Math.abs(dx), Math.abs(dy)));
      }
      const x = Math.min(s.p.x, s.p.x + dx), y = Math.min(s.p.y, s.p.y + dy), w = Math.abs(dx), h = Math.abs(dy);
      if (tool === "line") this.#sketch("line", { x1: s.p.x, y1: s.p.y, x2: s.p.x + dx, y2: s.p.y + dy }, true);
      else if (tool === "rectangle") this.#sketch("rect", { x, y, width: w, height: h });
      else this.#sketch("ellipse", { cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2 });
    }
    this.#tell();
    this.#view.redraw();
  }
  /** What is being drawn. */
  #sketch(name, attributes, isLine = false) {
    let e = this.#start.e;
    if (!e) {
      e = this.#start.e = this.#penOn(document.createElementNS(NS, name), isLine);
      this.#place(e);
    }
    for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, typeof value === "number" ? round(value) : value);
  }

  #up(p, e) {
    const s = this.#start, tool = this.#tools.value;
    this.#start = this.#draft = null;
    if (!s) return;
    if (s.line && s.e) {
      const zoom = this.#view.zoom;
      s.e.setAttribute("d", writePath([smoothPath(s.line, 1.2 / zoom, 12 / zoom)]));
      // around something: that is a shape
      if (/Z$/.test(s.e.getAttribute("d")) && pen.hasFill) s.e.setAttribute("fill", pen.fill);
    } else if (s.e) {
      // a click without dragging draws nothing
      if (Math.hypot(p.x - s.p.x, p.y - s.p.y) * this.#view.zoom < 3) s.e.remove();
      else {
        this.#tools.value = "select";
        this.#choose([s.e]);
      }
    }
    if (tool === "centre") this.#options.centre.write(this.#centre);
    this.#commit();
  }
  #cancel() {
    const s = this.#start;
    this.#corners = this.#draft = null;
    this.#start = null;
    if (!s) return this.#view.redraw();
    // back to what the file says
    const { text, centre } = this.#history.state;
    this.#centre = centre;
    if (this.#text() !== text) this.#load(text);
    if (this.#tools.value === "points") this.#takePoints();
    this.#show();
  }
  #closePolygon() {
    const corners = this.#corners;
    this.#corners = null;
    if (!corners || corners.length < 2) return this.#show();
    const e = this.#penOn(document.createElementNS(NS, corners.length > 2 ? "polygon" : "polyline"), corners.length < 3);
    e.setAttribute("points", corners.map(c => `${round(c.x)},${round(c.y)}`).join(" "));
    this.#place(e);
    this.#tools.value = "select";
    this.#choose([e]);
    this.#commit();
  }
  /** A double click: into a group, a text to change, a point more or a corner that becomes round. */
  #twice(p) {
    const tool = this.#tools.value, reach = 8 / this.#view.zoom;
    if (tool === "polygon") return this.#closePolygon();
    if (tool === "points" && this.#points) {
      const dot = this.#dotAt(p, reach), { e, paths } = this.#points;
      if (dot) this.#bend(dot.path, dot.j);
      else {
        const m = this.#matrix(e), q = through(m.inverse(), p.x, p.y), near = paths.flatMap((path, i) => piecesOf(path).map(piece => ({ path, i, piece, ...closest(piece.curve, q.x, q.y) }))).sort((a, b) => a.distance - b.distance)[0];
        if (!near || near.distance * scaleOf(m) > reach) return;
        this.#points.chosen = [near.i, split(near.path, near.piece, near.t)];
      }
      this.#writePoints();
      return this.#commit();
    }
    if (tool !== "select") return;
    const item = this.#itemAt(p, reach / 2);
    if (!item) {
      this.#scope = this.#outer();
      this.#choose([]);
    } else if (item.localName === "text") return this.#write(p, item);
    else if (["g", "a", "svg"].includes(item.localName)) {
      this.#scope = item;
      const inner = this.#itemAt(p, reach / 2);
      this.#choose(inner ? [inner] : []);
    } else {
      this.#choose([item]);
      this.#tools.value = "points";
    }
    this.#show();
  }
  async #write(p, e = null) {
    const T = this.#T, lines = e?.children.length && [...e.children].every(c => c.localName === "tspan" && !c.children.length) ? [...e.children] : [e], size = e ? parseFloat(getComputedStyle(e).fontSize) : Math.max(8, Math.round(this.#box[3] / 6));
    const answer = await askFields(this.element, { title: T.text, ok: T.ok, cancel: T.cancel, fields: [...lines.map((l, i) => ({ name: `text${i}`, label: lines.length > 1 ? `${T.text} ${i + 1}` : T.text, type: "text", value: l?.textContent ?? "" })), { name: "size", label: T.letterSize, type: "number", value: Math.round(size), min: 1, max: 999 }] });
    this.#view.canvas.focus({ preventScroll: true });
    if (!answer || !lines.some((_, i) => answer[`text${i}`].trim()) || !(answer.size > 0)) return;
    if (!e) {
      e = document.createElementNS(NS, "text");
      for (const [key, value] of Object.entries({ x: round(p.x), y: round(p.y), "font-family": "sans-serif", fill: pen.hasFill ? pen.fill : pen.stroke })) e.setAttribute(key, value);
      this.#place(e);
    }
    lines.forEach((l, i) => { (l ?? e).textContent = answer[`text${i}`]; });
    e.style.removeProperty("font-size");
    e.setAttribute("font-size", answer.size);
    this.#tools.value = "select";
    this.#choose([e]);
    this.#commit();
  }

  // ---- the page and the centre of a costume

  /** Units of the document for one of the costume. */
  #unit() { return this.#box[2] / this.#size[0]; }
  #toCostume(p) {
    const k = this.#unit(), half = n => Math.round(n * 2) / 2;
    return [half((p.x - this.#box[0]) / k), half((p.y - this.#box[1]) / k)];
  }
  #centreNow() { return this.#centre ?? this.#size.map(n => n / 2); }
  #putCentre(at) {
    this.#options.centre.write(this.#centre = at);
    this.#commit();
  }
  /** Moves the centre along when the page gets another corner or size. */
  #keepCentre(dx, dy, sx = 1, sy = 1) { if (this.#centre) this.#options.centre?.write(this.#centre = [round((this.#centre[0] - dx) * sx), round((this.#centre[1] - dy) * sy)]); }
  #fitPage() {
    const b = this.#around(this.#itemsOf(this.#root), true), k = this.#unit();
    if (!b) return;
    const x = Math.floor(b.x), y = Math.floor(b.y), w = Math.max(1, Math.ceil(b.x + b.width) - x), h = Math.max(1, Math.ceil(b.y + b.height) - y);
    this.#keepCentre((x - this.#box[0]) / k, (y - this.#box[1]) / k);
    this.#setPage([x, y, w, h], [w / k, h / k]);
    this.#view.fit();
    this.#commit();
  }
  async #resize() {
    const T = this.#T, [w, h] = this.#size, answer = await askFields(this.element, { title: T.resize, ok: T.ok, cancel: T.cancel, fields: [{ name: "width", label: T.width, type: "number", value: Math.round(w), min: 1, max: LARGEST }, { name: "height", label: T.height, type: "number", value: Math.round(h), min: 1, max: LARGEST }, { name: "scale", label: T.scaleContent, type: "checkbox", value: true }] });
    if (!answer || !(answer.width > 0 && answer.height > 0)) return;
    const { width, height } = answer, k = this.#unit(), [x, y, vw, vh] = this.#box;
    if (answer.scale) {
      const sx = width / w, sy = height / h;
      this.#apply(new DOMMatrix().translate(x, y).scale(sx, sy).translate(-x, -y), this.#before(this.#itemsOf(this.#root)));
      this.#keepCentre(0, 0, sx, sy);
      this.#setPage([x, y, vw * sx, vh * sy], [width, height]);
    } else {
      // the drawing stays in the middle
      const dx = (w - width) / 2, dy = (h - height) / 2;
      this.#keepCentre(dx, dy);
      this.#setPage([x + dx * k, y + dy * k, width * k, height * k], [width, height]);
    }
    this.#view.fit();
    this.#commit();
  }

  // ---- keys

  #key(e) {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase(), isOnButton = e.composedPath()[0].localName === "button", done = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.ctrlKey || e.metaKey) {
      if (key === "z") e.shiftKey ? this.redo() : this.undo();
      else if (key === "y") this.redo();
      else if (key === "a") {
        this.#tools.value = "select";
        this.#choose(this.#scopeItems());
        this.#show();
      } else if (key === "c") this.#copy();
      else if (key === "x") {
        this.#copy();
        if (this.#chosen.length) this.#remove();
      } else if (key === "v") this.#paste();
      else if (key === "d") this.#duplicate();
      else if (key === "g") e.shiftKey ? this.#ungroup() : this.#group();
      else if (key === "+" || key === "=") this.#view.zoomBy(1.5);
      else if (key === "-") this.#view.zoomBy(1 / 1.5);
      else if (key === "0") this.#view.fit();
      else return;
      return done();
    }
    if (e.altKey) return;
    const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if ((key === "delete" || key === "backspace") && this.#chosen.length) this.#remove();
    else if (key === "enter" && this.#corners && !isOnButton) this.#closePolygon();
    else if (key === "escape") {
      if (this.#start || this.#corners) this.#cancel();
      else if (this.#tools.value !== "select") this.#tools.value = "select";
      else if (this.#chosen.length) this.#choose([]);
      else this.#scope = this.#outer();
      this.#show();
    } else if (arrow && this.#points?.chosen && !isOnButton) {
      const { paths, chosen: [i, j], e: shape } = this.#points, node = paths[i].nodes[j], back = this.#matrix(shape).inverse(), step = e.shiftKey ? 10 : 1, a = through(back, 0, 0), b = through(back, arrow[0] * step, arrow[1] * step), by = q => q && [q[0] + b.x - a.x, q[1] + b.y - a.y];
      Object.assign(node, { x: node.x + b.x - a.x, y: node.y + b.y - a.y, in: by(node.in), out: by(node.out) });
      this.#writePoints();
      this.#commit();
    } else if (arrow && this.#chosen.length && !isOnButton) this.#change(new DOMMatrix().translate(...arrow.map(n => n * (e.shiftKey ? 10 : 1))));
    else if (KEYS[key] && !e.shiftKey) this.#tools.value = KEYS[key];
    else return;
    done();
  }

  // ---- what one sees

  #show() {
    const f = this.#fields, any = this.#chosen.length > 0, tool = this.#tools.value, leaf = any ? this.#leaves(this.#chosen[0]).find(e => e.localName !== "image") : null;
    if (leaf && !this.#painting) {
      const s = getComputedStyle(leaf), m = this.#matrix(leaf);
      f.hasFill.checked = s.fill !== "none";
      f.hasStroke.checked = s.stroke !== "none";
      f.fill.value = hex(s.fill) ?? pen.fill;
      f.stroke.value = hex(s.stroke) ?? pen.stroke;
      f.width.value = s.stroke === "none" || !m ? pen.width : Math.round(parseFloat(s.strokeWidth) * scaleOf(m) * 100) / 100;
    } else if (!this.#painting) {
      f.hasFill.checked = pen.hasFill;
      f.hasStroke.checked = pen.hasStroke;
      f.fill.value = pen.fill;
      f.stroke.value = pen.stroke;
      f.width.value = pen.width;
    }
    f.opacity.value = any ? Math.round(Number(getComputedStyle(this.#chosen[0]).opacity) * 100) : 100;
    f.opacity.parentElement.hidden = !any;
    f.paints.hidden = tool === "centre";
    f.centres.hidden = tool !== "centre";
    if (tool === "centre") for (const [i, key] of ["x", "y"].entries()) f["centre" + key].value = this.#centreNow()[i];
    this.#undo.disabled = !this.#history?.canUndo;
    this.#redo.disabled = !this.#history?.canRedo;
    for (const b of [f.copy, f.remove, f.front, f.up, f.down, f.back]) b.disabled = !any;
    f.group.disabled = this.#chosen.length < 2;
    f.ungroup.disabled = !this.#chosen.some(e => e.localName === "g");
    this.#tell();
    this.#view.redraw();
  }
  #tell() {
    const T = this.#T, tool = this.#tools.value, [w, h] = this.#size.map(n => Math.round(n * 10) / 10), b = this.#chosen.length ? this.#around(this.#chosen) : null;
    const hint = this.#start?.degrees !== undefined ? `${this.#start.degrees}°` : this.#notes || { points: this.#points ? T.pointsHint : T.pointsNone, polygon: T.polygonHint, text: T.textHint, centre: T.centreHint, pencil: T.pencilHint }[tool]
      || (tool !== "select" ? "" : b ? T.selected(Math.round(b.width), Math.round(b.height)) : this.#scope !== this.#outer() ? T.inGroup : this.#scopeItems().length ? T.shapeHint : T.emptyDrawing);
    this.#status.textContent = `${w} × ${h}${hint ? " · " + hint : ""}`;
  }
  #draw(c, pixel) {
    const [x, y, w, h] = this.#box, { zoom, canvas } = this.#view, corner = this.#view.toWindow(0, 0), place = canvas.getBoundingClientRect(), ratio = devicePixelRatio || 1;
    Object.assign(this.#art.style, { left: `${corner[0] - place.left}px`, top: `${corner[1] - place.top}px`, width: `${w * zoom}px`, height: `${h * zoom}px` });
    // what is outside of the page is not part of the picture
    c.save();
    const [left, top, right, bottom] = [(place.left - corner[0]) / zoom, (place.top - corner[1]) / zoom, (place.right - corner[0]) / zoom, (place.bottom - corner[1]) / zoom];
    c.beginPath();
    c.rect(left, top, right - left, bottom - top);
    c.rect(0, 0, w, h);
    c.globalAlpha = 0.7;
    c.fillStyle = getComputedStyle(canvas.parentElement).backgroundColor;
    c.fill("evenodd");
    c.globalAlpha = 1;
    c.strokeStyle = "#8888";
    c.lineWidth = pixel;
    c.strokeRect(0, 0, w, h);
    c.translate(-x, -y);
    const blue = "#0678d6", dot = (at, size, isFull, isRound) => {
      c.beginPath();
      if (isRound) c.arc(at.x, at.y, size * pixel, 0, 7);
      else c.rect(at.x - size * pixel, at.y - size * pixel, 2 * size * pixel, 2 * size * pixel);
      c.fillStyle = isFull ? blue : "#fff";
      c.fill();
      c.strokeStyle = blue;
      c.lineWidth = 1.5 * pixel;
      c.stroke();
    }, line = (a, b, colour = blue) => {
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.strokeStyle = colour;
      c.lineWidth = pixel;
      c.stroke();
    };
    if (this.#tools.value === "select" && this.#chosen.length) {
      const outline = ({ matrix: m, box: b }) => {
        const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(q => through(m, ...q));
        corners.forEach((q, i) => line(q, corners[(i + 1) % 4]));
      }, frame = this.#frame();
      if (this.#chosen.length > 1) for (const e of this.#chosen) {
        const matrix = this.#matrix(e), box = this.#boxIn(e);
        if (matrix && box) outline({ matrix, box });
      }
      if (frame) outline(frame);
      if (!this.#start?.isFar) for (const h of this.#handles(pixel)) {
        if (h.from) line(h.from, h);
        dot(h, h.id === "turn" ? 5 : 4, false, h.id === "turn");
      }
    }
    if (this.#points) {
      const dots = this.#dots();
      for (const d of dots) if (d.side) line(d, through(this.#matrix(this.#points.e), d.node.x, d.node.y));
      for (const d of dots) dot(d, d.side ? 3.5 : 4.5, d.isChosen, !!d.side);
    }
    if (this.#corners?.length) {
      const all = this.#mouse ? [...this.#corners, this.#mouse] : this.#corners;
      all.forEach((q, i) => i && line(all[i - 1], q));
      this.#corners.forEach((q, i) => dot(q, 4, i === 0));
    }
    if (this.#draft?.area) drawFrame(c, ...Object.values(this.#draft.area), pixel);
    if (this.#tools.value === "centre") {
      const k = this.#unit(), [cx, cy] = this.#centreNow(), at = { x: x + cx * k, y: y + cy * k }, r = 11 * pixel;
      for (const [colour, width] of [["#fff", 4], ["#d6336c", 2]]) {
        c.beginPath();
        c.arc(at.x, at.y, 6 * pixel, 0, 7);
        c.moveTo(at.x - r, at.y);
        c.lineTo(at.x + r, at.y);
        c.moveTo(at.x, at.y - r);
        c.lineTo(at.x, at.y + r);
        c.strokeStyle = colour;
        c.lineWidth = width * pixel;
        c.stroke();
      }
    }
    c.restore();
  }

  // ---- for the IDE

  /** Shown again. */
  refresh() {
    const centre = this.#options.centre?.read() ?? null;
    if (String(centre) !== String(this.#centre)) {
      this.#centre = centre;
      this.#history.state = { ...this.#history.state, centre };
    }
    this.#show();
  }
  async flush() { }
  hide() { this.#cancel(); }
  get view() { return this.#view; }
  destroy() { this.#view.destroy(); }
}

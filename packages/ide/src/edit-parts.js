// What the editors for pictures, sounds and maps share: buttons, questions, undo, and a surface that can be zoomed and moved.
import { openMenu } from "./menu.js";
const PATHS = {
  menu: "M5 12h.01M12 12h.01M19 12h.01", left: "M19 12H5M11 6l-6 6 6 6", right: "M5 12h14M13 6l6 6-6 6", layers: "M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5", merge: "M5 4h14v5H5zM5 19h14M12 9v7M9 13.500l3 3 3-3", frames: "M3 7h12v12H3zM7 4h13v12", slice: "M4 4h16v16H4zM9 4v16M15 4v16M4 9h16M4 15h16", facing: "M4 12h15M13 6l6 6-6 6",
  film: "M4 4h16v16H4zM8 4v16M16 4v16M4 9.300h4M4 14.700h4M16 9.300h4M16 14.700h4",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", "eye-off": "M4 4l16 16M9.5 5.4C15 4 20 8 22 12a15 15 0 0 1-2.6 3.5M6 7.200C4 8.600 2.700 10.500 2 12c2 4 6 7 10 7a10 10 0 0 0 4.500-1.100", copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  "fold-blocks": "M12 6l-6 6 6 6M19 6l-6 6 6 6", undo: "M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3", redo: "M15 5l5 5-5 5M20 10H10a6 6 0 0 0 0 12h3", bigger: "M12 5v14M5 12h14", smaller: "M5 12h14", fit: "M4 9V4h5M20 9V4h-5M20 15v5h-5M4 15v5h5",
  grid: "M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16", code: "M8 7l-5 5 5 5M16 7l5 5-5 5", remove: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", close: "M6 6l12 12M18 6L6 18", add: "M12 5v14M5 12h14", up: "M12 19V5M6 11l6-6 6 6", down: "M12 5v14M6 13l6 6 6-6", rename: "M4 20h4L20 8l-4-4L4 16z",
  select: "M4 8V4h4M12 4h2M18 4h2v4M20 12v2M20 18v2h-4M12 20h-2M6 20H4v-4M4 12v-2", pencil: "M4 20h4L20 8l-4-4L4 16z", eraser: "M9 20l-6-6L13 4l7 7-9 9zM8 9l7 7M9 20h11", fill: "M10 3l9 9-7 7-8-8 7-7M4 12h14M20 16c2 3 1.5 5 0 5s-2-2 0-5", line: "M5 19L19 5",
  rectangle: "M4 6h16v12H4z", ellipse: "M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z", text: "M5 7V4h14v3M12 4v16M9 20h6", picker: "M14 6l4 4M12 8l4 4-8 8H4v-4zM15 5l2-2 4 4-2 2z", hitbox: "M12 3l8 6-3 11H7L4 9z", centre: "M12 3v6M12 15v6M3 12h6M15 12h6M12 11v2M11 12h2",
  flipX: "M12 3v18M9 7L3 17h6zM15 7l6 10h-6z", flipY: "M3 12h18M7 9L17 3v6zM7 15l10 6v-6z", turn: "M20 5v5h-5M19.5 10A8 8 0 1 0 20 14", size: "M4 4h9v9H4zM20 12v8h-8M15 15l5 5", crop: "M7 2v15h15M2 7h15v15",
  play: "M7 4l13 8-13 8z", pause: "M8 5v14M16 5v14", start: "M6 5v14M19 5L9 12l10 7z", loop: "M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1", record: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z", stop: "M6 6h12v12H6z",
  "new-rectangle": "M4 5h16v14H4zM12 9v6M9 12h6", "add-tiles": "M3 3h12v12H3zM9 3v12M3 9h12M19 15v6M16 18h6", "add-objects": "M4 4l9 4-4 1.5L7.5 14zM17 13v8M13 17h8",
  nodes: "M5 5h4v4H5zM15 15h4v4h-4zM9 7c7 0 0 10 6 10", front: "M12 20V9M7 14l5-5 5 5M5 4h14", back: "M12 4v11M7 10l5 5 5-5M5 20h14",
  group: "M4 4h16v16H4zM7.500 7.500h5v5h-5zM11.500 11.500h5v5h-5z", ungroup: "M3 3h9v9H3zM12 12h9v9h-9z",
  arrow: "M6 3l13 8-6 1.5L10 19z", point: "M12 21c5-6 7-9 7-12a7 7 0 0 0-14 0c0 3 2 6 7 12zM12 7v4",
};

export function make(name, properties = {}, ...children) {
  const e = document.createElement(name);
  for (const [key, value] of Object.entries(properties)) {
    if (key === "style") e.style.cssText = value;
    else if (key === "data") Object.assign(e.dataset, value);
    else e[key] = value;
  }
  e.append(...children.filter(c => c !== null && c !== undefined));
  return e;
}

/** A button with an icon; `text` also shows the label. */
export function button(icon, label, onclick, { text = false } = {}) {
  const b = make("button", { type: "button", onclick, title: label, ariaLabel: label, className: text ? "wide" : "" });
  b.innerHTML = icon ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[icon]}"/></svg>` : "";
  if (text) b.append(make("span", {}, label));
  return b;
}
export const gap = () => make("i", { className: "gap" });

/** Buttons of which one is pressed: [[id, icon, label]]. */
export class Choice {
  #buttons = new Map(); #value; #onChange;
  constructor(entries, value, onChange) {
    this.#onChange = onChange;
    for (const [id, icon, label] of entries) this.#buttons.set(id, button(icon, label, () => { this.value = id; }));
    for (const [id, b] of this.#buttons) b.dataset.tool = id;
    this.#value = value;
    this.#show();
  }
  get elements() { return [...this.#buttons.values()]; }
  get value() { return this.#value; }
  set value(id) {
    if (id === this.#value || !this.#buttons.has(id)) return;
    const before = this.#value;
    this.#value = id;
    this.#show();
    this.#onChange(id, before);
  }
  #show() { for (const [id, b] of this.#buttons) b.ariaPressed = String(id === this.#value); }
}

/** A named button that opens a menu; `entries()` as for openMenu. */
export function menuButton(label, entries) {
  const b = button(null, label, () => {
    const box = b.getBoundingClientRect();
    openMenu(b.getRootNode(), box.left, box.bottom + 3, entries());
  }, { text: true });
  b.classList.add("menu-button");
  b.ariaHasPopup = "menu";
  b.insertAdjacentHTML("beforeend", `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>`);
  return b;
}
/** The line below an editor: what it has to say, and at the end, always in the same place, how the content is seen. `controls`: more buttons for that. */
export const foot = (T, status, { smaller, bigger, fit }, ...controls) => make("div", { className: "tool-foot" }, make("div", { className: "tool-status" }, status),
  make("div", { className: "view-controls", role: "group", ariaLabel: T.viewControls }, ...controls, button("smaller", T.smaller, smaller), button("bigger", T.bigger, bigger), button("fit", T.fit, fit)));

/**
 * A dialog with fields: { name, label, type: "number" | "text" | "checkbox" | "select", value, min, max, options: [[value, label]] }.
 * Resolves to { name: value }, or null if cancelled.
 */
export function askFields(parent, { title, fields, ok, cancel }) {
  const inputs = fields.map(f => {
    const input = f.type === "select" ? make("select", {}, ...f.options.map(([value, label]) => make("option", { value }, label))) : make("input", { type: f.type, autocomplete: "off" });
    if (f.type === "number") Object.assign(input, { min: f.min ?? "", max: f.max ?? "", step: 1, required: true });
    if (f.type === "checkbox") input.checked = f.value;
    else input.value = f.value;
    return input;
  });
  const dialog = make("dialog", { className: "fields" }, make("form", { method: "dialog" }, make("b", {}, title),
    ...fields.map((f, i) => f.type === "checkbox" ? make("label", { className: "check" }, inputs[i], " " + f.label) : make("label", {}, make("span", {}, f.label), inputs[i])),
    make("div", { className: "choices" }, make("button", { type: "button", onclick: () => dialog.close() }, cancel), make("button", { className: "main", value: "ok" }, ok))));
  dialog.addEventListener("keydown", e => e.stopPropagation());
  parent.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue !== "ok" ? null : Object.fromEntries(fields.map((f, i) => [f.name, f.type === "checkbox" ? inputs[i].checked : f.type === "number" ? Math.round(inputs[i].valueAsNumber) : inputs[i].value])));
    };
    dialog.showModal();
    inputs[0]?.select?.();
  });
}

/** States that never change, with the way back. `sizeOf`: bytes of a state; old ones are dropped when there are too many. */
export class History {
  #past = []; #future = []; #sizeOf;
  constructor(state, sizeOf = () => 1) {
    this.state = state;
    this.#sizeOf = sizeOf;
  }
  push(state) {
    this.#past.push(this.state);
    this.#future = [];
    this.state = state;
    let size = 0, keep = this.#past.length;
    while (keep > 0 && (size += this.#sizeOf(this.#past[keep - 1])) < 2e8) keep--;
    // at least one step back is always possible
    this.#past.splice(0, Math.min(Math.max(keep, this.#past.length - 200), this.#past.length - 1));
  }
  get canUndo() { return this.#past.length > 0; }
  get canRedo() { return this.#future.length > 0; }
  undo() {
    if (!this.canUndo) return false;
    this.#future.push(this.state);
    this.state = this.#past.pop();
    return true;
  }
  redo() {
    if (!this.canRedo) return false;
    this.#past.push(this.state);
    this.state = this.#future.pop();
    return true;
  }
}

/** Whether keys belong to a field and not to the editor. */
export const isTyping = e => /^(input|select|textarea)$/.test(e.composedPath()[0]?.localName) && !["checkbox", "range", "color"].includes(e.composedPath()[0].type);

/**
 * A canvas on which something larger or smaller is shown. The wheel moves it, Ctrl + wheel and two fingers zoom,
 * the middle button or the space bar moves it as well. `draw(c, pixel)`: in units of the content; `pixel` is the size of a screen pixel.
 * `down`, `move`, `up` get a point of the content and the event, `hover` a point or null, `cancel` takes back what `down` began.
 */
export class View {
  #options; #width = 1; #height = 1; #zoom = 1; #x = 0; #y = 0; #isFitted = true; #frame = 0; #fingers = new Map(); #pinch = null; #mode = null; #space = false; #watch; #isLate = false;

  constructor(options) {
    this.#options = options;
    const canvas = this.canvas = make("canvas", { className: "surface", tabIndex: 0, ariaLabel: options.label });
    this.#watch = new ResizeObserver(() => {
      // not under a finger: what it drags would jump
      if (this.#fingers.size) this.#isLate = true;
      else if (this.#isFitted) this.fit();
      this.redraw();
    });
    this.#watch.observe(canvas);
    const position = e => {
      const box = canvas.getBoundingClientRect();
      return [e.clientX - box.left, e.clientY - box.top];
    };
    const point = e => {
      const [x, y] = position(e);
      return { x: (x - this.#x) / this.#zoom, y: (y - this.#y) / this.#zoom };
    };
    canvas.onpointerdown = e => {
      canvas.focus({ preventScroll: true });
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch { } // a simulated pointer
      this.#fingers.set(e.pointerId, position(e));
      if (this.#fingers.size === 2) {
        if (this.#mode === "tool") options.cancel?.();
        this.#mode = "pinch";
        this.#pinch = this.#between();
      } else if (this.#fingers.size === 1) {
        this.#mode = e.button === 1 || this.#space ? "pan" : "tool";
        if (this.#mode === "tool") options.down?.(point(e), e);
      }
    };
    canvas.onpointermove = e => {
      const finger = this.#fingers.get(e.pointerId);
      if (!finger || !this.#mode) {
        if (!this.#fingers.size) options.hover?.(point(e), e);
        return;
      }
      if (this.#mode === "tool") {
        options.hover?.(point(e), e);
        const all = e.getCoalescedEvents?.() ?? [];
        for (const one of all.length ? all : [e]) options.move?.(point(one), one);
      }
      const now = position(e);
      this.#fingers.set(e.pointerId, now);
      if (this.#mode === "pan") this.#moveBy(now[0] - finger[0], now[1] - finger[1]);
      else if (this.#mode === "pinch" && this.#fingers.size === 2) {
        const before = this.#pinch, after = this.#pinch = this.#between();
        this.#moveBy(after.x - before.x, after.y - before.y);
        this.zoomBy(after.distance / before.distance, after.x, after.y);
      }
    };
    const end = isDone => e => {
      if (!this.#fingers.delete(e.pointerId)) return;
      if (this.#mode === "tool") isDone ? options.up?.(point(e), e) : options.cancel?.();
      if (this.#mode !== "pinch" || !this.#fingers.size) this.#mode = null;
      if (this.#fingers.size || !this.#isLate) return;
      this.#isLate = false;
      if (this.#isFitted) this.fit();
    };
    canvas.onpointerup = end(true);
    canvas.onpointercancel = end(false);
    canvas.onpointerleave = () => { if (!this.#fingers.size) options.hover?.(null); };
    canvas.oncontextmenu = e => e.preventDefault();
    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 30 : 1;
      if (e.ctrlKey || e.metaKey) this.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * unit)) / 180), ...position(e));
      else this.#moveBy(-e.deltaX * unit, -e.deltaY * unit);
    }, { passive: false });
    canvas.addEventListener("keydown", e => {
      if (e.key !== " ") return;
      e.preventDefault();
      this.#space = true;
    });
    canvas.addEventListener("keyup", e => { if (e.key === " ") this.#space = false; });
    canvas.addEventListener("blur", () => { this.#space = false; });
  }

  #between() {
    const [a, b] = this.#fingers.values();
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, distance: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  }

  #moveBy(dx, dy) {
    this.#isFitted = false;
    const { clientWidth: w, clientHeight: h } = this.canvas, edge = 40;
    this.#x = Math.max(edge - this.#width * this.#zoom, Math.min(w - edge, this.#x + dx));
    this.#y = Math.max(edge - this.#height * this.#zoom, Math.min(h - edge, this.#y + dy));
    this.redraw();
  }

  get zoom() { return this.#zoom; }
  zoomBy(factor, x = this.canvas.clientWidth / 2, y = this.canvas.clientHeight / 2) {
    const zoom = Math.max(0.05, Math.min(64, this.#zoom * factor)), f = zoom / this.#zoom;
    this.#zoom = zoom;
    this.#x = x - (x - this.#x) * f;
    this.#y = y - (y - this.#y) * f;
    this.#moveBy(0, 0);
  }

  /** Brings a point of the content to the middle. */
  goTo(x, y) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.#x = w / 2 - x * this.#zoom;
    this.#y = h / 2 - y * this.#zoom;
    this.#moveBy(0, 0);
  }

  /** The size of the content. */
  resize(width, height) {
    if (width === this.#width && height === this.#height) return;
    this.#width = width;
    this.#height = height;
    this.fit();
  }

  fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const zoom = Math.min((w - 20) / this.#width, (h - 20) / this.#height, 40);
    this.#zoom = Math.max(0.05, zoom > 1 ? Math.floor(zoom) : zoom);
    this.#x = Math.round((w - this.#width * this.#zoom) / 2);
    this.#y = Math.round((h - this.#height * this.#zoom) / 2);
    this.#isFitted = true;
    this.redraw();
  }

  /** Where a point of the content is in the window; for tests and menus. */
  toWindow(x, y) {
    const box = this.canvas.getBoundingClientRect();
    return [box.left + this.#x + x * this.#zoom, box.top + this.#y + y * this.#zoom];
  }

  /** The point of the content under a point of the window. */
  fromWindow(x, y) {
    const box = this.canvas.getBoundingClientRect();
    return { x: (x - box.left - this.#x) / this.#zoom, y: (y - box.top - this.#y) / this.#zoom };
  }

  redraw() {
    this.#frame ||= requestAnimationFrame(() => {
      this.#frame = 0;
      const { canvas } = this, ratio = devicePixelRatio || 1, w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      const c = canvas.getContext("2d");
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      c.setTransform(this.#zoom * ratio, 0, 0, this.#zoom * ratio, Math.round(this.#x * ratio), Math.round(this.#y * ratio));
      c.imageSmoothingEnabled = this.#zoom < 1;
      this.#options.draw(c, 1 / this.#zoom);
    });
  }

  destroy() {
    this.#watch.disconnect();
    cancelAnimationFrame(this.#frame);
  }
}

let chequers = null;
/** The background of transparent pictures; its squares keep their size on the screen. */
export function drawChequers(c, width, height, pixel) {
  if (!chequers) {
    chequers = make("canvas", { width: 16, height: 16 });
    const k = chequers.getContext("2d");
    k.fillStyle = "#fff";
    k.fillRect(0, 0, 16, 16);
    k.fillStyle = "#dcdfe4";
    k.fillRect(0, 0, 8, 8);
    k.fillRect(8, 8, 8, 8);
  }
  const pattern = c.createPattern(chequers, "repeat");
  pattern.setTransform(new DOMMatrix().scale(pixel));
  c.fillStyle = pattern;
  c.fillRect(0, 0, width, height);
}

/** A dashed frame that is visible on every colour. */
export function drawFrame(c, x, y, w, h, pixel) {
  c.lineWidth = pixel;
  c.setLineDash([]);
  c.strokeStyle = "#fff";
  c.strokeRect(x, y, w, h);
  c.setLineDash([4 * pixel, 4 * pixel]);
  c.strokeStyle = "#000";
  c.strokeRect(x, y, w, h);
  c.setLineDash([]);
}

/** Copies code and says so. */
export async function copyCode(code, say, T) {
  try {
    await navigator.clipboard.writeText(code);
    say(T.codeCopied(code));
  } catch { say(code); }
}
/** "bee-1.png" becomes "bee-1", for the names of costumes and sounds. */
export const stem = path => path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
export const javaString = text => JSON.stringify(text);

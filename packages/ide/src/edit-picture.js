// The editor for pictures: costumes and backdrops, pixel by pixel.
import { Choice, History, View, askFields, button, copyCode, drawChequers, drawFrame, gap, isTyping, javaString, make, stem } from "./edit-parts.js";
import { Stroke, blank, clear, copyOf, cut, fill, flipX, flipY, paste, scale, turn } from "./pixels.js";

const KEYS = { m: "select", b: "pencil", e: "eraser", g: "fill", l: "line", r: "rectangle", o: "ellipse", t: "text", i: "picker" };
const COLOURS = ["#000000", "#5c6370", "#a9b0ba", "#ffffff", "#e03131", "#ff8f1f", "#ffd43b", "#4cbf56", "#1f7a3a", "#4c97ff", "#1d4ed8", "#855cd6", "#d65cd6", "#ffc9a3", "#a0643c", "#5b3416"];
const SIZES = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48];
export const LARGEST = 4096;
let clipboard = null;

const canvasOf = p => {
  const canvas = make("canvas", { width: p.width, height: p.height });
  canvas.getContext("2d").putImageData(new ImageData(p.data, p.width, p.height), 0, 0);
  return canvas;
};
export async function encode(p) {
  const blob = await new Promise(resolve => canvasOf(p).toBlob(resolve, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}
export function pixelsOf(image, width = image.width, height = image.height) {
  const c = make("canvas", { width, height }).getContext("2d", { willReadFrequently: true });
  c.drawImage(image, 0, 0, width, height);
  return { width, height, data: c.getImageData(0, 0, width, height).data };
}
const toHex = ([r, g, b]) => "#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join("");

export class PictureEditor {
  #T; #options; #history; #picture; #shown; #view; #tools; #floating = null; #area = null; #stroke = null; #start = null; #last = null; #mouse = null;
  #colour = [0, 0, 0, 255]; #size = 1; #hitbox = []; #corner = -1; #centre = null; #hasGrid = true; #saving = Promise.resolve(); #isDestroyed = false;
  #fields = {}; #status; #undo; #redo;

  /** `bytes`: a PNG; `onChange(bytes)`: after each change; `ask(label, value)`: a text or null; `codePath`: the path as a program names it. */
  static async open(bytes, options) {
    const image = await createImageBitmap(new Blob([bytes]));
    if (image.width > LARGEST || image.height > LARGEST) throw new Error("too large");
    return new PictureEditor(pixelsOf(image), options);
  }

  constructor(picture, options) {
    const T = this.#T = options.T;
    this.#options = options;
    this.#history = new History(copyOf(picture), s => s.data.length);
    this.#picture = picture;
    this.#view = new View({
      label: T.picture, draw: (c, pixel) => this.#draw(c, pixel), down: (p, e) => this.#down(p, e), move: (p, e) => this.#move(p, e), up: () => this.#up(), cancel: () => this.#cancel(),
      hover: p => {
        this.#mouse = p && { x: Math.floor(p.x), y: Math.floor(p.y) };
        this.#tell();
        this.#view.redraw();
      },
    });
    this.#tools = new Choice([["select", "select", T.select], ["pencil", "pencil", T.pencil], ["eraser", "eraser", T.eraser], ["fill", "fill", T.fill], ["line", "line", T.line], ["rectangle", "rectangle", T.rectangle], ["ellipse", "ellipse", T.ellipse], ["text", "text", T.text], ["picker", "picker", T.picker], ["hitbox", "hitbox", T.hitbox], ["centre", "centre", T.centre]]
      .map(([id, icon, label]) => [id, icon, label + (Object.entries(KEYS).find(k => k[1] === id) ? ` (${Object.entries(KEYS).find(k => k[1] === id)[0].toUpperCase()})` : "")]), "pencil", () => {
      this.#drop();
      this.#area = null;
      this.#buttons();
      this.#tell();
    });
    const f = this.#fields, step = action => () => {
      action();
      this.#view.canvas.focus({ preventScroll: true });
    };
    f.colour = make("input", { type: "color", title: T.colour, ariaLabel: T.colour, oninput: () => this.#setColour([...[1, 3, 5].map(i => parseInt(f.colour.value.slice(i, i + 2), 16)), this.#colour[3] || 255]) });
    f.alpha = make("input", { type: "range", min: 0, max: 255, value: 255, title: T.opacity, ariaLabel: T.opacity, oninput: () => this.#setColour([...this.#colour.slice(0, 3), Number(f.alpha.value)]) });
    f.size = make("select", { title: T.brush, ariaLabel: T.brush, onchange: () => { this.#size = Number(f.size.value); } }, ...SIZES.map(n => make("option", { value: n }, `${n} px`)));
    f.filled = make("input", { type: "checkbox" });
    const swatches = make("div", { className: "swatches" }, ...COLOURS.map(c => make("button", { type: "button", style: `background:${c}`, title: c, ariaLabel: c, onclick: () => this.#setColour([...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), 255]) })));
    f.code = button("code", T.copyCode, () => this.#copyCode(), { text: true });
    f.crop = button("crop", T.crop, step(() => this.#crop()));
    this.#undo = button("undo", T.undo, step(() => this.undo()));
    this.#redo = button("redo", T.redo, step(() => this.redo()));
    f.grid = button("grid", T.grid, step(() => {
      this.#hasGrid = !this.#hasGrid;
      f.grid.ariaPressed = String(this.#hasGrid);
      this.#view.redraw();
    }));
    f.grid.ariaPressed = "true";
    this.#status = make("span", { role: "status" });
    this.element = make("section", { className: "tool picture-editor", onkeydown: e => this.#key(e) },
      make("div", { className: "tool-bar" }, this.#undo, this.#redo, gap(), button("flipX", T.flipX, step(() => this.#transform(flipX))), button("flipY", T.flipY, step(() => this.#transform(flipY))), button("turn", T.turn, step(() => this.#transform(turn))),
        button("size", T.resize, () => this.#resize()), f.crop, gap(), button("smaller", T.smaller, step(() => this.#view.zoomBy(1 / 1.5))), button("bigger", T.bigger, step(() => this.#view.zoomBy(1.5))), button("fit", T.fit, step(() => this.#view.fit())), f.grid, make("span", { className: "space" }), f.code),
      make("div", { className: "tool-bar options" }, f.colour, f.alpha, swatches, f.size, make("label", {}, f.filled, " " + T.filled)),
      make("div", { className: "tool-middle" }, make("div", { className: "tool-rail", role: "toolbar", ariaLabel: T.tools }, ...this.#tools.elements), this.#view.canvas),
      make("div", { className: "tool-status" }, this.#status));
    this.element.addEventListener("paste", e => this.#pasteFrom(e));
    this.#setColour(this.#colour);
    this.#refresh();
    this.#buttons();
    this.#tell();
  }

  // ---- state

  #refresh() {
    this.#shown = canvasOf(this.#picture);
    this.#view.resize(this.#picture.width, this.#picture.height);
    this.#view.redraw();
  }

  /** Keeps the picture as a step that can be undone, and hands it on. */
  #commit() {
    this.#history.push(copyOf(this.#picture));
    this.#changed();
  }

  #changed() {
    this.#refresh();
    this.#buttons();
    this.#tell();
    const picture = this.#history.state;
    this.#saving = this.#saving.then(async () => {
      if (picture !== this.#history.state) return; // there is a newer one
      const bytes = await encode(picture);
      if (!this.#isDestroyed) this.#options.onChange(bytes);
    });
  }

  /** Resolves when `onChange` has got the picture as it is now. */
  async flush() {
    this.#drop();
    for (let now; now !== this.#saving;) await (now = this.#saving);
  }

  #buttons() {
    const tool = this.#tools.value;
    this.#undo.disabled = !this.#history.canUndo && !this.#floating;
    this.#redo.disabled = !this.#history.canRedo;
    this.#fields.crop.disabled = !this.#area;
    this.#fields.filled.parentElement.hidden = !["rectangle", "ellipse"].includes(tool);
    this.#fields.code.disabled = tool === "hitbox" ? this.#hitbox.length < 3 : tool === "centre" && !this.#centre;
  }

  #tell(text) {
    const { width, height } = this.#picture, m = this.#mouse, a = this.#area, tool = this.#tools.value, hint = { hitbox: this.#T.hitboxHint, centre: this.#T.centreHint, text: this.#T.textHint }[tool];
    this.#status.textContent = text ?? [`${width} × ${height}`, m && m.x >= 0 && m.y >= 0 && m.x < width && m.y < height ? `x ${m.x}, y ${m.y}` : null, a ? this.#T.selected(a.w, a.h) : null, hint].filter(Boolean).join("  ·  ");
  }

  #setColour(colour) {
    this.#colour = colour;
    this.#fields.colour.value = toHex(colour);
    this.#fields.alpha.value = colour[3];
    this.#fields.alpha.style.setProperty("--colour", toHex(colour));
  }

  undo() {
    if (this.#floating) {
      // what was moved goes back to where it was
      this.#floating = this.#area = null;
      this.#picture = copyOf(this.#history.state);
      this.#refresh();
      this.#buttons();
      return;
    }
    if (this.#history.undo()) this.#restore();
  }
  redo() {
    this.#drop();
    if (this.#history.redo()) this.#restore();
  }
  #restore() {
    this.#area = null;
    this.#picture = copyOf(this.#history.state);
    this.#changed();
  }

  // ---- the selection. While it is moved, its pixels float above the picture.

  #lift() {
    if (this.#floating || !this.#area) return;
    const { x, y, w, h } = this.#area;
    this.#floating = this.#asFloating(cut(this.#picture, x, y, w, h));
    clear(this.#picture, x, y, w, h);
    this.#refresh();
    this.#buttons();
  }
  #asFloating(picture) { return { picture, shown: canvasOf(picture) }; }

  /** Puts the floating pixels down where they are. */
  #drop() {
    if (!this.#floating) return;
    paste(this.#picture, this.#floating.picture, this.#area.x, this.#area.y);
    this.#floating = null;
    this.#commit();
  }

  /** Lets a picture float in the middle of what is there. */
  #float(picture, x = 0, y = 0) {
    this.#tools.value = "select";
    this.#drop();
    this.#floating = this.#asFloating(picture);
    this.#area = { x, y, w: picture.width, h: picture.height };
    this.#buttons();
    this.#tell();
    this.#view.redraw();
  }

  #copy() {
    if (!this.#area) return false;
    const { x, y, w, h } = this.#area;
    clipboard = this.#floating ? copyOf(this.#floating.picture) : cut(this.#picture, x, y, w, h);
    encode(clipboard).then(bytes => navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([bytes], { type: "image/png" }) })])).catch(() => { }); // for other programs
    return true;
  }

  #delete() {
    if (!this.#area) return;
    if (this.#floating) this.#floating = null;
    else clear(this.#picture, this.#area.x, this.#area.y, this.#area.w, this.#area.h);
    this.#area = null;
    this.#commit();
  }

  async #pasteFrom(e) {
    if (isTyping(e)) return;
    e.preventDefault();
    const file = [...e.clipboardData.files].find(f => f.type.startsWith("image/"));
    let picture = clipboard && copyOf(clipboard);
    if (file) {
      const image = await createImageBitmap(file).catch(() => null);
      if (image && image.width <= LARGEST && image.height <= LARGEST) picture = pixelsOf(image);
    }
    if (picture && !this.#isDestroyed) this.#float(picture);
  }

  #crop() {
    if (!this.#area) return;
    this.#drop();
    const { x, y, w, h } = this.#area, x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.#picture.width, x + w), y1 = Math.min(this.#picture.height, y + h);
    this.#area = null;
    if (x1 <= x0 || y1 <= y0) return;
    this.#picture = cut(this.#picture, x0, y0, x1 - x0, y1 - y0);
    this.#commit();
  }

  /** Flips or turns the selection, or the whole picture. */
  #transform(change) {
    if (!this.#area) {
      this.#picture = change(this.#picture);
      return this.#commit();
    }
    this.#lift();
    const picture = change(this.#floating.picture), { x, y, w, h } = this.#area;
    this.#floating = this.#asFloating(picture);
    this.#area = { x: x + Math.floor((w - picture.width) / 2), y: y + Math.floor((h - picture.height) / 2), w: picture.width, h: picture.height };
    this.#view.redraw();
  }

  async #resize() {
    this.#drop();
    const T = this.#T, { width, height } = this.#picture;
    const answer = await askFields(this.element, { title: T.resize, ok: T.ok, cancel: T.cancel, fields: [{ name: "width", label: T.width, type: "number", value: width, min: 1, max: LARGEST }, { name: "height", label: T.height, type: "number", value: height, min: 1, max: LARGEST }, { name: "scale", label: T.scaleContent, type: "checkbox", value: false }] });
    if (!answer || answer.width === width && answer.height === height) return;
    this.#area = null;
    this.#picture = answer.scale ? scale(this.#picture, answer.width, answer.height) : cut(this.#picture, 0, 0, answer.width, answer.height);
    this.#commit();
  }

  // ---- tools

  #down(p, e) {
    const x = Math.floor(p.x), y = Math.floor(p.y), tool = e.altKey ? "picker" : this.#tools.value, { width, height } = this.#picture, isInside = x >= 0 && y >= 0 && x < width && y < height;
    this.#start = this.#last = { x, y };
    if (tool === "select") {
      const a = this.#area;
      if (a && x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h) this.#start = { x, y, area: { ...a } };
      else {
        this.#drop();
        this.#area = null;
      }
    } else if (tool === "picker") {
      if (isInside) this.#setColour([...this.#picture.data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)]);
      this.#start = null;
    } else if (tool === "fill") {
      this.#start = null;
      if (isInside && fill(this.#picture, x, y, this.#colour)) this.#commit();
    } else if (tool === "text") {
      this.#start = null;
      this.#write(x, y);
    } else if (tool === "centre") {
      this.#centre = { x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 };
    } else if (tool === "hitbox") {
      const near = this.#hitbox.findIndex(c => Math.hypot(c.x - p.x, c.y - p.y) * this.#view.zoom < (e.pointerType === "touch" ? 18 : 9)), corner = { x: Math.round(p.x), y: Math.round(p.y) };
      if (e.button === 2) {
        if (near >= 0) this.#hitbox.splice(near, 1);
        this.#start = null;
        this.#corner = -1;
      } else if (near >= 0) this.#corner = near;
      else this.#corner = this.#hitbox.push(corner) - 1;
    } else {
      this.#stroke = new Stroke(this.#picture, tool === "eraser" || e.button === 2 ? null : this.#colour, this.#size);
      this.#paint(tool, x, y);
    }
    this.#buttons();
    this.#tell();
    this.#view.redraw();
  }

  #paint(tool, x, y, isStraight = false) {
    const s = this.#stroke, { x: x0, y: y0 } = this.#start, isFilled = this.#fields.filled.checked;
    if (tool === "pencil" || tool === "eraser") s.line(this.#last.x, this.#last.y, x, y);
    else {
      if (isStraight) {
        // the Shift key: squares, circles, and lines at 45 degrees
        const dx = x - x0, dy = y - y0, longer = Math.max(Math.abs(dx), Math.abs(dy));
        if (tool === "line" && Math.abs(dx) > 2 * Math.abs(dy)) y = y0;
        else if (tool === "line" && Math.abs(dy) > 2 * Math.abs(dx)) x = x0;
        else [x, y] = [x0 + (dx < 0 ? -longer : longer), y0 + (dy < 0 ? -longer : longer)];
      }
      s.reset();
      s[tool](x0, y0, x, y, isFilled);
    }
    this.#shown.getContext("2d").putImageData(new ImageData(this.#picture.data, this.#picture.width, this.#picture.height), 0, 0);
  }

  #move(p, e) {
    if (!this.#start) return;
    const x = Math.floor(p.x), y = Math.floor(p.y), tool = this.#tools.value, { width, height } = this.#picture;
    if (this.#stroke) {
      if (x === this.#last.x && y === this.#last.y) return;
      this.#paint(tool, x, y, e.shiftKey);
    } else if (tool === "select") {
      const { area, x: x0, y: y0 } = this.#start, inside = (n, end) => Math.max(0, Math.min(end - 1, n));
      if (area) {
        if (x !== x0 || y !== y0) this.#lift();
        Object.assign(this.#area, { x: area.x + x - x0, y: area.y + y - y0 });
      } else if (x !== x0 || y !== y0 || this.#area) {
        const [ax, ay, bx, by] = [inside(x0, width), inside(y0, height), inside(x, width), inside(y, height)];
        this.#area = { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 };
      }
    } else if (tool === "hitbox") this.#hitbox[this.#corner] = { x: Math.round(p.x), y: Math.round(p.y) };
    else if (tool === "centre") this.#centre = { x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 };
    this.#last = { x, y };
    this.#tell();
    this.#view.redraw();
  }

  #up() {
    this.#start = null;
    if (this.#stroke) {
      this.#stroke = null;
      this.#commit();
    }
    this.#buttons();
  }

  #cancel() {
    this.#stroke?.reset();
    this.#start = this.#stroke = null;
    this.#refresh();
  }

  async #write(x, y) {
    const T = this.#T, answer = await askFields(this.element, { title: T.text, ok: T.ok, cancel: T.cancel, fields: [{ name: "text", label: T.text, type: "text", value: "" }, { name: "size", label: T.textSize, type: "number", value: Math.max(8, Math.min(200, Math.round(this.#picture.height / 5))), min: 5, max: 500 }] });
    if (!answer?.text.trim()) return;
    const c = make("canvas").getContext("2d", { willReadFrequently: true }), font = `${answer.size}px system-ui, sans-serif`;
    c.font = font;
    const m = c.measureText(answer.text), left = Math.ceil(m.actualBoundingBoxLeft) + 1, up = Math.ceil(m.actualBoundingBoxAscent) + 1, w = left + Math.ceil(m.actualBoundingBoxRight) + 1, h = up + Math.ceil(m.actualBoundingBoxDescent) + 1;
    Object.assign(c.canvas, { width: Math.min(LARGEST, w), height: h });
    c.font = font;
    c.fillStyle = `rgb(${this.#colour.slice(0, 3)} / ${this.#colour[3] / 255})`;
    c.fillText(answer.text, left, up);
    this.#float({ width: c.canvas.width, height: h, data: c.getImageData(0, 0, c.canvas.width, h).data }, x, y);
    this.#view.canvas.focus({ preventScroll: true });
  }

  #copyCode() {
    const T = this.#T, say = text => this.#tell(text), tool = this.#tools.value;
    if (tool === "hitbox") copyCode(`this.setHitbox(new Polygon(new double[] {${this.#hitbox.map(c => c.x).join(", ")}}, new double[] {${this.#hitbox.map(c => c.y).join(", ")}}));`, say, T);
    else if (tool === "centre") copyCode(`this.setRotationCenter(${this.#centre.x}, ${this.#centre.y});`, say, T);
    else copyCode(`this.addCostume(${javaString(stem(this.#options.codePath))}, ${javaString(this.#options.codePath)});`, say, T);
  }

  // ---- keys

  #key(e) {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase(), isOnButton = e.composedPath()[0].localName === "button";
    const done = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.ctrlKey || e.metaKey) {
      if (key === "z") e.shiftKey ? this.redo() : this.undo();
      else if (key === "y") this.redo();
      else if (key === "a") {
        this.#tools.value = "select";
        this.#drop();
        this.#area = { x: 0, y: 0, w: this.#picture.width, h: this.#picture.height };
        this.#buttons();
        this.#view.redraw();
      } else if (key === "c") this.#copy();
      else if (key === "x") this.#copy() && this.#delete();
      else if (key === "+" || key === "=") this.#view.zoomBy(1.5);
      else if (key === "-") this.#view.zoomBy(1 / 1.5);
      else if (key === "0") this.#view.fit();
      else return;
      return done();
    }
    if (e.altKey) return;
    const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if ((key === "delete" || key === "backspace") && this.#tools.value === "hitbox") {
      this.#hitbox.splice(this.#corner, 1);
      this.#corner = this.#hitbox.length - 1;
      this.#buttons();
    } else if (key === "delete" || key === "backspace") this.#delete();
    else if ((key === "escape" || key === "enter") && this.#area && !isOnButton) {
      this.#drop();
      this.#area = null;
      this.#buttons();
    } else if (arrow && this.#area && !isOnButton) {
      this.#lift();
      this.#area.x += arrow[0] * (e.shiftKey ? 10 : 1);
      this.#area.y += arrow[1] * (e.shiftKey ? 10 : 1);
    } else if (key === "[" || key === "]") {
      this.#size = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(this.#size) + (key === "]" ? 1 : -1)))];
      this.#fields.size.value = this.#size;
    } else if (KEYS[key]) this.#tools.value = KEYS[key];
    else return;
    done();
    this.#tell();
    this.#view.redraw();
  }

  // ---- drawing

  #draw(c, pixel) {
    const { width, height } = this.#picture, a = this.#area, tool = this.#tools.value;
    drawChequers(c, width, height, pixel);
    c.drawImage(this.#shown, 0, 0);
    if (this.#floating) c.drawImage(this.#floating.shown, a.x, a.y);
    c.lineWidth = pixel;
    if (this.#hasGrid && pixel <= 1 / 7) {
      c.strokeStyle = "rgb(120 130 150 / .35)";
      c.beginPath();
      for (let x = 0; x <= width; x++) {
        c.moveTo(x, 0);
        c.lineTo(x, height);
      }
      for (let y = 0; y <= height; y++) {
        c.moveTo(0, y);
        c.lineTo(width, y);
      }
      c.stroke();
    } else {
      c.strokeStyle = "rgb(120 130 150 / .7)";
      c.strokeRect(0, 0, width, height);
    }
    if (a) drawFrame(c, a.x, a.y, a.w, a.h, pixel);
    const m = this.#mouse;
    if (m && !this.#start && ["pencil", "eraser", "line", "rectangle", "ellipse"].includes(tool)) {
      const from = Math.floor((this.#size - 1) / 2);
      drawFrame(c, m.x - from, m.y - from, this.#size, this.#size, pixel);
    }
    if (this.#hitbox.length) {
      c.strokeStyle = "#ff7800";
      c.fillStyle = "rgb(255 120 0 / .18)";
      c.lineWidth = 2 * pixel;
      c.beginPath();
      for (const { x, y } of this.#hitbox) c.lineTo(x, y);
      c.closePath();
      c.fill();
      c.stroke();
      this.#hitbox.forEach(({ x, y }, i) => {
        c.beginPath();
        c.arc(x, y, 5 * pixel, 0, 7);
        c.fillStyle = i === this.#corner && tool === "hitbox" ? "#0678d6" : "#ff7800";
        c.fill();
        c.strokeStyle = "#fff";
        c.stroke();
      });
    }
    if (this.#centre) {
      const { x, y } = this.#centre;
      for (const [colour, w] of [["#fff", 4], ["#d6336c", 2]]) {
        c.strokeStyle = colour;
        c.lineWidth = w * pixel;
        c.beginPath();
        c.arc(x, y, 6 * pixel, 0, 7);
        c.moveTo(x - 11 * pixel, y);
        c.lineTo(x + 11 * pixel, y);
        c.moveTo(x, y - 11 * pixel);
        c.lineTo(x, y + 11 * pixel);
        c.stroke();
      }
    }
  }

  /** For tests. */
  get view() { return this.#view; }
  hide() { this.#drop(); }
  destroy() {
    this.#isDestroyed = true;
    this.#view.destroy();
  }
}

export const newPicture = (width = 48, height = 48) => encode(blank(width, height));

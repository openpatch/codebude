// The editor for pictures: costumes and backdrops, pixel by pixel.
import { AnimationPanel } from "./edit-animation.js";
import { FramesPanel } from "./edit-frames.js";
import { Choice, History, View, askFields, button, copyCode, drawChequers, drawFrame, foot, gap, isTyping, javaString, make, menuButton, stem } from "./edit-parts.js";
import { layersOf, withLayers } from "./layers.js";
import { fromHex, readPalette, toHex, writePalette } from "./palettes.js";
import { pixelText } from "./pixel-font.js";
import { Stroke, blank, clear, coloursOf, copyOf, cut, fill, flipX, flipY, paste, scale, transformed, turn, isCrossed, painted } from "./pixels.js";
import { animationsOf, writeCall, writeStatements, densityOf, removeCall } from "./stage-code.js";

const KEYS = { m: "select", b: "pencil", e: "eraser", g: "fill", l: "line", r: "rectangle", o: "ellipse", t: "text", i: "picker", f: "frames" };
const COLOURS = ["#000000", "#5c6370", "#a9b0ba", "#ffffff", "#e03131", "#ff8f1f", "#ffd43b", "#4cbf56", "#1f7a3a", "#4c97ff", "#1d4ed8", "#855cd6", "#d65cd6", "#ffc9a3", "#a0643c", "#5b3416"];
const SIZES = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48];
export const LARGEST = 4096;
let clipboard = null, brush = null; // the brush goes along from frame to frame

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
/** Pixels of an encoded picture. */
const decode = async bytes => pixelsOf(await createImageBitmap(new Blob([bytes])));
const MARKS = ["hitbox", "centre", "slice"];

export class PictureEditor {
  #T; #options; #history; #layers; #active = 0; #shown; #view; #tools; #floating = null; #area = null; #stroke = null; #start = null; #last = null; #mouse = null;
  #colour = [0, 0, 0, 255]; #size = 1; #hitbox = []; #corner = -1; #centre = null; #hasGrid = true; #saving = Promise.resolve(); #isDestroyed = false;
  #fields = {}; #status; #undo; #redo; #animation = null; #frames = null; #slice = null; #guide = -1; #hasFacing = false; #owners = []; #marksOf = {}; #cell = null; #density = 1; #turning = 0; #turnBox; #boxes = new Map(); #picked = null; #canCopy = true; #side; #list; #colours = null; #swatches;

  /** `bytes`: a PNG; `onChange(bytes)`: after each change; `ask(label, value)`: a text or null; `codePath`: the path as a program names it. */
  static async open(bytes, options) {
    const image = await createImageBitmap(new Blob([bytes]));
    if (image.width > LARGEST || image.height > LARGEST) throw new Error("too large");
    const kept = layersOf(bytes), layers = kept && await Promise.all(kept.layers.map(async l => ({ name: l.name, visible: l.visible, opacity: l.opacity, picture: await decode(l.png) }))).catch(() => null);
    const isWhole = layers?.length > 1 && layers.every(l => l.picture.width === image.width && l.picture.height === image.height);
    return new PictureEditor(isWhole ? layers : [{ name: null, visible: true, opacity: 1, picture: pixelsOf(image) }], options, isWhole ? Math.min(layers.length - 1, kept.active) : 0);
  }

  /** The pixels of the layer that is painted on. */
  get #picture() { return this.#layers[this.#active].picture; }
  set #picture(p) {
    const layer = this.#layers[this.#active];
    layer.picture = p;
    layer.saved = null;
  }

  constructor(layers, options, active) {
    const T = this.#T = options.T;
    this.#options = options;
    this.#density = densityOf(options.path);
    this.#layers = layers;
    this.#active = active;
    this.#history = new History(this.#state(), s => s.layers[s.active].picture.data.length);
    this.#view = new View({
      label: T.picture, draw: (c, pixel) => this.#draw(c, pixel), down: (p, e) => this.#down(p, e), move: (p, e) => this.#move(p, e), up: (_, e) => this.#up(e), cancel: () => this.#cancel(),
      hover: p => {
        this.#mouse = p && { x: Math.floor(p.x), y: Math.floor(p.y) };
        this.#animation?.hover(this.#unscaled(p));
        this.#tell();
        this.#view.redraw();
      },
    });
    this.#tools = new Choice([["select", "select", T.select], ["pencil", "pencil", T.pencil], ["eraser", "eraser", T.eraser], ["fill", "fill", T.fill], ["line", "line", T.line], ["rectangle", "rectangle", T.rectangle], ["ellipse", "ellipse", T.ellipse], ["text", "text", T.text], ["picker", "picker", T.picker], ["frames", "film", T.pickFrames], ["hitbox", "hitbox", T.hitbox], ["centre", "centre", T.centre], ["slice", "slice", T.slice]]
      .filter(([id]) => options.hasScratch || options.centre && id === "centre" || ![...MARKS, "frames"].includes(id))
      .map(([id, icon, label]) => [id, icon, label + (Object.entries(KEYS).find(k => k[1] === id) ? ` (${Object.entries(KEYS).find(k => k[1] === id)[0].toUpperCase()})` : "")]), "pencil", () => {
      this.#drop();
      this.#area = null;
      if (MARKS.includes(this.#tools.value)) {
        this.#showOwners();
        this.#slice ??= this.#thirds();
      }
      this.#showTurning();
      this.#buttons();
      this.#tell();
      this.#view.redraw();
    });
    const f = this.#fields, step = action => () => {
      action();
      this.#view.canvas.focus({ preventScroll: true });
    };
    f.colour = make("input", { type: "color", title: T.colour, ariaLabel: T.colour, oninput: () => this.#setColour([...[1, 3, 5].map(i => parseInt(f.colour.value.slice(i, i + 2), 16)), this.#colour[3] || 255]) });
    f.alpha = make("input", { type: "range", min: 0, max: 255, value: 255, title: T.opacity, ariaLabel: T.opacity, oninput: () => this.#setColour([...this.#colour.slice(0, 3), Number(f.alpha.value)]) });
    f.size = make("select", { title: T.brush, ariaLabel: T.brush, onchange: () => { this.#size = Number(f.size.value); } }, ...SIZES.map(n => make("option", { value: n }, `${n} px`)));
    f.filled = make("input", { type: "checkbox" });
    this.#swatches = make("div", { className: "swatches" });
    f.palette = make("select", { title: T.palette, ariaLabel: T.palette, onchange: () => this.#choosePalette(f.palette.value) });
    f.keep = button("add", T.keepColour, () => this.#keepColour());
    f.angle = make("input", { type: "number", min: -360, max: 360, step: 1, value: 0, title: T.angle, ariaLabel: T.angle, onchange: () => {
      const degrees = f.angle.valueAsNumber || 0; // picking up shows the angle it has
      this.#lift();
      this.#turnTo(degrees);
    } });
    f.method = make("select", { title: T.turnMethod, ariaLabel: T.turnMethod, onchange: () => this.#floating && this.#reshape() }, make("option", { value: "smooth" }, "RotSprite"), make("option", { value: "fast" }, T.fastTurn));
    f.part = button("add", T.partCostume, () => this.#partAsCostume(), { text: true });
    f.part.hidden = !options.hasScratch;
    f.owner = make("select", { title: T.animationClass, ariaLabel: T.animationClass, onchange: () => {
      this.#picked = f.owner.value;
      this.#loadMarks(true);
    } });
    f.write = button("code", T.writeCode, () => this.#writeMarks(), { text: true });
    f.write.classList.add("go");
    f.fit = button("fit", T.fitHitbox, () => {
      const [x, y, w, h] = this.#paintedBox();
      this.#hitbox = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([x, y]) => ({ x, y }));
      this.#marksChanged();
    }, { text: true });
    f.middle = button("centre", T.centreMiddle, () => this.#putCentre(c => [c.w / 2, c.h / 2]), { text: true });
    f.feet = button("down", T.centreFeet, () => this.#putCentre(c => {
      const [x, y, w, h] = this.#paintedBox();
      return [x + w / 2, y + h];
    }), { text: true });
    for (const key of ["x", "y"]) f["centre" + key] = make("input", { type: "number", step: 0.5, ariaLabel: `${T.centre}: ${key}`, title: `${T.centre}: ${key}`, onchange: () => {
      const v = f["centre" + key].valueAsNumber;
      if (Number.isFinite(v)) this.#putCentre(() => Object.values({ ...this.#centreNow(), [key]: v }));
    } });
    f.help = make("span", { className: "help" });
    f.reset = button("remove", T.markReset, () => this.#resetMark());
    f.facing = button("facing", T.facing, () => {
      this.#hasFacing = !this.#hasFacing;
      f.facing.ariaPressed = String(this.#hasFacing);
      this.#view.redraw();
    });
    f.facing.ariaPressed = "false";
    f.menu = menuButton(T.pictureMenu, () => [
      { text: T.flipX, action: step(() => this.#transform(flipX)) }, { text: T.flipY, action: step(() => this.#transform(flipY)) }, { text: T.turn, action: step(() => this.#transform(turn)) }, null,
      { text: T.resize, action: () => this.#resize() }, { text: T.crop, action: step(() => this.#crop()), disabled: !this.#area },
      ...options.hasScratch ? [null, { text: T.copyCode, action: () => this.#copyCode(), disabled: !this.#canCopy }] : [],
    ]);
    f.layers = button("layers", T.layers, () => this.#showLayers(this.#side.hidden), { text: true });
    this.#list = make("div", { className: "layers", role: "listbox", ariaLabel: T.layers, tabIndex: -1 });
    f.opacity = make("input", { type: "range", min: 0, max: 100, title: T.layerOpacity, ariaLabel: T.layerOpacity, oninput: () => {
      this.#layers[this.#active].opacity = f.opacity.valueAsNumber / 100;
      this.#compose();
    }, onchange: () => this.#commit() });
    f.merge = button("merge", T.mergeLayer, () => this.#merge());
    f.up = button("up", T.layerUp, () => this.#moveLayer(1));
    f.down = button("down", T.layerDown, () => this.#moveLayer(-1));
    f.removeLayer = button("remove", T.removeLayer, () => this.#removeLayer());
    // afterwards the keys belong to the picture again
    this.#side = make("div", { className: "tool-side", hidden: true, onclick: e => e.target.closest("button") && e.detail > 0 && this.#view.canvas.focus({ preventScroll: true }) }, make("b", {}, T.layers), make("div", { className: "tool-bar" }, button("add", T.addLayer, () => this.#addLayer()), button("copy", T.copyLayer, () => this.#addLayer(true)), f.up, f.down, f.merge, button("rename", T.renameLayer, () => this.#renameLayer()), f.removeLayer), this.#list, make("label", { className: "opacity" }, T.layerOpacity, f.opacity));
    this.#undo = button("undo", T.undo, step(() => this.undo()));
    this.#redo = button("redo", T.redo, step(() => this.redo()));
    f.grid = button("grid", T.grid, step(() => {
      this.#hasGrid = !this.#hasGrid;
      f.grid.ariaPressed = String(this.#hasGrid);
      this.#view.redraw();
    }));
    f.grid.ariaPressed = "true";
    this.#status = make("span", { role: "status" });
    // hitboxes, costumes and animations are words of Scratch for Java
    if (options.hasScratch) {
      this.#animation = new AnimationPanel({
        T, codePath: options.codePath, sources: options.sources, edit: options.edit, isLocked: options.isLocked, say: text => this.#tell(text),
        size: () => [this.#picture.width / this.#density, this.#picture.height / this.#density],
        paint: c => c.drawImage(this.#shown, 0, 0, this.#picture.width / this.#density, this.#picture.height / this.#density),
        changed: () => {
          this.#buttons();
          this.#tell();
          this.#view.redraw();
        },
      });
      // one button for both ways: frames beside each other in this picture, or a file for each
      f.animation = button("film", T.animation, () => {
        if (this.#frames.isOpen) this.#showFrames(false);
        else if (this.#animation.isOpen) this.#showAnimation(false);
        else if (this.#frames.paths.length > 1) this.#showFrames(true);
        else this.#showAnimation(true);
      }, { text: true });
      f.animation.ariaPressed = "false";
      this.#frames = new FramesPanel({
        T, path: options.path, codePath: options.codePath, project: options.project, encode, flush: () => {
          brush = { colour: this.#colour, size: this.#size, tool: this.#tools.value, palette: f.palette.value };
          return this.flush();
        }, current: () => this.#shown, sources: options.sources, edit: options.edit, isLocked: options.isLocked, say: text => this.#tell(text), changed: () => this.#view.redraw(),
      });
      for (const panel of [this.#animation, this.#frames]) {
        const isFiles = panel === this.#frames;
        panel.element.prepend(make("div", { className: "animation-kinds", role: "group", ariaLabel: T.animation }, ...[[T.inOnePicture, false], [T.inFiles, true]].map(([label, files]) => {
          const b = make("button", { type: "button", title: label, onclick: () => files ? this.#showFrames(true) : this.#showAnimation(true) }, label);
          b.ariaPressed = String(files === isFiles);
          return b;
        })));
      }
    }
    const picking = this.#tools.elements.find(b => b.dataset.tool === "frames");
    if (picking) picking.hidden = true;
    this.element = make("section", { className: "tool picture-editor", onkeydown: e => this.#key(e) },
      make("div", { className: "tool-bar" }, this.#undo, this.#redo, gap(), f.menu, make("span", { className: "space" }), f.layers, f.animation),
      make("div", { className: "tool-bar options" }, make("span", { className: "paints" }, f.colour, f.alpha, f.palette, this.#swatches, f.keep, f.size, make("label", {}, f.filled, " " + T.filled)), make("span", { className: "turns" }, make("label", {}, T.angleShort, f.angle, "°"), f.method, make("span", { className: "space" }), f.part), make("span", { className: "marks" }, f.fit, f.middle, f.feet, make("label", {}, "x", f.centrex), make("label", {}, "y", f.centrey), f.facing, make("span", { className: "space" }), f.inClass = make("label", {}, T.inClass, f.owner), f.write, f.reset), f.help),
      make("div", { className: "tool-middle" }, make("div", { className: "tool-rail", role: "toolbar", ariaLabel: T.tools }, ...this.#tools.elements.flatMap(b => b.dataset.tool === "hitbox" ? [make("hr"), b] : [b])), this.#view.canvas, this.#turnBox = make("figure", { className: "turning", hidden: true }, make("canvas", { width: 240, height: 240 }), make("figcaption", {}, T.turningHint)), this.#side),
      this.#animation?.element, this.#frames?.element,
      foot(T, this.#status, { smaller: step(() => this.#view.zoomBy(1 / 1.5)), bigger: step(() => this.#view.zoomBy(1.5)), fit: step(() => this.#view.fit()) }, f.grid));
    // the centre of a costume is kept with its sprite, not in code: it is written at once
    if (options.centre) for (const e of [f.inClass, f.write, f.facing]) e.hidden = true;
    this.element.addEventListener("paste", e => this.#pasteFrom(e));
    this.#setColour(this.#colour);
    this.#showPalettes();
    this.#showLayers(layers.length > 1);
    this.#refresh();
    if (this.#frames?.paths.length > 1) this.#showFrames(true);
    this.#takeBrush();
    this.#buttons();
    this.#tell();
  }

  /** The panel for animations; it stays while one paints, to see the frames move. */
  #showAnimation(on) {
    if (!on && this.#tools.value === "frames") this.#tools.value = "pencil";
    this.#tools.elements.find(b => b.dataset.tool === "frames").hidden = !on;
    this.#fields.animation.ariaPressed = String(on);
    this.#animation.isOpen = on;
    if (on) {
      if (this.#frames.isOpen) this.#showFrames(false);
      this.#tools.value = "frames";
    }
    this.#buttons();
    this.#tell();
    this.#view.redraw();
  }
  #takeBrush() {
    if (!brush) return;
    this.#setColour(brush.colour);
    this.#size = brush.size;
    this.#fields.size.value = brush.size;
    this.#tools.value = brush.tool;
    this.#showPalettes(brush.palette);
    brush = null;
  }
  /** Shown again: the code may be another one. */
  refresh() {
    this.#takeBrush();
    this.#animation?.refresh();
    this.#frames?.refresh();
    this.#showPalettes();
    if (MARKS.includes(this.#tools.value)) this.#showOwners();
  }
  #showFrames(on) {
    if (on && this.#animation.isOpen) this.#showAnimation(false);
    this.#fields.animation.ariaPressed = String(on);
    this.#frames.isOpen = on;
    this.#view.redraw();
  }

  // ---- state

  #refresh() {
    const { width, height } = this.#picture;
    this.#layers.forEach((l, i) => { if (!l.canvas || i === this.#active || l.canvas.width !== width || l.canvas.height !== height) l.canvas = canvasOf(l.picture); });
    this.#view.resize(width, height);
    this.#compose();
    this.#showList();
  }

  /** Puts the layers together, with the pixels that are being moved. */
  #compose() {
    this.#boxes.clear();
    const { width, height } = this.#picture;
    if (this.#shown?.width !== width || this.#shown.height !== height) this.#shown = make("canvas", { width, height });
    const c = this.#shown.getContext("2d");
    c.globalAlpha = 1;
    c.clearRect(0, 0, width, height);
    this.#layers.forEach((l, i) => {
      if (!l.visible) return;
      c.globalAlpha = l.opacity;
      c.drawImage(l.canvas, 0, 0);
      if (i === this.#active && this.#floating) c.drawImage(this.#floating.shown, this.#area.x, this.#area.y);
    });
    this.#view.redraw();
    this.#animation?.pictureChanged();
    this.#frames?.pictureChanged();
  }

  /** The layers as they are, for the way back. Those that have not changed are not copied again. */
  #state() {
    return { active: this.#active, layers: this.#layers.map((l, i) => {
      if (!l.saved || i === this.#active) l.saved = copyOf(l.picture);
      return { name: l.name, visible: l.visible, opacity: l.opacity, picture: l.saved };
    }) };
  }
  #load({ layers, active }) {
    this.#layers = layers.map(l => ({ ...l, picture: copyOf(l.picture), saved: l.picture, canvas: null }));
    this.#active = active;
  }

  /** Keeps the picture as a step that can be undone, and hands it on. */
  #commit() {
    this.#history.push(this.#state());
    this.#changed();
  }

  #changed() {
    this.#refresh();
    this.#buttons();
    this.#tell();
    const state = this.#history.state, whole = pixelsOf(this.#shown);
    this.#saving = this.#saving.then(async () => {
      if (state !== this.#history.state) return; // there is a newer one
      let bytes = await encode(whole);
      if (state.layers.length > 1) bytes = withLayers(bytes, await Promise.all(state.layers.map(async l => ({ ...l, png: await encode(l.picture) }))), state.active);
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
    const steps = tool === "frames" ? this.#animation : this.#history;
    this.#undo.disabled = !steps.canUndo && !this.#floating;
    this.#redo.disabled = !steps.canRedo;
    this.#fields.filled.parentElement.hidden = !["rectangle", "ellipse"].includes(tool);
    const isMark = MARKS.includes(tool), hasMark = tool === "hitbox" ? this.#hitbox.length >= 3 && !isCrossed(this.#hitbox) : tool === "centre" ? !!this.#centre : !!this.#slice, f = this.#fields;
    this.#canCopy = !isMark || hasMark;
    f.write.disabled = !hasMark || !this.#owners.length;
    f.write.parentElement.hidden = !isMark;
    f.fit.hidden = tool !== "hitbox";
    f.middle.hidden = f.feet.hidden = f.centrex.parentElement.hidden = f.centrey.parentElement.hidden = tool !== "centre";
    if (tool === "centre") for (const key of ["x", "y"]) f["centre" + key].value = this.#centreNow()[key];
    const owner = this.#owners.find(o => o.name === f.owner.value);
    f.reset.disabled = !(tool === "hitbox" ? this.#hitbox.length || owner?.hitbox || owner?.isHitboxElse : tool === "centre" ? this.#centre || owner?.center : owner?.slice);
    f.help.hidden = !(tool === "frames" || tool === "select" && !this.#area);
    f.help.textContent = tool === "frames" ? this.#animation.hint : this.#T.selectHint;
    f.colour.parentElement.hidden = isMark || tool === "frames" || tool === "select";
    f.angle.parentElement.parentElement.hidden = tool !== "select" || !this.#area;
    f.angle.value = Math.round((this.#floating?.angle ?? 0) * 10) / 10;
  }

  #tell(text) {
    const { width, height } = this.#picture, m = this.#mouse, a = this.#area, tool = this.#tools.value, hint = { hitbox: isCrossed(this.#hitbox) ? this.#T.crossed : this.#owners.find(o => o.name === this.#fields.owner.value)?.isHitboxElse ? this.#T.hitboxElse : this.#hitbox.length ? this.#T.hitboxHint : this.#T.hitboxNone, centre: this.#T.centreHint, slice: this.#T.sliceHint, text: this.#T.textHint }[tool];
    this.#status.textContent = text ?? [`${width} × ${height}`, m && m.x >= 0 && m.y >= 0 && m.x < width && m.y < height ? `x ${m.x}, y ${m.y}` : null, a ? this.#T.selected(a.w, a.h) : null, hint].filter(Boolean).join("  ·  ");
  }

  #setColour(colour) {
    this.#colour = colour;
    this.#fields.colour.value = toHex(colour);
    this.#fields.alpha.value = colour[3];
    this.#fields.alpha.style.setProperty("--colour", toHex(colour));
  }

  undo() {
    if (this.#tools.value === "frames") return this.#animation.undo();
    if (this.#floating) {
      // what was moved goes back to where it was
      this.#floating = this.#area = null;
      this.#load(this.#history.state);
      this.#refresh();
      this.#buttons();
      return;
    }
    if (this.#history.undo()) this.#restore();
  }
  redo() {
    if (this.#tools.value === "frames") return this.#animation.redo();
    this.#drop();
    if (this.#history.redo()) this.#restore();
  }
  #restore() {
    this.#area = null;
    this.#load(this.#history.state);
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
  /** `source` stays as it was picked up: turned and scaled again and again, it does not get worse. */
  #asFloating(picture) { return { source: picture, w: picture.width, h: picture.height, angle: 0, picture, shown: canvasOf(picture) }; }
  /** After another size or angle: around `x`, `y`, or its exact middle, which rounding does not move. */
  #reshape(x, y) {
    const f = this.#floating, a = this.#area;
    if (x === undefined) [x, y] = f.middle && f.at === a ? f.middle : [a.x + a.w / 2, a.y + a.h / 2];
    f.picture = transformed(f.source, f.w, f.h, f.angle, this.#fields.method.value === "smooth");
    f.shown = canvasOf(f.picture);
    const { width: w, height: h } = f.picture;
    this.#area = { x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h };
    Object.assign(f, { middle: [x, y], at: this.#area });
    this.#compose();
    this.#buttons();
    this.#tell();
  }
  #turnTo(degrees) {
    if (!this.#floating) return;
    this.#floating.angle = (Math.round(degrees * 10) / 10 % 360 + 540) % 360 - 180;
    this.#reshape();
  }
  /** Where the selection is scaled and turned, in units of the picture. */
  #handles() {
    const a = this.#area, z = this.#view.zoom, middle = a.x + a.w / 2, above = a.y - 24 / z, isInside = this.#view.toWindow(0, above)[1] > this.#view.canvas.getBoundingClientRect().top + 8;
    return { scale: this.#floating?.angle ? null : { x: a.x + a.w, y: a.y + a.h }, turn: { x: middle, y: isInside ? above : a.y + a.h + 24 / z }, edge: isInside ? a.y : a.y + a.h, middle };
  }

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
    this.#compose();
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
    this.#every(p => cut(p, x0, y0, x1 - x0, y1 - y0));
    this.#commit();
  }

  /** Changes all layers. */
  #every(change) {
    for (const l of this.#layers) Object.assign(l, { picture: change(l.picture), saved: null, canvas: null });
  }

  /** Flips or turns the selection, or the whole picture. */
  #transform(change) {
    if (!this.#area) {
      this.#every(change);
      return this.#commit();
    }
    this.#lift();
    const picture = change(this.#floating.picture), { x, y, w, h } = this.#area;
    this.#floating = this.#asFloating(picture);
    this.#area = { x: x + Math.floor((w - picture.width) / 2), y: y + Math.floor((h - picture.height) / 2), w: picture.width, h: picture.height };
    this.#compose();
  }

  async #resize() {
    this.#drop();
    const T = this.#T, { width, height } = this.#picture;
    const answer = await askFields(this.element, { title: T.resize, ok: T.ok, cancel: T.cancel, fields: [{ name: "width", label: T.width, type: "number", value: width, min: 1, max: LARGEST }, { name: "height", label: T.height, type: "number", value: height, min: 1, max: LARGEST }, { name: "scale", label: T.scaleContent, type: "checkbox", value: false }] });
    if (!answer || answer.width === width && answer.height === height) return;
    this.#area = null;
    this.#every(p => answer.scale ? scale(p, answer.width, answer.height) : cut(p, 0, 0, answer.width, answer.height));
    this.#commit();
  }

  // ---- layers

  #showLayers(on) {
    this.#side.hidden = !on;
    this.#fields.layers.ariaPressed = String(on);
  }
  #nameOf(i) { return this.#layers[i].name ?? this.#T.layerNumber(i + 1); }
  #showList() {
    const T = this.#T, f = this.#fields;
    this.#list.replaceChildren(...this.#layers.map((l, i) => {
      const eye = button(l.visible ? "eye" : "eye-off", T.visible(this.#nameOf(i)), () => {
        l.visible = !l.visible;
        this.#commit();
      });
      eye.ariaPressed = String(l.visible);
      eye.classList.add("eye");
      return make("div", { role: "option", ariaSelected: String(i === this.#active) }, eye, make("button", { type: "button", onclick: () => this.#choose(i), ondblclick: () => this.#renameLayer() }, this.#nameOf(i)));
    }).reverse());
    f.opacity.value = Math.round(this.#layers[this.#active].opacity * 100);
    f.merge.disabled = f.down.disabled = this.#active === 0;
    f.up.disabled = this.#active === this.#layers.length - 1;
    f.removeLayer.disabled = this.#layers.length < 2;
  }
  #choose(i) {
    if (i === this.#active) return;
    this.#drop();
    this.#area = null;
    this.#active = i;
    this.#refresh();
    this.#buttons();
    this.#tell();
  }
  #addLayer(isCopy = false) {
    this.#drop();
    const { width, height } = this.#picture, l = this.#layers[this.#active], names = this.#layers.map((_, i) => this.#nameOf(i));
    let name = isCopy ? this.#T.copyOfLayer(this.#nameOf(this.#active)) : "";
    for (let n = this.#layers.length + 1; !name || names.includes(name); n++) name = this.#T.layerNumber(n);
    this.#layers[this.#active].saved ??= copyOf(l.picture);
    this.#layers.splice(++this.#active, 0, { name, visible: true, opacity: isCopy ? l.opacity : 1, picture: isCopy ? copyOf(l.picture) : blank(width, height) });
    this.#commit();
  }
  #moveLayer(by) {
    this.#drop();
    const [l] = this.#layers.splice(this.#active, 1);
    this.#layers.splice(this.#active += by, 0, l);
    this.#commit();
  }
  /** Onto the layer below. */
  #merge() {
    this.#drop();
    const [top] = this.#layers.splice(this.#active, 1), below = this.#layers[--this.#active], c = make("canvas", { width: top.picture.width, height: top.picture.height }).getContext("2d");
    for (const l of [below, top]) {
      c.globalAlpha = l.visible ? l.opacity : 0;
      c.drawImage(canvasOf(l.picture), 0, 0);
    }
    Object.assign(below, { visible: true, opacity: 1 });
    this.#picture = pixelsOf(c.canvas);
    this.#commit();
  }
  #removeLayer() {
    this.#floating = this.#area = null;
    this.#layers.splice(this.#active, 1);
    this.#active = Math.max(0, this.#active - 1);
    this.#commit();
  }
  async #renameLayer() {
    const T = this.#T, layer = this.#layers[this.#active], answer = await askFields(this.element, { title: T.renameLayer, ok: T.ok, cancel: T.cancel, fields: [{ name: "name", label: T.name, type: "text", value: this.#nameOf(this.#active) }] });
    if (!answer?.name.trim()) return;
    layer.name = answer.name.trim();
    this.#commit();
  }

  // ---- colours

  #showPalettes(before = this.#fields.palette.value) {
    const T = this.#T, f = this.#fields;
    f.palette.replaceChildren(make("option", { value: "" }, T.basicColours), make("option", { value: "*" }, T.pictureColours), ...this.#options.palettes().map(p => make("option", { value: p }, stem(p))), make("option", { value: "+" }, T.newPalette));
    f.palette.value = before;
    if (f.palette.selectedIndex < 0) f.palette.value = "";
    this.#choosePalette(f.palette.value);
  }
  async #choosePalette(path) {
    const f = this.#fields;
    if (path === "+") {
      return this.#showPalettes(await this.#options.newPalette(writePalette({ name: stem(this.#options.path), columns: 8, colours: coloursOf(pixelsOf(this.#shown), 64).map(rgb => ({ rgb, name: "" })) })) ?? "");
    }
    f.keep.hidden = !path || path === "*";
    const colours = path === "" ? COLOURS.map(c => ({ rgb: fromHex(c) })) : path === "*" ? coloursOf(pixelsOf(this.#shown), 96).map(rgb => ({ rgb })) : readPalette(await this.#options.files.text(path) ?? "").colours;
    if (f.palette.value !== path) return;
    this.#swatches.replaceChildren(...colours.map(c => {
      const hex = toHex(c.rgb), b = make("button", { type: "button", style: `background:${hex}`, title: c.name && c.name !== "Untitled" ? `${c.name} ${hex}` : hex, ariaLabel: hex, onclick: () => this.#setColour([...c.rgb, 255]) });
      return b;
    }));
  }
  /** The colour goes into the palette. */
  async #keepColour() {
    const path = this.#fields.palette.value, p = readPalette(await this.#options.files.text(path) ?? ""), rgb = this.#colour.slice(0, 3);
    if (p.colours.some(c => String(c.rgb) === String(rgb))) return this.#tell(this.#T.colourKnown);
    p.colours.push({ rgb, name: "" });
    this.#options.writeText(path, writePalette(p));
    this.#choosePalette(path);
  }

  // ---- hitbox, rotation centre and nine-slice of a sprite

  #showOwners() {
    if (this.#options.centre) {
      const at = this.#options.centre.read(), d = this.#density;
      this.#cell = this.#whole();
      this.#centre = at ? { x: at[0] / d, y: at[1] / d } : null;
      return this.#marksChanged();
    }
    const f = this.#fields, before = f.owner.value;
    this.#owners = animationsOf(this.#options.sources(), this.#options.codePath).filter(o => !this.#options.isLocked(o.path));
    f.owner.replaceChildren(...this.#owners.map(o => make("option", { value: o.name }, o.name)));
    f.owner.value = this.#owners.some(o => o.name === before) ? before : (this.#owners.find(o => o.isUsing) ?? this.#owners[0])?.name ?? "";
    f.owner.hidden = !this.#owners.length;
    this.#loadMarks();
  }
  /** What the code says is where one begins; marks not yet written stay until the code says something else. `isOther`: another class was chosen. */
  #loadMarks(isOther = false) {
    const owner = this.#owners.find(o => o.name === this.#fields.owner.value), o = owner?.isUsing || owner?.name === this.#picked ? owner : null, before = this.#marksOf, isNew = isOther || before.name !== undefined && before.name !== o?.name;
    const now = this.#marksOf = { name: o?.name, hitbox: JSON.stringify(o?.hitbox ?? null), center: JSON.stringify(o?.center ?? null), slice: JSON.stringify(o?.slice ?? null) };
    const isChanged = key => isNew || now[key] !== (before[key] ?? "null");
    if (isChanged("hitbox")) this.#hitbox = (o?.hitbox ?? []).map(([x, y]) => ({ x, y })), this.#corner = -1;
    if (isChanged("center")) this.#centre = o?.center ? { x: o.center[0], y: o.center[1] } : null;
    if (isChanged("slice")) this.#slice = o?.slice ? [...o.slice] : this.#thirds();
    const cells = this.#cells(), c = this.#cell;
    this.#cell = c && cells.find(d => d.x === c.x && d.y === c.y && d.w === c.w && d.h === c.h) || cells[0];
    this.#marksChanged();
  }
  #marksChanged() {
    this.#buttons();
    this.#tell();
    this.#view.redraw();
  }
  // Marks count in costume pixels from the top left corner of a costume. A costume may be a part of
  // the picture (a frame of an animation), and a picture "…@2x.png" has two pixels for each of the costume.
  #unscaled(p) { return p && { ...p, x: p.x / this.#density, y: p.y / this.#density }; }
  #whole() { return { x: 0, y: 0, w: this.#picture.width / this.#density, h: this.#picture.height / this.#density }; }
  #thirds() { const { w, h } = this.#cell ?? this.#whole(); return [h, w, h, w].map(n => Math.floor(n / 3)); }
  /** The parts of the picture that the class uses as costumes. */
  #cells() {
    const o = this.#owners.find(o => o.name === this.#fields.owner.value), whole = this.#whole(), found = new Map(), add = (x, y, w, h) => {
      if (w > 0 && h > 0 && x + w <= whole.w && y + h <= whole.h) found.set([x, y, w, h].join(), { x, y, w, h });
    };
    for (const a of o?.animations ?? []) {
      const columns = Math.max(1, Math.floor(whole.w / a.width));
      for (const n of a.frames ?? []) add(n % columns * a.width, Math.floor(n / columns) * a.height, a.width, a.height);
    }
    for (const c of o?.cells ?? []) add(...c);
    return found.size ? [...found.values()] : [whole];
  }
  /** On pixels of the picture; `parts` 2: also on halves of them. */
  #snapped({ x, y }, parts = 1) {
    const k = this.#density * parts;
    return { x: Math.round(x * k) / k, y: Math.round(y * k) / k };
  }
  #toMark(p) {
    const d = this.#density, c = this.#cell;
    return { x: p.x / d - c.x, y: p.y / d - c.y };
  }
  /** Around the painted pixels: what counts for touching if the code says nothing. */
  #paintedBox() {
    const d = this.#density, c = this.#cell ?? this.#whole(), key = Object.values(c).join();
    if (!this.#boxes.has(key)) this.#boxes.set(key, painted(pixelsOf(this.#shown), Math.round(c.x * d), Math.round(c.y * d), Math.round(c.w * d), Math.round(c.h * d)).map(n => n / d));
    return this.#boxes.get(key);
  }
  #centreNow() {
    const c = this.#cell ?? this.#whole();
    return this.#centre ?? { x: c.w / 2, y: c.h / 2 };
  }
  #putCentre(where) {
    const [x, y] = where(this.#cell ?? this.#whole());
    this.#centre = { x, y };
    this.#marksChanged();
    this.#keepCentre();
  }
  /** For costumes of sprites with blocks. */
  #keepCentre() { this.#options.centre?.write(this.#centre && [this.#centre.x * this.#density, this.#centre.y * this.#density]); }
  /** Back to what holds without the call, also in the code. */
  #resetMark() {
    if (this.#options.centre) {
      this.#centre = null;
      this.#marksChanged();
      return this.#keepCentre();
    }
    const tool = this.#tools.value, method = { hitbox: "setHitbox", centre: "setRotationCenter", slice: "setNineSlice" }[tool], owner = animationsOf(this.#options.sources(), this.#options.codePath).find(o => o.name === this.#fields.owner.value);
    const isSaid = owner && (tool === "hitbox" ? owner.hitbox || owner.isHitboxElse : tool === "centre" ? owner.center : owner.slice), changes = isSaid ? removeCall(owner, method) : [];
    if (!changes) return this.#tell(this.#T.markByHand);
    if (tool === "hitbox") this.#hitbox = [];
    else if (tool === "centre") this.#centre = null;
    else this.#slice = this.#thirds();
    if (changes.length) this.#options.edit(owner.path, changes);
    this.#showOwners();
  }
  /** The sprite as it turns on the stage, around its origin. */
  #showTurning() {
    const isWanted = ["hitbox", "centre"].includes(this.#tools.value);
    this.#turnBox.hidden = !isWanted;
    if (!isWanted || this.#turning) return;
    const canvas = this.#turnBox.firstChild, isStill = matchMedia("(prefers-reduced-motion: reduce)").matches, step = time => {
      if (this.#isDestroyed || this.#turnBox.hidden) return this.#turning = 0;
      this.#turning = requestAnimationFrame(step);
      if (!canvas.offsetParent || !this.#cell) return;
      const c = canvas.getContext("2d"), { x, y } = this.#centreNow(), { x: cx, y: cy, w, h } = this.#cell, d = this.#density, reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([a, b]) => Math.hypot(a - x, b - y)), 1), k = Math.min(canvas.width / 2 / reach * 0.95, 8);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.translate(canvas.width / 2, canvas.height / 2);
      c.save();
      c.rotate(isStill ? 0.5 : time / 4000 * Math.PI * 2);
      c.scale(k, k);
      c.translate(-x, -y);
      c.imageSmoothingEnabled = k < 1;
      c.drawImage(this.#shown, cx * d, cy * d, w * d, h * d, 0, 0, w, h);
      this.#drawHitbox(c, 1 / k * 2, false);
      c.restore();
      this.#drawCross(c, 0, 0, 1.6);
    };
    this.#turning = requestAnimationFrame(step);
  }
  #drawHitbox(c, pixel, hasCorners) {
    const isSaid = this.#hitbox.length > 0, [x, y, w, h] = isSaid ? [] : this.#paintedBox(), corners = isSaid ? this.#hitbox : [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    c.strokeStyle = "#ff7800";
    c.fillStyle = `rgb(255 120 0 / ${isSaid ? 0.18 : 0.07})`;
    c.lineWidth = 2 * pixel;
    c.setLineDash(isSaid ? [] : [6 * pixel, 4 * pixel]);
    c.beginPath();
    for (const { x, y } of corners) c.lineTo(x, y);
    c.closePath();
    c.fill();
    c.stroke();
    c.setLineDash([]);
    if (isSaid && hasCorners) corners.forEach(({ x, y }, i) => {
      c.beginPath();
      c.arc(x, y, 5 * pixel, 0, 7);
      c.fillStyle = i === this.#corner && this.#tools.value === "hitbox" ? "#0678d6" : "#ff7800";
      c.fill();
      c.strokeStyle = "#fff";
      c.stroke();
    });
  }
  #drawCross(c, x, y, pixel) {
    c.save();
    c.globalAlpha = this.#centre ? 1 : 0.6;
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
    c.restore();
  }
  /** The selection as a costume of a class: a part of this picture. */
  async #partAsCostume() {
    const T = this.#T, o = this.#options, a = this.#area, d = this.#density, owners = animationsOf(o.sources(), o.codePath).filter(w => !o.isLocked(w.path));
    if (!a) return;
    if (!owners.length) return this.#tell(T.noSprites);
    const answer = await askFields(this.element, { title: T.partCostume, ok: T.ok, cancel: T.cancel, fields: [{ name: "name", label: T.name, type: "text", value: stem(o.path) + "_" + (owners.flatMap(w => w.cells).length + 1) }, { name: "owner", label: T.animationClass, type: "select", value: (owners.find(w => w.isUsing) ?? owners[0]).name, options: owners.map(w => [w.name, w.name]) }] });
    if (!answer?.name.trim()) return;
    await this.flush();
    const owner = animationsOf(o.sources(), o.codePath).find(w => w.name === answer.owner);
    o.edit(owner.path, writeStatements(owner, [`this.addCostume(${javaString(answer.name.trim())}, ${javaString(o.codePath)}, ${[a.x, a.y, a.w, a.h].map(n => Math.round(n / d)).join(", ")});`]));
    this.#tell(T.partCostumeDone(owner.name, answer.name.trim()));
  }
  #marks() {
    const h = this.#hitbox;
    return { hitbox: ["setHitbox", `new Polygon(new double[] {${h.map(c => c.x).join(", ")}}, new double[] {${h.map(c => c.y).join(", ")}})`], centre: ["setRotationCenter", `${this.#centre?.x}, ${this.#centre?.y}`], slice: ["setNineSlice", this.#slice?.join(", ")] }[this.#tools.value];
  }
  #writeMarks() {
    const owner = animationsOf(this.#options.sources(), this.#options.codePath).find(o => o.name === this.#fields.owner.value), [method, args] = this.#marks();
    if (!owner) return;
    this.#options.edit(owner.path, writeCall(owner, method, args));
    this.#showOwners();
    this.#tell(this.#T.markWritten(owner.name, `this.${method}(${args.length > 40 ? "…" : args});`));
  }
  /** The guides of the nine-slice as lines: [isVertical, position]. */
  #guides() {
    const [top, right, bottom, left] = this.#slice, { w: width, h: height } = this.#cell;
    return [[false, top], [true, width - right], [false, height - bottom], [true, left]];
  }
  #moveGuide(p) {
    const { w: width, h: height } = this.#cell, [top, right, bottom, left] = this.#slice, inside = (n, end) => Math.max(0, Math.min(end, Math.round(n)));
    this.#slice[this.#guide] = [inside(p.y, height - bottom - 1), inside(width - p.x, width - left - 1), inside(height - p.y, height - top - 1), inside(p.x, width - right - 1)][this.#guide];
  }

  // ---- tools

  #down(p, e) {
    const x = Math.floor(p.x), y = Math.floor(p.y), tool = e.altKey ? "picker" : this.#tools.value, { width, height } = this.#picture, isInside = x >= 0 && y >= 0 && x < width && y < height;
    this.#start = this.#last = { x, y };
    if (tool === "frames") {
      this.#animation.down(this.#unscaled(p));
      return this.#view.redraw();
    }
    if (tool === "select") {
      const a = this.#area, h = a && this.#handles(), reach = (e.pointerType === "touch" ? 20 : 9) / this.#view.zoom, isAt = q => q && Math.hypot(q.x - p.x, q.y - p.y) <= reach;
      if (a && (isAt(h.turn) || isAt(h.scale))) {
        const mode = isAt(h.turn) ? "turn" : "scale";
        this.#lift();
        const now = this.#area, x = now.x + now.w / 2, y = now.y + now.h / 2;
        this.#start = { mode, x: now.x, y: now.y, cx: x, cy: y, w: this.#floating.w, h: this.#floating.h, angle: this.#floating.angle, from: Math.atan2(p.y - y, p.x - x) };
      } else if (a && x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h) this.#start = { x, y, area: { ...a } };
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
    } else if (MARKS.includes(tool)) {
      const d = this.#density, q = this.#toMark(p), zoom = this.#view.zoom * d, near = tool === "hitbox" ? this.#hitbox.findIndex(c => Math.hypot(c.x - q.x, c.y - q.y) * zoom < (e.pointerType === "touch" ? 18 : 9)) : -1;
      const other = near < 0 && this.#cells().find(c => p.x / d >= c.x && p.y / d >= c.y && p.x / d < c.x + c.w && p.y / d < c.y + c.h);
      if (other && (other.x !== this.#cell.x || other.y !== this.#cell.y)) {
        // another frame: the same marks, seen there
        this.#cell = other;
        this.#start = null;
      } else if (tool === "centre") this.#centre = this.#snapped(q, 2);
      else if (tool === "slice") {
        const distances = this.#guides().map(([isVertical, at]) => Math.abs((isVertical ? q.x : q.y) - at)), nearest = distances.indexOf(Math.min(...distances));
        this.#guide = distances[nearest] * zoom < 24 ? nearest : -1;
        if (this.#guide >= 0) this.#moveGuide(q);
      } else if (e.button === 2) {
        if (near >= 0) this.#hitbox.splice(near, 1);
        this.#start = null;
        this.#corner = -1;
      } else if (near >= 0) this.#corner = near;
      else {
        // on a side the corner goes between its two
        const h = this.#hitbox, side = h.length < 3 ? -1 : h.findIndex((a, i) => {
          const b = h[(i + 1) % h.length], length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / length));
          return Math.hypot(a.x + t * (b.x - a.x) - q.x, a.y + t * (b.y - a.y) - q.y) * zoom < 8;
        });
        this.#corner = side < 0 ? h.length : side + 1;
        h.splice(this.#corner, 0, this.#snapped(q));
      }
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
    this.#layers[this.#active].canvas.getContext("2d").putImageData(new ImageData(this.#picture.data, this.#picture.width, this.#picture.height), 0, 0);
    this.#compose();
  }

  #move(p, e) {
    if (!this.#start) return;
    if (this.#tools.value === "frames") {
      this.#animation.move(p);
      return this.#view.redraw();
    }
    const x = Math.floor(p.x), y = Math.floor(p.y), tool = this.#tools.value, { width, height } = this.#picture;
    if (this.#stroke) {
      if (x === this.#last.x && y === this.#last.y) return;
      this.#paint(tool, x, y, e.shiftKey);
    } else if (this.#start.mode === "turn") {
      const s = this.#start, degrees = s.angle + (Math.atan2(p.y - s.cy, p.x - s.cx) - s.from) * 180 / Math.PI;
      this.#turnTo(e.shiftKey ? Math.round(degrees / 15) * 15 : Math.round(degrees));
      return;
    } else if (this.#start.mode === "scale") {
      const s = this.#start, f = this.#floating, inside = n => Math.max(1, Math.min(LARGEST, Math.round(n)));
      f.w = inside(p.x - s.x);
      f.h = inside(p.y - s.y);
      if (e.shiftKey) {
        const k = Math.max(f.w / s.w, f.h / s.h);
        [f.w, f.h] = [inside(s.w * k), inside(s.h * k)];
      }
      this.#reshape(s.x + f.w / 2, s.y + f.h / 2);
      return;
    } else if (tool === "select") {
      const { area, x: x0, y: y0 } = this.#start, inside = (n, end) => Math.max(0, Math.min(end - 1, n));
      if (area) {
        if (x !== x0 || y !== y0) this.#lift();
        this.#area = { ...this.#area, x: area.x + x - x0, y: area.y + y - y0 };
        this.#compose();
      } else if (x !== x0 || y !== y0 || this.#area) {
        const [ax, ay, bx, by] = [inside(x0, width), inside(y0, height), inside(x, width), inside(y, height)];
        this.#area = { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 };
      }
    } else if (tool === "slice") this.#guide >= 0 && this.#moveGuide(this.#toMark(p));
    else if (tool === "hitbox") this.#hitbox[this.#corner] = this.#snapped(this.#toMark(p));
    else if (tool === "centre") this.#centre = this.#snapped(this.#toMark(p), 2);
    this.#last = { x, y };
    this.#tell();
    this.#view.redraw();
  }

  #up(e) {
    if (this.#start && this.#tools.value === "frames") this.#animation.up(e.shiftKey || e.ctrlKey || e.metaKey);
    if (this.#start && this.#tools.value === "centre") this.#keepCentre();
    this.#start = null;
    if (this.#stroke) {
      this.#stroke = null;
      this.#commit();
    }
    this.#buttons();
  }

  #cancel() {
    this.#stroke?.reset();
    this.#animation?.cancel();
    this.#start = this.#stroke = null;
    this.#refresh();
  }

  async #write(x, y) {
    const T = this.#T, answer = await askFields(this.element, { title: T.text, ok: T.ok, cancel: T.cancel, fields: [{ name: "text", label: T.text, type: "text", value: "" }, { name: "size", label: T.textSize, type: "number", value: Math.max(8, Math.min(200, Math.round(this.#picture.height / 5))), min: 5, max: 500 }, { name: "pixels", label: T.pixelLetters, type: "checkbox", value: this.#picture.height <= 128 }] });
    if (!answer?.text.trim()) return;
    if (answer.pixels) {
      const k = Math.max(1, Math.round(answer.size / 9)), dots = [], [w, h] = pixelText(answer.text, (x, y) => dots.push([x, y])), out = blank(Math.min(LARGEST, w * k), h * k), stroke = new Stroke(out, this.#colour, 1);
      for (const [x, y] of dots) stroke.rectangle(x * k, y * k, x * k + k - 1, y * k + k - 1, true);
      this.#float(out, x, y);
      return this.#view.canvas.focus({ preventScroll: true });
    }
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
    if (MARKS.includes(tool)) {
      const [method, args] = this.#marks();
      copyCode(`this.${method}(${args});`, say, T);
    }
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
      const { x, y } = this.#area, step = e.shiftKey ? 10 : 1;
      this.#area = { ...this.#area, x: x + arrow[0] * step, y: y + arrow[1] * step };
      this.#compose();
    } else if (key === "[" || key === "]") {
      this.#size = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(this.#size) + (key === "]" ? 1 : -1)))];
      this.#fields.size.value = this.#size;
    } else if (KEYS[key] && (key !== "f" || this.#animation?.isOpen)) this.#tools.value = KEYS[key];
    else return;
    done();
    this.#tell();
    this.#view.redraw();
  }

  // ---- drawing

  #draw(c, pixel) {
    const { width, height } = this.#picture, a = this.#area, tool = this.#tools.value;
    drawChequers(c, width, height, pixel);
    this.#frames?.drawOnion(c);
    c.drawImage(this.#shown, 0, 0);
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
    if (tool === "frames") {
      c.save();
      c.scale(this.#density, this.#density);
      this.#animation.draw(c, pixel / this.#density);
      c.restore();
    }
    if (a) {
      drawFrame(c, a.x, a.y, a.w, a.h, pixel);
      if (tool === "select" && !(this.#start && !this.#start.mode && !this.#start.area)) {
        const h = this.#handles();
        c.strokeStyle = "#007864";
        c.fillStyle = "#fff";
        c.lineWidth = 2 * pixel;
        c.beginPath();
        c.moveTo(h.middle, h.edge);
        c.lineTo(h.turn.x, h.turn.y);
        c.stroke();
        for (const q of [h.turn, h.scale]) {
          if (!q) continue;
          c.beginPath();
          c.arc(q.x, q.y, 5.5 * pixel, 0, 7);
          c.fill();
          c.stroke();
        }
      }
    }
    const m = this.#mouse;
    if (m && !this.#start && ["pencil", "eraser", "line", "rectangle", "ellipse"].includes(tool)) {
      const from = Math.floor((this.#size - 1) / 2);
      drawFrame(c, m.x - from, m.y - from, this.#size, this.#size, pixel);
    }
    if (MARKS.includes(tool) && this.#cell) {
      const { x, y, w, h } = this.#cell, d = this.#density, q = pixel / d;
      c.save();
      c.scale(d, d);
      if (this.#cells().length > 1 || w * d < width || h * d < height) {
        // the marks belong to one frame
        c.fillStyle = "rgb(255 255 255 / .6)";
        c.beginPath();
        c.rect(0, 0, width / d, height / d);
        c.rect(x, y, w, h);
        c.fill("evenodd");
        c.strokeStyle = "rgb(0 0 0 / .3)";
        c.lineWidth = q;
        for (const o of this.#cells()) c.strokeRect(o.x, o.y, o.w, o.h);
        drawFrame(c, x, y, w, h, q);
      }
      c.translate(x, y);
      if (tool === "slice" && this.#slice) {
        c.strokeStyle = "#1d4ed8";
        c.lineWidth = 2 * q;
        for (const [isVertical, at] of this.#guides()) {
          c.beginPath();
          isVertical ? (c.moveTo(at, -12 * q), c.lineTo(at, h + 12 * q)) : (c.moveTo(-12 * q, at), c.lineTo(w + 12 * q, at));
          c.stroke();
        }
      }
      if (this.#hasFacing) {
        const { x: from, y: at } = this.#centreNow(), end = from + Math.max(w / 3, 30 * q);
        for (const [colour, thick] of [["#fff", 5], ["#ff7800", 2.5]]) {
          c.strokeStyle = colour;
          c.lineWidth = thick * q;
          c.beginPath();
          c.moveTo(from, at);
          c.lineTo(end, at);
          c.moveTo(end - 8 * q, at - 6 * q);
          c.lineTo(end, at);
          c.lineTo(end - 8 * q, at + 6 * q);
          c.stroke();
        }
      }
      if (tool !== "slice") {
        this.#drawHitbox(c, q, true);
        const at = this.#centreNow();
        this.#drawCross(c, at.x, at.y, q);
      }
      c.restore();
    }
  }

  /** For tests. */
  get view() { return this.#view; }
  hide() { this.#drop(); }
  destroy() {
    this.#isDestroyed = true;
    this.#animation?.destroy();
    this.#frames?.destroy();
    this.#view.destroy();
  }
}

export const newPicture = (width = 48, height = 48) => encode(blank(width, height));

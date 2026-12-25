// The stage designer and the chooser for bundled pictures and sounds. Only loaded when one of them is opened.
import { button, drawFrame, gap, isTyping, javaString, make, View } from "./edit-parts.js";
import * as code from "./stage-code.js";

const en = {
  add: "New sprite", backdrop: "Backdrop", front: "To the front", back: "To the back", delete: "Take off the stage", code: "Show the code", undo: "Undo (Ctrl+Z)", redo: "Redo (Ctrl+Y)", fit: "Show everything", grid: "Grid: move in steps of 10", stage: "The stage with its sprites",
  size: "Size", direction: "Direction", tip: "Click a sprite and drag it. What you do here is written into your code.", none: "Nothing on the stage yet. Add a sprite!", readOnly: "This file cannot be changed.",
  isCode: "Your program computes this value. Change it in the code.", isUsed: name => `Other code uses ${name}. Delete it in the code.`, noOrder: "The order depends on your code. Change it there.",
  chooseFigure: "New sprite", chooseBackdrop: "Backdrop", choosePicture: "Insert picture", chooseSound: "Insert sound", search: "Search: alien, coin, ship …", classes: "Your classes", own: "Your pictures", ownSounds: "Your sounds", bundled: "Bundled with Scratch for Java", cancel: "Cancel", nothing: "Nothing found.", play: "Listen",
};
const de = {
  add: "Neue Figur", backdrop: "Bühnenbild", front: "Nach vorne", back: "Nach hinten", delete: "Von der Bühne nehmen", code: "Code zeigen", undo: "Rückgängig (Strg+Z)", redo: "Wiederholen (Strg+Y)", fit: "Alles zeigen", grid: "Gitter: in 10er-Schritten bewegen", stage: "Die Bühne mit ihren Figuren",
  size: "Größe", direction: "Richtung", tip: "Klicke eine Figur an und ziehe sie. Was du hier tust, wird in deinen Code geschrieben.", none: "Noch steht nichts auf der Bühne. Füge eine Figur hinzu!", readOnly: "Diese Datei lässt sich nicht ändern.",
  isCode: "Diesen Wert berechnet dein Programm. Ändere ihn im Code.", isUsed: name => `Anderer Code benutzt ${name}. Lösche es im Code.`, noOrder: "Die Reihenfolge hängt von deinem Code ab. Ändere sie dort.",
  chooseFigure: "Neue Figur", chooseBackdrop: "Bühnenbild", choosePicture: "Bild einfügen", chooseSound: "Klang einfügen", search: "Suchen (englisch): alien, coin, ship …", classes: "Deine Klassen", own: "Deine Bilder", ownSounds: "Deine Klänge", bundled: "In Scratch for Java enthalten", cancel: "Abbrechen", nothing: "Nichts gefunden.", play: "Anhören",
};
const words = isGerman => isGerman ? de : en;

/** `library`: { catalog(): { images, sounds }, url(path) } of the bundled files; `project`: { url(path) }. Pictures are loaded once. */
export class Pictures {
  #project; #library; #images = new Map(); #catalog = null;
  constructor(project, library) {
    this.#project = project;
    this.#library = library;
  }
  /** All bundled pictures and sounds. */
  catalog() { return this.#catalog ??= this.#library.catalog().then(c => ({ images: c?.images ?? [], sounds: c?.sounds ?? [], byName: new Map((c?.images ?? []).flatMap(i => [[i.id, i], [i.referenceName, i], [i.name, i]]).reverse()) })).catch(e => {
    this.#catalog = null;
    throw e;
  }); }
  libraryUrl(path) { return this.#library.url(path); }
  librarySheet(path) { return this.#load(path, () => this.#library.url(path)); }
  async #load(path, find) {
    const url = await find();
    if (!url) return null;
    const known = this.#images.get(path);
    if (known?.url === url) return known.image;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url;
    const entry = { url, image: image.decode().then(() => image, () => null) };
    this.#images.set(path, entry);
    return entry.image;
  }
  /** A picture as the program sees it: { image, x, y, width, height, turn, density }, or null. `turn`: bundled ones are turned to face right. */
  async find(path, part = null) {
    const image = await this.#load(path, () => this.#project.url(path));
    if (image) {
      const density = Number(/@(\d)x\.\w+$/.exec(path)?.[1] ?? 1), [x, y, width, height] = part ?? [0, 0, image.naturalWidth, image.naturalHeight];
      return { image, x, y, width, height, turn: 0, density };
    }
    if (path.includes(".")) return null;
    const { byName } = await this.catalog(), found = byName.get(path), sheet = found && await this.librarySheet(found.sheetPath);
    return sheet ? { image: sheet, x: found.x, y: found.y, width: found.width, height: found.height, turn: 90 - (found.direction ?? 90), density: 1 } : null;
  }
}

/** Width and height of a picture as it is worn. */
const measure = p => p.turn % 180 ? [p.height, p.width] : [p.width, p.height];
/** Draws it around the middle. */
function draw(c, p, scale = 1) {
  c.save();
  c.rotate(p.turn * Math.PI / 180);
  c.scale(scale / p.density, scale / p.density);
  c.drawImage(p.image, p.x, p.y, p.width, p.height, -p.width / 2, -p.height / 2, p.width, p.height);
  c.restore();
}

/**
 * Asks for a picture or a sound: resolves to { class } or { path } or null. `kind`: "figure", "backdrop", "picture", "sound";
 * `own`: files of the project; `classes`: [{ name, costume }].
 */
export async function choose(parent, { kind, isGerman, pictures, own, classes = [], urlOf }) {
  const T = words(isGerman), isSound = kind === "sound", { images, sounds } = await pictures.catalog().catch(() => ({ images: [], sounds: [] }));
  const search = make("input", { type: "search", placeholder: T.search, ariaLabel: T.search, spellcheck: false, autocomplete: "off" }), list = make("div", { className: "choose-list" }), audio = new Audio();
  const dialog = make("dialog", { className: "choose" }, make("form", { method: "dialog" }, make("b", {}, T[{ figure: "chooseFigure", backdrop: "chooseBackdrop", picture: "choosePicture", sound: "chooseSound" }[kind]]), search, list, make("div", { className: "choices" }, make("button", { type: "button", onclick: () => dialog.close() }, T.cancel))));
  let answer = null;
  const take = value => {
    answer = value;
    dialog.close();
  };
  const seen = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) {
      seen.unobserve(target);
      target.show();
    }
  }, { root: list, rootMargin: "120px" });
  const tile = (label, value, picture) => {
    const canvas = make("canvas", { width: 112, height: 112 }), b = make("button", { type: "button", className: "tile", title: label, onclick: () => take(value) }, canvas, make("span", {}, label));
    b.show = async () => {
      const p = await picture().catch(() => null);
      if (!p) return;
      const c = canvas.getContext("2d"), [w, h] = [p.width, p.height], scale = Math.min(104 / w, 104 / h, 4);
      c.translate(56, 56);
      c.imageSmoothingEnabled = scale < 1;
      // as it is drawn on the sheet, not turned
      draw(c, { ...p, turn: 0, density: 1 }, scale);
    };
    seen.observe(b);
    return b;
  };
  const row = (label, value, url) => make("div", { className: "sound" }, button("play", T.play, async () => {
    if (!audio.paused && audio.dataset.of === label) return audio.pause();
    audio.dataset.of = label;
    audio.src = await url();
    audio.play().catch(() => { });
  }), make("button", { type: "button", className: "name", onclick: () => take(value) }, label));
  const group = (title, nodes) => nodes.length ? [make("h4", {}, title), make("div", { className: isSound ? "sounds" : "tiles-grid" }, ...nodes)] : [];
  const fill = () => {
    const wanted = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean), fits = text => wanted.every(w => text.toLowerCase().includes(w));
    seen.disconnect();
    const nodes = isSound
      ? [...group(T.ownSounds, own.filter(fits).map(p => row(p, { path: p }, () => urlOf(p)))), ...group(T.bundled, sounds.filter(s => fits(s.path)).map(s => row(s.id, { path: s.path }, () => pictures.libraryUrl(s.path))))]
      : [
        ...group(T.classes, classes.filter(k => fits(k.name)).map(k => tile(k.name, { class: k.name }, async () => k.costume && pictures.find(k.costume.path, k.costume.part)))),
        ...group(T.own, own.filter(fits).map(p => tile(p, { path: p }, () => pictures.find(p)))),
        ...group(T.bundled, images.filter(i => fits(i.name + " " + i.sheet)).sort((a, b) => kind === "backdrop" ? /back|bg/i.test(b.name) - /back|bg/i.test(a.name) : 0).map(i => tile(i.referenceName ?? i.name, { path: i.referenceName ?? i.name }, async () => ({ image: await pictures.librarySheet(i.sheetPath), ...i })))),
      ];
    list.replaceChildren(...nodes.length ? nodes : [make("p", {}, T.nothing)]);
    list.scrollTop = 0;
  };
  search.oninput = fill;
  search.onkeydown = e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    list.querySelector("button.tile, button.name")?.focus();
  };
  dialog.addEventListener("keydown", e => e.stopPropagation());
  parent.append(dialog);
  fill();
  return new Promise(resolve => {
    dialog.onclose = () => {
      seen.disconnect();
      audio.pause();
      dialog.remove();
      resolve(answer);
    };
    dialog.showModal();
  });
}
/** What stands in Java for a picture or sound. */
export const textFor = path => javaString(path);

/**
 * `options`: { isGerman, pictures, files(), ownPictures(), edit(path, changes), create(path, text), undo(path), redo(path), open(path, offset), isLocked(path) }
 */
export class Designer {
  #o; #T; #view; #stage = null; #worn = new Map(); #known = new Map(); #backdrop = null; #chosen = null; #drag = null; #grid = true; #turn = 0; #parts = {};

  constructor(options) {
    this.#o = options;
    const T = this.#T = words(options.isGerman), P = this.#parts;
    this.#view = new View({ label: T.stage, draw: (c, pixel) => this.#draw(c, pixel), down: (p, e) => this.#down(p, e), move: p => this.#move(p), up: () => this.#up(), cancel: () => { this.#drag = null; this.#view.redraw(); }, hover: p => this.#hover(p) });
    P.grid = button("grid", T.grid, () => {
      this.#grid = !this.#grid;
      this.#buttons();
      this.#view.redraw();
    });
    const number = (key, label, name) => {
      const input = P[key] = make("input", { type: "number", step: 1, ariaLabel: label, title: label, data: { value: key } });
      input.onchange = () => {
        const v = input.valueAsNumber, f = this.#figure;
        if (f && Number.isFinite(v)) this.#set(f, key === "x" ? "position" : key === "y" ? "position" : key, key === "x" ? [v, f.y.value] : key === "y" ? [f.x.value, v] : key === "size" ? Math.max(1, v) : v);
        this.#form();
      };
      return make("label", { title: label }, name, input);
    };
    P.front = button("up", T.front, () => this.#order(true));
    P.back = button("down", T.back, () => this.#order(false));
    P.delete = button("remove", T.delete, () => this.#remove());
    P.code = button("code", T.code, () => this.#show());
    P.name = make("b", { className: "figure-name" });
    P.form = make("div", { className: "tool-bar options" }, P.name, number("x", "x", "x"), number("y", "y", "y"), number("size", T.size, T.size), number("direction", T.direction, T.direction), P.front, P.back, P.code, P.delete);
    P.status = make("div", { className: "tool-status", ariaLive: "polite" });
    P.which = make("select", { ariaLabel: T.stage, onchange: () => { this.show(P.which.value); } });
    P.add = button("add", T.add, () => this.#add(), { text: true });
    P.add.dataset.do = "add";
    P.backdrop = button("new-rectangle", T.backdrop, () => this.#setBackdrop(), { text: true });
    P.backdrop.dataset.do = "backdrop";
    this.element = make("div", { className: "tool designer" },
      make("div", { className: "tool-bar" }, P.which, P.add, P.backdrop, gap(), button("undo", T.undo, () => this.undo()), button("redo", T.redo, () => this.redo()), gap(), P.grid, button("fit", T.fit, () => this.#view.fit())),
      make("div", { className: "tool-middle" }, this.#view.canvas), P.form, P.status);
    this.element.addEventListener("keydown", e => this.#key(e));
    this.#view.canvas.addEventListener("dblclick", () => {
      const f = this.#figure, own = f && this.#stage.classes.get(f.type);
      if (own) this.#o.open(own.path, own.from);
    });
  }

  get #figure() { return this.#chosen === null ? null : this.#stage?.figures[this.#chosen] ?? null; }
  /** For tests and the page. */
  get figures() { return this.#stage?.figures ?? []; }
  toWindow(x, y) { return this.#view.toWindow(x + this.#stage.width / 2, this.#stage.height / 2 - y); }

  /** Reads the code again; `name`: the class of another stage. */
  async show(name = this.#stage?.name) {
    const files = this.#o.files(), stages = code.stagesOf(files), wanted = stages.find(s => s.name === name) ?? stages[0], turn = ++this.#turn, P = this.#parts;
    const stage = wanted ? code.readStage(files, wanted.name) : null;
    if (stage?.name !== this.#stage?.name) this.#chosen = null;
    if (!stage) {
      this.#stage = null;
      return this.#buttons();
    }
    const wornBy = f => f.costumes[f.costume] ?? f.costumes[0], keyOf = c => JSON.stringify([c.path, c.part]), wanting = [...stage.figures.map(wornBy).filter(Boolean), ...stage.backdrop ? [{ path: stage.backdrop.path, part: null }] : []];
    // at once with the pictures that are known, so that the next click meets what the code says
    this.#stage = stage;
    if (this.#chosen !== null && this.#chosen >= stage.figures.length) this.#chosen = null;
    const wear = () => {
      this.#worn = new Map(stage.figures.map(f => [f, wornBy(f) ? this.#known.get(keyOf(wornBy(f))) ?? null : null]));
      this.#backdrop = stage.backdrop ? this.#known.get(keyOf({ path: stage.backdrop.path, part: null })) ?? null : null;
      this.#view.redraw();
    };
    wear();
    P.which.replaceChildren(...stages.map(s => make("option", { value: s.name, selected: s.name === stage.name }, s.name)));
    P.which.hidden = stages.length < 2;
    this.#view.resize(stage.width, stage.height);
    this.#buttons();
    await Promise.all(wanting.map(async c => this.#known.set(keyOf(c), await this.#o.pictures.find(c.path, c.part).catch(() => null))));
    if (turn === this.#turn) wear();
  }

  #buttons() {
    const P = this.#parts;
    P.grid.ariaPressed = String(this.#grid);
    P.add.disabled = P.backdrop.disabled = !this.#stage;
    this.#form();
  }
  #form() {
    const P = this.#parts, f = this.#figure, T = this.#T;
    P.form.style.visibility = f ? "" : "hidden";
    if (!f) return this.#say(this.#stage?.figures.length ? T.tip : T.none);
    P.name.textContent = f.name ? `${f.name} · ${f.type}` : f.type;
    for (const key of ["x", "y", "size", "direction"]) {
      P[key].value = Math.round((this.#drag?.values?.[key] ?? f[key].value) * 100) / 100;
      P[key].disabled = code.change(this.#stage, f, key === "x" || key === "y" ? "position" : key, key === "x" || key === "y" ? [0, 0] : 1) === null || this.#isText(f) && key !== "x" && key !== "y";
      P[key].title = P[key].disabled ? T.isCode : "";
    }
    this.#say(P.x.disabled ? T.isCode : T.tip);
  }
  #say(text) { this.#parts.status.textContent = text; }
  #isText(f) { return f.kind === "Text"; }

  // ---- changes: always through the code

  #apply(changes, refusal = this.#T.isCode) {
    if (!changes) return this.#say(refusal), false;
    if (!changes.length) return true;
    if (this.#o.isLocked(changes[0].path)) return this.#say(this.#T.readOnly), false;
    this.#o.edit(changes[0].path, changes);
    return true;
  }
  #set(f, key, value) { return this.#apply(code.change(this.#stage, f, key, value)); }
  #remove() {
    const f = this.#figure;
    if (f && this.#apply(code.remove(this.#stage, f), this.#T.isUsed(f.name))) this.#chosen = null;
    this.#view.canvas.focus();
  }
  #order(toFront) {
    const f = this.#figure, index = toFront ? this.figures.length - 1 : 0;
    if (f && this.#apply(code.reorder(this.#stage, f, toFront), this.#T.noOrder)) this.#chosen = index;
    this.#buttons();
  }
  async #add() {
    const files = this.#o.files(), found = await choose(this.element, { kind: "figure", isGerman: this.#o.isGerman, pictures: this.#o.pictures, own: this.#o.ownPictures(), classes: code.figuresOf(files) });
    if (!found || !this.#stage) return;
    if (this.#o.isLocked(this.#stage.path)) return this.#say(this.#T.readOnly);
    let type = found.class;
    if (!type) {
      const made = code.newFigure(files, this.#stage, found.path);
      this.#o.create(made.path, made.text);
      type = made.name;
      await this.show();
    }
    // not exactly on top of another one
    let at = 0;
    while (this.figures.some(f => f.x.value === at && f.y.value === at) && at < 200) at += 20;
    const count = this.figures.length;
    if (this.#apply(code.add(this.#stage, type, at, at))) this.#chosen = count;
    this.#view.canvas.focus();
  }
  async #setBackdrop() {
    const found = await choose(this.element, { kind: "backdrop", isGerman: this.#o.isGerman, pictures: this.#o.pictures, own: this.#o.ownPictures() });
    if (found && this.#stage) this.#apply(code.setBackdrop(this.#stage, found.path));
  }
  #show() {
    const f = this.#figure;
    if (f) this.#o.open(this.#stage.path, (f.calls[0] ?? f.statement ?? f.field ?? f.add).from);
  }
  undo() { if (this.#stage) this.#o.undo(this.#stage.path); }
  redo() { if (this.#stage) this.#o.redo(this.#stage.path); }

  // ---- the picture

  /** How it is drawn: { x, y, scale, mirrored, angle, w, h, ox, oy } in the units of the canvas; the angle in radians, clockwise. */
  #place(f) {
    const v = this.#drag?.figure === f ? this.#drag.values : null, get = key => v?.[key] ?? f[key].value, p = this.#worn.get(f), scale = get("size") / 100, direction = get("direction");
    let [w, h] = p ? measure(p).map(n => n / p.density) : [80, 40];
    let ox = f.center ? f.center[0] - w / 2 : 0, oy = f.center ? f.center[1] - h / 2 : 0;
    if (this.#isText(f)) [w, h] = this.#textSize(f);
    const left = Math.sin(direction * Math.PI / 180) < -1e-9, isTurned = f.style === "ALL_AROUND" && !this.#isText(f);
    return { x: get("x") + this.#stage.width / 2, y: this.#stage.height / 2 - get("y"), scale: this.#isText(f) ? 1 : scale, mirrored: f.style === "LEFT_RIGHT" && left, angle: isTurned ? (direction - 90) * Math.PI / 180 : 0, w, h, ox, oy };
  }
  #textSize(f) {
    const c = this.#view.canvas.getContext("2d");
    c.save();
    c.font = "16px sans-serif";
    const w = c.measureText(f.text ?? f.name ?? "Text").width;
    c.restore();
    return [w + 12, 24];
  }
  #draw(c, pixel) {
    const s = this.#stage;
    if (!s) return;
    const { width: w, height: h } = s;
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.fillStyle = "#fff";
    c.fill();
    if (s.color) {
      c.fillStyle = s.color;
      c.fill();
    }
    c.clip();
    if (this.#backdrop) {
      c.save();
      c.translate(w / 2, h / 2);
      const [bw, bh] = measure(this.#backdrop);
      if (s.backdrop.isStretched) c.scale(w / bw * this.#backdrop.density, h / bh * this.#backdrop.density);
      draw(c, this.#backdrop);
      c.restore();
    }
    if (this.#grid) {
      c.lineWidth = pixel;
      c.strokeStyle = "rgb(0 0 0 / .13)";
      c.beginPath();
      for (let x = w / 2 % 50; x < w; x += 50) c.moveTo(x, 0), c.lineTo(x, h);
      for (let y = h / 2 % 50; y < h; y += 50) c.moveTo(0, y), c.lineTo(w, y);
      c.stroke();
      c.strokeStyle = "rgb(0 0 0 / .35)";
      c.beginPath();
      c.moveTo(w / 2, 0), c.lineTo(w / 2, h), c.moveTo(0, h / 2), c.lineTo(w, h / 2);
      c.stroke();
    }
    c.restore();
    for (const f of s.figures) {
      const p = this.#worn.get(f), at = this.#place(f), isOff = at.x < 0 || at.y < 0 || at.x > w || at.y > h;
      c.save();
      c.globalAlpha = !f.visible ? 0.35 : isOff ? 0.6 : 1;
      this.#enter(c, at);
      if (p) draw(c, p);
      else {
        c.fillStyle = this.#isText(f) ? "rgb(255 255 255 / .75)" : "#b5e3d8";
        c.fillRect(-at.w / 2, -at.h / 2, at.w, at.h);
        c.fillStyle = "#004c45";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = this.#isText(f) ? "16px sans-serif" : "13px sans-serif";
        c.fillText(this.#isText(f) ? f.text ?? f.name ?? "Text" : f.type, 0, 0, at.w);
      }
      c.restore();
    }
    const f = this.#figure;
    if (!f) return;
    const at = this.#place(f);
    c.save();
    this.#enter(c, at);
    drawFrame(c, -at.w / 2, -at.h / 2, at.w, at.h, pixel / at.scale * 1.5);
    c.restore();
    for (const [x, y] of Object.values(this.#handles(at, pixel, f))) {
      c.beginPath();
      c.arc(x, y, 6 * pixel, 0, 7);
      c.fillStyle = "#fff";
      c.fill();
      c.lineWidth = 2 * pixel;
      c.strokeStyle = "#007864";
      c.stroke();
    }
  }
  #enter(c, at) {
    c.translate(at.x, at.y);
    c.rotate(at.angle);
    c.scale(at.mirrored ? -at.scale : at.scale, at.scale);
    c.translate(-at.ox, -at.oy);
  }
  /** Points to pull: the size at a corner, the direction above the front. */
  #handles(at, pixel, f) {
    if (this.#isText(f)) return {};
    const to = (x, y) => [at.x + x * Math.cos(at.angle) - y * Math.sin(at.angle), at.y + x * Math.sin(at.angle) + y * Math.cos(at.angle)], k = at.mirrored ? -at.scale : at.scale, found = {}, can = key => code.change(this.#stage, f, key, 1) !== null;
    if (can("size")) found.size = to((at.w / 2 - at.ox) * k, (at.h / 2 - at.oy) * at.scale);
    if (can("direction") && f.style === "ALL_AROUND") found.direction = to((at.w / 2 - at.ox) * k + 22 * pixel, 0);
    return found;
  }
  #hits(f, { x, y }) {
    const at = this.#place(f), dx = x - at.x, dy = y - at.y, u = dx * Math.cos(at.angle) + dy * Math.sin(at.angle), v = -dx * Math.sin(at.angle) + dy * Math.cos(at.angle), room = 4 / this.#view.zoom;
    return Math.abs(u / (at.mirrored ? -at.scale : at.scale) + at.ox) <= at.w / 2 + room / at.scale && Math.abs(v / at.scale + at.oy) <= at.h / 2 + room / at.scale;
  }
  #handleAt(p, reach = 11) {
    const f = this.#figure;
    if (!f) return null;
    return Object.entries(this.#handles(this.#place(f), 1 / this.#view.zoom, f)).find(([, [x, y]]) => Math.hypot(p.x - x, p.y - y) * this.#view.zoom < reach)?.[0] ?? null;
  }
  #hover(p) {
    if (this.#drag || !this.#stage) return;
    const handle = p && this.#handleAt(p);
    this.#view.canvas.style.cursor = handle === "size" ? "nwse-resize" : handle ? "grab" : p && this.figures.some(f => this.#hits(f, p)) ? "move" : "default";
  }

  #down(p, e) {
    if (!this.#stage) return;
    const handle = this.#handleAt(p, e.pointerType === "touch" ? 22 : 11);
    if (!handle) {
      const index = this.figures.findLastIndex(f => this.#hits(f, p));
      this.#chosen = index < 0 ? null : index;
    }
    const f = this.#figure;
    this.#form();
    this.#view.redraw();
    if (f && (handle || code.change(this.#stage, f, "position", [0, 0]))) this.#drag = { figure: f, kind: handle ?? "position", from: p, x: f.x.value, y: f.y.value, size: f.size.value, isMoved: false, values: {} };
  }
  #move(p) {
    const d = this.#drag;
    if (!d) return;
    const dx = p.x - d.from.x, dy = p.y - d.from.y;
    if (!d.isMoved && Math.hypot(dx, dy) * this.#view.zoom < 4) return;
    d.isMoved = true;
    const x = d.x + this.#stage.width / 2, y = this.#stage.height / 2 - d.y, step = this.#grid ? 10 : 1;
    if (d.kind === "position") d.values = { x: Math.round((d.x + dx) / step) * step, y: Math.round((d.y - dy) / step) * step };
    else if (d.kind === "size") d.values = { size: Math.max(1, Math.round(d.size * Math.hypot(p.x - x, p.y - y) / Math.max(1, Math.hypot(d.from.x - x, d.from.y - y)))) };
    else {
      const turn = this.#grid ? 15 : 1, angle = Math.round((Math.atan2(p.y - y, p.x - x) * 180 / Math.PI + 90) / turn) * turn;
      d.values = { direction: (angle % 360 + 360) % 360 };
    }
    this.#form();
    this.#view.redraw();
  }
  #up() {
    const d = this.#drag;
    this.#drag = null;
    if (d?.isMoved) this.#set(d.figure, d.kind, d.kind === "position" ? [d.values.x, d.values.y] : d.values[d.kind]);
    this.#view.redraw();
  }

  #key(e) {
    if (isTyping(e) || e.composedPath().some(n => n.localName === "dialog")) return;
    const f = this.#figure, step = e.shiftKey ? 10 : 1, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key], isCommand = e.ctrlKey || e.metaKey;
    if (isCommand && e.key.toLowerCase() === "z") e.shiftKey ? this.redo() : this.undo();
    else if (isCommand && e.key.toLowerCase() === "y") this.redo();
    else if (f && move && !isCommand && e.target === this.#view.canvas) this.#set(f, "position", [f.x.value + move[0], f.y.value + move[1]]);
    else if (f && (e.key === "Delete" || e.key === "Backspace")) this.#remove();
    else if (f && e.key === "Escape") {
      this.#chosen = null;
      this.#buttons();
      this.#view.redraw();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  destroy() { this.#view.destroy(); }
}

export const designerStyle = `
#designer { display: flex; min-height: 0; container: designer / inline-size; }
#designer[hidden] { display: none; }
#designer .tool { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; font-size: 13px; }
.designer .options input { width: 62px; }
.designer .figure-name { margin-inline-end: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 210px; }
.designer .surface { cursor: default; }
dialog.choose { width: min(720px, 94vw); height: min(640px, 88vh); padding: 14px; }
dialog.choose form { height: 100%; display: flex; flex-direction: column; gap: 9px; }
dialog.choose .choose-list { flex: 1; min-height: 0; overflow: auto; }
dialog.choose h4 { margin: 10px 0 6px; font-size: 13px; color: var(--soft); }
dialog.choose .tiles-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 6px; }
dialog.choose button.tile { height: auto; min-width: 0; padding: 5px; display: flex; flex-direction: column; align-items: center; gap: 3px; border: 1px solid var(--line); }
dialog.choose .tile canvas { width: 56px; height: 56px; }
dialog.choose .tile span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
dialog.choose .sound { display: flex; align-items: center; gap: 4px; }
dialog.choose .sound button { height: 32px; min-width: 32px; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; }
dialog.choose .sound .name { flex: 1; min-width: 0; justify-content: start; border: 0; }
dialog.choose .icon { width: 17px; height: 17px; }
`;

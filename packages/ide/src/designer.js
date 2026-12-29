// The stage designer and the chooser for bundled pictures and sounds. Only loaded when one of them is opened.
import { painted } from "./pixels.js";
import { askFields, button, drawFrame, foot, gap, isTyping, javaString, make, View } from "./edit-parts.js";
import * as code from "./stage-code.js";
import { openMenu } from "./menu.js";

const en = {
  text: "New text", textWords: "Words (\\n begins a new line)", textWidth: "Width before a new line begins; 0 for none", textStyle: "Look", textStyles: { PLAIN: "Plain", BOX: "Box", SPEAK: "Speech bubble", THINK: "Thought bubble" }, hello: "Hello!",
  rename: "Rename …", newName: "New name", renameNot: name => `"${name}" cannot be used here: the code already has it, or other files use the old name.`, rotation: "Rotation style", rotations: { ALL_AROUND: "All around", LEFT_RIGHT: "Left and right", DONT: "Do not rotate" }, costume: "Costume it starts with",
  hitboxes: "Show hitboxes", bigger: "Larger", smaller: "Smaller", colour: "Colour behind the backdrops", noColour: "White again", more: "More", earlier: "Move up", later: "Move down", stretch: "Fill the whole stage", noStretch: "Keep its own size", first: "Begin with it",
  sounds: "Sounds", addSound: "New sound", removeSound: "Remove", costumes: "Costumes", addCostume: "New costume", openPicture: "Edit the picture", assets: name => `Costumes and sounds of ${name}`, assetsShort: "Costumes and sounds …", openClass: "Open the class", close: "Close", isNamed: name => `The code uses "${name}". Change it there first.`, none2: "None yet",
  stages: "Stages", stageMenu: "Stage", viewControls: "View", newStage: "New stage …", copyStage: "Duplicate this stage …", renameStage: "Rename this stage …", removeStage: "Delete this stage …", removeStageQuestion: name => `Delete the stage ${name} with its file?`, stageUsed: files => `Still used in ${files}. Change it there first.`, begin: "Begin with this stage", isFirst: "The program begins with this stage",
  copySwitch: "Copy the code that switches to this stage", copied: code => `Copied: ${code}`, windowSettings: "Window …", pixelArt: "Sharp pixels (pixel art)", debug: "Start in debug mode", width: "Width", height: "Height", noWindow: "There is no new Window(width, height) with plain numbers in the code.", set: "OK", badName: "This is not a name for a class, or it is taken.", map: name => `Map: ${name}`, openMap: "Edit the map",
  sprites: "Sprites", backdrops: "Backdrops", copy: "Duplicate", visible: "Visible", place: "Put on the stage", another: "Put another one on the stage", placed: n => `${n} on the stage`, off: "not on the stage", noPlace: "This class needs other objects to be made. Do it in the code.",
  values: name => `New ${name}`, ok: "Put on the stage", removeBackdrop: "Remove this backdrop", backdropUsed: "Other code switches to this backdrop. Remove it in the code.",
  add: "New sprite", backdrop: "New backdrop", front: "To the front", back: "To the back", delete: "Take off the stage", code: "Show the code", undo: "Undo (Ctrl+Z)", redo: "Redo (Ctrl+Y)", fit: "Show everything", grid: "Grid: move in steps of 10", stage: "The stage with its sprites",
  size: "Size", direction: "Direction", tip: "Drag sprites on the stage, or from below onto it. All of it is written into your code.", none: "Nothing on the stage yet: drag a sprite onto it, or add a new one.", readOnly: "This file cannot be changed.",
  isCode: "Your program computes this value. Change it in the code.", isUsed: name => `Other code uses ${name}. Delete it in the code.`, noOrder: "The order depends on your code. Change it there.",
  chooseFigure: "New sprite", chooseBackdrop: "Backdrop", choosePicture: "Insert picture", chooseSound: "Insert sound", search: "Search: alien, coin, ship …", own: "Your pictures", ownSounds: "Your sounds", bundled: "Bundled with Scratch for Java", cancel: "Cancel", nothing: "Nothing found.", play: "Listen",
};
const de = {
  text: "Neuer Text", textWords: "Wörter (\\n beginnt eine neue Zeile)", textWidth: "Breite, ab der eine neue Zeile beginnt; 0 für keine", textStyle: "Aussehen", textStyles: { PLAIN: "Einfach", BOX: "Kasten", SPEAK: "Sprechblase", THINK: "Denkblase" }, hello: "Hallo!",
  rename: "Umbenennen …", newName: "Neuer Name", renameNot: name => `„${name}“ geht hier nicht: Der Code hat den Namen schon, oder andere Dateien verwenden den alten.`, rotation: "Drehart", rotations: { ALL_AROUND: "Rundherum", LEFT_RIGHT: "Links und rechts", DONT: "Nicht drehen" }, costume: "Kostüm am Anfang",
  hitboxes: "Hitboxen zeigen", bigger: "Größer", smaller: "Kleiner", colour: "Farbe hinter den Bühnenbildern", noColour: "Wieder weiß", more: "Mehr", earlier: "Nach oben", later: "Nach unten", stretch: "Die ganze Bühne füllen", noStretch: "Eigene Größe behalten", first: "Damit beginnen",
  sounds: "Klänge", addSound: "Neuer Klang", removeSound: "Entfernen", costumes: "Kostüme", addCostume: "Neues Kostüm", openPicture: "Bild bearbeiten", assets: name => `Kostüme und Klänge von ${name}`, assetsShort: "Kostüme und Klänge …", openClass: "Klasse öffnen", close: "Schließen", isNamed: name => `Der Code verwendet „${name}“. Ändere ihn zuerst dort.`, none2: "Noch keine",
  stages: "Bühnen", stageMenu: "Bühne", viewControls: "Ansicht", newStage: "Neue Bühne …", copyStage: "Diese Bühne verdoppeln …", renameStage: "Diese Bühne umbenennen …", removeStage: "Diese Bühne löschen …", removeStageQuestion: name => `Die Bühne ${name} mit ihrer Datei löschen?`, stageUsed: files => `Wird noch verwendet in ${files}. Ändere es zuerst dort.`, begin: "Mit dieser Bühne beginnen", isFirst: "Das Programm beginnt mit dieser Bühne",
  copySwitch: "Code kopieren, der zu dieser Bühne wechselt", copied: code => `Kopiert: ${code}`, windowSettings: "Fenster …", pixelArt: "Scharfe Pixel (Pixel-Art)", debug: "Im Debug-Modus starten", width: "Breite", height: "Höhe", noWindow: "Im Code steht kein new Window(Breite, Höhe) mit einfachen Zahlen.", set: "OK", badName: "Das ist kein Name für eine Klasse, oder es gibt ihn schon.", map: name => `Karte: ${name}`, openMap: "Karte bearbeiten",
  sprites: "Figuren", backdrops: "Bühnenbilder", copy: "Duplizieren", visible: "Sichtbar", place: "Auf die Bühne stellen", another: "Noch eine auf die Bühne stellen", placed: n => `${n} auf der Bühne`, off: "nicht auf der Bühne", noPlace: "Diese Klasse braucht andere Objekte. Erzeuge die Figur im Code.",
  values: name => `Neu: ${name}`, ok: "Auf die Bühne stellen", removeBackdrop: "Dieses Bühnenbild entfernen", backdropUsed: "Anderer Code wechselt zu diesem Bühnenbild. Entferne es im Code.",
  add: "Neue Figur", backdrop: "Neues Bühnenbild", front: "Nach vorne", back: "Nach hinten", delete: "Von der Bühne nehmen", code: "Code zeigen", undo: "Rückgängig (Strg+Z)", redo: "Wiederholen (Strg+Y)", fit: "Alles zeigen", grid: "Gitter: in 10er-Schritten bewegen", stage: "Die Bühne mit ihren Figuren",
  size: "Größe", direction: "Richtung", tip: "Ziehe Figuren auf der Bühne oder von unten darauf. Alles wird in deinen Code geschrieben.", none: "Noch steht nichts auf der Bühne: Ziehe eine Figur darauf oder füge eine neue hinzu.", readOnly: "Diese Datei lässt sich nicht ändern.",
  isCode: "Diesen Wert berechnet dein Programm. Ändere ihn im Code.", isUsed: name => `Anderer Code benutzt ${name}. Lösche es im Code.`, noOrder: "Die Reihenfolge hängt von deinem Code ab. Ändere sie dort.",
  chooseFigure: "Neue Figur", chooseBackdrop: "Bühnenbild", choosePicture: "Bild einfügen", chooseSound: "Klang einfügen", search: "Suchen (englisch): alien, coin, ship …", own: "Deine Bilder", ownSounds: "Deine Klänge", bundled: "In Scratch for Java enthalten", cancel: "Abbrechen", nothing: "Nichts gefunden.", play: "Anhören",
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
  /** A picture as the program sees it: { image, x, y, width, height, turn, mirrored, density }, or null. Bundled ones face right, as in the library: drawn facing left they are `mirrored`, facing up or down turned by `turn` degrees. */
  async find(path, part = null) {
    const image = await this.#load(path, () => this.#project.url(path));
    if (image) {
      const density = Number(/@(\d)x\.\w+$/.exec(path)?.[1] ?? 1), [x, y, width, height] = part ?? [0, 0, image.naturalWidth, image.naturalHeight];
      return { image, x, y, width, height, turn: 0, density };
    }
    if (path.includes(".")) return null;
    const { byName } = await this.catalog(), found = byName.get(path), sheet = found && await this.librarySheet(found.sheetPath), facing = ((found?.direction ?? 90) % 360 + 360) % 360, mirrored = facing === 270;
    return sheet ? { image: sheet, x: found.x, y: found.y, width: found.width, height: found.height, turn: mirrored ? 0 : 90 - facing, mirrored, density: 1 } : null;
  }
}

/** Width and height of a picture as it is worn. */
const measure = p => p.turn % 180 ? [p.height, p.width] : [p.width, p.height];
/** Draws it around the middle. */
function draw(c, p, scale = 1) {
  c.save();
  c.rotate(p.turn * Math.PI / 180);
  c.scale((p.mirrored ? -scale : scale) / p.density, scale / p.density);
  c.drawImage(p.image, p.x, p.y, p.width, p.height, -p.width / 2, -p.height / 2, p.width, p.height);
  c.restore();
}

/** A small picture, as it is drawn on the sheet, not turned. */
function thumbnail(canvas, p, isFilled = false) {
  const c = canvas.getContext("2d"), { width: w, height: h } = canvas, room = isFilled ? 0 : 8, fit = [(w - room) / p.width, (h - room) / p.height], scale = isFilled ? Math.max(...fit) : Math.min(...fit, 4);
  c.setTransform(1, 0, 0, 1, w / 2, h / 2);
  c.clearRect(-w / 2, -h / 2, w, h);
  c.imageSmoothingEnabled = scale < 1;
  draw(c, { ...p, turn: 0, mirrored: false, density: 1 }, scale);
}

/**
 * Asks for a picture or a sound: resolves to { path } or null. `kind`: "figure", "backdrop", "picture", "sound"; `own`: files of the project.
 */
export async function choose(parent, { kind, isGerman, pictures, own, urlOf }) {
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
      if (p) thumbnail(canvas, p);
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
  #o; #T; #view; #stage = null; #worn = new Map(); #known = new Map(); #backdrop = null; #chosen = null; #drag = null; #grid = true; #turn = 0; #parts = {}; #sprites = []; #shelved = ""; #pull = null; #hasHitboxes = false; #hitboxes = new Map(); #maps = []; #audio = new Audio();

  constructor(options) {
    this.#o = options;
    const T = this.#T = words(options.isGerman), P = this.#parts;
    this.#view = new View({ label: T.stage, draw: (c, pixel) => this.#draw(c, pixel), down: (p, e) => this.#down(p, e), move: (p, e) => this.#move(p, e), up: () => this.#up(), cancel: () => { this.#drag = null; this.#view.redraw(); }, hover: p => this.#hover(p) });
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
    P.copy = button("copy", T.copy + " (Ctrl+D)", () => this.#copy());
    P.visible = button("eye", T.visible, () => {
      const f = this.#figure;
      if (f) this.#apply(code.setVisible(this.#stage, f, !f.visible));
    });
    P.hitboxes = button("hitbox", T.hitboxes, () => {
      this.#hasHitboxes = !this.#hasHitboxes;
      this.#buttons();
      this.#view.redraw();
    });
    P.name = make("button", { type: "button", className: "figure-name", title: T.rename, onclick: () => this.#rename() });
    const pick = (key, label, entries, action) => P[key] = make("select", { title: label, ariaLabel: label, onchange: () => {
      const f = this.#figure;
      if (f) this.#apply(action(f, P[key].value));
      this.#form();
    } }, ...Object.entries(entries).map(([value, text]) => make("option", { value }, text)));
    pick("style", T.rotation, T.rotations, (f, v) => code.say(this.#stage, f, "setRotationStyle", `RotationStyle.${v}`));
    pick("costume", T.costume, {}, (f, v) => code.say(this.#stage, f, "switchCostume", javaString(v)));
    pick("look", T.textStyle, T.textStyles, (f, v) => code.changeText(this.#stage, f, "style", v));
    P.words = make("input", { type: "text", title: T.textWords, ariaLabel: T.textWords, className: "words", onchange: () => {
      const f = this.#figure;
      if (f) this.#apply(code.changeText(this.#stage, f, "text", P.words.value.replaceAll("\\n", "\n")));
    } });
    P.width = make("input", { type: "number", min: 0, step: 10, title: T.textWidth, ariaLabel: T.textWidth, onchange: () => {
      const f = this.#figure;
      if (f) this.#apply(code.changeText(this.#stage, f, "width", Math.max(0, Math.round(P.width.valueAsNumber) || 0)));
    } });
    P.colour = make("input", { type: "color", title: T.colour, ariaLabel: T.colour, onchange: () => this.#apply(code.setColor(this.#stage, [1, 3, 5].map(i => parseInt(P.colour.value.slice(i, i + 2), 16)))) });
    P.noColour = Object.assign(button("remove", T.noColour, () => this.#apply(code.setColor(this.#stage, null))), { className: "small" });
    P.stages = button(null, T.stageMenu, () => {
      const box = P.stages.getBoundingClientRect();
      this.#stageMenu(box.left, box.bottom + 3);
    }, { text: true });
    P.stages.classList.add("menu-button");
    P.stages.insertAdjacentHTML("beforeend", `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>`);
    P.form = make("div", { className: "tool-bar options" }, P.name, number("x", "x", "x"), number("y", "y", "y"), number("size", T.size, T.size), number("direction", T.direction, T.direction), P.visible, P.costume, P.style, P.words, P.width, P.look);
    P.status = make("span", { ariaLive: "polite" });
    P.which = make("select", { ariaLabel: T.stage, onchange: () => { this.show(P.which.value); } });
    P.add = button("add", T.add, () => this.#add(), { text: true });
    P.add.dataset.do = "add";
    P.backdrop = button("add", T.backdrop, () => this.#addBackdrop());
    P.backdrop.dataset.do = "backdrop";
    P.text = button("text", T.text, () => this.#addText(), { text: true });
    P.text.dataset.do = "text";
    P.sound = button("add", T.addSound, () => this.#addAsset(this.#stage?.name, "sound"));
    P.sounds = make("div", { className: "stage-sounds" });
    P.sprites = make("div", { className: "sprites" });
    P.backdrops = make("div", { className: "backdrops" });
    this.element = make("div", { className: "tool designer" },
      make("div", { className: "tool-bar" }, button("undo", T.undo, () => this.undo()), button("redo", T.redo, () => this.redo()), gap(), P.which, P.stages, make("span", { className: "space" }), P.actions = make("span", { className: "actions" }, P.front, P.back, P.copy, P.code, P.delete)),
      make("div", { className: "tool-middle" }, this.#view.canvas), P.form,
      foot(T, P.status, { smaller: () => this.#view.zoomBy(1 / 1.4), bigger: () => this.#view.zoomBy(1.4), fit: () => this.#view.fit() }, P.hitboxes, P.grid),
      make("div", { className: "shelf" }, make("section", { ariaLabel: T.sprites }, P.sprites), make("section", { ariaLabel: T.backdrops, className: "for-backdrops" }, make("header", {}, make("b", {}, T.backdrops), P.backdrop), P.backdrops, make("label", { className: "behind" }, P.colour, P.noColour), make("header", {}, make("b", {}, T.sounds), P.sound), P.sounds)));
    this.element.addEventListener("keydown", e => this.#key(e));
    this.#view.canvas.addEventListener("contextmenu", e => this.#menu(e.clientX, e.clientY));
    this.#view.canvas.addEventListener("dblclick", () => {
      const f = this.#figure, own = f && this.#stage.classes.get(f.type);
      if (own) this.#o.open(own.path, own.from);
    });
  }

  // ---- texts, names, costumes and sounds

  async #addText() {
    const T = this.#T, answer = await askFields(this.element, { title: T.text, ok: T.ok, cancel: T.cancel, fields: [{ name: "words", label: T.textWords, type: "text", value: T.hello }] }), count = this.figures.length;
    if (answer?.words && this.#stage && this.#apply(code.addText(this.#stage, answer.words.replaceAll("\\n", "\n"), -100, 0))) this.#choose(count);
  }
  async #rename() {
    const T = this.#T, f = this.#figure;
    if (!f?.name) return;
    const answer = await askFields(this.element, { title: T.rename, ok: T.set, cancel: T.cancel, fields: [{ name: "name", label: T.newName, type: "text", value: f.name }] }), name = answer?.name.trim();
    if (name && name !== f.name && this.#figure === f) this.#apply(code.rename(this.#stage, f, name), T.renameNot(name));
  }
  async #addAsset(type, kind) {
    if (!type) return;
    const own = kind === "sound" ? this.#o.ownSounds() : this.#o.ownPictures(), found = await choose(this.element, { kind: kind === "sound" ? "sound" : "picture", isGerman: this.#o.isGerman, pictures: this.#o.pictures, own, urlOf: this.#o.urlOf });
    const assets = found && code.assetsOf(this.#o.files(), type);
    if (assets) this.#apply(code.addAsset(assets, kind, found.path));
  }
  async #listen(path) {
    const isSame = this.#audio.dataset.path === path && !this.#audio.paused;
    this.#audio.pause();
    if (isSame) return;
    this.#audio.dataset.path = path;
    const url = await this.#o.urlOf(path) ?? await this.#o.pictures.libraryUrl(path);
    if (url) {
      this.#audio.src = url;
      this.#audio.play().catch(() => { });
    }
  }
  /** One sound with its buttons. `tell(text)`: why something is not possible. */
  #soundRow(type, s, i, tell, after) {
    const T = this.#T, read = () => code.assetsOf(this.#o.files(), type);
    return make("div", { className: "sound" }, button("play", T.play, () => this.#listen(s.path)), make("span", { title: s.path }, s.name ?? s.path), button("remove", T.removeSound, () => {
      const assets = read(), changes = assets?.sounds[i] ? code.removeAsset(assets, assets.sounds[i]) : [];
      if (!changes) return tell(T.isNamed(s.name));
      this.#apply(changes);
      after?.();
    }));
  }
  /** All costumes and sounds of a class, to add, order, rename and remove. */
  #showAssets(type) {
    const T = this.#T, note = make("p", { className: "note", role: "status" }), costumes = make("div", { className: "costumes" }), sounds = make("div", { className: "stage-sounds" }), read = () => code.assetsOf(this.#o.files(), type), isLocked = this.#o.isLocked(read()?.path ?? "");
    const tell = text => { note.textContent = text; }, act = (change, refusal) => {
      const assets = read(), changes = assets && change(assets);
      tell(!changes ? refusal : "");
      if (changes) this.#apply(changes);
      fill();
    };
    const fill = () => {
      const assets = read();
      if (!assets) return dialog.close();
      costumes.replaceChildren(...assets.costumes.map((s, i) => {
        const canvas = make("canvas", { width: 96, height: 96 }), name = make("input", { type: "text", value: s.name ?? "", ariaLabel: T.newName, disabled: isLocked || s.isMany, onchange: () => name.value.trim() && !assets.costumes.some(o => o.name === name.value.trim()) ? act(a => code.renameAsset(a, a.costumes[i], name.value.trim())) : fill() });
        this.#o.pictures.find(s.path, s.part).then(p => p && thumbnail(canvas, p), () => { });
        const canOpen = this.#o.ownPictures().includes(s.path);
        return make("div", { className: "costume" }, make("small", {}, String(i + 1)), canvas, name, Object.assign(button("pencil", T.openPicture, () => {
          dialog.close();
          this.#o.openFile(s.path);
        }), { disabled: !canOpen }), Object.assign(button("up", T.earlier, () => act(a => code.moveAsset(a, a.costumes, i, -1))), { disabled: isLocked || !i }), Object.assign(button("down", T.later, () => act(a => code.moveAsset(a, a.costumes, i, 1))), { disabled: isLocked || i === assets.costumes.length - 1 }), Object.assign(button("remove", T.removeSound, () => act(a => code.removeAsset(a, a.costumes[i]), T.isNamed(s.name))), { disabled: isLocked }));
      }));
      sounds.replaceChildren(...assets.sounds.map((s, i) => this.#soundRow(type, s, i, tell, fill)));
      for (const list of [costumes, sounds]) if (!list.children.length) list.append(make("p", {}, T.none2));
    };
    const add = (kind, label) => Object.assign(button("add", label, async () => {
      await this.#addAsset(type, kind);
      fill();
    }, { text: true }), { disabled: isLocked });
    const dialog = make("dialog", { className: "assets" }, make("b", {}, T.assets(type)), make("h4", {}, T.costumes), costumes, add("costume", T.addCostume), make("h4", {}, T.sounds), sounds, add("sound", T.addSound), note, make("div", { className: "choices" }, make("button", { type: "button", className: "main", onclick: () => dialog.close() }, T.close)));
    dialog.addEventListener("keydown", e => e.stopPropagation());
    dialog.onclose = () => {
      this.#audio.pause();
      dialog.remove();
    };
    this.element.append(dialog);
    fill();
    dialog.showModal();
  }

  // ---- the stages, and the window they are in

  #stageMenu(x, y) {
    const T = this.#T, s = this.#stage, files = this.#o.files(), w = code.windowOf(files), stages = code.stagesOf(files), isFixed = this.#o.isLocked(s?.path ?? "");
    if (!s) return;
    openMenu(this.element.getRootNode(), x, y, [
      { text: T.newStage, action: () => this.#newStage(null) }, { text: T.copyStage, action: () => this.#newStage(s.name) }, { text: T.renameStage, action: () => this.#o.renameAt(s.path, s.c.code.lastIndexOf(s.name, s.c.from)), disabled: isFixed },
      { text: T.removeStage, action: () => this.#removeStage(), disabled: isFixed || stages.length < 2 }, null,
      { text: w?.first === s.name ? T.isFirst : T.begin, action: () => this.#apply(code.beginWith(w, s.name)), disabled: !w?.first || w.first === s.name }, { text: T.copySwitch, action: () => this.#copySwitch() }, null,
      { text: T.openClass, action: () => this.#o.open(s.path, s.c.from) }, { text: T.assets(s.name) + " …", action: () => this.#showAssets(s.name) }, ...s.maps.map(m => ({ text: `${T.openMap}: ${m}`, action: () => this.#o.openFile(m) })), null, { text: T.windowSettings, action: () => this.#windowSettings() },
    ]);
  }
  async #newStage(like) {
    const T = this.#T, files = this.#o.files(), folder = this.#stage.path.slice(0, this.#stage.path.lastIndexOf("/") + 1);
    let suggested = like ? like + "2" : "Stage2";
    for (let i = 3; files[`${folder}${suggested}.java`] !== undefined; i++) suggested = suggested.replace(/\d+$/, "") + i;
    const answer = await askFields(this.element, { title: like ? T.copyStage : T.newStage, ok: T.set, cancel: T.cancel, fields: [{ name: "name", label: T.newName, type: "text", value: suggested }] }), name = answer?.name.trim();
    if (!name) return;
    if (!/^\p{Lu}[\p{L}\p{N}_]*$/u.test(name) || this.#stage.classes.has(name) || files[`${folder}${name}.java`] !== undefined || ["Stage", "Sprite", "Window", "Text"].includes(name)) return this.#say(T.badName);
    const made = code.newStage(files, name, folder, like);
    this.#o.create(made.path, made.text);
    this.show(name);
  }
  async #removeStage() {
    const T = this.#T, { name, path } = this.#stage, users = code.usersOf(this.#o.files(), name, path);
    if (users.length) return this.#say(T.stageUsed(users.join(", ")));
    if (!await askFields(this.element, { title: T.removeStageQuestion(name), ok: T.removeSound, cancel: T.cancel, fields: [] })) return;
    this.#o.removeFile(path);
    this.show();
  }
  #copySwitch() {
    const text = `Window.getInstance().setStage(new ${this.#stage.name}());`;
    navigator.clipboard?.writeText(text).catch(() => { });
    this.#say(this.#T.copied(text));
  }
  async #windowSettings() {
    const T = this.#T, w = code.windowOf(this.#o.files());
    if (!w) return this.#say(T.noWindow);
    const answer = await askFields(this.element, { title: T.windowSettings, ok: T.set, cancel: T.cancel, fields: [{ name: "width", label: T.width, type: "number", value: w.width, min: 50, max: 4000 }, { name: "height", label: T.height, type: "number", value: w.height, min: 50, max: 4000 }, { name: "isPixelArt", label: T.pixelArt, type: "checkbox", value: !!w.pixelArt }, { name: "isDebug", label: T.debug, type: "checkbox", value: !!w.debug }] });
    if (answer) this.#apply(code.changeWindow(w, answer));
  }

  /** The menu of the figure that is chosen. */
  #menu(x, y) {
    const T = this.#T, f = this.#figure;
    if (f) openMenu(this.element.getRootNode(), x, y, [{ text: T.copy, hint: "Ctrl+D", action: () => this.#copy() }, ...f.name ? [{ text: T.rename, action: () => this.#rename() }] : [], ...this.#stage.classes.has(f.type) ? [{ text: T.assetsShort, action: () => this.#showAssets(f.type) }] : [], { text: T.front, action: () => this.#order(true) }, { text: T.back, action: () => this.#order(false) }, { text: T.code, action: () => this.#show() }, null, { text: T.delete, hint: "Del", action: () => this.#remove() }]);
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
      this.#sprites = [];
      return this.#buttons();
    }
    const wornBy = f => f.costumes[f.costume] ?? f.costumes[0], keyOf = c => JSON.stringify([c.path, c.part]), wanting = [...stage.figures.map(wornBy), ...code.spritesOf(files).map(s => s.costume), ...stage.backdrops.map(b => ({ path: b.path, part: null }))].filter(Boolean);
    // at once with the pictures that are known, so that the next click meets what the code says
    this.#stage = stage;
    this.#sprites = code.spritesOf(files);
    this.#hitboxes = new Map(code.animationsOf(files, "").map(o => [o.name, o.hitbox]));
    if (this.#chosen !== null && this.#chosen >= stage.figures.length) this.#chosen = null;
    const wear = () => {
      this.#worn = new Map(stage.figures.map(f => [f, wornBy(f) ? this.#known.get(keyOf(wornBy(f))) ?? null : null]));
      this.#backdrop = stage.backdrop ? this.#known.get(keyOf({ path: stage.backdrop.path, part: null })) ?? null : null;
      this.#view.redraw();
      this.#drawShelf(keyOf);
    };
    wear();
    P.which.replaceChildren(...stages.map(s => make("option", { value: s.name, selected: s.name === stage.name }, s.name)));
    P.which.hidden = stages.length < 2;
    P.colour.value = /^rgb/.test(stage.color ?? "") ? "#" + stage.color.match(/[\d.]+/g).map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("") : stage.color?.startsWith("#") ? stage.color.slice(0, 7) : "#ffffff";
    P.noColour.hidden = !stage.colorAt;
    P.sounds.replaceChildren(...stage.sounds.map((s, i) => this.#soundRow(stage.name, s, i, text => this.#say(text))));
    this.#view.resize(stage.width, stage.height);
    this.#buttons();
    await Promise.all(wanting.map(async c => this.#known.set(keyOf(c), await this.#o.pictures.find(c.path, c.part).catch(() => null))));
    if (turn !== this.#turn) return;
    wear();
    // maps of the editor Tiled lie with their corner in the middle of the stage
    const maps = (await Promise.all(stage.maps.map(m => this.#o.mapPicture(m, stage.shownLayers).catch(() => null)))).filter(Boolean);
    if (turn !== this.#turn) return;
    this.#maps = maps;
    this.#view.redraw();
  }

  #buttons() {
    const P = this.#parts;
    P.grid.ariaPressed = String(this.#grid);
    P.hitboxes.ariaPressed = String(this.#hasHitboxes);
    P.add.disabled = P.backdrop.disabled = P.text.disabled = P.sound.disabled = P.colour.disabled = P.noColour.disabled = !this.#stage || this.#o.isLocked(this.#stage.path);
    this.#form();
  }
  #form() {
    const P = this.#parts, f = this.#figure, T = this.#T;
    P.form.hidden = !f;
    for (const key of ["front", "back", "copy", "code", "delete"]) P[key].disabled = !f;
    for (const t of P.sprites.querySelectorAll("[data-type]")) t.firstElementChild.ariaPressed = String(!!f && (t.dataset.figure ? this.figures[t.dataset.figure] === f : t.dataset.type === f.type));
    P.actions.hidden = !f;
    if (!f) return this.#say(this.#stage?.figures.length ? T.tip : T.none);
    P.visible.ariaPressed = String(f.visible);
    P.name.textContent = f.name ? `${f.name} · ${f.type}` : f.type;
    P.name.disabled = !f.name;
    const isText = this.#isText(f), costumes = [...new Set(f.costumes.filter(c => c.name).map(c => c.name))];
    for (const e of [P.words, P.width, P.look]) e.hidden = !isText;
    for (const e of [P.size.parentElement, P.direction.parentElement, P.style]) e.hidden = isText;
    P.costume.hidden = isText || costumes.length < 2;
    P.costume.replaceChildren(...costumes.map(n => make("option", { value: n }, n)));
    P.costume.value = f.costumes[f.costume]?.name ?? "";
    P.style.value = f.style;
    P.look.value = f.textStyle;
    if (P.words.getRootNode().activeElement !== P.words) P.words.value = (f.text ?? "").replaceAll("\n", "\\n");
    P.width.value = f.width.value;
    for (const key of ["x", "y", "size", "direction"]) {
      P[key].value = Math.round((this.#drag?.values?.[key] ?? f[key].value) * 100) / 100;
      P[key].disabled = code.change(this.#stage, f, key === "x" || key === "y" ? "position" : key, key === "x" || key === "y" ? [0, 0] : 1) === null || this.#isText(f) && key !== "x" && key !== "y";
      P[key].title = P[key].disabled ? T.isCode : "";
    }
    this.#say(P.x.disabled ? T.isCode : T.tip);
  }
  #say(text) {
    const { status } = this.#parts;
    status.textContent = status.title = text;
  }
  #isText(f) { return f.kind === "Text"; }

  // ---- changes: always through the code

  #apply(changes, refusal = this.#T.isCode) {
    if (!changes) return this.#say(refusal), false;
    if (!changes.length) return true;
    if (this.#o.isLocked(changes[0].path)) return this.#say(this.#T.readOnly), false;
    this.#o.edit(changes[0].path, changes);
    // the next change counts from the new code
    this.show();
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
  #copy() {
    const f = this.#figure, count = this.figures.length;
    if (f && this.#apply(code.copy(this.#stage, f))) this.#choose(count);
    this.#view.canvas.focus();
  }
  #choose(index) {
    this.#chosen = index < this.figures.length ? index : null;
    this.#form();
    this.#view.redraw();
  }
  /** Puts a figure of a class on the stage, in the middle if nobody says where. */
  async #putOn(type, x = null, y = null) {
    const T = this.#T, sprite = this.#sprites.find(s => s.name === type), stage = this.#stage;
    if (!sprite || !stage) return;
    if (this.#o.isLocked(stage.path)) return this.#say(T.readOnly);
    if (!sprite.params) return this.#say(T.noPlace);
    if (x === null) {
      // not exactly on top of another one
      let at = 0;
      while (this.figures.some(f => f.x.value === at && f.y.value === at) && at < 200) at += 20;
      x = y = at;
    }
    const isPlace = p => p.kind === "number" && /^[xy]$/.test(p.name), isPlaced = sprite.params.filter(isPlace).length === 2, asked = sprite.params.filter(p => !(isPlaced && isPlace(p)));
    const values = !asked.length ? {} : await askFields(this.element, { title: T.values(type), ok: T.ok, cancel: T.cancel, fields: asked.map(p => ({ name: p.name, label: p.name, type: p.kind === "boolean" ? "checkbox" : p.kind, value: p.kind === "number" ? 1 : p.kind === "text" ? "" : false })) });
    if (!values || this.#stage?.name !== stage.name) return;
    const args = sprite.params.map(p => isPlaced && isPlace(p) ? String(Math.round(p.name === "x" ? x : y)) : p.kind === "text" ? javaString(values[p.name]) : String(values[p.name])), count = this.figures.length;
    if (this.#apply(code.add(this.#stage, type, x, y, args, isPlaced))) this.#choose(count);
    this.#view.canvas.focus();
  }
  /** A new class with a picture, and one of it on the stage. */
  async #add() {
    const found = await choose(this.element, { kind: "figure", isGerman: this.#o.isGerman, pictures: this.#o.pictures, own: this.#o.ownPictures() });
    if (!found || !this.#stage) return;
    const made = code.newFigure(this.#o.files(), this.#stage, found.path);
    this.#o.create(made.path, made.text);
    this.show();
    await this.#putOn(made.name);
  }
  async #addBackdrop() {
    const found = await choose(this.element, { kind: "backdrop", isGerman: this.#o.isGerman, pictures: this.#o.pictures, own: this.#o.ownPictures() });
    if (found && this.#stage) this.#apply(code.addBackdrop(this.#stage, found.path));
  }

  // ---- below the stage: all sprites of the project, and the backdrops

  #drawShelf(keyOf) {
    const T = this.#T, P = this.#parts, stage = this.#stage, files = stage.figures, known = c => c ? this.#known.get(keyOf(c)) ?? null : null, isLocked = this.#o.isLocked(stage.path);
    const counts = new Map();
    for (const f of files) counts.set(f.type, (counts.get(f.type) ?? 0) + 1);
    // figures without a class of their own, such as texts
    const others = files.map((f, i) => ({ f, i })).filter(({ f }) => !this.#sprites.some(s => s.name === f.type));
    // the same as before: the buttons stay, so that clicks and drags go on
    const now = JSON.stringify([isLocked, this.#sprites.map(s => [s.name, counts.get(s.name), !!s.params, s.costume, !!known(s.costume)]), others.map(({ f, i }) => [i, f.name, f.type, f.text]), stage.backdrops.map(b => [b.path, b === stage.backdrop, !!known({ path: b.path, part: null })])]);
    if (now === this.#shelved) return;
    this.#shelved = now;
    const picture = (p, isFilled) => {
      const canvas = make("canvas", isFilled ? { width: 144, height: 108 } : { width: 96, height: 96 });
      if (p) thumbnail(canvas, p, isFilled);
      return canvas;
    };
    const openClass = name => {
      const s = this.#sprites.find(s => s.name === name);
      if (s) this.#o.open(s.path, s.from);
    };
    P.sprites.replaceChildren(...this.#sprites.map(s => {
      const n = counts.get(s.name) ?? 0, about = `${s.name}: ${n ? T.placed(n) : T.off}`, tile = make("button", { type: "button", className: "tile", title: about }, picture(known(s.costume)), make("span", {}, s.name));
      tile.onclick = () => {
        if (this.#pull?.isMoved) return;
        if (!n) return void this.#putOn(s.name);
        // the next one of them
        const all = this.figures.map((f, i) => f.type === s.name ? i : -1).filter(i => i >= 0);
        this.#choose(all[(all.indexOf(this.#chosen) + 1) % all.length]);
      };
      tile.ondblclick = () => openClass(s.name);
      tile.oncontextmenu = e => {
        e.preventDefault();
        openMenu(this.element.getRootNode(), e.clientX, e.clientY, [{ text: n ? T.another : T.place, action: () => this.#putOn(s.name), disabled: !s.params || isLocked }, { text: T.assetsShort, action: () => this.#showAssets(s.name) }, { text: T.openClass, action: () => openClass(s.name) }]);
      };
      if (s.params && !isLocked) this.#pullable(tile, s.name);
      const more = Object.assign(button("add", s.params ? n ? T.another : T.place : T.noPlace, () => this.#putOn(s.name)), { className: "more", disabled: !s.params || isLocked });
      return make("div", { className: n ? "sprite" : "sprite off", data: { type: s.name } }, tile, n > 1 ? make("b", { className: "count" }, "×" + n) : null, more);
    }), ...others.map(({ f, i }) => make("div", { className: "sprite", data: { type: f.type, figure: i } }, make("button", { type: "button", className: "tile", title: f.name ? `${f.name} · ${f.type}` : f.type, onclick: () => this.#choose(i) }, make("em", {}, f.text ?? f.type), make("span", {}, f.name ?? f.type)))), P.add, P.text);
    P.backdrops.replaceChildren(...stage.backdrops.map((b, i) => {
      // the tiles stay while the code around them changes
      const now = () => this.#stage.backdrops[i];
      const name = b.name ?? b.path;
      return make("div", { className: "sprite" }, make("button", { type: "button", className: "tile", title: name, ariaPressed: String(b === stage.backdrop), onclick: () => this.#apply(code.pickBackdrop(this.#stage, now())) }, picture(known({ path: b.path, part: null }), true), make("span", {}, name)),
        Object.assign(button("menu", T.more, e => {
          const box = e.currentTarget.getBoundingClientRect(), all = stage.backdrops;
          openMenu(this.element.getRootNode(), box.left, box.bottom + 2, [
            { text: T.first, action: () => this.#apply(code.pickBackdrop(this.#stage, now())), disabled: now() === this.#stage.backdrop }, { text: b.isStretched ? T.noStretch : T.stretch, action: () => this.#apply(code.stretchBackdrop(this.#stage, now(), !b.isStretched)) },
            { text: T.earlier, action: () => this.#apply(code.moveBackdrop(this.#stage, now(), -1)), disabled: !i }, { text: T.later, action: () => this.#apply(code.moveBackdrop(this.#stage, now(), 1)), disabled: i === all.length - 1 },
            ...this.#o.ownPictures().includes(b.path) ? [{ text: T.openPicture, action: () => this.#o.openFile(b.path) }] : [], null, { text: T.removeBackdrop, action: () => this.#apply(code.removeBackdrop(this.#stage, now()), T.backdropUsed) },
          ]);
        }), { className: "more", disabled: isLocked }));
    }));
    this.#form();
  }
  /** Lets a tile be dragged onto the stage. */
  #pullable(tile, type) {
    let ghost = null, from = null;
    const end = () => {
      ghost?.remove();
      ghost = from = null;
    };
    tile.onpointerdown = e => {
      this.#pull = null;
      // a finger scrolls the list; it has the button with the plus
      if (e.button || e.pointerType === "touch") return;
      from = [e.clientX, e.clientY];
      tile.setPointerCapture(e.pointerId);
    };
    tile.onpointermove = e => {
      if (!from || !ghost && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) return;
      if (!ghost) {
        this.#pull = { isMoved: true };
        const old = tile.querySelector("canvas");
        ghost = make("canvas", { className: "ghost", width: old.width, height: old.height });
        ghost.getContext("2d").drawImage(old, 0, 0);
        this.element.append(ghost);
      }
      const box = this.element.getBoundingClientRect();
      ghost.style.left = e.clientX - box.left - 28 + "px";
      ghost.style.top = e.clientY - box.top - 28 + "px";
    };
    tile.onpointerup = e => {
      const wasPulled = !!ghost, p = this.#view.fromWindow(e.clientX, e.clientY), s = this.#stage, step = this.#grid ? 10 : 1;
      end();
      if (wasPulled && s && p.x >= 0 && p.y >= 0 && p.x <= s.width && p.y <= s.height) this.#putOn(type, Math.round((p.x - s.width / 2) / step) * step, Math.round((s.height / 2 - p.y) / step) * step);
    };
    tile.onpointercancel = end;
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
    const ox = f.center ? f.center[0] - w / 2 : 0, oy = f.center ? f.center[1] - h / 2 : 0;
    if (this.#isText(f)) [w, h] = this.#textSize(f);
    const left = Math.sin(direction * Math.PI / 180) < -1e-9, isTurned = f.style === "ALL_AROUND" && !this.#isText(f);
    return { x: get("x") + this.#stage.width / 2, y: this.#stage.height / 2 - get("y"), scale: this.#isText(f) ? 1 : scale, mirrored: f.style === "LEFT_RIGHT" && left, angle: isTurned ? (direction - 90) * Math.PI / 180 : 0, w, h, ox, oy };
  }
  /** The box around the painted pixels: what counts without a hitbox of one's own. */
  #around(p, { w, h }) {
    if (p && !p.painted) {
      const [pw, ph] = measure(p).map(Math.ceil), c = make("canvas", { width: pw, height: ph }).getContext("2d", { willReadFrequently: true });
      c.translate(pw / 2, ph / 2);
      draw(c, { ...p, density: 1 });
      p.painted = painted(c.getImageData(0, 0, pw, ph)).map(n => n / p.density);
    }
    const [x, y, pw, ph] = p?.painted ?? [0, 0, w, h];
    return [[x, y], [x + pw, y], [x + pw, y + ph], [x, y + ph]];
  }
  #textSize(f) {
    const c = this.#view.canvas.getContext("2d");
    c.save();
    c.font = "16px sans-serif";
    const lines = this.#linesOf(f, c), w = Math.max(...lines.map(l => c.measureText(l).width));
    c.restore();
    return [w + 14, lines.length * 19 + 8];
  }
  /** As the words break at the width of the text. */
  #linesOf(f, c) {
    const words = f.text ?? f.name ?? "Text", width = f.width.value, found = [];
    for (const line of words.split("\n")) {
      let now = "";
      for (const word of line.split(" ")) {
        const next = now ? now + " " + word : word;
        if (width > 0 && now && c.measureText(next).width > width) {
          found.push(now);
          now = word;
        } else now = next;
      }
      found.push(now);
    }
    return found;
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
    for (const map of this.#maps) c.drawImage(map, w / 2, h / 2);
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
        c.fillStyle = this.#isText(f) ? f.textStyle === "PLAIN" ? "transparent" : "#fff" : "#b5e3d8";
        c.strokeStyle = this.#isText(f) && f.textStyle !== "PLAIN" ? "#888" : "transparent";
        c.beginPath();
        c.roundRect(-at.w / 2, -at.h / 2, at.w, at.h, { SPEAK: 10, THINK: 14 }[f.textStyle] ?? 3);
        c.fill();
        c.stroke();
        c.fillStyle = "#004c45";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = this.#isText(f) ? "16px sans-serif" : "13px sans-serif";
        const lines = this.#isText(f) ? this.#linesOf(f, c) : [f.type];
        lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * 19, at.w));
      }
      if (this.#hasHitboxes && !this.#isText(f)) {
        const corners = this.#hitboxes.get(f.type) ?? this.#around(p, at);
        c.globalAlpha = 1;
        c.strokeStyle = "#ff7800";
        c.fillStyle = "rgb(255 120 0 / .15)";
        c.lineWidth = 2 * pixel / at.scale;
        c.beginPath();
        for (const [x, y] of corners) c.lineTo(x - at.w / 2, y - at.h / 2);
        c.closePath();
        c.fill();
        c.stroke();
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
    if (e.button === 2) {
      // for the menu
      const index = this.figures.findLastIndex(f => this.#hits(f, p));
      this.#chosen = index < 0 ? null : index;
      this.#form();
      return this.#view.redraw();
    }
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
  #move(p, e) {
    const d = this.#drag;
    if (!d) return;
    const dx = p.x - d.from.x, dy = p.y - d.from.y;
    if (!d.isMoved && Math.hypot(dx, dy) * this.#view.zoom < 4) return;
    d.isMoved = true;
    const x = d.x + this.#stage.width / 2, y = this.#stage.height / 2 - d.y, isStepped = this.#grid !== !!e?.altKey, step = isStepped ? 10 : 1;
    if (d.kind === "position") d.values = { x: Math.round((d.x + dx) / step) * step, y: Math.round((d.y - dy) / step) * step };
    else if (d.kind === "size") d.values = { size: Math.max(1, Math.round(d.size * Math.hypot(p.x - x, p.y - y) / Math.max(1, Math.hypot(d.from.x - x, d.from.y - y)))) };
    else {
      const turn = isStepped ? 15 : 1, angle = Math.round((Math.atan2(p.y - y, p.x - x) * 180 / Math.PI + 90) / turn) * turn;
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
    else if (isCommand && e.key.toLowerCase() === "d") this.#copy();
    else if (f && (e.key === "Delete" || e.key === "Backspace")) this.#remove();
    else if (f && e.key === "Escape") {
      this.#chosen = null;
      this.#buttons();
      this.#view.redraw();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  destroy() {
    this.#audio.pause();
    this.#view.destroy();
  }
}

export const designerStyle = `
#designer { display: flex; min-height: 0; container: designer / inline-size; }
#designer[hidden] { display: none; }
#designer .tool { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; font-size: 13px; }
.designer .options input { width: 62px; }
.designer input.words { width: 130px; }
.designer .options select { max-width: 124px; }
.designer .options [hidden], .designer .behind [hidden] { display: none; }
.designer .behind { display: flex; align-items: center; gap: 4px; margin: 8px 0; }
.designer .behind input { flex: 1; height: 24px; }
.stage-sounds { display: grid; gap: 2px; }
.stage-sounds .sound { display: flex; align-items: center; min-width: 0; }
.stage-sounds .sound span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.stage-sounds .sound button { min-width: 24px; height: 24px; padding: 0 3px; }
dialog.assets { width: min(480px, 94vw); max-height: 88vh; overflow: auto; font-size: 14px; }
dialog.assets h4 { margin: 14px 0 6px; font-size: 13px; color: var(--soft); }
dialog.assets p { margin: 4px 0; color: var(--soft); }
.costumes { display: grid; gap: 4px; margin-bottom: 6px; }
.costume { display: flex; align-items: center; gap: 4px; }
.costume small { width: 18px; text-align: end; color: var(--soft); }
.costume canvas { width: 48px; height: 48px; border: 1px solid var(--line); border-radius: 6px; }
.costume input { flex: 1; min-width: 0; }
dialog.assets .costume button, dialog.assets .sound button { height: 30px; min-width: 30px; padding: 0 5px; border: 0; }
dialog.assets .stage-sounds { margin-bottom: 6px; }
.designer .figure-name { padding: 0 6px; font-weight: 600;  margin-inline-end: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 210px; }
.designer .surface { cursor: default; }
#designer .tool { position: relative; }
.designer .tool-middle { flex: 3 1 0; min-height: 130px; }
.designer .actions { display: flex; }
.designer .actions[hidden] { display: none; }
.designer .tool-status { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.designer .options { border: 0; min-height: 37px; }
.designer :is(.options, .tool-status)[hidden] { display: none; }
.designer .shelf { flex: 1 1 0; min-height: 118px; max-height: 300px; display: flex; border-top: 1px solid var(--line); }
.designer .shelf > section { min-width: 0; overflow: auto; padding: 8px; }
.designer .shelf > section:first-child { flex: 1; }
.designer .for-backdrops { flex: 0 0 122px; border-inline-start: 1px solid var(--line); background: var(--panel); }
.designer .for-backdrops header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.designer .sprites { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 7px; }
.designer .backdrops { display: grid; gap: 7px; }
.designer .sprite { position: relative; min-width: 0; }
.designer button.tile, .designer .sprites > button.wide { box-sizing: border-box; width: 100%; height: 86px; min-width: 0; padding: 5px; flex-direction: column; justify-content: center; gap: 3px; border: 1px solid var(--line); border-radius: 8px; background: var(--background); white-space: normal; text-align: center; }
.designer .sprites > button.wide { border-style: dashed; background: none; }
.designer button.tile:hover { border-color: var(--accent); }
.designer button.tile[aria-pressed="true"] { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); background: var(--background); color: inherit; }
.designer .tile canvas { width: 50px; height: 50px; pointer-events: none; }
.designer .backdrops .tile canvas { width: 72px; height: 54px; border-radius: 4px; background: #fff; }
.designer .tile :is(span, em) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
.designer .tile em { display: grid; align-items: center; height: 50px; font-size: 14px; }
.designer .off canvas { opacity: .45; }
.designer .off .tile { border-style: dashed; }
.designer .count { position: absolute; top: 4px; inset-inline-start: 7px; font-size: 11.5px; color: var(--soft); pointer-events: none; }
.designer .sprite .more { position: absolute; top: 3px; inset-inline-end: 3px; min-width: 24px; height: 24px; padding: 0 3px; color: var(--soft); }
.designer .sprite .more:hover { color: var(--accent); }
.designer .ghost { position: absolute; z-index: 5; width: 56px; height: 56px; pointer-events: none; opacity: .85; }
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

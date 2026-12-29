// Below the stage, as in Scratch: all sprites, where the chosen one starts, and its costumes and sounds.
// It belongs to the engine, like the stage, and stays there while a costume is drawn; each editor that is shown says which sprite is chosen.
import { icon } from "./icons.js";
import { folderOf } from "./project.js";
import { make, words } from "./texts.js";

const style = `
/* the stage at the top, and as much of it as leaves room for the panel */
.blockflow-view:has(> .sprite-panel) { --below: min(286px, 46cqh); grid-template-rows: auto minmax(0, 1fr); place-items: start center; }
.blockflow-view:has(> .sprite-panel) .screen { width: min(100cqw, (100cqh - var(--below)) * 4 / 3); }
.sprite-panel { width: 100%; height: 100%; box-sizing: border-box; overflow: auto; display: flex; flex-direction: column; gap: 10px; padding: 10px; border-top: 1px solid var(--line, #ddd); background: var(--panel, #f5f5f5); color: var(--text, #222); font: 14px/1.3 system-ui, sans-serif; scrollbar-width: thin; }
.sprite-panel > * { flex: none; }
.sprite-panel i { display: inline-grid; } .sprite-panel i svg { width: 18px; height: 18px; }
.sprite-panel :is(button, input) { font: inherit; color: inherit; box-sizing: border-box; border: 1px solid var(--line, #ccc); border-radius: 8px; background: var(--background, #fff); }
.sprite-panel button { cursor: pointer; } .sprite-panel button:hover:not(:disabled) { background: var(--hover, #eee); } .sprite-panel button:disabled { cursor: default; }
.sprite-panel :focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: 1px; }
.sprite-panel .row { display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 2px; margin: -2px; scrollbar-width: thin; }
.sprite-panel .tile { position: relative; flex: none; }
.sprite-panel .pick { display: grid; justify-items: center; align-content: center; gap: 2px; width: 68px; height: 62px; padding: 3px; border-width: 2px; }
.sprite-panel .pick img { width: 54px; height: 34px; object-fit: contain; pointer-events: none; } .sprite-panel .pick .bare { width: 54px; height: 34px; } .sprite-panel .pick span { max-width: 60px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; line-height: 14px; }
.sprite-panel .pick[aria-pressed=true] { border-color: var(--accent, #007864); }
.sprite-panel .sprite .pick[aria-pressed=true] { background: color-mix(in srgb, var(--accent, #007864) 14%, var(--background, #fff)); }
.sprite-panel :is(.sprite, .costume):has(> .dots) .pick { width: 88px; padding-inline-end: 24px; }
.sprite-panel .sprite:first-of-type { margin-inline-end: 6px; }
.sprite-panel .pencil { position: absolute; top: 3px; left: 3px; padding: 2px; border-radius: 6px; background: var(--accent, #007864); color: var(--on-accent, #fff); pointer-events: none; } .sprite-panel .pencil svg { width: 12px; height: 12px; }
.sprite-panel .tile .dots { position: absolute; top: 2px; right: 2px; width: 24px; height: 24px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 6px; background: none; } .sprite-panel .dots svg { width: 16px; height: 16px; }
.sprite-panel .new { flex: none; display: grid; place-items: center; align-content: center; gap: 2px; min-width: 62px; height: 62px; padding: 4px 8px; border-style: dashed; color: var(--accent, #007864); font-size: 11px; }
.sprite-panel .sounds :is(.pick, .new) { display: inline-flex; align-items: center; gap: 6px; width: auto; min-width: 0; max-width: 190px; height: 36px; padding: 3px 10px; border-width: 1px; font-size: 13px; }
.sprite-panel .sounds .pick { padding-inline-end: 32px; } .sprite-panel .sounds .pick span { max-width: 130px; font-size: 13px; line-height: 1.3; } .sprite-panel .sounds .pick i { color: var(--accent, #007864); } .sprite-panel .sounds .tile .dots { top: 6px; right: 4px; }
.sprite-panel .places { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 8px 10px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--background, #fff); }
.sprite-panel .place { display: inline-flex; align-items: center; gap: 6px; } .sprite-panel .place > span { color: var(--soft, #666); font-size: 13px; }
.sprite-panel .places input { height: 32px; padding: 2px 6px; } .sprite-panel .places input[type=number] { width: 58px; appearance: textfield; } .sprite-panel .places input::-webkit-inner-spin-button { display: none; }
.sprite-panel .places input[type=range] { width: 84px; padding: 0; border: 0; background: none; accent-color: var(--accent, #007864); }
.sprite-panel .dial { width: 34px; height: 34px; box-sizing: border-box; display: grid; place-items: center; border: 2px solid var(--accent, #007864); border-radius: 50%; color: var(--accent, #007864); cursor: grab; touch-action: none; } .sprite-panel .dial.off { cursor: default; opacity: .6; }
.sprite-panel .visible { width: 40px; height: 34px; display: grid; place-items: center; padding: 0; margin-inline-start: auto; } .sprite-panel .visible[aria-pressed=true] { color: var(--accent, #007864); } .sprite-panel .visible[aria-pressed=false] { color: var(--soft, #666); }
.sprite-panel .note { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 13px; } .sprite-panel .note span { flex: 1; } .sprite-panel .note button { padding: 4px 10px; } .sprite-panel [hidden] { display: none; }
@media (pointer: coarse) {
  .sprite-panel .tile .dots { width: 30px; height: 30px; } .sprite-panel :is(.sprite, .costume):has(> .dots) .pick { width: 96px; padding-inline-end: 32px; } .sprite-panel .sounds :is(.pick, .new) { height: 44px; } .sprite-panel .sounds .pick { padding-inline-end: 38px; } .sprite-panel .sounds .tile .dots { top: 7px; }
  .sprite-panel .places input { height: 40px; } .sprite-panel .dial, .sprite-panel .visible { width: 44px; height: 44px; }
}
/* little height, such as a phone on its side: beside the stage; a game that runs has all of the place */
@container (max-height: 330px) {
  .blockflow-view:not(.running) > .sprite-panel { grid-area: 1 / 1 / span 2 / 1; width: 50cqw; justify-self: end; border-top: 0; border-inline-start: 1px solid var(--line, #ddd); padding: 6px; }
  .blockflow-view:has(> .sprite-panel):not(.running) > .screen { grid-area: 1 / 1; justify-self: start; width: min(50cqw, 100cqh * 4 / 3); }
}
@container (max-height: 330px) { .sprite-panel .places input[type=range] { display: none; } }
@container (max-height: 480px) {
  .blockflow-view.running > .sprite-panel { display: none; }
  .blockflow-view.running:has(> .sprite-panel) > .screen { width: min(100cqw, 100cqh * 4 / 3); }
}
:is(:fullscreen, :host([data-full-stage])) .sprite-panel { display: none; }
:is(:fullscreen, :host([data-full-stage])) .blockflow-view:has(> .sprite-panel) { grid-template-rows: none; place-items: center; }
:is(:fullscreen, :host([data-full-stage])) .blockflow-view:has(> .sprite-panel) > .screen { width: min(100cqw, 100cqh * 4 / 3); }
`;
const nameOf = file => file.slice(file.lastIndexOf("/") + 1).replace(/\.\w+$/, "");

export class SpritePanel {
  element = make("section", { className: "sprite-panel", role: "group" });
  #engine; #path = null; #options = null; #style = make("style", { textContent: style }); #note = make("p", { className: "note", role: "status", hidden: true });
  #seen = ""; #pictures = new Map(); #fill = null;

  constructor(engine) {
    this.#engine = engine;
    engine.stage.element.append(this.element);
    // a menu with a right click, or a long touch
    this.element.addEventListener("contextmenu", e => {
      const file = e.target.closest(".tile")?.dataset.file;
      if (!file || this.#options.readOnly) return;
      e.preventDefault();
      this.#options.fileMenu(file, e.clientX, e.clientY);
    });
  }
  get #T() { return words(this.#options.isGerman); }

  /**
   * The sprite in this file is chosen. `options`: `isGerman`; `readOnly`; `open(path, stay)`: `stay`: the stage stays in sight; `menu(x, y, entries)`; `fileMenu(path, x, y)`: to rename, copy and remove a file, or a sprite: "Cat/";
   * `newSprite(x, y)`; `newFile(path)`: a new picture or sound, resolves to its path; `upload(folder)`; `hasAssets(kind)` and `takeAsset(kind, folder)`: the collection.
   */
  show(path, options) {
    if (path !== this.#path) this.#say(null);
    this.#path = path;
    this.#options = options;
    this.refresh();
  }
  /** Something has changed. */
  refresh() {
    const engine = this.#engine, all = engine.targets.filter(t => t.path);
    this.element.hidden = !all.length || !this.#options;
    if (this.element.hidden) return;
    const T = this.#T, chosen = engine.of(this.#path) ?? all.find(t => !t.sprite.isStage) ?? all[0], { sprite } = chosen, { isStage } = sprite, readOnly = !!this.#options.readOnly || engine.isLocked(chosen.path), folder = folderOf(chosen.path);
    const worn = t => { const list = engine.costumes(t.path); return list.includes(t.sprite.costume) ? t.sprite.costume : list[0]; };
    const sprites = all.map(t => ({ path: t.path, name: t.sprite.isStage ? T.stage : t.name, isStage: !!t.sprite.isStage, picture: worn(t) ? this.#picture(folderOf(t.path) + worn(t)) : "" }));
    const costumes = engine.costumes(chosen.path).map(file => ({ file, picture: this.#picture(folder + file) })), sounds = engine.sounds(chosen.path);
    // what is typed or turned at this moment is not drawn again
    this.#fill?.(sprite);
    const seen = JSON.stringify([this.#options.isGerman, readOnly, chosen.path, worn(chosen), sprites, costumes, sounds]);
    if (seen === this.#seen) return;
    this.#seen = seen;
    this.#tidy();

    const active = this.element.getRootNode().activeElement?.closest?.("[data-key]")?.dataset.key, places = Object.fromEntries([...this.element.querySelectorAll(".row")].map(e => [e.dataset.row, e.scrollLeft]));
    const row = (id, label, ...parts) => {
      const e = make("div", { className: `row ${id}`, role: "group", ariaLabel: label }, ...parts);
      e.dataset.row = id;
      return e;
    };
    const create = async (name, isCostume) => {
      const path = await this.#options.newFile(folder + name);
      // what is drawn is seen on the stage
      if (path && isCostume) engine.place(chosen.path, { costume: path.slice(folder.length) });
    };
    const choose = kind => !this.#options.hasAssets?.(kind) ? [] : [{ text: T.collection, action: async () => {
      const found = await this.#options.takeAsset(kind, folder);
      if (!found) return;
      if (kind !== "sounds") engine.addCostume(chosen.path, found.path, found.centre);
      else this.#say(T.added(nameOf(found.path)));
    } }];
    const upload = { text: T.upload, action: () => this.#options.upload(folder) }, menu = entries => (x, y) => this.#options.menu(x, y, entries());
    const looks = isStage ? "backdrops" : "costumes";
    this.#fill = null;
    this.element.ariaLabel = T.sprites;
    this.element.replaceChildren(this.#style,
      row("sprites", T.sprites, ...sprites.map(s => this.#tile({
        kind: "sprite", key: `sprite ${s.path}`, file: s.path, menuOf: s.isStage ? null : folderOf(s.path), name: s.name, picture: s.picture, isChosen: s.path === chosen.path, title: s.name, readOnly, onclick: () => this.#options.open(s.path, true),
      })), ...this.#options.readOnly ? [] : [this.#new("add-sprite", "plus", T.sprite, (x, y) => this.#options.newSprite(x, y))]),
      ...isStage ? [] : [this.#places(chosen.path, sprite, readOnly)],
      row(looks, T[looks], ...costumes.map(({ file, picture }) => {
        const name = nameOf(file), isChosen = file === worn(chosen);
        return this.#tile({ kind: "costume", key: `costume ${file}`, file: folder + file, menuOf: folder + file, name, picture, isChosen, title: isChosen && !readOnly ? T.edit(name) : name, isEdited: isChosen, readOnly, onclick: () => isChosen ? this.#options.open(folder + file) : engine.place(chosen.path, { costume: file }) });
      }), ...readOnly ? [] : [this.#new("add-costume", "brush", isStage ? T.backdrop : T.costume, menu(() => [...choose(looks), { text: T.draw, action: () => create(`${isStage ? T.backdrop : T.costume}.svg`, true) }, upload]))]),
      ...readOnly && !sounds.length ? [] : [row("sounds", T.sounds, ...sounds.map(file => this.#tile({ kind: "sound", key: `sound ${file}`, file: folder + file, menuOf: folder + file, name: nameOf(file), sign: "note", isChosen: true, title: T.edit(nameOf(file)), readOnly, onclick: () => this.#options.open(folder + file) })),
        ...readOnly ? [] : [this.#new("add-sound", "sound", T.sound, menu(() => [...choose("sounds"), { text: T.record, action: () => create(`${T.sound}.wav`) }, upload]))])],
      this.#note);
    for (const e of this.element.querySelectorAll(".row")) e.scrollLeft = places[e.dataset.row] ?? 0;
    const again = active && [...this.element.querySelectorAll("[data-key]")].find(e => e.dataset.key === active);
    again?.focus({ preventScroll: true });
  }

  /** A sprite, costume or sound. `menuOf`: what its menu is for, or null. */
  #tile({ kind, key, file, menuOf, name, picture, sign, isChosen, isEdited = false, title, readOnly, onclick }) {
    const pick = make("button", { type: "button", className: `pick ${kind}`, title, ariaLabel: title, onclick, disabled: readOnly && kind !== "sprite" }, sign ? icon(sign) : picture ? make("img", { src: picture, alt: "", draggable: false }) : make("i", { className: "bare" }), make("span", {}, name));
    if (kind !== "sound") pick.ariaPressed = String(isChosen);
    pick.dataset.key = key;
    const tile = make("div", { className: `tile ${kind}` }, pick);
    if (readOnly || !menuOf) return tile;
    tile.dataset.file = menuOf;
    if (isEdited) {
      const pencil = icon("pencil");
      pencil.className = "pencil";
      tile.append(pencil);
    }
    if (isChosen) {
      const about = `${name}: ${this.#T.more}`, dots = make("button", { type: "button", className: "dots", title: about, ariaLabel: about, ariaHasPopup: "menu", onclick: () => {
        const { left, bottom } = dots.getBoundingClientRect();
        this.#options.fileMenu(menuOf, left, bottom + 4);
      } }, icon("dots"));
      dots.dataset.key = `menu ${file}`;
      tile.append(dots);
    }
    return tile;
  }
  #new(key, sign, text, open) {
    const b = make("button", { type: "button", className: "new", title: text, ariaLabel: text, ariaHasPopup: "menu", onclick: () => {
      const { left, bottom } = b.getBoundingClientRect();
      open(left, bottom + 4);
    } }, icon(sign), make("span", {}, text));
    b.dataset.key = key;
    return b;
  }

  /** Where the sprite starts, and how. */
  #places(path, sprite, disabled) {
    const T = this.#T, place = values => this.#engine.place(path, values), all = [];
    const field = (key, normal, min, max, type = "number", ends = [min, max]) => {
      const input = make("input", { type, min: ends[0], max: ends[1], disabled, ariaLabel: T[key] });
      input.dataset.key = type === "number" ? key : `${key} ${type}`;
      // a number that is being typed is not written over, whatever else is drawn again
      let isTyping = false;
      if (type === "number") {
        input.oninput = () => { isTyping = true; };
        input.onblur = () => { isTyping = false; };
      }
      input[type === "number" ? "onchange" : "oninput"] = () => {
        isTyping = false;
        if (Number.isFinite(input.valueAsNumber)) place({ [key]: Math.min(max, Math.max(min, input.valueAsNumber)) });
      };
      all.push(s => { if (!isTyping) input.value = Math.round((s[key] ?? normal) * 100) / 100; });
      return input;
    };
    const part = (text, title, ...parts) => make("div", { className: "place", title }, make("span", {}, text), ...parts);
    const visible = make("button", { type: "button", className: "visible", disabled, ariaLabel: T.visible, onclick: () => place({ visible: visible.ariaPressed !== "true" }) });
    visible.dataset.key = "visible";
    // an arrow that is turned by hand; the number beside it is for the keyboard
    const dial = make("div", { className: "dial", title: T.turn }, icon("arrow")), turn = e => {
      const r = dial.getBoundingClientRect(), angle = Math.round(Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 12 / Math.PI) * 15;
      place({ direction: angle === -180 ? 180 : angle });
    };
    dial.classList.toggle("off", disabled);
    if (!disabled) {
      dial.onpointerdown = e => {
        dial.setPointerCapture(e.pointerId);
        turn(e);
      };
      dial.onpointermove = e => { if (dial.hasPointerCapture(e.pointerId)) turn(e); };
    }
    all.push(s => {
      const isVisible = s.visible ?? true;
      if (visible.ariaPressed !== String(isVisible)) {
        visible.ariaPressed = String(isVisible);
        visible.title = isVisible ? T.isVisible : T.isHidden;
        visible.replaceChildren(icon(isVisible ? "eye" : "hidden"));
      }
      dial.firstElementChild.style.transform = `rotate(${(s.direction ?? 90) - 90}deg)`;
    });
    this.#fill = s => { for (const f of all) f(s); };
    const box = make("div", { className: "places", role: "group", ariaLabel: T.settings },
      part(T.x, T.drag, field("x", 0, -1000, 1000)), part(T.y, T.drag, field("y", 0, -1000, 1000)),
      part(T.size, "", field("size", 100, 1, 1000, "range", [10, 300]), field("size", 100, 1, 1000)), part(T.direction, "", dial, field("direction", 90, -180, 180)), visible);
    this.#fill(sprite);
    return box;
  }

  #say(text) {
    this.#note.hidden = !text;
    this.#note.replaceChildren(...text ? [make("span", {}, text), make("button", { type: "button", onclick: () => this.#say(null) }, this.#T.close)] : []);
    if (text) this.#note.scrollIntoView({ block: "nearest" });
  }
  /** The address of a costume as a picture. It is another one after every change. */
  #picture(file) {
    const content = this.#engine.content(file), old = this.#pictures.get(file);
    if (old && old.content === content) return old.url;
    if (old) URL.revokeObjectURL(old.url);
    const url = content?.length ? URL.createObjectURL(new Blob([content], { type: /\.svg$/i.test(file) ? "image/svg+xml" : "" })) : "";
    this.#pictures.set(file, { content, url });
    return url;
  }
  /** Pictures of files that are gone. */
  #tidy() {
    for (const [file, { url }] of this.#pictures) if (this.#engine.content(file) === undefined) {
      URL.revokeObjectURL(url);
      this.#pictures.delete(file);
    }
  }
}

// Scratch's engine with the project that the files describe. One for each IDE: it holds a WebGL context and the blocks that are being edited.
import { AudioEngine, BitmapAdapter, ScratchStorage, VirtualMachine } from "./engine-parts.js";
import { EXTENSIONS, entriesOf, isPicture, isSound, isSprite, folderOf, placed, readSprite, signature, taken, toProject, writeSprite } from "./project.js";
import { extensionMessages } from "./messages.js";
import { Stage } from "./stage.js";

const PLACE = ["x", "y", "size", "direction", "visible", "rotationStyle", "draggable"];
const same = (a, b) => {
  if (a === b) return true;
  if (typeof a === "string" || typeof b === "string" || a?.length !== b?.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

/** The same monitor after loading again: those of a sprite get another id each time. */
const keyOf = m => m.opcode === "data_variable" || m.opcode === "data_listcontents" ? m.id : JSON.stringify([m.opcode, m.spriteName ?? null, m.params ?? {}]);

export class Engine {
  vm; stage; targets = []; problem = null; isRunning = false;
  /** Told when another project is loaded or a sprite was changed here: the editor. */
  onLoaded = null; onPlaced = null;
  #options; #files = new Map(); #assets = new Map(); #queue = Promise.resolve(); #isLoading = false; #later = 0; #watch = 0; #ended = null; #quiet = 0;

  /** `isGerman()`; `contents()`: all files; `write({ path: text })`: files that were changed here; `isLocked(path)`. */
  constructor(options) {
    this.#options = options;
    const vm = this.vm = new VirtualMachine(), storage = new ScratchStorage();
    storage.addHelper({ load: (type, id, format) => {
      const asset = this.#assets.get(`${id}.${format}`);
      return asset ? Promise.resolve(new storage.Asset(type, id, format, asset.bytes)) : null;
    } }, 1000);
    vm.attachStorage(storage);
    this.stage = new Stage(this, options.isGerman);
    vm.attachRenderer(this.stage.renderer);
    if (globalThis.AudioContext) vm.attachAudioEngine(new AudioEngine());
    vm.attachV2BitmapAdapter(new BitmapAdapter());
    vm.on("PROJECT_CHANGED", () => {
      if (this.#isLoading) return;
      clearTimeout(this.#later);
      this.#later = setTimeout(() => this.collect(), 120);
    });
    vm.on("PROJECT_RUN_STOP", () => this.#mayEnd());
    this.setLanguage();
  }
  setLanguage() {
    const id = this.#options.isGerman() ? "de" : "en";
    return this.vm.setLocale(id, extensionMessages[id]).catch(e => console.warn(e));
  }
  set options(options) { this.#options = options; }
  get options() { return this.#options; }
  isLocked(path) { return !!this.#options.isLocked?.(path); }

  /** The engine works only while somebody can see it. */
  wake() {
    this.vm.start();
    if (this.#watch) return;
    let away = 0;
    this.#watch = setInterval(() => {
      away = this.stage.element.isConnected ? 0 : away + 1;
      if (away < 3) return;
      clearInterval(this.#watch);
      this.#watch = 0;
      this.vm.stopAll();
      this.vm.runtime.quit();
    }, 1000);
  }

  // ---- files to the engine

  /** Loads the files of the project, if they are others than those that are loaded. */
  sync() {
    return this.#queue = this.#queue.catch(() => { }).then(async () => {
      // reading and loading take a while: if something was written here meanwhile, what was read is old
      for (let version = -1; version !== this.#version;) {
        version = this.#version;
        const files = await this.#options.contents();
        if (version === this.#version) await this.#sync(files);
      }
    });
  }
  #version = 0;
  async #sync(files) {
    const folders = [...files.keys()].filter(isSprite).map(folderOf);
    const next = new Map([...files].filter(([p]) => isSprite(p) || (isPicture(p) || isSound(p)) && folders.includes(p.slice(0, p.lastIndexOf("/") + 1))));
    if (next.size === this.#files.size && [...next].every(([p, content]) => this.#files.has(p) && same(content, this.#files.get(p)))) return;
    // what was done with blocks a moment ago is not in these files yet: they are read again
    if (this.collect()) return;
    const { project, assets, targets } = toProject(next), others = project.extensions.filter(e => !EXTENSIONS.includes(e));
    this.#files = next;
    // what is changed from now on is changed in these, and then loaded again
    this.targets = others.length ? [] : targets.map(t => ({ ...t, id: null, seen: "" }));
    this.problem = others.length ? { kind: "extensions", names: others } : null;
    if (this.problem) return this.onLoaded?.();
    const { vm } = this, editing = this.editing;
    this.#isLoading = true;
    this.#quiet++;
    try {
      vm.stopAll();
      this.#assets = assets;
      await vm.loadProject(JSON.stringify(project));
      const all = vm.runtime.targets.filter(t => t.isOriginal);
      for (const [i, t] of this.targets.entries()) t.id = all.find(a => a.isStage === (i === 0) && a.getName() === t.name)?.id ?? null;
      this.targets = this.targets.filter(t => t.id);
      const now = JSON.parse(vm.toJSON());
      for (const t of this.targets) t.seen = signature(this.#in(now, t));
      if (this.targets.some(t => t.path === editing)) this.#edit(editing);
    } catch (e) {
      console.error(e);
      this.targets = [];
      this.problem = { kind: "load", about: String(e?.message ?? e).slice(0, 300) };
    } finally {
      this.#isLoading = false;
      this.#quiet--;
    }
    this.wake();
    this.onLoaded?.();
  }
  #in(project, { name }) { return project.targets.find(t => t.name === name); }

  // ---- the engine to files

  /** Writes what was changed with blocks. True if there was something. */
  collect() {
    clearTimeout(this.#later);
    this.#later = 0;
    if (this.#isLoading || !this.targets.length) return false;
    const now = JSON.parse(this.vm.toJSON()), changes = {};
    for (const t of this.targets) {
      const target = this.#in(now, t), seen = target && signature(target);
      if (!target || seen === t.seen || !t.path || this.isLocked(t.path)) continue;
      t.seen = seen;
      this.#put(t, taken(t.sprite, target), changes);
    }
    return this.#send(changes);
  }
  /** Files have new names. Until they are loaded, what is changed goes to the new files and keeps what is new in them. */
  renamed(names, changed) {
    this.#version++;
    this.editing = names.get(this.editing) ?? this.editing;
    for (const t of this.targets) {
      t.path = names.get(t.path) ?? t.path;
      if (changed[t.path]) t.sprite = readSprite(changed[t.path]);
    }
  }
  #put(t, sprite, changes) {
    this.#version++;
    t.sprite = sprite;
    changes[t.path] = writeSprite(sprite);
    this.#files.set(t.path, changes[t.path]);
  }
  #send(changes) {
    if (!Object.keys(changes).length) return false;
    this.#options.write?.(changes);
    return true;
  }
  of(path) { return this.targets.find(t => t.path === path); }
  #target(t) { return this.vm.runtime.getTargetById(t.id); }

  /** Position, size, costume … of a sprite before the program starts. */
  place(path, values) {
    const t = this.of(path);
    if (!t || this.isLocked(path)) return;
    const changes = {};
    this.#put(t, { ...t.sprite, ...values }, changes);
    if (!this.isRunning) this.#restore(t);
    this.#send(changes);
    this.onPlaced?.(path);
  }
  #owner(file) { return this.targets.find(t => t.path && folderOf(t.path) === file.slice(0, file.lastIndexOf("/") + 1)); }
  /** The centre of a costume in its pixels, or null if nobody has set one. */
  centre(file) {
    const entry = this.#owner(file)?.sprite.costumes?.find(c => file.endsWith("/" + c.file));
    return entry?.rotationCenterX === undefined ? null : [entry.rotationCenterX, entry.rotationCenterY];
  }
  setCentre(file, at) {
    const t = this.#owner(file), name = file.slice(file.lastIndexOf("/") + 1), bytes = this.#files.get(file);
    if (!t) return;
    this.#reload(t, { costumes: this.#costumes(t).map(f => {
      const entry = t.sprite.costumes?.find(c => c.file === f) ?? { file: f };
      if (f !== name) return entry;
      const { rotationCenterX: _x, rotationCenterY: _y, ...rest } = entry;
      return at ? { ...rest, bitmapResolution: rest.bitmapResolution ?? (bytes ? placed(rest, bytes).bitmapResolution : 1), rotationCenterX: at[0], rotationCenterY: at[1] } : rest;
    }) });
  }
  /** A new costume, which the sprite wears at once. `centre`: in its pixels, or null for the middle. */
  addCostume(path, file, centre = null) {
    const t = this.of(path), name = file.slice(file.lastIndexOf("/") + 1);
    if (!t) return;
    const costumes = this.#costumes(t).filter(f => f !== name).map(f => t.sprite.costumes?.find(c => c.file === f) ?? { file: f });
    this.#reload(t, { costume: name, costumes: [...costumes, { file: name, ...centre && { rotationCenterX: centre[0], rotationCenterY: centre[1] } }] });
  }
  /** A costume or sound becomes one of another kind, with the same name and place; `density`: how many pixels it has now for one. */
  replace(from, to, density) {
    const t = this.#owner(from), base = f => f.slice(f.lastIndexOf("/") + 1), old = base(from);
    if (!t || this.isLocked(t.path)) return false;
    const change = (list, files) => files.map(f => {
      const entry = list?.find(c => c.file === f) ?? { file: f };
      if (f !== old) return entry;
      const name = entry.name ?? old.replace(/\.[^.]+$/, ""), next = { ...entry, file: base(to), name: name === base(to).replace(/\.[^.]+$/, "") ? undefined : name };
      if (isPicture(from)) next.bitmapResolution = density;
      if (entry.rotationCenterX !== undefined) Object.assign(next, { rotationCenterX: entry.rotationCenterX * density, rotationCenterY: entry.rotationCenterY * density });
      return next;
    });
    this.#reload(t, isPicture(from) ? { costumes: change(t.sprite.costumes, this.#costumes(t)), ...t.sprite.costume === old && { costume: base(to) } } : { sounds: change(t.sprite.sounds, entriesOf(t.sprite, t.path, [...this.#files.keys()], isSound).map(e => e.file)) });
    return true;
  }
  /** A change that the engine takes from the files. */
  #reload(t, values) {
    if (this.isLocked(t.path)) return;
    const changes = {};
    this.#put(t, { ...t.sprite, ...values }, changes);
    if (values.costumes) t.files = values.costumes.map(c => c.file);
    this.#files.delete(t.path);
    this.#send(changes);
  }
  /** Which variables are shown on the stage, and where. */
  keepMonitors(isChosen = false) {
    const t = this.targets.find(t => t.sprite.isStage) ?? this.targets[0];
    if (!t?.path || this.isLocked(t.path) || this.isRunning && !isChosen) return;
    const monitors = JSON.parse(this.vm.toJSON()).monitors.filter(m => m.visible || t.sprite.monitors?.some(o => o.id === m.id)).map(m => ({ ...m, value: Array.isArray(m.value) ? [] : 0 }));
    if (JSON.stringify(monitors) === JSON.stringify((t.sprite.monitors ?? []).map(m => ({ ...m, value: Array.isArray(m.value) ? [] : 0 })))) return;
    const changes = {};
    this.#put(t, { ...t.sprite, monitors }, changes);
    this.#send(changes);
  }

  // ---- editing

  editing = null;
  /** The sprite of this file is the one that is edited. */
  edit(path) {
    this.editing = path;
    if (this.of(path)) this.#edit(path);
  }
  #edit(path) {
    const { id } = this.of(path);
    if (this.vm.editingTarget?.id !== id) this.vm.setEditingTarget(id);
    else if (!this.#quiet) this.vm.refreshWorkspace();
  }

  // ---- running

  /** As the files say it: a program always starts from the same state. */
  #restore(t) {
    const target = this.#target(t), { sprite } = t;
    if (!target) return;
    const costume = target.getCostumes().findIndex((_, i) => this.#costumes(t)[i] === sprite.costume);
    target.setCostume(Math.max(0, costume));
    if (!target.isStage) {
      const at = { x: 0, y: 0, size: 100, direction: 90, visible: true, rotationStyle: "all around", draggable: false, ...Object.fromEntries(PLACE.filter(p => sprite[p] !== undefined).map(p => [p, sprite[p]])) };
      target.setRotationStyle(at.rotationStyle);
      target.setSize(at.size);
      target.setDirection(at.direction);
      target.setXY(at.x, at.y, true);
      target.setVisible(at.visible);
      target.setDraggable(at.draggable);
    }
  }
  #costumes(t) { return t.files ??= costumesOf(t, [...this.#files.keys()]); }
  /** What is in a file: a text or bytes. */
  content(file) { return this.#files.get(file); }
  /** The files of the costumes in their order. */
  costumes(path) {
    const t = this.of(path);
    return t ? this.#costumes(t) : [];
  }
  sounds(path) {
    const t = this.of(path);
    return t ? entriesOf(t.sprite, t.path, [...this.#files.keys()], isSound).map(e => e.file) : [];
  }
  reset() {
    const { vm } = this, { runtime } = vm, [stage] = this.targets, monitors = new Map((stage?.sprite.monitors ?? []).map(m => [keyOf(m), m]));
    vm.stopAll();
    for (const t of this.targets) {
      const target = this.#target(t);
      if (!target) continue;
      this.#restore(t);
      target.volume = t.sprite.volume ?? 100;
      if (target.isStage) target.tempo = t.sprite.tempo ?? 60;
      else target.goToFront(); // they come in the order from back to front
      for (const [id, variable] of Object.entries(target.variables)) {
        const old = t.sprite.variables?.[id] ?? t.sprite.lists?.[id];
        if (variable.type === "list") {
          variable.value = [...old?.[1] ?? []];
          variable._monitorUpToDate = false;
        } else if (variable.type === "") variable.value = old?.[1] ?? 0;
      }
      for (const key of ["Scratch.pen", "Scratch.music"]) delete target._customState?.[key];
    }
    runtime.ext_pen?.clear();
    for (const m of runtime.getMonitorState().values()) {
      const wanted = !!monitors.get(keyOf({ id: m.get("id"), opcode: m.get("opcode"), spriteName: m.get("spriteName"), params: m.get("params") }))?.visible;
      if (m.get("visible") !== wanted) runtime.requestUpdateMonitor(new Map([["id", m.get("id")], ["visible", wanted]]));
    }
  }
  /** `onEnd()`: nothing is left that could still happen. */
  run(onEnd) {
    this.wake();
    this.reset();
    this.isRunning = true;
    this.stage.element.classList.add("running");
    this.#ended = onEnd;
    this.vm.greenFlag();
    // without any script for the flag, the engine does not tell that they are over
    setTimeout(() => this.isRunning && !this.vm.runtime.threads.some(t => !t.updateMonitor) && this.#mayEnd(), 200);
  }
  #mayEnd() {
    if (!this.isRunning || !this.#ended) return;
    // keys, clicks and the like can start something at any time
    const waits = this.targets.some(t => Object.values(this.#target(t)?.blocks._blocks ?? {}).some(b => b.topLevel && b.next && (/^event_when(?!flagclicked|broadcast)/.test(b.opcode) || /^makeymakey_when/.test(b.opcode))));
    if (waits) return;
    const end = this.#ended;
    this.stop();
    end();
  }
  stop() {
    this.isRunning = false;
    this.stage.element.classList.remove("running");
    this.#ended = null;
    this.stage.end();
    this.vm.stopAll();
  }
}

/** The files of the costumes of a sprite, in the order in which the engine has them. */
function costumesOf(t, paths) {
  const folder = folderOf(t.path ?? ""), here = paths.filter(p => isPicture(p) && p.slice(0, p.lastIndexOf("/") + 1) === folder).map(p => p.slice(folder.length)), named = (t.sprite.costumes ?? []).map(c => c.file).filter(f => here.includes(f));
  return [...named, ...here.filter(f => !named.includes(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))];
}

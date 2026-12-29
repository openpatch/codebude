// The asset library: what readers can copy into their project.
import { isText, shortName } from "./files.js";
import { loadTools } from "./tools.js";
import { loadBlockflow } from "./types.js";

/** @typedef {import("./project-host.js").Host} Host */

/** A name from a library as the name of a file. */
const cleanName = name => name.normalize("NFC").replace(/[\u0000-\u001f\\/:*?"<>|#%]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 80) || "_";

export class ProjectAssets {
  /** @type {Host} */ #host;
  /** `host`: see project-host.js */
  constructor(host) { this.#host = host; }

  /** From where it was read, what was found there, and the promise of it. */
  #from = null; #found = null; #loading = null;
  /** Where somebody was in it last. */
  #at = [];

  /** Reads it again when it is needed next. */
  forget() { this.#from = null; }
  /** Reads the library, once for the same sources. */
  find() {
    const now = [this.#host.assetLibrary].flat(), old = this.#from;
    if (old && now.length === old.length && now.every((x, i) => x === old[i])) return this.#loading;
    this.#from = now;
    this.#found = null;
    return this.#loading = (async () => {
      try {
        const { librariesIn, readLibraries } = await loadTools(), found = await readLibraries(librariesIn(this.#host.assetLibrary), this.#host.text.isGerman ? "de" : "en");
        if (this.#from === now) this.#found = found;
      } catch (e) {
        console.warn("Codebude: no asset library", e);
        if (this.#from === now) this.#from = null; // maybe there is a connection next time
      }
    })();
  }
  /** { tags, items } for this type of project: only sprites have costumes and the stage backdrops, for all others these are pictures. */
  of(kind) {
    const found = this.#found, isPlain = !this.#host.type.hasSprites && kind === "pictures", from = isPlain ? ["pictures", "costumes", "backdrops", "sprites"] : ["costumes", "backdrops"].includes(kind) ? [kind, "pictures"] : [kind];
    if (!found) return { tags: [], items: [] };
    const items = from.flatMap(k => isPlain && k === "sprites" ? found[k].items.flatMap(s => s.costumes.map(c => ({ ...c, tags: s.tags, folder: [...s.folder, s.name] }))) : found[k].items);
    return { tags: [...new Map(from.flatMap(k => found[k].tags).map(t => [t.key, t])).values()].filter(t => items.some(i => i.tags.includes(t.key))), items: from.length > 1 ? items.filter((i, n) => items.findIndex(x => x.url === i.url) === n) : items };
  }
  has(kind) { return !!this.of(kind).items.length && this.#host.may("create"); }
  /** Whether there is a button for the library. It is read when somebody opens it. */
  get isOffered() { return !!this.#host.type.ui.assets && [this.#host.assetLibrary].flat().some(Boolean) && this.#host.may("create"); }
  async open() {
    if (this.#host.type.hasSprites) await this.find();
    if (this.#host.type.hasSprites ? !this.has("sprites") : !this.isOffered) return;
    if (this.#host.type.hasSprites) return void await this.take(["sprites"]);
    await this.find();
    const T = this.#host.text.assetLibrary, kinds = this.#host.type.ui.assets.filter(k => this.has(k));
    if (!kinds.length) return void await this.#host.ask({ question: this.#found ? T.empty : T.failed, ok: "OK", only: true });
    const { browseAssets, editorStyle } = await loadTools(), folder = this.#host.chosenFolder();
    this.#host.addStyle("editor-style", editorStyle);
    this.#at = await browseAssets(this.#host.root, { title: T.title, kinds: kinds.map(kind => ({ kind, items: this.of(kind).items })), start: this.#at, lang: this.#host.text.isGerman ? "de" : "en", T, take: async chosen => {
      const { path, paths = null } = await this.#copy(chosen, folder), text = paths ? T.takenFolder(path, paths.length) : T.taken(path);
      this.#host.status(text);
      return { text, lines: this.#linesFor(paths ?? [path], !!paths) };
    } });
  }
  /** What a website needs to show or run files. In a folder only scripts and styles; one with many of them is a library, and says itself how it is used. */
  #linesFor(paths, isFolder) {
    if (!this.#host.type.isWeb || !this.#host.type.hasBrowser) return [];
    const safe = text => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;"), lines = paths.flatMap(p => /\.css$/i.test(p) ? [`<link rel="stylesheet" href="${safe(p)}">`] : /\.m?js$/i.test(p) ? [`<script src="${safe(p)}"></script>`]
      : isFolder ? [] : /\.(svg|png|jpe?g|gif|bmp)$/i.test(p) ? [`<img src="${safe(p)}" alt="">`] : /\.(wav|mp3)$/i.test(p) ? [`<audio src="${safe(p)}" controls></audio>`] : []);
    return lines.length > 3 ? [] : lines;
  }
  /** Copies what somebody has chosen into `folder` of the project. Resolves to { path }, for a whole folder to { path, paths }. */
  async #copy(chosen, folder) {
    const { loadAsset, loadFile, nameIn, realName } = await loadTools(), lang = this.#host.text.isGerman ? "de" : "en", keep = (path, bytes) => {
      if (isText(path)) this.#host.editor.add(path, new TextDecoder().decode(bytes));
      else this.#host.assets[path] = bytes;
    };
    if (!chosen.folder) {
      const isInline = /^data:/i.test(chosen.item.url), name = cleanName((chosen.prefix ? chosen.prefix + "-" : "") + nameIn(chosen.item.name, lang));
      // without an ending, only its own name says what it is
      const { bytes, ending } = isInline || !/(^|\/)[^./]+$/.test(realName(chosen.item, lang)) ? await loadAsset(chosen.item) : { bytes: await loadFile(chosen.item), ending: "" };
      const path = this.#host.freeName(folder + (!ending || name.toLowerCase().endsWith(`.${ending}`) ? name : `${name}.${ending}`));
      keep(path, bytes);
      this.#host.changed();
      return { path };
    }
    // all of them, or none; a few at a time. They keep their names, because they may name each other
    const loaded = [], waiting = [...chosen.files];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let next; (next = waiting.shift());) {
        const { item, below } = next, { bytes, ending } = /^data:/i.test(item.url) ? await loadAsset(item) : { bytes: await loadFile(item) };
        loaded.push([[...below, realName(item, lang, ending)].map(cleanName).join("/"), bytes]);
      }
    }));
    const name = cleanName(chosen.folder), paths = [];
    let to = `${folder}${name}/`;
    for (let i = 2; this.#host.visible().some(p => p.toLowerCase().startsWith(to.toLowerCase())); i++) to = `${folder}${name} ${i}/`;
    for (const [inside, bytes] of loaded.sort(([a], [b]) => a < b ? -1 : 1)) {
      const path = this.#host.freeName(to + inside);
      keep(path, bytes);
      paths.push(path);
    }
    this.#host.changed();
    return { path: to, paths };
  }
  /** For projects with sprites: asks for something of this kind and puts it into `folder`; a sprite gets a folder of its own. Resolves to { path, centre }, or null. */
  async take([kind], folder = "") {
    const { chooseAsset, editorStyle, fileOf, loadCode, loadAsset, nameIn } = await loadTools(), T = this.#host.text, lang = T.isGerman ? "de" : "en", L = T.assetLibrary;
    this.#host.addStyle("editor-style", editorStyle);
    const chosen = await chooseAsset(this.#host.root, { title: L[kind], kind, ...this.of(kind), lang, T: L });
    if (!chosen) return null;
    const { item } = chosen, clean = entry => cleanName(nameIn(entry.name, lang));
    try {
      if (kind !== "sprites") return { ...await this.#copy(chosen, folder), centre: item.centre };
      const all = await Promise.all([...item.costumes, ...item.sounds].map(async entry => ({ entry, ...await loadAsset(entry) }))), name = clean(item), costumes = [], code = item.code ? await loadCode(item.code) : null;
      let to = `${name}/`;
      for (let i = 2; this.#host.visible().some(p => p.toLowerCase().startsWith(to.toLowerCase())); i++) to = `${name} ${i}/`;
      for (const { entry, bytes, ending } of all) {
        // its blocks name the files as they are called in the collection
        const path = item.code ? to + fileOf(entry) : this.#host.freeName(`${to}${clean(entry)}.${ending}`);
        this.#host.assets[path] = bytes;
        if (item.costumes.includes(entry)) costumes.push({ file: shortName(path), ...entry.centre && { rotationCenterX: entry.centre[0], rotationCenterY: entry.centre[1] } });
      }
      const path = to.slice(0, -1) + this.#host.type.ending;
      if (code === null) this.#host.editor.add(path, JSON.stringify({ costume: costumes[0].file, costumes }, null, 2) + "\n");
      else {
        // variables and messages for all sprites are on the stage
        const at = Object.keys(this.#host.files).find(p => this.#host.isStage(p)), { sprite, stage } = (await loadBlockflow()).adopt(code, at && !this.#host.locked.has(at) ? this.#host.files[at] : null);
        if (stage) this.#host.editor.setText(at, stage);
        this.#host.editor.add(path, sprite);
      }
      this.#host.changed();
      this.#host.showFile(path);
      return { path, centre: null };
    } catch (e) {
      console.error(e);
      await this.#host.ask({ question: T.assetLibrary.failed, ok: "OK", only: true });
      return null;
    }
  }
}

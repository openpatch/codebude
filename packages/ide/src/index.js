import { Jaja, findMains } from "@code-bude/jaja";
import { Comparison } from "./comparison.js";
import { Diagram } from "./diagram.js";
import { classDiagram, objectDiagram } from "./diagram-content.js";
import { lineOf } from "./comments.js";
import { card, describe, plainCard, javaCompletion } from "./complete.js";
import { Editor } from "./editor.js";
import { codebude, scratch } from "./runtime-licenses.js";
import { gamePage } from "./game-page.js";
import { blocksStyle } from "./edit-blocks-style.js";
import { WrittenFiles, difference, droppedFiles, folderOf, fromBase64, isCollected, isJava, isText, kindOf, localStore, saveAs, shortName, toBase64, toText, unzip, withChanges, zip } from "./files.js";
import { action, compact, page, player } from "./markup.js";
import { Palette } from "./palette.js";
import { pathCompletion } from "./paths.js";
import { markdown, preview } from "./preview.js";
import { Reference } from "./reference.js";
import { askLine } from "./ask-line.js";
import { LiveConsole } from "./live-console.js";
import { Report } from "./report.js";
import { style } from "./style.js";
import { texts } from "./text.js";
import { isTouch, keyPad, keysOf } from "./touch.js";
import { icon } from "./icons.js";
import { FileTree } from "./tree.js";
import { Tutorial, tutorialIn } from "./tutorial.js";
import { extras, loadBlockflow, typeOf, typeOfFiles, typeWithEditor, types } from "./types.js";
import { isPage } from "./web.js";
import { withoutPage } from "./p5.js";
import { closeMenu, onContext, openMenu } from "./menu.js";
import { QuickOpen, GoToLine } from "./quick-open.js";
import { SearchPanel, collectReplacements } from "./search-panel.js";
import { vimMode } from "./vim.js";

/** Libraries by the names the attribute `libraries` uses; loaded when an IDE asks for them. */
const libraries = new Map([
  ["scratch", () => import("@code-bude/jaja-scratch")],
  ["nrw", () => import("@code-bude/jaja-nrw")],
  ["junit", () => import("@code-bude/jaja-junit")],
  ["zeichnen", () => import("@code-bude/jaja-zeichnen")],
]);

/** Makes another library available. `load` returns the library, or a module that exports it as default. */
export function registerLibrary(name, load) {
  libraries.set(name, load);
}

const compilers = new Map();
/** IDEs with the same libraries share one compiler. */
function compilerFor(names) {
  const key = [...new Set(names)].sort().join(" ");
  let compiler = compilers.get(key);
  if (!compiler) {
    compiler = (async () => {
      const loaded = await Promise.all(key.split(" ").filter(Boolean).map(async name => {
        const load = libraries.get(name);
        if (!load) throw new Error(`There is no library "${name}". There are: ${[...libraries.keys()].join(", ")}`);
        const library = await load();
        return library.default ?? library;
      }));
      const jaja = new Jaja({ libraries: loaded });
      await jaja.ready;
      return jaja;
    })();
    compilers.set(key, compiler);
    compiler.catch(() => compilers.delete(key)); // the next IDE tries again
  }
  return compiler;
}

/** A picture that stays when the canvas is drawn on. */
function copyOf(canvas, size) {
  const c = document.createElement("canvas");
  Object.assign(c, { width: canvas.width, height: canvas.height });
  c.getContext("2d").drawImage(canvas, 0, 0);
  return { canvas: c, width: size?.width ?? c.width, height: size?.height ?? c.height };
}

const MAX_OUTPUT = 200000;
/** Milliseconds without typing before the program is checked for errors. */
const PATIENCE = 700;

/** What an exported program must say about the parts by others. */
const LICENSES = `This program was made with Codebude and runs with Jaja, https://github.com/openpatch/codebude
${codebude}

Scratch for Java, https://github.com/openpatch/scratch-for-java
${scratch}

Bundled pictures and sounds by Kenney, https://kenney.nl, CC0.`;

/** Files that have an editor of their own on a full page. Other pictures and sounds can be copied as PNG and WAV. */
const hasTool = path => /\.(png|svg|wav|tmx|gpl|frag|glsl)$/i.test(path);
let tools = null;
/** Loads the editors for pictures, sounds and maps. */
const loadTools = () => tools ??= import("./editors.js").catch(e => {
  tools = null; // the next file tries again
  throw e;
});

/** Files that are blocks have no other look, in no layout. */
const isBlocks = path => kindOf(path) === "sprite" && !isCollected(path) || !!typeWithEditor(path);

/** Files with a preview and a text to edit. */
const hasBoth = path => ["markdown", "map", "palette", "shader"].includes(kindOf(path));

export class CodebudeIde extends HTMLElement {
  static observedAttributes = ["readonly", "lang", "libraries", "name", "file-actions", "vim"];
  /** On a website whose Content-Security-Policy forbids scripts in a page: the address of a file with `webFrame.document`, which must be sent with a policy of its own. Web projects are shown in it. */
  static webFrame = null;
  /** For projects with sprites and blocks, a package of its own: `() => import("@code-bude/blockflow")`. */
  static get blockflow() { return extras.blockflow; }
  static set blockflow(load) { extras.blockflow = load; }

  /** The type of the project, see types.js: `libraries="python"` and so on. */
  get #type() { return types[typeOf(this.#libraries)]; }
  get #isJava() { return this.#type === types.java; }

  #root; #$; #editor = null; #text = texts("en");
  #quickOpen = null; #gotoLine = null; #searchPanel = null;
  #original = { files: {}, assets: {} }; #assets = {}; #folder = ""; #hidden = new Set(); #locked = new Set();
  #tree = null; #showTree = null; #sourceOf = new Set(); #opened = []; #initialOpen = []; #urls = new Map(); #previewing = null; #tools = new Map(); #store = undefined; #waiting = false; #opening = 0;
  #current = null; #jaja = null; #session = null; #screen = null;
  #isPage = false; #view = "code"; #wanted = "stage"; #arrangement = "both"; #panel = "problems"; #palette = null; #blocks = []; #report = null; #diagram = null; #classes = null; #outdated = false; #pinned = { classes: new Map(), objects: new Map() }; #reading = 0; #objects = null;
  /** Counts what was started; an answer to an older start is ignored. */
  #turn = 0; #busy = false; #errors = [];
  #printed = 0; #timer = 0; #saving = 0; #data = new WrittenFiles([]); #call = 0;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open", delegatesFocus: false });
    const spare = {}; // parts that this layout does not have
    this.#$ = id => this.#root.getElementById(id) ?? (spare[id] ??= Object.assign(document.createElement("button"), { innerHTML: "<span></span>" }));
  }

  // ---- life of the element

  connectedCallback() {
    if (this.#editor) return;
    this.#isPage = this.getAttribute("layout") === "page";
    if (this.#isPage) {
      this.#view = "stage";
      this.#showFiles ??= !this.#narrow;
    }
    this.#root.innerHTML = `<style>${style}</style>${this.#isPage ? page : this.getAttribute("layout") === "player" ? player : compact}`;
    this.#label();
    this.#editor = new Editor(this.#$("editor"), this.#root, {
      label: this.#text.code,
      words: () => this.#text,
      onComments: list => {
        this.#comments = list;
        this.#files();
        this.dispatchEvent(new CustomEvent("codebude-comments", { bubbles: true, composed: true, detail: { comments: this.comments } }));
      },
      onChange: () => this.#changed(),
      onBreakpoints: () => this.#sendBreakpoints(),
      onRun: () => this.run(),
      isLocked: path => this.#locked.has(path),
      webPaths: () => this.#type.namesFiles ? { from: this.#current, files: this.#visible().map(path => ({ path, picture: () => this.#url(path) })) } : null,
      complete: [pathCompletion(() => this.#pathsForPrograms()), javaCompletion({
        ask: async (text, position) => await this.#jaja?.complete({ ...this.#sources(), [this.#current]: text }, this.#current, position),
        classes: () => [...this.#ownClasses(), ...this.#jaja?.classes ?? []],
        reference: () => this.#reference(),
        onImport: path => this.#import(path),
        isGerman: () => this.#text.isGerman,
      })],
      ask: async (text, position) => await this.#jaja?.complete({ ...this.#sources(), [this.#current]: text }, this.#current, position),
      info: index => this.#jaja?.info?.(index),
      schema: () => this.#jaja?.schema ?? {},
      canPause: () => !!this.#type.hasPause,
      onHover: position => this.#hover(position),
      onFollow: position => this.#follow(position),
      onRename: position => this.#renameSymbol(position),
      onQuickOpen: () => this.#showQuickOpen(),
      onGotoLine: () => this.#showGotoLine(),
      onSearchFiles: () => this.#showSearchFiles(),
    });
    this.#quickOpen = new QuickOpen(this.#root, this.#text, path => this.showFile(path));
    this.#gotoLine = new GoToLine(this.#root, this.#text, line => this.#editor.reveal(line, 1, true));
    this.#searchPanel = new SearchPanel(this.#root, this.#text, {
      getFiles: () => this.#searchableFiles(),
      onReveal: (path, match) => {
        const text = this.files[path] ?? "";
        const lineStart = text.lastIndexOf("\n", match.from - 1) + 1;
        this.showFile(path, match.line, match.from - lineStart + 1);
      },
      onReplaceAll: (query, replacement, result) => this.#replaceAll(query, replacement),
      readOnly: () => this.hasAttribute("readonly"),
    });
    this.#palette = new Palette(this.#$("palette"), code => this.#insertBlock(code));
    if (this.#isPage) this.#manual = new Reference(this.#$("reference"), entry => this.#insertBlock(this.#codeFor(entry)));
    this.#tree = new FileTree(this.#$("tree"), { onOpen: path => this.showFile(path), onSelect: () => this.#files() });
    onContext(this.#$("tree"), (target, x, y) => this.#treeMenu(target.closest("[data-path]")?.dataset.path ?? "", x, y));
    this.#$("editor").addEventListener("contextmenu", e => {
      // a finger selects text with the browser's own menu
      if (e.pointerType !== "touch" && e.target.closest(".cm-scroller") && this.#codeMenu(e.clientX, e.clientY)) e.preventDefault();
    });
    if (this.#$("tutorial")) this.#tutorial = new Tutorial(this.#$("tutorial"), this.#$("tutorial-again"), {
      render: text => markdown("tutorial.md", text, { url: at => this.#url(at), has: at => this.#exists(at) && !this.#hidden.has(at), open: at => this.showFile(at) }),
      onStep: () => {
        const { step, steps } = this.#tutorial, key = this.#stepKey();
        if (key) try { localStorage[key] = step; } catch { /* then it begins at the start next time */ }
        this.dispatchEvent(new CustomEvent("codebude-step", { bubbles: true, composed: true, detail: { step, steps: steps.length, title: steps[step - 1] ?? null } }));
      },
    });
    this.#editor.readOnly = this.hasAttribute("readonly");
    if (this.hasAttribute("vim")) this.#editor.setVim(true, vimMode(() => this.#saveSoon()));
    this.#editor.setComments(this.#comments, this.#canComment, this.#canTick);
    this.#diagram = new Diagram(this.#$("diagram"), {
      onOpen: id => this.#openClass(id),
      onMove: () => {
        this.#pinned[this.#panel] = this.#diagram.pinned;
        this.#$("arrange").hidden = false;
        if (this.#panel === "classes") this.#saveSoon();
      },
    });
    // of several IDEs on a page, only those that come into view are checked at once
    this.#fit();
    new ResizeObserver(() => this.#fit()).observe(this);
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      this.#seen = true;
      this.#showTarget();
      this.#schedule(0);
    }, { rootMargin: "200px" });
    observer.observe(this);
    this.#listen();
    this.#showView();
    this.#load();
    const early = this.#early;
    this.#early = null;
    if (early) this.open(early);
    else this.#openContent();
  }
  #early = null; #seen = false;

  disconnectedCallback() {
    // an element that only moves is connected again at once
    queueMicrotask(() => {
      if (this.isConnected) return;
      closeMenu();
      clearTimeout(this.#timer);
      this.#save();
      this.#flush().then(() => {
        if (!this.isConnected) this.#closeTools();
      }); // saves by itself if something was left
      this.#clear();
      this.#forgetUrls();
      this.#status(this.#jaja ? this.#text.ready : this.#text.loading);
    });
  }

  attributeChangedCallback(name) {
    if (!this.#editor) return;
    if (name === "readonly") {
      this.#editor.readOnly = this.hasAttribute("readonly");
      this.#buttons();
    } else if (name === "vim") {
      this.#editor.setVim(this.hasAttribute("vim"), this.hasAttribute("vim") ? vimMode(() => this.#saveSoon()) : null);
    } else if (name === "lang") {
      this.#label();
      if (this.#quickOpen) this.#quickOpen.texts = this.#text;
      if (this.#gotoLine) this.#gotoLine.texts = this.#text;
      if (this.#searchPanel) this.#searchPanel.texts = this.#text;
      this.#comparison?.render();
      this.#showDiagram();
      this.#files();
    } else if (name === "file-actions") this.#files();
    else if (name === "name") this.#$("title").textContent = this.getAttribute("name") ?? "";
    else {
      this.#label();
      this.#load();
    }
  }

  get #libraries() { return (this.getAttribute("libraries") ?? "scratch nrw junit").split(/[\s,]+/).filter(Boolean); }
  async #load() {
    const names = this.#libraries, key = names.join(" ");
    this.#jaja = null;
    this.#$("own").replaceChildren();
    this.#loading = key;
    this.#status(this.#text.loading);
    this.#buttons();
    try {
      const jaja = this.#isJava ? await compilerFor(names.filter(n => n !== "java")) : await this.#type.runner({ host: this, write: files => this.#writeFiles(files), isLocked: path => this.hasAttribute("readonly") || this.#locked.has(path), isGerman: () => this.#text.isGerman, others: () => this.#visible(), contents: () => this.#contents(), packages: () => this.#packages });
      if (this.#loading !== key) return;
      this.#jaja = jaja;
      this.#status(this.#text.ready);
      if (jaja.idle && !this.#session && !this.#busy) this.#emptyStage();
      this.#showTarget();
      this.#check();
      if (this.#isPage) {
        this.#fillPanels();
        this.#blocks = await jaja.blocks().catch(() => []);
        if (this.#loading !== key) return;
        this.#sides();
        this.#showDesigner();
      }
      this.dispatchEvent(new CustomEvent("codebude-ready"));
      this.#autorun();
    } catch (e) {
      if (this.#loading !== key) return;
      this.#status(this.#text.noStart);
      this.#print(String(e?.message ?? e) + "\n", "err");
    }
    this.#buttons();
  }
  #loading = null;

  /** With `autorun`, a project starts as soon as it is open; the page keeps its focus. */
  #autorun() {
    if (!this.hasAttribute("autorun") || this.#hasStarted || !this.#jaja || this.#waiting || this.#current === null) return;
    this.#hasStarted = this.#isAuto = true;
    this.run();
  }
  #hasStarted = false; #isAuto = false;

  /** Whether readers may "create", "upload", "rename" or "delete" files: the attribute `file-actions` names what is allowed; without it, everything. */
  #may(...actions) {
    const allowed = this.getAttribute("file-actions");
    return !this.hasAttribute("readonly") && (allowed === null || actions.every(a => allowed.split(/[\s,]+/).includes(a)));
  }
  /** Another project in place of this one. */
  get #mayReplace() { return this.#may("create", "upload", "rename", "delete"); }

  /**
   * Files written in the page: <script type="text/x-java" data-file="Main.java">, <script type="text/plain" data-file="notes.md">
   * and <link data-file="bee.png" href="…">, each with `data-hidden` or `data-readonly` if wanted.
   * `data-open`: the file starts as an open tab; the main file always does.
   * `data-solution`: a file the template for a drawing comes from; <link data-template href="…"> is that picture.
   */
  async #openContent() {
    const files = {}, assets = {}, solution = {}, all = [...this.querySelectorAll('script[type="text/x-java"], script[type="text/plain"][data-file], link[data-file]')];
    const marked = mark => all.filter(e => mark in e.dataset).map(e => e.dataset.file ?? "Main.java");
    for (const s of all.filter(e => e.localName === "script")) {
      const path = s.dataset.file ?? "Main.java", into = "solution" in s.dataset ? solution : files;
      into[path] = s.src ? "" : unindent(s.textContent);
      if (s.src) {
        const answer = await fetch(s.src);
        into[path] = answer.ok ? await answer.text() : `// ${s.src}: ${answer.status}\n`;
      }
    }
    for (const l of all.filter(e => e.localName === "link")) assets[l.dataset.file] = l.href;
    if (!Object.keys(files).some(this.#type.isStart)) Object.assign(files, this.#type.starter);
    const picture = this.querySelector("link[data-template]")?.href, compare = picture ? { picture } : Object.keys(solution).length ? { solution } : null;
    if (compare && this.hasAttribute("pass")) compare.pass = Number(this.getAttribute("pass"));
    if (this.#current === null && !this.#waiting) this.open({ files, assets, hidden: marked("hidden"), readonly: marked("readonly"), compare, opened: marked("open") });
  }

  // ---- the program

  /** Where changes are kept: `load()` and `save(changes)`, which may return promises. Set it before the element is on the page. */
  get storage() {
    const key = this.getAttribute("storage-key");
    return this.#store ?? (key ? localStore(key) : null);
  }
  set storage(store) { this.#store = store ?? undefined; }

  /**
   * Opens a project. Changes that were kept come first. `hidden`: paths of files that are compiled but not shown;
   * `readonly`: files that cannot be changed; `folder`: where the program is started; `compare`: { solution: { path: text } or
   * picture: address or bytes, pass: 95, frame: 1 }: what the program draws is compared with that picture, or with what these files draw;
   * `step`: where the tutorial begins, from 1, or 0: hidden; `packages`: for Python, names on pypi.org or addresses of wheels; for Typst, { "@local/name:1.0.0": address of its .tar.gz }.
   */
  open({ files, assets = {}, folder = "", hidden = [], readonly = [], compare = null, packages = null, opened = null, step = null }) {
    if (!this.#editor) {
      this.#early = { files, assets, folder, hidden, readonly, compare, packages, opened, step };
      return;
    }
    if (!this.#waiting) this.#save();
    this.#clear();
    this.#jaja?.forget?.();
    this.#original = { files: { ...files }, assets: { ...assets } };
    this.#folder = folder ? folder.replace(/\/?$/, "/") : "";
    this.#hidden = new Set(hidden);
    this.#locked = new Set([...hidden, ...readonly]);
    this.#compareWith(compare);
    this.#packages = packages ?? this.getAttribute("packages")?.split(/[\s,]+/).filter(Boolean) ?? null;
    if (this.#tutorial) this.#tutorial.step = step ?? this.#keptStep();
    this.#initialOpen = opened ?? []; // set by `data-open` in the page, see #openContent
    this.#hasStarted = this.#isAuto = false;
    this.#showTree = null;
    if (this.#jaja) this.#status(this.#text.ready);
    const mine = ++this.#opening, show = saved => {
      if (mine !== this.#opening) return;
      this.#waiting = false;
      this.#show(saved);
    };
    this.#waiting = false;
    let saved = null;
    try { saved = this.storage?.load() ?? null; } catch (e) { console.warn("Codebude: the saved changes could not be read", e); }
    if (typeof saved?.then !== "function") return show(saved);
    this.#waiting = true;
    this.#current = null;
    this.#buttons();
    saved.then(show, e => {
      console.warn("Codebude: the saved changes could not be read", e);
      show(null);
    });
  }

  /** Shows the original project with these changes. */
  #show(saved) {
    const { files, assets, places, written } = withChanges(this.#original, saved);
    this.#assets = assets;
    this.#data = new WrittenFiles(written, path => this.#written(path));
    this.#classes = null;
    this.#pinned = { classes: new Map(places), objects: new Map() };
    this.#sourceOf.clear();
    this.#opened = [];
    this.#closeTools();
    this.#forgetUrls();
    this.#mediaFrom = null;
    this.#tree.reset();
    this.#showDiagram();
    this.#errors = [];
    this.#current = null;
    this.#editor.open(files);
    const paths = this.#visible(), first = this.#first(paths);
    // a drawing to copy comes first
    this.#pane = this.#comparison ? "visual" : "code";
    if (this.#isPage) {
      // Leave space for editing on phones. Running or finding errors opens the relevant panel.
      this.#wanted = this.#view = "stage";
      if (this.#arrangement === "code") this.#arrangement = "both";
      this.#showView();
      if (this.#narrow || this.#type.isQuiet) this.panel = null;
      else if (this.panels.includes(this.#type.ui.opens)) this.panel = this.#type.ui.opens;
      else if (!this.#type.isShown && !this.#usesStage() && this.panels.includes("classes")) this.panel = "classes";
      else this.panel = this.#panel;
    }
    // the main file and the files marked `data-open` start as tabs
    this.#opened = [...new Set([first, ...this.#initialOpen])].filter(p => paths.includes(p));
    this.showFile(first, undefined, undefined, true);
    this.#schedule(0);
    this.#autorun();
  }
  #packages = null;

  /** The file to begin with. */
  #first(paths) {
    const { isSource, isStart, isMain } = this.#type, sources = paths.filter(p => isSource(p) && p in this.files);
    return sources.find(p => isStart(p) && isMain(this.files, p)) ?? sources.find(isStart) ?? sources[0] ?? paths[0];
  }

  /** The text files, hidden ones as well. */
  get files() { return this.#editor?.files ?? this.#early?.files ?? {}; }
  get assets() { return { ...this.#assets }; }
  /** The files with the program. Hidden tests are left out unless they are to run: a class they need may not be written yet. */
  #sources(withTests = false) { return Object.fromEntries(Object.entries(this.files).filter(([path, text]) => this.#type.isSource(path) && (withTests || !this.#isHiddenTest(path, text)))); }
  #isHiddenTest(path, text) { return this.#hidden.has(path) && this.#findTests({ [path]: text }).length > 0; }
  #findTests(files) { return this.#type.findTests?.(files) ?? []; }
  /** Whether the program will show a window of its own. */
  #usesStage() { return !!this.#type.draws && (!this.#isJava || this.#libraries.includes("scratch") || this.#libraries.includes("zeichnen")) && this.#type.draws(this.#sources()); }
  /** Paths the tree shows. */
  #visible() { return [...new Set([...Object.keys(this.files), ...Object.keys(this.#assets), ...this.#data.keys()])].filter(p => !this.#hidden.has(p)); }

  /** Replaces the content of a file, or adds one: a text, or bytes for pictures and other files. */
  setFile(path, content) {
    if (typeof content === "string") {
      this.#editor.setText(path, content);
      delete this.#assets[path];
    } else {
      this.#assets[path] = content;
      this.#urls.delete(path);
      if (path === this.#current) this.#changed();
    }
    if (path !== this.#current) this.#changed();
    this.#files();
  }

  /** Shows a file, at a line if given. */
  showFile(path, line, column, stay = false) {
    if (path === undefined || this.#hidden.has(path) || !this.#exists(path)) return;
    if (line) this.#sourceOf.add(path);
    if (path !== this.#current) this.#tools.get(this.#current)?.tool.hide();
    this.#current = path;
    if (!this.#opened.includes(path)) this.#opened.push(path);
    if (!stay) this.#toCode();
    if (path in this.files && !this.#isPreviewed(path)) {
      this.#editor.show(path);
      if (line) this.#editor.reveal(line, column, true);
    } else {
      const shown = this.#preview(path);
      if (line && isBlocks(path)) shown.then(() => { if (path === this.#current) this.tool?.reveal?.(line); });
    }
    this.#sides();
    this.#files();
  }

  /** Whether a file is shown as it looks, not as text. */
  #isPreviewed(path) { return !(path in this.files) || isBlocks(path) || hasBoth(path) && !this.#sourceOf.has(path); }

  // ---- reading files

  /** The text of a file, or null. */
  async #read(path) {
    if (path in this.files) return this.files[path];
    const from = this.#data.get(path) ?? this.#assets[path];
    if (from === undefined || from instanceof Uint8Array || from instanceof Int8Array) return from ? toText(from) : null;
    const answer = await fetch(from).catch(() => null);
    return answer?.ok ? answer.text() : null;
  }

  /** An address for a file, or null. */
  async #url(path) {
    const from = path in this.files ? new TextEncoder().encode(this.files[path]) : this.#data.get(path) ?? this.#assets[path];
    if (from === undefined) return null;
    if (!(from instanceof Uint8Array || from instanceof Int8Array)) return String(from);
    let url = this.#urls.get(from);
    // an SVG is only shown with its type
    if (!url) this.#urls.set(from, url = URL.createObjectURL(new Blob([from], /\.svg$/i.test(path) ? { type: "image/svg+xml" } : {})));
    return url;
  }
  #forgetUrls() {
    for (const url of this.#urls.values()) URL.revokeObjectURL(url);
    this.#urls.clear();
  }

  /** Text that came with an address becomes a file of the editor. */
  async #adopt(path) {
    const from = this.#assets[path], text = await this.#read(path);
    if (text === null || this.#assets[path] !== from) return false;
    delete this.#assets[path];
    if (this.#original.assets[path] === from) {
      delete this.#original.assets[path];
      this.#original.files[path] = text;
    }
    this.#editor.setText(path, text);
    return true;
  }

  async #preview(path) {
    const box = this.#$("preview"), mine = this.#previewing = {};
    // plain text that came with the page is opened in the editor; what a program wrote is only shown
    if (isText(path) && !isJava(path) && path in this.#assets && !this.#data.has(path) && await this.#adopt(path)) {
      if (mine === this.#previewing && path === this.#current) this.showFile(path, undefined, undefined, true);
      return;
    }
    let problem = null;
    if (isBlocks(path) || this.#isEditable(path) && hasTool(path)) {
      try {
        const tool = await this.#tool(path);
        if (mine !== this.#previewing) return;
        if (tool.element.parentNode !== box) box.replaceChildren(tool.element);
        box.classList.add("editing");
        box.ariaLabel = path;
        box.tabIndex = -1;
        return;
      } catch (e) {
        problem = e;
      }
      console.warn("Codebude: only a preview,", problem);
      if (mine !== this.#previewing) return;
    }
    const parts = await preview(path, {
      text: at => this.#read(at), url: at => this.#url(at), has: at => this.#exists(at) && !this.#hidden.has(at), open: at => this.showFile(at),
    }, this.#text).catch(e => {
      console.error(e);
      return [this.#text.noPreview];
    });
    if (mine !== this.#previewing) return;
    if (problem) {
      const p = document.createElement("p");
      p.textContent = this.#text.onlyPreview;
      parts.unshift(p);
    }
    const kind = kindOf(path);
    if (this.#isEditable(path) && (!hasTool(path) || problem && !/\.png$|\.wav$/i.test(path)) && ["image", "sound"].includes(kind)) {
      const button = document.createElement("button"), row = document.createElement("p");
      button.className = "convert";
      button.textContent = this.#type.hasSprites ? this.#text.turnInto(kind === "image" ? "PNG" : "WAV") : kind === "image" ? this.#text.editAsPng : this.#text.editAsWav;
      button.onclick = () => this.#convert(path, button);
      row.append(button);
      parts.unshift(row);
    }
    box.classList.remove("editing");
    box.replaceChildren(...parts);
    box.ariaLabel = path;
    box.tabIndex = 0;
  }

  // ---- editors for pictures, sounds and maps

  #isEditable(path) { return this.#isPage && !this.hasAttribute("readonly") && !this.#locked.has(path) && !this.#data.has(path); }
  #content(path) { return this.files[path] ?? this.#assets[path]; }

  /** The bytes of a file that is not text. */
  async #bytes(path) {
    const from = this.#content(path);
    if (from instanceof Uint8Array) return from;
    if (path in this.files) return new TextEncoder().encode(from);
    if (from instanceof Blob) return new Uint8Array(await from.arrayBuffer());
    const answer = await fetch(from);
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return new Uint8Array(await answer.arrayBuffer());
  }

  #filesForMaps() {
    return {
      text: at => this.#read(at),
      image: async at => {
        const url = await this.#url(at);
        if (!url) return null;
        const image = new Image();
        image.src = url;
        return image.decode().then(() => image, () => null);
      },
    };
  }

  /** The editor for a file. It stays, with what can be undone, as long as the file is open and nobody else changes it. */
  async #tool(path) {
    if (kindOf(path) === "sprite" && !isCollected(path)) return this.#spriteTool(path);
    if (isBlocks(path)) return this.#blocksTool(path);
    const { openEditor, editorStyle } = await loadTools(), content = this.#content(path), isGerman = this.#text.isGerman, old = this.#tools.get(path), hasScratch = this.#libraries.includes("scratch");
    if (old && old.content === content && old.isGerman === isGerman && old.hasScratch === hasScratch) {
      old.tool.refresh?.();
      return old.tool;
    }
    if (!this.#root.getElementById("editor-style")) {
      const style = document.createElement("style");
      style.id = "editor-style";
      style.textContent = editorStyle;
      this.#root.firstElementChild.after(style);
    }
    const kind = kindOf(path), entry = { content, isGerman, hasScratch }, tool = await openEditor(kind, isText(path) ? content : await this.#bytes(path), {
      hasScratch, centre: this.#type.hasSprites ? { read: () => this.#jaja?.centre?.(path) ?? null, write: at => this.#jaja?.setCentre?.(path, at) } : null, sources: () => this.#sources(), isLocked: at => this.#locked.has(at) || this.hasAttribute("readonly"),
      edit: (at, changes) => {
        this.#editor.edit(at, changes);
        this.#changed();
      },
      project: {
        list: () => this.#visible().filter(p => /\.png$/i.test(p) && !this.#data.has(p)), bytes: at => this.#bytes(at),
        put: files => {
          for (const [at, bytes] of Object.entries(files)) {
            this.#urls.delete(at);
            if (bytes) this.#assets[at] = bytes;
            else delete this.#assets[at];
          }
          this.#changed();
        },
        // the next frame takes the place of this one among the open files
        show: async at => {
          const i = this.#opened.indexOf(path);
          if (at !== path && i >= 0) this.#opened = this.#opened.map((p, j) => j === i ? at : p).filter((p, j, all) => all.indexOf(p) === j);
          this.showFile(at);
          this.#tidyTools();
        },
      },
      palettes: () => this.#visible().filter(p => /\.gpl$/i.test(p)),
      writeText: (at, text) => this.setFile(at, text),
      newPalette: async text => {
        const at = await this.#ask({ label: this.#text.newName, value: this.#freeName(path.replace(/[^/]*$/, "") + "palette.gpl"), ok: "OK", check: n => this.#checkPath(/\.gpl$/i.test(n) ? n : n + ".gpl", []) });
        if (at === null) return null;
        const name = /\.gpl$/i.test(at) ? at : at + ".gpl";
        this.setFile(name, text);
        return name;
      },
      path, isGerman, codePath: path.startsWith(this.#folder) ? path.slice(this.#folder.length) : path,
      files: this.#filesForMaps(),
      pictures: () => this.#visible().filter(p => kindOf(p) === "image"),
      toPixels: () => this.#convert(path, document.createElement("button")),
      onChange: next => {
        if (this.#tools.get(path) !== entry) return;
        entry.content = next;
        if (isText(path)) this.#editor.setText(path, next);
        else if (path in this.files) this.#editor.setText(path, entry.content = toText(next));
        else this.#assets[path] = next;
        this.#changed();
      },
    });
    if (this.#content(path) !== content) {
      tool.destroy();
      return this.#tool(path);
    }
    this.#tools.get(path)?.tool.destroy();
    this.#tools.set(path, Object.assign(entry, { tool }));
    return tool;
  }

  async #blocksTool(path) {
    const type = typeWithEditor(path), [BlocksEditor, { editorStyle }] = await Promise.all([type.editor(), loadTools()]), content = this.#content(path), isGerman = this.#text.isGerman, readOnly = this.hasAttribute("readonly") || this.#locked.has(path), old = this.#tools.get(path);
    if (old && old.content === content && old.isGerman === isGerman && old.readOnly === readOnly) {
      old.tool.refresh();
      return old.tool;
    }
    for (const [id, text] of [["editor-style", editorStyle], ["blocks-style", blocksStyle]]) {
      if (this.#root.getElementById(id)) continue;
      const style = document.createElement("style");
      style.id = id;
      style.textContent = text;
      this.#root.firstElementChild.after(style);
    }
    old?.tool.destroy();
    const entry = { content, isGerman, readOnly };
    entry.tool = new BlocksEditor(content, {
      host: this, isGerman, readOnly, runner: () => this.#type === type ? this.#jaja : null, name: () => this.getAttribute("name") || shortName(path).replace(/\.\w+$/, ""),
      onChange: next => {
        if (this.#tools.get(path) !== entry) return;
        entry.content = next;
        this.#editor.setText(path, next);
        this.#changed();
      },
    });
    this.#tools.set(path, entry);
    return entry.tool;
  }

  /** Editors of files that were closed, renamed or changed elsewhere are not needed any more. */
  /** The editor for sprites comes with the package blockflow: its blocks belong to the engine that also runs them. */
  async #spriteTool(path) {
    this.#findMedia();
    const [{ SpriteEditor }, { editorStyle, askFields }] = await Promise.all([loadBlockflow().then(b => b.editor()), loadTools()]), content = this.#content(path), isGerman = this.#text.isGerman, readOnly = this.hasAttribute("readonly") || this.#locked.has(path), old = this.#tools.get(path);
    if (old && old.content === content && old.isGerman === isGerman && old.readOnly === readOnly) {
      old.tool.refresh();
      return old.tool;
    }
    if (!this.#root.getElementById("editor-style")) {
      const style = document.createElement("style");
      style.id = "editor-style";
      style.textContent = editorStyle;
      this.#root.firstElementChild.after(style);
    }
    old?.tool.destroy();
    const entry = { content, isGerman, readOnly };
    entry.tool = new SpriteEditor(content, {
      host: this, path, isGerman, readOnly, runner: () => this.#jaja?.engine ? this.#jaja : null, newFile: at => this.#newFile(at, "", false), upload: folder => this.#upload(folder), open: at => this.showFile(at), menu: (x, y, entries) => openMenu(this.#root, x, y, entries),
      hasMedia: kind => this.#hasMedia(kind), takeMedia: (kind, folder) => this.#takeMedia(kind, folder),
      ask: question => askFields(entry.tool.element, question),
    });
    this.#tools.set(path, entry);
    return entry.tool;
  }
  /** Files that the runner has changed: what is done with blocks can concern several. */
  #writeFiles(files) {
    for (const [path, text] of Object.entries(files)) {
      if (!(path in this.files)) continue;
      this.#editor.setText(path, text);
      const tool = this.#tools.get(path);
      if (tool) tool.content = text;
    }
    this.#changed();
  }
  #tidyTools() {
    for (const [path, { tool, content }] of this.#tools) {
      if (this.#opened.includes(path) && this.#content(path) === content) continue;
      this.#tools.delete(path);
      tool.flush().finally(() => tool.destroy());
    }
  }
  #closeTools() {
    for (const { tool } of this.#tools.values()) tool.destroy();
    this.#tools.clear();
  }
  /** Resolves when the project has everything that was drawn. */
  async #flush() { await Promise.all([...this.#tools.values()].map(t => t.tool.flush())); }
  /** For tests: the editor that is shown, or null. */
  get tool() { return this.#current !== null && this.#isPreviewed(this.#current) ? this.#tools.get(this.#current)?.tool ?? null : null; }

  /** Copies a picture as PNG or a sound as WAV, which can be edited. */
  async #convert(path, button) {
    const kind = kindOf(path), to = this.#freeName(path.replace(/\.[^.]+$/, kind === "image" ? ".png" : ".wav"));
    button.disabled = true;
    try {
      // a costume with blocks takes the place of the old one: two of the same name would not be told apart
      const isReplaced = !!this.#jaja?.replace && this.#type.hasSprites, density = isReplaced && /\.svg$/i.test(path) ? 2 : 1;
      this.#assets[to] = await (await loadTools()).convert(kind, await this.#bytes(path), await this.#url(path), density);
      if (isReplaced && this.#jaja.replace(path, to, density)) delete this.#assets[path];
      this.#changed();
      this.showFile(to);
    } catch (e) {
      console.warn("Codebude:", e);
      button.textContent = this.#text.noConversion;
    }
  }

  #freeName(path) {
    let free = path;
    for (let i = 2; this.#exists(free); i++) free = path.replace(/(\.[^.]+)$/, `${isJava(path) ? "" : /\.py$/.test(path) ? "_" : "-"}${i}$1`);
    return free;
  }

  /** A program has written or deleted a file. */
  #written(path) {
    const own = this.#folder + path in this.files ? this.#folder + path : path;
    if (own in this.files && !this.#type.isSource(own) && !this.#locked.has(own) && this.#data.has(path)) this.#editor.setText(own, toText(this.#data.get(path)));
    this.#saveSoon();
    clearTimeout(this.#treeTimer);
    this.#treeTimer = setTimeout(() => {
      if (!this.#editor || this.#current === null) return;
      if (!this.#exists(this.#current)) this.showFile(this.#visible()[0], undefined, undefined, true);
      else if (this.#isPreviewed(this.#current)) this.#preview(this.#current);
      this.#files();
    }, 200);
  }
  #treeTimer = 0;

  /** Files as a program names them: from the folder where it is started. */
  #pathsForPrograms() {
    const own = this.#visible().filter(p => !this.#type.isSource(p)).map(p => ({ path: p.startsWith(this.#folder) ? p.slice(this.#folder.length) : p, picture: () => this.#url(p) }));
    const seen = new Set(own.map(f => f.path));
    return [...own, ...(this.#jaja?.resourcesFor(this.#sources()) ?? []).filter(r => !seen.has(r.path) && /\.(png|jpe?g|wav|mp3|ogg|ttf)$/i.test(r.path)).map(r => ({ path: r.path, detail: r.library }))];
  }

  #changed() {
    this.#errors = [];
    this.#editor.showErrors({});
    this.#files();
    this.#schedule(PATIENCE);
    this.#saveSoon();
    if (this.#isPage) this.#sides();
    this.#showDesigner();
    this.dispatchEvent(new CustomEvent("codebude-change", { bubbles: true, composed: true }));
  }

  // ---- keeping changes

  #saveSoon() {
    clearTimeout(this.#saving);
    this.#saving = setTimeout(() => this.#save(), 400);
  }

  /** What is different from the original project, or null; can be given to `open` through a storage. */
  get changes() {
    if (!this.#editor || this.#waiting || this.#current === null) return null;
    const files = this.files;
    // hidden files always come from the page
    for (const p of this.#hidden) if (this.#original.files[p] !== undefined) files[p] = this.#original.files[p];
    return difference(this.#original, { files, assets: this.#assets, written: this.#data, places: [...this.#pinned.classes] });
  }

  /** Keeps the changes at once. */
  async save() {
    await this.#flush();
    this.#saving ||= 1;
    await this.#save();
  }

  #save() {
    const due = this.#saving;
    clearTimeout(this.#saving);
    this.#saving = 0;
    if (!due || !this.#editor || this.#waiting || this.#current === null) return;
    const store = this.storage, warn = e => console.warn("Codebude: the changes could not be saved", e);
    let done = null;
    try { done = Promise.resolve(store?.save(this.changes)).catch(warn); } catch (e) { warn(e); }
    this.#buttons();
    return done;
  }

  // ---- compiling and running

  #schedule(ms) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#check(), ms);
  }

  /** Shows errors while the program is being written. Starting it afterwards needs no more compiling. */
  async #check() {
    if (!this.#jaja || !this.#seen || this.#session && !this.#type.isShown || this.#busy || this.#current === null) return;
    const files = this.#sources();
    let program;
    try { program = await this.#jaja.compile(files); } catch { return; } // starting the program will tell
    const isSame = () => JSON.stringify(this.#sources()) === JSON.stringify(files);
    if (!isSame()) return;
    await this.#showErrors(program, isSame);
    if (this.#type.isLive && this.#session && isSame()) this.#refresh(program);
  }

  /** The compiler's messages in plain words. */
  #tables = null; #explained = new WeakMap();
  async #explain(program) {
    if (!this.#isJava) return program.messages;
    if (!program.messages.some(m => m.error)) return program.messages;
    if (!this.#explained.has(program)) {
      const list = Promise.all([import("./explain.js"), program.messages.some(m => /symbol: +method/.test(m.text) || m.code === "compiler.err.method.does.not.override.superclass") ? this.#reference() : [], this.#jaja?.classes ?? []])
        .then(([{ explainErrors }, reference, classes]) => explainErrors(program.messages, program.files, { german: this.#text.isGerman, names: { method: [...new Set(reference.map(r => r.name))], class: classes.map(c => c.name) } }));
      this.#explained.set(program, list);
    }
    try { return await this.#explained.get(program); } catch (e) {
      console.warn("Codebude: no explanations", e);
      this.#explained.delete(program);
      return program.messages;
    }
  }

  /** Shows the errors. Texts may change while the explanations are loading; `isMine` tells whether they still fit. */
  async #showErrors(program, isMine = () => true) {
    const messages = await this.#explain(program);
    if (!isMine()) return;
    this.#outdated = !program.classes;
    if (program.classes) this.#classes = program.classes.filter(c => !this.#hidden.has(c.file));
    this.#tables = program.diagram ?? null;
    if (this.#panel === "classes") {
      const first = this.#$("diagram").hidden;
      this.#showDiagram();
      if (first) this.#diagram.fit();
    }
    // a panel of the type stays while somebody types
    if (!this.#session && this.#isPage && !this.#isSolo && !this.#isOwn && this.panels.includes("problems") && program.messages.some(m => m.error)) this.panel = "problems";
    const order = Object.keys(this.files);
    this.#errors = messages.filter(m => m.error).sort((a, b) => order.indexOf(a.file) - order.indexOf(b.file) || a.line - b.line || a.column - b.column);
    const T = this.#text, byFile = {};
    for (const m of this.#errors) {
      (byFile[m.file] ??= []).push({
        line: m.line, column: m.column, text: m.title ?? m.text, render: () => this.#problem(m),
        actions: this.hasAttribute("readonly") || this.#locked.has(m.file) ? [] : [...(m.fixes ?? []).map(f => ({
          name: f.label,
          apply: () => {
            this.#editor.replace(m.file, f.from, f.to, f.insert);
            if (m.file !== this.#current) this.#changed();
          },
        })), ...m.imports.map(i => ({
          name: T.addImport(i),
          apply: () => {
            this.#editor.addImport(m.file, i);
            if (m.file !== this.#current) this.#changed();
          },
        }))],
      });
    }
    this.#editor.showErrors(byFile);
    this.#files();
  }

  /** An error as an element: what is wrong, what to do, and javac's own words. */
  #problem(m) {
    const box = document.createElement("div"), add = (name, text) => box.append(Object.assign(document.createElement(name), { textContent: text }));
    box.className = "explained";
    add("b", m.title ?? m.text);
    if (m.about) add("p", m.about);
    if (m.title && m.title !== m.text) add("small", m.text);
    return box;
  }

  /** Shows a page, tables or a document until it is stopped. */
  async #open(program, mine) {
    const T = this.#text, current = this.#current;
    const type = this.#type, session = this.#jaja.open({
      frame: CodebudeIde.webFrame,
      onScreen: (element, size) => mine() && this.#showScreen(element, size),
      onPage: page => { if (mine()) this.#$("frames").textContent = page; },
      onProblem: line => mine() && this.#printLine(line),
      onClear: () => {
        if (!mine()) return;
        if (this.#liveConsole) return this.#liveConsole.clear();
        this.#$("console").replaceChildren();
        this.#printed = 0;
      },
      onKey: key => mine() && this.#pageKey(key),
      onPlace: (file, line) => mine() && this.showFile(file, line, 1),
      onFull: () => mine() && this.#stageFull(),
      onEnd: state => mine() && this.#ended(state),
    });
    this.#screen = session;
    if (type.asks) {
      const canType = this.getAttribute("layout") !== "player";
      this.#liveConsole = new LiveConsole({
        T, root: this.#root, language: type.asks, schema: () => this.#jaja?.schema ?? {}, place: (file, line) => this.#place(file, line), explain: text => this.#jaja?.explain(text), onRun: () => this.run(),
        open: id => session.open(id), names: path => session.names(path), evaluate: canType ? text => session.evaluate(text) : null,
      });
      this.#$("console").append(this.#liveConsole.element);
    }
    const files = await this.#contents();
    if (!mine()) return session.dispose();
    this.#session = session;
    this.#status(T.running);
    session.show(files, this.#jaja.mainOf?.(program.files, current) ?? (type.isStart(current) ? current : program.mains[0]));
    this.#comparison?.start();
    this.#scoreShown();
    this.dispatchEvent(new CustomEvent("codebude-run", { bubbles: true, composed: true }));
  }
  /** All files of the project with their contents: Map of path to text or bytes. */
  async #contents() {
    const all = new Map(Object.entries(this.files));
    for (const [path, from] of Object.entries(this.#assets)) if (!all.has(path)) all.set(path, from instanceof Uint8Array ? from : await this.#bytes(path).catch(() => null) ?? new Uint8Array(0));
    return all;
  }
  async #refresh(program) {
    // half a line of JavaScript is no new page yet
    if (this.#type.isWeb && program.messages.some(m => /\.m?js$/i.test(m.file))) return;
    const session = this.#session, files = await this.#contents();
    if (session !== this.#session || session?.state !== "running") return;
    session.refresh(files);
    this.#scoreShown();
  }

  // ---- comparing with a template

  /** Another template for the project that is open, as `compare` of `open`; null for none. */
  compareWith(template) { this.#compareWith(template); }
  #comparison = null; #template = null; #watching = 0;
  #compareWith(template) {
    this.#template = template;
    this.#comparison = !template ? null : new Comparison({
      words: () => this.#text, pass: template.pass, centered: !this.#type.isShown, hasColours: !this.#type.isSolid, onChange: () => this.#sides(),
      draw: async () => {
        if (!template.picture) return this.#drawn(template.solution);
        const { picture } = template, image = new Image(), url = picture instanceof Uint8Array ? URL.createObjectURL(new Blob([picture])) : String(picture);
        image.crossOrigin = "anonymous";
        image.src = url;
        await image.decode();
        if (url !== picture) URL.revokeObjectURL(url);
        return { canvas: image, width: image.naturalWidth, height: image.naturalHeight };
      },
    });
    this.#$("compare").replaceChildren(...this.#comparison ? [this.#comparison.view] : []);
    this.#showTarget();
  }
  #showTarget() {
    if (this.#comparison && this.#jaja && this.#seen) this.#comparison.ready();
    this.#sides();
  }
  /** What the program draws with these files in place of its own, from a run that nobody sees: { canvas, width, height } or null. */
  async #drawn(changes = {}, like = null) {
    const jaja = this.#jaja, options = { address: CodebudeIde.webFrame, frame: this.#template?.frame, like };
    if (this.#type.isShown) return await jaja.capture?.(new Map([...await this.#contents(), ...Object.entries(changes)]), options) ?? null;
    const files = { ...this.#sources() };
    for (const [path, text] of Object.entries(changes)) if (this.#type.isSource(path)) files[path] = text;
    const program = await jaja.compile(files);
    if (!program.ok || !program.mains.length) return null;
    const others = Object.entries({ ...this.files, ...changes }).filter(([path]) => !this.#type.isSource(path)).map(([path, text]) => [path, new TextEncoder().encode(text)]), host = document.createElement("div"), none = () => { };
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    host.style.cssText = "position: fixed; inset: 0 auto auto 0; opacity: 0; pointer-events: none; z-index: -1";
    document.body.append(host);
    let canvas = null, size = null, session = null;
    try {
      await new Promise((done, fail) => {
        const start = performance.now(), look = this.#stillness(() => session && canvas);
        // some programs never end: then the picture counts when nothing moves any more
        const timer = setInterval(() => { if (look() || performance.now() - start > 20000) end(); }, 300), end = () => {
          clearInterval(timer);
          // the last picture may still be on its way
          requestAnimationFrame(() => setTimeout(done, 50));
        };
        jaja.run(program, {
          tests: false, isSilent: true, folder: this.#folder, assets: { ...this.#assets, ...Object.fromEntries(others) }, files: new WrittenFiles([]), breakpoints: {},
          main: jaja.mainOf?.(files, null) ?? program.mains[0], onOutput: none, onMissing: none, onFullScreen: none, onFrames: none, onPause: none, onResume: none, onLook: none, onObjects: none, onTest: none, onTests: none,
          askLine: answer => setTimeout(() => answer(""), 20), onEnd: end,
          onScreen: (element, its) => {
            canvas = element.querySelector?.("canvas") ?? element;
            size = its;
            host.append(element);
          },
        }).then(s => { session = s; }, fail);
      });
      return canvas && copyOf(canvas, size);
    } finally {
      session?.dispose();
      host.remove();
    }
  }
  /** A function that tells whether the picture of `canvas()` has changed, and is the same since the last time. */
  #stillness(canvas) {
    let last = "", told = "";
    return () => {
      const from = canvas();
      if (!from?.width) return false;
      const small = document.createElement("canvas"), g = small.getContext("2d");
      Object.assign(small, { width: 160, height: 120 });
      g.drawImage(from, 0, 0, 160, 120);
      const now = small.toDataURL(), isStill = now === last && now !== told;
      last = now;
      if (isStill) told = now;
      return isStill;
    };
  }
  #scored(result) {
    if (result) this.dispatchEvent(new CustomEvent("codebude-compare", { bubbles: true, composed: true, detail: result }));
  }
  /** Compares a page, a sketch or a model: it is drawn a second time for that, so that chance and time are the same as in the template. */
  async #scoreShown() {
    const comparison = this.#comparison;
    this.#scored(await comparison?.score(() => this.#drawn({}, comparison.target).catch(() => null)));
  }
  /** Compares what is on the stage. */
  async #scoreStage() {
    const canvas = this.#$("stage").querySelector("canvas");
    this.#scored(await this.#comparison?.score(async () => canvas && copyOf(canvas, this.#size)));
  }
  #size = null;
  /** Compares the program as it is, without showing it: { score, pass, isSolved, parts }; null without a template. */
  async compare() {
    const comparison = this.#comparison;
    if (!comparison || !this.#jaja) return null;
    await comparison.score(() => this.#drawn({}, comparison.target).catch(() => null));
    return comparison.result;
  }
  /** What the program draws, as PNG file: the picture for `compare`; null if it draws nothing. */
  async drawing() {
    const found = this.#jaja && await this.#drawn();
    if (!found) return null;
    const c = document.createElement("canvas");
    Object.assign(c, { width: Math.round(found.width), height: Math.round(found.height) });
    c.getContext("2d").drawImage(found.canvas, 0, 0, c.width, c.height);
    const file = await new Promise(done => c.toBlob(done));
    return new Uint8Array(await file.arrayBuffer());
  }
  #liveConsole = null;
  #printLine(printed) {
    if (this.#liveConsole) return this.#liveConsole.add(printed);
    const { kind, text: plain, file, line } = printed;
    let text = plain;
    const isError = kind === "err", box = this.#$("console");
    if (file && isError) {
      const at = this.#place(file, line), asked = box.querySelector(".asked");
      asked ? asked.before(at) : box.append(at);
      text = " " + text;
    }
    this.#print((kind === "result" ? "< " : "") + text + "\n", isError ? "err" : kind === "out" ? "out" : "note");
    const words = isError && file && this.#jaja?.explain(text);
    if (words) this.#print(words + "\n", "note");
  }
  /** Keys that belong to the IDE, pressed in the page. */
  #pageKey(key) {
    if (key === "F5") this.run();
    else if (key === "Enter") this.#stageFull();
    else if (key === "Escape" && this.dataset.fullStage !== undefined) this.#stageFull(false);
  }

  /** Compiles the program and starts it. */
  run() { return this.#start(false); }
  /** Compiles the program and runs its JUnit tests. */
  test() { return this.#start(true); }

  async #start(tests) {
    if (!this.#jaja || this.#busy || this.#current === null) return;
    this.#clear();
    this.#$("poster").hidden = true;
    const turn = this.#turn, T = this.#text, all = this.#sources(tests), current = this.#current;
    let files = all;
    this.#busy = true;
    if (!this.#isPage) this.#pane = "visual";
    this.#status(T.compiling);
    this.#buttons();
    const mine = () => turn === this.#turn;
    try {
      // a template that is being drawn needs the same machine
      await this.#comparison?.ready();
      await this.#flush();
      if (!mine()) return;
      let program = await this.#jaja.compile(files);
      if (!mine()) return;
      // hidden tests that need something the program does not have fail; the others still run
      const unfit = new Map();
      for (const m of program.messages) if (m.error && tests && this.#isHiddenTest(m.file, all[m.file] ?? "") && !unfit.has(m.file)) unfit.set(m.file, m.text);
      if (unfit.size) {
        files = Object.fromEntries(Object.entries(all).filter(([path]) => !unfit.has(path)));
        program = await this.#jaja.compile(files);
        if (!mine()) return;
      }
      await this.#showErrors(program, mine);
      if (!mine()) return;
      const hasProblems = this.panels.includes("problems");
      if (!hasProblems) for (const m of this.#errors) {
        this.#link(m.file, m.line, m.column);
        this.#print(` ${m.title ?? m.text}\n`, "err");
        if (m.about) this.#print(`${m.about}\n`, "note");
        this.#print("\n");
      }
      if (!program.ok) {
        this.panel = hasProblems ? "problems" : "console";
        return void this.#status(T.errors(this.#errors.length));
      }
      // blocks that are not known do not keep the others from running
      const isTold = !hasProblems && this.#errors.length > 0;
      let report = null;
      if (tests) {
        const suites = this.#findTests(all);
        report = this.#report = new Report(this.#$("report"), suites.flatMap(s => s.tests.map(test => ({ suite: s.name, test, name: s.names[test] ?? test }))), T);
        this.#$("report").hidden = false;
        this.panel = "console";
        for (const s of suites) if (unfit.has(s.file)) for (const test of s.tests) report.result(s.name, test, "error", `${T.testsDoNotFit}\n${unfit.get(s.file)}`);
        if (!program.tests.length) return this.#tested();
        report.next();
      } else if (!this.#isDiagram && !this.#isOwn) {
        // Keep diagrams open while a program runs so its objects can be watched.
        // On a phone the program needs the place; the console opens with the first text.
        const mobileStage = this.#isPage && this.#narrow && (this.#type.isShown || this.#usesStage());
        this.panel = !isTold && (this.#type.isQuiet || mobileStage) ? null : "console";
      }
      if (tests ? !program.tests.length : !program.mains.length) {
        this.#status(T.nothingToRun);
        if (!tests) this.#print(T.noMain + "\n", "err");
        return;
      }
      if (this.#type.isShown) return void await this.#open(program, mine);
      this.#status(T.loadingFiles);
      const texts = Object.entries(this.files).filter(([path]) => !this.#type.isSource(path));
      // the user's version of a text file comes before what an earlier run wrote
      for (const [path] of texts) for (const p of [path, path.startsWith(this.#folder) ? path.slice(this.#folder.length) : path]) if (this.#data.has(p)) this.#data.delete(p);
      const session = await this.#jaja.run(program, {
        tests, folder: this.#folder, assets: { ...this.#assets, ...Object.fromEntries(texts.map(([path, text]) => [path, new TextEncoder().encode(text)])) }, files: this.#data,
        // with several main methods, the one on the screen
        main: this.#jaja.mainOf?.(files, current) ?? findMains(current in files ? { [current]: files[current] } : {})[0] ?? program.mains[0],
        breakpoints: this.#editor.breakpoints,
        onOutput: (text, kind) => {
          if (!mine()) return;
          if (kind === "err") this.#stageFull(false); // or nobody would see it
          report?.print(text, kind) || this.#print(text, kind);
        },
        askLine: answer => mine() && this.#askLine(answer),
        onMissing: names => mine() && this.#print(`${T.missingParts}\n${names.map(n => `  ${n}\n`).join("")}\n`, "err"),
        onScreen: (canvas, size) => mine() && this.#showScreen(canvas, size),
        onFullScreen: on => mine() && this.#stageFull(on),
        onFrames: n => { if (mine() && !this.#session?.paused) this.#$("frames").textContent = T.frames(Math.round(n)); },
        onPause: () => mine() && this.#showPaused(0),
        onResume: step => mine() && this.#resumed(step),
        onLook: () => mine() && this.#session?.paused && this.#showPaused(this.#call),
        onObjects: objects => {
          if (!mine()) return;
          this.#objects = objects;
          if (this.#panel === "objects") this.#showDiagram();
        },
        onTest: ({ suite, test, ok, error }) => {
          if (!mine()) return;
          if (test === null) {
            this.#print(`${suite}, ${T.outsideTests}\n`, "err");
            return this.#printError(error, "  ");
          }
          const assertion = error?.isAssertion ? [""] : /^org\.opentest4j\.\w+(?::\s*|$)/.exec(error?.message ?? "");
          report.result(suite, test, ok ? "passed" : assertion ? "failed" : "error", ok ? null : assertion ? error.message.slice(assertion[0].length) : error.missing ? T.missingPart(error.missing) : error.message,
            ok ? [] : error.stack.filter(s => s.file in this.files && !this.#hidden.has(s.file)).slice(0, 5).map(s => this.#place(s.file, s.line)));
        },
        onTests: () => mine() && this.#tested(),
        onEnd: (state, error) => mine() && this.#ended(state, error),
      });
      if (!mine()) return session.dispose();
      this.#session = session;
      this.#screen = session;
      this.#editorMarks(session.setBreakpoints(this.#editor.breakpoints));
      if (this.#comparison && tests) this.#comparison.mode = "yours";
      if (this.#comparison && !tests) {
        this.#comparison.start();
        const look = this.#stillness(() => mine() && this.#session ? this.#$("stage").querySelector("canvas") : null);
        clearInterval(this.#watching);
        this.#watching = setInterval(() => { if (look()) this.#scoreStage(); }, 600);
      }
      this.#status(T.running);
      this.#readSoon(150);
      this.dispatchEvent(new CustomEvent("codebude-run", { bubbles: true, composed: true }));
    } catch (e) {
      if (!mine()) return;
      console.error(e);
      this.#print(String(e?.message ?? e) + "\n", "err");
      this.#status(T.failed);
    } finally {
      if (mine()) {
        this.#busy = false;
        this.#buttons();
      }
    }
  }

  /** All tests have run. */
  #tested() {
    this.#report.end();
    const tests = this.#report.results, passed = tests.filter(t => t.state === "passed").length;
    this.#status(this.#text.finished);
    this.dispatchEvent(new CustomEvent("codebude-tests", { bubbles: true, composed: true, detail: { passed, failed: tests.length - passed, tests } }));
  }

  /** Breakpoints on lines without a statement move to the next one. */
  #editorMarks(used) {
    for (const path in used) this.#editor.setBreakpoints(path, used[path]);
  }

  /** `lines` maps files to line numbers; files that are not named have none. */
  setBreakpoints(lines) {
    for (const path in this.#sources()) this.#editor.setBreakpoints(path, lines[path] ?? []);
    this.#sendBreakpoints();
  }
  get breakpoints() { return this.#editor.breakpoints; }

  #sendBreakpoints() { this.#session?.setBreakpoints(this.#editor.breakpoints); }

  #ended(state, error) {
    const T = this.#text;
    this.#session = null;
    this.#isLive = false;
    if (this.#watching) {
      clearInterval(this.#watching);
      this.#watching = 0;
      const comparison = this.#comparison; // another project may be open by then
      requestAnimationFrame(() => setTimeout(() => this.#session || this.#busy || comparison !== this.#comparison || this.#scoreStage(), 50));
    }
    this.#$("stage-full").hidden = true;
    this.#stageFull(false);
    clearTimeout(this.#reading);
    this.#$("console").querySelector(".asked")?.remove();
    this.#liveConsole?.end();
    this.#report?.end();
    this.#isStep = false;
    if (this.#panel === "debugger") this.panel = this.#afterSteps;
    if (this.#panel === "objects") this.#showDiagram();
    if (error) {
      this.#printError(error);
      if (this.#isSolo && !this.#type.isShown) this.panel = "console";
    }
    this.#status({ finished: T.finished, stopped: T.stopped, error: T.failed }[state]);
    this.#editor.showPaused(null);
    this.#buttons();
    this.#showDesigner();
    this.dispatchEvent(new CustomEvent("codebude-end", { bubbles: true, composed: true, detail: { state } }));
  }

  /** What the stage shows, or what the program has printed, as the address of a small picture (data:); null if there is nothing. */
  async picture(width = 400) {
    if (this.#type.isShown) return await this.#session?.picture(width) ?? null;
    const stage = this.#$("stage").querySelector("canvas"), lines = (this.#$("console").textContent ?? "").split("\n").slice(0, 11);
    if (!stage?.width && !lines.some(l => l.trim())) return null;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = width;
    c.height = stage?.width ? Math.round(width * stage.height / stage.width) : width * 3 / 4;
    if (stage?.width) g.drawImage(stage, 0, 0, c.width, c.height);
    else {
      g.fillStyle = "#1e1e1e";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#f5f5f5";
      g.font = `${width / 25}px ui-monospace, Consolas, monospace`;
      lines.forEach((l, i) => g.fillText(l.slice(0, 60), width / 25, width / 25 * (2 + i * 1.5)));
    }
    return c.toDataURL("image/jpeg", 0.8);
  }

  /** Stops the program, or a start that is still compiling. */
  stop() {
    if (this.#session) this.#session.stop();
    else if (this.#busy) {
      this.#jaja?.cancel?.();
      this.#turn++;
      this.#busy = false;
      this.#status(this.#text.stopped);
      this.#buttons();
    }
  }

  pause() { this.#session?.pause(); }
  /** Continues; `step`: "over", "into" or "out" for one step. */
  resume(step) { this.#session?.resume(step || null); }

  /** Ends everything of the last run and empties console and stage. */
  #clear() {
    this.#session?.stop();
    this.#session = null;
    this.#isLive = false;
    this.#turn++;
    this.#busy = false;
    clearInterval(this.#watching);
    this.#watching = 0;
    this.#screen?.dispose();
    this.#screen = null;
    this.#emptyStage();
    this.#liveConsole?.end();
    this.#liveConsole = null;
    this.#$("console").replaceChildren();
    this.#root.querySelector('[data-panel="console"]')?.classList.remove("news");
    this.#isStep = false;
    this.#report = null;
    this.#$("report").hidden = true;
    this.#printed = 0;
    this.#objects = null;
    clearTimeout(this.#reading);
    if (this.#panel === "objects") this.#showDiagram();
    this.#editor.showPaused(null);
    this.#buttons();
  }

  #emptyStage() {
    const hint = document.createElement("p");
    hint.className = "empty";
    hint.textContent = this.#text.noStage;
    const idle = this.#isPage && this.#jaja?.idle?.();
    this.#$("stage").replaceChildren(...idle ? [idle] : this.#isPage ? [hint] : []);
    this.#$("stage-full").hidden = true;
    this.#stageFull(false);
  }

  #showScreen(canvas, { width, height }) {
    this.#size = { width, height };
    this.#isLive = true;
    const kept = this.#isDiagram || this.#isOwn ? this.#panel : null;
    if (this.#isPage) this.view = "stage";
    // somebody watches the objects or the memory
    if (this.#isSolo && kept) this.panel = kept;
    if (!this.#type.isShown) canvas.setAttribute("aria-label", this.#text.stage);
    const hint = document.createElement("p");
    hint.className = "soft";
    hint.textContent = this.#text.stageHint;
    const keys = isTouch() && !this.#type.isShown ? keysOf(this.#sources()) : [];
    const leave = document.createElement("button");
    leave.className = "leave";
    leave.innerHTML = icon("leave-full");
    leave.title = leave.ariaLabel = this.#text.leaveFull;
    leave.onclick = () => this.#stageFull(false);
    canvas.style.setProperty("--ratio", width / height);
    this.#$("stage-full").hidden = this.#$("stage-full").disabled = false;
    this.#$("stage").replaceChildren(leave, canvas, ...keys.length ? [keyPad(keys, canvas)] : [], this.#type.isShown ? "" : hint);
    if (isTouch()) hint.textContent = "";
    // the game gets the keyboard, unless the user is somewhere else on the page
    if (!this.#isAuto && (document.activeElement === this || document.activeElement === document.body)) canvas.focus();
  }

  #isStageFull() { return this.#root.fullscreenElement === this.#$("stage") || this.dataset.fullStage !== undefined; }

  /** The stage alone fills the screen, or the window where the browser does not allow more (iPhone, frames). */
  async #stageFull(on = !this.#isStageFull()) {
    const stage = this.#$("stage"), canvas = stage.querySelector(".asm-view, canvas, .web, .sql, .typst, .ev3-view, .openscad, .blockflow-view");
    if (on === this.#isStageFull() || on && (!canvas || !this.#session || this.#session.paused)) return;
    if (!on) {
      delete this.dataset.fullStage;
      if (this.#root.fullscreenElement === stage) await document.exitFullscreen().catch(() => { });
      else this.#stageChanged();
      return;
    }
    if (this.#isPage) this.view = "stage";
    canvas.focus();
    try { await stage.requestFullscreen({ navigationUI: "hide" }); } catch {
      // the program may have ended in the meantime
      if (canvas.isConnected && this.#session && !this.#session.paused) this.dataset.fullStage = "";
      this.#stageChanged();
    }
    if (!this.#session || this.#session.paused) this.#stageFull(false);
  }

  /** Hitboxes, positions and more on the stage, as with F12. */
  #toggleDebug() {
    this.#session?.toggleDebug();
    if (!this.#session?.paused) this.#$("stage").querySelector("canvas")?.focus();
  }

  #stageChanged() {
    const full = this.#isStageFull();
    if (this.#session) this.#session.fullScreen = full;
    if (this.#session && !this.#session.paused) this.#$("stage").querySelector(".openscad, .blockflow-view, canvas, .web, .sql, .typst, .ev3-view")?.focus();
  }

  // ---- debugger

  #showPaused(call) {
    const T = this.#text, stack = this.#session.stack, place = stack[call];
    this.#call = call;
    this.#$("stage-full").disabled = true;
    if (call === 0) {
      this.#stageFull(false);
      this.panel = this.#isOwn ? this.#panel : "debugger";
      this.#status(T.pausedIn(place.name, place.line));
    }
    this.#$("frames").textContent = "";
    if (place.file in this.#editor.files && !this.#hidden.has(place.file)) {
      this.showFile(place.file);
      this.#editor.showPaused({ path: place.file, line: place.line });
    }
    this.#$("stack").replaceChildren(...stack.map((s, i) => {
      const row = document.createElement("tr"), button = document.createElement("button");
      button.textContent = s.name;
      button.ariaCurrent = String(i === call);
      button.onclick = () => this.#showPaused(i);
      row.insertCell().append(button);
      row.insertCell().textContent = `${shortName(s.file)}:${s.line}`;
      return row;
    }));
    const variables = this.#session.variables(call);
    this.#$("variables").replaceChildren(...variables.map(v => {
      const row = document.createElement("tr");
      row.insertCell().textContent = v.name;
      const cell = row.insertCell();
      if (v.set) {
        const input = document.createElement("input");
        input.value = v.text;
        input.ariaLabel = v.name;
        input.onchange = () => {
          v.set(input.value);
          this.#showPaused(this.#call);
        };
        cell.append(input);
      } else cell.textContent = v.text;
      return row;
    }));
    this.#$("no-variables").hidden = variables.length > 0;
    this.#buttons();
  }

  /** On a phone the stage comes back, if there is one. */
  get #afterSteps() { return this.#isSolo && this.views.length ? null : "console"; }
  #resumed(step) {
    this.#$("stage-full").disabled = false;
    this.#isStep = !!step;
    if (!step) this.#readSoon(300);
    this.#editor.showPaused(null);
    this.#buttons();
    if (step) return;
    if (this.#panel === "debugger") this.panel = this.#afterSteps;
    if (this.#isSolo && this.#panel === null) this.#turnTo("visual");
    this.#status(this.#text.running);
    this.#$("stage").querySelector("canvas")?.focus();
  }

  // ---- diagrams

  /** On a full page, what is shown beside the code: "stage" (the running program; before that, a surface for placing figures) or "reference". "classes" and "objects" still work, but open the panel below. */
  get view() { return this.#view; }
  set view(view) {
    if (view === "classes" || view === "objects") { this.panel = view; return; }
    if (!["stage", "reference"].includes(view) || !(this.#editor ? this.#isPage : this.getAttribute("layout") === "page")) return;
    if (this.#editor && !this.views.includes(view)) return;
    this.#wanted = this.#view = view;
    if (!this.#editor) return;
    if (this.#arrangement === "code") this.#arrangement = "both";
    if (this.#isSolo) this.#turnTo("visual");
    this.#showView();
  }

  /** What `view` can be for this program: stage and reference are for Scratch. */
  get views() {
    if (!this.#isPage) return [];
    if (this.#type.isShown) return ["stage"];
    const uses = this.#usesStage(), has = { stage: uses || !!this.#comparison || !!this.#$("stage").querySelector("canvas"), reference: uses && this.#isJava };
    return Object.keys(has).filter(v => has[v]);
  }

  /** The panels that this type has, or those of them that the page names in the attribute `panels`. */
  get #panelList() {
    const named = this.getAttribute("panels")?.split(/[\s,]+/);
    return this.#type.ui.panels.map(p => typeof p === "string" ? { id: p } : p).filter(p => !named || named.includes(p.id));
  }
  /** On a full page, what `panel` can be for this program: problems and console, the diagrams of its classes and objects (SQL: only the tables), and what its type has besides. The debugger comes and goes with pausing. */
  get panels() {
    if (!this.#isPage) return [];
    // Python can do without classes
    const list = this.#panelList.map(p => p.id), isDiagram = id => id === "classes" || id === "objects";
    const hasClasses = this.#isJava || !!this.#type.hasTables || list.some(isDiagram) && (!!this.#classes?.length || Object.values(this.#sources()).some(text => /^class\s/m.test(text)));
    const panels = list.filter(id => !isDiagram(id) || hasClasses);
    // what a program says is never lost
    if (!panels.includes("console") && this.#$("console").childNodes.length) panels.push("console");
    return panels;
  }
  /** The panel, or what there is in its place. */
  #fitting(panel) {
    if (panel === null || panel === "debugger") return panel;
    const panels = this.panels;
    return panels.includes(panel) ? panel : panels.includes("console") ? "console" : panels[0] ?? null;
  }
  /** Whether the open panel is one that only this type has. */
  get #isOwn() { return !!this.#panel && !["problems", "console", "classes", "objects", "debugger"].includes(this.#panel); }
  /** The tabs of the panels that only this type has. */
  #drawPanels() {
    if (!this.#isPage) return;
    for (const b of this.#root.querySelectorAll("#panels .own")) b.remove();
    for (const { id, create } of this.#panelList) if (create) this.#root.querySelector('[data-panel="debugger"]').insertAdjacentHTML("beforebegin", `<button class="own" data-panel="${id}" part="tab">${icon(id)}<span></span></button>`);
  }
  #fillPanels() {
    this.#$("own").replaceChildren(...this.#panelList.filter(p => p.create).map(({ id, create }) => {
      const box = document.createElement("div");
      box.dataset.own = id;
      box.append(create(this.#jaja));
      return box;
    }));
    this.panel = this.#panel;
  }
  /** Which panels there are; without any, the place below is gone. */
  #showPanels() {
    if (!this.#isPage) return;
    if (this.#fitting(this.#panel) !== this.#panel) return void (this.panel = this.#panel);
    const panels = this.panels, isPaused = this.#isStepping, isNeedless = this.#$("bottom").hidden = !panels.length && !isPaused && !this.#isSolo;
    this.#showPane();
    for (const b of this.#root.querySelectorAll("[data-panel]")) {
      if (b.dataset.panel !== "debugger") b.hidden = !panels.includes(b.dataset.panel);
      b.ariaPressed = String(b.dataset.panel === this.#panel);
    }
    this.#$("lower").hidden = isNeedless || this.#panel === null;
    // someone who looks at a panel of the type goes on step by step there
    this.#$("debugger").hidden = this.#panel !== "debugger" && !(this.#isOwn && isPaused);
    this.#$("debugger").classList.toggle("steps-only", this.#isOwn);
  }

  /** On a full page: "code", "visual" (the stage and the reference) or "both". */
  get arrangement() { return this.#isSolo && this.#isPage ? this.#pane : this.#arrangement; }
  /** What `arrangement` can be: on a phone there is no room for both. */
  get arrangements() { return !this.#isPage ? [] : !this.views.length ? ["code"] : this.#isSolo ? ["code", "visual"] : ["code", "both", "visual"]; }
  set arrangement(value) {
    if (!["code", "both", "visual"].includes(value)) return;
    if (this.#editor && this.#isSolo && this.#isPage) {
      if (value !== "both") this.#turnTo(value);
      return;
    }
    this.#arrangement = value;
    if (this.#editor) this.#showView();
  }

  get #narrow() { return this.#measure() !== null; }
  /**
   * What fits into the element: null: everything; "solo": one part at a time, chosen with buttons; "wide": a phone on its side, with code and stage beside each other;
   * "tall": code above the stage, on a full page that is narrow and high.
   */
  #measure() {
    const width = this.clientWidth || innerWidth, height = this.clientHeight || innerHeight;
    if (this.getAttribute("layout") === "player") return null;
    if (this.#isPage && height <= 480 && width >= 560 && width <= 1000) return "wide";
    return width > 760 ? null : this.#isPage && height >= 900 ? "tall" : "solo";
  }
  #form = null;
  /** The part that is seen when there is room for one: "code", or "visual": the stage, beside other content the output. A panel comes before both. */
  #pane = "code";
  get #isSolo() { return this.#form === "solo"; }
  #fit() {
    const form = this.#measure(), ide = this.#$("ide");
    if (form === this.#form && ide.dataset.form) return;
    const isFirst = !ide.dataset.form, wasSolo = this.#isSolo;
    this.#form = form;
    ide.dataset.form = form ?? "full";
    // the output is not always seen; how it goes is
    if (!this.#isPage && this.#root.getElementById("switch")) form === "solo" ? this.#$("switch").append(this.#$("status")) : this.#$("frames").before(this.#$("status"));
    // less room: what runs stays in sight; without a program a panel does not cover the code, and it comes back later
    if (!isFirst && this.#isSolo && !wasSolo) {
      if (this.#session && this.#screen) this.#pane = "visual";
      this.#folded = this.#session || !this.#isPage ? null : this.#panel;
      if (this.#folded) this.panel = null;
    } else if (wasSolo && !this.#isSolo && this.#folded) {
      if (this.#isPage && this.#panel === null) this.panel = this.#folded;
      this.#folded = null;
    }
    this.#sides();
    this.#showPanels();
  }
  #folded = null;
  /** Whether somebody goes through the program step by step: then the code and the debugger share the place. */
  get #isStepping() { return !!this.#session?.paused || this.#isStep && !!this.#session; }
  #isStep = false;
  #showPane() {
    const visual = this.#root.querySelector('[data-pane="visual"]'), isSplit = this.#isStepping && (!this.#isPage || this.#panel === "debugger" || this.#isOwn), hasPanel = this.#isPage && this.#panel !== null;
    if (!visual) return;
    visual.hidden = this.#isPage && !this.views.length;
    const pane = this.#$("ide").dataset.pane = isSplit ? "split" : hasPanel ? "panel" : visual.hidden ? "code" : this.#pane;
    for (const b of this.#root.querySelectorAll("button[data-pane]")) b.ariaPressed = String(b.dataset.pane === pane || pane === "split" && !this.#isPage);
  }
  /** Shows the code or the stage, in place of anything else if there is room for one part only. */
  #turnTo(pane) {
    this.#pane = pane;
    if (this.#isPage && this.#panel !== null) this.panel = null;
    this.#sides();
  }
  /** The code has to be seen. */
  #toCode() {
    if (!this.#isSolo) { if (this.#arrangement === "visual") this.arrangement = "both"; }
    else if (!this.#isStepping) this.#turnTo("code");
  }
  #showFiles = null;
  /** Whether there is a file tree: not with `file-tree="none"`, and for some types only from the second file on. */
  get canShowFiles() { return this.getAttribute("file-tree") !== "none" && !(this.#isPage && this.#type.ui.files === "several" && this.#visible().length < 2); }
  /** On a full page: whether the files are shown beside the editor. */
  get showFiles() { return this.#showFiles ?? true; }
  set showFiles(value) {
    this.#showFiles = !!value;
    if (!this.#editor || !this.#isPage) return;
    this.#sides();
    this.#files();
  }

  /** On a full page, the panel below: "problems", "console", "classes" (the class diagram), "objects" (the running program's objects), "debugger" (while paused), or null when it is folded. */
  get panel() { return this.#panel; }
  set panel(panel) {
    this.#panel = panel;
    if (!this.#isPage) return;
    // what this project does not have
    if (this.#editor) this.#panel = panel = this.#fitting(panel);
    this.#$("bottom").classList.toggle("folded", panel === null);
    this.#$("fold").ariaExpanded = String(panel !== null);
    this.#$("lower").hidden = panel === null;
    this.#showPanels();
    const shown = { problems: "problems", console: "results", classes: "diagrams", objects: "diagrams", debugger: "debugger" }[panel] ?? (panel && "own");
    for (const e of this.#$("own").children) e.hidden = e.dataset.own !== panel;
    for (const id of ["problems", "results", "diagrams", "own"]) this.#$(id).hidden = id !== shown;
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.ariaPressed = String(b.dataset.panel === panel);
    if (panel === "console") this.#root.querySelector('[data-panel="console"]').classList.remove("news");
    if (panel === "console") this.#$("console").scrollTop = this.#$("console").scrollHeight;
    if (panel === "classes" || panel === "objects") {
      for (const kind of ["classes", "objects"]) for (const e of this.#root.querySelectorAll("#options ." + kind)) e.hidden = panel !== kind || !!this.#type.hasTables;
      this.#showDiagram();
      this.#diagram?.fit();
      this.#readObjects();
    }
  }

  /** Which parts are visible. */
  #sides() {
    const isPreview = this.#current !== null && this.#isPreviewed(this.#current), isAlone = this.#isPage && !this.views.length, arrangement = isAlone ? "code" : !this.#isSolo ? this.#arrangement : this.#isStepping ? "code" : this.#pane, beside = arrangement !== "code";
    this.#showPane();
    this.#$("editor").hidden = isPreview;
    this.#$("preview").hidden = !isPreview;
    this.#$("side").hidden = !this.#treeIsOpen();
    this.#$("show-tree").hidden = !this.canShowFiles;
    const comparison = this.#comparison, isBehind = !!comparison && comparison.mode !== "yours";
    this.#$("compare").hidden = !isBehind || this.#isPage && this.#view !== "stage";
    this.#$("output-title").hidden = !!comparison;
    for (const b of this.#root.querySelectorAll("[data-compare]")) {
      b.hidden = !comparison;
      b.disabled = !comparison?.has(b.dataset.compare);
      b.ariaPressed = String(comparison?.mode === b.dataset.compare && (!this.#isPage || this.#view === "stage"));
    }
    // how close it is takes the place of the status, unless that says more
    const isBusy = !this.#jaja || this.#busy || !!this.#session && !this.#type.isLive && !comparison?.result || this.#errors.length > 0;
    this.#$("score").hidden = !comparison || !this.#isPage && isBusy;
    if (!this.#isPage) this.#$("status").hidden = !!comparison && !isBusy;
    comparison?.label(this.#$("score"));
    this.#$("stage-full").classList.toggle("unneeded", isBehind);
    this.#$("stage").classList.toggle("behind", isBehind);
    if (!this.#isPage) return;
    const views = this.views, view = views.includes(this.#wanted) ? this.#wanted : views[0];
    for (const b of this.#root.querySelectorAll("[data-view]")) b.hidden = !views.includes(b.dataset.view);
    this.#showPanels();
    // a website is only its page: the little browser around it has what the bar would have
    if (this.#isPage) this.#$("visual").firstElementChild.hidden = !!this.#type.hasBrowser && !comparison;
    this.#$("arrangement").hidden = isAlone;
    if (view && view !== this.#view) {
      // the program uses Scratch now, or no longer; what the user had chosen comes back with it
      this.#view = view;
      return this.#showView();
    }
    for (const b of this.#root.querySelectorAll("[data-view]")) b.ariaPressed = String(b.dataset.view === this.#view && !(this.#view === "stage" && isBehind));
    this.#$("project").hidden = arrangement === "visual";
    this.#$("visual").hidden = !beside;
    this.#$("splitter").hidden = arrangement !== "both";
    this.#$("panes").dataset.show = arrangement;
    const isDesigned = this.#isDesigned;
    this.#$("stage").hidden = this.#view !== "stage" || isDesigned;
    this.#$("frames").hidden = isDesigned;
    this.#$("reference").hidden = this.#view !== "reference";
    this.#$("designer").hidden = !isDesigned || isBehind;
    const code = this.#current !== null && isJava(this.#current) ? this.files[this.#current] ?? "" : "", hasBlocks = this.#blocks.length > 0 && !!code && arrangement !== "visual" && this.#usesStage() && !this.#locked.has(this.#current) && !this.hasAttribute("readonly");
    this.#$("palette").hidden = !hasBlocks;
    if (hasBlocks) this.#palette.show(this.#blocks, this.#text, /\bextends\s+\w*Stage\b/.test(code) ? "Stage" : /\bextends\s+\w*Sprite\b/.test(code) ? "Sprite" : null);
  }

  /** In the compact layout the tree is there when the user has opened it; it holds the actions for the files. */
  #treeIsOpen() { return this.canShowFiles && !!(this.#isPage ? this.#showFiles : this.#showTree); }

  #showView() {
    this.#sides();
    if (!this.#isPage) return;
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.ariaPressed = String(b.dataset.show === this.#arrangement);
    this.#showReference();
    this.#showDesigner();
  }

  // ---- the stage designer

  #designer = null; #pictures = null;
  /** The program shows its window: from its start until it ends. */
  #isLive = false;
  /** Whether the stage is there for placing figures. */
  get #isDesigned() { return this.#isPage && this.#view === "stage" && !this.#isLive && this.#hasStage(); }
  #hasStage() { return this.#libraries.includes("scratch") && Object.values(this.#sources()).some(text => /\bextends\s+Stage\b/.test(text)); }
  async #designerParts() {
    const parts = await import("./designer.js");
    if (!this.#root.getElementById("designer-style")) {
      const { editorStyle } = await loadTools();
      for (const [id, text] of [["editor-style", editorStyle], ["designer-style", parts.designerStyle]]) {
        if (this.#root.getElementById(id)) continue;
        const style = document.createElement("style");
        style.id = id;
        style.textContent = text;
        this.#root.firstElementChild.after(style);
      }
    }
    if (this.#pictures?.jaja !== this.#jaja) {
      const jaja = this.#jaja, urls = new Map(), url = path => {
        if (!urls.has(path)) urls.set(path, jaja.resource(path).then(bytes => bytes && URL.createObjectURL(new Blob([bytes]))));
        return urls.get(path);
      };
      this.#pictures = { jaja, all: new parts.Pictures({ url: path => this.#url(this.#folder + path) }, { url, catalog: async () => JSON.parse(toText(await jaja.resource("catalogs/assets.json") ?? new TextEncoder().encode("null"))) }) };
    }
    return { ...parts, pictures: this.#pictures.all };
  }
  /** Paths as programs write them. */
  #ownFiles(kind) { return this.#visible().filter(p => kindOf(p) === kind).map(p => p.startsWith(this.#folder) ? p.slice(this.#folder.length) : p); }

  #drawing = false; #again = false;
  async #showDesigner() {
    if (!this.#jaja || !this.#isDesigned) return;
    // once it is there, it follows the code without a pause
    if (this.#designer?.jaja === this.#jaja && this.#designer.isGerman === this.#text.isGerman) return this.#readDesign();
    if (this.#drawing) {
      this.#again = true;
      return;
    }
    this.#drawing = true;
    try {
      const { Designer, pictures } = await this.#designerParts(), isGerman = this.#text.isGerman;
      if (this.#designer?.isGerman !== isGerman || this.#designer.pictures !== pictures) {
        this.#designer?.tool.destroy();
        this.#designer = { isGerman, pictures, jaja: this.#pictures.jaja, tool: new Designer({
          isGerman, pictures, files: () => this.#sources(), ownPictures: () => this.#ownFiles("image"), ownSounds: () => this.#ownFiles("sound"), urlOf: at => this.#url(this.#folder + at),
          openFile: at => this.showFile(this.#folder + at), renameAt: (path, at) => this.#renameSymbol(at, path),
          removeFile: path => {
            this.#editor.remove(path);
            if (path === this.#current) this.showFile(this.#visible().find(isJava));
            this.#changed();
          },
          mapPicture: async (at, layers) => {
            const path = this.#folder + at, text = await this.#read(path);
            return text ? (await loadTools()).drawMap(path, text, this.#filesForMaps(), layers) : null;
          },
          edit: (path, changes) => {
            this.#editor.edit(path, changes);
            if (path !== this.#current) this.#changed();
          },
          create: (path, text) => this.setFile(path, text),
          undo: path => this.#stepBack(path, "undo"), redo: path => this.#stepBack(path, "redo"),
          open: (path, at) => {
            const before = this.files[path].slice(0, at);
            this.showFile(path, before.split("\n").length, at - before.lastIndexOf("\n"));
          },
          isLocked: path => this.#locked.has(path) || this.hasAttribute("readonly"),
        }) };
        this.#$("designer").replaceChildren(this.#designer.tool.element);
      }
      this.#readDesign();
    } finally { this.#drawing = false; }
    if (this.#again) {
      this.#again = false;
      this.#showDesigner();
    }
  }
  #readDesign() {
    const now = this.#current && /\bclass\s+(\w+)\s+extends\s+Stage\b/.exec(this.#sources()[this.#current] ?? "")?.[1], isNew = this.#designer.shown !== this.#current;
    this.#designer.shown = this.#current;
    this.#designer.tool.show(now && isNew ? now : undefined);
  }
  #stepBack(path, name) {
    this.#editor.step(path, name);
    if (path !== this.#current) this.#changed();
  }
  /** The stage designer, for tests and the page around it; null until it is shown. */
  get designer() { return this.#designer?.tool ?? null; }

  /** Asks for a picture or a sound and writes its path where the cursor is. */
  async #insertAsset(kind) {
    if (this.#current === null || !isJava(this.#current) || this.#locked.has(this.#current) || this.hasAttribute("readonly")) return;
    const path = this.#current, { choose, textFor, pictures } = await this.#designerParts();
    const found = await choose(this.#$("ide"), { kind, isGerman: this.#text.isGerman, pictures, own: this.#ownFiles(kind === "sound" ? "sound" : "image"), urlOf: at => this.#url(this.#folder + at) });
    if (found && path === this.#current) this.#editor.insertText(textFor(found.path));
  }

  // ---- help with the code

  #entries = null; #manual = null;
  /** The reference of the libraries; empty if there is none. */
  async #reference() {
    const jaja = this.#jaja;
    if (!jaja) return [];
    if (this.#entries?.jaja !== jaja) this.#entries = { jaja, list: jaja.reference().catch(() => []) };
    return this.#usesStage() || this.#view === "reference" ? this.#entries.list : [];
  }
  #ownClasses() { return [...new Set(Object.entries(this.#sources()).flatMap(([, text]) => [...text.matchAll(/^\s*(?:(?:public|abstract|final|sealed)\s+)*(?:class|interface|enum|record)\s+(\w+)/gm)].map(m => m[1])))].map(name => ({ name, path: null })); }

  /** Adds the import of a class, unless the file already knows it. */
  #import(path) {
    const text = this.files[this.#current], pkg = path.slice(0, path.lastIndexOf("."));
    if (!new RegExp(`^\\s*import\\s+${pkg.replaceAll(".", "\\.")}\\.\\*\\s*;`, "m").test(text)) this.#editor.addImport(this.#current, `import ${path};`);
  }

  async #hover(position) {
    const found = await this.#jaja?.describe(this.#sources(), this.#current, position).catch(() => null);
    if (found && !this.#isJava) return found.text || found.description ? { from: found.from, to: found.from + found.name.length, dom: plainCard(found.description || found.name, found.text) } : null;
    return found && { from: found.from, to: found.from + found.name.length, dom: card(found, describe(found, await this.#reference(), this.#text.isGerman)) };
  }

  /** Goes where the name at this position is declared; for a library, to its description. */
  async #follow(position) {
    const found = await this.#jaja?.describe(this.#sources(), this.#current, position).catch(() => null);
    if (!found) return;
    if (found.file in this.files && !this.#hidden.has(found.file)) return this.showFile(found.file, found.line, found.column);
    if (!this.#isJava) return;
    const help = describe(found, await this.#reference(), this.#text.isGerman);
    if (help && this.#isPage && help.url) this.showReference(`${found.owner.split(".").at(-1)} ${found.name}`);
  }

  /** Gives the class, method or variable at this position another name, wherever it is used. */
  async #renameSymbol(position = this.#editor.position, file = this.#current) {
    const T = this.#text, jaja = this.#jaja, files = this.#sources(true), no = question => this.#ask({ question, ok: "OK", only: true });
    if (!jaja || !this.#type.names || !this.#type.isSource(file ?? "") || this.hasAttribute("readonly")) return;
    const found = await jaja.usages(files, file, position).catch(() => null);
    if (!found || found.problem) return no(found?.problem === "library" ? T.renameLibrary : found ? T.renameErrors : T.renameNothing);
    const places = Object.entries(found.places);
    if (places.some(([p]) => this.#locked.has(p) || this.#hidden.has(p))) return no(T.renameLocked);
    const name = await this.#ask({ question: T.renameWhere[found.kind](found.name, places.reduce((n, [, at]) => n + at.length, 0)), label: T.newName, value: found.name, ok: T.rename, check: n => this.#type.isName(n) ? null : T.noJavaName });
    if (name === null || name === found.name) return;
    const now = this.#sources(true);
    if (places.some(([p]) => now[p] !== files[p])) return;
    if (found.kind === "class" && !this.#may("rename")) return no(T.renameLocked);
    // the file of a class has its name
    const [from, to] = found.kind === "class" ? [places.map(([p]) => p).find(p => p.slice(p.lastIndexOf("/") + 1) === found.name + ".java" && new RegExp(`\\b(class|interface|enum|record)\\s+${found.name}\\b`).test(files[p]))].flatMap(p => p ? [p, p.slice(0, p.lastIndexOf("/") + 1) + name + ".java"] : []) : [];
    if (to && this.#exists(to)) return no(T.nameTaken);
    const changes = new Map(places.map(([p, at]) => [p, at.map(from => ({ from, to: from + found.name.length, insert: name }))])), next = {}, step = name.length - found.name.length;
    for (const [p, text] of Object.entries(files)) next[p === from ? to : p] = (changes.get(p) ?? []).toReversed().reduce((t, c) => t.slice(0, c.from) + c.insert + t.slice(c.to), text);
    // the new name must not mean something else somewhere: the same places have to belong together afterwards
    const [first, [at]] = places[0], again = await jaja.usages(next, first === from ? to : first, at).catch(() => null);
    const shape = list => JSON.stringify(list.map(([p, at]) => [p, at]).sort());
    if (!again?.places || shape(Object.entries(again.places)) !== shape(places.map(([p, all]) => [p === from ? to : p, all.map((x, i) => x + i * step)]))) return no(T.renameTaken(name));
    for (const [p, list] of changes) this.#editor.edit(p, list);
    if (to) this.#renameFiles(new Map([[from, to]]));
    else this.#changed();
  }

  // ---- the menus at a right click
  #hints() { return this.#text.isGerman ? { ctrl: "Strg", del: "Entf" } : { ctrl: "Ctrl", del: "Del" }; }
  /** Where the class that a file is named after is declared in it, or -1. */
  #ownClass(path) {
    const found = isJava(path) && new RegExp(`\\b(?:class|interface|enum|record)\\s+(?=${shortName(path).slice(0, -5).replaceAll("$", "\\$")}\\b)`).exec(this.files[path] ?? "");
    return found ? found.index + found[0].length : -1;
  }
  /** `path`: a file, a folder with "/" at the end, or "" below the files. */
  #treeMenu(path, x, y) {
    const T = this.#text, may = (...a) => this.#may(...a), isFolder = path.endsWith("/") || !path, folder = isFolder ? path : folderOf(path), inside = isFolder ? this.#visible().filter(p => p.startsWith(path)) : [path];
    const isSprite = this.#isSprite(this.#whole(path)), isFixed = inside.some(p => this.#locked.has(p)) || this.#isStage(path), isWritten = inside.some(p => this.#data.has(p)), at = this.#ownClass(path);
    const add = [{ text: T.menu.newFile, action: () => this.#newFile("", folder), disabled: !may("create") }, { text: T.menu.upload, action: () => this.#upload(folder), disabled: !may("upload") }];
    const lastJava = !isFolder && this.#type.isStart(path) && this.#visible().filter(p => this.#type.isStart(p)).length < 2;
    openMenu(this.#root, x, y, !path ? add : [
      ...isFolder ? [] : [{ text: T.menu.open, action: () => this.showFile(path) }, null],
      ...at >= 0 ? [{ text: T.menu.renameClass, action: () => this.#renameSymbol(at, path), disabled: isFixed || !may("rename") }] : [],
      { text: isSprite ? T.menu.renameSprite : isFolder ? T.menu.renameFolder : T.menu.renameFile, action: () => this.#rename(path), disabled: isFixed || isWritten || !may("rename") },
      ...isFolder && !isSprite ? [] : [{ text: T.menu.duplicate, action: () => this.#duplicate(path), disabled: !may("create") || this.#isStage(path) }],
      { text: T.menu.remove, action: () => this.#remove(path), disabled: isFixed || lastJava || !may("delete") }, null,
      ...isFolder ? [] : [{ text: T.menu.save, action: () => this.#saveFile(path) }],
      { text: T.menu.copyPath, action: () => this.#copy(isFolder ? path.slice(0, -1) : path) }, null, ...add,
    ]);
  }
  #tabMenu(path, x, y) {
    const T = this.#text, at = this.#ownClass(path), isFixed = !this.#may("rename") || this.#locked.has(path) || this.#isStage(path);
    const close = keep => {
      this.#opened = this.#opened.filter(keep);
      if (this.#opened.includes(this.#current)) this.#files();
      else this.showFile(this.#opened.at(-1));
    };
    openMenu(this.#root, x, y, [
      { text: T.close, action: () => close(p => p !== path), disabled: this.#opened.length < 2 }, { text: T.menu.closeOthers, action: () => close(p => p === path), disabled: this.#opened.length < 2 }, null,
      // in the compact layout a tab is only closed; renaming is in the tree
      ...this.#isPage ? [...at >= 0 ? [{ text: T.menu.renameClass, action: () => this.#renameSymbol(at, path), disabled: isFixed }] : [], { text: this.#whole(path) !== path ? T.menu.renameSprite : T.menu.renameFile, action: () => this.#rename(path), disabled: isFixed || this.#data.has(path) }] : [],
      { text: T.menu.copyPath, action: () => this.#copy(path) },
    ]);
  }
  #codeMenu(x, y) {
    const T = this.#text, { ctrl } = this.#hints(), file = this.#current, position = this.#editor.at(x, y);
    if (file === null || position === null) return false;
    const { name, from, selected, line } = this.#editor.choose(position), isFixed = this.hasAttribute("readonly") || this.#locked.has(file), copy = () => this.#copy(selected);
    const isName = !!this.#type.names && this.#type.isSource(file) && this.#type.isName(name);
    const depth = this.#editor.historyDepth;
    openMenu(this.#root, x, y, [
      ...isName ? [
        { text: T.menu.definition(name), hint: `${ctrl}+${T.menu.click}`, action: () => this.#follow(from) },
        { text: T.menu.usages(name), action: () => this.#showUsages(from, x, y) },
        { text: T.menu.renameName(name), hint: "F2", action: () => this.#renameSymbol(from), disabled: isFixed }, null,
      ] : [],
      { text: T.menu.undo, hint: ctrl + "+Z", disabled: isFixed || depth.undo === 0, action: () => this.#editor.command("undo") },
      { text: T.menu.redo, hint: ctrl + "+Y", disabled: isFixed || depth.redo === 0, action: () => this.#editor.command("redo") }, null,
      { text: T.menu.cut, hint: ctrl + "+X", disabled: isFixed || !selected, action: async () => { if (await copy()) this.#editor.type(""); } },
      { text: T.menu.copy, hint: ctrl + "+C", disabled: !selected, action: copy },
      { text: T.menu.paste, hint: ctrl + "+V", disabled: isFixed, action: () => this.#paste() },
      { text: T.menu.selectAll, hint: ctrl + "+A", action: () => this.#editor.selectAll() },
      ...this.#canComment ? [null, { text: T.commentHere, action: () => this.#editor.comment(line) }] : [],
      ...this.#type.hasPause && this.#type.isSource(file) ? [null, { text: T.menu.breakpoint, hint: "F9", action: () => this.#editor.toggleBreakpoint(line) }] : [],
    ]);
    return true;
  }

  // ---- quick open, go to line, search across files

  /** All visible files as quick-open entries; open tabs come first. */
  #showQuickOpen() {
    if (this.#current === null) return;
    this.#quickOpen.show(this.#visible(), this.#opened);
  }

  /** The go-to-line dialog for the current file. */
  #showGotoLine() {
    if (this.#current === null || !(this.#current in this.files)) return;
    this.#gotoLine.show(this.#editor.lineCount);
  }

  /** The project-wide search dialog, seeded with the current selection. */
  #showSearchFiles() {
    const selected = this.#editor.selectedText();
    this.#searchPanel.show(selected && !selected.includes("\n") ? selected : "");
  }

  /** Every visible text file loaded in the editor, with its current text, for searching. */
  #searchableFiles() {
    return Object.entries(this.files)
      .filter(([path]) => !this.#hidden.has(path) && isText(path))
      .map(([path, text]) => ({ path, text }));
  }

  /** Replaces every match of `query` with `replacement`, in all visible text files. */
  #replaceAll(query, replacement) {
    if (this.hasAttribute("readonly")) return;
    const changes = collectReplacements(this.#searchableFiles(), query, replacement);
    for (const [path, edits] of changes) {
      if (this.#locked.has(path)) continue;
      this.#editor.edit(path, edits);
    }
    if (changes.size > 0) this.#changed();
  }
  /** Where a name is used, as a menu that leads there. */
  async #showUsages(position, x, y) {
    const T = this.#text, file = this.#current, files = this.#sources(true), found = await this.#jaja?.usages(files, file, position).catch(() => null);
    const all = Object.entries(found?.places ?? {}).filter(([p]) => !this.#hidden.has(p)).flatMap(([p, list]) => list.map(at => [p, at]));
    if (!all.length) return void this.#ask({ question: found && found.problem !== "library" ? T.renameErrors : T.menu.noUsages, ok: "OK", only: true });
    openMenu(this.#root, x, y, all.map(([p, at]) => {
      const start = files[p].lastIndexOf("\n", at - 1) + 1, line = files[p].slice(0, at).split("\n").length, code = files[p].slice(start).split("\n", 1)[0].trim();
      return { text: code.length > 60 ? code.slice(0, 59) + "…" : code, hint: `${shortName(p)}:${line}`, action: () => this.showFile(p, line, at - start + 1) };
    }));
  }
  async #copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      this.#ask({ question: this.#text.menu.noClipboard, ok: "OK", only: true });
      return false;
    }
  }
  async #paste() {
    let text;
    // the browser may ask first, or not allow it at all
    try { text = await navigator.clipboard.readText(); } catch { return void this.#ask({ question: this.#text.menu.noClipboard, ok: "OK", only: true }); }
    this.#editor.type(text.replaceAll("\r\n", "\n"));
  }
  /** A copy beside the file; a class in it gets the new name, too. */
  async #duplicate(path) {
    if (!this.#may("create")) return;
    path = this.#whole(path);
    if (path.endsWith("/")) {
      // a sprite with its costumes and sounds
      let to = path;
      for (let i = 2; this.#visible().some(p => p.startsWith(to)); i++) to = `${path.slice(0, -1)} ${i}/`;
      for (const [p, bytes] of (await this.readFiles()).filter(([p]) => p.startsWith(path))) {
        const next = to + p.slice(path.length);
        if (p in this.files) this.#editor.add(next, this.files[p]);
        else this.#assets[next] = bytes;
      }
      this.#changed();
      return this.showFile(to.slice(0, -1) + this.#type.ending);
    }
    const to = this.#freeName(path);
    if (path in this.files) {
      const [old, name] = [path, to].map(p => shortName(p).slice(0, -5)), text = this.files[path];
      this.#editor.add(to, this.#ownClass(path) < 0 ? text : text.replace(new RegExp(`(?<![\\p{L}\\p{N}_$])${old.replaceAll("$", "\\$")}(?![\\p{L}\\p{N}_$])`, "gu"), () => name));
    } else this.#assets[to] = (await this.readFiles()).find(([p]) => p === path)?.[1] ?? new Uint8Array(0);
    this.#changed();
    this.showFile(to);
  }
  async #saveFile(path) {
    const found = (await this.readFiles()).find(([p]) => p === path);
    if (found) saveAs(new Blob([found[1]]), shortName(path));
  }
  #uploadTo = null;
  #upload(folder) {
    this.#uploadTo = folder;
    this.#$("chooser").click();
  }

  /** Full page only: opens the reference of the libraries, with this search. */
  showReference(wanted = "") {
    this.view = "reference";
    this.#showReference(wanted);
  }
  async #showReference(wanted = null) {
    if (this.#view === "reference") this.#manual?.show(await this.#reference(), this.#text, wanted);
  }
  #codeFor(entry) {
    const args = `(${entry.params.map(p => p.name).join(", ")})`;
    if (entry.type === null) return `new ${entry.name}${args}`;
    const on = entry.static || !["Sprite", "Stage"].includes(entry.class) ? entry.static ? entry.class : entry.class[0].toLowerCase() + entry.class.slice(1) : "this";
    return `${on}.${entry.name}${args}${entry.type === "void" ? ";" : ""}`;
  }

  #insertBlock(code, at) {
    const static_ = /^(Clock|Operators|Random)\.|\b(KeyCode|Color|Vector2|Layer|RotationStyle)\b/.test(code);
    this.#editor.insertBlock(code, at);
    if (static_) this.#editor.addImport(this.#current, "import org.openpatch.scratch.*;");
  }

  get #isDiagram() { return this.#panel === "classes" || this.#panel === "objects"; }
  #showDiagram() {
    if (!this.#isPage || !this.#isDiagram || !this.#diagram) return;
    const T = this.#text, isObjects = this.#panel === "objects", on = id => this.#$(id).checked;
    const { boxes, links } = isObjects ? objectDiagram(this.#objects ?? { objects: [] })
      : this.#type.hasTables ? this.#tables ?? { boxes: [], links: [] } : classDiagram(this.#classes ?? [], { attributes: on("attributes"), methods: on("methods"), library: on("library") });
    if (isObjects && this.#session) {
      const alive = new Set(boxes.map(b => b.id));
      for (const id of this.#pinned.objects.keys()) if (!alive.has(id)) this.#pinned.objects.delete(id);
    }
    this.#diagram.pinned = this.#pinned[this.#panel];
    this.#diagram.show(boxes, links, { wrap: isObjects });
    this.#$("arrange").hidden = this.#diagram.pinned.size === 0;
    const message = boxes.length ? "" : isObjects ? this.#objects ? T.noObjects : T.notRunning : this.#classes || !this.#jaja ? T.noClasses : this.#outdated ? T.syntaxErrors : "";
    this.#$("message").textContent = message;
    this.#$("message").hidden = !message;
    this.#$("diagram").hidden = !boxes.length;
    this.#$("diagram-hint").textContent = !boxes.length ? "" : isObjects && !this.#session ? T.lastObjects : isObjects && this.#objects.more ? T.moreObjects
      : !isObjects && this.#outdated ? T.syntaxErrors : isObjects ? T.objectsHint : T.diagramHint;
  }

  #readSoon(ms) {
    clearTimeout(this.#reading);
    this.#reading = setTimeout(() => this.#readObjects(), ms);
  }

  #readObjects() {
    if (this.#panel !== "objects" || !this.#session) return;
    this.#objects = this.#session.objects();
    this.#showDiagram();
    if (!this.#session.paused && this.#$("live").checked) this.#readSoon(1000);
  }

  /** From an object to its class in the diagram, from there to the code. */
  #openClass(id) {
    if (this.#panel === "objects") {
      const name = this.#objects?.objects.find(o => String(o.id) === id)?.className;
      if (!this.#classes?.some(c => c.name === name)) return;
      this.panel = "classes";
      this.#diagram.reveal(name);
      return;
    }
    const c = this.#type.hasTables ? this.#tables?.places[id] : this.#classes?.find(c => c.name === id);
    if (c) this.showFile(c.file, c.line);
  }

  // ---- console

  /** A line of the console to type in. */
  #askLine(answer) {
    this.#stageFull(false);
    const input = askLine(this.#$("console"), this.#text.inputHere, answer);
    if (this.#isPage) this.panel = "console";
    // not away from another place of the page
    if (!this.#isAuto && (document.activeElement === this || document.activeElement === document.body)) input.focus();
  }

  #print(text, kind = "out") {
    const box = this.#$("console"), asked = box.querySelector(".asked"), last = asked ? asked.previousSibling : box.lastChild;
    // the first text is seen, unless somebody watches step by step
    const isBeside = (this.#isSolo || this.#form === "wide") && this.views.length > 0;
    // the stage is not covered by it: a dot says that there is something
    if (isBeside && this.#panel !== "console") this.#root.querySelector('[data-panel="console"]').classList.add("news");
    if (!this.#printed && this.#isPage && !isBeside && (this.#isOwn ? !this.#editor.breakpoints[this.#current]?.length : this.#panel === null && this.#narrow && !this.#type.isQuiet)) this.panel = "console";
    text = text.slice(-MAX_OUTPUT / 2);
    this.#printed += text.length;
    if (this.#printed > MAX_OUTPUT) {
      box.replaceChildren();
      this.#printed = text.length;
      this.#print(this.#text.outputRemoved + "\n", "note");
      return this.#print(text, kind);
    }
    if (last?.nodeName === "SPAN" && last.className === kind) last.append(text);
    else {
      const span = document.createElement("span");
      span.className = kind;
      span.append(text);
      asked ? asked.before(span) : box.append(span);
      if (this.#isPage && this.#root.querySelector('[data-panel="console"]').hidden) {
        this.#showPanels();
        if (!this.#type.isQuiet && !isBeside) this.panel = "console";
      }
    }
    box.scrollTop = box.scrollHeight;
  }

  #link(path, line, column) { this.#$("console").append(this.#place(path, line, column)); }

  /** `Main.java:7`, as a button if the file can be shown. */
  #place(path, line, column) {
    const isOpen = path in this.#editor.files && !this.#hidden.has(path), node = document.createElement(isOpen ? "button" : "span");
    node.className = "place err";
    node.textContent = `${shortName(path ?? "")}:${line}`;
    if (isOpen) node.onclick = () => this.showFile(path, line, column);
    return node;
  }

  #printError(error, indent = "") {
    const T = this.#text;
    this.#print(indent + (indent ? "" : T.exception) + (error.missing ? T.missingPart(error.missing) : error.message) + "\n", "err");
    const files = this.files, own = error.stack.filter(s => !indent || s.file in files);
    for (const s of own.slice(0, 15)) {
      this.#print(`${indent}  at ${s.name} `, "err");
      this.#link(s.file, s.line);
      this.#print("\n", "err");
    }
    if (own.length > 15) this.#print(`${indent}  …\n`, "err");
    if (indent) return;
    if (!this.#isJava) {
      const words = this.#jaja?.explain(error);
      return words ? this.#print(words + "\n", "note") : undefined;
    }
    const here = this.#turn;
    import("./explain.js").then(({ explainCrash }) => {
      const words = here === this.#turn && explainCrash(error, files, { german: T.isGerman });
      if (words) this.#print(`${words.title}. ${words.about} ${words.hint}\n`, "note");
    }).catch(() => { });
  }

  // ---- controls

  #status(text) {
    this.#$("status").textContent = text;
    this.#$("frames").textContent = "";
  }

  /** What the IDE is doing; for scripts and tests. */
  get state() {
    return {
      ready: !!this.#jaja, busy: this.#busy, running: !!this.#session, paused: !!this.#session?.paused, errors: this.#errors.length,
      status: this.#$("status")?.textContent ?? "", frames: this.#$("frames")?.textContent ?? "", console: this.#liveConsole?.text ?? this.#$("console")?.textContent ?? "", tests: this.#report?.results ?? null, compare: this.#comparison?.result ?? null,
    };
  }
  /** Where the text cursor is: { file, line, text of the line }, or null. */
  get cursor() {
    const text = this.files[this.#current];
    if (text === undefined || this.#isPreviewed(this.#current)) return null;
    const line = text.slice(0, this.#editor.position).split("\n").length;
    return { file: this.#current, line, text: text.split("\n")[line - 1] };
  }
  #comments = []; #canComment = false; #canTick = false;
  /** Comments on lines of the code: [{ id, file, line, code: the text of the line, text, isDone, now: { file, line, code } }]. */
  get comments() {
    this.#editor?.followComments();
    return this.#comments.map(c => structuredClone(c));
  }
  set comments(list) {
    list = list.map(({ id, file, line, code = "", text, isDone, now }) => ({ id: id ?? crypto.randomUUID(), file, line, code, text, isDone: !!isDone, ...now ? { now } : {} }));
    const essence = l => JSON.stringify(l.map(({ now, ...c }) => c));
    // the same ones again: what somebody has folded or is writing stays
    if (essence(list) === essence(this.#comments)) return;
    this.#comments = list;
    this.#showComments();
  }
  #showComments() {
    if (!this.#editor) return;
    this.#editor.setComments(this.#comments, this.#canComment, this.#canTick);
    if (this.#current !== null) this.#files();
  }
  /** Whether they can be written here. */
  get canComment() { return this.#canComment; }
  set canComment(value) {
    if (this.#canComment === !!value) return;
    this.#canComment = !!value;
    this.#showComments();
  }
  /** Whether whoever reads them can say that one is done; it is then no longer in the code. */
  get canTick() { return this.#canTick; }
  set canTick(value) {
    if (this.#canTick === !!value) return;
    this.#canTick = !!value;
    this.#showComments();
  }
  #remarked() {
    this.#editor.followComments();
    return new Set(this.#comments.filter(c => !(c.isDone && this.#canTick)).map(c => c.now?.file ?? c.file));
  }
  /** The line a comment is about in the code as it is now. */
  showComment(comment) {
    comment = this.comments.find(c => c.id === comment.id) ?? comment;
    const file = comment.now?.file ?? comment.file;
    this.showFile(file, lineOf(comment, (this.files[file] ?? "").split("\n")));
  }
  /** The running program, or null. See `Session` in @code-bude/jaja. */
  get session() { return this.#session; }

  #buttons() {
    const on = (id, enabled) => { this.#$(id).disabled = !enabled; }, locked = this.hasAttribute("readonly");
    const running = !!this.#session, paused = !!this.#session?.paused, files = this.#sources(true), start = this.#jaja && !this.#busy && this.#current !== null;
    on("run", start);
    on("test", start);
    for (const { id, isEnabled } of this.actions) on(id, isEnabled);
    on("stop", running || this.#busy);
    on("pause", running && !paused);
    this.#$("test").hidden = this.#findTests(files).length === 0;
    // a document or a model that is there by itself needs no buttons
    const isPicture = this.getAttribute("layout") === "player" && this.hasAttribute("autorun") && this.#type.isLive && !this.#type.isWeb;
    if (isPicture) for (const id of ["run", "stop"]) this.#$(id).hidden = true;
    this.#$("status").classList.toggle("unneeded", isPicture && running);
    if (!this.#isPage) this.#$("debugger").hidden = !paused;
    for (const b of this.#root.querySelectorAll('[data-panel="debugger"]')) b.hidden = !paused;
    this.#$("pause").hidden = !this.#type.hasPause || this.#isPage && !running;
    this.#sides();
    const folder = this.#tree?.folder, chosen = folder ? this.#visible().filter(p => p.startsWith(folder)) : [this.#current];
    for (const [id, may] of Object.entries({ new: this.#may("create"), upload: this.#may("upload"), rename: this.#may("rename"), remove: this.#may("delete"), open: this.#mayReplace })) this.#$(id).hidden = !may;
    if (!this.#isPage) this.#$("side").firstElementChild.hidden = !this.#may("create") && !this.#may("upload") && !this.#may("rename") && !this.#may("delete");
    const free = this.#current !== null && !chosen.some(p => this.#locked.has(p)) && !this.#isStage(folder ?? this.#current);
    on("rename", free && !chosen.some(p => this.#data.has(p)));
    // one Java file stays
    on("remove", free && Object.keys(files).some(p => !chosen.includes(p) && !this.#hidden.has(p)));
    this.#$("reset").hidden = locked || !this.changes;
    const both = this.#current !== null && hasBoth(this.#current) && !(kindOf(this.#current) === "shader" && this.#isEditable(this.#current)) && !this.#data.has(this.#current);
    this.#$("toggle").hidden = !both;
    if (both) this.#$("toggle").textContent = !this.#isPreviewed(this.#current) ? this.#isEditable(this.#current) && hasTool(this.#current) ? this.#text.showEditor : this.#text.showPreview : locked || this.#isEditable(this.#current) && hasTool(this.#current) || this.#locked.has(this.#current) ? this.#text.showSource : this.#text.edit;
  }

  /** Draws the tree and the name of the open file. */
  // ---- the tutorial: the file tutorial.md
  #tutorial = null;
  /** The step of the tutorial that is shown, from 1; 0 if the reader has hidden it, null without a tutorial. */
  get step() { return this.#tutorial?.steps.length ? this.#tutorial.step : null; }
  set step(n) { if (this.#tutorial) this.#tutorial.step = n; }
  #stepKey() { return this.hasAttribute("storage-key") && !this.#store ? `codebude-ide/${this.getAttribute("storage-key")}/step` : null; }
  #keptStep() { try { return localStorage[this.#stepKey()] ?? 1; } catch { return 1; } }
  #showTutorial() {
    if (!this.#tutorial) return;
    const language = this.#text.isGerman ? "de" : "en", files = this.files, path = tutorialIn(Object.keys(files), language), text = path === undefined ? null : files[path];
    // a picture that comes later is shown then
    this.#tutorial.show(text, text === null ? null : [language, Object.keys(this.#assets).join("\n"), text].join("\0"), this.#text.tutorial);
  }
  /** Writes the beginning of a tutorial, or goes to the one that is there. */
  #newTutorial() {
    const path = tutorialIn(Object.keys(this.files), this.#text.isGerman ? "de" : "en") ?? "tutorial.md";
    if (!(path in this.files)) {
      if (!this.#may("create")) return;
      this.#editor.add(path, this.#text.tutorial.starter);
      this.#changed();
    }
    if (this.step === 0) this.step = 1;
    // of a task, the reader has only the card
    if (this.#hidden.has(path)) return;
    this.#sourceOf.add(path);
    this.showFile(path);
    this.#editor.focus();
  }

  #files() {
    this.#showTutorial();
    if (this.#type.hasSprites) this.#findMedia();
    const wrong = new Set(this.#errors.map(e => e.file)), files = this.files, current = this.#current, remarked = this.#remarked();
    this.#tree.show(this.#visible().map(path => ({
      path, error: wrong.has(path), locked: this.#locked.has(path), written: this.#data.has(path) && !(path in files), remarked: remarked.has(path) && this.#text.comment,
    })), current);
    this.#drawOpened(wrong, remarked);
    this.#$("show-tree").ariaExpanded = String(this.#treeIsOpen());
    this.#$("show-tree").classList.toggle("error", wrong.size > 0 && !wrong.has(current));
    this.#buttons();
  }

  /** The tabs, and the list of problems. In both layouts the tabs are the open files and "×" closes a tab; the tree opens files and changes them. */
  #drawOpened(wrong, remarked = this.#remarked()) {
    const T = this.#text, box = this.#$("open-files"), focused = box.contains(this.#root.activeElement), files = this.files;
    this.#opened = this.#opened.filter(p => this.#exists(p) && !this.#hidden.has(p));
    this.#tidyTools();
    const paths = this.#opened, names = paths.map(p => this.#nameOf(p));
    const small = (sign, label, action) => {
      const button = document.createElement("button");
      button.className = "small";
      button.textContent = sign;
      button.title = button.ariaLabel = label;
      button.onclick = action;
      return button;
    };
    box.replaceChildren(...paths.map((path, i) => {
      const tab = document.createElement("span"), open = document.createElement("button"), isCurrent = path === this.#current;
      tab.className = "opened" + (isCurrent ? " current" : "") + (wrong.has(path) ? " error" : "") + (this.#data.has(path) && !(path in files) ? " written" : "") + (this.#locked.has(path) ? " locked" : "") + (remarked.has(path) ? " remarked" : "");
      open.role = "tab";
      open.textContent = names.indexOf(names[i]) !== names.lastIndexOf(names[i]) ? path : names[i];
      open.title = remarked.has(path) ? `${path} – ${T.comment}` : path;
      open.ariaSelected = String(isCurrent);
      open.onclick = () => {
        this.#tree.folder = null;
        this.showFile(path);
      };
      tab.append(open);
      tab.oncontextmenu = e => {
        e.preventDefault();
        this.#tabMenu(path, e.clientX, e.clientY);
      };
      if (paths.length > 1) {
        tab.append(small("×", T.closeFile(names[i]), () => {
          this.#opened.splice(i, 1);
          if (isCurrent) this.showFile(this.#opened[Math.min(i, this.#opened.length - 1)]);
          else this.#files();
        }));
      }
      return tab;
    }));
    const current = box.querySelector(".current"); // scrollIntoView would move the page as well
    if (current) {
      const a = box.getBoundingClientRect(), b = current.getBoundingClientRect();
      box.scrollLeft += b.left < a.left ? b.left - a.left : Math.max(0, b.right - a.right);
    }
    if (focused) box.querySelector(".current button")?.focus();
    this.#$("count").textContent = this.#errors.length;
    this.#$("count").classList.toggle("some", this.#errors.length > 0);
    const list = this.#errors.map(e => {
      const row = document.createElement("li"), button = document.createElement("button");
      button.append(this.#text.problemAt(this.#nameOf(e.file ?? ""), e.line), " ", e.title ?? e.text.split("\n")[0]);
      if (e.about) button.append(Object.assign(document.createElement("small"), { textContent: e.about }));
      row.classList.toggle("echo", !!e.isEcho);
      button.title = e.text;
      button.onclick = () => this.showFile(e.file, e.line, e.column);
      row.append(button);
      return row;
    });
    if (!list.length) {
      const row = document.createElement("li");
      row.className = "none";
      row.textContent = T.noProblems;
      list.push(row);
    }
    this.#$("problems").replaceChildren(...list);
    this.#showPanels();
  }

  /** What only this type of project has: buttons, and entries for a menu. Their ids are names for `command`. */
  get actions() {
    const isReady = !!this.#jaja && !this.#busy && this.#current !== null && !this.#isActing;
    return (this.#type.actions ?? []).filter(a => a.isPossible?.() ?? true).map(({ id, isWithOutput = false, isExport = false }) => ({ id, text: this.#text.actions[id][0], menu: this.#text.actions[id][2] ?? this.#text.actions[id][0], isWithOutput, isExport, isEnabled: isWithOutput || isExport || isReady }));
  }
  #isActing = false;
  #drawActions() {
    for (const b of this.#root.querySelectorAll("button.own")) b.remove();
    for (const { id, isWithOutput, isExport, isEnabled } of this.actions) {
      if (isExport && !isWithOutput) continue;
      // on a full page, what belongs to the output is in the menu; a player has only that
      const next = isWithOutput ? this.#root.querySelector("#head #stage-full") : this.#root.querySelector("#actions #test");
      if (!next) continue;
      next.insertAdjacentHTML("beforebegin", action(id));
      const button = next.previousElementSibling, [text, about] = this.#text.actions[id];
      button.className = "own";
      button.lastElementChild.textContent = button.ariaLabel = text;
      if (about) button.title = about;
      button.disabled = !isEnabled;
      button.onclick = () => this.command(id);
    }
  }
  /** Lets the editor of this type do something. It also says how it went, so it is shown. */
  async #inEditor(method) {
    const all = this.#visible().filter(this.#type.isSource), path = all.includes(this.#current) ? this.#current : all.find(p => this.#type.isMain(this.files, p)) ?? all[0];
    if (!path || !this.#jaja || this.#busy || this.#isActing) return;
    this.#isActing = true;
    this.#buttons();
    try {
      if (path !== this.#current) this.showFile(path);
      else this.#toCode();
      await (await this.#tool(path))[method]();
    } catch (e) {
      console.error(e);
      this.#status(String(e.message ?? e));
    } finally {
      this.#isActing = false;
      this.#buttons();
    }
  }

  #label() {
    const T = this.#text = texts(this.getAttribute("lang") ?? this.closest("[lang]")?.lang ?? navigator.language, typeOf(this.#libraries));
    const write = (id, text) => { this.#$(id).textContent = text; };
    for (const id of ["run", "test", "pause", "stop"]) {
      this.#$(id).lastElementChild.textContent = T[id];
      this.#$(id).title = T[id];
    }
    this.#drawActions();
    write("cancel", T.cancel);
    write("files-title", T.files);
    write("keys", T.keys);
    write("title", this.getAttribute("name") ?? "");
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.textContent = T.arrangements[b.dataset.show];
    this.#drawPanels();
    for (const b of this.#root.querySelectorAll("button[data-pane]")) b.lastElementChild.textContent = b.dataset.pane === "code" ? T.arrangements.code : this.#isPage ? T.stage : T.output;
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.lastElementChild.textContent = { problems: T.problems, console: T.console, classes: T.viewClasses, objects: T.viewObjects, debugger: T.debugger, ...T.panels }[b.dataset.panel];
    if (!this.#screen) this.#emptyStage();
    const views = { stage: T.stage, reference: T.reference };
    for (const b of this.#root.querySelectorAll("[data-view]")) b.textContent = views[b.dataset.view];
    for (const b of this.#root.querySelectorAll("[data-compare]")) b.textContent = b.dataset.compare === "yours" ? T.output : T.compare[b.dataset.compare];
    this.#$("views").ariaLabel = T.views;
    if (this.#isPage) for (const id of ["attributes", "methods", "library", "live"]) this.#$(id).nextElementSibling.textContent = T[id];
    write("output-title", T.output);
    write("read", T.read);
    write("arrange", T.arrange);
    this.#$("arrange").title = T.arrangeHint;
    if (this.#isPage) this.#$("live").parentElement.title = T.liveHint;
    write("stack-title", T.callStack);
    write("variables-title", T.variables);
    write("no-variables", T.noVariables);
    for (const b of this.#root.querySelectorAll("[data-step]")) b.textContent = T[b.dataset.step || "resume"];
    for (const [id, text] of Object.entries({ new: T.newFile, upload: T.upload, rename: T.rename, remove: T.remove, whole: T.whole, reset: T.reset, download: T.download, open: T.open, full: T.fullScreen, "stage-full": T.stageFull, fold: T.fold, "show-tree": this.#isPage ? T.showFiles : T.files, bigger: T.bigger, smaller: T.smaller, picture: T.picture })) this.#$(id).title = this.#$(id).ariaLabel = text;
    for (const [id, text] of Object.entries({ tree: T.files, console: T.console, debugger: T.debugger, splitter: T.splitter, lower: T.splitter, arrangement: T.view })) this.#$(id).ariaLabel = text;
  }

  #listen() {
    const click = (id, f) => { this.#$(id).onclick = f; };
    click("run", () => this.run());
    click("test", () => this.test());
    click("stop", () => this.stop());
    click("pause", () => this.pause());
    for (const b of this.#root.querySelectorAll("[data-step]")) b.onclick = () => this.resume(b.dataset.step);
    for (const b of this.#root.querySelectorAll("[data-view]")) b.onclick = () => {
      if (b.dataset.view === "stage" && this.#comparison) this.#comparison.mode = "yours";
      this.view = b.dataset.view;
    };
    for (const b of this.#root.querySelectorAll("[data-compare]")) b.onclick = () => {
      if (this.#isPage) this.view = "stage";
      if (this.#comparison) this.#comparison.mode = b.dataset.compare;
    };
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.onclick = () => { this.arrangement = b.dataset.show; };
    for (const b of this.#root.querySelectorAll("button[data-pane]")) b.onclick = () => this.#turnTo(b.dataset.pane);
    this.#$("panels").onclick = e => {
      const panel = e.target.closest("[data-panel]")?.dataset.panel;
      if (panel) this.panel = this.#narrow && this.#panel === panel ? null : panel;
    };
    click("fold", () => { this.panel = this.#panel === null ? "console" : null; });
    const editor = this.#$("editor"), isBlock = e => e.dataTransfer?.types.includes("text/x-codebude-block");
    editor.addEventListener("dragover", e => {
      if (!isBlock(e)) return;
      e.preventDefault();
      e.stopPropagation();
      this.#editor.showDrop(e.clientX, e.clientY);
    }, true);
    editor.addEventListener("drop", e => {
      if (!isBlock(e)) return;
      e.preventDefault();
      e.stopPropagation();
      this.#insertBlock(e.dataTransfer.getData("text/x-codebude-block"), this.#editor.at(e.clientX, e.clientY));
    }, true);
    for (const id of ["attributes", "methods", "library"]) this.#$(id).onchange = () => this.#showDiagram();
    this.#$("live").onchange = () => this.#readObjects();
    click("read", () => this.#readObjects());
    click("bigger", () => this.#diagram.zoom(1.2));
    click("whole", () => this.#diagram.fit(true));
    click("smaller", () => this.#diagram.zoom(1 / 1.2));
    click("arrange", () => {
      this.#diagram.reset();
      this.#pinned[this.#panel] = this.#diagram.pinned;
      this.#$("arrange").hidden = true;
      if (this.#panel === "classes") this.#saveSoon();
    });
    click("picture", async () => {
      saveAs(await this.#diagram.toPng(), this.#panel + ".png");
    });
    click("show-tree", () => {
      if (this.#isPage) {
        this.showFiles = !this.#showFiles;
        this.dispatchEvent(new CustomEvent("codebude-files", { bubbles: true, composed: true, detail: { shown: this.#showFiles } }));
        return;
      }
      this.#showTree = !this.#treeIsOpen();
      this.#files();
    });
    click("toggle", () => this.#toggleSource());
    // the wheel moves the tabs sideways, without Shift; at an end the page scrolls on
    const tabs = this.#$("open-files");
    tabs.addEventListener("wheel", e => {
      const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, max = tabs.scrollWidth - tabs.clientWidth;
      if (e.deltaX || !step || max <= 0) return;
      const next = Math.max(0, Math.min(max, tabs.scrollLeft + step));
      if (next === tabs.scrollLeft) return;
      e.preventDefault();
      tabs.scrollLeft = next;
    }, { passive: false });
    click("download", () => this.#download());
    click("open", () => this.#$("archive").click());
    this.#$("archive").onchange = async e => {
      const [file] = e.target.files;
      e.target.value = "";
      if (file) await this.#openArchive(file);
    };
    const before = this.#root.querySelector("slot[name=before]"), filled = () => this.#$("before").classList.toggle("filled", before.assignedNodes().length > 0);
    before.onslotchange = filled;
    filled();
    this.#split();
    click("full", () => this.#fullScreen());
    click("stage-full", () => this.#stageFull());
    this.addEventListener("fullscreenchange", () => {
      this.#diagram.arrange();
      this.#stageChanged();
    });
    this.#$("stage").addEventListener("keydown", e => {
      const isLeaving = e.key === "Escape" && this.dataset.fullStage !== undefined;
      if (!isLeaving && !(e.altKey && e.key === "Enter")) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) this.#stageFull(isLeaving ? false : undefined);
    }, true);
    this.addEventListener("keydown", e => { if (e.key === "Escape" && this.dataset.full !== undefined && !e.defaultPrevented) delete this.dataset.full; });
    const project = this.#$("project"), wanted = e => this.#may("upload") && e.dataTransfer?.types.includes("Files");
    project.addEventListener("dragover", e => {
      if (!wanted(e)) return;
      e.preventDefault();
      project.classList.add("drop");
    }, true);
    project.addEventListener("dragleave", e => { if (!project.contains(e.relatedTarget)) project.classList.remove("drop"); });
    project.addEventListener("drop", async e => {
      if (!wanted(e)) return;
      e.preventDefault();
      e.stopPropagation();
      project.classList.remove("drop");
      const on = e.target.closest?.("[data-path]")?.dataset.path;
      const dropped = await droppedFiles(e.dataTransfer);
      if (dropped.length === 1 && /\.zip$/i.test(dropped[0][0])) await this.#openArchive(dropped[0][1]);
      else await this.#add(dropped, this.#type.hasSprites && dropped.every(([name]) => isCollected(name)) ? "" : on !== undefined ? folderOf(on) : this.#type.hasSprites ? this.#chosenFolder() : "");
    }, true);
    click("new", () => {
      if (!this.#type.hasSprites || !this.#hasMedia("sprites")) return this.#newFile();
      const { left, bottom } = this.#$("new").getBoundingClientRect(), T = this.#text.media;
      openMenu(this.#root, left, bottom + 4, [{ text: T.from, action: () => this.#takeMedia("sprites") }, { text: T.own, action: () => this.#newFile() }]);
    });
    click("upload", () => this.#upload(null));
    click("rename", () => this.#rename(this.#tree.folder ?? this.#current));
    click("remove", () => this.#remove(this.#tree.folder ?? this.#current));
    click("reset", () => this.#reset());
    this.#$("chooser").onchange = async e => {
      const chosen = [...e.target.files].map(f => [f.name, f]);
      e.target.value = "";
      if (chosen.length === 1 && /\.zip$/i.test(chosen[0][0])) await this.#openArchive(chosen[0][1]);
      else await this.#add(chosen, this.#uploadTo ?? this.#chosenFolder());
    };
    addEventListener("pagehide", () => { if (this.#saving) this.#save(); });
  }

  /** Asks for a name, or only for a yes. Resolves to null if cancelled. `check` returns what is wrong with a name. */
  #ask({ question = "", label = null, value = "", ok, check = () => null, only = false }) {
    const dialog = this.#root.querySelector("dialog"), form = dialog.querySelector("form"), input = dialog.querySelector("input"), problem = dialog.querySelector(".problem");
    dialog.querySelector("p").textContent = question;
    dialog.querySelector("p").hidden = !question;
    dialog.querySelector("label").hidden = problem.hidden = label === null;
    dialog.querySelector("label span").textContent = label ?? "";
    this.#$("ok").textContent = ok;
    this.#$("cancel").hidden = only;
    input.value = value;
    problem.textContent = "";
    return new Promise(resolve => {
      let answer = null;
      form.onsubmit = e => {
        const name = input.value.trim(), wrong = label === null ? null : check(name);
        if (wrong) {
          e.preventDefault();
          problem.textContent = wrong;
        } else answer = name;
      };
      this.#$("cancel").onclick = () => dialog.close();
      dialog.onclose = () => resolve(answer);
      dialog.showModal();
      if (label === null) this.#$(only ? "ok" : "cancel").focus();
      else input.select();
    });
  }

  /** In a project with sprites, the folder of a sprite is the sprite: what is done to its blocks is done to all of it. */
  #whole(path) { return this.#type.hasSprites && this.#type.isSource(path) ? folderOf(path) : path; }
  #isSprite(path) { return !!this.#type.hasSprites && path.endsWith("/") && this.#exists(path.slice(0, -1) + this.#type.ending); }
  /** There is one stage, and it stays. */
  #isStage(path) { return this.#isSprite(this.#whole(path)) && /(^|\/)Stage\/$/i.test(this.#whole(path)); }
  /** What a tab says: the name of the file, or of the sprite. */
  #nameOf(path) {
    const whole = this.#whole(path);
    return shortName(whole === path ? path : whole.slice(0, -1));
  }

  /** What is wrong with a path; null if nothing. */
  #checkPath(path, own = []) {
    const T = this.#text, parts = path.split("/");
    if (parts.some(p => !p || p === "." || p === ".." || /[\\:*?"<>|\x00-\x1f]/.test(p))) return T.pathInvalid;
    if (isJava(path) && !types.java.isFileName(path)) return T.nameInvalid;
    return !own.includes(path) && this.#exists(path) ? T.nameTaken : null;
  }

  #exists(path) { return path in this.files || path in this.#assets || this.#data.has(path); }

  /** Where new files go: the folder that is selected in the tree, or the open file's. */
  #chosenFolder() { return this.#tree.folder ?? folderOf(this.#current ?? ""); }

  /** The package of classes in a folder: what its other classes say, otherwise its path. */
  #packageOf(folder) {
    const files = this.#sources(), neighbour = Object.keys(files).find(p => folderOf(p) === folder);
    return neighbour !== undefined ? /^\s*package\s+([\w.]+)\s*;/m.exec(files[neighbour])?.[1] ?? "" : folder.slice(0, -1).replaceAll("/", ".");
  }

  // ---- the collection of costumes, sounds and sprites
  #media = null; #mediaFrom = null; #mediaFound = null;
  /** The collection that students choose from in projects with sprites: the address of a JSON file, or its content, see README.md. Also the attribute `media`. */
  get media() { return this.#media ?? this.getAttribute("media"); }
  set media(source) {
    this.#media = source;
    if (this.#type?.hasSprites) this.#findMedia();
  }
  /** The files in the folder media/: of a task, they are hidden, and only what is chosen is copied into the project. */
  #collected() { return this.#type?.hasSprites ? [...Object.keys(this.files), ...Object.keys(this.#assets)].filter(isCollected).map(path => [path, this.files[path] ?? this.#assets[path]]) : []; }
  /** The collection of the project if it has one, otherwise that of the page. Without a collection, nothing about it is shown. */
  async #findMedia() {
    const own = this.#collected(), source = this.media, now = own.length ? own.flat() : [source], old = this.#mediaFrom;
    if (old && now.length === old.length && now.every((x, i) => x === old[i])) return;
    this.#mediaFrom = now;
    this.#mediaFound = null;
    try {
      const { arrangeMedia, readMedia } = await loadTools(), urls = new Map(await Promise.all(own.map(async ([path]) => [path, await this.#url(path)])));
      const from = arrangeMedia(own.map(([path]) => path), path => ({ url: urls.get(path), load: () => this.#bytes(path) })) ?? source, found = from ? await readMedia(from) : null;
      if (this.#mediaFrom === now) this.#mediaFound = found;
    } catch (e) {
      console.warn("Codebude: no collection", e);
      if (this.#mediaFrom === now) this.#mediaFrom = null; // maybe there is a connection next time
    }
  }
  #hasMedia(kind) { return !!this.#mediaFound?.[kind].items.length && this.#may("create"); }
  /** Asks for something from the collection and puts it into `folder`; a sprite gets a folder of its own. Resolves to { path, centre }, or null. */
  async #takeMedia(kind, folder = "") {
    const { chooseMedia, fileOf, loadCode, loadMedia, nameIn } = await loadTools(), T = this.#text, lang = T.isGerman ? "de" : "en", { items, tags } = this.#mediaFound[kind];
    const item = await chooseMedia(this.#root, { title: T.media[kind], items, tags, isSound: kind === "sounds", lang, T: T.media });
    if (!item) return null;
    const clean = entry => nameIn(entry.name, lang).normalize("NFC").replace(/[\u0000-\u001f\\/:*?"<>|#%]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 80) || "_";
    try {
      if (kind !== "sprites") {
        const { bytes, ending } = await loadMedia(item), path = this.#freeName(`${folder}${clean(item)}.${ending}`);
        this.#assets[path] = bytes;
        this.#changed();
        return { path, centre: item.centre };
      }
      const all = await Promise.all([...item.costumes, ...item.sounds].map(async entry => ({ entry, ...await loadMedia(entry) }))), name = clean(item), costumes = [], code = item.code ? await loadCode(item.code) : null;
      let to = `${name}/`;
      for (let i = 2; this.#visible().some(p => p.toLowerCase().startsWith(to.toLowerCase())); i++) to = `${name} ${i}/`;
      for (const { entry, bytes, ending } of all) {
        // its blocks name the files as they are called in the collection
        const path = item.code ? to + fileOf(entry) : this.#freeName(`${to}${clean(entry)}.${ending}`);
        this.#assets[path] = bytes;
        if (item.costumes.includes(entry)) costumes.push({ file: shortName(path), ...entry.centre && { rotationCenterX: entry.centre[0], rotationCenterY: entry.centre[1] } });
      }
      const path = to.slice(0, -1) + this.#type.ending;
      if (code === null) this.#editor.add(path, JSON.stringify({ costume: costumes[0].file, costumes }, null, 2) + "\n");
      else {
        // variables and messages for all sprites are on the stage
        const at = Object.keys(this.files).find(p => this.#isStage(p)), { sprite, stage } = (await loadBlockflow()).adopt(code, at && !this.#locked.has(at) ? this.files[at] : null);
        if (stage) this.#editor.setText(at, stage);
        this.#editor.add(path, sprite);
      }
      this.#changed();
      this.showFile(path);
      return { path, centre: null };
    } catch (e) {
      console.error(e);
      await this.#ask({ question: T.media.failed, ok: "OK", only: true });
      return null;
    }
  }

  /** `suggested`: a name to begin with; it is taken without a question if `isAsked` is false. Resolves to the path. */
  async #newFile(suggested = "", folder = this.#chosenFolder(), isAsked = true) {
    if (!this.#may("create")) return;
    const T = this.#text, { ending, hasSprites } = this.#type, full = n => hasSprites && !/\.(?!scratch$)\w+$/i.test(shortName(n)) ? n.replace(/(\/?code)?\.scratch$|\/+$/i, "") + ending : /\.\w+$/.test(shortName(n)) ? n : n + ending;
    const name = !isAsked ? this.#freeName(folder + suggested) : await this.#ask({ label: T.fileName, value: suggested ? this.#freeName(folder + suggested) : hasSprites ? "" : folder, ok: T.create, check: n => this.#checkPath(full(n)) });
    if (name === null) return;
    const path = full(name), from = isJava(path) ? this.#packageOf(folderOf(path)) : "";
    if (isText(path)) this.#editor.add(path, isJava(path) ? `${from ? `package ${from};\n\n` : ""}public class ${shortName(path).slice(0, -5)} {\n  \n}\n` : this.#type.isWeb && isPage(path) ? this.#emptyPage(path) : "");
    else this.#assets[path] = new Uint8Array(0);
    const isDrawn = this.#isPage && hasTool(path);
    if (isDrawn) {
      const { emptyFile } = await loadTools(), content = await emptyFile(kindOf(path), path, this.#type.hasSprites && /(^|\/)Stage\/[^/]*$/i.test(path));
      if (isText(path)) this.#editor.setText(path, content);
      else this.#assets[path] = content;
    } else this.#sourceOf.add(path);
    this.#changed();
    this.showFile(path);
    if (!isDrawn) this.#editor.focus();
    return path;
  }

  /** A new page looks like the others: it has their style sheet. */
  #emptyPage(path) {
    const css = this.#visible().find(p => p.endsWith(".css")), title = shortName(path).replace(/\.\w+$/, ""), up = "../".repeat(path.split("/").length - 1);
    return `<!doctype html>\n<html lang="${this.#text.isGerman ? "de" : "en"}">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${title}</title>\n${css ? `  <link rel="stylesheet" href="${up}${css}">\n` : ""}</head>\n<body>\n  <h1>${title}</h1>\n\n</body>\n</html>\n`;
  }

  /** Adds files from the user's computer. */
  async #add(chosen, folder) {
    if (!chosen.length || !this.#may("upload")) return;
    for (const [name, file] of chosen) {
      const path = folder + name;
      if (this.#locked.has(path)) continue;
      this.#data.delete(path);
      if (isText(path)) {
        this.#editor.setText(path, await file.text());
        delete this.#assets[path];
      } else this.#assets[path] = new Uint8Array(await file.arrayBuffer());
    }
    this.#changed();
    this.showFile(folder + chosen.at(-1)[0]);
  }

  /** `from`: a file, or a folder with "/" at the end. */
  async #rename(from) {
    from = this.#whole(from);
    if (!this.#may("rename") || this.#isStage(from)) return;
    const T = this.#text, folder = from.endsWith("/") ? from : null, chosen = folder ? this.#visible().filter(p => p.startsWith(folder)) : [from];
    const to = (name, p) => folder ? name.replace(/\/*$/, "/") + p.slice(folder.length) : isJava(from) && !/\.java$/.test(name) ? name + ".java" : this.#type.isStart(from) && !/\.\w+$/.test(name) ? name + this.#type.ending : name;
    const name = await this.#ask({
      label: T.newName, value: folder ? folder.slice(0, -1) : from, ok: T.rename,
      check: n => chosen.map(p => this.#checkPath(to(n, p), chosen)).find(Boolean) ?? null,
    });
    if (name === null || to(name, from) === from) return;
    this.#renameFiles(new Map(chosen.map(p => [p, to(name, p)])));
  }
  /** `names`: old path → new path. */
  #renameFiles(names) {
    // some files go with others, and some name others
    const more = this.#jaja?.renaming?.(() => new Map([...Object.entries(this.#assets), ...Object.entries(this.files)]), names);
    if (more) ({ names } = more);
    for (const [p, q] of names) if (p in this.#editor.files) this.#editor.rename(p, q);
    this.#assets = Object.fromEntries(Object.entries(this.#assets).map(([p, a]) => [names.get(p) ?? p, a]));
    for (const p of [...this.#sourceOf]) if (names.has(p)) this.#sourceOf.add(names.get(p));
    this.#opened = this.#opened.map(p => names.get(p) ?? p);
    const current = names.get(this.#current) ?? this.#current;
    this.#current = current;
    for (const [path, text] of Object.entries(more?.files ?? {})) this.#editor.setText(path, text);
    this.#changed();
    this.showFile(current);
  }

  async #remove(from) {
    from = this.#whole(from);
    if (!this.#may("delete") || this.#isStage(from)) return;
    const T = this.#text, folder = from.endsWith("/") ? from : null, chosen = folder ? this.#visible().filter(p => p.startsWith(folder)) : [from];
    if (await this.#ask({ question: folder && !this.#isSprite(folder) ? T.removeFolderQuestion(folder.slice(0, -1), chosen.length) : T.removeQuestion(shortName(from.replace(/\/$/, ""))), ok: T.remove }) === null) return;
    for (const path of chosen) {
      // of a file the program has written over, the original comes back
      if (this.#data.delete(path)) continue;
      if (path in this.files) this.#editor.remove(path);
      delete this.#assets[path];
    }
    const left = this.#visible();
    if (!left.includes(this.#current)) this.#current = null;
    const next = this.#current ?? this.#first(left);
    this.#current = next;
    this.#changed();
    this.showFile(next);
  }

  async #toggleSource() {
    const path = this.#current;
    if (!this.#isPreviewed(path)) this.#sourceOf.delete(path);
    else {
      if (!(path in this.files) && !await this.#adopt(path)) return;
      if (path !== this.#current) return;
      this.#sourceOf.add(path);
    }
    this.showFile(path);
  }

  /** The borders that can be moved: beside the editor, and above the panel at the bottom. */
  #split() {
    const movable = (bar, area, part, name, upright) => {
      const size = () => upright ? part.offsetHeight / area.offsetHeight * 100 : part.offsetWidth / area.offsetWidth * 100;
      const set = share => {
        const value = Math.min(85, Math.max(upright ? 8 : 15, share));
        area.style.setProperty(name, value + "%");
        bar.ariaValueNow = String(Math.round(value));
        if (this.#isPage && this.#isDiagram) this.#diagram.arrange();
      };
      // whether the part whose size is set comes after the border
      const isAfter = () => !!(bar.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING) !== getComputedStyle(part).order > 0;
      bar.onpointerdown = e => {
        bar.setPointerCapture(e.pointerId);
        area.classList.add("resizing");
        const box = area.getBoundingClientRect(), after = isAfter();
        bar.onpointermove = m => set(upright ? (box.bottom - m.clientY) / box.height * 100 : (after ? box.right - m.clientX : m.clientX - box.left) / box.width * 100);
      };
      bar.onlostpointercapture = () => {
        bar.onpointermove = null;
        area.classList.remove("resizing");
      };
      bar.onkeydown = e => {
        const step = (upright ? { ArrowUp: 3, ArrowDown: -3 } : isAfter() ? { ArrowLeft: 3, ArrowRight: -3 } : { ArrowLeft: -3, ArrowRight: 3 })[e.key];
        if (!step) return;
        e.preventDefault();
        set(size() + step);
      };
    };
    if (this.#isPage) {
      movable(this.#$("splitter"), this.#$("panes"), this.#$("visual"), "--split", false);
      movable(this.#$("lower"), this.#$("main"), this.#$("bottom"), "--lower", true);
    } else movable(this.#$("splitter"), this.#$("columns"), this.#$("output"), "--split", false);
  }

  /** For menus: "new", "new-picture", "new-drawing", "new-sound", "new-map", "new-tutorial" (tutorial.md, shown step by step), "insert-picture", "insert-sound", "rename-symbol", "upload", "rename", "remove", "open", "export", "export-html", "export-web", "export-pdf" (Typst), "export-sb3" (projects with sprites), "export-database" (SQL), "reset", "full", "undo", "redo", "find", "comment", "quick-open", "goto-line", "search-files"; and the ids of `actions`. */
  async command(name) {
    const own = this.#type.actions?.find(a => a.id === name);
    if (own) return void await (own.save ? this.#export(own) : this.#inEditor(own.inEditor));
    const run = {
      new: () => this.#newFile(), "new-picture": () => this.#newFile("picture.png"), "new-drawing": () => this.#newFile("drawing.svg"), "new-sound": () => this.#newFile("sound.wav"), "new-map": () => this.#newFile("map.tmx"), "new-tutorial": () => this.#newTutorial(), "insert-picture": () => this.#insertAsset("picture"), "insert-sound": () => this.#insertAsset("sound"), "rename-symbol": () => this.#renameSymbol(), upload: () => this.#upload(null), rename: () => this.#rename(this.#tree.folder ?? this.#current), remove: () => this.#$("remove").disabled ? null : this.#remove(this.#tree.folder ?? this.#current),
      "debug-mode": () => this.#toggleDebug(), open: () => this.#$("archive").click(), export: () => this.#download(), "export-html": () => this.exportGame("html"), "export-web": () => this.exportGame("zip"), reset: () => this.#reset(), full: () => this.#fullScreen(), "stage-full": () => this.#stageFull(),
      undo: () => (this.tool ?? { undo: () => this.#editor.command("undo") }).undo(), redo: () => (this.tool ?? { redo: () => this.#editor.command("redo") }).redo(), find: () => this.#editor.command("find"), comment: () => this.#editor.comment(),
      "quick-open": () => this.#showQuickOpen(), "goto-line": () => this.#showGotoLine(), "search-files": () => this.#showSearchFiles(),
    }[name];
    if (!run) throw new Error(`There is no command "${name}"`);
    await run();
  }

  /** Opens a project from a ZIP archive in place of this one. "Start over" brings back the page's. */
  async #openArchive(file) {
    if (!this.#mayReplace) return;
    const T = this.#text;
    const type = typeOf(this.#libraries), found = await readProject(file, type);
    if (!found || typeOf(found.libraries) !== type) return void await this.#ask({ question: T.noArchive, ok: T.close, only: true });
    if (this.changes && await this.#ask({ question: T.openQuestion(file.name), ok: T.open }) === null) return;
    this.#clear();
    const files = {}, { assets } = found;
    for (const path of this.#hidden) {
      if (path in this.files) files[path] = this.files[path];
      delete found.files[path];
      delete assets[path];
    }
    Object.assign(files, found.files);
    const original = this.#original;
    this.#show(difference(original, { files, assets, written: [], places: [] }));
    this.#saveSoon();
    this.dispatchEvent(new CustomEvent("codebude-change", { bubbles: true, composed: true }));
  }

  /** All visible files as a ZIP archive. */
  async #download() {
    const name = this.getAttribute("name") || this.#type.archive, extras = this.#jaja?.extras?.(new Map(Object.entries(this.files)), name) ?? [];
    saveAs(zip([...await this.readFiles(), ...extras.map(([path, content]) => [path, typeof content === "string" ? new TextEncoder().encode(content) : content])]), name + ".zip");
  }

  /** All files the user sees, with what editors still hold: [[path, Uint8Array]]. */
  async readFiles() {
    await this.#flush();
    const files = [];
    for (const path of this.#visible()) {
      const from = path in this.files ? new TextEncoder().encode(this.files[path]) : this.#data.get(path) ?? this.#assets[path];
      if (typeof from !== "string" && !(from instanceof URL)) files.push([path, new Uint8Array(from.buffer, from.byteOffset, from.byteLength)]);
      else {
        const answer = await fetch(from).catch(() => null);
        if (answer?.ok) files.push([path, new Uint8Array(await answer.arrayBuffer())]);
      }
    }
    return files;
  }

  /**
   * The program as one HTML file that runs anywhere, or as a ZIP with it for itch.io and other websites.
   * Resolves to { ok: true } or to the errors that prevent it.
   */
  async exportGame(kind = "html") {
    await this.#flush();
    if (!this.#isJava) {
      // a website already is what browsers understand; the others need more than a page
      await this.#download();
      return { ok: true };
    }
    const T = this.#text, files = this.#sources(false);
    this.#status(T.exporting);
    try {
      const program = await this.#jaja.compile(files), main = findMains(this.#current in files ? { [this.#current]: files[this.#current] } : {})[0] ?? program.mains[0];
      await this.#showErrors(program);
      if (!program.ok || !main) {
        this.#status(program.ok ? T.nothingToRun : T.errors(this.#errors.length));
        return { ok: false, errors: program.messages.filter(m => m.error) };
      }
      const texts = Object.entries(this.files).filter(([path]) => !isJava(path) && !this.#hidden.has(path)).map(([path, text]) => [path, new TextEncoder().encode(text)]);
      const assets = Object.fromEntries(Object.entries(this.#assets).filter(([path]) => !this.#hidden.has(path)));
      const pack = await this.#jaja.pack(program, { main, folder: this.#folder, assets: { ...assets, ...Object.fromEntries(texts) } });
      const title = this.getAttribute("name") || main.split(".").at(-1), player = await (await fetch(new URL("./player.js", import.meta.url))).text();
      const page = await gamePage(pack, { title, player, licenses: LICENSES, lang: this.#text.isGerman ? "de" : "en" }), name = title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "game";
      if (kind === "zip") saveAs(zip([["index.html", new TextEncoder().encode(page)]]), name + " (web).zip");
      else saveAs(new Blob([page], { type: "text/html" }), name + ".html");
      this.#status(T.exported);
      return { ok: true };
    } catch (e) {
      console.error(e);
      this.#status(T.exportFailed);
      return { ok: false, errors: [] };
    }
  }

  /** A file that only this type of project can make, see `actions` in types.js. */
  async #export({ save, name: untitled, ending, mime = "" }) {
    const T = this.#text, runner = this.#jaja, name = this.getAttribute("name") || untitled;
    await this.#flush();
    this.#status(T.exporting);
    let made;
    try {
      if (runner) made = await save(runner, { contents: () => this.#contents(), sources: this.#sources(true), current: this.#current, name });
    } catch (e) { console.error(e); }
    const isMade = made instanceof Blob || made instanceof Uint8Array || made instanceof ArrayBuffer;
    if (isMade) saveAs(new Blob([made], { type: mime }), name + ending);
    else if (made !== undefined) this.#ask({ question: made?.problem ? T.exportProblems[made.problem] : T.nothingToExport, ok: T.close, only: true });
    this.#status(isMade ? T.exported : T.exportFailed);
  }

  /** The whole screen; where the browser refuses that, the whole window. */
  async #fullScreen() {
    if (document.fullscreenElement === this) return document.exitFullscreen();
    if (this.dataset.full !== undefined) {
      delete this.dataset.full;
      return;
    }
    try { await this.requestFullscreen(); } catch { this.dataset.full = ""; }
  }

  async #reset() {
    const T = this.#text;
    if (await this.#ask({ question: T.resetQuestion, ok: T.reset }) === null) return;
    this.#clear();
    this.#show(null);
    this.#saveSoon();
    this.#save();
    this.#status(this.#jaja ? T.ready : T.loading);
  }
}

/** The files in a ZIP archive as a project, or null if there is no program in it. `type`: see `toProject`. */
export async function readProject(file, type = null) {
  try {
    return toProject(await unzip(new Uint8Array(await file.arrayBuffer())), type);
  } catch (e) {
    console.warn("Codebude:", e);
    return null;
  }
}

/** Files with their bytes, [[path, Uint8Array]], as a project; null if there is no program among them. A project that is not Java says so with `libraries`: ["web"], ["python"], ["sql"] or ["typst"]. `type`: the type that is preferred. */
export function toProject(files, type = null) {
  const found = projectFiles(files), isPlain = ([path]) => isText(path), texts = Object.fromEntries(found.filter(isPlain).map(([path, bytes]) => [path, toText(bytes)]));
  // a sketch: its page is made by the IDE, or loads p5.js
  if (withoutPage(texts) || !type && "sketch.js" in texts && /\bp5(\.min)?\.js\b/.test(texts["index.html"] ?? "")) type ??= "p5";
  if (!type && Object.entries(texts).some(([p, t]) => /\.py$/i.test(p) && /^\s*(?:from|import)\s+(?:open|python)scad\b/m.test(t))) type = "pythonscad";
  const is = typeOfFiles([...Object.keys(texts), ...found.filter(f => !isPlain(f)).map(f => f[0])], type);
  if (!is) return null;
  return { ...is === "java" ? {} : { libraries: [is] }, files: texts, assets: Object.fromEntries(found.filter(f => !isPlain(f))) };
}

export { typeOf as typeOfProject };
/** Whether a project has unit tests. */
export const hasTests = (files, libraries = null) => !!types[typeOf(libraries)].findTests?.(files).length;
/** What the views and the diagram panels of a full page are called for a project with these libraries: { stage, classes, objects, reference }, and the panels of its own. */
export function viewNames(language, libraries = null) {
  const T = texts(language, typeOf(libraries));
  return { stage: T.stage, classes: T.viewClasses, objects: T.viewObjects, reference: T.reference, ...T.panels };
}
export { fromBase64, isText, markdown, saveAs, toBase64, toText, unzip, withChanges, zip };

/** The project in an archive, whether it comes from Codebude, BlueJ, Maven or a folder that was packed. */
function projectFiles(files) {
  files = files.filter(([path]) => !/(^|\/)(\.|__MACOSX\/|node_modules\/|target\/|build\/|bin\/)|\.(class|ctxt|bluej|iml)$/.test(path));
  const top = files[0]?.[0].split("/")[0] + "/";
  if (files.length && files.every(([path]) => path.startsWith(top)) && top !== "src/") files = files.map(([path, bytes]) => [path.slice(top.length), bytes]);
  return files.map(([path, bytes]) => [path.replace(/^src\/(main|test)\/(java|resources)\/|^src\/(?=.*\.java$)/, ""), bytes]);
}

/** Code in a page is indented with the page: takes off what all lines share. */
function unindent(text) {
  const lines = text.replace(/^\s*\n/, "").trimEnd().split("\n");
  const shared = Math.min(...lines.filter(l => l.trim()).map(l => /^\s*/.exec(l)[0].length));
  return lines.map(l => l.slice(Number.isFinite(shared) ? shared : 0)).join("\n") + "\n";
}

if (!customElements.get("codebude-ide")) customElements.define("codebude-ide", CodebudeIde);

import { Jaja, findMains, findTests } from "@openpatch/jaja";
import { Diagram } from "./diagram.js";
import { classDiagram, objectDiagram } from "./diagram-content.js";
import { Editor } from "./editor.js";
import { WrittenFiles, difference, droppedFiles, folderOf, isJava, isText, kindOf, localStore, shortName, toText, unzip, withChanges, zip } from "./files.js";
import { compact, page } from "./markup.js";
import { Palette } from "./palette.js";
import { pathCompletion } from "./paths.js";
import { preview } from "./preview.js";
import { Report } from "./report.js";
import { style } from "./style.js";
import { texts } from "./text.js";
import { isTouch, keyPad, keysOf } from "./touch.js";
import { FileTree } from "./tree.js";

/** Libraries by the names the attribute `libraries` uses; loaded when an IDE asks for them. */
const libraries = new Map([
  ["scratch", () => import("@openpatch/jaja-scratch")],
  ["nrw", () => import("@openpatch/jaja-nrw")],
  ["junit", () => import("@openpatch/jaja-junit")],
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

const MAX_OUTPUT = 200000;
/** Milliseconds without typing before the program is checked for errors. */
const PATIENCE = 700;

/** Files with a preview and a text to edit. */
const hasBoth = path => ["markdown", "map"].includes(kindOf(path));

export class JajaIde extends HTMLElement {
  static observedAttributes = ["readonly", "lang", "libraries", "name"];

  #root; #$; #editor = null; #text = texts("en");
  #original = { files: {}, assets: {} }; #assets = {}; #folder = ""; #hidden = new Set(); #locked = new Set();
  #tree = null; #showTree = null; #sourceOf = new Set(); #opened = []; #urls = new Map(); #previewing = null; #store = undefined; #waiting = false; #opening = 0;
  #current = null; #jaja = null; #session = null; #screen = null;
  #isPage = false; #view = "code"; #arrangement = "both"; #panel = "problems"; #palette = null; #blocks = []; #report = null; #diagram = null; #classes = null; #outdated = false; #pinned = { classes: new Map(), objects: new Map() }; #reading = 0; #objects = null;
  /** Counts what was started; an answer to an older start is ignored. */
  #turn = 0; #busy = false; #errors = [];
  #printed = 0; #timer = 0; #saving = 0; #data = new WrittenFiles([]); #call = 0;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open", delegatesFocus: false });
    const spare = {}; // parts that this layout does not have
    this.#$ = id => this.#root.getElementById(id) ?? (spare[id] ??= document.createElement("button"));
  }

  // ---- life of the element

  connectedCallback() {
    if (this.#editor) return;
    this.#isPage = this.getAttribute("layout") === "page";
    if (this.#isPage) this.#view = "stage";
    this.#root.innerHTML = `<style>${style}</style>${this.#isPage ? page : compact}`;
    this.#label();
    this.#editor = new Editor(this.#$("editor"), this.#root, {
      label: this.#text.code,
      onChange: () => this.#changed(),
      onBreakpoints: () => this.#sendBreakpoints(),
      onRun: () => this.run(),
      isLocked: path => this.#locked.has(path),
      complete: pathCompletion(() => this.#pathsForPrograms()),
    });
    this.#palette = new Palette(this.#$("palette"), code => this.#insertBlock(code));
    this.#tree = new FileTree(this.#$("tree"), { onOpen: path => this.showFile(path), onSelect: () => this.#files() });
    this.#editor.readOnly = this.hasAttribute("readonly");
    this.#diagram = new Diagram(this.#$("diagram"), {
      onOpen: id => this.#openClass(id),
      onMove: () => {
        this.#pinned[this.#view] = this.#diagram.pinned;
        this.#$("arrange").hidden = false;
        if (this.#view === "classes") this.#saveSoon();
      },
    });
    // of several IDEs on a page, only those that come into view are checked at once
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      this.#seen = true;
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
      clearTimeout(this.#timer);
      this.#save();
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
    } else if (name === "lang") {
      this.#label();
      this.#showDiagram();
      this.#files();
    } else if (name === "name") this.#$("title").textContent = this.getAttribute("name") ?? "";
    else this.#load();
  }

  async #load() {
    const names = (this.getAttribute("libraries") ?? "scratch nrw junit").split(/[\s,]+/).filter(Boolean), key = names.join(" ");
    this.#jaja = null;
    this.#loading = key;
    this.#status(this.#text.loading);
    this.#buttons();
    try {
      const jaja = await compilerFor(names);
      if (this.#loading !== key) return;
      this.#jaja = jaja;
      this.#status(this.#text.ready);
      this.#check();
      if (this.#isPage) {
        this.#blocks = await jaja.blocks().catch(() => []);
        if (this.#loading !== key) return;
        this.#sides();
      }
      this.dispatchEvent(new CustomEvent("jaja-ready"));
    } catch (e) {
      if (this.#loading !== key) return;
      this.#status(this.#text.noStart);
      this.#print(String(e?.message ?? e) + "\n", "err");
    }
    this.#buttons();
  }
  #loading = null;

  /**
   * Files written in the page: <script type="text/x-java" data-file="Main.java">, <script type="text/plain" data-file="notes.md">
   * and <link data-file="bee.png" href="…">, each with `data-hidden` or `data-readonly` if wanted.
   */
  async #openContent() {
    const files = {}, assets = {}, all = [...this.querySelectorAll('script[type="text/x-java"], script[type="text/plain"][data-file], link[data-file]')];
    const marked = mark => all.filter(e => mark in e.dataset).map(e => e.dataset.file ?? "Main.java");
    for (const s of all.filter(e => e.localName === "script")) {
      const path = s.dataset.file ?? "Main.java";
      files[path] = s.src ? "" : unindent(s.textContent);
      if (s.src) {
        const answer = await fetch(s.src);
        files[path] = answer.ok ? await answer.text() : `// ${s.src}: ${answer.status}\n`;
      }
    }
    for (const l of all.filter(e => e.localName === "link")) assets[l.dataset.file] = l.href;
    if (!Object.keys(files).some(isJava)) files["Main.java"] = "public class Main {\n  public static void main(String[] args) {\n    \n  }\n}\n";
    if (this.#current === null && !this.#waiting) this.open({ files, assets, hidden: marked("hidden"), readonly: marked("readonly") });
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
   * `readonly`: files that cannot be changed; `folder`: where the program is started.
   */
  open({ files, assets = {}, folder = "", hidden = [], readonly = [] }) {
    if (!this.#editor) {
      this.#early = { files, assets, folder, hidden, readonly };
      return;
    }
    if (!this.#waiting) this.#save();
    this.#clear();
    this.#original = { files: { ...files }, assets: { ...assets } };
    this.#folder = folder ? folder.replace(/\/?$/, "/") : "";
    this.#hidden = new Set(hidden);
    this.#locked = new Set([...hidden, ...readonly]);
    this.#showTree = null;
    if (this.#jaja) this.#status(this.#text.ready);
    const mine = ++this.#opening, show = saved => {
      if (mine !== this.#opening) return;
      this.#waiting = false;
      this.#show(saved);
    };
    this.#waiting = false;
    let saved = null;
    try { saved = this.storage?.load() ?? null; } catch (e) { console.warn("Jaja: the saved changes could not be read", e); }
    if (typeof saved?.then !== "function") return show(saved);
    this.#waiting = true;
    this.#current = null;
    this.#buttons();
    saved.then(show, e => {
      console.warn("Jaja: the saved changes could not be read", e);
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
    this.#forgetUrls();
    this.#tree.reset();
    this.#showDiagram();
    this.#errors = [];
    this.#current = null;
    this.#editor.open(files);
    const paths = this.#visible();
    if (this.#isPage) this.view = this.#usesStage() ? "stage" : "classes";
    this.showFile(paths.find(p => isJava(p) && findMains({ [p]: files[p] }).length) ?? paths.find(isJava) ?? paths[0], undefined, undefined, true);
    this.#schedule(0);
  }

  /** The text files, hidden ones as well. */
  get files() { return this.#editor?.files ?? this.#early?.files ?? {}; }
  get assets() { return { ...this.#assets }; }
  /** Java files. Hidden tests are left out unless they are to run: a class they need may not be written yet. */
  #sources(withTests = false) { return Object.fromEntries(Object.entries(this.files).filter(([path, text]) => isJava(path) && (withTests || !this.#isHiddenTest(path, text)))); }
  #isHiddenTest(path, text) { return this.#hidden.has(path) && findTests({ [path]: text }).length > 0; }
  #usesStage() { return Object.values(this.files).some(text => /\borg\.openpatch\.scratch\b/.test(text)); }
  /** Paths the tree shows. */
  #visible() { return [...new Set([...Object.keys(this.files), ...Object.keys(this.#assets), ...this.#data.keys()])].filter(p => !this.#hidden.has(p)); }

  /** Replaces the text of a file, or adds one. */
  setFile(path, text) {
    this.#editor.setText(path, text);
    delete this.#assets[path];
    if (path !== this.#current) this.#changed();
    this.#files();
  }

  /** Shows a file, at a line if given. */
  showFile(path, line, column, stay = false) {
    if (path === undefined || this.#hidden.has(path) || !this.#exists(path)) return;
    if (line) this.#sourceOf.add(path);
    this.#current = path;
    if (!this.#opened.includes(path)) this.#opened.push(path);
    if (!stay && this.#arrangement === "visual") this.arrangement = "both";
    if (path in this.files && !this.#isPreviewed(path)) {
      this.#editor.show(path);
      if (line) this.#editor.reveal(line, column, true);
    } else this.#preview(path);
    this.#sides();
    this.#files();
  }

  /** Whether a file is shown as it looks, not as text. */
  #isPreviewed(path) { return !(path in this.files) || hasBoth(path) && !this.#sourceOf.has(path); }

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
    if (kindOf(path) === "text" && path in this.#assets && !this.#data.has(path) && await this.#adopt(path)) {
      if (mine === this.#previewing && path === this.#current) this.showFile(path, undefined, undefined, true);
      return;
    }
    const parts = await preview(path, {
      text: at => this.#read(at), url: at => this.#url(at), has: at => this.#exists(at) && !this.#hidden.has(at), open: at => this.showFile(at),
    }, this.#text).catch(e => {
      console.error(e);
      return [this.#text.noPreview];
    });
    if (mine !== this.#previewing) return;
    box.replaceChildren(...parts);
    box.ariaLabel = path;
  }

  /** A program has written or deleted a file. */
  #written(path) {
    const own = this.#folder + path in this.files ? this.#folder + path : path;
    if (own in this.files && !isJava(own) && !this.#locked.has(own) && this.#data.has(path)) this.#editor.setText(own, toText(this.#data.get(path)));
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
    const own = this.#visible().filter(p => !isJava(p)).map(p => ({ path: p.startsWith(this.#folder) ? p.slice(this.#folder.length) : p, picture: () => this.#url(p) }));
    const seen = new Set(own.map(f => f.path));
    return [...own, ...(this.#jaja?.resourcesFor(this.#sources()) ?? []).filter(r => !seen.has(r.path) && /\.(png|jpe?g|wav|mp3|ogg|ttf)$/i.test(r.path)).map(r => ({ path: r.path, detail: r.library }))];
  }

  #changed() {
    this.#errors = [];
    this.#editor.showErrors({});
    this.#files();
    this.#schedule(PATIENCE);
    this.#saveSoon();
    this.dispatchEvent(new CustomEvent("jaja-change", { bubbles: true, composed: true }));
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

  #save() {
    const due = this.#saving;
    clearTimeout(this.#saving);
    this.#saving = 0;
    if (!due || !this.#editor || this.#waiting || this.#current === null) return;
    const store = this.storage, warn = e => console.warn("Jaja: the changes could not be saved", e);
    try { Promise.resolve(store?.save(this.changes)).catch(warn); } catch (e) { warn(e); }
    this.#buttons();
  }

  // ---- compiling and running

  #schedule(ms) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#check(), ms);
  }

  /** Shows errors while the program is being written. Starting it afterwards needs no more compiling. */
  async #check() {
    if (!this.#jaja || !this.#seen || this.#session || this.#busy || this.#current === null) return;
    const files = this.#sources();
    let program;
    try { program = await this.#jaja.compile(files); } catch { return; } // starting the program will tell
    if (JSON.stringify(this.#sources()) === JSON.stringify(files)) this.#showErrors(program);
  }

  #showErrors(program) {
    this.#outdated = !program.classes;
    if (program.classes) this.#classes = program.classes.filter(c => !this.#hidden.has(c.file));
    if (this.#view === "classes") {
      const first = this.#$("diagram").hidden;
      this.#showDiagram();
      if (first) this.#diagram.fit();
    }
    if (!this.#session && this.#isPage && program.messages.some(m => m.error)) this.panel = "problems";
    const order = Object.keys(this.files);
    this.#errors = program.messages.filter(m => m.error).sort((a, b) => order.indexOf(a.file) - order.indexOf(b.file) || a.line - b.line || a.column - b.column);
    const T = this.#text, byFile = {};
    for (const m of this.#errors) {
      (byFile[m.file] ??= []).push({
        line: m.line, column: m.column, text: m.text,
        actions: this.hasAttribute("readonly") || this.#locked.has(m.file) ? [] : m.imports.map(i => ({
          name: T.addImport(i),
          apply: () => {
            this.#editor.addImport(m.file, i);
            if (m.file !== this.#current) this.#changed();
          },
        })),
      });
    }
    this.#editor.showErrors(byFile);
    this.#files();
  }

  /** Compiles the program and starts it. */
  run() { return this.#start(false); }
  /** Compiles the program and runs its JUnit tests. */
  test() { return this.#start(true); }

  async #start(tests) {
    if (!this.#jaja || this.#busy || this.#current === null) return;
    this.#clear();
    const turn = this.#turn, T = this.#text, all = this.#sources(tests), current = this.#current;
    let files = all;
    this.#busy = true;
    this.#status(T.compiling);
    this.#buttons();
    const mine = () => turn === this.#turn;
    try {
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
      this.#showErrors(program);
      if (!program.ok) {
        if (this.#isPage) return void this.#status(T.errors(this.#errors.length));
        for (const m of this.#errors) {
          this.#link(m.file, m.line, m.column);
          this.#print(` ${m.text}\n${m.imports.length ? "  " + T.missingImport(m.imports) + "\n" : ""}\n`, "err");
        }
        this.#status(T.errors(this.#errors.length));
        return;
      }
      let report = null;
      if (tests) {
        const suites = findTests(all);
        report = this.#report = new Report(this.#$("report"), suites.flatMap(s => s.tests.map(test => ({ suite: s.name, test, name: s.names[test] ?? test }))), T);
        this.#$("report").hidden = false;
        for (const s of suites) if (unfit.has(s.file)) for (const test of s.tests) report.result(s.name, test, "error", `${T.testsDoNotFit}\n${unfit.get(s.file)}`);
        if (!program.tests.length) return this.#tested();
        report.next();
      }
      this.panel = "console";
      if (tests ? !program.tests.length : !program.mains.length) {
        this.#status(T.nothingToRun);
        if (!tests) this.#print(T.noMain + "\n", "err");
        return;
      }
      this.#status(T.loadingFiles);
      const texts = Object.entries(this.files).filter(([path]) => !isJava(path));
      // the user's version of a text file comes before what an earlier run wrote
      for (const [path] of texts) for (const p of [path, path.startsWith(this.#folder) ? path.slice(this.#folder.length) : path]) if (this.#data.has(p)) this.#data.delete(p);
      const session = await this.#jaja.run(program, {
        tests, folder: this.#folder, assets: { ...this.#assets, ...Object.fromEntries(texts.map(([path, text]) => [path, new TextEncoder().encode(text)])) }, files: this.#data,
        // with several main methods, the one on the screen
        main: findMains(current in files ? { [current]: files[current] } : {})[0] ?? program.mains[0],
        breakpoints: this.#editor.breakpoints,
        onOutput: (text, kind) => mine() && (report?.print(text, kind) || this.#print(text, kind)),
        onMissing: names => mine() && this.#print(`${T.missingParts}\n${names.map(n => `  ${n}\n`).join("")}\n`, "err"),
        onScreen: canvas => mine() && this.#showScreen(canvas),
        onFrames: n => { if (mine() && !this.#session?.paused) this.#$("frames").textContent = T.frames(Math.round(n)); },
        onPause: () => mine() && this.#showPaused(0),
        onResume: step => mine() && this.#resumed(step),
        onTest: ({ suite, test, ok, error }) => {
          if (!mine()) return;
          if (test === null) {
            this.#print(`${suite}, ${T.outsideTests}\n`, "err");
            return this.#printError(error, "  ");
          }
          const assertion = /^org\.opentest4j\.\w+(?::\s*|$)/.exec(error?.message ?? "");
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
      this.#status(T.running);
      this.#readSoon(150);
      this.dispatchEvent(new CustomEvent("jaja-run", { bubbles: true, composed: true }));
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
    this.dispatchEvent(new CustomEvent("jaja-tests", { bubbles: true, composed: true, detail: { passed, failed: tests.length - passed, tests } }));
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
    clearTimeout(this.#reading);
    this.#report?.end();
    if (this.#panel === "debugger") this.panel = "console";
    if (this.#view === "objects") this.#showDiagram();
    if (error) this.#printError(error);
    this.#status({ finished: T.finished, stopped: T.stopped, error: T.failed }[state]);
    this.#editor.showPaused(null);
    this.#buttons();
    this.dispatchEvent(new CustomEvent("jaja-end", { bubbles: true, composed: true, detail: { state } }));
  }

  /** Stops the program, or a start that is still compiling. */
  stop() {
    if (this.#session) this.#session.stop();
    else if (this.#busy) {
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
    this.#turn++;
    this.#busy = false;
    this.#screen?.dispose();
    this.#screen = null;
    this.#emptyStage();
    this.#$("console").replaceChildren();
    this.#report = null;
    this.#$("report").hidden = true;
    this.#printed = 0;
    this.#objects = null;
    clearTimeout(this.#reading);
    if (this.#view === "objects") this.#showDiagram();
    this.#editor.showPaused(null);
    this.#buttons();
  }

  #emptyStage() {
    const hint = document.createElement("p");
    hint.className = "empty";
    hint.textContent = this.#text.noStage;
    this.#$("stage").replaceChildren(...this.#isPage ? [hint] : []);
  }

  #showScreen(canvas) {
    if (this.#isPage) this.view = "stage";
    canvas.setAttribute("aria-label", this.#text.stage);
    const hint = document.createElement("p");
    hint.className = "soft";
    hint.textContent = this.#text.stageHint;
    const keys = isTouch() ? keysOf(this.#sources()) : [];
    this.#$("stage").replaceChildren(canvas, ...keys.length ? [keyPad(keys, canvas)] : [], hint);
    if (isTouch()) hint.textContent = "";
    // the game gets the keyboard, unless the user is somewhere else on the page
    if (document.activeElement === this || document.activeElement === document.body) canvas.focus();
  }

  // ---- debugger

  #showPaused(call) {
    const T = this.#text, stack = this.#session.stack, place = stack[call];
    this.#call = call;
    if (call === 0) {
      this.panel = "debugger";
      this.#status(T.pausedIn(place.name, place.line));
      this.#readObjects();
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

  #resumed(step) {
    if (!step) this.#readSoon(300);
    this.#editor.showPaused(null);
    this.#buttons();
    if (step) return;
    if (this.#panel === "debugger") this.panel = "console";
    this.#status(this.#text.running);
    this.#$("stage").querySelector("canvas")?.focus();
  }

  // ---- diagrams

  /** On a full page, what is shown beside the code: "stage", "classes" (class diagram) or "objects" (the running program's objects). */
  get view() { return this.#view; }
  set view(view) {
    if (!["stage", "classes", "objects"].includes(view) || !(this.#editor ? this.#isPage : this.getAttribute("layout") === "page")) return;
    this.#view = view;
    if (!this.#editor) return;
    if (this.#arrangement === "code") this.#arrangement = "both";
    this.#showView();
  }

  /** On a full page: "code", "visual" (stage and diagrams) or "both". */
  get arrangement() { return this.#arrangement; }
  set arrangement(value) {
    if (!["code", "both", "visual"].includes(value)) return;
    this.#arrangement = value;
    if (this.#editor) this.#showView();
  }

  /** On a full page, the panel below: "problems", "console", "debugger" (while paused), or null when it is folded. */
  get panel() { return this.#panel; }
  set panel(panel) {
    this.#panel = panel;
    if (!this.#isPage) return;
    this.#$("bottom").classList.toggle("folded", panel === null);
    this.#$("lower").hidden = panel === null;
    for (const [id, name] of [["problems", "problems"], ["results", "console"], ["debugger", "debugger"]]) this.#$(id).hidden = panel !== name;
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.ariaPressed = String(b.dataset.panel === panel);
    if (panel === "console") this.#$("console").scrollTop = this.#$("console").scrollHeight;
  }

  /** Which parts are visible. */
  #sides() {
    const isPreview = this.#current !== null && this.#isPreviewed(this.#current), beside = this.#arrangement !== "code";
    this.#$("editor").hidden = isPreview;
    this.#$("preview").hidden = !isPreview;
    if (!this.#isPage) {
      this.#$("show-tree").hidden = !this.#visible().some(p => p.includes("/"));
      this.#$("side").hidden = !this.#treeIsOpen();
      return;
    }
    this.#$("project").hidden = this.#arrangement === "visual";
    this.#$("visual").hidden = !beside;
    this.#$("splitter").hidden = this.#arrangement !== "both";
    this.#$("panes").dataset.show = this.#arrangement;
    this.#$("stage").hidden = this.#view !== "stage";
    this.#$("diagrams").hidden = this.#view === "stage";
    const code = this.#current !== null && isJava(this.#current) ? this.files[this.#current] ?? "" : "", hasBlocks = this.#blocks.length > 0 && !!code && this.#arrangement !== "visual" && this.#usesStage() && !this.#locked.has(this.#current) && !this.hasAttribute("readonly");
    this.#$("palette").hidden = !hasBlocks;
    if (hasBlocks) this.#palette.show(this.#blocks, this.#text, /\bextends\s+\w*Stage\b/.test(code) ? "Stage" : /\bextends\s+\w*Sprite\b/.test(code) ? "Sprite" : null);
  }

  /** In the compact layout the tree is only needed for folders. */
  #treeIsOpen() { return this.#isPage || !!this.#showTree && this.#visible().some(p => p.includes("/")); }

  #showView() {
    this.#sides();
    if (!this.#isPage) return;
    for (const b of this.#root.querySelectorAll("[data-view]")) b.ariaPressed = String(b.dataset.view === this.#view);
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.ariaPressed = String(b.dataset.show === this.#arrangement);
    for (const kind of ["classes", "objects"]) for (const e of this.#root.querySelectorAll("#options ." + kind)) e.hidden = this.#view !== kind;
    this.#showDiagram();
    if (this.#view !== "stage") this.#diagram.fit();
    this.#readObjects();
  }

  #insertBlock(code, at) {
    const static_ = /^(Clock|Operators|Random)\.|\b(KeyCode|Color|Vector2|Layer|RotationStyle)\b/.test(code);
    this.#editor.insertBlock(code, at);
    if (static_) this.#editor.addImport(this.#current, "import org.openpatch.scratch.*;");
  }

  #showDiagram() {
    if (!this.#isPage || this.#view === "stage" || !this.#diagram) return;
    const T = this.#text, isObjects = this.#view === "objects", on = id => this.#$(id).checked;
    const { boxes, links } = isObjects ? objectDiagram(this.#objects ?? { objects: [] })
      : classDiagram(this.#classes ?? [], { attributes: on("attributes"), methods: on("methods"), library: on("library") });
    if (isObjects && this.#session) {
      const alive = new Set(boxes.map(b => b.id));
      for (const id of this.#pinned.objects.keys()) if (!alive.has(id)) this.#pinned.objects.delete(id);
    }
    this.#diagram.pinned = this.#pinned[this.#view];
    this.#diagram.show(boxes, links, { wrap: isObjects });
    this.#$("arrange").hidden = this.#diagram.pinned.size === 0;
    const message = boxes.length ? "" : isObjects ? this.#objects ? T.noObjects : T.notRunning : this.#classes || !this.#jaja ? T.noClasses : "";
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
    if (this.#view !== "objects" || !this.#session) return;
    this.#objects = this.#session.objects();
    this.#showDiagram();
    if (!this.#session.paused && this.#$("live").checked) this.#readSoon(1000);
  }

  /** From an object to its class in the diagram, from there to the code. */
  #openClass(id) {
    if (this.#view === "objects") {
      const name = this.#objects?.objects.find(o => String(o.id) === id)?.className;
      if (!this.#classes?.some(c => c.name === name)) return;
      this.view = "classes";
      this.#diagram.reveal(name);
      return;
    }
    const c = this.#classes?.find(c => c.name === id);
    if (c) this.showFile(c.file, c.line);
  }

  // ---- console

  #print(text, kind = "out") {
    const box = this.#$("console"), last = box.lastChild;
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
      box.append(span);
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
      status: this.#$("status")?.textContent ?? "", frames: this.#$("frames")?.textContent ?? "", console: this.#$("console")?.textContent ?? "", tests: this.#report?.results ?? null,
    };
  }
  /** The running program, or null. See `Session` in @openpatch/jaja. */
  get session() { return this.#session; }

  #buttons() {
    const on = (id, enabled) => { this.#$(id).disabled = !enabled; }, locked = this.hasAttribute("readonly");
    const running = !!this.#session, paused = !!this.#session?.paused, files = this.#sources(true), start = this.#jaja && !this.#busy && this.#current !== null;
    on("run", start);
    on("test", start);
    on("stop", running || this.#busy);
    on("pause", running && !paused);
    this.#$("test").hidden = findTests(files).length === 0;
    if (!this.#isPage) this.#$("debugger").hidden = !paused;
    for (const b of this.#root.querySelectorAll('[data-panel="debugger"]')) b.hidden = !paused;
    this.#$("pause").hidden = this.#isPage && !running;
    this.#sides();
    const folder = this.#tree?.folder, chosen = folder ? this.#visible().filter(p => p.startsWith(folder)) : [this.#current];
    for (const id of ["new", "upload", "rename", "remove", "open"]) this.#$(id).hidden = locked;
    if (!this.#isPage) this.#$("side").firstElementChild.hidden = locked;
    const free = this.#current !== null && !chosen.some(p => this.#locked.has(p));
    on("rename", free && !chosen.some(p => this.#data.has(p)));
    // one Java file stays
    on("remove", free && Object.keys(files).some(p => !chosen.includes(p) && !this.#hidden.has(p)));
    this.#$("reset").hidden = locked || !this.changes;
    const both = this.#current !== null && hasBoth(this.#current) && !this.#data.has(this.#current);
    this.#$("toggle").hidden = !both;
    if (both) this.#$("toggle").textContent = !this.#isPreviewed(this.#current) ? this.#text.showPreview : locked || this.#locked.has(this.#current) ? this.#text.showSource : this.#text.edit;
  }

  /** Draws the tree and the name of the open file. */
  #files() {
    const wrong = new Set(this.#errors.map(e => e.file)), files = this.files, current = this.#current;
    this.#tree.show(this.#visible().map(path => ({
      path, error: wrong.has(path), locked: this.#locked.has(path), written: this.#data.has(path) && !(path in files),
    })), current);
    this.#drawOpened(wrong);
    this.#$("show-tree").ariaExpanded = String(this.#treeIsOpen());
    this.#$("show-tree").classList.toggle("error", wrong.size > 0 && !wrong.has(current));
    this.#buttons();
  }

  /** The tabs, and the list of problems. In the compact layout every file has a tab; "×" deletes it. On a full page "×" closes the tab. */
  #drawOpened(wrong) {
    const isPage = this.#isPage, T = this.#text, box = this.#$("open-files"), focused = box.contains(this.#root.activeElement), files = this.files, locked = this.hasAttribute("readonly");
    this.#opened = this.#opened.filter(p => this.#exists(p) && !this.#hidden.has(p));
    const paths = isPage ? this.#opened : this.#visible(), names = paths.map(shortName);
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
      tab.className = "opened" + (isCurrent ? " current" : "") + (wrong.has(path) ? " error" : "") + (this.#data.has(path) && !(path in files) ? " written" : "") + (this.#locked.has(path) ? " locked" : "");
      open.role = "tab";
      open.textContent = names.indexOf(names[i]) !== names.lastIndexOf(names[i]) ? path : names[i];
      open.title = path;
      open.ariaSelected = String(isCurrent);
      open.onclick = () => {
        this.#tree.folder = null;
        this.showFile(path);
      };
      tab.append(open);
      if (isPage && paths.length > 1) {
        tab.append(small("×", T.closeFile(names[i]), () => {
          this.#opened.splice(i, 1);
          if (isCurrent) this.showFile(this.#opened[Math.min(i, this.#opened.length - 1)]);
          else this.#files();
        }));
      }
      if (!isPage && isCurrent && !locked && !this.#locked.has(path)) {
        if (!this.#data.has(path)) tab.append(small("✎", T.rename, () => this.#rename(path)));
        if (!isJava(path) || paths.filter(isJava).length > 1) tab.append(small("×", T.remove, () => this.#remove(path)));
      }
      return tab;
    }));
    box.querySelector(".current")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (focused) box.querySelector(".current button")?.focus();
    this.#$("count").textContent = this.#errors.length;
    this.#$("count").classList.toggle("some", this.#errors.length > 0);
    const list = this.#errors.map(e => {
      const row = document.createElement("li"), button = document.createElement("button");
      button.append(this.#text.problemAt(shortName(e.file ?? ""), e.line), " ", e.text.split("\n")[0]);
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
  }

  #label() {
    const T = this.#text = texts(this.getAttribute("lang") ?? this.closest("[lang]")?.lang ?? navigator.language);
    const write = (id, text) => { this.#$(id).textContent = text; };
    for (const id of ["run", "test", "pause", "stop"]) {
      this.#$(id).lastElementChild.textContent = T[id];
      this.#$(id).title = T[id];
    }
    write("cancel", T.cancel);
    write("files-title", T.files);
    write("keys", T.keys);
    write("title", this.getAttribute("name") ?? "");
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.textContent = T.arrangements[b.dataset.show];
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.lastElementChild.textContent = { problems: T.problems, console: T.console, debugger: T.debugger }[b.dataset.panel];
    if (!this.#screen) this.#emptyStage();
    const views = { stage: T.stage, classes: T.viewClasses, objects: T.viewObjects };
    for (const b of this.#root.querySelectorAll("[data-view]")) b.textContent = views[b.dataset.view];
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
    for (const [id, text] of Object.entries({ new: T.newFile, upload: T.upload, rename: T.rename, remove: T.remove, reset: T.reset, download: T.download, open: T.open, full: T.fullScreen, fold: T.fold, "show-tree": T.files, bigger: T.bigger, smaller: T.smaller, picture: T.picture })) this.#$(id).title = this.#$(id).ariaLabel = text;
    for (const [id, text] of Object.entries({ tree: T.files, console: T.console, debugger: T.debugger, splitter: T.splitter, lower: T.splitter, arrangement: T.view })) this.#$(id).ariaLabel = text;
  }

  #listen() {
    const click = (id, f) => { this.#$(id).onclick = f; };
    click("run", () => this.run());
    click("test", () => this.test());
    click("stop", () => this.stop());
    click("pause", () => this.pause());
    for (const b of this.#root.querySelectorAll("[data-step]")) b.onclick = () => this.resume(b.dataset.step);
    for (const b of this.#root.querySelectorAll("[data-view]")) b.onclick = () => { this.view = b.dataset.view; };
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.onclick = () => { this.arrangement = b.dataset.show; };
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.onclick = () => { this.panel = b.dataset.panel; };
    click("fold", () => { this.panel = this.#panel === null ? "console" : null; });
    const editor = this.#$("editor"), isBlock = e => e.dataTransfer?.types.includes("text/x-jaja-block");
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
      this.#insertBlock(e.dataTransfer.getData("text/x-jaja-block"), this.#editor.at(e.clientX, e.clientY));
    }, true);
    for (const id of ["attributes", "methods", "library"]) this.#$(id).onchange = () => this.#showDiagram();
    this.#$("live").onchange = () => this.#readObjects();
    click("read", () => this.#readObjects());
    click("bigger", () => this.#diagram.zoom(1.2));
    click("smaller", () => this.#diagram.zoom(1 / 1.2));
    click("arrange", () => {
      this.#diagram.reset();
      this.#pinned[this.#view] = this.#diagram.pinned;
      this.#$("arrange").hidden = true;
      if (this.#view === "classes") this.#saveSoon();
    });
    click("picture", async () => {
      saveAs(await this.#diagram.toPng(), this.#view + ".png");
    });
    click("show-tree", () => {
      this.#showTree = !this.#treeIsOpen();
      this.#files();
    });
    click("toggle", () => this.#toggleSource());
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
    this.addEventListener("fullscreenchange", () => this.#diagram.arrange());
    this.addEventListener("keydown", e => { if (e.key === "Escape" && this.dataset.full !== undefined && !e.defaultPrevented) delete this.dataset.full; });
    const project = this.#$("project"), wanted = e => !this.hasAttribute("readonly") && e.dataTransfer?.types.includes("Files");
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
      else await this.#add(dropped, on === undefined ? "" : folderOf(on));
    }, true);
    click("new", () => this.#newFile());
    click("upload", () => this.#$("chooser").click());
    click("rename", () => this.#rename(this.#tree.folder ?? this.#current));
    click("remove", () => this.#remove(this.#tree.folder ?? this.#current));
    click("reset", () => this.#reset());
    this.#$("chooser").onchange = async e => {
      const chosen = [...e.target.files].map(f => [f.name, f]);
      e.target.value = "";
      if (chosen.length === 1 && /\.zip$/i.test(chosen[0][0])) await this.#openArchive(chosen[0][1]);
      else await this.#add(chosen, this.#chosenFolder());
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

  /** What is wrong with a path; null if nothing. */
  #checkPath(path, own = []) {
    const T = this.#text, parts = path.split("/");
    if (parts.some(p => !p || p === "." || p === ".." || /[\\:*?"<>|\x00-\x1f]/.test(p))) return T.pathInvalid;
    if (isJava(path) && !/^[\p{L}_][\p{L}\p{N}_]*\.java$/u.test(parts.at(-1))) return T.nameInvalid;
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

  async #newFile() {
    const T = this.#text, full = n => /\.\w+$/.test(shortName(n)) ? n : n + ".java";
    const name = await this.#ask({ label: T.fileName, value: this.#chosenFolder(), ok: T.create, check: n => this.#checkPath(full(n)) });
    if (name === null) return;
    const path = full(name), from = isJava(path) ? this.#packageOf(folderOf(path)) : "";
    if (isText(path)) this.#editor.add(path, isJava(path) ? `${from ? `package ${from};\n\n` : ""}public class ${shortName(path).slice(0, -5)} {\n  \n}\n` : "");
    else this.#assets[path] = new Uint8Array(0);
    this.#sourceOf.add(path);
    this.#changed();
    this.showFile(path);
    this.#editor.focus();
  }

  /** Adds files from the user's computer. */
  async #add(chosen, folder) {
    if (!chosen.length) return;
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
    const T = this.#text, folder = from.endsWith("/") ? from : null, chosen = folder ? this.#visible().filter(p => p.startsWith(folder)) : [from];
    const to = (name, p) => folder ? name.replace(/\/*$/, "/") + p.slice(folder.length) : isJava(from) && !/\.java$/.test(name) ? name + ".java" : name;
    const name = await this.#ask({
      label: T.newName, value: folder ? folder.slice(0, -1) : from, ok: T.rename,
      check: n => chosen.map(p => this.#checkPath(to(n, p), chosen)).find(Boolean) ?? null,
    });
    if (name === null || to(name, from) === from) return;
    const names = new Map(chosen.map(p => [p, to(name, p)]));
    for (const [p, q] of names) if (p in this.#editor.files) this.#editor.rename(p, q);
    this.#assets = Object.fromEntries(Object.entries(this.#assets).map(([p, a]) => [names.get(p) ?? p, a]));
    for (const p of [...this.#sourceOf]) if (names.has(p)) this.#sourceOf.add(names.get(p));
    this.#opened = this.#opened.map(p => names.get(p) ?? p);
    const current = names.get(this.#current) ?? this.#current;
    this.#current = current;
    this.#changed();
    this.showFile(current);
  }

  async #remove(from) {
    const T = this.#text, folder = from.endsWith("/") ? from : null, chosen = folder ? this.#visible().filter(p => p.startsWith(folder)) : [from];
    if (await this.#ask({ question: folder ? T.removeFolderQuestion(folder.slice(0, -1), chosen.length) : T.removeQuestion(shortName(from)), ok: T.remove }) === null) return;
    for (const path of chosen) {
      // of a file the program has written over, the original comes back
      if (this.#data.delete(path)) continue;
      if (path in this.files) this.#editor.remove(path);
      delete this.#assets[path];
    }
    const left = this.#visible();
    if (!left.includes(this.#current)) this.#current = null;
    const next = this.#current ?? left.find(p => isJava(p) && findMains({ [p]: this.files[p] }).length) ?? left.find(isJava) ?? left[0];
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
        if (this.#isPage && this.#view !== "stage") this.#diagram.arrange();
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

  /** For menus: "new", "upload", "rename", "remove", "open", "export", "reset", "full", "undo", "redo", "find". */
  async command(name) {
    const run = {
      new: () => this.#newFile(), upload: () => this.#$("chooser").click(), rename: () => this.#rename(this.#tree.folder ?? this.#current), remove: () => this.#$("remove").disabled ? null : this.#remove(this.#tree.folder ?? this.#current),
      open: () => this.#$("archive").click(), export: () => this.#download(), reset: () => this.#reset(), full: () => this.#fullScreen(),
      undo: () => this.#editor.command("undo"), redo: () => this.#editor.command("redo"), find: () => this.#editor.command("find"),
    }[name];
    if (!run) throw new Error(`There is no command "${name}"`);
    await run();
  }

  /** Opens a project from a ZIP archive in place of this one. "Start over" brings back the page's. */
  async #openArchive(file) {
    const T = this.#text;
    const found = await readProject(file);
    if (!found) return void await this.#ask({ question: T.noArchive, ok: T.close, only: true });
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
    this.dispatchEvent(new CustomEvent("jaja-change", { bubbles: true, composed: true }));
  }

  /** All visible files as a ZIP archive. */
  async #download() {
    const files = [];
    for (const path of this.#visible()) {
      const from = path in this.files ? new TextEncoder().encode(this.files[path]) : this.#data.get(path) ?? this.#assets[path];
      if (typeof from !== "string" && !(from instanceof URL)) files.push([path, new Uint8Array(from.buffer, from.byteOffset, from.byteLength)]);
      else {
        const answer = await fetch(from).catch(() => null);
        if (answer?.ok) files.push([path, new Uint8Array(await answer.arrayBuffer())]);
      }
    }
    saveAs(zip(files), (this.getAttribute("name") || "java") + ".zip");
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

/** The files in a ZIP archive, or null if there is no Java in it. */
export async function readProject(file) {
  try {
    const found = projectFiles(await unzip(new Uint8Array(await file.arrayBuffer())));
    if (!found.some(([path]) => isJava(path))) return null;
    const isPlain = ([path]) => isText(path);
    return { files: Object.fromEntries(found.filter(isPlain).map(([path, bytes]) => [path, toText(bytes)])), assets: Object.fromEntries(found.filter(f => !isPlain(f))) };
  } catch (e) {
    console.warn("Jaja:", e);
    return null;
  }
}

/** The project in an archive, whether it comes from Jaja, BlueJ, Maven or a folder that was packed. */
function projectFiles(files) {
  files = files.filter(([path]) => !/(^|\/)(\.|__MACOSX\/|node_modules\/|target\/|build\/|bin\/)|\.(class|ctxt|bluej|iml)$/.test(path));
  const top = files[0]?.[0].split("/")[0] + "/";
  if (files.length && files.every(([path]) => path.startsWith(top)) && top !== "src/") files = files.map(([path, bytes]) => [path.slice(top.length), bytes]);
  return files.map(([path, bytes]) => [path.replace(/^src\/(main|test)\/(java|resources)\/|^src\/(?=.*\.java$)/, ""), bytes]);
}

function saveAs(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

/** Code in a page is indented with the page: takes off what all lines share. */
function unindent(text) {
  const lines = text.replace(/^\s*\n/, "").trimEnd().split("\n");
  const shared = Math.min(...lines.filter(l => l.trim()).map(l => /^\s*/.exec(l)[0].length));
  return lines.map(l => l.slice(Number.isFinite(shared) ? shared : 0)).join("\n") + "\n";
}

if (!customElements.get("jaja-ide")) customElements.define("jaja-ide", JajaIde);

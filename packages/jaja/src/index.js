import { each, loadAsset } from "./assets.js";
import { importable, missingImports } from "./imports.js";
import { findMains, findTests, mentions } from "./programs.js";
import { Session } from "./session.js";

export { StoredFiles } from "./storage.js";
export { findMains, findTests };

const urls = {
  worker: new URL("./worker.js", import.meta.url),
  loader: new URL("./compiler-loader.js", import.meta.url),
  wasm: new URL("./compiler.wasm", import.meta.url),
  sdk: new URL("./sdk.bin", import.meta.url),
  runtime: new URL("./runtime.txt", import.meta.url),
};

/** A worker may only come from the page's own origin: from elsewhere, a small local one imports it. */
function openWorker(url) {
  if (url.origin === location.origin) return new Worker(url, { type: "module" });
  const local = URL.createObjectURL(new Blob([`import ${JSON.stringify(url.href)};`], { type: "text/javascript" }));
  return new Worker(local, { type: "module" });
}

const read = async url => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} could not be loaded (${answer.status})`);
  return answer;
};

/** The compiler with a set of libraries. One is enough for a whole page. */
export class Jaja {
  #worker = null;
  #waiting = new Map();
  #next = 0;
  #libraries;
  #assets = new Map();
  #last = null;
  /** Fulfilled when the compiler is loaded. */
  ready;

  constructor({ libraries = [] } = {}) {
    this.#libraries = libraries.map(library => ({ library, manifest: null, loading: null, assets: new Map() }));
    this.ready = this.#start();
    this.ready.catch(() => { });
  }

  async #start() {
    this.#worker = openWorker(urls.worker);
    this.#worker.onmessage = ({ data }) => {
      const { resolve, reject } = this.#waiting.get(data.id);
      this.#waiting.delete(data.id);
      if (data.failure === undefined) resolve(data.result);
      else reject(new Error(data.failure));
    };
    this.#worker.onerror = e => {
      for (const { reject } of this.#waiting.values()) reject(new Error(e.message || "The compiler could not start"));
      this.#waiting.clear();
    };
    const plain = Object.fromEntries(Object.entries(urls).map(([k, u]) => [k, u.href]));
    await Promise.all([
      this.#ask("start", { urls: plain }),
      ...this.#libraries.map(async l => { l.manifest = await (await read(l.library.manifest)).json(); }),
    ]);
  }

  #ask(task, data) {
    return new Promise((resolve, reject) => {
      const id = ++this.#next;
      this.#waiting.set(id, { resolve, reject });
      this.#worker.postMessage({ id, task, ...data });
    });
  }

  /** A library is loaded when a program uses it for the first time. */
  #use(l) {
    return l.loading ??= (async () => {
      const { library, manifest } = l;
      await Promise.all([
        this.#ask("library", { sources: new URL(library.sources).href, packages: manifest.packages, excluded: manifest.excluded ?? [] }),
        library.resources && (async () => {
          const all = new Uint8Array(await (l.pack ??= read(library.resources).then(a => a.arrayBuffer())));
          await each(Object.entries(manifest.resources), async ([path, [from, to]]) => {
            l.assets.set(path, await loadAsset(path, all.slice(from, to)));
          });
        })(),
      ]);
    })().catch(e => { l.loading = null; throw e; });
  }

  /**
   * Compiles a program: `files` maps paths to Java source. Errors are in the result.
   * Compiling the same files again returns the same result at once.
   */
  compile(files) {
    const key = JSON.stringify(files);
    if (this.#last?.key !== key) {
      const result = this.#compile({ ...files });
      this.#last = { key, result };
      result.catch(() => { if (this.#last?.result === result) this.#last = null; });
    }
    return this.#last.result;
  }

  async #compile(files) {
    await this.ready;
    const used = this.#libraries.filter(l => mentions(files, l.manifest.packages));
    await Promise.all(used.map(l => this.#use(l)));
    const mains = findMains(files), tests = findTests(files);
    const entries = [...used.flatMap(l => l.manifest.entries), ...new Set([...mains, ...tests.map(t => t.name)])];
    const r = await this.#ask("compile", { files, entries });
    const manifests = this.#libraries.map(l => l.manifest);
    return {
      files, mains, tests, ms: r.ms, js: r.js, jdk: r.jdk, classes: r.classes, ok: !!r.js, used,
      messages: r.messages.map(m => ({ ...m, imports: m.error ? missingImports(m.text, manifests) : [] })),
    };
  }

  /** What can stand at this position of a file: { on, static, items }, or null. See `Completion` in index.d.ts. */
  complete(files, file, position) { return this.#look(files, file, position, "complete"); }

  /** What the name at this position is, and where it is declared; or null. */
  describe(files, file, position) { return this.#look(files, file, position, "describe"); }

  /** All places of the name at this position: { name, kind, places: { file: [positions] } }, or { problem: "library" | "errors" }, or null. */
  usages(files, file, position) { return this.#look(files, file, position, "usages"); }

  async #look(files, file, position, question) {
    await this.ready;
    await Promise.all(this.#libraries.filter(l => mentions(files, l.manifest.packages)).map(l => this.#use(l)));
    return this.#ask("look", { files, file, position, question });
  }

  /** Classes that a program can import: [{ name, path }]. */
  get classes() { return importable(this.#libraries.map(l => l.manifest).filter(Boolean)); }

  /** What the libraries offer, with descriptions: see `ReferenceEntry` in index.d.ts. */
  async reference() { return (await Promise.all(this.#libraries.filter(l => l.library.reference).map(async l => (await read(l.library.reference)).json()))).flat(); }

  /** Scratch-like blocks of the libraries: see `Block` in index.d.ts. */
  async blocks() { return (await Promise.all(this.#libraries.filter(l => l.library.blocks).map(async l => (await read(l.library.blocks)).json()))).flat(); }

  /** The files that come with the libraries this source uses: [{ path, library }]. */
  resourcesFor(files) {
    return this.#libraries.filter(l => l.manifest?.resources && mentions(files, l.manifest.packages))
      .flatMap(l => Object.keys(l.manifest.resources).map(path => ({ path, library: l.manifest.packages[0] })));
  }

  /** The bytes of a file that comes with a library, or null. */
  async resource(path) {
    await this.ready;
    const l = this.#libraries.find(l => l.library.resources && l.manifest.resources?.[path]);
    if (!l) return null;
    l.pack ??= read(l.library.resources).then(a => a.arrayBuffer()).catch(e => {
      l.pack = null;
      throw e;
    });
    return new Uint8Array((await l.pack).slice(...l.manifest.resources[path]));
  }

  /** Starts a compiled program. See `RunOptions` in index.d.ts. */
  async run(program, options = {}) {
    if (!program.ok) throw new Error("This program has errors");
    const own = new Map();
    await each(Object.entries(options.assets ?? {}), async ([path, from]) => own.set(path, await this.#asset(path, from)));
    const session = new Session(program, options, [own, ...program.used.map(l => l.assets)], program.used.map(l => ({ ...l.library, packages: l.manifest.packages, excluded: l.manifest.excluded ?? [], containers: l.manifest.containers })), Object.assign({}, ...program.used.map(l => l.manifest.services ?? {})));
    await session.start();
    return session;
  }

  /**
   * Everything a compiled program needs to run without the compiler, for an export: its JavaScript, the browser's part of
   * its libraries as text, and the files as bytes, first the program's own ones, then those of each library.
   */
  async pack(program, { assets = {}, folder = "", main = program.mains[0] } = {}) {
    if (!program.ok) throw new Error("This program has errors");
    const own = new Map();
    await each(Object.entries(assets), async ([path, from]) => own.set(path, await this.#asset(path, from)));
    const used = program.used, parts = await Promise.all(used.map(async ({ library }) => {
      if (!library.part || library.needsPart && !library.needsPart(program.js)) return null;
      return (await read(library.part)).text();
    }));
    return {
      js: program.js, jdk: program.jdk, sources: program.files, main, folder,
      services: Object.assign({}, ...used.map(l => l.manifest.services ?? {})),
      libraries: used.map((l, i) => ({ name: l.library.name, packages: l.manifest.packages, excluded: l.manifest.excluded ?? [], containers: l.manifest.containers, part: parts[i] })),
      files: [own, ...used.map(l => l.assets)].map(map => [...map].map(([path, { bytes }]) => [path, bytes])),
    };
  }

  #asset(path, from) {
    if (from instanceof Uint8Array) return loadAsset(path, from);
    if (from instanceof Blob) return from.arrayBuffer().then(b => loadAsset(path, new Uint8Array(b)));
    const url = new URL(from, document.baseURI).href;
    let asset = this.#assets.get(url);
    if (!asset) {
      asset = read(url).then(a => a.arrayBuffer()).then(b => loadAsset(path, new Uint8Array(b)));
      this.#assets.set(url, asset);
      asset.catch(() => this.#assets.delete(url));
    }
    return asset;
  }

  /** Ends the compiler. */
  close() {
    this.#worker?.terminate();
    this.#worker = null;
  }
}

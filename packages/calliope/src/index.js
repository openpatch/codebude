// The Calliope mini for the IDE. `Calliope` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
// The stage shows MakeCode's simulator. It gets the same program as a real Calliope, only compiled to JavaScript.
import { canUsb, chooseBoard, sendTo } from "./board.js";
import { fileName, listOf, readBlocks } from "./project.js";
import { simulatorFiles } from "./simulator-page.js";

/** A worker may only come from the page's own origin: from elsewhere, a small local one imports it. */
function openWorker() {
  const here = new URL(import.meta.url);
  // written like this, bundlers know that it is a worker, and take along what it needs
  if (here.origin === location.origin) return new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  return new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL("./worker.js", here).href)};`], { type: "text/javascript" })), { type: "module" });
}
/** One compiler is enough for a whole page. */
const compiler = {
  worker: null, waiting: new Map(), next: 0,
  ask(task, data) {
    if (!this.worker) {
      const mine = this.worker = openWorker();
      mine.onmessage = ({ data: { id, result, failure } }) => {
        const w = this.waiting.get(id);
        this.waiting.delete(id);
        clearTimeout(w?.timer);
        if (failure === undefined) w?.yes(result);
        else w?.no(new Error(failure));
      };
      mine.onerror = e => { if (mine === this.worker) this.close(e.message || "The compiler could not start"); };
    }
    return new Promise((yes, no) => {
      const id = ++this.next;
      this.waiting.set(id, { yes, no, timer: setTimeout(() => this.close("timeout"), 120000) });
      this.worker.postMessage({ id, task, data });
    });
  },
  close(why) {
    this.worker?.terminate();
    this.worker = null;
    const all = [...this.waiting.values()];
    this.waiting.clear();
    for (const { no, timer } of all) {
      clearTimeout(timer);
      no(new Error(why));
    }
  },
};

const kept = new Map();
/** Something that is loaded once; after a failure the next one tries again. */
const once = (name, get) => {
  if (!kept.has(name)) kept.set(name, get().catch(e => {
    kept.delete(name);
    throw e;
  }));
  return kept.get(name);
};
async function get(url, kind) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return answer[kind]();
}
/** The blocks in one language. The editor and the compiler use the same. */
export const blocksIn = isGerman => once(isGerman ? "de" : "en", async () => {
  const [{ make }, target, apis, strings] = await Promise.all([
    import("./blocks.js"), get(new URL("./target.json", import.meta.url).href, "json"),
    get(isGerman ? new URL("./apis-de.json", import.meta.url).href : new URL("./apis-en.json", import.meta.url).href, "json"),
    isGerman ? get(new URL("./strings-de.json", import.meta.url).href, "json") : {},
  ]);
  return make().start({ target, apis, strings, language: isGerman ? "de" : "en" });
});
const simulator = () => once("simulator", () => get(new URL("./simulator.txt", import.meta.url).href, "text"));

/** The blocks of a .hex file, made here or with MakeCode: { name, xml, others }, or null. `others`: libraries that are not here. */
export const openHex = bytes => compiler.ask("open", bytes);

const texts = {
  en: { broken: ["This file is damaged", "It holds no blocks that can be read."], unknown: ["Blocks from an extension", "This program uses blocks that Codebude does not have: "], failed: "The Calliope could not be loaded" },
  de: { broken: ["Diese Datei ist beschädigt", "Sie enthält keine lesbaren Blöcke."], unknown: ["Blöcke aus einer Erweiterung", "Dieses Programm benutzt Blöcke, die Codebude nicht hat: "], failed: "Der Calliope konnte nicht geladen werden" },
};
const isBlocks = path => /\.calliope$/i.test(path);

export default class Calliope {
  classes = []; ready; schema = {}; session = null; isGerman; #page; #made = new Map();

  /** `page`: a WebRunner of the IDE. The simulator runs in its frame, which has no origin. */
  constructor({ isGerman, page }) {
    this.isGerman = isGerman;
    this.#page = page;
    this.ready = blocksIn(isGerman()).then(() => { });
  }
  findTests() { return []; }
  usesStage() { return true; }
  mainOf(files, current) { return isBlocks(current ?? "") && current in files ? current : Object.keys(files).find(p => /(^|\/)main\.calliope$/i.test(p)) ?? Object.keys(files)[0] ?? null; }

  /** What a file means: { xml, ts, run, problems: [{ line, title, about }] }. `run` is missing if it cannot run. */
  async #make(text) {
    const T = texts[this.isGerman() ? "de" : "en"], blocks = await blocksIn(this.isGerman());
    let xml;
    try { xml = readBlocks(text); } catch { return { problems: [{ line: 1, title: T.broken[0], about: T.broken[1] }] }; }
    const unknown = blocks.unknown(xml), order = listOf(xml), lineOf = id => Math.max(1, order.indexOf(id) + 1);
    if (unknown.length) return { problems: [{ line: 1, title: T.unknown[0], about: T.unknown[1] + unknown.join(", ") }] };
    const { ts, problems, blockAt } = await blocks.compileText(xml), made = await compiler.ask("compile", { name: "Codebude", xml, ts, isNative: false });
    return { xml, ts, run: made.run, problems: [...problems.map(p => ({ line: lineOf(p.id), title: p.text, about: "" })), ...made.problems.map(p => ({ line: lineOf(blockAt(p.line)), title: p.text, about: "" }))] };
  }
  /** The last few are kept: running asks for the same as checking. */
  make(text) {
    const key = `${this.isGerman()} ${text}`;
    if (!this.#made.has(key)) {
      this.#made.set(key, this.#make(text).catch(e => {
        this.#made.delete(key);
        throw e;
      }));
      if (this.#made.size > 8) this.#made.delete(this.#made.keys().next().value);
    }
    return this.#made.get(key);
  }
  async compile(files) {
    const messages = [], mains = [];
    for (const [file, text] of Object.entries(files)) {
      const { run, problems } = await this.make(text);
      if (run) mains.push(file);
      for (const p of problems) messages.push({ file, line: p.line, column: 1, text: p.title, title: p.title, about: p.about, error: true, imports: [], fixes: [] });
    }
    await simulator();
    return { ok: mains.length > 0, files, mains, tests: [], classes: [], diagram: null, messages };
  }
  open(options) {
    const session = this.#page.open({ ...options, isBare: true, isClear: true }), show = session.show.bind(session), refresh = session.refresh.bind(session);
    let main = null;
    const filesFor = async files => {
      const { run } = await this.make(String(files.get(main) ?? ""));
      return run ? simulatorFiles(await simulator(), run, this.isGerman()) : null;
    };
    const begin = (files, then) => filesFor(files).then(made => { if (made && session.state === "running") then(made); }, e => {
      console.error(e);
      options.onProblem?.({ kind: "err", text: texts[this.isGerman() ? "de" : "en"].failed });
      session.stop();
    });
    session.show = (files, path) => {
      main = path;
      begin(files, made => show(made, "index.html"));
    };
    session.refresh = files => { begin(files, refresh); };
    return this.session = session;
  }
  /** The program as a file for the Calliope's drive: { name, hex, hexes }, or { problem: [title, about] }. Its blocks are in there too: MakeCode can open it. */
  async program(text, name) {
    const { xml, ts, run, problems } = await this.make(text);
    if (!run) return { problem: [problems[0].title, problems[0].about] };
    const made = await compiler.ask("compile", { name, xml, ts, isNative: true });
    return made.hex ? { name: fileName(name), hex: made.hex, hexes: made.hexes } : { problem: [made.problems[0].text, ""] };
  }
  get canUsb() { return canUsb(); }
  /** Sends the program over the USB cable and starts it; has to be called from a click. `onProgress(part)`: from 0 to 1. Resolves to { problem } or {}; throws a BoardError. */
  async transfer(text, name, onProgress) {
    // the browser asks only right after the click, so this comes before compiling
    const board = await chooseBoard(), { hexes, problem } = await this.program(text, name);
    if (problem) return { problem };
    await sendTo(board, hexes, onProgress);
    return {};
  }

  explain() { return ""; }
  async complete() { return null; }
  async describe() { return null; }
  async usages() { return null; }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

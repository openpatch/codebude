// Typst for the IDE. `Typst` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { functions, settings, symbols } from "./names.js";
import { explain } from "./texts.js";

/** A worker may only come from the page's own origin: from elsewhere, a small local one imports it. */
function openWorker() {
  const here = new URL(import.meta.url);
  // written like this, bundlers know that it is a worker, and take along what it needs
  if (here.origin === location.origin) return new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  return new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL("./worker.js", here).href)};`], { type: "text/javascript" })), { type: "module" });
}
/** One compiler is enough for a whole page. It is ended when a document takes too long. */
const compiler = {
  worker: null, waiting: new Map(), next: 0, isWarm: false,
  ask(task, data = {}) {
    if (!this.worker) {
      const mine = this.worker = openWorker();
      this.isWarm = false;
      mine.onmessage = ({ data: { id, result, failure } }) => {
        const w = this.waiting.get(id);
        this.waiting.delete(id);
        clearTimeout(w?.timer);
        this.isWarm = true;
        if (failure === undefined) w?.yes(result);
        else w?.no(new Error(failure));
      };
      mine.onerror = e => { if (mine === this.worker) this.close(e.message || "Typst could not start"); };
    }
    return new Promise((yes, no) => {
      const id = ++this.next;
      this.waiting.set(id, { yes, no, timer: setTimeout(() => this.close("timeout"), this.isWarm ? 20000 : 120000) });
      this.worker.postMessage({ id, task, ...data });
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

const isTypst = path => /\.typ$/i.test(path);

/** The pages of a document, each as a picture of its own. */
function pagesOf(svg) {
  const all = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, shared = [...all.children].filter(e => e.localName === "defs" || e.localName === "style"), pages = [...all.children].filter(e => e.localName === "g" && e.classList.contains("typst-page"));
  for (const e of all.querySelectorAll("foreignObject, script")) e.remove();
  const text = new XMLSerializer(), common = shared.map(e => text.serializeToString(e)).join("") + "<style>.pseudo-link { fill: transparent; }</style>";
  return pages.map(p => {
    const width = Number(p.getAttribute("data-page-width")), height = Number(p.getAttribute("data-page-height"));
    p.removeAttribute("transform");
    return { width, height, url: URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${common}${text.serializeToString(p)}</svg>`], { type: "image/svg+xml" })) };
  });
}

const style = `
.typst { flex: 1; min-height: 0; width: 100%; align-self: stretch; overflow: auto; box-sizing: border-box; padding: 16px; background: var(--canvas, var(--panel, #e9eeec)); }
.typst img { display: block; width: 100%; max-width: 900px; height: auto; margin: 0 auto 16px; background: #fff; box-shadow: 0 1px 6px rgb(0 0 0 / .25); }`;

class Session {
  paused = false; state = "running"; stack = [];
  #runner; #options; #box = Object.assign(document.createElement("div"), { className: "typst", tabIndex: 0 }); #main; #pages = []; #turn = 0;

  constructor(runner, options) {
    this.#runner = runner;
    this.#options = options;
    this.#box.append(Object.assign(document.createElement("style"), { textContent: style }));
  }
  async show(files, main) {
    this.#main = main;
    const mine = ++this.#turn;
    let answer;
    try { answer = await this.#runner.compiled(files, main); } catch (e) {
      if (this.state === "running" && mine === this.#turn) {
        this.#options.onProblem?.({ kind: "err", text: e.message === "timeout" ? this.#runner.isGerman() ? "Das hat zu lange gedauert und wurde beendet." : "This took too long, so it was ended." : e.message });
        this.#end("error");
      }
      return;
    }
    if (this.state !== "running" || mine !== this.#turn) return;
    for (const m of answer.messages.filter(m => m.isError)) {
      const said = explain(m, this.#runner.isGerman());
      this.#options.onProblem?.({ kind: "err", text: said.text, file: m.package ? null : said.file, line: said.line });
      this.#options.onProblem?.({ kind: "note", text: `${said.title}. ${said.about}`.trim() });
    }
    if (answer.svg) {
      const old = this.#pages, pages = this.#pages = pagesOf(answer.svg), before = [...this.#box.querySelectorAll("img")];
      const images = await Promise.all(pages.map(async (p, i) => {
        const image = new Image(p.width, p.height);
        image.src = p.url;
        image.alt = `${i + 1} / ${pages.length}`;
        await image.decode().catch(() => { });
        return image;
      }));
      // the new pages take the places of the old ones, so that nothing jumps
      images.forEach((image, i) => before[i] ? before[i].replaceWith(image) : this.#box.append(image));
      for (const image of before.slice(images.length)) image.remove();
      for (const p of old) URL.revokeObjectURL(p.url);
      this.#options.onPage?.(this.#runner.isGerman() ? `${pages.length} ${pages.length === 1 ? "Seite" : "Seiten"}` : `${pages.length} ${pages.length === 1 ? "page" : "pages"}`);
    }
    if (!this.#box.isConnected && this.state === "running") this.#options.onScreen?.(this.#box, { width: 4, height: 3 });
  }
  refresh(files) {
    this.#options.onClear?.();
    this.show(files, files.has(this.#main) ? this.#main : this.#runner.mainOf(Object.fromEntries([...files].filter(([p]) => isTypst(p))), null));
  }
  /** The first page, small. */
  async picture(width) {
    const [first] = this.#pages;
    if (!first) return null;
    const image = new Image(), canvas = document.createElement("canvas"), g = canvas.getContext("2d");
    image.src = first.url;
    await image.decode();
    Object.assign(canvas, { width, height: Math.round(Math.min(first.height / first.width, 3 / 4) * width) });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, 0, 0, width, width * first.height / first.width);
    return canvas.toDataURL("image/jpeg", 0.85);
  }
  #end(state) {
    if (this.state !== "running") return;
    this.state = state;
    this.#options.onEnd?.(state);
  }
  stop() { this.#end("stopped"); }
  dispose() {
    this.stop();
    this.#box.remove();
    for (const p of this.#pages) URL.revokeObjectURL(p.url);
  }
  setBreakpoints() { return {}; }
  objects() { return { objects: [] }; }
  variables() { return []; }
  pause() { }
  resume() { }
  toggleDebug() { }
}

export default class Typst {
  classes = []; ready; isGerman; #contents; #last = null;

  /** `contents()`: all files of the project, Map of path to text or bytes. */
  constructor({ isGerman, contents, packages = () => null }) {
    // addresses as the page has them; the worker is somewhere else
    this.packages = () => Object.fromEntries(Object.entries(packages() ?? {}).map(([name, url]) => [name, new URL(url, document.baseURI).href]));
    this.isGerman = isGerman;
    this.#contents = contents;
    this.ready = compiler.ask("start");
    this.ready.catch(() => { });
  }
  findTests() { return []; }
  usesStage() { return true; }
  mainOf(files, current) {
    const all = Object.keys(files);
    return all.includes("main.typ") ? "main.typ" : all.includes(current) ? current : all[0] ?? null;
  }
  /** Compiling the same files again costs nothing. */
  compiled(files, main) {
    const key = [...files].map(([p, c]) => [p, typeof c === "string" ? c : c.length]), text = JSON.stringify([main, key]);
    if (this.#last?.text !== text) {
      const result = compiler.ask("show", { files: [...files], main, packages: this.packages() });
      this.#last = { text, result };
      result.catch(() => { if (this.#last?.result === result) this.#last = null; });
    }
    return this.#last.result;
  }
  async compile(files) {
    const main = this.mainOf(files, null), none = { ok: true, files, mains: Object.keys(files), tests: [], classes: [], messages: [] };
    if (!main) return none;
    let messages = [];
    try { ({ messages } = await this.compiled(await this.#contents(), main)); } catch (e) { if (e.message !== "timeout") throw e; }
    return { ...none, messages: messages.filter(m => m.isError && !m.package).map(m => explain(m, this.isGerman())) };
  }
  /** The document as PDF, or null if it has errors. */
  async pdf(files) { return (await compiler.ask("pdf", { files: [...files], packages: this.packages(), main: this.mainOf(Object.fromEntries([...files].filter(([p]) => isTypst(p))), null) })).pdf; }
  explain() { return ""; }
  open(options) { return new Session(this, options); }

  /** Names after # and in brackets, own ones first; labels after @; words of formulas. */
  async complete(files, file, position) {
    const text = files[file] ?? "", before = text.slice(Math.max(0, position - 400), position), all = Object.values(files).join("\n"), own = [...new Set([...all.matchAll(/#?let\s+([\w-]+)/g)].map(m => m[1]))];
    const label = /@([\w:.-]*)$/.exec(before);
    if (label) return { from: position - label[1].length, items: [...new Set([...all.matchAll(/<([\w:.-]+)>/g)].map(m => m[1]))].map(l => ({ label: l, type: "constant" })) };
    const line = before.slice(before.lastIndexOf("\n") + 1), word = /[\p{L}_][\p{L}\w.-]*$/u.exec(before)?.[0] ?? "", from = position - word.length, start = before.slice(0, before.length - word.length);
    const offer = list => list.map(([name, rest, en, de]) => {
      const at = rest.indexOf("§"), insert = name + rest.replace("§", "");
      return { label: name, type: /^(let|set|show|if|for|while|import|include)$/.test(name) ? "keyword" : "function", detail: this.isGerman() ? de : en, insert, cursor: at < 0 ? insert.length : name.length + at };
    });
    const mine = own.map(n => ({ label: n, type: "variable", detail: "#let" }));
    // in a formula
    if ((line.replace(/\\\$/g, "").match(/\$/g)?.length ?? 0) % 2) return word.length < 2 ? null : { from, items: [...symbols.map(s => ({ label: s, type: "constant" })), ...mine] };
    if (/#$/.test(start)) return { from, items: [...mine, ...offer(functions)] };
    const call = /(?:#|\b)(?:set\s+)?([\w.]+)\((?:[^()]|\([^()]*\))*$/.exec(before);
    if (call && /[(,]\s*$/.test(start)) return { from, items: [...(settings[call[1]] ?? []).map(n => ({ label: n, type: "property", insert: n + ": ", cursor: n.length + 2 })), ...mine, ...word ? offer(functions.filter(f => !/^ /.test(f[1]))) : []] };
    if (/#(set|show)\s+$/.test(start)) return { from, items: Object.keys(settings).map(n => ({ label: n, type: "function", insert: n + "()", cursor: n.length + 1 })) };
    return null;
  }
  async info() { return ""; }
  async describe() { return null; }
  async usages() { return null; }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

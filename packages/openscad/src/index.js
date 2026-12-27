// OpenSCAD and PythonSCAD for the IDE. `OpenScad` and `PythonScad` have the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { names, settings } from "./names.js";
import { explain, explainCrash } from "./python-texts.js";
import { isMistake, texts, told } from "./texts.js";

/** A worker may only come from the page's own origin: from elsewhere, a small local one imports it. */
function openWorker() {
  const here = new URL(import.meta.url);
  // written like this, bundlers know that it is a worker, and take along what it needs
  if (here.origin === location.origin) return new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  return new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL("./worker.js", here).href)};`], { type: "text/javascript" })), { type: "module" });
}
/** One is enough for a whole page. It is ended when a model takes too long. */
const machine = {
  worker: null, waiting: new Map(), next: 0, since: 0,
  ask(task, data = {}) {
    if (!this.worker) {
      const mine = this.worker = openWorker();
      mine.onmessage = ({ data: { id, result, failure } }) => {
        const w = this.waiting.get(id);
        this.waiting.delete(id);
        this.since = Date.now();
        // the next one begins only now
        for (const other of this.waiting.values()) other.wait();
        clearTimeout(w?.timer);
        failure === undefined ? w?.yes(result) : w?.no(new Error(failure));
      };
      mine.onerror = e => { if (mine === this.worker) this.close(e.message || "OpenSCAD could not start"); };
    }
    return new Promise((yes, no) => {
      const id = ++this.next, w = { yes, no, timer: 0, wait: () => {
        clearTimeout(w.timer);
        w.timer = setTimeout(() => this.close("timeout"), 60000);
      } };
      if (!this.waiting.size) this.since = Date.now();
      this.waiting.set(id, w);
      w.wait();
      this.worker.postMessage({ id, task, ...data });
    });
  },
  /** Whether a model has kept it busy for `ms`: a program may never end. */
  isStuck(ms) { return this.waiting.size > 0 && Date.now() - this.since > ms; },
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
let view = null;
const loadView = () => view ??= import("./view.js").catch(e => {
  view = null;
  throw e;
});
const pictureOf = svg => {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  return image;
};

const style = `
.openscad { flex: 1; min-height: 0; width: 100%; align-self: stretch; display: flex; flex-direction: column; box-sizing: border-box; background: var(--canvas, var(--panel, #e9eeec)); }
.openscad .model { position: relative; flex: 1; min-height: 240px; overflow: hidden; }
.openscad .model canvas { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; outline: 0; touch-action: none; cursor: grab; }
.openscad .model canvas:active { cursor: grabbing; }
.openscad .model canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--accent, #007864); }
.openscad .model img { position: absolute; inset: 24px; width: calc(100% - 48px); height: calc(100% - 48px); object-fit: contain; }
.openscad .model p { position: absolute; inset: auto 0 40%; margin: 0; padding: 0 20px; text-align: center; color: var(--soft, #555); }
.openscad .model small { position: absolute; left: 10px; bottom: 6px; color: var(--soft, #555); pointer-events: none; }
.openscad [hidden] { display: none; }
.openscad .tools { flex: none; display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 8px; background: var(--background, #fff); border-bottom: 1px solid var(--line, #ccc); }
.openscad .tools i { flex: 1; }
.openscad button { min-height: 32px; padding: 0 10px; border: 1px solid var(--line, #ccc); border-radius: 6px; background: var(--background, #fff); color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.openscad button:hover { background: var(--hover, #eee); }
.openscad .values { flex: none; max-height: 40%; overflow: auto; margin: 0; padding: 8px 12px 12px; background: var(--background, #fff); border-top: 1px solid var(--line, #ccc); }
.openscad .values > div { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.openscad .values h3 { margin: 10px 0 2px; font-size: 14px; }
.openscad .values label { display: grid; grid-template-columns: minmax(80px, 2fr) 3fr 72px; align-items: center; gap: 4px 10px; min-height: 34px; font-size: 14px; }
.openscad .values input:not([type=range], [type=checkbox]), .openscad .values select { box-sizing: border-box; width: 100%; min-height: 30px; padding: 0 6px; border: 1px solid var(--line, #ccc); border-radius: 5px; background: var(--background, #fff); color: inherit; font: inherit; }
.openscad .values .wide { grid-column: 2 / 4; display: flex; gap: 4px; }
.openscad .values input[type=range] { width: 100%; accent-color: var(--accent, #007864); }
.openscad .values input[type=checkbox] { justify-self: start; width: 18px; height: 18px; accent-color: var(--accent, #007864); }
@media (pointer: coarse) { .openscad button { min-height: 40px; } .openscad .values label { min-height: 44px; } .openscad .values input, .openscad .values select { font-size: 16px; } }`;

const make = (name, props = {}, ...children) => {
  const e = Object.assign(document.createElement(name), props);
  e.append(...children);
  return e;
};

class Session {
  paused = false; state = "running"; stack = [];
  #runner; #options; #box; #model = make("div", { className: "model" }); #tools = make("div", { className: "tools" }); #values = make("form", { className: "values", hidden: true, onsubmit: e => e.preventDefault() }); #view = null; #main; #files; #turn = 0; #drawn = ""; #isFlat = null; #wait = 0;

  constructor(runner, options) {
    this.#runner = runner;
    this.#options = options;
    this.#box = make("div", { className: "openscad" }, make("style", { textContent: style }), this.#tools, this.#model, this.#values);
    this.#box.focus = () => this.#model.querySelector("canvas")?.focus({ preventScroll: true });
  }
  get #T() { return texts[this.#runner.isGerman() ? "de" : "en"]; }
  async show(files, main) {
    this.#files = files;
    this.#main = main;
    const mine = ++this.#turn, isMine = () => this.state === "running" && mine === this.#turn, T = this.#T;
    let answer, View;
    try { [answer, { View }] = await Promise.all([this.#runner.built(files, main), loadView()]); } catch (e) {
      if (isMine() && e.message !== "stopped") {
        this.#options.onProblem?.({ kind: "err", text: e.message === "timeout" ? T.slow : e.message });
        this.#end("error");
      }
      return;
    }
    if (!isMine()) return;
    for (const m of this.#runner.told(answer)) {
      const at = files.has(m.file) ? { file: m.file, line: m.line } : {};
      if (m.kind === "echo") this.#options.onProblem?.({ kind: "out", text: m.text });
      else if (m.kind === "error") this.#options.onProblem?.({ kind: "err", text: m.title, ...at });
      else this.#options.onProblem?.({ kind: "note", text: `${m.title}${m.line ? ` (${m.file}, ${this.#runner.isGerman() ? "Zeile" : "line"} ${m.line})` : ""}` });
      if (m.kind === "error" && m.about) this.#options.onProblem?.({ kind: "note", text: m.about });
    }
    if (answer.isCrash) this.#options.onProblem?.({ kind: "err", text: T.crash });
    if (!this.#box.isConnected) this.#options.onScreen?.(this.#box, { width: 4, height: 3 });
    this.#drawValues(answer.values);
    // with a mistake in the code, the last model stays to be seen
    if (!answer.parts && !answer.flat && !answer.isEmpty) return;
    this.#model.querySelectorAll("p, img, small").forEach(e => e.remove());
    if (answer.parts?.length) {
      if (!this.#view) {
        this.#view = new View();
        this.#view.canvas.setAttribute("aria-label", T.model);
        this.#model.prepend(this.#view.canvas);
        this.#view.follow(this.#model);
      }
      this.#view.show(answer.parts);
      this.#model.append(make("small", { textContent: T.grid(this.#view.step) }));
    }
    if (this.#view) this.#view.canvas.hidden = !answer.parts?.length;
    if (answer.flat) this.#model.append(Object.assign(pictureOf(answer.flat), { alt: "" }));
    else if (!answer.parts?.length) this.#model.append(make("p", { textContent: T.empty }));
    this.#drawTools(answer.parts?.length ? "solid" : answer.flat ? "flat" : "none");
  }
  #drawTools(kind) {
    if (this.#isFlat === kind) return;
    this.#isFlat = kind;
    const T = this.#T, button = (text, title, onclick) => make("button", { type: "button", textContent: text, title, onclick });
    this.#tools.hidden = kind === "none";
    this.#tools.replaceChildren(...kind === "solid" ? ["all", "front", "right", "top"].map(s => button(...T[s], () => this.#view.look(s))) : [], make("i"), ...(kind === "solid" ? ["stl", "3mf"] : ["svg", "dxf"]).map(k => button(k.toUpperCase(), T.save(k), () => this.#save(k))));
  }
  async #save(kind) {
    const bytes = await this.#runner.export(this.#files, kind, this.#main).catch(() => null);
    if (!bytes) return;
    const link = make("a", { href: URL.createObjectURL(new Blob([bytes])), download: this.#main.split("/").at(-1).replace(/\.\w+$/, "") + "." + kind });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  /** A slider or a field for each variable at the top of the file. */
  #drawValues(all) {
    const T = this.#T, given = this.#runner.given(this.#main), now = JSON.stringify([all, T.values]);
    if (now === this.#drawn) return;
    this.#drawn = now;
    this.#values.hidden = !all.length;
    const again = make("button", { type: "button", textContent: T.again, hidden: !Object.keys(given).length, onclick: () => {
      for (const n in given) delete given[n];
      this.#drawn = "";
      this.#drawValues(all);
      this.#again();
    } });
    const field = p => {
      const value = given[p.name] ?? p.initial, set = v => {
        if (JSON.stringify(v) === JSON.stringify(p.initial)) delete given[p.name];
        else given[p.name] = v;
        again.hidden = !Object.keys(given).length;
        clearTimeout(this.#wait);
        this.#wait = setTimeout(() => this.#again(), 120);
      };
      const number = (v, change) => make("input", { type: "number", value: v, step: p.step ?? "any", ...p.min === undefined ? {} : { min: p.min }, ...p.max === undefined ? {} : { max: p.max }, oninput: e => { if (e.target.value !== "" && Number.isFinite(e.target.valueAsNumber)) change(e.target.valueAsNumber); } });
      const row = (...fields) => make("label", { title: p.name }, make("span", { textContent: p.caption || p.name }), ...fields), wide = (...fields) => row(make("span", { className: "wide" }, ...fields));
      if (p.options?.length) return wide(make("select", { onchange: e => set(p.options[e.target.selectedIndex].value) }, ...p.options.map(o => new Option(o.name, o.value, false, o.value === value))));
      if (p.type === "boolean") return wide(make("input", { type: "checkbox", checked: value, onchange: e => set(e.target.checked) }));
      if (Array.isArray(value)) return wide(...value.map((v, i) => number(v, x => set((given[p.name] ?? p.initial).map((old, k) => k === i ? x : old)))));
      if (p.type !== "number") return wide(make("input", { type: "text", value, maxLength: p.maxLength ?? 1000, oninput: e => set(e.target.value) }));
      if (p.max === undefined) return wide(number(value, set));
      const slider = make("input", { type: "range", min: p.min ?? 0, max: p.max, step: p.step ?? "any", value, oninput: () => {
        exact.value = slider.value;
        set(slider.valueAsNumber);
      } }), exact = number(value, v => {
        slider.value = v;
        set(v);
      });
      exact.ariaLabel = p.caption || p.name;
      return row(slider, exact);
    };
    const groups = Map.groupBy(all, p => p.group);
    this.#values.replaceChildren(make("div", {}, make("b", { textContent: T.values }), again), ...[...groups].flatMap(([name, list]) => [...groups.size > 1 && name !== "Parameters" ? [make("h3", { textContent: name })] : [], ...list.map(field)]));
  }
  #again() {
    if (this.state !== "running") return;
    this.#options.onClear?.();
    this.show(this.#files, this.#main);
  }
  refresh(files) {
    this.#options.onClear?.();
    this.show(files, files.has(this.#main) ? this.#main : this.#runner.mainIn(files));
  }
  async picture(width) {
    const flat = this.#model.querySelector("img");
    if (!flat) return this.#view?.picture(width) ?? null;
    const c = make("canvas", { width, height: Math.round(width * 3 / 4) }), g = c.getContext("2d");
    await flat.decode();
    const by = Math.min(c.width / flat.naturalWidth, c.height / flat.naturalHeight) * 0.9, [w, h] = [flat.naturalWidth * by, flat.naturalHeight * by];
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(flat, (c.width - w) / 2, (c.height - h) / 2, w, h);
    return c.toDataURL("image/jpeg", 0.85);
  }
  #end(state) {
    if (this.state !== "running") return;
    this.state = state;
    clearTimeout(this.#wait);
    this.#options.onEnd?.(state);
  }
  stop() {
    if (machine.isStuck(1500)) machine.close("stopped");
    this.#end("stopped");
  }
  dispose() {
    this.stop();
    this.#box.remove();
    this.#view?.dispose();
    this.#view = null;
  }
  setBreakpoints() { return {}; }
  objects() { return { objects: [] }; }
  variables() { return []; }
  pause() { }
  resume() { }
  toggleDebug() { }
}

export default class OpenScad {
  engine = "openscad"; main = "main.scad"; source = /\.scad$/i;
  classes = []; ready; isGerman; #contents; #last = null; #given = new Map(); #due = null;

  /** `contents()`: all files of the project, Map of path to text or bytes. */
  constructor({ isGerman, contents }) {
    this.isGerman = isGerman;
    this.#contents = contents;
    this.ready = this.start();
    this.ready.catch(() => { });
  }
  start() { return machine.ask("start", { engine: this.engine }); }
  /** What a run has said: [{ kind, text, file, line, title, about }]. */
  told({ lines }) { return told(lines, this.isGerman()); }
  /** The user wants no longer to wait. */
  cancel() { if (machine.isStuck(0)) machine.close("stopped"); }
  findTests() { return []; }
  mainOf(files, current) {
    const all = Object.keys(files);
    return all.includes(this.main) ? this.main : all.includes(current) ? current : all[0] ?? null;
  }
  mainIn(files) { return this.mainOf(Object.fromEntries([...files].filter(([p]) => this.source.test(p))), null); }
  /** What the user has set with the sliders, by the file it is for. */
  given(main) {
    if (!this.#given.has(main)) this.#given.set(main, {});
    return this.#given.get(main);
  }
  forget() { this.#given.clear(); }
  /** Building the same model again costs nothing. While one is being built, only the newest of the others waits. */
  built(files, main) {
    const given = { ...this.given(main) }, text = JSON.stringify([main, given, [...files].map(([p, c]) => [p, typeof c === "string" ? c : c.length])]);
    if (this.#last?.text === text) return this.#last.result;
    const before = this.#last?.result, mine = {};
    this.#due = mine;
    const result = (async () => {
      const isStuck = setTimeout(() => { if (machine.isStuck(4000)) machine.close("stopped"); }, 4000);
      await before?.catch(() => { });
      clearTimeout(isStuck);
      // meanwhile somebody has typed on: the answer to that is the one to show
      if (this.#due !== mine) return this.#last.result;
      return machine.ask("show", { engine: this.engine, files: [...files], main, given });
    })();
    this.#last = { text, result };
    result.catch(() => { if (this.#last?.result === result) this.#last = null; });
    return result;
  }
  async compile(files) {
    const main = this.mainOf(files, null), none = { ok: true, files, mains: Object.keys(files), tests: [], classes: [], messages: [] };
    if (!main) return none;
    let answer = { lines: [] };
    try { answer = await this.built(await this.#contents(), main); } catch (e) { if (!["timeout", "stopped"].includes(e.message)) throw e; }
    return { ...none, messages: this.told(answer).filter(m => isMistake(m) && m.file in files).map(m => ({ column: 1, error: true, imports: [], fixes: [], ...m })) };
  }
  /** The model as file; null if there is none. */
  export(files, kind = "stl", main = this.mainIn(files)) { return machine.ask("export", { engine: this.engine, files: [...files], main, given: this.given(main), kind }); }
  /** A picture to compare models with; `like`: what an earlier call has answered, seen from the same place. Without what the sliders say. */
  async capture(files, { like = null } = {}) {
    const main = this.mainIn(files), [{ parts, flat }, { twoSides }] = await Promise.all([machine.ask("show", { engine: this.engine, files: [...files], main, given: {} }), loadView()]);
    if (parts?.length) {
      const { canvas, box } = twoSides(parts, 300, like?.box);
      return { canvas, width: canvas.width, height: canvas.height, box };
    }
    if (!flat) return null;
    const image = pictureOf(flat);
    await image.decode();
    const canvas = make("canvas", { width: 400, height: 400 }), g = canvas.getContext("2d"), [x, y, w, h] = /viewBox="([^"]+)"/.exec(flat)[1].split(/\s+/).map(Number), box = like?.box ?? { x: x - 1, y: y - 1, size: Math.max(w, h) + 2 }, by = 400 / box.size;
    if (box.middle) return null; // the other one is solid
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 400, 400);
    g.drawImage(image, (x - box.x) * by, (y - box.y) * by, w * by, h * by);
    return { canvas, width: 400, height: 400, box };
  }
  explain() { return ""; }
  open(options) { return new Session(this, options); }

  /** Forms and words, own ones first; in the brackets of a form its settings. */
  async complete(files, file, position) {
    const text = files[file] ?? "", before = text.slice(0, position), word = /[$\p{L}_][\p{L}\p{N}_]*$/u.exec(before)?.[0] ?? "", from = position - word.length, start = before.slice(0, from), isGerman = this.isGerman();
    if (/\/\/[^\n]*$/.test(start) || /<[^>\n]*$/.test(start)) return null;
    const all = Object.values(files).join("\n"), own = new Map();
    for (const m of all.matchAll(/\b(module|function)\s+(\w+)\s*\(([^)]*)\)/g)) own.set(m[2], { label: m[2], type: "function", detail: `(${m[3].replace(/\s+/g, " ")})`, insert: m[2] + "()" + (m[1] === "module" ? ";" : ""), cursor: m[2].length + 1 });
    for (const m of text.matchAll(/^[ \t]*(\$?\w+)\s*=(?!=)/gm)) if (!own.has(m[1])) own.set(m[1], { label: m[1], type: "variable" });
    own.delete(word);
    const call = /([$\w]+)\s*\(((?:[^()]|\([^()]*\))*)$/.exec(start), given = call && /(^|,)\s*$/.test(call[2]) ? (settings[call[1]] ?? []).map(n => ({ label: n, type: "property", insert: n + " = ", cursor: n.length + 3 })) : [];
    if (!word && !given.length) return null;
    const offer = names.map(([name, rest, en, de]) => {
      const at = rest.indexOf("§"), insert = name + rest.replace("§", "");
      return { label: name, type: /^ /.test(rest) || !rest ? "keyword" : "function", detail: isGerman ? de : en, insert, cursor: at < 0 ? insert.length : name.length + at };
    });
    return { from, items: [...given, ...own.values(), ...word ? offer.filter(o => !own.has(o.label)) : []] };
  }
  async info() { return ""; }
  async describe() { return null; }
  async usages() { return null; }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

/** The same with models that are written in Python. */
export class PythonScad extends OpenScad {
  engine = "pythonscad"; main = "main.py"; source = /\.py$/i;
  #names = null;

  // the fields above are set only after the constructor of OpenScad
  start() { return machine.ask("start", { engine: "pythonscad" }); }
  told({ lines, error }) {
    const found = super.told({ lines });
    if (!error) return found;
    const { file, line, column, kind, error: text } = error;
    if (kind === "syntax") found.push({ ...explain({ file, line, column, kind, text }, {}, this.isGerman()), kind: "error" });
    else found.push({ kind: "error", text, title: text, file, line, column, about: explainCrash(text, this.isGerman()) });
    return found;
  }
  async complete(files, file, position) {
    const text = files[file] ?? "", before = text.slice(0, position), word = /[\p{L}_][\p{L}\p{N}_]*$/u.exec(before)?.[0] ?? "", from = position - word.length, start = before.slice(0, from), line = start.slice(start.lastIndexOf("\n") + 1);
    if (/#/.test(line) || (line.match(/["']/g)?.length ?? 0) % 2 || /^\s*(from|import|def|class)\b/.test(line)) return null;
    this.#names ??= await fetch(new URL("./pythonscad-names.json", import.meta.url)).then(r => r.json());
    const { all, methods } = this.#names, offer = list => list.map(([label, signature, about]) => ({ label, type: "function", detail: signature, about, insert: label + "()", cursor: label.length + (signature === "()" ? 2 : 1) }));
    if (/\.$/.test(start)) {
      const owner = /([\w]+)\.$/.exec(start)?.[1];
      // the methods of a form: not those of a module or a number
      if (owner && (/^\d/.test(owner) || new RegExp(`^\\s*import\\s[^\\n]*\\b${owner}\\b`, "m").test(text))) return null;
      return { from, items: offer(methods) };
    }
    if (!word) return null;
    const call = /(\.?)(\w+)\(((?:[^()]|\([^()]*\))*)$/.exec(start), known = call && (call[1] ? methods : all).find(n => n[0] === call[2]);
    const given = known && /(^|,)\s*$/.test(call[3]) ? [...known[1].matchAll(/(\w+) = /g)].map(m => ({ label: m[1], type: "property", insert: m[1] + "=", cursor: m[1].length + 1 })) : [];
    return { from, items: [...given, ...offer(all.filter(n => !new RegExp(`^\\s*def ${n[0]}\\b`, "m").test(text)))] };
  }
}

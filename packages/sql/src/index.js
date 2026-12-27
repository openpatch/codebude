// SQL for the IDE. `Sql` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { explain, texts } from "./texts.js";

/** A worker may only come from the page's own origin: from elsewhere, a small local one imports it. */
function openWorker() {
  const here = new URL(import.meta.url);
  // written like this, bundlers know that it is a worker, and take along what it needs
  if (here.origin === location.origin) return new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  return new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL("./worker.js", here).href)};`], { type: "text/javascript" })), { type: "module" });
}

class Database {
  #worker = null; #waiting = new Map(); #next = 0; #isWarm = false;

  /** `limit`: milliseconds after which the worker is ended; the first question also loads SQLite. */
  ask(task, data = {}, limit = 10000) {
    if (!this.#worker) {
      const mine = this.#worker = openWorker();
      mine.onmessage = ({ data: { id, result, failure } }) => {
        const { yes, no } = this.#waiting.get(id) ?? {};
        this.#waiting.delete(id);
        if (failure === undefined) yes?.(result);
        else no?.(new Error(failure));
      };
      mine.onerror = e => {
        if (mine === this.#worker) this.close(new Error(e.message || "SQLite could not start"));
      };
    }
    return new Promise((yes, no) => {
      const id = ++this.#next, timer = setTimeout(() => this.close(new Error("timeout")), limit + (this.#isWarm ? 0 : 30000));
      const over = f => v => {
        clearTimeout(timer);
        f(v);
      };
      this.#waiting.set(id, { yes: over(v => {
        this.#isWarm = true;
        yes(v);
      }), no: over(no) });
      this.#worker.postMessage({ id, task, ...data });
    });
  }
  close(why = new Error("closed")) {
    this.#worker?.terminate();
    this.#worker = null;
    const all = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const { no } of all) no(why);
  }
}

const isSetup = path => /(^|\/)setup\.sql$/i.test(path);
const toText = bytes => typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes);
/** What every run begins with. `files`: Map of path to text or bytes. */
function baseOf(files) {
  const paths = [...files.keys()].sort(), database = paths.find(p => /\.(db|sqlite3?|db3)$/i.test(p) && typeof files.get(p) !== "string" && files.get(p).length), setup = paths.find(isSetup);
  return {
    database: database ? files.get(database) : null,
    tables: paths.filter(p => /\.csv$/i.test(p)).map(p => [p.split("/").at(-1).replace(/\.csv$/i, ""), toText(files.get(p))]),
    setup: setup ? { path: setup, text: toText(files.get(setup)) } : null,
  };
}

const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};
const style = `
.sql { flex: 1; min-height: 0; width: 100%; align-self: stretch; overflow: auto; padding: 12px; box-sizing: border-box; background: var(--canvas, var(--panel, #f1f3f2)); color: var(--text, #222); font: 14px/1.45 var(--font, system-ui, sans-serif); text-align: left; outline: none; }
.sql section { margin: 0 0 12px; border: 1px solid var(--line, #ddd); border-radius: var(--radius, 8px); background: var(--background, #fff); overflow: hidden; }
.sql section:last-child { margin: 0; }
.sql header { padding: 9px 12px; }
.sql h3 { margin: 0 0 4px; font: 600 14px/1.4 inherit; font-size: 14px; }
.sql .code { all: unset; display: block; box-sizing: border-box; width: 100%; cursor: pointer; color: var(--soft, #555); font: 12.5px/1.5 var(--code-font, ui-monospace, Consolas, monospace); white-space: pre-wrap; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.sql .code:hover { color: var(--text, #222); }
.sql .code:focus-visible, .sql .copy:focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: 2px; border-radius: 3px; }
.sql .code b { font-weight: 600; color: var(--keyword, #8250df); }
.sql .code i { font-style: normal; color: var(--string, #22863a); }
.sql .code u { text-decoration: none; color: var(--number, #b45309); }
.sql .scroll { overflow: auto; max-height: min(440px, 70vh); border-top: 1px solid var(--line, #ddd); }
.sql table { border-collapse: separate; border-spacing: 0; width: auto; min-width: 100%; font: 13px/1.5 var(--code-font, ui-monospace, Consolas, monospace); font-variant-numeric: tabular-nums; }
.sql :is(th, td) { width: auto; border: 0; padding: 5px 14px; vertical-align: top; border-bottom: 1px solid color-mix(in srgb, var(--line, #ddd) 60%, transparent); text-align: left; white-space: pre; max-width: 44ch; overflow: hidden; text-overflow: ellipsis; }
.sql th { position: sticky; top: 0; background: var(--panel, #f5f5f5); border-bottom-color: var(--line, #ddd); font-weight: 600; }
.sql tr:last-child td { border-bottom: 0; }
.sql tbody tr:hover td, .sql tbody tr:hover::after { background: var(--hover, #eee); }
.sql :is(th, td).number { text-align: right; }
/* the columns stay together, the rest of the row is empty */
.sql tr::after { content: ""; display: table-cell; width: 100%; padding: 5px 0; vertical-align: top; border-bottom: 1px solid color-mix(in srgb, var(--line, #ddd) 60%, transparent); }
.sql thead tr::after { position: sticky; top: 0; background: var(--panel, #f5f5f5); border-bottom-color: var(--line, #ddd); }
.sql tr:last-child::after { border-bottom: 0; }
.sql thead tr:last-child::after { border-bottom: 1px solid var(--line, #ddd); }
.sql td.null { color: var(--soft, #666); font-style: italic; }
.sql footer { display: flex; align-items: center; gap: 12px; min-height: 32px; padding: 2px 6px 2px 14px; border-top: 1px solid var(--line, #ddd); color: var(--soft, #555); font-size: 13px; }
.sql .copy { all: unset; margin-left: auto; padding: 3px 10px; border-radius: 6px; cursor: pointer; }
.sql .copy:hover { background: var(--hover, #eee); color: var(--text, #222); }
.sql .did { margin: 0; padding: 0 12px 9px; }
.sql .did::before { content: "✓"; margin-right: 7px; color: var(--good, #15803d); font-weight: 700; }
.sql .bad { border-color: var(--error, #b91c1c); }
.sql .bad p { margin: 0; padding: 9px 12px; border-top: 1px solid var(--line, #ddd); background: color-mix(in srgb, var(--error, #b91c1c) 9%, transparent); }
.sql .bad strong { display: block; color: var(--error, #b91c1c); }
.sql .soft { margin: 0; color: var(--soft, #555); }`;

const WORDS = /('(?:[^']|'')*'?|"[^"]*"?)|(--[^\n]*|\/\*[^]*?\*\/)|\b(\d+(?:\.\d+)?)\b|\b(select|from|where|group|order|by|having|limit|offset|join|left|right|full|inner|outer|cross|natural|on|using|as|and|or|not|in|is|null|like|glob|between|exists|case|when|then|else|end|distinct|all|union|intersect|except|insert|into|values|update|set|delete|replace|create|drop|alter|table|view|index|trigger|unique|if|temp|temporary|primary|foreign|key|references|check|default|with|recursive|asc|desc|cast|over|partition|collate|integer|text|real|numeric|blob|pragma|begin|commit|rollback)\b/gi;
/** SQL with colours. */
function coloured(sql) {
  const out = [];
  let at = 0;
  for (const m of sql.matchAll(WORDS)) {
    out.push(sql.slice(at, m.index), m[2] ? "" : make(m[1] ? "i" : m[3] ? "u" : "b", { textContent: m[0] }));
    at = m.index + m[0].length;
  }
  return [...out, sql.slice(at)];
}

/** Which columns hold numbers. */
const numbersIn = r => r.columns.map((_, i) => r.rows.some(row => typeof row[i] === "number") && r.rows.every(row => row[i] === null || typeof row[i] === "number"));

class Session {
  paused = false; state = "running"; stack = [];
  #database; #options; #T; #box = make("div", { className: "sql", tabIndex: 0 }); #path; #list = []; #files;

  constructor(database, options, isGerman) {
    this.#database = database;
    this.#options = options;
    this.#T = texts(isGerman());
    this.isGerman = isGerman;
  }
  /** `files`: Map of path to text or bytes. */
  async show(files, path) {
    this.#files = files;
    this.#path = path;
    this.#options.onPage?.(path);
    let answer;
    try { answer = await this.#database.ask("run", { base: baseOf(files), path, text: toText(files.get(path) ?? "") }); } catch (e) {
      if (this.state !== "running") return;
      this.#options.onProblem?.({ kind: "err", text: e.message === "timeout" ? this.#T.tooLong : e.message });
      return this.#end("error");
    }
    if (this.state !== "running") return;
    this.#list = answer.results;
    this.#box.replaceChildren(make("style", { textContent: style }), ...answer.results.map(r => this.#result(r)));
    if (!answer.results.length && !answer.error) this.#box.append(make("p", { className: "soft", textContent: this.#T.nothing }));
    if (answer.error) this.#box.append(this.#problem(answer.error));
    if (!this.#box.isConnected) this.#options.onScreen?.(this.#box, { width: 4, height: 3 });
  }
  /** Tells the console, and gives what the results show. */
  #problem(error) {
    const said = explain(error, this.isGerman());
    this.#options.onProblem?.({ kind: "err", text: said.text, file: error.path, line: error.line, words: said.about || !error.path ? `${said.title}. ${said.about}` : null });
    return make("section", { className: "bad" }, this.#head(error), make("p", {}, make("strong", { textContent: said.title }), said.about || said.text));
  }
  #head({ title, sql, path, line }) {
    const text = (sql ?? "").replace(/^\s*\n|\s+$/g, "");
    return make("header", {}, ...title ? [make("h3", { textContent: title })] : [], make("button", { type: "button", className: "code", title: this.#T.toCode, onclick: () => path && this.#options.onPlace?.(path, line) }, ...coloured(text)));
  }
  /** What a statement without a table has done. */
  #did(r) {
    const T = this.#T, name = /^create\s+(?:temp\w*\s+)?(table|view|index|trigger|unique index)\s+(?:if not exists\s+)?["'`[]?([\w$]+)/i.exec(r.sql);
    return /^(insert|update|delete|replace)/i.test(r.sql) ? T.changed(r.changes, /^\w+/.exec(r.sql)[0].toLowerCase()) : name ? T.created(name[1].toLowerCase(), name[2]) : T.done;
  }
  #count(r) { return this.#T.rows(r.count) + (r.count > r.rows.length ? ` · ${this.#T.first(r.rows.length)}` : ""); }
  #result(r) {
    const T = this.#T, head = this.#head(r);
    if (!r.columns.length) return make("section", {}, head, make("p", { className: "did", textContent: this.#did(r) }));
    const isNumber = numbersIn(r);
    const cell = (v, i) => make("td", v === null ? { className: `null ${isNumber[i] ? "number" : ""}`, textContent: "NULL" } : { className: isNumber[i] ? "number" : "", textContent: String(v), title: String(v).length > 40 ? String(v) : "" });
    // with tabs between the columns: that is what spreadsheets take
    const copy = make("button", { type: "button", className: "copy", textContent: T.copy, title: T.copyAbout, onclick: async () => {
      const line = cells => cells.map(c => String(c ?? "").replace(/[\t\n]+/g, " ")).join("\t");
      try {
        await navigator.clipboard.writeText([r.columns, ...r.rows].map(line).join("\n"));
        copy.textContent = T.copied;
      } catch { copy.textContent = T.notCopied; }
      setTimeout(() => { copy.textContent = T.copy; }, 1500);
    } });
    return make("section", {}, head,
      make("div", { className: "scroll" }, make("table", {}, make("thead", {}, make("tr", {}, ...r.columns.map((c, i) => make("th", { scope: "col", className: isNumber[i] ? "number" : "", textContent: c })))), make("tbody", {}, ...r.rows.map(row => make("tr", {}, ...row.map(cell)))))),
      make("footer", {}, make("span", { textContent: this.#count(r) }), copy));
  }
  /** One more statement, typed in the console: it answers there. */
  async evaluate(text) {
    const say = line => this.#options.onProblem?.(line);
    try {
      const { results, error } = await this.#database.ask("evaluate", { text });
      if (this.state !== "running") return;
      for (const r of results) {
        const few = r.rows.slice(0, 200), isNumber = numbersIn(r);
        if (r.columns.length && r.count) say({ kind: "table", text: "", numbers: [false, ...isNumber], head: ["", ...r.columns], rows: few.map((row, i) => [String(i + 1), ...row.map(v => v === null ? { text: "NULL" } : typeof v === "number" ? { text: String(v) } : { raw: String(v) })]) });
        say({ kind: "note", text: r.columns.length ? this.#T.rows(r.count) + (r.count > few.length ? ` · ${this.#T.first(few.length)}` : "") : this.#did(r) });
      }
      if (error) this.#problem(error);
    } catch (e) {
      say({ kind: "err", text: e.message === "timeout" ? this.#T.tooLong : e.message });
      if (e.message === "timeout") this.#end("error");
    }
  }
  /** The same file with what has changed. */
  refresh(files) {
    this.#options.onClear?.();
    this.show(files, files.has(this.#path) ? this.#path : [...files.keys()].find(p => /\.sql$/i.test(p)));
  }
  /** The first results as a small picture. */
  async picture(width) {
    const canvas = document.createElement("canvas"), g = canvas.getContext("2d"), table = this.#list.findLast(r => r.columns.length);
    if (!table) return null;
    Object.assign(canvas, { width, height: Math.round(width * 3 / 4) });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, width, canvas.height);
    const row = width / 14, many = Math.min(4, table.columns.length), wide = (width - row) / many;
    [table.columns, ...table.rows.slice(0, 9)].forEach((cells, y) => {
      if (!y) {
        g.fillStyle = "#d9f0ea";
        g.fillRect(0, row / 2, width, row);
      }
      g.fillStyle = "#1d2b28";
      g.font = `${y ? "" : "bold "}${row * 0.55}px system-ui, sans-serif`;
      cells.slice(0, many).forEach((c, x) => g.fillText(String(c ?? "NULL").slice(0, 22), row / 2 + x * wide, row * (y + 1.2), wide - 6));
    });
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
    this.#database.close();
    this.#box.remove();
  }
  setBreakpoints() { return {}; }
  objects() { return { objects: [] }; }
  variables() { return []; }
  pause() { }
  resume() { }
  toggleDebug() { }
}

export default class Sql {
  classes = []; ready; #check = new Database(); #isGerman; #contents; #schema = []; #last = null;

  /** `contents()`: all files of the project, Map of path to text or bytes. */
  constructor({ isGerman, contents }) {
    this.#isGerman = isGerman;
    this.#contents = contents;
    this.ready = this.#check.ask("start");
    this.ready.catch(() => { });
  }
  findTests() { return []; }
  usesStage() { return true; }
  mainOf(files, current) {
    const all = Object.keys(files);
    return all.includes(current) ? current : all.find(p => !isSetup(p)) ?? all[0] ?? null;
  }
  /** For completion: { table: [columns] }. */
  get schema() { return Object.fromEntries(this.#schema.map(t => [t.name, t.columns.map(c => c.name)])); }

  /** Queries always run; what is wrong is shown beside them. */
  async compile(files) {
    const all = await this.#contents(), key = JSON.stringify([files, [...all].filter(([p]) => /\.(csv|db|sqlite3?|db3)$/i.test(p)).map(([p, c]) => [p, c.length]), this.#isGerman()]);
    if (this.#last?.key === key) return this.#last.result;
    let errors = [];
    try {
      const found = await this.#check.ask("check", { base: baseOf(all), files }, 3000);
      errors = found.errors;
      this.#schema = found.schema;
    } catch (e) { if (e.message !== "timeout" && e.message !== "closed") throw e; }
    const result = { ok: true, files, mains: Object.keys(files), tests: [], classes: [], diagram: this.#diagram(files), messages: errors.map(e => explain(e, this.#isGerman())) };
    this.#last = { key, result };
    return result;
  }
  /** The tables with their columns, and an arrow for each foreign key. */
  #diagram(files) {
    const places = {};
    for (const [path, text] of Object.entries(files)) for (const m of text.matchAll(/\bcreate\s+(?:table|view)\s+(?:if\s+not\s+exists\s+)?["'`[]?([\w$]+)/gi)) places[m[1].toLowerCase()] ??= { file: path, line: text.slice(0, m.index).split("\n").length };
    return {
      boxes: this.#schema.map(t => ({ id: t.name, title: t.name, stereotype: t.type === "view" ? "view" : null, sections: [t.columns.map(c => ({ text: c.name + (c.type ? `: ${c.type}` : ""), underlined: c.isKey }))] })),
      links: this.#schema.flatMap(t => t.links.map(l => ({ from: t.name, to: this.#schema.find(o => o.name.toLowerCase() === l.table.toLowerCase())?.name ?? l.table, label: l.from }))).filter(l => this.#schema.some(t => t.name === l.to)),
      places: Object.fromEntries(this.#schema.filter(t => places[t.name.toLowerCase()]).map(t => [t.name, places[t.name.toLowerCase()]])),
    };
  }
  explain() { return ""; }
  /** The database that every run begins with, as an SQLite file. */
  async save() {
    await this.#check.ask("check", { base: baseOf(await this.#contents()), files: {} });
    return this.#check.ask("save");
  }
  open(options) { return new Session(new Database(), options, this.#isGerman); }
  async complete() { return null; }
  async describe() { return null; }
  async usages() { return null; }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

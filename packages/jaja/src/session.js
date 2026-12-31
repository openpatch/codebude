// A running program. Its threads and a library's game loop are coroutines: they stop at breakpoints,
// and after a few milliseconds, so that the page stays alive.
import { Lookup, ProgramFiles } from "./assets.js";
import { ObjectFinder } from "./objects.js";
import { shortName } from "./programs.js";

const FUEL = 3e6;
/** Milliseconds a thread runs before the page gets its turn. */
const SLICE = 10;
/** Milliseconds for a loop inside Java's own library, which cannot be interrupted. */
const LIMIT = 10000;

/** The program started last: started again without a change, it needs no other module. */
let last = null;

/**
 * The program as a function that makes a fresh copy of it. A page never lets go of a module it has loaded,
 * and with it of all static attributes, pictures and sounds of a game; those of a function's run it does.
 */
async function load(js) {
  if (last?.js === js) return last.make;
  const marker = "const $N = globalThis.$N ??=", end = js.lastIndexOf("\nexport {");
  if (!js.includes(marker) || end < 0) throw new Error("The runtime does not fit this version of Jaja");
  // all in the same lines as before: errors are looked up by their line
  const names = js.slice(end + "\nexport {".length, js.indexOf("}", end)).split(",").map(n => n.trim().split(/\s+as\s+/)).map(([name, as = name]) => `${JSON.stringify(as)}:${name}`);
  const url = URL.createObjectURL(new Blob(["export default $host => { ", js.slice(0, end).replace(marker, () => "const $N = $host ??"),
    `\nreturn {${names},$get: n => eval(n), $toJava: $catch, $text: $str, $double: $dstr, $float: $fstr, $items: $all, $Object: java_lang_Object, $Collection: java_util_AbstractCollection, $Map: java_util_HashMap}; };`], { type: "text/javascript" }));
  try {
    const { default: make } = await import(/* @vite-ignore */ /* webpackIgnore: true */ url);
    last = { js, make };
    return make;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const jsName = name => name.replaceAll(".", "_");

// ToJs.mn qualifies package-private instance methods, even in the unnamed package.
function instanceMethod(object, className, signature) {
  const pkg = className.substring(0, className.lastIndexOf("."));
  const qualified = signature + "$k$" + pkg.replace(/[.$]/g, "_");
  return qualified in object ? qualified : signature;
}

export class Session {
  #options; #libraries; #parts = [];
  #J; #D; #js; #lines = null;
  #tasks = [];
  #began = 0; #checked = 0; #chunk = 1; #budget = SLICE; #ticks = 0;
  #breakpoints = new Set();
  /** The thread that is paused, or null. */
  #paused = null;
  /** "starting", "running", or why it ended: "finished", "error", "stopped" */
  state = "starting";

  constructor(program, options, assets, libraries, services) {
    this.program = program;
    this.#options = options;
    this.#libraries = libraries;
    this.host = {
      properties: options.properties,
      classroomNetwork: options.tests ? undefined : options.classroomNetwork,
      clipboard: options.clipboard,
      resources: new Lookup(assets, options.folder, "bytes"),
      images: new Lookup(assets, options.folder, "image"),
      files: new ProgramFiles(options.files ?? new Map(), assets[0], options.folder),
      services,
      readLine: options.readLine,
      askLine: options.askLine,
      write: (kind, text) => this.#emit("onOutput", text, kind === "err" ? "err" : "out"),
      out: text => this.#emit("onOutput", text + "\n", "out"),
      err: text => this.#emit("onOutput", text + "\n", "err"),
      spawn: (thread, gen) => {
        if (this.active) this.#tasks.push({ ...task(thread.getName$(), gen), end: () => { thread.alive = false; } });
      },
    };
  }

  // ---- for libraries

  /** The program's JavaScript module. */
  get module() { return this.#J; }
  get js() { return this.#js; }
  /** Nobody is to hear this run. */
  get isSilent() { return !!this.#options.isSilent; }
  get active() { return this.state === "running" || this.state === "starting"; }

  /** Hands the page a canvas or another element to show. */
  show(element, size) { this.#emit("onScreen", element, size); }

  /** A library's loop tells how many pictures it draws in a second. */
  framesPerSecond(n) { this.#emit("onFrames", n); }

  /** The program wants to fill the screen, or not any more. The page decides, and answers with `fullScreen`. */
  askFullScreen(on) { this.#emit("onFullScreen", on); }

  /** Tells the program whether its window fills the screen. */
  /** Switches the debug mode of the program's window, if it has one. */
  toggleDebug() { for (const part of this.#parts) part.toggleDebug?.(); }
  set fullScreen(on) { for (const part of this.#parts) part.fullScreen?.(on); }

  // ---- running

  async start() {
    this.#js = this.program.js;
    for (const library of this.#libraries) if (library.create) this.#parts.push(library.create(this));
    for (const part of this.#parts) Object.assign(this.host, part.natives);
    const make = await load(this.#js);
    if (this.state !== "starting") return; // stopped meanwhile
    this.#J = make(this.host);
    const missing = this.program.jdk.filter(name => !this.#has(name)).map(readable);
    if (missing.length) this.#emit("onMissing", missing);

    const D = this.#D = this.#J.$D;
    this.#findStops();
    D.watch = true;
    D.where = stack => { try { return this.#where(stack); } catch { return []; } };
    D.fuel = FUEL;
    D.out = () => {
      if (performance.now() - this.#began > LIMIT) throw new Error("A loop inside a sort, a stream or a similar call did not end after 10 seconds.");
      D.fuel = FUEL;
    };
    D.stop = frame => this.#stopAt(frame);
    this.setBreakpoints(this.#options.breakpoints ?? {});

    this.state = "running";
    requestAnimationFrame(() => this.#begin()); // events come after run() has returned the session
  }

  #begin() {
    if (!this.active) return;
    try {
      for (const part of this.#parts) part.begin?.(this.#J);
      if (this.#options.tests) this.#tasks.push(task("tests", this.#runTests()));
      else this.#tasks.push(task("main", this.#main(this.#options.main ?? this.program.mains[0])));
    } catch (e) {
      return this.#fail(e);
    }
    this.#frame();
  }

  #class(name) { return this.#J[jsName(name)] ?? this.#J["$$" + name]; }
  /** A new object. A class named like one of JavaScript's, such as Map, has another name in the program. */
  #new(name) {
    const object = new (this.#class(name))(), init = "$init$$c$";
    return (object[init + jsName(name)] ?? object[init + "$$" + name]).call(object);
  }

  #main(name) {
    if (!name) throw new Error("There is no class with a main method");
    const C = this.#class(name);
    C.$clinit?.();
    const self = C.main$String_A$$g || C.main$$$g ? C : this.#new(name);
    const withArgs = instanceMethod(self, name, "main$String_A") + "$$g";
    if (self[withArgs]) return self[withArgs]([]);
    return self[instanceMethod(self, name, "main$") + "$$g"]();
  }

  /** Runs all tests one after the other; a failed one does not stop the others. */
  * #runTests() {
    const D = this.#D, session = this;
    let passed = 0, failed = 0;
    for (const suite of this.program.tests) {
      const C = this.#class(suite.name);
      const create = () => session.#new(suite.name);
      const call = function* (object, method) {
        const signature = instanceMethod(object, suite.name, method + "$");
        const pausable = object[signature + "$$g"];
        if (pausable) yield* pausable.call(object);
        else object[signature]();
      };
      const one = function* (test, body) {
        const depth = D.frames.length;
        try {
          yield* body();
          if (test === null) return;
          passed++;
          session.#emit("onTest", { suite: suite.name, test, ok: true });
        } catch (e) {
          if (e instanceof D.Stop) throw e;
          const error = session.#describe(e);
          D.frames.length = depth;
          failed++;
          session.#emit("onTest", { suite: suite.name, test, ok: false, error });
        }
      };
      yield* one(null, function* () {
        C.$clinit?.();
        for (const m of suite.beforeAll) yield* call(C[m + "$"] ? C : create(), m);
      });
      for (const test of suite.tests) {
        yield* one(test, function* () {
          const object = create();
          try {
            for (const m of suite.beforeEach) yield* call(object, m);
            yield* call(object, test);
          } finally {
            for (const m of suite.afterEach) yield* call(object, m);
          }
        });
      }
      yield* one(null, function* () { for (const m of suite.afterAll) yield* call(C[m + "$"] ? C : create(), m); });
    }
    this.#emit("onTests", { passed, failed });
  }

  #frame() {
    if (!this.active) return;
    const now = performance.now();
    try {
      if (!this.#paused) {
        for (const t of this.#tasks.slice()) {
          if (!this.#paused && now >= t.wake && this.advance(t)) {
            t.end?.();
            this.#tasks.splice(this.#tasks.indexOf(t), 1);
          }
        }
        for (const part of this.#parts) if (!this.#paused && part.active) part.frame(now);
        if (!this.#paused && this.#tasks.length === 0 && !this.#parts.some(p => p.active)) return this.#end("finished");
      }
    } catch (e) {
      if (e instanceof this.#D.Stop) return this.#end("finished"); // System.exit
      return this.#fail(e);
    }
    requestAnimationFrame(() => this.#frame());
  }

  /** Continues a coroutine for a while. True: it is done. */
  advance(t, ms = SLICE) {
    const D = this.#D;
    D.frames = t.frames;
    D.fuel = FUEL;
    D.pause = null;
    D.left = 0;
    D.fast = D.mode === null && D.breakpoints.size === 0;
    this.#began = this.#checked = performance.now();
    this.#budget = ms;
    const step = t.gen.next();
    if (step.done) return true;
    if (D.pause === null) t.wake = performance.now() + step.value; // it sleeps
    else if (D.pause === "stop") {
      D.mode = null;
      this.#paused = t;
      this.#emit("onPause", this.stack);
    }
    return false;
  }

  /** Asked by the running code every few statements: is there a breakpoint, a step to end, or is the time over? */
  #stopAt(frame) {
    const D = this.#D, mode = D.mode, exact = mode !== null || D.breakpoints.size > 0;
    if (exact) {
      const depth = D.frames.length;
      D.left = 0;
      if (mode === "into" || mode === "over" && depth <= D.depth || mode === "out" && depth < D.depth
          || D.breakpoints.has(frame.file + ":" + frame.line)) {
        D.pause = "stop";
        return true;
      }
      if ((++this.#ticks & 15) !== 0) return false;
    }
    const now = performance.now(), took = now - this.#checked;
    this.#checked = now;
    if (took > 2) this.#chunk = 1;
    else if (took > 0.5) this.#chunk = Math.max(1, this.#chunk >> 1);
    else if (took < 0.1) this.#chunk = Math.min(256, this.#chunk * 2);
    D.left = exact ? 0 : this.#chunk;
    if (now - this.#began <= this.#budget) return false;
    D.pause = "time";
    D.left = 0;
    return true;
  }

  stop() {
    if (this.active) this.#end("stopped");
  }

  /** Frees the screen as well. The last picture of an ended program stays until then. */
  dispose() {
    this.stop();
    for (const part of this.#parts) part.dispose?.();
    this.#parts = [];
  }

  #end(state, error) {
    this.state = state;
    this.#paused = null;
    this.#tasks = [];
    for (const part of this.#parts) part.end?.();
    this.#emit("onEnd", state, error);
  }

  #fail(e) { this.#end("error", this.#describe(e)); }

  // ---- debugger

  get paused() { return this.#paused !== null; }

  /** Stops at the next statement of the program. */
  pause() {
    if (!this.active || this.#paused || !this.#D) return;
    this.#D.mode = "into";
    this.#D.left = 0;
    this.#D.fast = false;
  }

  /** Continues a paused program: up to the next breakpoint, or for one step ("over", "into", "out"). */
  resume(step = null) {
    if (!this.#paused) return;
    this.#D.mode = step;
    this.#D.depth = this.#paused.frames.length;
    this.#paused = null;
    for (const part of this.#parts) part.resumed?.();
    this.#emit("onResume", step);
  }

  /** `lines` maps paths to line numbers. A line without a statement stands for the next one; returns the lines used. */
  setBreakpoints(lines) {
    const used = {};
    this.#breakpoints = new Set();
    for (const [path, numbers] of Object.entries(lines)) {
      const file = shortName(path), stops = this.#stops?.[file] ?? [];
      used[path] = [...new Set(Array.from(numbers, n => stops.find(s => s >= n) ?? n))];
      for (const n of used[path]) this.#breakpoints.add(file + ":" + n);
    }
    if (this.#D) {
      this.#D.breakpoints = this.#breakpoints;
      this.#D.left = 0;
      this.#D.fast = false;
    }
    return used;
  }

  #stops = null;
  #findStops() {
    const stops = {};
    for (const part of this.#js.split("$D.enter(").slice(1)) {
      const file = /^"[^"]*","([^"]*)"/.exec(part)?.[1];
      if (file) for (const m of part.matchAll(/\$f\.line=(\d+);/g)) (stops[file] ??= new Set()).add(+m[1]);
    }
    this.#stops = Object.fromEntries(Object.entries(stops).map(([f, s]) => [f, [...s].sort((a, b) => a - b)]));
  }

  /** The calls of the paused thread, the current one first. */
  get stack() {
    return (this.#paused?.frames ?? []).toReversed().map(f => this.#place(f));
  }

  #place({ name, file, line }) {
    return { name, file: Object.keys(this.program.files).find(path => shortName(path) === file) ?? file, line };
  }

  /** The variables of a call: its parameters and local variables, then the attributes of its object. */
  variables(call = 0) {
    const frame = this.#paused?.frames.at(-1 - call);
    if (!frame) return [];
    const list = [], scope = frame.scope();
    const add = (name, value, set, type) => list.push({
      name, text: this.text(value, type),
      set: typeof value !== "number" || type === "char" ? null : text => {
        const n = Number(text);
        if (text.trim() !== "" && !Number.isNaN(n)) set(type === "double" ? n : type === "float" ? Math.fround(n) : Math.trunc(n));
      },
    });
    for (const name in scope) {
      const [get, set, type] = scope[name];
      let value;
      try { value = get(); } catch { continue; }
      if (value !== undefined) add(name, value, set, type);
    }
    const self = frame.self;
    if (self) {
      const own = new Set(Object.keys(self).filter(k => k[0] === "_"));
      // attributes that a library's class brings along would hide the program's own
      for (let C = Object.getPrototypeOf(self.constructor); C?.$name; C = Object.getPrototypeOf(C)) {
        if (!this.#isLearner(C.$name)) {
          for (const k of Object.keys(new C())) own.delete(k);
          break;
        }
      }
      for (const k of own) add("this." + k.slice(1), self[k], v => { self[k] = v; }, this.#type(self.constructor.$name, k.slice(1)));
    }
    return list;
  }

  #isLearner(name) {
    return !/^(java|javax)\./.test(name) && !this.#libraries.some(l => l.packages.some(p => name.startsWith(p + ".")) || (l.excluded ?? []).includes(name));
  }

  /** The declared type of an attribute, looked up in the class and those it extends. */
  #type(className, attribute) {
    const classes = this.program.classes ?? [];
    for (let c = classes.find(c => c.name === className); c;) {
      const type = c.attributes.find(a => a.name === attribute)?.type;
      if (type) return type;
      const above = c.superclass?.replace(/<.*/s, "").split(".").at(-1);
      c = above === c.simpleName ? null : classes.find(x => x.simpleName === above);
    }
    return null;
  }

  #finder = null;
  /**
   * The objects of the program's own classes that it can still reach, their values and references.
   * Local variables of plain Java code between two pictures are over, those of a waiting or paused thread are not.
   */
  objects({ max = 60 } = {}) {
    const J = this.#J;
    if (!J || !this.#D) return { objects: [], more: false };
    this.#finder ??= new ObjectFinder(J, {
      isLearner: name => this.#isLearner(name),
      isContainer: name => this.#libraries.some(l => l.containers && l.packages.some(p => name.startsWith(p + "."))),
      text: (value, type) => this.text(value, type),
      inherited: object => this.#parts.flatMap(p => p.describe?.(object) ?? []),
    });
    const roots = [];
    for (const t of this.#tasks) {
      for (const f of t.frames.toReversed()) {
        for (const [name, [get]] of Object.entries(f.scope())) {
          try { roots.push([name, get()]); } catch { } // not declared yet
        }
        roots.push([null, f.self]);
      }
    }
    for (const C of new Set(Object.values(J))) {
      if (typeof C !== "function" || !C.$name) continue;
      for (const key of Object.keys(C)) if (key[0] === "_") roots.push([this.#isLearner(C.$name) ? key.slice(1) : null, C[key]]);
    }
    for (const part of this.#parts) for (const value of part.roots?.() ?? []) roots.push([null, value]);
    return this.#finder.find(roots, (c, a) => this.#type(c, a), max);
  }

  /** A value as the debugger shows it. */
  text(value, type) {
    if (type === "char" && typeof value === "number") return `'${String.fromCharCode(value)}'`;
    if (type === "double" && typeof value === "number") return this.#J.$double(value);
    if (type === "float" && typeof value === "number") return this.#J.$float(value);
    if (value === null || value === undefined) return "null";
    if (typeof value === "string") return JSON.stringify(value);
    if (Array.isArray(value) || ArrayBuffer.isView(value)) {
      return "[" + Array.from(value.slice(0, 50), v => this.text(v, value instanceof Uint16Array ? "char" : value instanceof Float64Array ? "double" : value instanceof Float32Array ? "float" : null)).join(", ") + (value.length > 50 ? ", …" : "") + "]";
    }
    try { return this.#J.$text(value); } catch { return "?"; }
  }

  // ---- errors

  #describe(e) {
    let x = e;
    try { x = this.#J.$toJava(e); } catch { }
    const trace = x?.$trace ?? e?.$trace ?? [];
    const name = e instanceof TypeError ? /([\w$]+) is not a (?:function|constructor)/.exec(e.message)?.[1] : null;
    const isJava = !!x?.toString$ && !name;
    if (!isJava || e instanceof Error && !x.js) console.error(e);
    return {
      message: isJava ? x.toString$() : String(e?.message ?? e),
      /** a part of Java's library that Jaja does not have */
      missing: name ? name.replace(/^\$init\$.*\$c\$/, "new ").replace(/^java_\w+?_(?=[A-Z])/, "").replace(/\$.*/, "") : null,
      stack: trace.map(t => this.#place(t.f)),
    };
  }

  /** The Java lines of the fast versions on top of a JavaScript stack, found through the marks in the generated code. */
  #where(stack) {
    const found = [], lines = this.#lines ??= this.#js.split("\n");
    for (const entry of stack.split("\n")) {
      const at = /blob:.*:(\d+):\d+/.exec(entry);
      if (!at) continue;
      if (/\$\$g/.test(entry)) break;
      const first = at[1] - 1;
      let line = 0;
      for (let i = first; i >= 0; i--) {
        const mark = [...lines[i].matchAll(/\/\*@(\w+)(?: (\S+) (\S+?))?\*\//g)].at(i === first ? 0 : -1);
        if (!mark) continue;
        if (mark[1] === "end") {
          if (i !== first) break;
        } else if (mark[1] === "m") {
          if (line) found.push({ name: mark[2], file: mark[3], line });
          break;
        } else line ||= +mark[1];
      }
    }
    return found;
  }

  /** Whether Jaja has this member of Java's library. */
  #has(name) {
    const [, c, kind, member] = /^([^.#]+)([.#])(.*)$/.exec(name);
    let C;
    try { C = this.#J.$get(c); } catch { return INTERNAL.has(c); }
    if (kind === ".") return member in C;
    const primitive = { java_lang_String: String, java_lang_Integer: Number, java_lang_Number: Number, java_lang_Boolean: Boolean, java_lang_Long: BigInt }[c]?.prototype ?? {};
    return member in C.prototype || member in primitive || !!C.$isIface && !member.startsWith("$init") || member === "getClass$" || INTERNAL.has(c);
  }

  #emit(event, ...data) { this.#options[event]?.(...data); }
}

const task = (name, gen) => ({ name, gen, frames: [], wake: 0 });

/** Superclasses that exist for javac only. */
const INTERNAL = new Set(["java_lang_Record", "java_lang_Enum", "java_lang_AbstractStringBuilder", "java_util_random_RandomGenerator"]);

/** "java_util_List#add$Object" as Java would write it. */
function readable(name) {
  const [c, member] = name.split(/[.#]/), type = c.replaceAll("_", ".");
  if (member.startsWith("$init")) return `new ${type}(…)`;
  if (member[0] === "_") return `${type}.${member.slice(1)}`;
  const i = member.indexOf("$");
  return `${type}.${member.slice(0, i)}(${member.slice(i + 1).replaceAll("_A", "[]").replaceAll("$", ", ")})`;
}

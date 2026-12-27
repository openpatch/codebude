// Python for the IDE. `Python` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { explain, explainCrash } from "./texts.js";

/** A worker may only come from the page's own origin: from elsewhere, a small local one imports it. */
function openWorker() {
  const here = new URL(import.meta.url);
  // written like this, bundlers know that it is a worker, and take along what it needs
  if (here.origin === location.origin) return new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  return new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL("./worker.js", here).href)};`], { type: "text/javascript" })), { type: "module" });
}

/** A worker that knows Python. After `run`, it belongs to that program. */
class Machine {
  #waiting = new Map(); #next = 0; #worker; onEvent = null; ready;

  constructor() {
    this.#worker = openWorker();
    this.#worker.onmessage = ({ data }) => {
      if (data.event) return this.onEvent?.(data);
      const { resolve, reject } = this.#waiting.get(data.id) ?? {};
      this.#waiting.delete(data.id);
      if (data.failure === undefined) resolve?.(data.result);
      else reject?.(new Error(data.failure));
    };
    this.#worker.onerror = e => {
      for (const { reject } of this.#waiting.values()) reject(new Error(e.message || "Python could not start"));
      this.#waiting.clear();
    };
    this.ready = this.ask("start");
  }
  ask(task, data = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.#next;
      this.#waiting.set(id, { resolve, reject });
      this.#worker.postMessage({ id, task, ...data });
    });
  }
  tell(order, data = {}) { this.#worker.postMessage({ order, ...data }); }
  close() {
    this.#worker.terminate();
    for (const { reject } of this.#waiting.values()) reject(new Error("closed"));
    this.#waiting.clear();
  }
}

const isTestFile = path => /(^|\/)(test_[^/]*|[^/]*_test|tests?)\.py$/.test(path);

class Session {
  paused = false; state = "running"; stack = [];
  #machine; #options; #canvas = null; #size = ""; #lines; #sounds = new Map(); #objects = { objects: [] }; #isOver; #frames = []; #counting = 0;

  constructor(machine, program, options, onOver) {
    this.#machine = machine;
    this.#options = options;
    this.#lines = program.lines;
    this.#isOver = onOver;
    machine.onEvent = e => this.#on(e);
    this.#counting = setInterval(() => {
      const now = performance.now();
      this.#frames = this.#frames.filter(t => now - t < 1000);
      if (this.#frames.length > 1) options.onFrames?.(this.#frames.length);
    }, 1000);
  }

  #on(e) {
    const o = this.#options;
    if (this.state !== "running") return;
    if (e.event === "print") {
      o.onOutput?.(e.text, e.kind);
      // after it was drawn, so that a flood of output leaves the page alive
      setTimeout(() => this.#machine.tell("shown"), 16);
    }
    else if (e.event === "ask") {
      o.askLine?.(line => {
        if (this.state !== "running") return;
        o.onOutput?.((line ?? "") + "\n", "out");
        this.#machine.tell("input", { text: line });
      });
    } else if (e.event === "frame") this.#show(e);
    else if (e.event === "paused") {
      this.paused = true;
      this.stack = e.stack;
      this.objects();
      o.onPause?.();
    } else if (e.event === "changed") {
      this.stack = e.stack;
      o.onLook?.();
    } else if (e.event === "objects") {
      this.#objects = e.objects;
      o.onObjects?.(e.objects);
    } else if (e.event === "file") {
      if (e.bytes) o.files?.set(e.path, e.bytes);
      else o.files?.delete(e.path);
    } else if (e.event === "tested") o.onTest?.(e.result);
    else if (e.event === "sound") this.#sound(e);
    else if (e.event === "ended") {
      if (e.objects) {
        this.#objects = e.objects;
        o.onObjects?.(e.objects);
      }
      if (o.tests) o.onTests?.();
      this.#end(o.tests ? "finished" : e.state, o.tests ? null : e.error);
    }
  }

  #show({ bitmap, width, height }) {
    if (!this.#canvas) {
      const canvas = this.#canvas = document.createElement("canvas");
      canvas.tabIndex = 0;
      this.#listen(canvas);
    }
    if (this.#canvas.width !== bitmap.width || this.#canvas.height !== bitmap.height) Object.assign(this.#canvas, { width: bitmap.width, height: bitmap.height });
    this.#canvas.getContext("bitmaprenderer").transferFromImageBitmap(bitmap);
    this.#frames.push(performance.now());
    const size = width + "x" + height;
    if (size === this.#size) return;
    this.#size = size;
    this.#options.onScreen?.(this.#canvas, { width, height });
  }

  #listen(canvas) {
    const tell = data => { if (this.state === "running") this.#machine.tell("key", { data }); };
    const keys = e => ({ key: e.key, code: e.code, keyCode: e.keyCode, which: e.which, charCode: e.charCode, location: e.location, repeat: e.repeat, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey });
    for (const type of ["keydown", "keyup", "keypress"]) {
      canvas.addEventListener(type, e => {
        if (this.state !== "running" || /^F\d/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
        // Tab leaves the stage, everything else belongs to the program
        if (e.key !== "Tab" && !(e.key.length === 1 && type === "keydown")) e.preventDefault();
        if (e.key === " ") e.preventDefault();
        tell({ types: [type], ...keys(e) });
        if (e.key === " " && type === "keydown") tell({ types: ["keypress"], ...keys(e), charCode: 32, keyCode: 32 });
      });
    }
    const mouse = (type, ...types) => canvas.addEventListener(type, e => {
      const box = canvas.getBoundingClientRect();
      if (type === "pointerdown") {
        canvas.focus({ preventScroll: true });
        canvas.setPointerCapture(e.pointerId);
      }
      if (type === "wheel") e.preventDefault();
      tell({ types, x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height, movementX: e.movementX, movementY: e.movementY, button: Math.max(0, e.button), buttons: e.buttons, deltaX: e.deltaX, deltaY: e.deltaY, deltaZ: 0, deltaMode: e.deltaMode, detail: 1, ...keys(e) });
    }, { passive: false });
    mouse("pointerdown", "pointerdown", "mousedown");
    mouse("pointerup", "pointerup", "mouseup");
    mouse("pointermove", "pointermove", "mousemove");
    mouse("pointerenter", "mouseenter");
    mouse("pointerleave", "mouseleave");
    mouse("wheel", "wheel");
    canvas.addEventListener("contextmenu", e => { if (this.state === "running") e.preventDefault(); });
    canvas.style.touchAction = "none";
  }

  #sound({ act, id, bytes, value }) {
    if (this.#options.isSilent) return;
    const s = this.#sounds.get(id);
    if (act === "load") this.#sounds.set(id, { url: URL.createObjectURL(new Blob([bytes])), volume: 1, now: null });
    else if (act === "silence") for (const s of this.#sounds.values()) s.now?.pause();
    else if (!s) return;
    else if (act === "play") {
      let left = value;
      const audio = s.now = new Audio(s.url), done = () => { if (s.now === audio) this.#machine.tell("played", { id }); };
      audio.volume = s.volume;
      audio.loop = value < 0;
      audio.onended = () => left-- > 0 ? audio.play() : done();
      audio.play().catch(done);
    } else if (act === "stop") {
      s.now?.pause();
      s.now = null;
    } else if (act === "volume") {
      s.volume = value;
      if (s.now) s.now.volume = value;
    } else if (act === "pause") s.now?.pause();
    else if (act === "resume") s.now?.play().catch(() => { });
  }

  variables(call = 0) {
    return (this.stack[call]?.variables ?? []).map(v => ({ ...v, set: text => this.#machine.tell("set", { call, name: v.name, text }) }));
  }
  /** What was known last; the answer comes with `onObjects`. */
  objects() {
    if (this.state === "running") this.#machine.tell("objects");
    return this.#objects;
  }
  pause() { if (this.state === "running" && !this.paused) this.#machine.tell("pause"); }
  resume(step = null) {
    if (!this.paused) return;
    this.paused = false;
    this.stack = [];
    this.#machine.tell("resume", { step });
    this.#options.onResume?.(step);
  }
  setBreakpoints(lines) {
    const used = fitting(lines, this.#lines);
    this.#machine.tell("breakpoints", { lines: used });
    return used;
  }
  toggleDebug() { }
  #end(state, error = null) {
    if (this.state !== "running") return;
    this.state = state;
    this.paused = false;
    clearInterval(this.#counting);
    for (const s of this.#sounds.values()) {
      s.now?.pause();
      URL.revokeObjectURL(s.url);
    }
    this.#machine.close();
    this.#isOver();
    this.#options.onEnd?.(state, error);
  }
  /** Python itself did not work. */
  fail(message) { this.#end("error", { message, stack: [] }); }
  stop() { this.#end("stopped"); }
  dispose() {
    this.stop();
    this.#canvas?.remove();
  }
}

/** Lines without a statement stand for the next one. */
function fitting(lines, known) {
  const used = {};
  for (const [path, all] of Object.entries(lines)) used[path] = [...new Set([...all].map(n => known[path]?.find(k => k >= n) ?? known[path]?.at(-1)).filter(Boolean))];
  return used;
}

/** All IDEs of a page share the machine that waits: { machine, used }. A start takes it along. */
let idle = null;
function waiting() {
  if (!idle) {
    const mine = idle = { machine: new Machine(), used: "", isWarm: false };
    mine.machine.ready.then(() => { mine.isWarm = true; }, () => { if (idle === mine) idle = null; });
  }
  return idle;
}

export default class Python {
  classes = []; ready = Promise.resolve(); #isGerman; #findTests; #packages; #last = null;

  constructor({ isGerman, findTests, packages = () => null }) {
    this.#packages = () => [packages() ?? []].flat().filter(p => typeof p === "string").map(p => /[/]/.test(p) ? new URL(p, document.baseURI).href : p);
    this.#isGerman = isGerman;
    this.#findTests = findTests;
  }
  /** Whether a start would have to wait for Python itself. */
  get isWarm() { return !!idle?.isWarm; }

  /** The file to run: main.py, unless another one is on the screen that says it can be started. */
  mainOf(files, current) {
    const startable = Object.keys(files).filter(p => !isTestFile(p)), isMain = p => /^if\s+__name__\s*==/m.test(files[p]);
    if (startable.includes(current) && (!startable.includes("main.py") || isMain(current))) return current;
    return startable.includes("main.py") ? "main.py" : startable[0] ?? null;
  }
  explain(error) { return explainCrash(error.message, this.#isGerman()); }

  compile(files) {
    const key = JSON.stringify([files, this.#isGerman(), this.#packages()]);
    if (this.#last?.key !== key) {
      const result = this.#compile({ ...files });
      this.#last = { key, result };
      result.catch(() => { if (this.#last?.result === result) this.#last = null; });
    }
    return this.#last.result;
  }
  async #compile(files) {
    // another IDE of the page may take the machine away for its program
    const ask = async (tries = 3) => {
      const mine = waiting();
      try { return { mine, found: await mine.machine.ask("check", { files, packages: this.#packages() }) }; } catch (e) {
        if (e.message !== "closed" || !tries) throw e;
        return ask(tries - 1);
      }
    };
    const { mine, found } = await ask(), uses = found.uses.join();
    // what the program will need can be loaded while it is written
    if (uses !== mine.used && mine === idle) mine.machine.ask("use", { uses: found.uses }).catch(() => { });
    mine.used = uses;
    return { ok: found.ok, files, mains: Object.keys(files).filter(p => !isTestFile(p)), tests: this.#findTests(files), classes: found.ok || found.classes.length ? found.classes : null, uses: found.uses, lines: found.lines, messages: found.messages.map(m => explain(m, files, this.#isGerman())) };
  }

  /** `options`: as for `Jaja`. */
  async run(program, options) {
    const files = new Map(Object.entries(program.files));
    await Promise.all(Object.entries(options.assets ?? {}).map(async ([path, from]) => {
      if (from instanceof Uint8Array) return void files.set(path, from);
      const answer = await fetch(from).catch(() => null);
      if (answer?.ok) files.set(path, new Uint8Array(await answer.arrayBuffer()));
    }));
    for (const [path, bytes] of options.files ?? []) if (!(path in program.files)) files.set(path, new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    const { machine } = waiting();
    idle = null;
    const session = new Session(machine, program, options, () => waiting()), breakpoints = fitting(options.breakpoints ?? {}, program.lines);
    machine.ask("run", { files: [...files], pixelRatio: devicePixelRatio, job: { main: options.main, tests: options.tests ? program.tests : null, isGerman: this.#isGerman(), uses: program.uses, packages: this.#packages(), breakpoints } }).catch(e => { if (e.message !== "closed") session.fail(e.message); });
    return session;
  }

  // ---- help with the code; none while a program has the only machine
  async #ask(task, data) {
    return idle && await idle.machine.ask(task, data).catch(e => {
      if (e.message !== "closed") console.warn("Codebude:", e);
      return null;
    });
  }
  complete(files, file, position) { return this.#ask("complete", { files, file, position }); }
  info(index) { return this.#ask("info", { index }); }
  describe(files, file, position) { return this.#ask("describe", { files, file, position }); }
  usages(files, file, position) { return this.#ask("usages", { files, file, position }); }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

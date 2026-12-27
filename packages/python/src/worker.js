// A worker with Python (Pyodide). It looks at programs until it is asked to run one; that is its last task, so every run begins clean.
import { files as places } from "./files.js";
import { createTurtleCanvas } from "./turtle-canvas.js";

// Pyodide asks for its files in one folder. Where a bundler has moved and renamed them, they are found by their names.
const BASE = "https://pyodide.invalid/", load = fetch;
globalThis.fetch = (what, options) => {
  const url = String(what?.url ?? what);
  return url.startsWith(BASE) ? load(places[url.slice(BASE.length)], options) : load(what, options);
};
/** What programs can import, and the package it is in. */
export const PACKAGES = { numpy: "numpy", pandas: "pandas", matplotlib: "matplotlib", PIL: "pillow", pygame: "pygame-ce", sympy: "sympy" };
const post = postMessage.bind(globalThis), clock = performance.now.bind(performance), later = setTimeout.bind(globalThis);
let py, look, runner, loadedJedi = null;

// ---- parts of a page that pygame looks for
/** Something that events can be sent to. */
class Stub {
  handlers = new Map(); style = {}; id = "canvas"; tabIndex = 0; nodeName = "CANVAS";
  addEventListener(type, f) { this.handlers.set(type, [...this.handlers.get(type) ?? [], f]); }
  removeEventListener(type, f) { this.handlers.set(type, (this.handlers.get(type) ?? []).filter(g => g !== f)); }
  send(type, event) { for (const f of this.handlers.get(type) ?? []) (f.handleEvent ?? f).call(f, event); }
  setAttribute() { }
  removeAttribute() { }
  focus() { }
  setPointerCapture() { }
}
/** The canvas that Python draws on. What is drawn goes to the page as a picture. */
class Surface extends Stub {
  canvas = new OffscreenCanvas(1, 1); pixelRatio = 1; last = 0; timer = 0;
  get width() { return this.canvas.width; }
  set width(w) { this.canvas.width = w; }
  get height() { return this.canvas.height; }
  set height(h) { this.canvas.height = h; }
  /** In pixels of the program. */
  get size() { return [parseFloat(this.style.width) || this.width, parseFloat(this.style.height) || this.height]; }
  getBoundingClientRect() {
    const [width, height] = this.size;
    return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height };
  }
  get clientWidth() { return this.size[0]; }
  get clientHeight() { return this.size[1]; }
  getContext(kind) {
    if (kind !== "2d") return null;
    const context = this.canvas.getContext("2d");
    if (!Object.hasOwn(context, "putImageData")) context.putImageData = (...a) => {
      OffscreenCanvasRenderingContext2D.prototype.putImageData.apply(context, a);
      this.onFrame();
    };
    return context;
  }
  onFrame() {
    if (clock() - this.last >= 14) this.show();
    else this.timer ||= later(() => this.show(), 15);
  }
  show() {
    clearTimeout(this.timer);
    this.timer = 0;
    this.last = clock();
    const [width, height] = this.size, bitmap = this.canvas.transferToImageBitmap();
    post({ event: "frame", bitmap, width, height }, [bitmap]);
  }
  /** At the end: what still waits. */
  flush() { if (this.timer) this.show(); }
}
const surface = new Surface(), page = new Stub();
Object.assign(page, { querySelector: s => /canvas/.test(s) ? surface : null, getElementById: () => surface, createElement: () => new Surface(), body: surface, documentElement: surface, hidden: false, visibilityState: "visible", title: "", currentScript: null });

/** Key or mouse, as the page has sent it. */
function sendEvent(e) {
  const [w, h] = surface.size, x = (e.x ?? 0) * w, y = (e.y ?? 0) * h;
  const event = { ...e, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, offsetX: x, offsetY: y, target: surface, currentTarget: surface, timeStamp: clock(), pointerId: 1, preventDefault() { }, stopPropagation() { }, getModifierState: () => false };
  for (const type of e.types) for (const at of [surface, page]) at.send(type, { ...event, type });
}

// ---- output in portions
const written = { out: "", err: "" };
const MOST = 60000; // nobody reads more than this at once
let lastWrite = 0, writing = 0, unread = 0;
/** The page tells when it has shown a portion. Until then, only the latest output is kept. `isLast`: does not wait for that. */
function flush(isLast = true) {
  clearTimeout(writing);
  writing = 0;
  if (!isLast && unread > 1) {
    for (const kind of ["out", "err"]) if (written[kind].length > 2 * MOST) written[kind] = written[kind].slice(-MOST);
    return;
  }
  lastWrite = clock();
  for (const kind of ["out", "err"]) {
    if (written[kind]) {
      unread++;
      post({ event: "print", kind, text: written[kind].slice(-MOST) });
    }
    written[kind] = "";
  }
}

// ---- waiting
let input = null, resume = null, isAsked = false;
const sleeping = new Set(), channel = new MessageChannel(), turns = [];
channel.port1.onmessage = () => turns.shift()?.();
const turn = () => new Promise(done => {
  turns.push(done);
  channel.port2.postMessage(0);
});

// ---- sounds: the page plays them
const playing = new Map(), lengths = new Map();
function lengthOf(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 44 || v.getUint32(0) !== 0x52494646) return 0;
  const rate = v.getUint32(28, true);
  return rate ? (bytes.length - 44) / rate : 0;
}

let drawing = null;
const host = {
  write(kind, text) {
    if (written[kind === "out" ? "err" : "out"]) flush(); // in the right order
    written[kind] += text;
    if (clock() - lastWrite > 30) flush(false);
    else writing ||= later(flush, 30, false);
  },
  ask: () => {
    flush();
    surface.flush();
    post({ event: "ask" });
    return new Promise(done => { input = done; });
  },
  turn,
  wait: ms => {
    if (ms <= 0) return turn();
    return new Promise(done => {
      const wake = () => {
        clearTimeout(timer);
        sleeping.delete(wake);
        done();
      }, timer = later(wake, ms);
      sleeping.add(wake);
    });
  },
  paused(state) {
    flush();
    surface.flush();
    post({ event: "paused", stack: JSON.parse(state) });
  },
  resumed: () => new Promise(done => { resume = done; }),
  file(path, bytes) { post({ event: "file", path, bytes: bytes?.toJs() ?? null }); },
  tested(result) {
    flush();
    post({ event: "tested", result: JSON.parse(result) });
  },
  picture(bytes) {
    // a figure is as good as a frame
    drawing = createImageBitmap(new Blob([bytes.toJs()], { type: "image/png" })).then(bitmap => post({ event: "frame", bitmap, width: bitmap.width, height: bitmap.height }, [bitmap]));
  },
  sound(act, id, data, value) {
    const bytes = data?.toJs();
    if (act === "load") lengths.set(id, lengthOf(bytes));
    if (act === "play") playing.set(id, true);
    if (act === "stop") playing.delete(id);
    if (act === "silence") playing.clear();
    post({ event: "sound", act, id, bytes, value });
  },
  is_playing: id => id ? playing.has(id) : playing.size > 0,
  length_of: id => lengths.get(id) ?? 0,
};

/** Programs cannot reach the network or what the website has stored: they may come from somebody else. */
function shutIn() {
  const names = ["fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "WebTransport", "EventSource", "indexedDB", "caches", "BroadcastChannel", "Worker", "SharedWorker", "importScripts", "cookieStore", "RTCPeerConnection", "FileReaderSync", "webkitRequestFileSystem", "webkitRequestFileSystemSync", "webkitResolveLocalFileSystemURL", "showOpenFilePicker"];
  for (const name of names) for (let o = globalThis; o; o = Object.getPrototypeOf(o)) if (Object.hasOwn(o, name)) try { delete o[name]; } catch { } finally { if (Object.hasOwn(o, name)) try { Object.defineProperty(o, name, { value: undefined }); } catch { } }
  for (const name of ["storage", "serviceWorker", "locks", "sendBeacon"]) for (let o = navigator; o; o = Object.getPrototypeOf(o)) if (Object.hasOwn(o, name)) try { delete o[name]; } catch { }
}

const jsonOf = async name => (await load(places[name])).json();
async function start() {
  globalThis.document = page;
  globalThis.screen ??= { width: 1920, height: 1080, availWidth: 1920, availHeight: 1080, orientation: { type: "landscape-primary", addEventListener() { }, removeEventListener() { } } };
  const [{ loadPyodide }, sources] = await Promise.all([import(/* @vite-ignore */ /* webpackIgnore: true */ places["pyodide.mjs"]), jsonOf("modules.json")]);
  py = await loadPyodide({ indexURL: BASE, createPyodideModule: (await import(/* @vite-ignore */ /* webpackIgnore: true */ places["pyodide.asm.mjs"])).default });
  py.FS.mkdirTree("/lib/codebude");
  py.FS.mkdirTree("/project");
  for (const [name, text] of Object.entries(sources)) py.FS.writeFile("/lib/codebude/" + name, text);
  py.registerJsModule("_codebude", host);
  py.runPython(`import sys; sys.path.insert(0, "/lib/codebude")`);
  py.unpackArchive(await (await fetch(BASE + "pyflakes.whl")).arrayBuffer(), "whl");
  look = py.pyimport("codebude_look");
}

let there = new Set();
/** The project as files that programs open: [[path, text or bytes]]. */
function write(files) {
  const now = new Set();
  for (const [path, content] of files) {
    const at = "/project/" + path;
    py.FS.mkdirTree(at.slice(0, at.lastIndexOf("/")));
    if (typeof content !== "string" || !there.has(at) || py.FS.readFile(at, { encoding: "utf8" }) !== content) py.FS.writeFile(at, content);
    now.add(at);
  }
  for (const at of there) if (!now.has(at)) py.FS.unlink(at);
  there = now;
}
const quiet = { messageCallback() { }, errorCallback: e => console.warn(e), checkIntegrity: false };
const use = async names => {
  const wanted = names.filter(n => n in PACKAGES).map(n => PACKAGES[n]);
  if (wanted.length) await py.loadPackage(wanted, quiet);
};
/** What a page wants besides: names on pypi.org, or addresses of wheels. Resolves to the modules that are there then. */
const added = new Map();
async function add(packages) {
  for (const name of packages) {
    if (!added.has(name)) added.set(name, (async () => {
      await py.loadPackage(["micropip"], quiet);
      const micropip = py.pyimport("micropip");
      try { await micropip.install(name); } catch (e) {
        console.warn("Codebude: this package could not be loaded:", name, e);
        added.delete(name);
      } finally { micropip.destroy(); }
    })());
    await added.get(name);
  }
  return packages.length ? JSON.parse(py.runPython(`import json, importlib.metadata; json.dumps([m for m in importlib.metadata.packages_distributions()])`)) : [];
}

const answers = {
  async start() { await start(); },
  async check({ files, packages = [] }) {
    const more = await add(packages);
    return JSON.parse(look.check(JSON.stringify({ files, modules: [...Object.keys(PACKAGES), ...more] })));
  },
  async jedi() { await (loadedJedi ??= py.loadPackage(["jedi"], quiet)); },
  async use({ uses }) { await use(uses); },
  async complete({ files, file, position }) {
    await answers.jedi();
    write(Object.entries(files));
    return JSON.parse(look.complete(file, position));
  },
  info: ({ index }) => look.info(index),
  async describe({ files, file, position }) {
    await answers.jedi();
    write(Object.entries(files));
    return JSON.parse(look.describe(file, position));
  },
  async usages({ files, file, position }) {
    await answers.jedi();
    write(Object.entries(files));
    return JSON.parse(look.usages(JSON.stringify(files), file, position));
  },
  async run({ files, job, pixelRatio }) {
    write(files);
    await use(job.uses);
    await add(job.packages);
    let canvas = null;
    if (job.uses.includes("turtle")) {
      canvas = createTurtleCanvas();
      surface.pixelRatio = Math.min(2, pixelRatio);
      canvas.__bindCanvas(surface);
      canvas.__resetState(surface);
      py.registerJsModule("_hyperbook_turtle", canvas);
    } else py.FS.unlink("/lib/codebude/turtle.py");
    if (job.uses.includes("pygame")) {
      py._module.canvas = surface;
      py.runPython(`import os; os.environ["SDL_EMSCRIPTEN_KEYBOARD_ELEMENT"] = "#canvas"`);
    }
    runner = py.pyimport("codebude_run");
    if (early.isPaused) runner.debugger.pause();
    if (early.breakpoints) job.breakpoints = early.breakpoints;
    shutIn();
    // Python reads this again and again while it computes: every few milliseconds, it is told to take a break
    let last = clock();
    const canWait = typeof WebAssembly.Suspending === "function";
    if (canWait) {
      py.setInterruptBuffer({
        get 0() {
          const now = clock();
          if (now - last < 40) return 0;
          last = now;
          return 10;
        }, set 0(v) { },
      });
    }
    post({ event: "started" });
    let result;
    try {
      result = JSON.parse(await (canWait ? runner.run.callPromising(JSON.stringify(job)) : runner.run(JSON.stringify(job))));
    } catch (e) {
      result = { state: "error", error: { kind: "Fatal", message: String(e?.message ?? e).split("\n").filter(Boolean).at(-1) ?? "", stack: [] } };
    }
    flush();
    // the last strokes may still wait for their turn
    await canvas?.drained();
    canvas?.__redraw();
    await drawing;
    surface.flush();
    let objects = null;
    try { objects = JSON.parse(runner.objects()); } catch { }
    post({ event: "ended", ...result, objects });
  },
};

/** Orders that came before the program had begun. */
const early = { isPaused: false, breakpoints: null };
/** What the page tells a running program. Python waits then, or it would not arrive. */
const orders = {
  shown() {
    unread--;
    if (!unread && (written.out || written.err)) flush();
  },
  input({ text }) {
    const done = input;
    input = null;
    done?.(text ?? undefined);
  },
  key: e => sendEvent(e.data),
  pause() {
    if (!runner) early.isPaused = true;
    runner?.debugger.pause();
    for (const wake of [...sleeping]) wake();
  },
  resume({ step }) {
    const done = resume;
    resume = null;
    done?.(step ?? undefined);
  },
  breakpoints({ lines }) {
    if (!runner) early.breakpoints = lines;
    runner?.debugger.change(JSON.stringify(lines));
  },
  set({ call, name, text }) { post({ event: "changed", stack: JSON.parse(runner.debugger.set(call, name, text)) }); },
  objects() { if (runner) post({ event: "objects", objects: JSON.parse(runner.objects()) }); },
  played: ({ id }) => playing.delete(id),
};

/** Why Python has not started. */
let failed = null;
let queue = Promise.resolve();
addEventListener("message", ({ data }) => {
  if (data.order) return orders[data.order]?.(data);
  queue = queue.then(async () => {
    try {
      if (failed) throw failed;
      const result = await answers[data.task](data);
      post({ id: data.id, result });
    } catch (e) {
      if (data.task === "start") failed = e;
      post({ id: data.id, failure: String(e?.message ?? e) });
    }
  });
});

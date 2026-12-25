import { sound } from "./sound.mjs";
// The test page: editor, compiler (worker.mjs), running, pausing.
const $ = id => document.getElementById(id), W = "org_openpatch_scratch_internal_window_WindowHost";
const N = globalThis.$N = { resources: new Map(), images: new Map(), write: (k, s) => print(s, k === "err" ? "err" : ""), out: s => print(s + "\n"), err: s => print(s + "\n", "err") };
N.services = { "org.openpatch.scratch.extension.Extension": ["tiled.Tiled", "ui.Ui", "drawing.Drawing", "actions.Actions", "gamepad.Gamepad"].map(n => `org.openpatch.scratch.${n}Extension`) };

// ---- console
let printed = 0;
function print(s, cls = "") {
  const c = $("console"), last = c.lastChild; if ((printed += s.length) > 200000) { c.replaceChildren(); printed = s.length; note("(older output removed)"); }
  if (last?.nodeName === "SPAN" && last.className === cls) last.append(s); else { const e = document.createElement("span"); e.className = cls; e.append(s); c.append(e); } c.scrollTop = c.scrollHeight;
}
const note = s => print(s + "\n", "note");

// ---- editor: files, line numbers, breakpoints
let files = {}, current = "", errors = [], at = null; const breakpoints = new Map(), short = n => n.slice(n.lastIndexOf("/") + 1);
function show(name) { current = name; $("code").value = files[name]; $("code").scrollTop = 0; tabs(); lines(); }
function tabs() { $("tabs").replaceChildren(...Object.keys(files).map(n => { const b = document.createElement("button"); b.textContent = short(n); b.role = "tab"; b.ariaSelected = n === current; if (errors.some(e => e.file === n)) b.className = "err"; b.onclick = () => show(n); return b; })); $("tabs").style.display = Object.keys(files).length > 1 ? "" : "none"; }
function lines() {
  const bp = breakpoints.get(current) ?? new Set(); $("gutter").replaceChildren(...$("code").value.split("\n").map((_, i) => { const d = document.createElement("div"); d.textContent = i + 1; if (bp.has(i + 1)) d.classList.add("bp"); if (errors.some(e => e.file === current && e.line === i + 1)) d.classList.add("err"); if (at?.file === current && at.line === i + 1) d.classList.add("at"); d.onclick = () => { bp.has(i + 1) ? bp.delete(i + 1) : bp.add(i + 1); breakpoints.set(current, bp); setBreakpoints(); lines(); }; return d; }));
  $("here").style.display = at?.file === current ? "block" : "none"; scroll();
}
function scroll() { $("gutter").scrollTop = $("code").scrollTop; if (at) $("here").style.top = 8 + (at.line - 1) * 21 - $("code").scrollTop + "px"; }
function go(file, line, column = 1) { if (!(file in files)) return; if (file !== current) show(file); const t = $("code"), ls = t.value.split("\n"), p = ls.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0) + column - 1; t.focus(); t.setSelectionRange(p, p); t.scrollTop = Math.max(0, (line - 8) * 21); scroll(); }
$("code").onscroll = scroll; $("code").oninput = () => { files[current] = $("code").value; errors = []; lines(); };
$("code").onkeydown = e => { if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); document.execCommand("insertText", false, "  "); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } };

// ---- compiler
const worker = new Worker("/worker.mjs", { type: "module" }), waiting = new Map(); let id = 0, ready;
const compile = (files, main) => new Promise(r => { waiting.set(++id, r); worker.postMessage({ id, files, main }); });
const started = new Promise(r => ready = r); worker.onmessage = e => e.data.ready ? ready(e.data) : (waiting.get(e.data.id)(e.data), waiting.delete(e.data.id)); worker.onerror = e => { $("status").textContent = "The compiler could not start: " + (e.message ?? "unknown error"); };

/** Classes with a main method: [name, is it the file's own (compact) class]. */
function mains(fs) { return Object.entries(fs).filter(([, t]) => /\bvoid\s+main\s*\(/.test(t.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ""))).map(([n, t]) => { const p = /^\s*package\s+([\w.]+)\s*;/m.exec(t)?.[1]; return (p ? p + "." : "") + short(n).replace(/\.java$/, ""); }); }

const bare = t => t.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, m => m.replace(/[^\n]/g, " "));
/** Test classes with their methods: [class name, [methods], before each, after each, before all, after all]. */
function tests(fs) {
  return Object.entries(fs).flatMap(([n, t]) => {
    t = bare(t); if (!/@Test\b/.test(t)) return []; const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(t)?.[1];
    // one part of the text per class at the outer level
    const at = []; let deep = 0; for (const m of t.matchAll(/[{}]|\bclass\s+(\w+)/g)) { if (m[0] === "{") deep++; else if (m[0] === "}") deep--; else if (!deep) at.push([m[1], m.index]); }
    return at.flatMap(([name, i], k) => { const r = one(name, t.slice(i, at[k + 1]?.[1])); return r[1].length ? [r] : []; });
    function one(name, t) { const all = a => [...t.matchAll(new RegExp("@" + a + "\\b(?!\\s*(?:public\\s+|final\\s+)*class)(?:\\s*@\\w+(?:\\([^)]*\\))?)*\\s*(?:public\\s+|static\\s+|final\\s+)*void\\s+(\\w+)\\s*\\(", "g"))].map(m => m[1]);
    return [(pkg ? pkg + "." : "") + name, all("Test"), all("BeforeEach"), all("AfterEach"), all("BeforeAll"), all("AfterAll")]; }
  });
}

// ---- WebGL and input, both from Scratch's existing browser backend
const s4j = await (await fetch("/s4j.js")).text();
function graphics(js, w, h) {
  const canvas = document.createElement("canvas"); canvas.tabIndex = 0; canvas.ariaLabel = "Stage"; canvas.style.width = w + "px"; canvas.style.aspectRatio = w + "/" + h; const d = devicePixelRatio || 1; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true }); if (!gl) throw new Error("This browser has no WebGL 2.");
  const api = new Function("gl", s4j.slice(s4j.indexOf("const objects"), s4j.indexOf("// ---- window and input")) + "return glApi")(gl), G = {};
  for (const m of new Set([...js.matchAll(/\.(gl[A-Z]\w*\$[\w$]*)\(/g)].map(x => x[1]))) {
    const n = m.slice(2, m.indexOf("$")); let k = n[0].toLowerCase() + n.slice(1); if (!api[k]) k = k.replace(/s$/, ""); const f = api[k];
    G[m] = n === "ReadPixels" ? (x, y, w, h, a, b, out) => out.set(api.readPixels(x, y, w, h)) : n === "GetIntegerv" ? (p, out) => out.set(api.getIntegerv(p)) : n === "BufferData" ? (t, d, c, u) => api.bufferData(t, d.subarray(0, c), u) : n === "VertexAttribPointer" ? (a, b, c, d, e, o) => f(a, b, c, d, e, Number(o)) : f ?? (() => { throw new Error("GL " + m); });
  }
  const src = s4j.slice(s4j.indexOf("const events = []"), s4j.indexOf("/** Framebuffer at device pixels")).replaceAll("window.addEventListener", "canvas.addEventListener");
  let last = ""; for (const t of ["keydown", "keyup"]) canvas.addEventListener(t, e => { last = e.key; }, true); const events = new Function("canvas", "unlockAudio", src + "return events")(canvas, () => {}), push = events.push.bind(events); events.push = (...a) => { for (const e of a) if (e[0] === 1) e.name = last; return push(...a); };
  const poll = H => { for (const e of events.splice(0)) { const [k, a, b, c] = e; if (k === 1) { if (c !== 2) H.key$int$String$boolean(a, e.name?.length === 1 ? e.name : null, c === 1); } else if (k === 2) H.typed$int(a); else if (k === 3) { const z = w / (canvas.clientWidth || w); H.move$double$double(a * z - w / 2, h / 2 - b * z); } else if (k === 4) H.button$int$boolean(a, b === 1); else H.wheel$double(-b); } };
  const fit = () => { const d = devicePixelRatio || 1, x = Math.max(1, Math.round((canvas.clientWidth || w) * d)), y = Math.max(1, Math.round(x * h / w)); if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; } };
  return { canvas, G, poll, fit, w, h, free: () => gl.getExtension("WEBGL_lose_context")?.loseContext() };
}
const audio = sound("org.openpatch.scratch.play.", N); addEventListener("pointerdown", () => audio.unlock(), true); addEventListener("keydown", () => audio.unlock(), true);
N["org.openpatch.scratch.play.PlayDisplay.gamepads"] = max => { let pads = []; try { pads = navigator.getGamepads?.() ?? []; } catch { } return Float64Array.from([...pads].filter(p => p?.connected && p.mapping === "standard").slice(0, max).flatMap(p => [p.buttons.reduce((s, b, i) => s | (i < 17 && b.pressed ? 1 << i : 0), 0), ...[0, 1, 2, 3].map(i => p.axes[i] ?? 0), p.buttons[6]?.value ?? 0, p.buttons[7]?.value ?? 0])); };
/** Files that programs write: they stay in this browser. */
class Files extends Map {
  constructor() { super(); for (const k of Object.keys(localStorage)) if (k.startsWith("jaja/")) super.set(k.slice(5), Int8Array.from(atob(localStorage[k]), c => c.charCodeAt(0))); }
  set(k, b) { super.set(k, b); let s = ""; for (const x of b) s += String.fromCharCode(x & 255); try { localStorage["jaja/" + k] = btoa(s); } catch { console.warn("no room to keep " + k); } return this; }
  delete(k) { delete localStorage["jaja/" + k]; return super.delete(k); }
}
N.files = new Files();
let glNow = null, js = ""; N["org.openpatch.scratch.play.PlayPlatform.gl0"] = () => glNow; N["org.openpatch.scratch.play.PlayPlatform.image"] = name => N.images.get(name.replace(/^\//, "")) ?? null;
N["org.openpatch.scratch.play.PlayPlatform.list"] = folder => [...N.resources.keys()].filter(f => f.startsWith(folder + "/")).map(f => f.slice(folder.length + 1));
/** channels, samples per second, number of samples of an Ogg Vorbis file */
N["org.openpatch.scratch.play.PlayPlatform.ogg"] = b => { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let i = b.length - 14; while (i > 0 && v.getUint32(i) !== 0x4f676753) i--; return Int32Array.of(v.getUint8(39), v.getUint32(40, true), Number(v.getBigInt64(i + 6, true))); };
// a program's files are looked up in its own folder first, as if it had been started there
for (const k of ["resources", "images"]) { const get = N[k].get.bind(N[k]); N[k].get = n => { const dir = current.includes("/") ? current.split("/").slice(0, current.startsWith("demos/") ? 2 : -1).join("/") + "/" : ""; return (dir ? get(dir + n) : undefined) ?? get(n); }; }

// ---- running: main and the game are coroutines; both stop at breakpoints and give the page its turn
let run_ = null, began = 0, ticks = 0, checked = 0, chunk = 1, budget = 10; const SLICE = 3e6;
/** The Java lines of the plain versions on top of a JavaScript stack, found through the marks in the generated code. */
function where(stack) {
  const out = [], lines = where.lines ??= js.split("\n");
  for (const l of stack.split("\n")) {
    const m = /blob:.*:(\d+):\d+/.exec(l); if (!m) continue; if (/\$\$g/.test(l)) break; let line = 0;
    for (let i = m[1] - 1; i >= 0; i--) { const at = [...lines[i].matchAll(/\/\*@(\w+)(?: (\S+) (\S+?))?\*\//g)].at(i === m[1] - 1 ? 0 : -1); if (!at) continue; if (at[1] === "end" && i !== m[1] - 1) break; if (at[1] === "m") { if (line) out.push({ name: at[2], file: at[3], line }); break; } if (at[1] !== "end") line ||= +at[1]; }
  } return out;
}
const setBreakpoints = () => { if (run_) run_.D.left = 0, run_.D.fast = false, run_.D.breakpoints = new Set([...breakpoints].flatMap(([f, ls]) => [...ls].map(l => short(f) + ":" + l))); };
function buttons() { const r = run_; $("run").disabled = $("test").disabled = busy || !loaded; $("test").hidden = !tests(files).length; $("stop").disabled = $("pause").disabled = !r; $("pause").disabled ||= !!r?.stopped; $("debug").hidden = !r?.stopped; }
let busy = false, loaded = false;
async function run(testing) {
  testing = testing === true;
  if (busy || !loaded) return; stop(); busy = true; buttons(); $("console").replaceChildren(); $("screen").replaceChildren(); printed = 0; errors = []; $("status").textContent = "Compiling …"; files[current] = $("code").value;
  if ($("examples").value.startsWith("Spielwerkstatt/")) { $("status").textContent = "Loading the pictures and sounds …"; await workshop(); $("status").textContent = "Compiling …"; }
  const suites = tests(files), main = mains(files), r = await compile(files, testing ? suites.map(s => s[0]) : main); busy = false; errors = r.messages.filter(m => m.error); tabs(); lines(); buttons();
  if (r.crash) { $("status").textContent = "The compiler crashed"; print(r.crash + "\n", "err"); return; }
  for (const m of r.messages.filter(m => m.error)) { const b = document.createElement("button"); b.textContent = `${short(m.file ?? "")}:${m.line}`; b.onclick = () => go(m.file, m.line, m.column); $("console").append(b, " "); print(" " + m.text + "\n\n", "err"); }
  if (!r.js) { $("status").textContent = errors.length + (errors.length === 1 ? " error" : " errors"); return; }
  if (testing) { try { await start(r, null, suites); } catch (e) { fail(e); finish("Stopped by an error"); } return; }
  if (!main.length) { $("status").textContent = "Nothing to run"; print("No class with a main method found.\n", "err"); return; }
  $("status").textContent = `Compiled in ${Math.round(r.ms)} ms, together with Scratch`;
  try { await start(r, main[0]); } catch (e) { fail(e); finish("Stopped by an error"); }
}
/** Runs all tests one after the other; a failed one does not stop the others. */
function* testing(J, suites) {
  const D = J.$D; let good = 0, bad = 0;
  for (const [name, methods, be, ae, ba, aa] of suites) {
    const cn = name.replaceAll(".", "_"), C = J[cn] ?? J["$$" + cn], call = function* (o, m) { const g = o[m + "$$$g"]; if (g) yield* g.call(o); else o[m + "$"](); }, make = () => new C()["$init$$c$" + cn](); note(name); C.$clinit?.();
    const one = function* (label, f) { const depth = D.frames.length; try { yield* f(); if (label) { good++; print("  ✓ " + label + "\n"); } } catch (e) { if (e instanceof D.Stop) throw e; D.frames.length = depth; bad++; print("  ✗ " + (label ?? "before or after the tests") + "\n", "err"); fail(e, "      "); } };
    if (ba.length) yield* one(null, function* () { for (const m of ba) yield* call(C[m + "$"] ? C : make(), m); });
    for (const m of methods) yield* one(m, function* () { const o = make(); for (const x of be) yield* call(o, x); try { yield* call(o, m); } finally { for (const x of ae) yield* call(o, x); } });
    if (aa.length) yield* one(null, function* () { for (const m of aa) yield* call(C[m + "$"] ? C : make(), m); });
  }
  print(`\n${good} of ${good + bad} tests passed\n`, bad ? "err" : "");
}
/** Asked by the running code every few statements: is there a breakpoint, a step to end, or is the time over? */
function stopAt(D, f) {
  const m = D.mode;
  if (m !== null || D.breakpoints.size > 0) {
    const n = D.frames.length; D.left = 0;
    if (m === "into" || m === "over" && n <= D.depth || m === "out" && n < D.depth || D.breakpoints.has(f.file + ":" + f.line)) { D.pause = "stop"; return true; }
    if ((++ticks & 15) !== 0) return false;
  }
  const now = performance.now(), took = now - checked; checked = now; chunk = took > 2 ? 1 : took > 0.5 ? Math.max(1, chunk >> 1) : took < 0.1 ? Math.min(256, chunk * 2) : chunk; D.left = m !== null || D.breakpoints.size > 0 ? 0 : chunk;
  if (now - began > budget) { D.pause = "time"; D.left = 0; return true; } return false;
}
async function start(r, main, suites) {
  js = r.js + "\nexport const $get = n => eval(n), $toJava = $catch, $text = $str;"; const url = URL.createObjectURL(new Blob([js], { type: "text/javascript" })); let J; try { J = await import(url); } finally { URL.revokeObjectURL(url); }
  const missing = r.jdk.filter(n => !has(J, n)); if (missing.length) { print("Jaja does not have these parts of Java yet, the program will fail if it uses them:\n", "err"); print(missing.map(n => "  " + nice(n)).join("\n") + "\n\n", "err"); }
  const D = J.$D; run_ = { J, D, tasks: [], game: null, wake: 0, gfx: null, last: performance.now(), fps: 0, n: 0, since: performance.now(), stopped: null, main, /* milliseconds of work for one second of the game */ cost: 1 };
  moveBreakpoints(r.js); setBreakpoints(); D.watch = true; D.where = s => { try { return where(s); } catch { return []; } }; where.lines = null; D.fuel = SLICE; D.out = () => { if (performance.now() - began > 10000) throw new Error("A loop inside a sort, a stream or a similar call did not end after 10 seconds."); D.fuel = SLICE; }; D.stop = f => stopAt(D, f);
  J.org_openpatch_scratch_play_PlayPlatform.install$(); J[W].$clinit?.(); if (suites) { run_.tasks.push({ name: "tests", gen: testing(J, suites), frames: [], wake: 0 }); buttons(); return frame(run_); }
  const C = J[main.replaceAll(".", "_")] ?? J["$$" + main]; C.$clinit?.();
  const cn = main.replaceAll(".", "_"), pick = o => o.main$String_A$$g ? o.main$String_A$$g([]) : o.main$$$g(), self = C.main$String_A$$g || C.main$$$g ? C : new C()["$init$$c$" + cn]();
  run_.tasks.push({ name: "main", gen: pick(self), frames: [], wake: 0 }); buttons(); frame(run_);
}
function has(J, n) { const [, c, k, m] = /^([^.#]+)([.#])(.*)$/.exec(n); let C; try { C = J.$get(c); } catch { return quiet.has(c); } if (k === ".") return m in C; const p = { java_lang_String: String, java_lang_Integer: Number, java_lang_Number: Number, java_lang_Boolean: Boolean, java_lang_Long: BigInt }[c]?.prototype ?? {}; return m in C.prototype || m in p || !!C.$isIface && !m.startsWith("$init") || m === "getClass$" || quiet.has(c); }
const quiet = new Set(["java_lang_Record", "java_lang_Enum", "java_lang_AbstractStringBuilder", "java_util_random_RandomGenerator"]);
N.spawn = (t, gen) => run_?.tasks.push({ name: t.getName$(), gen, frames: [], wake: 0, end: () => { t.alive = false; } });
const nice = n => { const [c, m] = n.split(/[.#]/); if (m.startsWith("$init")) return "new " + c.replaceAll("_", ".") + "(…)"; return c.replaceAll("_", ".") + (m[0] === "_" ? "." + m.slice(1) : "." + m.slice(0, m.indexOf("$")) + "(" + m.slice(m.indexOf("$") + 1).replaceAll("_A", "[]").replaceAll("$", ", ") + ")"); };

/** Breakpoints on lines without a statement move to the next one. */
function moveBreakpoints(js) {
  const stops = {}; for (const m of js.split("$D.enter(").slice(1)) { const f = /^"[^"]*","([^"]*)"/.exec(m)?.[1]; if (f) for (const l of m.matchAll(/\$f\.line=(\d+);/g)) (stops[f] ??= new Set()).add(+l[1]); }
  for (const [f, ls] of breakpoints) { const all = [...stops[short(f)] ?? []].sort((a, b) => a - b); breakpoints.set(f, new Set([...ls].map(l => all.find(x => x >= l) ?? l))); } lines();
}

/** Continues a coroutine for a while. True: it is done. */
function advance(r, t, ms = 10) {
  const D = r.D; D.frames = t.frames; D.fuel = SLICE; D.pause = null; began = checked = performance.now(); budget = ms; D.left = 0; D.fast = D.mode === null && D.breakpoints.size === 0;
  const x = t.gen.next(); if (x.done) return true; if (D.pause === null) t.wake = performance.now() + x.value; else if (D.pause === "stop") { D.mode = null; r.stopped = t; view(); } return false;
}
function timed(r, t) { const a = performance.now(); try { return advance(r, t, 40); } finally { t.busy += performance.now() - a; } }
function frame(r) {
  if (run_ !== r) return; const now = performance.now();
  try {
    if (!r.stopped) {
      for (const m of r.tasks.slice()) if (!r.stopped && now >= m.wake && advance(r, m)) { m.end?.(); r.tasks.splice(r.tasks.indexOf(m), 1); } const H = r.J[W];
      if (!r.stopped && H.isOpen$()) {
        if (!r.gfx) { r.gfx = graphics(js, H.width$(), H.height$()); glNow = r.gfx.G; const p = document.createElement("p"); p.id = "hint"; p.textContent = "Click the stage to use the keyboard in the game."; $("screen").replaceChildren(r.gfx.canvas, p); r.gfx.canvas.focus(); r.last = now; }
        if (r.J.$get("org_openpatch_scratch_internal_Game")._current) {
          if (!r.game) { r.gfx.poll(H); // a slow game: at most about 40 ms of steps between two pictures, it then runs in slow motion
          const dt = Math.min(0.25, Math.max(1 / 60, 40 / r.cost), (now - r.last) / 1000); r.last = now; const g = H.frame$double$$g ? H.frame$double$$g(dt) : { next() { H.frame$double(dt); return { done: true }; } }; r.game = { dt, busy: 0, name: "game", gen: g, frames: [], wake: 0 }; }
          if (now >= r.game.wake && timed(r, r.game)) { if (r.game.dt > 0.01) r.cost = r.cost * 0.7 + 0.3 * r.game.busy / r.game.dt; r.game = null; r.gfx.fit(); H.draw$int$int$double(r.gfx.canvas.width, r.gfx.canvas.height, r.fps); r.n++; }
        }
        if (now - r.since > 1000) { r.fps = r.n * 1000 / (now - r.since); r.n = 0; r.since = now; $("status").textContent = "Running, " + Math.round(r.fps) + " frames per second"; }
      } else if (!r.stopped && !r.tasks.length) return finish("Finished"); else if (!r.stopped && now - r.since > 1000) $("status").textContent = "Running …";
    }
  } catch (e) { if (e instanceof r.D.Stop) return finish("Finished"); fail(e); return finish("Stopped by an error"); }
  requestAnimationFrame(() => frame(r));
}
const lacks = e => { const m = e instanceof TypeError && /([\w$]+) is not a (function|constructor)/.exec(e.message)?.[1]; return m ? "Jaja does not have \"" + m.replace(/^\$init\$.*\$c\$/, "new ").replace(/^java_\w+?_(?=[A-Z])/, "").replace(/\$.*/, "") + "\" yet (" + e.message + ")" : null; };
function fail(e, indent = "") {
  const J = run_?.J; let x = e; if (J) try { x = J.$toJava(e); } catch { } const trace = x?.$trace ?? e?.$trace ?? [];
  print(indent + (indent ? "" : "Exception: ") + (lacks(e) ?? (J && x?.toString$ ? x.toString$() : String(e?.message ?? e))) + "\n", "err");
  for (const f of trace.slice(0, 15)) { const file = Object.keys(files).find(n => short(n) === f.f.file); if (indent && f.f.file === "Assertions.java") continue; print(indent + "  at " + f.f.name + " ", "err"); const b = document.createElement("button"); b.textContent = `${f.f.file}:${f.f.line}`; b.onclick = () => go(file, f.f.line); $("console").append(b); print("\n", "err"); }
  if (trace.length > 15) print("  …\n", "err");
  if (!(J && x?.toString$ && !(e instanceof Error && !x.js))) console.error(e); if (!trace.length && e?.stack) note(e.stack.split("\n").slice(0, 6).join("\n"));
}
function finish(text) { const r = run_; if (!r) return; run_ = null; audio.reset(); at = null; $("status").textContent = text; lines(); buttons(); if (r.gfx && text === "Stopped") r.gfx.free(); }
function stop() { if (run_) finish("Stopped"); }

// ---- debugger
const value = v => v === null || v === undefined ? "null" : typeof v === "string" ? JSON.stringify(v) : typeof v === "object" && ArrayBuffer.isView(v) || Array.isArray(v) ? "[" + Array.from(v.slice(0, 50), value).join(", ") + (v.length > 50 ? ", …" : "") + "]" : (() => { try { return run_.J.$text(v); } catch { return "?"; } })();
function row(t, k, v, set) { const r = t.insertRow(); r.insertCell().textContent = k; const c = r.insertCell(); if (set && typeof v === "number") { const i = document.createElement("input"); i.value = v; i.ariaLabel = k; i.onchange = () => { if (i.value.trim() !== "" && !isNaN(i.value)) set(Number.isInteger(v) ? Math.trunc(+i.value) : +i.value); view(); }; c.append(i); } else c.textContent = value(v); }
function view() {
  const r = run_, t = r?.stopped; buttons(); $("stack").replaceChildren(); $("vars").replaceChildren(); at = null; if (!t) { lines(); return; }
  const f = t.frames.at(-1), file = Object.keys(files).find(n => short(n) === f.file); $("status").textContent = "Paused in " + f.name + ", line " + f.line; at = { file, line: f.line }; if (file && file !== current) show(file); else lines(); const top = (f.line - 1) * 21; if (top < $("code").scrollTop || top > $("code").scrollTop + $("code").clientHeight - 60) $("code").scrollTop = Math.max(0, top - 120); scroll();
  for (const x of t.frames.toReversed()) { const y = $("stack").insertRow(); y.insertCell().textContent = x.name; y.insertCell().textContent = x.file + ":" + x.line; }
  const sc = f.scope(); for (const k in sc) { let v; try { v = sc[k][0](); } catch { continue; } if (v !== undefined) row($("vars"), k, v, sc[k][1]); }
  if (f.self) { const own = new Set(Object.keys(f.self).filter(k => k[0] === "_")); for (let C = Object.getPrototypeOf(f.self.constructor); C?.$name?.startsWith("org.openpatch."); C = null) for (const k of Object.keys(new C())) own.delete(k); for (const k of own) row($("vars"), "this." + k.slice(1), f.self[k], v => { f.self[k] = v; }); }
}
function resume(mode) { const r = run_; if (!r) return; const D = r.D; D.mode = mode || null; D.depth = r.stopped?.frames.length ?? 0; r.stopped = null; r.last = performance.now(); view(); if (!mode) { $("status").textContent = "Running …"; r.gfx?.canvas.focus(); } }
for (const b of $("debug").querySelectorAll("[data-mode]")) b.onclick = () => resume(b.dataset.mode);
$("pause").onclick = () => { if (run_ && !run_.stopped) { run_.D.mode = "into"; run_.D.left = 0; run_.D.fast = false; } }; $("run").onclick = () => run(); $("test").onclick = () => run(true); $("stop").onclick = stop;

// ---- start
const examples = await (await fetch("/examples.json")).json(), groups = {}; for (const k in examples) { const [g, n] = k.split("/"); (groups[g] ??= document.createElement("optgroup")).label = g; const o = document.createElement("option"); o.value = k; o.textContent = n; groups[g].append(o); } $("examples").append(...Object.values(groups));
function open(k) { stop(); files = { ...examples[k] }; breakpoints.clear(); errors = []; show(mains(files).length ? Object.keys(files).find(n => mains({ [n]: files[n] }).length) : Object.keys(files)[0]); $("examples").value = k; buttons(); } $("examples").onchange = () => open($("examples").value); open(Object.keys(examples)[0]);
let list = null, werk = null;
/** The files of the Spielwerkstatt are fetched when they are needed for the first time. */
const workshop = () => werk ??= load(list.werk.map(f => [f, "/werk/"]));
async function load(all) {
  if (!all) { list = await (await fetch("/files.json")).json(); all = [...list.resources.map(f => [f, "/res/"]), ...list.assets.map(f => [f, "/ex/"])]; } let i = 0;
  const one = async () => { while (i < all.length) { const [f, root] = all[i++], b = await (await fetch(root + f.split("/").map(encodeURIComponent).join("/"))).arrayBuffer(); N.resources.set(f, new Uint8Array(b)); if (!/\.(png|jpe?g)$/.test(f)) continue; try {
    const m = await createImageBitmap(new Blob([b]), { premultiplyAlpha: "none", colorSpaceConversion: "none" }), c = new OffscreenCanvas(m.width, m.height).getContext("2d"); c.drawImage(m, 0, 0); const d = c.getImageData(0, 0, m.width, m.height).data, out = new Int32Array(2 + m.width * m.height); out[0] = m.width; out[1] = m.height; for (let k = 0, j = 2; k < d.length; k += 4) out[j++] = d[k + 3] << 24 | d[k] << 16 | d[k + 1] << 8 | d[k + 2]; N.images.set(f, out); } catch (e) { console.warn(f, e); } } };
  await Promise.all(Array.from({ length: 12 }, one));
}
const [base] = await Promise.all([started, load()]); loaded = !!base.jdk; $("status").textContent = loaded ? "Ready" : "The compiler could not start"; if (!loaded) print((base.crash ?? base.messages.map(m => m.file + ":" + m.line + " " + m.text).join("\n")) + "\n", "err"); buttons();
window.play = { get sounds() { return audio.started; }, get J() { return run_?.J; }, test: () => run(true), get js() { return js; }, open, run, stop, resume, set: (n, t) => { files[n] = t; if (n === current) $("code").value = t; lines(); }, breakpoint: (f, l) => { breakpoints.set(f, new Set([l])); setBreakpoints(); lines(); }, get state() { return { ready: loaded, running: !!run_, stopped: !!run_?.stopped, status: $("status").textContent, console: $("console").textContent }; }, get names() { return Object.keys(examples); } };

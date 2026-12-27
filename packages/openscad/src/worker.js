// OpenSCAD and PythonSCAD in a worker. Every task gets a new instance of the program, as every call on a command line would; the compiled code is kept.
import { files as places } from "./files.js";

const libraries = new Map();
const read = async (name, as = "arrayBuffer") => {
  const answer = await fetch(places[name]);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer[as]();
};
const parts = {}, once = (name, load) => parts[name] ??= load().catch(e => {
  delete parts[name]; // the next task tries again
  throw e;
});
/** The program, its compiled code, the font, and for PythonSCAD its Python library and how it is started. */
const prepare = engine => Promise.all([
  once(engine, async () => (await import(/* @vite-ignore */ /* webpackIgnore: true */ places[engine + ".js"])).default), once(engine + ".wasm", async () => WebAssembly.compile(await read(engine + ".wasm"))), once("font", async () => new Uint8Array(await read("Roboto-Regular.ttf"))),
  ...engine === "pythonscad" ? [
    once("data", async () => new Response(new Blob([await read("pythonscad.bin")]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), once("start", () => read("codebude_scad.py", "text")),
  ] : [],
]);
/** What `use <BOSL2/std.scad>` needs: { path: text }. */
const library = name => {
  if (!libraries.has(name)) {
    const loading = read(`libraries/${name}.json`, "json");
    libraries.set(name, loading);
    loading.catch(() => libraries.delete(name));
  }
  return libraries.get(name);
};
const LIBRARIES = ["BOSL2", "MCAD"];
/** Folders and files of the engine's own disk. */
const RESERVED = new Set(["dev", "proc", "tmp", "home", "lib", "fonts", "etc", "boot", "project", "start.json"]);

/** Calls the program with the project's files: { lines, told: what codebude_scad.py says, result: bytes or null, failure }. */
async function call({ engine, files, main, given }, ending, args) {
  const [start, module, letters, data, python] = await prepare(engine), lines = [], told = [], print = text => text[0] === "\x01" ? told.push(JSON.parse(text.slice(1))) : lines.length < 2000 && lines.push(text);
  const scad = await start({
    noInitialRun: true, print: python ? text => text[0] === "\x01" ? print(text) : print("ECHO: " + text) : print, printErr: print, ...data && { getPreloadedPackage: () => data.slice(0) },
    instantiateWasm: (imports, done) => {
      WebAssembly.instantiate(module, imports).then(instance => done(instance, module));
      return {};
    },
  });
  const fs = scad.FS, write = (path, content) => {
    let folder = "";
    for (const part of path.split("/").slice(0, -1)) {
      folder += "/" + part;
      if (!fs.analyzePath(folder).exists) fs.mkdir(folder);
    }
    fs.writeFile("/" + path, content);
  };
  for (const place of ["fonts/fonts.conf", "etc/fonts/fonts.conf"]) write(place, '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig><dir>/fonts</dir><dir>/project</dir></fontconfig>');
  write("fonts/Roboto-Regular.ttf", letters);
  const own = new Set(files.map(([p]) => p.split("/")[0]));
  for (const [path, content] of files) write("project/" + path, content);
  const all = files.filter(([p]) => /\.(scad|py)$/i.test(p)).map(f => f[1]).join("\n");
  // </font.ttf>, "/parts/a.stl": from the project's folder on
  if (/[<"']\//.test(all)) for (const [path, content] of files) if (!RESERVED.has(path.split("/")[0])) write(path, content);
  for (const name of LIBRARIES) if (!own.has(name) && new RegExp(`(?:use|include)\\s*(?:<|\\([^)"']*["'])\\s*${name}/`).test(all)) for (const [path, text] of Object.entries(await library(name))) write(`project/${name}/${path}`, text);
  if (python) {
    write("start.json", JSON.stringify({ main, given: given ?? {} }));
    write("boot/codebude_scad.py", python);
    write("project/.codebude.py", "import sys\nsys.path.insert(0, '/boot')\nimport codebude_scad\ncodebude_scad.run(globals())\n");
    args = ["--trust-python", ".codebude.py", ...args];
  } else args = [main, ...define(given), ...args];
  fs.chdir("/project");
  const out = "/result." + ending;
  let failure = null;
  try { if (scad.callMain([...args, "-o", out])) failure = "exit"; } catch (e) { failure = typeof e === "number" ? "crash" : String(e?.message ?? e); }
  return { lines, told, failure, result: fs.analyzePath(out).exists ? fs.readFile(out) : null };
}

const about = new Map();
/** The variables at the top of a file with what their comments say about them, as OpenSCAD's customizer reads them. */
async function values(files, main) {
  const text = files.find(([p]) => p === main)?.[1] ?? "";
  if (!about.has(text)) {
    // the large libraries say nothing about them, and take long
    const alone = files.map(([p, c]) => [p, p === main ? c.replace(new RegExp(`(?:use|include)\\s*<\\s*(?:${LIBRARIES.join("|")})/[^>]*>`, "g"), "") : c]);
    const { result } = await call({ engine: "openscad", files: alone, main }, "param", ["--export-format=param"]);
    let found = [];
    try { found = JSON.parse(new TextDecoder().decode(result)).parameters ?? []; } catch { }
    if (about.size > 20) about.clear();
    about.set(text, found.filter(p => !p.name?.startsWith("$") && p.group !== "Hidden"));
  }
  return about.get(text);
}
const define = given => Object.entries(given ?? {}).flatMap(([name, value]) => ["-D", `${name}=${JSON.stringify(value)}`]);
const FAST = ["--backend=manifold"], SCAD = ["--enable=lazy-union", "-D", "$preview=true"];

/** Triangles by colour from the format OFF: [{ color: [r, g, b, a] or null, corners: Float32Array }]. */
function triangles(bytes) {
  const lines = new TextDecoder().decode(bytes).split("\n").map(l => l.trim()).filter(l => l && l[0] !== "#");
  let head = lines.shift().replace(/^OFF\s*/, "");
  if (!head) head = lines.shift();
  const [points, faces] = head.split(/\s+/).map(Number), at = new Float32Array(points * 3), parts = new Map();
  for (let i = 0; i < points; i++) {
    const [x, y, z] = lines[i].split(/\s+/);
    at.set([+x, +y, +z], i * 3);
  }
  for (let i = points; i < points + faces; i++) {
    const n = lines[i].split(/\s+/).map(Number), corners = n.slice(1, n[0] + 1), color = n.slice(n[0] + 1), key = color.join();
    if (!parts.has(key)) parts.set(key, []);
    const list = parts.get(key);
    for (let k = 1; k < corners.length - 1; k++) for (const c of [corners[0], corners[k], corners[k + 1]]) list.push(at[c * 3], at[c * 3 + 1], at[c * 3 + 2]);
  }
  return [...parts].map(([key, list]) => {
    const c = key ? key.split(",").map(Number) : null, by = c?.some(v => v > 1) ? 255 : 1;
    return { color: c && [c[0] / by, c[1] / by, c[2] / by, (c[3] ?? by) / by], corners: new Float32Array(list) };
  });
}

const tasks = {
  start: async ({ engine }) => void await prepare(engine),
  /** The model to look at: `parts` of a solid one, `flat` (SVG) of a drawing, neither if there is nothing. */
  async show(task) {
    const isPython = task.engine === "pythonscad", args = isPython ? FAST : [...FAST, ...SCAD], { lines, told, failure, result } = await call(task, "off", ["--export-format=off", ...args]), found = { lines, error: told.find(t => t.error) ?? null, parts: null, flat: null, isEmpty: false };
    if (lines.some(l => /not a 3D object/.test(l))) {
      const flat = await call(task, "svg", ["--export-format=svg", ...args]);
      found.flat = flat.result && new TextDecoder().decode(flat.result);
    } else if (result && !failure) found.parts = triangles(result);
    found.isEmpty = lines.some(l => /top level object is empty/i.test(l));
    if (failure && !["exit", "crash"].includes(failure)) found.lines.push("ERROR: " + failure);
    found.isCrash = failure === "crash";
    if (found.error) found.parts = found.flat = null;
    found.values = isPython ? told.filter(t => t.value).map(t => t.value) : lines.some(l => /^ERROR: Parser error/.test(l)) ? [] : await values(task.files, task.main);
    return found;
  },
  /** The model as a file: "stl", "3mf", "svg" or "dxf". */
  async export({ kind, ...task }) {
    const { result, failure, told } = await call(task, kind, ["--export-format=" + (kind === "stl" ? "binstl" : kind), ...FAST, ...task.engine === "openscad" ? SCAD.slice(0, 1) : []]);
    return failure || told.some(t => t.error) ? null : result;
  },
};
let queue = Promise.resolve();
addEventListener("message", ({ data }) => {
  queue = queue.then(async () => {
    try { postMessage({ id: data.id, result: await tasks[data.task](data) ?? null }); } catch (e) { postMessage({ id: data.id, failure: String(e?.message ?? e) }); }
  });
});

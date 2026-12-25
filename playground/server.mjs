// node playground/server.mjs [port]: the test page. Needs compiler/setup.sh and ../scratch-for-java.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), jaja = path.dirname(here), s4j = path.resolve(jaja, "../scratch-for-java"), ex = s4j + "/examples/src/main/java";
const werk = path.resolve(jaja, "../hyperbook-informatik/quellen/spielwerkstatt");
const type = { html: "text/html; charset=utf-8", mjs: "text/javascript", js: "text/javascript", wasm: "application/wasm", png: "image/png", json: "application/json" };
const java = d => Object.fromEntries(fs.readdirSync(d, { recursive: true }).filter(f => f.endsWith(".java") && !/(module|package)-info/.test(f)).sort().map(f => [f.replaceAll("\\", "/"), fs.readFileSync(path.join(d, f), "utf8")]));
function library() {
  const l = { ...java(jaja + "/libraries/junit"), ...java(jaja + "/libraries/nrw") }; for (const d of ["core", ...["tiled", "ui", "drawing", "actions", "gamepad", "save"].map(e => "extensions/" + e)]) Object.assign(l, java(`${s4j}/${d}/src/main/java`));
  l["org/openpatch/scratch/internal/window/WindowHost.java"] = fs.readFileSync(here + "/src/WindowHost.java", "utf8"); l["org/openpatch/scratch/play/PlayPlatform.java"] = fs.readFileSync(here + "/src/PlayPlatform.java", "utf8"); for (const c of ["PlayAudio", "PlayDisplay"]) l[`org/openpatch/scratch/play/${c}.java`] = fs.readFileSync(`${here}/src/${c}.java`, "utf8"); return l;
}
function examples() {
  const out = {}; for (const f of fs.readdirSync(here + "/examples").sort()) out["First steps/" + f.replace(/^\d+-|\.java$/g, "").replaceAll("-", " ")] = { "Main.java": fs.readFileSync(`${here}/examples/${f}`, "utf8") };
  for (const d of fs.readdirSync(ex + "/demos").sort()) { const files = Object.fromEntries(Object.entries(java(`${ex}/demos/${d}`)).map(([n, t]) => [`demos/${d}/${n}`, t])); if (Object.keys(files).length) out["Scratch demos/" + d] = files; }
  for (const [n, t] of Object.entries(java(ex + "/reference"))) {
    const dir = n.includes("/") ? n.slice(0, n.lastIndexOf("/")) : null; // a folder is one example with several files
    if (dir) (out["Scratch reference/" + dir.replaceAll("/", " ")] ??= {})["reference/" + n] = t; else if (/static void main\(/.test(t)) out["Scratch reference/" + n.slice(0, -5)] = { ["reference/" + n]: t };
  } for (const d of fs.existsSync(werk) ? fs.readdirSync(werk).sort() : []) out["Spielwerkstatt/" + d.replace("spielwerkstatt-", "")] = Object.fromEntries(Object.entries(java(werk + "/" + d)).map(([n, t]) => [n, plainJUnit(t)])); return out;
}
/** Tests written for the online-ide, as plain Java: no @Test on the class, and JUnit's imports. */
function plainJUnit(t) {
  if (!/@Test\b/.test(t) || /^import .*junit/m.test(t)) return t; const s = t.replace(/^@Test\s*\n(?=(public )?class )/m, "");
  return "import static org.junit.jupiter.api.Assertions.*;\nimport org.junit.jupiter.api.*;\n\n" + s;
}
const werkFiles = path.resolve(jaja, "../hyperbook-informatik/archives/spielwerkstatt");
const files = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { recursive: true }).map(f => f.replaceAll("\\", "/")).filter(f => /\.(png|jpg|frag|tmx|tsx|ttf|json|txt|csv|xml|fnt|wav|mp3|ogg)$/.test(f));
const assets = () => files(ex);
const resources = () => fs.readdirSync(s4j + "/core/src/main/resources", { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(s4j + "/core/src/main/resources", path.join(f.parentPath, f.name)).replaceAll("\\", "/")).filter(f => /\.(png|xml|ttf|txt|json|wav|mp3|ogg)$/.test(f));
const made = { "/library.json": library, "/examples.json": examples, "/files.json": () => ({ resources: resources(), assets: assets(), werk: files(werkFiles).filter(f => f.startsWith("assets/")) }) };
const roots = { "/wasm/": jaja + "/compiler/build/generated/teavm/wasm-gc/", "/res/": s4j + "/core/src/main/resources/", "/ex/": ex + "/", "/werk/": werkFiles + "/" };
const single = { "/": here + "/index.html", "/sdk.zip": jaja + "/compiler/build/sdk.zip", "/runtime.js": jaja + "/spike/runtime/runtime.js", "/s4j.js": s4j + "/web/src/main/resources/org/openpatch/scratch/web/s4j.js", "/play.mjs": here + "/play.mjs", "/sound.mjs": here + "/sound.mjs", "/worker.mjs": here + "/worker.mjs" };
export function serve(port) {
  const s = http.createServer((q, r) => {
    let p; try { p = decodeURIComponent(new URL(q.url, "http://x").pathname); } catch { r.writeHead(400); return r.end(); }
    if (made[p]) { r.writeHead(200, { "content-type": type.json, "cache-control": "no-store" }); return r.end(JSON.stringify(made[p]())); }
    let f = single[p]; for (const k in roots) if (p.startsWith(k)) { f = path.resolve(roots[k], p.slice(k.length)); if (!f.startsWith(path.resolve(roots[k]) + path.sep)) f = null; }
    if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": type[f.split(".").pop()] ?? "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(r);
  }); return new Promise((ok, no) => { s.once("error", no); s.listen(port, "127.0.0.1", () => ok(s)); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(+(process.argv[2] ?? 4180)); console.log(`Jaja test page: http://127.0.0.1:${s.address().port}/`); }

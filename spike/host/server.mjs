// node host/server.mjs [port]: serves the demo page. /res/ is Scratch's resources folder.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), s4j = path.resolve(here, "../../scratch-for-java");
const types = { html: "text/html", mjs: "text/javascript", js: "text/javascript", png: "image/png", java: "text/plain; charset=utf-8" };
const assets = () => { const root = s4j + "/examples/src/main/java"; return ["demos/shader", "demos/tiled", "demos/ui", "reference/assets"].flatMap(d => fs.readdirSync(path.join(root, d), { recursive: true }).map(f => d + "/" + f)).filter(f => /\.(png|frag|tmx|tsx|ttf|json)$/.test(f)); };
export function serve(port) {
  const server = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (p === "/assets.json") { r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify(assets())); }
    if (p.startsWith("/ex/") ) { const f = path.join(s4j + "/examples/src/main/java", p.slice(4)); if (!assets().includes(p.slice(4))) { r.writeHead(404); return r.end(); } r.writeHead(200); return fs.createReadStream(f).pipe(r); }
    const [root, rel] = p.startsWith("/res/") ? [s4j + "/core/src/main/resources", p.slice(5)] : p === "/s4j.js" ? [s4j + "/web/src/main/resources/org/openpatch/scratch/web", "s4j.js"] : [here, p === "/" ? "host/demo.html" : p.slice(1)];
    const f = path.join(root, rel); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": types[f.split(".").pop()] ?? "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(r);
  });
  return new Promise(ok => server.listen(port, "127.0.0.1", () => ok(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(+(process.argv[2] ?? 4173)); console.log("http://127.0.0.1:" + s.address().port + "/"); }

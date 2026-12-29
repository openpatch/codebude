// node playground/server.mjs [port]: the test page. Needs `pnpm build` and ../scratch-for-java (for its examples).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assetFile } from "../platform/server/src/server/assets.js";

const here = path.dirname(fileURLToPath(import.meta.url)), jaja = path.dirname(here);
const demos = path.resolve(jaja, "../scratch-for-java/examples/src/main/java");
const workshop = path.resolve(jaja, "../hyperbook-informatik/quellen/spielwerkstatt");
const workshopFiles = path.resolve(jaja, "../hyperbook-informatik/archives/spielwerkstatt");
const ide = path.join(jaja, "packages/ide/dist/standalone");

const types = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript", mjs: "text/javascript", wasm: "application/wasm", png: "image/png", svg: "image/svg+xml", json: "application/json", webmanifest: "application/manifest+json", txt: "text/plain; charset=utf-8" };

const list = folder => !fs.existsSync(folder) ? [] : fs.readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile()).map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).sort();
const java = folder => Object.fromEntries(list(folder)
  .filter(f => f.endsWith(".java") && !/(module|package)-info/.test(f))
  .map(f => [f, fs.readFileSync(path.join(folder, f), "utf8")]));
const under = (prefix, files) => Object.fromEntries(Object.entries(files).map(([f, text]) => [prefix + f, text]));
const isAsset = f => /\.(png|jpg|frag|tmx|tsx|ttf|json|txt|csv|xml|fnt|wav|mp3|ogg)$/.test(f);
const links = (files, root) => Object.fromEntries(files.map(f => [f, root + f.split("/").map(encodeURIComponent).join("/")]));

/** Tests written for the online-ide, as plain Java: no @Test on the class, and JUnit's imports. */
function plainJUnit(text) {
  if (!/@Test\b/.test(text) || /^import .*junit/m.test(text)) return text;
  return "import static org.junit.jupiter.api.Assertions.*;\nimport org.junit.jupiter.api.*;\n\n" + text.replace(/^@Test\s*\n(?=(public )?class )/m, "");
}

/** Everything the page offers, as `<codebude-ide>` opens it. */
function examples() {
  const out = {}, assets = list(demos).filter(isAsset);
  for (const f of fs.readdirSync(path.join(here, "examples")).sort()) {
    out["First steps/" + f.replace(/^\d+-|\.java$/g, "").replaceAll("-", " ")] = { files: { "Main.java": fs.readFileSync(path.join(here, "examples", f), "utf8") } };
  }
  if (fs.existsSync(demos)) {
    for (const name of fs.readdirSync(path.join(demos, "demos")).sort()) {
      const folder = `demos/${name}/`, files = under(folder, java(path.join(demos, "demos", name)));
      if (Object.keys(files).length) out["Scratch demos/" + name] = { files, folder, assets: links(assets.filter(f => f.startsWith(folder)), "/demos/") };
    }
    const shared = links(assets.filter(f => f.startsWith("reference/")), "/demos/");
    for (const [name, text] of Object.entries(java(path.join(demos, "reference")))) {
      const folder = name.includes("/") ? name.slice(0, name.lastIndexOf("/")) : null; // a folder is one example with several files
      if (folder) (out["Scratch reference/" + folder.replaceAll("/", " ")] ??= { files: {}, folder: "reference/" + folder, assets: shared }).files["reference/" + name] = text;
      else if (/static void main\(/.test(text)) out["Scratch reference/" + name.slice(0, -5)] = { files: { ["reference/" + name]: text }, folder: "reference", assets: shared };
    }
  }
  if (fs.existsSync(workshop)) {
    const pictures = links(list(workshopFiles).filter(f => f.startsWith("assets/") && isAsset(f)), "/workshop/");
    for (const name of fs.readdirSync(workshop).sort()) {
      const files = Object.fromEntries(Object.entries(java(path.join(workshop, name))).map(([f, text]) => [f, plainJUnit(text)]));
      if (Object.keys(files).length) out["Spielwerkstatt/" + name.replace("spielwerkstatt-", "")] = { files, assets: pictures };
    }
  }
  return out;
}

const site = path.join(jaja, "site/dist"), app = path.join(jaja, "packages/ide/dist/app");
const roots = { "/ide/": ide, "/app/": app, "/site/": site, "/demos/": demos, "/workshop/": workshopFiles };

function find(address) {
  if (address === "/") return path.join(here, "index.html");
  if (address === "/play.js") return path.join(here, "play.js");
  if (["/app/", "/site/", "/app/projects/"].includes(address)) address += "index.html";
  for (const [prefix, root] of Object.entries(roots)) {
    if (!address.startsWith(prefix)) continue;
    const file = path.resolve(root, address.slice(prefix.length));
    if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

export function serve(port, headers = {}) {
  if (!fs.existsSync(ide)) throw new Error("Run `pnpm build` first");
  const server = http.createServer((request, response) => {
    const answer = (status, type) => response.writeHead(status, { "content-type": type, "cache-control": "no-cache", ...headers });
    let address;
    try { address = decodeURIComponent(new URL(request.url, "http://x").pathname); } catch { return answer(400, types.txt).end(); }
    if (address === "/examples.json") return answer(200, types.json).end(JSON.stringify(examples()));
    // the collection as it is at the moment, without a build
    const asset = address.startsWith("/app/asset-library/") && assetFile(path.join(jaja, "platform/server/src/web/asset-library"), address.slice("/app/asset-library/".length));
    if (asset) return answer(200, asset.type).end(asset.bytes);
    const file = find(address);
    if (!file) return answer(404, types.txt).end("not found");
    answer(200, types[path.extname(file).slice(1)] ?? "application/octet-stream");
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(+(process.argv[2] ?? 4180));
  console.log(`Codebude test page: http://127.0.0.1:${server.address().port}/`);
}

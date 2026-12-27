// node scripts/site.mjs: the website in site/dist (after `npm run build`): documentation, both variants of the IDE, and the IDE to download.
// APP_URL=https://codebude.openpatch.org/: the app is there, on a server of its own, and the documentation at DOCS. Without it, the website has the app in app/.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zip } from "../packages/ide/src/files.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), at = (...p) => path.join(root, ...p), dist = at("site/dist");
const APP = process.env.APP_URL ?? "", DOCS = APP ? "https://openpatch.github.io/codebude/" : "https://codebude.openpatch.org/";
if (APP && !/^https?:\/\/[^/]+\/$/.test(APP)) throw new Error("APP_URL must be an address that ends with its first /");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
// with its own copy of the IDE: without a connection, the app can only use what lies in its folder (a worker is matched by its own address)
if (!APP) fs.cpSync(at("packages/ide/dist/app"), path.join(dist, "app"), { recursive: true });
fs.cpSync(at("packages/ide/dist/standalone"), path.join(dist, "ide"), { recursive: true });
const pages = { "index.html": "Start", "app-guide.html": "Guide", "server.html": "For schools", "embed.html": "Embedding", "examples.html": "Examples", "libraries.html": "Libraries", "jaja.html": "Jaja" };
for (const name in pages) {
  const body = fs.readFileSync(at("site/pages", name), "utf8"), title = /<!-- title: (.*) -->/.exec(body)[1];
  const nav = Object.entries(pages).slice(1).map(([n, label]) => `<a href="${n}"${n === name ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  const needsIde = body.includes("<codebude-ide") && !body.includes('import "./ide/codebude-ide.js"');
  fs.writeFileSync(path.join(dist, name), (`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} – Codebude</title>
<meta name="description" content="Codebude: Java with Scratch for Java, Python, HTML, SQL and Typst in the browser, as an IDE for whole projects and as an element for any web page.">
<link rel="icon" href="logo-small.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="logo.png">
<link rel="stylesheet" href="site.css">
</head>
<body>
<div class="top"><nav aria-label="Pages"><a class="home" href="./"><img src="logo-small.svg" alt="" width="30" height="30">Codebude</a>${nav}<a href="https://github.com/openpatch/codebude">GitHub</a><a class="try" href="app/">Open the IDE</a></nav></div>
<main>
${body}</main>
<footer>Free software under the GPLv2 with the Classpath Exception: your programs and pages may have any license. <a href="https://github.com/openpatch/codebude/blob/main/THIRD-PARTY.md">Parts by others</a> · <a href="https://openpatch.org">OpenPatch</a></footer>
${needsIde ? '<script type="module" src="ide/codebude-ide.js"></script>\n' : ""}</body>
</html>
`).replaceAll("%DOCS%", DOCS).replaceAll('href="app/', `href="${APP || "app/"}`));
}
for (const f of ["site.css", "app.png"]) fs.copyFileSync(at("site", f), path.join(dist, f));
for (const f of ["logo.svg", "logo-small.svg", "logo.png"]) fs.copyFileSync(at("platform/server/src/web/public", f), path.join(dist, f));

// what examples.html shows
const { templates } = await import(at("packages/ide/dist/app/templates.js"));
// their pictures and sounds lie in the app; without it, beside the pages
const beside = from => {
  if (!APP) return "app/" + from;
  const file = decodeURIComponent(from), copy = path.join(dist, file);
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.copyFileSync(at("packages/ide/dist/app", file), copy);
  return from;
};
const examples = Object.fromEntries(templates.map(t => [t.id, { files: t.files, assets: Object.fromEntries(Object.entries(t.assets).map(([p, from]) => [p, beside(from)])) }]));
const demo = path.resolve(root, process.env.SCRATCH_FOR_JAVA ?? "../scratch-for-java", "examples/src/main/java/demos/shader");
examples.shader = { files: {}, assets: {} };
for (const f of fs.readdirSync(demo, { recursive: true, withFileTypes: true }).filter(f => f.isFile())) {
  const file = path.join(f.parentPath, f.name), name = path.relative(demo, file).replaceAll("\\", "/");
  if (/\.(java|frag|vert|glsl)$/.test(name)) examples.shader.files[name] = fs.readFileSync(file, "utf8").replace(/^package demos\.shader;\s*/, "").replaceAll("demos/shader/", "");
  else {
    const copy = path.join(dist, "shader", name);
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(file, copy);
    examples.shader.assets[name] = "shader/" + name;
  }
}
fs.writeFileSync(path.join(dist, "examples.json"), JSON.stringify(examples));

// to download: the IDE's folder, and a page that uses it
const folder = path.join(dist, "ide"), files = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name))
  .map(f => ["ide/" + path.relative(folder, f).replaceAll("\\", "/"), new Uint8Array(fs.readFileSync(f))]);
files.push(["example.html", new TextEncoder().encode(fs.readFileSync(at("site/example.html"), "utf8"))]);
fs.writeFileSync(path.join(dist, "codebude-ide.zip"), new Uint8Array(await zip(files).arrayBuffer()));
fs.writeFileSync(path.join(dist, ".nojekyll"), "");
console.log("site/dist is ready");

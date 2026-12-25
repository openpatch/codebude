// node scripts/site.mjs: the website in site/dist (after `npm run build`): documentation, both variants of the IDE, and the IDE to download.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zip } from "../packages/ide/src/files.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), at = (...p) => path.join(root, ...p), dist = at("site/dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const isPlace = f => !f.includes(path.join("app", "standalone"));
fs.cpSync(at("packages/ide/dist/app"), path.join(dist, "app"), { recursive: true, filter: isPlace });
fs.cpSync(at("packages/ide/dist/standalone"), path.join(dist, "ide"), { recursive: true });
// one copy of the IDE for everything
const app = path.join(dist, "app/app.js"), text = fs.readFileSync(app, "utf8");
if (!text.includes('"./standalone/jaja-ide.js"')) throw new Error("app.js has changed");
fs.writeFileSync(app, text.replace('"./standalone/jaja-ide.js"', '"../ide/jaja-ide.js"'));

const pages = { "index.html": "Start", "app-guide.html": "Full-page IDE", "embed.html": "Embedding", "examples.html": "Examples", "libraries.html": "Libraries", "runner.html": "Runner" };
for (const name in pages) {
  const body = fs.readFileSync(at("site/pages", name), "utf8"), title = /<!-- title: (.*) -->/.exec(body)[1];
  const nav = Object.entries(pages).slice(1).map(([n, label]) => `<a href="${n}"${n === name ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  const needsIde = body.includes("<jaja-ide") && !body.includes('import "./ide/jaja-ide.js"');
  fs.writeFileSync(path.join(dist, name), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} – Jaja</title>
<meta name="description" content="Jaja compiles and runs real Java in the browser: an embeddable IDE, a full-page IDE and a runner.">
<link rel="icon" href="cat.png">
<link rel="stylesheet" href="site.css">
</head>
<body>
<div class="top"><nav aria-label="Pages"><a class="home" href="./"><img src="cat.png" alt="" width="30" height="30">Jaja</a>${nav}<a href="https://github.com/openpatch/jaja">GitHub</a><a class="try" href="app/">Open the IDE</a></nav></div>
<main>
${body}</main>
<footer>Free software under the GPLv2 with the Classpath Exception: your programs and pages may have any license. <a href="https://github.com/openpatch/jaja/blob/main/THIRD-PARTY.md">Parts by others</a> · <a href="https://openpatch.org">OpenPatch</a></footer>
${needsIde ? '<script type="module" src="ide/jaja-ide.js"></script>\n' : ""}</body>
</html>
`);
}
for (const f of ["site.css", "app.png"]) fs.copyFileSync(at("site", f), path.join(dist, f));
fs.copyFileSync(at("packages/ide/app/cat.png"), path.join(dist, "cat.png"));

// what examples.html shows
const { templates } = await import(path.join(dist, "app/templates.js"));
const examples = Object.fromEntries(templates.map(t => [t.id, { files: t.files, assets: Object.fromEntries(Object.entries(t.assets).map(([p, from]) => [p, "app/" + from])) }]));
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
fs.writeFileSync(path.join(dist, "jaja-ide.zip"), new Uint8Array(await zip(files).arrayBuffer()));
fs.writeFileSync(path.join(dist, ".nojekyll"), "");
console.log("site/dist is ready");

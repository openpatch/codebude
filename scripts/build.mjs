// node scripts/build.mjs: puts together packages/*/dist. Needs the compiler (compiler/setup.sh) and ../scratch-for-java.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { blocks } from "./blocks.mjs";
import { buildCalliope } from "./calliope.mjs";
import { buildBlockflow } from "./blockflow.mjs";
import { openscadParts, pythonPackages, typstFonts } from "./downloads.mjs";
import { buildServer } from "../platform/server/scripts/build-server.mjs";
import { buildWeb } from "../platform/server/scripts/web.mjs";
import { writeWorker } from "./offline.mjs";
import { writeVersion } from "./version.mjs";
import { p5Names } from "./p5-names.mjs";
import { scadNames } from "./scad-names.mjs";
import { reference } from "./reference.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (...parts) => path.join(root, ...parts);
const scratch = path.resolve(root, process.env.SCRATCH_FOR_JAVA ?? "../scratch-for-java");
const wasm = at("compiler/build/generated/teavm/wasm-gc");

function need(file, how) {
  if (!fs.existsSync(file)) {
    console.error(`${file} is missing: ${how}`);
    process.exit(1);
  }
}
need(path.join(wasm, "jaja-compiler.wasm"), "run compiler/setup.sh");
need(at("compiler/build/sdk.zip"), "run compiler/setup.sh");
need(path.join(scratch, "core"), "clone openpatch/scratch-for-java next to jaja, or set SCRATCH_FOR_JAVA");

/** All files below a folder, with paths as Java and the web write them. */
const list = folder => fs.readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile())
  .map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/"))
  .sort();

function start(name) {
  const dist = at("packages", name, "dist");
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });
  for (const f of fs.readdirSync(at("packages", name, "src"))) fs.copyFileSync(at("packages", name, "src", f), path.join(dist, f));
  for (const f of ["LICENSE", "THIRD-PARTY.md", "openjdk.license.md"]) fs.copyFileSync(at(f), path.join(dist, f));
  return dist;
}

const java = folder => Object.fromEntries(list(folder)
  .filter(f => f.endsWith(".java") && !/(module|package)-info\.java$/.test(f))
  .map(f => [f, fs.readFileSync(path.join(folder, f), "utf8")]));

/** manifest.json, sources.json and resources.bin of a library. `hidden`: classes a program should not import. */
function library(name, sources, { resources = [], hidden = /\/internal\// } = {}) {
  const dist = start(name), manifest = JSON.parse(fs.readFileSync(at("packages", name, "library.json"), "utf8"));
  manifest.classes = Object.keys(sources).filter(f => !hidden.test(f)).map(f => f.slice(0, -5).replaceAll("/", "."));
  if (resources.length) {
    manifest.resources = {};
    const parts = [];
    let end = 0;
    for (const [file, from] of resources) {
      const bytes = fs.readFileSync(from);
      manifest.resources[file] = [end, end += bytes.length];
      parts.push(bytes);
    }
    fs.writeFileSync(path.join(dist, "resources.bin"), Buffer.concat(parts));
  }
  fs.writeFileSync(path.join(dist, "sources.json"), JSON.stringify(sources));
  fs.writeFileSync(path.join(dist, "manifest.json"), JSON.stringify(manifest));
  return dist;
}

// ---- the runner
{
  const dist = start("jaja");
  fs.renameSync(path.join(dist, "runtime.js"), path.join(dist, "runtime.txt")); // text for the compiler, not a module
  fs.copyFileSync(path.join(wasm, "jaja-compiler.wasm"), path.join(dist, "compiler.wasm"));
  fs.copyFileSync(path.join(wasm, "jaja-compiler.wasm-runtime.js"), path.join(dist, "compiler-loader.js"));
  fs.writeFileSync(path.join(dist, "sdk.bin"), gzipSync(fs.readFileSync(at("compiler/build/sdk.zip")), { level: 9 }));
}

// ---- the libraries
library("nrw", java(at("packages/nrw/java")));
library("junit", java(at("packages/junit/java")));
library("zeichnen", java(at("packages/zeichnen/java")));
library("ui", java(at("packages/ui/java")));
{
  const modules = ["core", ...["tiled", "ui", "drawing", "actions", "gamepad", "save"].map(e => "extensions/" + e)];
  const sources = Object.assign({}, ...modules.map(m => java(path.join(scratch, m, "src/main/java"))), java(at("packages/scratch/java")));
  // a project has one game: its saves are in the folder saves, not deep in the home folder of a computer
  const save = "org/openpatch/scratch/save/SaveData.java", place = 'path = root.resolve(gameId).resolve("saves").resolve(slot + ".json");';
  if (!sources[save].includes(place)) throw new Error("SaveData.java has changed: find the place of its files again");
  sources[save] = sources[save].replace(place, 'path = Path.of("/saves").resolve(slot + ".json");');
  const assets = path.join(scratch, "core/src/main/resources");
  const resources = list(assets).filter(f => /\.(png|xml|ttf|txt|json|wav|ogg)$/.test(f)).map(f => [f, path.join(assets, f)]);
  const dist = library("scratch", sources, { resources, hidden: /\/internal\/|\/scratch\/play\// });

  const catalog = JSON.parse(fs.readFileSync(path.join(scratch, "catalogs/api.json"), "utf8"));
  fs.writeFileSync(path.join(dist, "blocks.json"), JSON.stringify(blocks(catalog)));
  fs.writeFileSync(path.join(dist, "api.json"), JSON.stringify(reference(catalog)));
  fs.copyFileSync(path.join(scratch, "LICENSE.md"), path.join(dist, "scratch-for-java.license.md"));

  // OpenGL on WebGL: this part of Scratch for Java's browser version
  const s4j = fs.readFileSync(path.join(scratch, "web/src/main/resources/org/openpatch/scratch/web/s4j.js"), "utf8");
  const from = s4j.indexOf("  const objects"), to = s4j.indexOf("  // ---- window and input");
  if (from < 0 || to < from) throw new Error("s4j.js has changed: find the part with glApi again");
  fs.writeFileSync(path.join(dist, "gl.js"), `// From Scratch for Java (web/src/main/resources/org/openpatch/scratch/web/s4j.js)\nexport function glApi(gl) {\n${s4j.slice(from, to)}  return glApi;\n}\n`);
}

/** One module without imports, as text for exported programs. */
const single = (from, to) => build({ entryPoints: [from], outfile: to, bundle: true, format: "esm", minify: true, target: "es2023", legalComments: "none" });
await single(at("packages/scratch/dist/host.js"), at("packages/scratch/dist/part.js"));
await single(at("packages/zeichnen/dist/host.js"), at("packages/zeichnen/dist/part.js"));
await single(at("packages/ui/dist/host.js"), at("packages/ui/dist/part.js"));

// ---- the other languages
{
  const dist = start("python"), from = at("packages/python/node_modules/pyodide"), { folder, files, lock } = await pythonPackages(), to = path.join(dist, "pyodide");
  const isPython = f => f.endsWith(".py");
  fs.writeFileSync(path.join(dist, "modules.json"), JSON.stringify(Object.fromEntries(fs.readdirSync(dist).filter(isPython).map(f => [f, fs.readFileSync(path.join(dist, f), "utf8")]))));
  fs.readdirSync(dist).filter(isPython).forEach(f => fs.rmSync(path.join(dist, f)));
  fs.mkdirSync(to);
  for (const f of ["pyodide.asm.wasm", "python_stdlib.zip"]) fs.copyFileSync(path.join(from, f), path.join(to, f));
  // a package that only Node needs: Vite's development server would look for it, and for the source map
  for (const f of ["pyodide.mjs", "pyodide.asm.mjs"]) {
    const text = fs.readFileSync(path.join(from, f), "utf8");
    if (!/import\("ws"\)/.test(text)) throw new Error(f + " has changed: does it still need this?");
    fs.writeFileSync(path.join(to, f), text.replaceAll('import("ws")', "Promise.reject()").replace(/\n\/\/# sourceMappingURL=.*/, ""));
  }
  for (const f of files) fs.copyFileSync(path.join(folder, f), path.join(to, f));
  fs.writeFileSync(path.join(to, "pyodide-lock.json"), JSON.stringify(lock));
  // the names of the wheels change with Pyodide, so this one is not written by hand as in the other packages
  const places = [["modules.json", "modules.json"], ...fs.readdirSync(to).sort().map(f => [f, "pyodide/" + f])];
  fs.writeFileSync(path.join(dist, "files.js"), `// Where the files of this package are. Every address is written out: bundlers only take along what they can read here.\nexport const files = {\n${places.map(([name, file]) => `  ${JSON.stringify(name)}: new URL(${JSON.stringify("./" + file)}, import.meta.url).href,\n`).join("")}};\n`);
}
{
  const dist = start("sql"), from = at("packages/sql/node_modules/sql.js/dist");
  fs.writeFileSync(path.join(dist, "sqlite.js"), (await build({ stdin: { contents: 'import start from "sql.js/dist/sql-wasm-browser.js"; export default start;', resolveDir: at("packages/sql") }, bundle: true, format: "esm", minify: true, target: "es2023", legalComments: "none", external: ["fs", "path", "crypto"], write: false })).outputFiles[0].text);
  fs.copyFileSync(path.join(from, "sql-wasm-browser.wasm"), path.join(dist, "sql-wasm-browser.wasm"));
  // One self-contained module, loaded on first use and also usable in offline exports.
  const worker = await build({ entryPoints: [at("packages/nrw/worker/sqlite.js")], bundle: true, minify: true, format: "iife", target: "es2023", loader: { ".wasm": "binary" }, write: false });
  const nrw = at("packages/nrw/dist");
  const contents = `import { createDatabase } from "./database.js";
    export const source = ${JSON.stringify(worker.outputFiles[0].text)};
    export const create = session => createDatabase(session, () => source);`;
  await build({ stdin: { contents, resolveDir: nrw }, bundle: true, format: "esm", minify: true, target: "es2023", outfile: path.join(nrw, "part.js"), banner: { js: "/*! " + fs.readFileSync(path.join(from, "../LICENSE"), "utf8") + " */" } });
}
{
  const dist = start("typst"), { folder, files } = await typstFonts();
  await build({ entryPoints: [at("packages/typst/src/worker.js")], outfile: path.join(dist, "worker.js"), allowOverwrite: true, bundle: true, format: "esm", minify: true, target: "es2023", legalComments: "none", loader: { ".wasm": "empty" } });
  fs.copyFileSync(at("packages/typst/node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm"), path.join(dist, "typst-compiler.wasm"));
  fs.copyFileSync(at("packages/typst/node_modules/@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm"), path.join(dist, "typst-renderer.wasm"));
  fs.mkdirSync(path.join(dist, "fonts"));
  for (const f of files) fs.copyFileSync(path.join(folder, f), path.join(dist, "fonts", f));
}
{
  const dist = start("p5"), from = at("packages/p5/node_modules/p5");
  fs.copyFileSync(path.join(from, "lib/p5.min.js"), path.join(dist, "p5.min.js"));
  fs.copyFileSync(path.join(from, "license.txt"), path.join(dist, "p5.license.txt"));
  fs.writeFileSync(path.join(dist, "names.json"), JSON.stringify(p5Names(from)));
}
{
  const dist = start("openscad"), folder = await openscadParts(), { unzip } = await import("../packages/ide/src/files.js"), open = async name => await unzip(new Uint8Array(fs.readFileSync(path.join(folder, name))));
  fs.copyFileSync(at("packages/python/src/texts.js"), path.join(dist, "python-texts.js"));
  {
    const all = new Map(await open("pythonscad.zip")), data = Buffer.from(all.get("pythonscad.data")), places = [...new TextDecoder().decode(all.get("pythonscad.js")).matchAll(/"?filename"?: ?"([^"]+)", ?"?start"?: ?([\de.]+), ?"?end"?: ?([\de.]+)/g)].map(m => [m[1], +m[2], +m[3]]), names = places.find(([f]) => f.endsWith("_openscad-stubs/__init__.pyi"));
    if (places.length < 500 || !names) throw new Error("PythonSCAD's archive has changed: see scripts/build.mjs");
    fs.writeFileSync(path.join(dist, "pythonscad-names.json"), JSON.stringify(scadNames(data.toString("utf8", names[1], names[2]))));
    // pip is never installed: nothing instead of it, the places of the other files stay
    for (const [f, from, to] of places) if (f.includes("/ensurepip/_bundled/")) data.fill(0, from, to);
    for (const f of ["pythonscad.js", "pythonscad.wasm"]) fs.writeFileSync(path.join(dist, f), all.get(f));
    fs.writeFileSync(path.join(dist, "pythonscad.bin"), gzipSync(data, { level: 9 }));
  }
  for (const [f, bytes] of await open("openscad.zip")) if (/^openscad\.(js|wasm)$/.test(f)) fs.writeFileSync(path.join(dist, f), bytes);
  fs.copyFileSync(path.join(folder, "Roboto-Regular.ttf"), path.join(dist, "Roboto-Regular.ttf"));
  fs.mkdirSync(path.join(dist, "libraries"));
  for (const name of ["BOSL2", "MCAD"]) {
    const files = (await open(name + ".zip")).filter(([f]) => /\.scad$|^(LICENSE|lgpl-2\.1\.txt)$/i.test(f) && !/^(examples|tests)\//.test(f)).map(([f, bytes]) => [f, new TextDecoder().decode(bytes)]);
    fs.writeFileSync(path.join(dist, "libraries", name + ".json"), JSON.stringify(Object.fromEntries(files)));
  }
  await build({ entryPoints: [at("packages/openscad/src/view.js")], outfile: path.join(dist, "view.js"), allowOverwrite: true, bundle: true, format: "esm", minify: true, target: "es2023", legalComments: "none" });
}

start("ev3");
start("assembler");
await buildCalliope(start("calliope"));
{
  // Scratch's engine is AGPL-3.0-only: the package has a license of its own, and the IDE works without it
  const dist = at("packages/blockflow/dist");
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });
  await buildBlockflow(at("packages/blockflow"), dist);
}

// ---- the IDE: as modules for bundlers, and in one folder for plain web pages
{
  const dist = start("ide"), page = path.join(dist, "standalone"), media = path.join(dist, "blockly");
  // Exported HTML carries the runtime notices even when shared offline.
  const notice = file => JSON.stringify(fs.readFileSync(file, "utf8").trim());
  fs.writeFileSync(path.join(dist, "runtime-licenses.js"),
    `export const codebude = ${notice(at("LICENSE"))};\nexport const scratch = ${notice(path.join(scratch, "LICENSE.md"))};\n`);
  // what Blockly loads for its blocks
  fs.mkdirSync(media);
  for (const f of ["resize-handle.svg", "delete-icon.svg", "foldout-icon.svg", "handopen.cur", "handclosed.cur", "handdelete.cur"]) fs.copyFileSync(at("packages/ide/node_modules/blockly/media", f), path.join(media, f));
  await single(at("packages/ide/src/player.js"), path.join(dist, "player.js"));
  const names = { "@code-bude/jaja": "jaja", "@code-bude/jaja-scratch": "scratch", "@code-bude/jaja-nrw": "nrw", "@code-bude/jaja-junit": "junit", "@code-bude/jaja-zeichnen": "zeichnen", "@code-bude/jaja-ui": "ui", "@code-bude/python": "python", "@code-bude/sql": "sql", "@code-bude/typst": "typst", "@code-bude/p5": "p5", "@code-bude/openscad": "openscad", "@code-bude/ev3": "ev3", "@code-bude/calliope": "calliope", "@code-bude/blockflow": "blockflow", "@code-bude/assembler": "assembler" };
  // the editors for pictures, sounds and maps are a file of their own, loaded when they are needed
  // codebude-files is the small part of the IDE that whole pages need at once (files, ZIP, downloads); the IDE itself is loaded only when a project opens, see web/lib/ide-lib.js
  const { metafile } = await build({
    entryPoints: { "codebude-ide": path.join(dist, "index.js"), "codebude-files": path.join(dist, "files.js"), "codebude-editors": path.join(dist, "editors.js"), "codebude-explain": path.join(dist, "explain.js"), "codebude-designer": path.join(dist, "designer.js"), "codebude-edit-blocks": path.join(dist, "edit-blocks.js"), "codebude-edit-calliope": path.join(dist, "edit-calliope.js") }, outdir: page,
    bundle: true, format: "esm", minify: true, target: "es2023", legalComments: "none", metafile: true,
    plugins: [{
      name: "packages next to the IDE",
      setup(b) {
        b.onResolve({ filter: /^@code-bude\// }, ({ path: p }) => {
          const [scope, name, part = "index"] = p.split("/");
          return { path: `./${names[`${scope}/${name}`]}/${part}.js`, external: true };
        });
        b.onResolve({ filter: /^\.\/(editors|explain|designer|edit-blocks|edit-calliope)\.js$/ }, ({ kind, path: p }) => kind === "dynamic-import" ? { path: "./codebude-" + p.slice(2), external: true } : undefined);
      },
    }],
  });
  const licenses = inputs => {
    const used = new Set(Object.keys(inputs).map(f => /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(f)?.[0]).filter(Boolean));
    return [...used].sort().map(folder => {
      const file = fs.readdirSync(folder).find(f => /^licen[sc]e/i.test(f));
      if (!file) throw new Error(folder + " has no license file");
      return `${folder.replace(/^.*node_modules\//, "")}\n\n${fs.readFileSync(path.join(folder, file), "utf8")}`;
    }).join("\n----\n\n");
  };
  fs.writeFileSync(path.join(page, "codebude-ide.licenses.txt"), licenses(metafile.inputs));
  for (const f of ["LICENSE", "THIRD-PARTY.md", "openjdk.license.md"]) fs.copyFileSync(at(f), path.join(page, f));
  fs.cpSync(media, path.join(page, "blockly"), { recursive: true });
  fs.copyFileSync(path.join(dist, "player.js"), path.join(page, "player.js"));
  for (const name of Object.values(names)) fs.cpSync(at("packages", name, "dist"), path.join(page, name), { recursive: true, filter: f => !/\.d\.ts$/.test(f) });

  // for npm: the editor's own libraries are inside, because Vite's development server cannot use some of them as they are; the languages stay packages
  const forNpm = path.join(dist, "package"), { metafile: npm } = await build({ entryPoints: [path.join(dist, "index.js")], outdir: forNpm, bundle: true, splitting: true, format: "esm", minify: true, target: "es2023", legalComments: "none", metafile: true, external: ["@code-bude/*"], chunkNames: "part-[hash]",
    // not installed with the IDE because of its license, and bundlers stop at an import they cannot find
    plugins: [{ name: "optional", setup(b) {
      b.onResolve({ filter: /^@code-bude\/blockflow$/ }, () => ({ path: "blockflow", namespace: "optional" }));
      b.onLoad({ filter: /./, namespace: "optional" }, () => ({ contents: 'throw new Error("Projects with sprites need the package @code-bude/blockflow: install it, and set CodebudeIde.blockflow = () => import(\\"@code-bude/blockflow\\")");' }));
    } }] });
  fs.writeFileSync(path.join(forNpm, "licenses.txt"), licenses(npm.inputs));
  // the tool for folders on other websites: on npm in a package of its own, and beside the IDE for those without npm
  for (const [from, to] of [["index", path.join(start("cli"), "codebude.mjs")], ["assets-only", path.join(page, "asset-library.mjs")]]) await build({ entryPoints: [at(`packages/cli/src/${from}.js`)], outfile: to, bundle: true, format: "esm", platform: "node", target: "es2023", legalComments: "none" });
  for (const f of ["index.d.ts", "LICENSE", "THIRD-PARTY.md", "openjdk.license.md", "player.js"]) fs.copyFileSync(path.join(dist, f), path.join(forNpm, f));
  fs.cpSync(media, path.join(forNpm, "blockly"), { recursive: true });
}

// ---- the full-page app: dist/app, a folder that can be served as it is
{
  const from = at("platform/server/src/web"), app = at("packages/ide/dist/app");
  await buildWeb(app);
  fs.cpSync(at("packages/ide/dist/standalone"), path.join(app, "standalone"), { recursive: true });
  const demos = path.join(scratch, "examples/src/main/java/demos");
  const templates = JSON.parse(fs.readFileSync(path.join(from, "examples/about.json"), "utf8")).map(about => {
    const folder = about.id === "tiled" ? path.join(demos, "tiled") : path.join(from, "examples", about.id), files = {}, assets = {};
    for (const f of list(folder)) {
      if (/\.(java|md|tmx|tsx|txt|json|html|css|js|py|sql|csv|typ|bib|blocks|calliope|scad|scratch|asm)$/.test(f)) files[f] = fs.readFileSync(path.join(folder, f), "utf8").replace(/^package demos\.tiled;\s*/, "").replaceAll("demos/tiled/", "").replaceAll("demos.tiled.", "");
      else {
        const copy = path.join(app, "examples", about.id, f);
        fs.mkdirSync(path.dirname(copy), { recursive: true });
        fs.copyFileSync(path.join(folder, f), copy);
        assets[f] = `examples/${about.id}/${f.split("/").map(encodeURIComponent).join("/")}`;
      }
    }
    return { ...about, files, assets };
  });
  fs.writeFileSync(path.join(app, "templates.js"), `export const templates = ${JSON.stringify(templates)};\n`);
  fs.cpSync(path.join(from, "asset-library"), path.join(app, "asset-library"), { recursive: true });
  writeVersion(app, root); // before writeWorker, so that the service worker keeps it too
  writeWorker(app);
}

buildServer(at("packages/ide/dist/app"));

for (const name of ["jaja", "scratch", "nrw", "junit", "zeichnen", "ui", "python", "sql", "typst", "p5", "openscad", "ev3", "calliope", "blockflow", "assembler", "ide", "cli"]) {
  const dist = at("packages", name, "dist"), size = list(dist).reduce((sum, f) => sum + fs.statSync(path.join(dist, f)).size, 0);
  console.log(`packages/${name}/dist  ${(size / 1e6).toFixed(1)} MB`);
}

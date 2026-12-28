// Takes out of MakeCode what packages/calliope needs: the compiler, the simulator, the blocks and the libraries of the Calliope mini.
// Not in there: its editor, accounts, sharing, extensions, telemetry, and everything that asks a server.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Compiler } from "../packages/calliope/src/compiler.js";
import { LIBRARIES } from "../packages/calliope/src/project.js";
import { makecodeParts } from "./downloads.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), own = path.join(root, "packages/calliope");
const FIRMWARE = { "cb6c1be750edd5d01561c484a16d6e3b41b57d15b8d745d73bafba1a2cff0ea7": "mini1.hex", "411a920db1031b20f77b35e9d57b1d5d728b86f579064e7fdb4df207fc91cd09": "mini3.hex" };

/** TypeScript writes the numbers of these into its output, and they exist nowhere else. All that the blocks use, from localtypings/pxteditor.d.ts, localtypings/pxtarget.d.ts and pxtlib/tilemap.ts. */
const ENUMS = `const counted = names => Object.fromEntries(names.split(" ").map((n, i) => [n, i]));
pxt.editor = { ...pxt.editor, BlockLayout: { None: 0, Align: 1, Clean: 3, Flow: 4 }, FileType: { TypeScript: "typescript" } };
pxt.AssetType = { Image: "image", Tile: "tile", Tilemap: "tilemap", Animation: "animation", Song: "song", Json: "json" };
pxtc.SymbolKind = counted("None Method Property Function Variable Module Enum EnumMember Class Interface");
pxtc.ir = { ...pxtc.ir, CallingConvention: counted("Plain Async Promise") };`;

/** What the blocks take from the simulator (pxtsim/svg.ts, runtime.ts and simlib.ts): a few lines to draw with. The rest of it is only in simulator.txt. */
const DRAWING = `const hydrate = (el, props) => {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (k === "title") el.insertBefore(document.createElementNS("http://www.w3.org/2000/svg", "title"), el.firstChild).textContent = v;
    else el.setAttributeNS(null, k, v);
  }
};
export const pxsim = {
  svg: {
    hydrate, parseString: xml => new DOMParser().parseFromString(xml, "image/svg+xml").getElementsByTagName("svg").item(0),
    child(parent, name, props) {
      const el = document.createElementNS("http://www.w3.org/2000/svg", name);
      hydrate(el, props);
      return parent.appendChild(el);
    },
  },
  U: { clear: el => el.replaceChildren(), removeChildren: el => el.replaceChildren(), remove: el => el.remove() },
  pointerEvents: { up: "pointerup", down: ["pointerdown"], move: "pointermove", enter: "pointerenter", leave: "pointerleave" },
};`;

/** Old scripts that make global variables, as a module that keeps them to itself. */
const asModule = (texts, names) => `const made = (function (module, exports, define, require, process) {\n${texts.join("\n;\n")}\n;return { ${names.join(", ")} };\n}).call(globalThis);\n`;

/** Everything from the downloads: `core(file)`, `target(file)`: texts of files in the two npm packages. */
export async function openMakecode() {
  const folder = await makecodeParts(), read = name => {
    const archive = path.join(folder, name), cache = new Map();
    return file => {
      if (!cache.has(file)) cache.set(file, execFileSync("tar", ["-xzOf", archive, "package/" + file], { encoding: "utf8", maxBuffer: 2 ** 28 }));
      return cache.get(file);
    };
  };
  return { folder, core: read("pxt-core.tgz"), target: read("pxt-calliopemini.tgz") };
}
const compilerParts = m => [...["typescript", "pxtlib", "pxtcompiler"].map(f => m.core(`built/web/${f}.js`)), "ts.pxtc.compilerHooks ??= {};", m.target("built/compiler.js")];

/** The description of the Calliope with only our libraries, and without what only MakeCode's editor needs. */
function targetFrom(m, strings) {
  const all = JSON.parse(m.target("built/target.json")), { id, name, nickname, title, corepkg, compile, compileService, multiVariants, alwaysMultiVariant, variants, runtime, simulator, versions } = all, { blockColors, defaultBlockGap } = all.appTheme;
  delete compile.compilerExtension; // it is a part of worker.js
  delete compile.webUSB;
  const bundledpkgs = Object.fromEntries(LIBRARIES.map(l => [l, Object.fromEntries(Object.entries(all.bundledpkgs[l]).filter(([f]) => !/\.md$|^_locales\/|^docs\//.test(f)))]));
  const target = { id, name, nickname, title, corepkg, bundleddirs: LIBRARIES.map(l => "libs/" + l), compile, compileService, multiVariants, alwaysMultiVariant, variants, runtime, simulator: { boardDefinition: simulator.boardDefinition }, versions, appTheme: { blockColors, defaultBlockGap }, bundledpkgs };
  return { target, withTexts: { ...target, bundledpkgs: { ...bundledpkgs, core: { ...bundledpkgs.core, "_locales/de/core-strings.json": JSON.stringify(strings.blocks) } } } };
}

export async function buildCalliope(dist) {
  const m = await openMakecode(), strings = JSON.parse(fs.readFileSync(path.join(own, "strings/de.json"), "utf8")), { target, withTexts } = targetFrom(m, strings), pxtFolder = path.join(m.folder, "pxt");
  for (const f of ["compiler.js", "worker.js", "blocks.js"]) fs.rmSync(path.join(dist, f));
  fs.writeFileSync(path.join(dist, "target.json"), JSON.stringify(target));
  fs.writeFileSync(path.join(dist, "makecode.license.txt"), `MakeCode (https://github.com/microsoft/pxt)\n\n${m.core("LICENSE")}\n\n----\n\nMakeCode for the Calliope mini (https://github.com/microsoft/pxt-calliope)\n\n${m.target("LICENSE.txt")}`);
  fs.mkdirSync(path.join(dist, "firmware"));
  for (const [name, file] of Object.entries(FIRMWARE)) fs.copyFileSync(path.join(m.folder, "firmware", name + ".hex"), path.join(dist, "firmware", file));
  fs.writeFileSync(path.join(dist, "simulator.txt"), ["built/web/pxtsim.js"].map(m.core).concat(m.target("built/sim.js")).join("\n;\n").replace(/\n\/\/# sourceMappingURL=.*/g, ""));

  // ---- what the libraries can do, in both languages
  const makecode = new Function("module", "exports", "define", "require", "process", compilerParts(m).join("\n;\n") + "\n;return { pxt, ts };")();
  const { pxt, ts: { pxtc } } = makecode, inNode = new Compiler(makecode, createRequire(path.join(own, "package.json"))("lzma/src/lzma_worker.js").LZMA, async name => {
    if (!FIRMWARE[name]) throw new Error(`The Calliope needs other firmware now: ${name}. See MAKECODE in scripts/downloads.mjs`);
    return fs.readFileSync(path.join(m.folder, "firmware", name + ".hex"), "utf8");
  });
  for (const language of ["en", "de"]) {
    pxt.setAppTarget(structuredClone(withTexts));
    pxt.Util.setUserLanguage(language);
    const { main, options } = await inNode.options({ "main.ts": "", "main.blocks": "", "README.md": "", "pxt.json": JSON.stringify({ name: "x", dependencies: Object.fromEntries(LIBRARIES.map(l => [l, "*"])), files: ["main.ts"] }) }, false);
    options.ast = true;
    const result = pxtc.compile(options), apis = await pxtc.localizeApisAsync(pxtc.getApiInfo(result.ast, options.jres), main);
    if (!result.success) throw new Error("MakeCode's libraries do not compile");
    fs.writeFileSync(path.join(dist, `apis-${language}.json`), JSON.stringify(apis));
  }
  pxt.Util.setUserLanguage("en");
  // an empty program for the real thing: fails when the firmware does not fit any more
  if (!(await inNode.compile({ name: "x", xml: "<xml/>", ts: "", isNative: true })).hex?.startsWith(":")) throw new Error("The compiler makes no .hex");
  fs.writeFileSync(path.join(dist, "strings-de.json"), JSON.stringify({ ...strings.editor, ...Object.fromEntries(Object.entries(strings.blocks).filter(([k]) => k.startsWith("{id:group}"))) }));

  // ---- the two scripts
  // the pickers that only the Calliope has. A part for the internet of things comes along with them, and is not started
  const iot = "(0, iotFeedOptions_1.initIotFeedOptions)();", pickers = m.target("built/fieldeditors.js");
  if (!pickers.includes(iot)) throw new Error("fieldeditors.js has changed: find the call of initIotFeedOptions again");
  const LIB = asModule([m.core("built/web/pxtlib.js")], ["pxt", "ts", "lf", "pxtmelody"]);
  // MakeCode names inherited fields again, which must not empty them
  const tsconfigRaw = { compilerOptions: { useDefineForClassFields: false } }, parts = {
    name: "parts of MakeCode",
    setup(b) {
      b.onResolve({ filter: /^makecode:/ }, ({ path: p }) => ({ path: p.slice(9), namespace: "makecode" }));
      b.onLoad({ filter: /.*/, namespace: "makecode" }, ({ path: p }) => ({ resolveDir: pxtFolder, contents: {
        compiler: asModule(compilerParts(m), ["pxt", "ts"]) + "export const { pxt, ts } = made;",
        pickers: `export function start(pxt) {\n${pickers.replace(iot, "")}\nreturn pxt.editor.initFieldExtensionsAsync({});\n}\n`,
        lzma: asModule([fs.readFileSync(path.join(own, "node_modules/lzma/src/lzma_worker.js"), "utf8")], ["LZMA"]) + "export const { LZMA } = made;",
        // these two are only types in its sources
        lib: LIB + `export const { pxt, ts, lf, pxtmelody } = made, pxtc = ts.pxtc;\n${ENUMS}\n${DRAWING}\npxt.react ??= {};`,
        blocks: 'export * from "./pxtblocks/index.ts"; export { DuplicateOnDragConnectionChecker } from "./pxtblocks/plugins/duplicateOnDrag/index.ts"; export { setPrompt } from "./pxtblocks/external.ts";',
        snippets: 'export * from "./webapp/src/blocksSnippets.ts";',
      }[p] }));
      // the list of built-in blocks imports the editor, but only for its types and these names
      b.onResolve({ filter: /^\.\/(toolbox|blocks)$/ }, ({ importer }) => importer.endsWith("blocksSnippets.ts") ? { path: "names", namespace: "names" } : undefined);
      b.onLoad({ filter: /.*/, namespace: "names" }, () => ({ contents: 'export const CategoryNameID = { Loops: "loops", Logic: "logic", Variables: "variables", Maths: "Math", Functions: "functions", Arrays: "arrays", Text: "text", Extensions: "addpackage" };' }));
      // one Blockly for all: the version that belongs to MakeCode
      b.onResolve({ filter: /^(blockly|@blockly)(\/|$)/ }, ({ path: p, kind, pluginData }) => pluginData === "found" ? undefined : b.resolve(p, { kind, resolveDir: own, pluginData: "found" }));
    },
  };
  const common = { bundle: true, tsconfigRaw, minify: true, target: "es2023", legalComments: "none", plugins: [parts], logOverride: { "import-is-undefined": "silent" } };
  await build({ ...common, entryPoints: [path.join(own, "src/worker.js")], outfile: path.join(dist, "worker.js"), format: "esm" });
  const shim = path.join(m.folder, "globals.js");
  fs.writeFileSync(shim, 'export { pxt, ts, pxtc, lf, pxsim, pxtmelody } from "makecode:lib";\n');
  const { outputFiles, metafile } = await build({ ...common, entryPoints: [path.join(own, "src/blocks.js")], format: "iife", globalName: "made", inject: [shim], write: false, metafile: true });
  fs.writeFileSync(path.join(dist, "blocks.js"), `// Made by scripts/calliope.mjs from MakeCode's blocks (makecode.license.txt) and Blockly (blockly.license.txt)\nexport function make() {\n${outputFiles[0].text}\nreturn made;\n}\n`);
  fs.copyFileSync(path.join(root, "packages/ide/node_modules/blockly/LICENSE"), path.join(dist, "blockly.license.txt"));
  fs.copyFileSync(path.join(own, "node_modules/lzma/LICENSE"), path.join(dist, "lzma.license.txt"));
  return metafile;
}

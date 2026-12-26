// Typst's compiler and renderer in a worker. Bundled by scripts/build.mjs.
import { createTypstCompiler, createTypstRenderer, loadFonts } from "@myriaddreamin/typst.ts";
import { FetchPackageRegistry } from "@myriaddreamin/typst.ts/dist/esm/fs/package.mjs";
import { MemoryAccessModel } from "@myriaddreamin/typst.ts/dist/esm/fs/memory.mjs";
import { withAccessModel, withPackageRegistry } from "@myriaddreamin/typst.ts/dist/esm/options.init.mjs";

const read = async name => {
  const answer = await fetch(new URL(name, import.meta.url));
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
};
let compiler = null, renderer = null, fontKey = null, basics = null, wasm = null;

/** Packages come from the page if it has them, otherwise from Typst Universe, where the website allows it. */
let given = {};
class Packages extends FetchPackageRegistry {
  resolvePath(spec) { return given[`@${spec.namespace}/${spec.name}:${spec.version}`] ?? super.resolvePath(spec); }
  resolve(spec, context) {
    const path = this.resolvePath(spec);
    if (spec.namespace !== "preview" && !Object.values(given).includes(path)) return undefined;
    try {
      // what is asked of the parent is kept by address, and it only knows "preview"
      if (spec.namespace === "preview") return super.resolve(spec, context);
      if (!this.cache.has(path)) {
        const data = this.pullPackageData(spec), folder = `/@memory/fetch/packages/${spec.namespace}/${spec.name}/${spec.version}`, entries = [];
        if (!data) return undefined;
        context.untar(data, (name, bytes, time) => entries.push([folder + "/" + name, bytes, new Date(time)]));
        this.cache.set(path, () => {
          for (const [name, bytes, time] of entries) this.am.insertFile(name, bytes, time);
          return folder;
        });
      }
      return this.cache.get(path)();
    } catch { return undefined; }
  }
}

async function prepare(fonts) {
  basics ??= Promise.all(FONTS.map(f => read("./fonts/" + f)));
  wasm ??= read("./typst-compiler.wasm").then(b => WebAssembly.compile(b));
  renderer ??= (async () => {
    const r = createTypstRenderer();
    await r.init({ getModule: () => read("./typst-renderer.wasm") });
    return r;
  })();
  // fonts of the project are given at the beginning, so other fonts need another compiler
  const key = fonts.map(([p, b]) => p + b.length).join();
  if (compiler && key === fontKey) return;
  const next = createTypstCompiler(), access = new MemoryAccessModel();
  await next.init({ getModule: async () => await wasm, beforeBuild: [loadFonts([...await basics, ...fonts.map(f => f[1])], { assets: false }), withAccessModel(access), withPackageRegistry(new Packages(access))] });
  compiler = next;
  fontKey = key;
}
const FONTS = ["LibertinusSerif-Regular.otf", "LibertinusSerif-Bold.otf", "LibertinusSerif-Italic.otf", "LibertinusSerif-BoldItalic.otf", "NewCMMath-Regular.otf", "NewCMMath-Bold.otf", "DejaVuSansMono.ttf", "DejaVuSansMono-Bold.ttf"];

/** The files are what `files` says: [[path, text or bytes]]. */
async function load(files, packages) {
  given = packages ?? {};
  await prepare(files.filter(([p, c]) => /\.(ttf|otf)$/i.test(p) && typeof c !== "string"));
  compiler.resetShadow();
  const encoder = new TextEncoder();
  for (const [path, content] of files) {
    if (/\.typ$/i.test(path) && typeof content === "string") compiler.addSource("/" + path, content);
    else compiler.mapShadow("/" + path, typeof content === "string" ? encoder.encode(content) : content);
  }
}
const told = list => (list ?? []).filter(d => typeof d === "object").map(d => {
  const [line, column] = /^(\d+):(\d+)/.exec(d.range)?.slice(1).map(Number) ?? [0, 0];
  return { file: d.path.replace(/^\//, ""), package: d.package, line: line + 1, column: column + 1, message: d.message, isError: d.severity === "error" };
});

const tasks = {
  start: () => prepare([]),
  async show({ files, main, packages }) {
    await load(files, packages);
    const { result, diagnostics } = await compiler.compile({ mainFilePath: "/" + main, diagnostics: "full" });
    if (!result) return { svg: null, messages: told(diagnostics) };
    const r = await renderer, svg = await r.runWithSession(async s => {
      r.manipulateData({ renderSession: s, action: "reset", data: result });
      return r.renderSvgDiff({ renderSession: s, window: { lo: { x: 0, y: 0 }, hi: { x: 1e20, y: 1e20 } } });
    });
    return { svg, messages: told(diagnostics) };
  },
  async pdf({ files, main, packages }) {
    await load(files, packages);
    const { result, diagnostics } = await compiler.compile({ mainFilePath: "/" + main, format: 1, diagnostics: "full" });
    return { pdf: result ?? null, messages: told(diagnostics) };
  },
};
let queue = Promise.resolve();
addEventListener("message", ({ data }) => {
  queue = queue.then(async () => {
    try { postMessage({ id: data.id, result: await tasks[data.task](data) ?? null }); } catch (e) {
      // after a crash of the compiler, nothing of it can be used any more
      compiler = null;
      postMessage({ id: data.id, failure: String(e?.message ?? e) });
    }
  });
});

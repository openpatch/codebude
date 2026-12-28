// MakeCode's compiler, from TypeScript to the simulator or to the Calliope. It needs no page: a worker uses it, and scripts/calliope.mjs in Node.
import { LIBRARIES, makecodeFiles } from "./project.js";

/** `makecode`: { pxt, ts }, with the target set; `lzma`: packs the source for the .hex; `firmware(name)`: resolves to the text of a firmware file. */
export class Compiler {
  #pxt; #ts; #firmware;

  constructor({ pxt, ts }, lzma, firmware) {
    // MakeCode would look for it in a page or in Node
    pxt.lzmaCompressAsync = text => new Promise((yes, no) => lzma.compress(text, 7, (result, error) => error ? no(error) : yes(new Uint8Array(result))));
    pxt.lzmaDecompressAsync = bytes => new Promise(done => lzma.decompress(bytes, (text, error) => done(error ? undefined : text)));
    this.#pxt = pxt;
    this.#ts = ts;
    this.#firmware = firmware;
  }
  async options(files, isNative) {
    const pxt = this.#pxt, libraries = new Map(), firmware = this.#firmware;
    const main = new pxt.MainPackage({
      readFile: (p, name) => (p.id === "this" ? files : libraries.get(p.id))?.[name] ?? null,
      writeFile: (p, name, text) => { if (p.id === "this") files[name] = text; },
      getHexInfoAsync: async ({ sha }) => ({ hex: (await firmware(sha)).split(/\r?\n/) }),
      cacheStoreAsync: async () => { }, cacheGetAsync: async () => null,
      downloadPackageAsync: async p => {
        if (p.verProtocol() === "embed" && LIBRARIES.includes(p.verArgument())) libraries.set(p.id, pxt.getEmbeddedScript(p.verArgument()));
        else if (p.id !== "this") throw new Error(`There is no library ${p.id}`);
      },
    });
    await main.installAllAsync();
    const target = main.getTargetOptions();
    target.isNative = target.hasHex = isNative;
    return { main, options: await main.getCompileOptionsAsync(target) };
  }
  /** { run }, a message for the simulator, or { hex, hexes } for the Calliope: one file for all, and one for each kind, and `problems`: [{ line, text }], lines of the TypeScript from 0. */
  async compile({ name, xml, ts, isNative }) {
    const { main, options } = await this.options(makecodeFiles(name, xml, ts), isNative), pxtc = this.#ts.pxtc;
    options.computeUsedParts = !isNative;
    const result = pxtc.compile(options), problems = result.diagnostics.filter(d => d.category === 1 /* an error */).map(d => ({ line: d.fileName === "main.ts" ? d.line : 0, text: String(d.messageText) }));
    if (!result.success) return { problems: problems.length ? problems : [{ line: 0, text: "?" }] };
    if (isNative) return { problems, hex: result.outfiles[pxtc.BINARY_HEX], hexes: Object.fromEntries(["mbdal", "mbcodal"].map(v => [v, result.outfiles[`${v}-${pxtc.BINARY_HEX}`]])) };
    const info = pxtc.buildSimJsInfo(result);
    return { problems, run: { type: "run", code: info.js, fnArgs: info.fnArgs, parts: info.parts, builtinParts: info.usedBuiltinParts, partDefinitions: main.computePartDefinitions(info.parts), boardDefinition: this.#pxt.appTarget.simulator.boardDefinition } };
  }
  /** The blocks in a .hex file, from here or from MakeCode: { name, xml }, or null if it has none. */
  async open(bytes) {
    const found = await this.#pxt.cpp.unpackSourceFromHexAsync(bytes).catch(() => null);
    if (!found?.source) return null;
    try {
      const files = JSON.parse(found.source), config = JSON.parse(files["pxt.json"] ?? "{}");
      return files["main.blocks"]?.trim() ? { name: String(config.name ?? ""), xml: files["main.blocks"], others: Object.keys(config.dependencies ?? {}).filter(d => !LIBRARIES.includes(d)) } : null;
    } catch { return null; }
  }
}

// packages/blockflow/dist: Scratch's engine and blocks, put together from their npm packages. AGPL-3.0-only, unlike the rest of Codebude.
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const LANGUAGES = ["en", "de"];

/** `dist` is an empty folder; `from` is packages/blockflow. */
export async function buildBlockflow(from, dist) {
  const at = name => path.join(from, "node_modules", name), used = new Set();
  const messages = async () => {
    const { outputFiles } = await build({ stdin: { contents: 'export { default as blocks } from "scratch-l10n/locales/blocks-msgs.js"; export { default as extensions } from "scratch-l10n/locales/extensions-msgs.js";', resolveDir: from }, bundle: true, format: "esm", write: false });
    const all = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64")), few = o => JSON.stringify(Object.fromEntries(LANGUAGES.map(l => {
      if (!o[l]) throw new Error("scratch-l10n has changed: no texts for " + l);
      return [l, o[l]];
    })));
    return `export const blockMessages = ${few(all.blocks)}, extensionMessages = ${few(all.extensions)};`;
  };
  const { metafile } = await build({
    entryPoints: ["index", "editor", "project"].map(f => path.join(from, "src", f + ".js")), outdir: dist, chunkNames: "part-[hash]", bundle: true, splitting: true, format: "esm", platform: "browser", minify: true, target: "es2023", legalComments: "none", metafile: true,
    define: { "process.env.NODE_ENV": '"production"', global: "globalThis" }, loader: { ".svg": "dataurl", ".png": "dataurl" },
    plugins: [{ name: "engine", setup(b) {
      b.onResolve({ filter: /^\.\/messages\.js$/ }, () => ({ path: "messages", namespace: "made" }));
      b.onResolve({ filter: /^engine-addresses$/ }, () => ({ path: "addresses", namespace: "made" }));
      b.onLoad({ filter: /^messages$/, namespace: "made" }, async () => ({ contents: await messages() }));
      b.onLoad({ filter: /^addresses$/, namespace: "made" }, () => ({ contents: 'const runner = new URL("./runner.js", import.meta.url).href, measure = new URL("./measure-svg.js", import.meta.url).href; export { runner as "runner.js", measure as "measure-svg.js" };' }));
      // costumes and sounds are files of the project: nothing is fetched, so no worker is needed for it
      b.onLoad({ filter: /@scratch\/scratch-storage\/dist\/web\/[\w-]+\.js$/ }, ({ path: file }) => {
        const text = fs.readFileSync(file, "utf8"), next = text.replace("if (this.isGetSupported) {\n        // Yes, this is a browser API", "if (false) {\n        // Yes, this is a browser API");
        if (next === text) throw new Error(`${file} has changed: where does it start its worker?`);
        return { contents: next, loader: "js" };
      });
      // two scripts for a frame that measures SVG pictures: their addresses are written for a page at the top of a server
      b.onLoad({ filter: /@scratch\/scratch-(vm|render|svg-renderer)\/dist\/web\/[\w-]+\.js$/ }, ({ path: file }) => {
        let text = fs.readFileSync(file, "utf8"), n = 0;
        text = text.replace(/[\w$]+\.p ?\+ ?"assets\/((?:runner|measure-svg)\.\w+\.js)\?resource"/g, (_, name) => {
          const to = name.replace(/\.\w+\.js$/, ".js"), content = fs.readFileSync(path.join(path.dirname(file), "assets", name));
          if (fs.existsSync(path.join(dist, to)) && !content.equals(fs.readFileSync(path.join(dist, to)))) throw new Error(`Two versions of ${to} in Scratch's engine`);
          fs.writeFileSync(path.join(dist, to), content);
          n++;
          return `require("engine-addresses")[${JSON.stringify(to)}]`; // import.meta here would make another kind of module of the file
        });
        if (n !== 2) throw new Error(`${file} has changed: where are its assets?`);
        return { contents: text, loader: "js" };
      });
    } }],
  });
  for (const f of Object.keys(metafile.inputs)) {
    const folder = /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(f)?.[0];
    if (folder) used.add(path.resolve(folder));
  }
  fs.cpSync(fs.realpathSync(path.join(at("scratch-blocks"), "media")), path.join(dist, "media"), { recursive: true, filter: f => !/\.(mp3|ogg|wav)$/.test(f) });
  fs.copyFileSync(path.join(from, "LICENSE"), path.join(dist, "LICENSE"));
  // what is inside the engine's own builds is named in their license files
  const inside = ["@scratch/scratch-vm", "@scratch/scratch-render", "@scratch/scratch-svg-renderer", "@scratch/scratch-storage", "scratch-blocks"].flatMap(name => {
    const web = path.join(at(name), name === "scratch-blocks" ? "dist" : "dist/web");
    return fs.readdirSync(web).filter(f => /\.LICENSE\.txt$/.test(f) && !/min\.js/.test(f)).map(f => `${name}: ${f}\n\n${fs.readFileSync(path.join(web, f), "utf8")}`);
  });
  const texts = [...used].sort().map(folder => {
    const about = JSON.parse(fs.readFileSync(path.join(folder, "package.json"), "utf8")), file = fs.readdirSync(folder).find(f => /^licen[sc]e/i.test(f));
    return `${about.name} ${about.version} (${about.license ?? "see its page"})\n\n${file ? fs.readFileSync(path.join(folder, file), "utf8") : `No license file in the package: ${about.homepage ?? about.repository?.url ?? ""}`}`;
  });
  fs.writeFileSync(path.join(dist, "licenses.txt"), [...texts, ...inside].join("\n----\n\n"));
}

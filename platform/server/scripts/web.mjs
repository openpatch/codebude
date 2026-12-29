import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { frameDocument } from "../../../packages/ide/src/web-boot.js";

const configFile = fileURLToPath(new URL("../vite.config.ts", import.meta.url));

/** For the server: which files never change, as their names have a hash, and what each page needs beside what is in index.html. Older files may still lie in the folder, so their names are not enough. */
function chunksOf(output) {
  const chunks = new Map(output.filter(f => f.type === "chunk").map(f => [f.fileName, f])), entry = output.find(f => f.type === "chunk" && f.isEntry), preload = new Set();
  const add = name => {
    const file = path.posix.normalize(name), chunk = chunks.get(file);
    if (preload.has(file)) return;
    preload.add(file);
    chunk?.imports.forEach(add);
    chunk?.viteMetadata?.importedCss.forEach(f => preload.add(f));
  };
  for (const part of ["app.js", "school.js"]) {
    const chunk = [...chunks.values()].find(c => c.facadeModuleId?.endsWith(`/src/web/${part}`));
    if (!chunk) throw new Error(`${part} is no chunk of its own any more: what is to be loaded early?`);
    add(chunk.fileName);
  }
  entry.imports.forEach(add);
  // index.html has these already
  const html = String(output.find(f => f.fileName === "index.html").source);
  return { hashed: output.map(f => f.fileName).filter(f => /-[\w-]{8}\.(js|css)$/.test(f)), preload: [...preload].filter(f => f !== entry.fileName && !html.includes(f)) };
}

// Both the standalone site and the school server use the same app.
export async function buildWeb(app) {
  const built = await build({ configFile, build: { outDir: app } });
  fs.writeFileSync(path.join(app, "chunks.json"), JSON.stringify(chunksOf(built.output)));
  fs.writeFileSync(path.join(app, "web-frame.html"), frameDocument);
  // Static hosting also serves projects/?id=... one directory below the app.
  fs.mkdirSync(path.join(app, "projects"), { recursive: true });
  const html = fs.readFileSync(path.join(app, "index.html"), "utf8");
  fs.writeFileSync(path.join(app, "projects/index.html"), html.replace(/(href|src)="(?:\.\/)?(?=\w)/g, '$1="../'));
}

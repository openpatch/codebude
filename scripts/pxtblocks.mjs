// node scripts/pxtblocks.mjs <commit of microsoft/pxt>: writes scripts/pxtblocks.json, the sources of MakeCode's blocks with their SHA-256.
// npm has only their types. scripts/downloads.mjs gets the files that are named here.
import { createHash } from "node:crypto";
import fs from "node:fs";

const commit = process.argv[2];
if (!/^[\da-f]{40}$/.test(commit ?? "")) throw new Error("which commit?");
const answer = await fetch(`https://api.github.com/repos/microsoft/pxt/git/trees/${commit}?recursive=1`), { tree, truncated } = await answer.json();
if (!answer.ok || truncated) throw new Error("GitHub does not list the files");
const wanted = tree.map(f => f.path).filter(p => /^pxtblocks\/.*\.ts$/.test(p) || p === "webapp/src/blocksSnippets.ts" || p === "LICENSE"), files = {};
for (let i = 0; i < wanted.length; i += 12) await Promise.all(wanted.slice(i, i + 12).map(async p => {
  const file = await fetch(`https://raw.githubusercontent.com/microsoft/pxt/${commit}/${p}`);
  if (!file.ok) throw new Error(`${p}: ${file.status}`);
  files[p] = createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
}));
fs.writeFileSync(new URL("./pxtblocks.json", import.meta.url), JSON.stringify({ commit, files: Object.fromEntries(Object.entries(files).sort()) }, null, 1) + "\n");
console.log(wanted.length, "files");

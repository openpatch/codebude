// node scripts/calliope-strings.mjs: writes packages/calliope/strings/de.json, the German texts of MakeCode that the blocks use.
// They come from MakeCode's translators and change now and then, so a copy is kept here; what they have not translated is in `ours`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LIBRARIES } from "../packages/calliope/src/project.js";
import { openMakecode } from "./calliope.mjs";

const get = async name => {
  const answer = await fetch(`https://makecode.com/api/translations?lang=de&filename=${encodeURIComponent(name)}&approved=true`);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer.json();
};
const m = await openMakecode(), folder = path.join(m.folder, "pxt");
const sources = [m.core("built/web/pxtlib.js"), ...fs.readdirSync(folder, { recursive: true }).filter(f => f.endsWith(".ts")).map(f => fs.readFileSync(path.join(folder, f), "utf8"))].join("\n");
const isUsed = key => sources.includes(JSON.stringify(key).slice(1, -1)), sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
const ours = JSON.parse(fs.readFileSync(new URL("../packages/calliope/strings/ours.json", import.meta.url), "utf8"));
const blocks = {}, editor = Object.fromEntries(Object.entries(await get("strings.json")).filter(([k]) => isUsed(k)));
for (const l of LIBRARIES) for (const kind of ["jsdoc-strings", "strings"]) Object.assign(blocks, await get(`calliopemini/${l}-${kind}.json`));
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../packages/calliope/strings/de.json"), JSON.stringify({ editor: sorted({ ...editor, ...ours.editor }), blocks: sorted({ ...blocks, ...ours.blocks }) }, null, 1) + "\n");
console.log(Object.keys(editor).length, "texts of the editor,", Object.keys(blocks).length, "of the blocks");

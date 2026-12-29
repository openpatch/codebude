// node asset-library.mjs folder: writes the library.json for a folder with pictures, sounds and other files, for websites that cannot say what is in a folder.
import fs from "node:fs";
import path from "node:path";
import { arrangeAssets } from "./asset-library.js";

const folder = process.argv[2];
if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
  console.error("node asset-library.mjs folder\n\nIt can have any files and folders; a folder is a category. For projects with sprites and blocks: costumes, backdrops, sounds, sprites and files.");
  process.exit(1);
}
const all = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).filter(f => !f.split("/").some(p => p.startsWith(".")));
// a collection of a server says what it is for
let type;
try { ({ type } = JSON.parse(fs.readFileSync(path.join(folder, "collection.json"), "utf8"))); } catch { }
const found = arrangeAssets(all, f => ({ url: f.split("/").map(encodeURIComponent).join("/") }), ["general", "blocks"].includes(type) ? type : undefined);
if (!found) {
  console.error(`${folder}: there is nothing in it`);
  process.exit(1);
}
fs.writeFileSync(path.join(folder, "library.json"), JSON.stringify(found, (key, value) => key === "file" ? undefined : value, 2) + "\n");
console.log(`${path.join(folder, "library.json")}: ${Object.entries(found).filter(([, { library }]) => library.length).map(([kind, { library }]) => `${library.length} ${kind}`).join(", ")}`);

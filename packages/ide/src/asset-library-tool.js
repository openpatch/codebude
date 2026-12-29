// node asset-library.mjs folder: writes the library.json for a folder with pictures, sounds and other files, for websites that cannot say what is in a folder.
import fs from "node:fs";
import path from "node:path";
import { arrangeAssets } from "./asset-library.js";

const folder = process.argv[2];
if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
  console.error("node asset-library.mjs folder\n\nThe folder has the folders pictures, sounds or files, and for blocks costumes, backdrops or sprites; a folder in one of these is a category.");
  process.exit(1);
}
const all = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).filter(f => !f.split("/").some(p => p.startsWith(".")));
const found = arrangeAssets(all, f => ({ url: f.split("/").map(encodeURIComponent).join("/") }));
if (!found) {
  console.error(`${folder}: there are no folders pictures, costumes, backdrops, sounds, sprites or files with something in them`);
  process.exit(1);
}
fs.writeFileSync(path.join(folder, "library.json"), JSON.stringify(found, (key, value) => key === "file" ? undefined : value, 2) + "\n");
console.log(`${path.join(folder, "library.json")}: ${Object.entries(found).filter(([, { library }]) => library.length).map(([kind, { library }]) => `${library.length} ${kind}`).join(", ")}`);

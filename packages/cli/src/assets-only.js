// node asset-library.mjs folder: the same without npm, in the folder of the IDE
import { assets } from "./assets.js";

process.exitCode = assets(process.argv.slice(2), "node asset-library.mjs");

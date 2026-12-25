// node scripts/explain-texts.mjs: takes the explanations of errors over from Scratch for Java Studio (MIT, by OpenPatch) into packages/ide/src/explain-texts.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const from = path.resolve(root, process.env.STUDIO ?? "../scratch-for-java-ide", "core/src/main/resources/org/openpatch/scratch4j/core/lint");
const read = language => Object.fromEntries(fs.readFileSync(path.join(from, `explanations_${language}.properties`), "latin1").replace(/\\\r?\n\s*/g, "").split(/\r?\n/)
  .filter(l => /^[^#!\s].*=/.test(l)).map(l => {
    const at = l.indexOf("=");
    return [l.slice(0, at).trim(), l.slice(at + 1).trim().replace(/\\u([0-9a-f]{4})/gi, (_, c) => String.fromCharCode(parseInt(c, 16))).replaceAll("\\n", "\n").replaceAll("\\\\", "\\")];
  }).filter(([key]) => !key.startsWith("lint.")));
const own = text => text.replaceAll("The API help", "The reference").replaceAll("Die API-Hilfe", "Die Referenz");
fs.writeFileSync(path.join(root, "packages/ide/src/explain-texts.js"), `// Written by scripts/explain-texts.mjs from Scratch for Java Studio. Copyright OpenPatch, MIT License.
export const en = ${own(JSON.stringify(read("en"), null, 1))};
export const de = ${own(JSON.stringify(read("de"), null, 1))};
`);

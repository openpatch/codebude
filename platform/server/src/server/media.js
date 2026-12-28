// The collection of costumes, backdrops, sounds and sprites that students choose from: a folder that whoever runs the server fills.
//
//   costumes/Animals/Dog.svg          the folder in between is a category, and can be left out
//   backdrops/Beach.png
//   sounds/Voices/Bark.mp3
//   sprites/Animals/Dog/dog-1.svg     each folder with files is a sprite: its pictures and sounds
//
// Or library.json, in the format of Blockflow, which then says everything.
import fs from "node:fs";
import path from "node:path";

const KINDS = { costumes: /^(costumes|kostüme|kostueme)$/i, backdrops: /^(backdrops|bühnenbilder|buehnenbilder)$/i, sounds: /^(sounds|klänge|klaenge)$/i, sprites: /^(sprites|figuren)$/i };
const PICTURE = /\.(svg|png|jpe?g|gif|bmp)$/i, SOUND = /\.(wav|mp3)$/i;
export const TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", wav: "audio/wav", mp3: "audio/mpeg", json: "application/json; charset=utf-8" };
const compare = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;

/** What library.json says for the files in a folder. */
export function listMedia(folder) {
  const all = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/"))
    .filter(f => !f.split("/").some(p => p.startsWith("."))).sort(compare);
  const found = Object.fromEntries(Object.keys(KINDS).map(k => [k, { tags: [], library: [] }])), sprites = new Map();
  const item = f => ({ name: path.posix.basename(f).replace(/\.\w+$/, "").normalize("NFC"), url: f.split("/").map(encodeURIComponent).join("/") });
  const tagged = (kind, entry, tag) => {
    if (tag && !found[kind].tags.some(t => t.key === tag)) found[kind].tags.push({ key: tag, label: tag });
    found[kind].library.push({ ...entry, ...tag ? { tags: [tag] } : {} });
  };
  for (const f of all) {
    const parts = f.split("/"), kind = Object.keys(KINDS).find(k => KINDS[k].test(parts[0].normalize("NFC"))), between = parts.slice(1, -1).map(p => p.normalize("NFC"));
    if (!kind || parts.length < 2 || !(kind === "sounds" ? SOUND : kind === "sprites" ? /./ : PICTURE).test(f)) continue;
    if (kind !== "sprites") tagged(kind, item(f), between.join(" / "));
    else if (between.length && (PICTURE.test(f) || SOUND.test(f))) {
      const key = between.join("/");
      if (!sprites.has(key)) sprites.set(key, { name: between.at(-1), costumes: [], sounds: [] });
      sprites.get(key)[PICTURE.test(f) ? "costumes" : "sounds"].push(item(f));
    }
  }
  for (const [key, sprite] of sprites) tagged("sprites", sprite, key.split("/").slice(0, -1).join(" / "));
  return found;
}

/** Answers for the files of the folder: name → { bytes, type }, or null. It is read anew each time, so that what is added is there at once. */
export function mediaFile(folder, name) {
  const type = TYPES[path.extname(name).slice(1).toLowerCase()], file = path.resolve(folder, name);
  if (!type || !file.startsWith(path.resolve(folder) + path.sep) || name.split(/[\\/]/).some(p => p.startsWith("."))) return null;
  try {
    // a link must not lead out of the folder
    const real = fs.realpathSync(file);
    if (real.startsWith(fs.realpathSync(folder) + path.sep)) return { bytes: fs.readFileSync(real), type };
  } catch { }
  return name === "library.json" ? { bytes: Buffer.from(JSON.stringify(listMedia(folder))), type } : null;
}

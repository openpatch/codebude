// The collection of costumes, backdrops, sounds and sprites that students choose from: a folder that whoever runs the server fills.
//
//   costumes/Animals/Dog.svg          the folder in between is a category, and can be left out
//   backdrops/Beach.png
//   sounds/Voices/Bark.mp3
//   sprites/Animals/Dog/dog-1.svg     each folder with files is a sprite: its pictures and sounds,
//   sprites/Animals/Dog/code.scratch  and its blocks, if it has some
//   files/Weather/2025.csv             everything else
//
// Or library.json, in the format of Blockflow, which then says everything. The same rules hold for the folder asset-library/ of a project: packages/ide/src/asset-library.js.
import fs from "node:fs";
import path from "node:path";

const KINDS = { costumes: /^(costumes|kostüme|kostueme)$/i, backdrops: /^(backdrops|bühnenbilder|buehnenbilder)$/i, sounds: /^(sounds|klänge|klaenge)$/i, sprites: /^(sprites|figuren)$/i, files: /^(files|dateien)$/i };
const PICTURE = /\.(svg|png|jpe?g|gif|bmp)$/i, SOUND = /\.(wav|mp3)$/i, CODE = /(^|\/)code\.scratch$/i;
export const TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", wav: "audio/wav", mp3: "audio/mpeg", json: "application/json; charset=utf-8", scratch: "application/json; charset=utf-8" };
const compare = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;

/** What library.json says for the files in a folder. */
export function listAssets(folder) {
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
    if (!kind || parts.length < 2 || !(kind === "sounds" ? SOUND : ["sprites", "files"].includes(kind) ? /./ : PICTURE).test(f)) continue;
    if (kind === "files") tagged(kind, { ...item(f), name: parts.at(-1).normalize("NFC") }, between.join(" / "));
    else if (kind !== "sprites") tagged(kind, item(f), between.join(" / "));
    else if (between.length && (PICTURE.test(f) || SOUND.test(f) || CODE.test(f))) {
      const key = between.join("/");
      if (!sprites.has(key)) sprites.set(key, { name: between.at(-1), costumes: [], sounds: [] });
      if (CODE.test(f)) sprites.get(key).code = item(f).url;
      else sprites.get(key)[PICTURE.test(f) ? "costumes" : "sounds"].push(item(f));
    }
  }
  for (const [key, sprite] of sprites) tagged("sprites", sprite, key.split("/").slice(0, -1).join(" / "));
  return found;
}

/** The collection of the server, and after it the small one of the app (`more`, what its library.json says). A category with the same name is the same. */
export function withMore(own, more) {
  const listed = value => Array.isArray(value) ? { tags: [], library: value } : { tags: value?.tags ?? [], library: value?.library ?? [] }, plain = name => String(name).toLowerCase();
  return Object.fromEntries(Object.keys(KINDS).map(kind => {
    const mine = own[kind], theirs = listed(more?.[kind]), keys = new Map(), urls = new Set(mine.library.map(i => i.url));
    for (const tag of theirs.tags) {
      const same = mine.tags.find(t => [tag.key, ...typeof tag.label === "string" ? [tag.label] : Object.values(tag.label ?? {})].some(n => plain(n) === plain(t.label)));
      if (same) {
        keys.set(tag.key, same.key);
        same.label = tag.label;
      }
    }
    return [kind, { tags: [...mine.tags, ...theirs.tags.filter(t => !keys.has(t.key))], library: [...mine.library, ...theirs.library.filter(i => !i.url || !urls.has(i.url)).map(i => i.tags ? { ...i, tags: i.tags.map(t => keys.get(t) ?? t) } : i)] }];
  }));
}

/** Answers for the files of the folder: name → { bytes, type }, or null. `more`: what the app's own library.json says, or null. It is read anew each time, so that what is added is there at once. */
export function assetFile(folder, name, more = null) {
  const type = TYPES[path.extname(name).slice(1).toLowerCase()] ?? (KINDS.files.test(name.split("/")[0].normalize("NFC")) ? "application/octet-stream" : undefined), file = path.resolve(folder, name);
  if (!type || !file.startsWith(path.resolve(folder) + path.sep) || name.split(/[\\/]/).some(p => p.startsWith("."))) return null;
  try {
    // a link must not lead out of the folder
    const real = fs.realpathSync(file);
    if (real.startsWith(fs.realpathSync(folder) + path.sep)) return { bytes: fs.readFileSync(real), type };
  } catch { }
  return name === "library.json" ? { bytes: Buffer.from(JSON.stringify(more ? withMore(listAssets(folder), more) : listAssets(folder))), type } : null;
}

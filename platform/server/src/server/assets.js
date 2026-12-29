// The collection of pictures, costumes, backdrops, sounds and sprites that students choose from: a folder that whoever runs the server fills.
//
//   pictures/Animals/Dog.svg          the folder in between is a category, and can be left out
//   costumes/Animals/Dog.svg          only projects with sprites know the difference: for all others, costumes and backdrops are pictures, too
//   backdrops/Beach.png
//   sounds/Voices/Bark.mp3
//   sprites/Animals/Dog/dog-1.svg     each folder with files is a sprite: its pictures and sounds,
//   sprites/Animals/Dog/code.scratch  and its blocks, if it has some
//   files/Weather/2025.csv             everything else, also scripts and styles for websites
//
// Or library.json, in the format of Blockflow, which then says everything. The same rules hold for the folder asset-library/ of a project: packages/ide/src/asset-library.js.
import fs from "node:fs";
import path from "node:path";

const KINDS = { pictures: /^(pictures|bilder)$/i, costumes: /^(costumes|kostüme|kostueme)$/i, backdrops: /^(backdrops|bühnenbilder|buehnenbilder)$/i, sounds: /^(sounds|klänge|klaenge)$/i, sprites: /^(sprites|figuren)$/i, files: /^(files|dateien)$/i };
const PICTURE = /\.(svg|png|jpe?g|gif|bmp)$/i, SOUND = /\.(wav|mp3)$/i, CODE = /(^|\/)code\.scratch$/i;
export const TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", wav: "audio/wav", mp3: "audio/mpeg", json: "application/json; charset=utf-8", scratch: "application/json; charset=utf-8" };
const compare = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;

/** What a collection is for: this decides what teachers are offered, and forbids nothing. If the manifest does not say it, the files do. */
export const COLLECTION_TYPES = ["general", "blocks"];
export const typeOfCollection = (said, paths) => COLLECTION_TYPES.includes(said) ? said : paths.some(p => /^(costumes|backdrops|sprites)\//.test(p)) ? "blocks" : "general";
/** Whether this can be in a collection of a teacher: the folders have their English names there. */
export const isAssetPath = p => {
  const [kind, ...parts] = p.split("/"), file = parts.at(-1);
  if (typeof p !== "string" || p.length > 300 || /[\u0000-\u001f\\]/.test(p) || !Object.hasOwn(KINDS, kind) || !file || parts.some(x => !x || x.startsWith("."))) return false;
  return kind === "files" || kind === "sounds" && SOUND.test(file) || ["pictures", "costumes", "backdrops"].includes(kind) && PICTURE.test(file) || kind === "sprites" && parts.length > 1 && (PICTURE.test(file) || SOUND.test(file) || file === "code.scratch");
};
/** A collection is a folder for git, and its name is in lists with commas in task.md. */
export const isCollectionName = n => n.length > 0 && n.length <= 60 && n === n.trim() && !/[\u0000-\u001f\\/:*?"<>|,]|^\.|\.$/.test(n) && !/^(server|none|(con|prn|aux|nul|com\d|lpt\d)(\..*)?)$/i.test(n);
/** Whether a file has the name of a folder: git and disks cannot have both. */
export const hasClash = paths => {
  const all = new Set(paths);
  return [...all].some(p => p.split("/").some((_, i, parts) => i > 0 && all.has(parts.slice(0, i).join("/"))));
};
/** How many files a collection has at most, how many collections a teacher has, and how large a file is. */
export const MOST_FILES = 2000, MOST_COLLECTIONS = 200, LARGEST_ASSET = 20 * 2 ** 20;
export const typeOfAsset = p => TYPES[path.posix.extname(p).slice(1).toLowerCase()] ?? "application/octet-stream";

/** What library.json says for the files in a folder. */
export const listAssets = folder => arrange(fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).filter(f => !f.split("/").some(p => p.startsWith("."))));
/** The same for a list of files. `item(path)`: what an entry has besides its name. */
export function arrange(paths, more = f => ({ url: f.split("/").map(encodeURIComponent).join("/") })) {
  const all = [...paths].sort(compare);
  const found = Object.fromEntries(Object.keys(KINDS).map(k => [k, { tags: [], library: [] }])), sprites = new Map();
  const item = f => ({ name: path.posix.basename(f).replace(/\.\w+$/, "").normalize("NFC"), ...more(f) });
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
      if (CODE.test(f)) {
        const { url, file } = item(f);
        sprites.get(key).code = file ? { name: "code", url, file } : url;
      }
      else sprites.get(key)[PICTURE.test(f) ? "costumes" : "sounds"].push(item(f));
    }
  }
  for (const [key, sprite] of sprites) tagged("sprites", sprite, key.split("/").slice(0, -1).join(" / "));
  return found;
}

/** The collection `own`, and after it another one (`more`, what its library.json says). A category with the same name is the same. */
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

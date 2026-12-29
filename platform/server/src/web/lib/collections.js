// How files are put into a collection of assets: pictures/Animals/Dog.svg, sprites/Animals/Dog/dog.svg, files/weather.csv. The server has the same rules, see ../../server/assets.js.
const KINDS = { pictures: /^(pictures|bilder)$/i, costumes: /^(costumes|kostüme|kostueme)$/i, backdrops: /^(backdrops|bühnenbilder|buehnenbilder)$/i, sounds: /^(sounds|klänge|klaenge)$/i, sprites: /^(sprites|figuren)$/i, files: /^(files|dateien)$/i };
export const PICTURE = /\.(svg|png|jpe?g|gif|bmp)$/i, SOUND = /\.(wav|mp3)$/i;
/** For one folder or file. */
export const safe = text => text.normalize("NFC").replace(/[\u0000-\u001f\\/:*?"<>|#%]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "");
export const join = (...parts) => parts.filter(Boolean).join("/");

/** A folder as the name of a collection. */
export const nameFor = folder => safe(folder.replace(/[\s,]+/g, " ")).slice(0, 60).trim();
const kindOf = folder => folder && Object.keys(KINDS).find(k => KINDS[k].test(folder)), mediumOf = name => PICTURE.test(name) ? "picture" : SOUND.test(name) ? "sound" : "other";
const TYPE = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp" };
export const LARGEST_FILE = 20 * 2 ** 20, MOST_FILES = 2000;
/** What the computer puts into folders by itself. */
const isNoise = path => path.split("/").some(x => x.startsWith(".") || /^(__MACOSX|Thumbs\.db|desktop\.ini)$/i.test(x));

const ofBytes = (path, bytes) => ({ path, size: bytes.length, read: async () => bytes, blob: () => new Blob([bytes], { type: TYPE[path.split(".").at(-1).toLowerCase()] ?? "" }) });
/** Chosen files, with ZIP archives and Scratch projects opened. `chosen`: [{ path, file }] → { sources: [{ path, size, read(), blob() }], broken: [path] } */
export async function openSources(chosen, { unzip, readScratch }) {
  const sources = [], broken = [];
  for (const { path, file } of chosen) {
    if (isNoise(path)) continue;
    const parts = path.split("/"), name = parts.pop(), base = join(...parts, name.replace(/\.\w+$/, "")), bytes = async () => new Uint8Array(await file.arrayBuffer());
    try {
      if (/\.zip$/i.test(name)) {
        const all = (await unzip(await bytes())).filter(([p]) => !isNoise(p));
        // the archive of folders has their names in it; they say more than the one of the archive
        const hasFolder = all.every(([p]) => p.includes("/") && !kindOf(p.split("/")[0]));
        for (const [p, b] of all) sources.push(ofBytes(hasFolder ? join(...parts, p) : join(base, p), b));
      } else if (/\.sb3$/i.test(name)) {
        const { files, assets } = await readScratch(await bytes()), text = new TextEncoder();
        for (const [p, b] of [...Object.entries(files).map(([p, t]) => [p, text.encode(t)]), ...Object.entries(assets)]) {
          const [sprite, inside] = p.split("/");
          // the stage is no sprite, but its pictures and sounds are worth having
          if (sprite !== "Stage") sources.push(ofBytes(join(base, "sprites", p), b));
          else if (mediumOf(inside) !== "other") sources.push(ofBytes(join(base, PICTURE.test(inside) ? "backdrops" : "sounds", inside), b));
        }
      } else sources.push({ path, size: file.size, read: bytes, blob: () => file });
    } catch (e) {
      console.error(e);
      broken.push(path);
    }
  }
  return { sources, broken };
}
/**
 * Where files go, in rows that can still be changed: one for each topic and kind. If the folders are named like the kinds (costumes, Klänge, …), they say it; a folder with
 * code.scratch is a sprite; everything else goes where it fits. The other folders are the topics, without one that is around everything.
 * `isSplit`: the outermost folders are collections of their own. `type`: what the collection is for; in one for blocks, pictures are costumes, in a general one it is the other way round.
 * → { rows: [{ key, collection, medium, kind, topic, files: [{ name, sprite, source }] }], skipped: [{ path, why }], folders: names, around: name }

 * @param {any[]} sources @param {boolean} isSplit @param {string | null} type
 */
export function planImport(sources, isSplit = false, type = null) {
  const PLAIN = type === "blocks" ? { pictures: "costumes" } : type === "general" ? { costumes: "pictures", backdrops: "pictures" } : {};
  const all = sources.filter(s => !isNoise(s.path)).map(source => ({ source, parts: source.path.normalize("NFC").split("/") })), first = all[0]?.parts[0];
  const around = all.length && !kindOf(first) && all.every(({ parts }) => parts.length > 1 && parts[0] === first) ? first : "";
  if (around) for (const x of all) x.parts.shift();
  const withBlocks = new Set(all.filter(x => x.parts.length > 1 && x.parts.at(-1) === "code.scratch").map(x => x.parts.slice(0, -1).join("/")));
  const rows = new Map(), skipped = [], folders = new Set(), skip = (s, why) => skipped.push({ path: s.path, why });
  for (const { source, parts } of all) {
    const name = safe(parts.at(-1)), dirs = parts.slice(0, -1), where = dirs.join("/"), isOwn = dirs.length && !kindOf(dirs[0]);
    if (source.size > LARGEST_FILE) { skip(source, "large"); continue; }
    if (isOwn) folders.add(dirs[0]);
    const collection = isSplit && isOwn && !withBlocks.has(dirs[0]) ? nameFor(dirs.shift()) : "", at = dirs.findIndex(kindOf), found = at >= 0 ? kindOf(dirs[at]) : withBlocks.has(where) ? "sprites" : "";
    const topics = dirs.filter((_, n) => n !== at).map(safe).filter(Boolean), medium = found === "sprites" ? "sprite" : mediumOf(name);
    const sprite = found === "sprites" ? topics.pop() : "", said = found || { picture: "pictures", sound: "sounds", other: "files" }[medium], kind = PLAIN[said] ?? said;
    const fits = !!name && (kind === "files" || kind === "sounds" && SOUND.test(name) || ["pictures", "costumes", "backdrops"].includes(kind) && PICTURE.test(name) || kind === "sprites" && !!sprite && (mediumOf(name) !== "other" || name === "code.scratch"));
    if (!fits) { skip(source, "unfit"); continue; }
    const topic = topics.join("/"), key = JSON.stringify([collection, kind, medium, topic]);
    if (!rows.has(key)) rows.set(key, { key, collection, medium, kind, topic, files: [] });
    rows.get(key).files.push({ name, sprite, source });
  }
  const compare = new Intl.Collator(undefined, { numeric: true }).compare, order = Object.keys(KINDS);
  return { rows: [...rows.values()].sort((a, b) => compare(a.collection, b.collection) || order.indexOf(a.kind) - order.indexOf(b.kind) || compare(a.topic, b.topic)), skipped, folders: [...folders], around };
}
/** @param {"picture" | "sound" | "other" | "sprite"} medium @param {string | null} type
 * What the files of a row can be. "sprite": all of them are one sprite. */
export const kindsFor = (medium, type = null) => ({ picture: [...type !== "blocks" ? ["pictures"] : [], ...type !== "general" ? ["costumes", "backdrops", "sprites", "sprite"] : [], "files"], sound: ["sounds", "files"], other: ["files"], sprite: ["sprites"] })[medium];
/** → [{ collection, path, source }], each path once in its collection. `row.sprite`: the name for the kind "sprite". */
export function placesOf(rows) {
  const taken = new Set();
  return rows.flatMap(row => {
    const topic = row.topic.split("/").map(safe), folder = join("sprites", ...topic);
    return row.files.map(({ name, sprite, source }) => {
      const dot = name.lastIndexOf("."), stem = dot > 0 ? name.slice(0, dot) : name, ending = dot > 0 ? name.slice(dot) : "";
      const inside = row.kind === "sprite" ? join(folder, safe(row.sprite ?? "") || "Sprite") : row.kind !== "sprites" ? join(row.kind, ...topic) : join(folder, row.medium === "sprite" ? sprite : stem);
      let path = join(inside, name);
      for (let n = 2; taken.has(row.collection + "/" + path); n++) path = join(inside, `${stem} ${n}${ending}`);
      taken.add(row.collection + "/" + path);
      return { collection: row.collection, path, source };
    });
  });
}
/** What is in a collection, for its page: { kind: [{ path, name, topic, picture, size }] }; the path of a sprite ends with "/". */
export function contentsOf(files) {
  const found = Object.fromEntries(Object.keys(KINDS).map(k => [k, []])), sprites = new Map();
  for (const { path, size } of files) {
    const [kind, ...parts] = path.split("/"), name = parts.pop();
    if (kind !== "sprites") found[kind].push({ path, name, topic: parts.join("/"), picture: PICTURE.test(name) && kind !== "files" ? path : null, size });
    else {
      const at = join(kind, ...parts) + "/";
      if (!sprites.has(at)) sprites.set(at, { path: at, name: parts.pop(), topic: parts.join("/"), picture: null, size: 0 });
      const s = sprites.get(at);
      s.size += size;
      if (PICTURE.test(name)) s.picture ??= path;
    }
  }
  found.sprites.push(...sprites.values());
  const compare = new Intl.Collator(undefined, { numeric: true }).compare;
  for (const list of Object.values(found)) list.sort((a, b) => compare(a.topic, b.topic) || compare(a.name, b.name));
  return found;
}
/** The files in portions that a server takes: [[path, bytes or { length }], …]. */
export function portions(files, most = 12 * 2 ** 20) {
  const all = [];
  let size = Infinity;
  for (const [path, bytes] of files) {
    if (size + bytes.length > most) {
      all.push([]);
      size = 0;
    }
    all.at(-1).push([path, bytes]);
    size += bytes.length;
  }
  return all;
}

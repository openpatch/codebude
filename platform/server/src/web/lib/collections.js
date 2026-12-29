// How files are put into a collection of assets: costumes/Animals/Dog.svg, sprites/Animals/Dog/dog.svg, files/weather.csv. The server has the same rules, see ../../server/assets.js.
const KINDS = { costumes: /^(costumes|kostüme|kostueme)$/i, backdrops: /^(backdrops|bühnenbilder|buehnenbilder)$/i, sounds: /^(sounds|klänge|klaenge)$/i, sprites: /^(sprites|figuren)$/i, files: /^(files|dateien)$/i };
export const PICTURE = /\.(svg|png|jpe?g|gif|bmp)$/i, SOUND = /\.(wav|mp3)$/i;
/** For one folder or file. */
export const safe = text => text.normalize("NFC").replace(/[\u0000-\u001f\\/:*?"<>|#%]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "");
export const join = (...parts) => parts.filter(Boolean).join("/");

/** Where the files of a folder go: it is built like the folder of the server, or everything goes where it fits, with its folder as the category. `paths`: as they are below the chosen folder. → Map(path → path in the collection) */
export function sortFolder(paths) {
  const found = new Map();
  for (const p of paths) {
    const parts = p.split("/").map(x => x.normalize("NFC")), name = parts.at(-1);
    if (parts.some(x => x.startsWith("."))) continue;
    const at = parts.slice(0, -1).findIndex(x => Object.values(KINDS).some(k => k.test(x))), kind = at >= 0 && Object.keys(KINDS).find(k => KINDS[k].test(parts[at]));
    const rest = parts.slice(at + 1, -1), fits = kind === "files" || kind === "sounds" && SOUND.test(name) || ["costumes", "backdrops"].includes(kind) && PICTURE.test(name) || kind === "sprites" && rest.length && (PICTURE.test(name) || SOUND.test(name) || name === "code.scratch");
    if (kind && !fits) continue;
    found.set(p, join(kind || (PICTURE.test(name) ? "costumes" : SOUND.test(name) ? "sounds" : "files"), ...(kind ? rest : parts.slice(1, -1)).map(safe), safe(name)));
  }
  return found;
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
/** The files in portions that a server takes. */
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

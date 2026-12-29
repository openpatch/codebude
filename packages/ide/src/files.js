// Kinds of files, paths, and how changes to a project are kept.

const KINDS = {
  java: /\.java$/i, markdown: /\.(md|markdown)$/i, map: /\.(tmx|tsx)$/i, image: /\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i,
  sound: /\.(wav|mp3|ogg|oga|opus|flac|m4a|aac)$/i, font: /\.(ttf|otf|woff2?)$/i,
  text: /\.(txt|csv|tsv|json|xml|html?|css|m?js|yaml|yml|properties|ini|vert|log|tmj|tsj|fnt|atlas|sql|gitignore|py|typ|scad|bib|toml|cfg|sh|ts|jsonl|asm)$/i, palette: /\.gpl$/i, robot: /\.blocks$/i, calliope: /\.calliope$/i, sprite: /\.scratch$/i, shader: /\.(frag|glsl)$/i,
};
export const kindOf = path => Object.keys(KINDS).find(k => KINDS[k].test(path)) ?? "other";
/** A file of a collection: asset-library/costumes/…, asset-library/sprites/Dog/code.scratch. In projects with sprites, it can be chosen, but is no part of the program. */
export const isCollected = path => /^asset-library\/[^/]+\/./i.test(path) && (!/\/code\.scratch$/i.test(path) || /^asset-library\/[^/]+\/.+\/code\.scratch$/i.test(path));
/** Files that open in the editor. */
export const isText = path => ["java", "markdown", "map", "text", "palette", "shader", "robot", "calliope", "sprite"].includes(kindOf(path));
export const isJava = path => KINDS.java.test(path);

export const shortName = path => path.slice(path.lastIndexOf("/") + 1);
export const folderOf = path => path.slice(0, path.lastIndexOf("/") + 1);

/** `relative` as written in the file `from`; null if it leads out of the project or to the web. */
export function resolvePath(from, relative) {
  if (/^([a-z][\w+.-]*:|\/\/|#)/i.test(relative)) return null;
  const parts = relative.startsWith("/") ? [] : folderOf(from).split("/").filter(Boolean);
  for (const part of relative.replaceAll("\\", "/").split(/[?#]/)[0].split("/")) {
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else if (part && part !== ".") parts.push(part);
  }
  const path = parts.join("/");
  try { return decodeURIComponent(path); } catch { return path; }
}

/** `to` as a page or style sheet at `from` names it. */
export function relativePath(from, to) {
  const a = from.split("/").slice(0, -1), b = to.split("/");
  while (a.length && b.length > 1 && a[0] === b[0]) {
    a.shift();
    b.shift();
  }
  return [...a.map(() => ".."), ...b].join("/");
}

export const toText = bytes => new TextDecoder().decode(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
export const toBase64 = bytes => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8190) text += btoa(String.fromCharCode(...new Uint8Array(bytes.buffer, bytes.byteOffset + i, Math.min(8190, bytes.length - i))));
  return text;
};
/** Assets are replaced, never changed, so each is encoded once: `difference` is asked for often. */
const encoded = new WeakMap();
const assetToBase64 = bytes => {
  if (!encoded.has(bytes)) encoded.set(bytes, toBase64(bytes));
  return encoded.get(bytes);
};
export const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

/** The files a program writes. `onWrite(path)` after each change. */
export class WrittenFiles extends Map {
  constructor(entries, onWrite) {
    super();
    for (const [path, bytes] of entries) super.set(path, bytes);
    this.onWrite = onWrite;
  }
  set(path, bytes) {
    super.set(path, bytes);
    this.onWrite?.(path);
    return this;
  }
  delete(path) {
    const found = super.delete(path);
    if (found) this.onWrite?.(path);
    return found;
  }
}

/**
 * What is different from the original project, or null. Only this is kept, so that files nobody
 * has changed follow the page they come from. `written`: files the program wrote.
 */
export function difference(original, { files, assets, written, places }) {
  const saved = { version: 1, files: {}, assets: {}, removed: [], written: {}, places };
  for (const p in files) if (files[p] !== original.files[p]) saved.files[p] = files[p];
  for (const p in assets) {
    if (assets[p] === original.assets[p]) continue;
    const from = assets[p] instanceof Uint8Array ? undefined : Object.keys(original.assets).find(o => original.assets[o] === assets[p]);
    saved.assets[p] = assets[p] instanceof Uint8Array ? { data: assetToBase64(assets[p]) } : from ? { from } : { url: String(assets[p]) };
  }
  for (const p of [...Object.keys(original.files), ...Object.keys(original.assets)]) if (!(p in files) && !(p in assets)) saved.removed.push(p);
  for (const [p, bytes] of written) if (!(p in files)) saved.written[p] = toBase64(bytes);
  const empty = o => Object.keys(o).length === 0;
  return empty(saved.files) && empty(saved.assets) && !saved.removed.length && empty(saved.written) && !places.length ? null : saved;
}

/** The project with the changes `difference` found. */
export function withChanges(original, saved) {
  const files = { ...original.files }, assets = { ...original.assets };
  if (!saved) return { files, assets, written: [], places: [] };
  for (const p of saved.removed ?? []) {
    delete files[p];
    delete assets[p];
  }
  for (const [p, text] of Object.entries(saved.files ?? {})) {
    files[p] = text;
    delete assets[p];
  }
  for (const [p, a] of Object.entries(saved.assets ?? {})) {
    if (a.data !== undefined) assets[p] = fromBase64(a.data);
    else if (a.url !== undefined) assets[p] = a.url;
    else if (a.from in original.assets) assets[p] = original.assets[a.from];
  }
  return { files, assets, places: saved.places ?? [], written: Object.entries(saved.written ?? {}).map(([p, data]) => [p.replace(/^home\/user\/\.local\/share\/[^/]+\/saves\//, "saves/"), // where they were before 2027
     new Int8Array(fromBase64(data).buffer)]) };
}

/** Keeps changes in this browser's localStorage. */
export const localStore = key => ({
  load() {
    try { return JSON.parse(localStorage["codebude-ide/" + key] ?? "null"); } catch { return null; }
  },
  save(saved) {
    if (saved) localStorage["codebude-ide/" + key] = JSON.stringify(saved);
    else localStorage.removeItem("codebude-ide/" + key);
  },
});

/** Files from a drop, with the folders they are in: [[path, File]]. */
export async function droppedFiles(transfer) {
  const found = [], entries = [...transfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  const walk = async (entry, folder) => {
    if (entry.name.startsWith(".")) return;
    if (entry.isFile) found.push([folder + entry.name, await new Promise((yes, no) => entry.file(yes, no))]);
    else {
      const reader = entry.createReader();
      // a reader returns its folder in portions
      for (let part; (part = await new Promise((yes, no) => reader.readEntries(yes, no))).length;) for (const e of part) await walk(e, folder + entry.name + "/");
    }
  };
  for (const e of entries) await walk(e, "");
  return found;
}

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1;
  return n;
});
const checksum = bytes => {
  let c = -1;
  for (const b of bytes) c = c >>> 8 ^ table[(c ^ b) & 255];
  return ~c >>> 0;
};

/** A ZIP archive (not compressed) of [[path, Uint8Array]]. */
export function zip(files) {
  const parts = [], directory = [], now = new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  let at = 0, listed = 0;
  const numbers = (...pairs) => {
    const view = new DataView(new ArrayBuffer(pairs.reduce((sum, p) => sum + p[0], 0)));
    let i = 0;
    for (const [size, n] of pairs) {
      if (size === 2) view.setUint16(i, n, true);
      else view.setUint32(i, n, true);
      i += size;
    }
    return new Uint8Array(view.buffer);
  };
  for (const [path, bytes] of files) {
    const name = new TextEncoder().encode(path), sum = checksum(bytes);
    const common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, sum], [4, bytes.length], [4, bytes.length], [2, name.length], [2, 0]];
    const entry = [numbers([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), name];
    parts.push(numbers([4, 0x04034b50], ...common), name, bytes);
    directory.push(...entry);
    at += 30 + name.length + bytes.length;
    listed += 46 + name.length;
  }
  return new Blob([...parts, ...directory, numbers([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, listed], [4, at], [2, 0])], { type: "application/zip" });
}

/** Offers a blob as a download under `name`. Kept here, beside the other file helpers, so that pages can use it without the whole IDE. */
export function saveAs(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

/** The files of a ZIP archive: [[path, Uint8Array]]. */
export async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), found = [];
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a ZIP archive");
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("damaged ZIP archive");
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), name = view.getUint16(at + 28, true), from = view.getUint32(at + 42, true);
    const path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)).replaceAll("\\", "/");
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (path.endsWith("/")) continue;
    if (path.startsWith("/") || path.split("/").includes("..")) throw new Error("unsafe path in the archive");
    const start = from + 30 + view.getUint16(from + 26, true) + view.getUint16(from + 28, true), data = bytes.slice(start, start + size);
    if (method !== 0 && method !== 8) throw new Error("unknown compression");
    found.push([path, method === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer())]);
  }
  return found;
}

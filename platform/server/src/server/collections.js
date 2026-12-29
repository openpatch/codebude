// The collections of assets of the teachers: folders on the disk. Everything works without git; with it, the folder of a teacher is what a repository has, see asset-repository.js.
//
//   <teacher>/Sea animals/collection.json        { "id": …, "type": "general" or "blocks" }: tasks refer to the id, so that the folder can get another name
//                                               "source": the address of the library.json that it has been copied from, "part": the folder in it
//   <teacher>/Sea animals/Fish/cod.svg           the files, see assets.js
//   everybody/…                                  collections for everybody whose teacher is gone
//
// The files and the names are what is on the disk. The table `collections` knows whose a collection is and whether it is for everybody: a file that can be pushed must not say this.
import fs from "node:fs";
import path from "node:path";
import { isAssetPath, isCollectionName, pathForBlocks, typeOfCollection } from "./assets.js";

export const MANIFEST = "collection.json";
const NOBODY = "everybody", STAGING = ".staging", order = new Intl.Collator("en", { numeric: true }).compare;

/** All files below a folder, neither links nor what begins with a dot: [{ path, size }] */
function walk(folder, below = "") {
  const found = [];
  let entries;
  try { entries = fs.readdirSync(path.join(folder, below), { withFileTypes: true }); } catch { return found; }
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    const at = below ? `${below}/${e.name}` : e.name;
    if (e.isDirectory()) found.push(...walk(folder, at));
    else if (e.isFile()) found.push({ path: at, size: fs.statSync(path.join(folder, at), { throwIfNoEntry: false })?.size ?? 0 });
  }
  return found;
}

export class Collections {
  #data; #newId; #writing = new Map(); #sizes = new Map();
  constructor(root, data, newId) {
    this.root = root;
    this.#data = data;
    this.#newId = newId;
  }
  /** The folder of a teacher; null: of nobody any more. */
  folder(teacher) { return path.join(this.root, teacher ?? NOBODY); }
  #at(c) { return path.join(this.folder(c.teacher), c.name); }

  /** One after the other for each teacher: requests, and what git does. */
  write(teacher, job) {
    const key = teacher ?? NOBODY, work = (this.#writing.get(key) ?? Promise.resolve()).catch(() => { }).then(job).finally(() => this.#sizes.delete(key));
    this.#writing.set(key, work);
    return work;
  }

  /** The assets in a collection: [{ path, size }] */
  files(c) { return this.content(c).files; }
  /** The same with what it is for, and where it comes from: { type, files, source, part } */
  content(c) {
    const about = this.#manifest(this.#at(c)), all = walk(this.#at(c)), type = typeOfCollection(about?.type, all.map(f => f.path));
    return { type, source: typeof about?.source === "string" ? about.source : null, part: typeof about?.part === "string" ? about.part : "", files: all.filter(f => isAssetPath(f.path, type)).sort((a, b) => order(a.path, b.path)) };
  }
  /** { bytes, tag }, or null. */
  read(c, p) {
    if (!isAssetPath(p, this.#manifest(this.#at(c))?.type ?? this.content(c).type)) return null;
    try {
      const file = fs.realpathSync(path.join(this.#at(c), p)), inside = fs.realpathSync(this.#at(c)) + path.sep, about = fs.statSync(file);
      return file.startsWith(inside) && about.isFile() ? { bytes: fs.readFileSync(file), tag: `${about.size.toString(36)}-${Math.round(about.mtimeMs * 1000).toString(36)}` } : null;
    } catch { return null; }
  }
  /** Bytes of everything in somebody's folder. */
  size(teacher) {
    if (!this.#sizes.has(teacher)) this.#sizes.set(teacher, walk(this.folder(teacher)).reduce((n, f) => n + f.size, 0));
    return this.#sizes.get(teacher);
  }

  // ---- what is on the disk and what the table knows. All of this only within `write`.
  #manifest(folder) { try { return JSON.parse(fs.readFileSync(path.join(folder, MANIFEST), "utf8")) ?? {}; } catch { return null; } }
  #keepManifest(folder, id, type = null, more = null) {
    const old = this.#manifest(folder);
    if (old?.id === id && (!type || old.type === type) && !more) return;
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(folder, MANIFEST), JSON.stringify({ ...old, id, ...type && { type }, ...more }, null, 2) + "\n");
  }
  /** After somebody else has changed the folder: git, or whoever runs the server. */
  scan(teacher) {
    const folder = this.folder(teacher), data = this.#data;
    this.#sizes.delete(teacher ?? NOBODY);
    // if all of it is missing, a disk may be missing; the tasks shall not forget their collections because of this
    if (!fs.existsSync(folder)) return;
    const rows = data.all("SELECT * FROM collections WHERE teacher IS ?", teacher), found = [], ids = new Map();
    for (const e of fs.readdirSync(folder, { withFileTypes: true })) {
      if (!e.isDirectory() || !isCollectionName(e.name)) continue;
      const at = path.join(folder, e.name), about = this.#manifest(at);
      if (about || this.files({ teacher, name: e.name }).length) found.push({ name: e.name, at, id: typeof about?.id === "string" && /^[\w-]{1,80}$/.test(about.id) ? about.id : null });
    }
    // a copied folder has the same id: it belongs to the one with the name that is known. An id of somebody else counts for nothing
    for (const c of found) {
      const known = c.id && data.get("SELECT * FROM collections WHERE id = ?", c.id), other = ids.get(c.id);
      if (known && known.teacher !== teacher) c.id = null;
      else if (other && known?.name !== c.name) c.id = null;
      else if (c.id) {
        if (other) other.id = null;
        ids.set(c.id, c);
      }
    }
    for (const c of found) if (!c.id) {
      c.id = rows.find(r => r.name === c.name && !ids.has(r.id))?.id ?? this.#newId();
      ids.set(c.id, c);
    }
    data.all_or_nothing(() => {
      for (const r of rows) if (!ids.has(r.id)) {
        // what somebody still offers stays, without files
        const isNeeded = r.everybody || data.get("SELECT 1 FROM offered WHERE collection = ?", r.id);
        if (isNeeded && !fs.existsSync(this.#at(r))) this.#keepManifest(this.#at(r), r.id);
        else data.run("DELETE FROM collections WHERE id = ?", r.id);
      }
      for (const c of found) data.run("INSERT INTO collections (id, name, teacher, created) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET name = excluded.name", c.id, c.name, teacher, Date.now());
    });
    for (const c of found) {
      const { type, files } = this.content({ teacher, name: c.name });
      this.#keepManifest(c.at, c.id, files.length ? type : null);
    }
  }

  /** False if there is something with this name on the disk. */
  create({ id, name, teacher, type, source = null, part = "" }) {
    if (fs.existsSync(this.#at({ name, teacher }))) return false;
    this.#keepManifest(this.#at({ name, teacher }), id, type, source && { source, ...part && { part } });
    this.#data.run("INSERT INTO collections (id, name, teacher, created) VALUES (?, ?, ?, ?)", id, name, teacher, Date.now());
    return true;
  }
  /** For blocks, the files get the folders that this needs. The other way round, any folders are fine. */
  setType(c, type) {
    const { type: old, files } = this.content(c);
    if (type === "blocks" && old !== type) {
      const taken = new Set(files.map(f => f.path.toLowerCase())), move = [];
      for (const { path: from } of files) {
        let to = pathForBlocks(from);
        if (to === from) continue;
        for (let n = 2, first = to; taken.has(to.toLowerCase()); n++) to = first.replace(/(\.\w+)?$/, ending => ` ${n}${ending}`);
        taken.add(to.toLowerCase());
        move.push([from, to]);
      }
      if (move.length) this.change(c, { move });
    }
    this.#keepManifest(this.#at(c), c.id, type);
  }
  /** Another name, or another teacher. False if there is something with this name. */
  rename(c, name, teacher = c.teacher) {
    const from = this.#at(c), to = this.#at({ name, teacher });
    if (from === to) return true;
    // on some disks, only the case is different
    if (fs.existsSync(to) && !(fs.existsSync(from) && fs.statSync(from).ino === fs.statSync(to).ino)) return false;
    fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
    if (fs.existsSync(from)) fs.renameSync(from, to);
    else this.#keepManifest(to, c.id);
    this.#data.run("UPDATE collections SET name = ?, teacher = ? WHERE id = ?", name, teacher, c.id);
    return true;
  }
  remove(c) {
    fs.rmSync(this.#at(c), { recursive: true, force: true });
    this.#data.run("DELETE FROM collections WHERE id = ?", c.id);
  }
  /** `add`: [[path, bytes]], `remove`: [path], `move`: [[from, to]]. If something goes wrong, everything is as before. */
  change(c, { add = [], remove = [], move = [] }) {
    const folder = this.#at(c), staging = path.join(this.root, STAGING, this.#newId()), done = [], put = (from, to) => {
      fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
      fs.renameSync(from, to);
      done.push([from, to]);
    };
    fs.mkdirSync(staging, { recursive: true, mode: 0o700 });
    this.#keepManifest(folder, c.id);
    let isWhole = true;
    try {
      add.forEach(([, bytes], n) => fs.writeFileSync(path.join(staging, `new${n}`), bytes, { mode: 0o600 }));
      const old = [...remove, ...move.map(([from]) => from), ...add.map(([p]) => p).filter(p => fs.existsSync(path.join(folder, p)))];
      old.forEach((p, n) => put(path.join(folder, p), path.join(staging, `old${n}`)));
      move.forEach(([, to], n) => put(path.join(staging, `old${remove.length + n}`), path.join(folder, to)));
      add.forEach(([p], n) => put(path.join(staging, `new${n}`), path.join(folder, p)));
    } catch (e) {
      // what cannot be put back stays where it is, and is not deleted
      for (const [from, to] of done.reverse()) try { fs.renameSync(to, from); } catch { isWhole = false; }
      throw e;
    } finally {
      if (isWhole) fs.rmSync(staging, { recursive: true, force: true });
      for (const p of [...remove, ...move.map(([from]) => from)]) for (let at = path.dirname(p); at !== "."; at = path.dirname(at)) try { fs.rmdirSync(path.join(folder, at)); } catch { break; }
    }
  }

  /** Somebody's account goes: what is for everybody stays, and belongs to the admins. */
  leave(teacher) {
    return this.write(null, () => this.write(teacher, () => {
      for (const c of this.#data.all("SELECT * FROM collections WHERE teacher = ?", teacher)) {
        if (!c.everybody) this.#data.run("DELETE FROM collections WHERE id = ?", c.id);
        else for (let n = 1; !this.rename(c, n === 1 ? c.name : `${c.name.slice(0, 56)} ${n}`, null); n++);
      }
      this.forget(teacher);
    }));
  }
  forget(teacher) { if (/^[\w-]+$/.test(teacher)) fs.rmSync(this.folder(teacher), { recursive: true, force: true }); }

  // ---- a backup is one file, so the folders go into it (copy.js), and come out of it again
  restore() {
    const data = this.#data, all = Map.groupBy(data.all("SELECT path FROM asset_files").map(f => f.path), p => p.split("/")[0]);
    for (const [owner, files] of all) {
      const folder = path.join(this.root, owner), staging = path.join(this.root, STAGING, `restore-${owner}`);
      if (!fs.existsSync(folder)) {
        fs.rmSync(staging, { recursive: true, force: true });
        for (const p of files) {
          const to = path.join(staging, p.slice(owner.length + 1));
          fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
          fs.writeFileSync(to, data.get("SELECT data FROM asset_files WHERE path = ?", p).data, { mode: 0o600 });
        }
        fs.renameSync(staging, folder);
      }
      data.run("DELETE FROM asset_files WHERE substr(path, 1, ?) = ?", owner.length + 1, owner + "/");
    }
  }
  /** Once a day. `isKnown(teacher)`: there still is such an account. */
  tidy(isKnown, now = Date.now()) {
    if (!fs.existsSync(this.root)) return;
    for (const e of fs.readdirSync(this.root, { withFileTypes: true })) if (e.isDirectory() && e.name !== NOBODY && e.name !== STAGING && !isKnown(e.name)) this.forget(e.name);
    const staging = path.join(this.root, STAGING);
    // left by a server that was stopped in the middle
    if (fs.existsSync(staging)) for (const n of fs.readdirSync(staging)) if (now - fs.statSync(path.join(staging, n)).mtimeMs > 7 * 864e5) fs.rmSync(path.join(staging, n), { recursive: true, force: true });
  }
}

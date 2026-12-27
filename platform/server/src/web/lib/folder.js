// A project that lives in a folder of this computer as well (Edge, Chrome). Changes on both sides are carried over;
// if both have changed the same file, the folder's comes in, and the app has kept a version of the project before.
const IGNORED = /^\.|^(node_modules|target|build|bin|out)$|\.(class|ctxt|crswap)$/;
export const canUseFolders = () => typeof showDirectoryPicker === "function";

const equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export class Folder {
  #handle; #known; #last = new Map(); #work = Promise.resolve();
  /** `known`: path → when the file was changed the last time that both sides agreed */
  constructor(handle, known = {}) {
    this.#handle = handle;
    this.#known = known;
  }
  get name() { return this.#handle.name; }
  get handle() { return this.#handle; }
  get known() { return this.#known; }

  /** Whether the browser lets us in; only after a click it may be asked. */
  async isOpen(ask = false) {
    const mode = { mode: "readwrite" }, query = await (this.#handle.queryPermission?.(mode) ?? "granted");
    return query === "granted" || ask && await this.#handle.requestPermission(mode) === "granted";
  }

  async #list(folder = this.#handle, path = "", found = new Map()) {
    for await (const [name, entry] of folder.entries()) {
      if (IGNORED.test(name)) continue;
      if (entry.kind === "directory") await this.#list(entry, path + name + "/", found);
      else found.set(path + name, await entry.getFile());
    }
    return found;
  }
  async #parent(path, create) {
    let folder = this.#handle;
    for (const name of path.split("/").slice(0, -1)) folder = await folder.getDirectoryHandle(name, { create });
    return folder;
  }
  async #write(path, bytes) {
    const file = await (await this.#parent(path, true)).getFileHandle(path.split("/").at(-1), { create: true }), out = await file.createWritable();
    await out.write(bytes);
    await out.close();
    this.#known[path] = (await file.getFile()).lastModified;
    this.#last.set(path, bytes);
  }

  /** All files of the folder: [[path, bytes]]. */
  async read() {
    const found = [];
    for (const [path, file] of await this.#list()) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      this.#known[path] = file.lastModified;
      this.#last.set(path, bytes);
      found.push([path, bytes]);
    }
    return found;
  }

  /** Brings the folder up to date with `files`, and returns what somebody else has changed there: [[path, bytes]]. */
  sync(files) {
    const job = this.#work.then(() => this.#sync(files));
    this.#work = job.catch(() => { });
    return job;
  }
  async #sync(files) {
    const disk = await this.#list(), incoming = [], ours = new Map(files);
    for (const [path, bytes] of ours) {
      const file = disk.get(path);
      if (file && file.lastModified === this.#known[path] && this.#last.has(path) && equal(this.#last.get(path), bytes)) continue;
      const there = file ? new Uint8Array(await file.arrayBuffer()) : null;
      if (there && equal(there, bytes)) {
        this.#known[path] = file.lastModified;
        this.#last.set(path, bytes);
      } else if (there && file.lastModified !== this.#known[path]) incoming.push([path, there]);
      else await this.#write(path, bytes);
    }
    for (const [path, file] of disk) {
      if (ours.has(path)) continue;
      // known: it was deleted in the IDE
      if (path in this.#known && file.lastModified === this.#known[path]) {
        await (await this.#parent(path, false)).removeEntry(path.split("/").at(-1));
        delete this.#known[path];
        this.#last.delete(path);
      } else incoming.push([path, new Uint8Array(await file.arrayBuffer())]);
    }
    for (const [path, bytes] of incoming) {
      this.#known[path] = disk.get(path).lastModified;
      this.#last.set(path, bytes);
    }
    return incoming;
  }
}

/** Asks for a place and makes a new, empty folder for a project in it. */
export async function newFolder(name) {
  const place = await showDirectoryPicker({ mode: "readwrite", id: "codebude" }), plain = name.replace(/[\\/:*?"<>|]+|^\.+|[. ]+$/g, " ").trim() || "project";
  for (let i = 1; ; i++) {
    const handle = await place.getDirectoryHandle(i === 1 ? plain : `${plain} ${i}`, { create: true });
    if ((await handle.keys().next()).done) return new Folder(handle);
  }
}
export const chooseFolder = async () => new Folder(await showDirectoryPicker({ mode: "readwrite", id: "codebude" }));

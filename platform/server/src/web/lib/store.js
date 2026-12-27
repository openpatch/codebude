// Where projects are kept. The app knows only this interface; server-store.js has the same one, for a server with accounts:
//   projects: { id, name, files, assets, changes, time, … }; `files` and `assets` are how it began, `changes` what became of it
//   versions: { id, project, name, time, changes }; without a name, Codebude made it
const AUTOMATIC = 30;

/** This browser's IndexedDB; without one (private windows of some browsers), the memory of the page. `onBlocked`: another tab is in the way. */
export async function browserStore(onBlocked = () => { }, name = "codebude-app") {
  const database = await new Promise(resolve => {
    try {
      const request = indexedDB.open(name, 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "id" });
        if (!db.objectStoreNames.contains("versions")) db.createObjectStore("versions", { keyPath: "id" }).createIndex("project", "project");
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close(); // a newer Codebude in another tab
        resolve(request.result);
      };
      request.onblocked = onBlocked;
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  const memory = { projects: new Map(), versions: new Map() };
  const ask = (name, mode, job) => new Promise((resolve, reject) => {
    const transaction = database.transaction(name, mode), request = job(transaction.objectStore(name));
    // a change is only safe when its transaction is complete
    if (mode === "readonly") request.onsuccess = () => resolve(request.result);
    else {
      transaction.oncomplete = () => resolve(request.result);
      transaction.commit?.(); // at once: the page may be about to close, and would take an open transaction with it
    }
    transaction.onerror = transaction.onabort = () => reject(transaction.error ?? request.error);
  });
  const table = name => ({
    all: async () => database ? ask(name, "readonly", s => s.getAll()) : [...memory[name].values()],
    put: async x => database ? ask(name, "readwrite", s => s.put(x)) : void memory[name].set(x.id, x),
    delete: async id => database ? ask(name, "readwrite", s => s.delete(id)) : void memory[name].delete(id),
  });
  const projects = table("projects"), versions = table("versions");

  return {
    /** False: everything is gone when the page is closed. */
    isLasting: !!database,
    projects: projects.all,
    put: projects.put,
    async delete(id) {
      await projects.delete(id);
      for (const v of await this.versions(id)) await versions.delete(v.id);
    },
    /** The newest first. */
    async versions(project) {
      const found = database ? await ask("versions", "readonly", s => s.index("project").getAll(project)) : [...memory.versions.values()].filter(v => v.project === project);
      return found.sort((a, b) => b.time - a.time);
    },
    /** Keeps a version, unless the newest one is the same. Old automatic ones make room, named ones stay. */
    async addVersion(project, changes, name = null) {
      const list = await this.versions(project), text = JSON.stringify(changes), newest = list[0];
      if (newest && JSON.stringify(newest.changes) === text) {
        if (name) await versions.put({ ...newest, name });
        return;
      }
      await versions.put({ id: crypto.randomUUID(), project, name, time: Date.now(), changes });
      for (const v of list.filter(v => !v.name).slice(AUTOMATIC - 1)) await versions.delete(v.id);
    },
    deleteVersion: id => versions.delete(id),
    /** Takes everything off this computer. */
    async erase() {
      database?.close();
      await new Promise(done => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = done; });
    },
  };
}

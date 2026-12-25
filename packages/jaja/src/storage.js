/** Files that programs write, kept in the browser's localStorage under a prefix. */
export class StoredFiles extends Map {
  #prefix;
  constructor(prefix) {
    super();
    this.#prefix = prefix + "/";
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(this.#prefix)) super.set(key.slice(this.#prefix.length), Int8Array.from(atob(localStorage[key]), c => c.charCodeAt(0)));
      }
    } catch (e) {
      console.warn("Jaja: saved files could not be read", e);
    }
  }
  set(path, bytes) {
    super.set(path, bytes);
    try {
      let text = "";
      for (const b of bytes) text += String.fromCharCode(b & 255);
      localStorage[this.#prefix + path] = btoa(text);
    } catch {
      console.warn(`Jaja: ${path} is only kept until the page is closed`);
    }
    return this;
  }
  delete(path) {
    try { localStorage.removeItem(this.#prefix + path); } catch { }
    return super.delete(path);
  }
}

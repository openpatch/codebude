// What the file tree and the menus do with files: make, add, rename and remove them.
import { folderOf, isJava, isText, kindOf, shortName } from "./files.js";
import { hasTool, loadTools } from "./tools.js";
import { isPage } from "./web.js";

/** @typedef {import("./project-host.js").Host} Host */

export class ProjectFiles {
  /** @type {Host} */ #host;
  /** `host`: see project-host.js */
  constructor(host) { this.#host = host; }

  /** `suggested`: a name to begin with; it is taken without a question if `isAsked` is false. Resolves to the path. */
  async create(suggested = "", folder = this.#host.chosenFolder(), isAsked = true) {
    if (!this.#host.may("create")) return;
    const T = this.#host.text, { ending, hasSprites } = this.#host.type, full = n => hasSprites && !/\.(?!scratch$)\w+$/i.test(shortName(n)) ? n.replace(/(\/?code)?\.scratch$|\/+$/i, "") + ending : /\.\w+$/.test(shortName(n)) ? n : n + ending;
    const name = !isAsked ? this.#host.freeName(folder + suggested) : await this.#host.ask({ label: T.fileName, value: suggested ? this.#host.freeName(folder + suggested) : hasSprites ? "" : folder, ok: T.create, check: n => this.#host.checkPath(full(n)) });
    if (name === null) return;
    const path = full(name), from = isJava(path) ? this.#host.packageOf(folderOf(path)) : "";
    if (isText(path)) this.#host.editor.add(path, isJava(path) ? `${from ? `package ${from};\n\n` : ""}public class ${shortName(path).slice(0, -5)} {\n  \n}\n` : this.#host.type.isWeb && isPage(path) ? this.#emptyPage(path) : "");
    else this.#host.assets[path] = new Uint8Array(0);
    const isDrawn = this.#host.isPage && hasTool(path);
    if (isDrawn) {
      const { emptyFile } = await loadTools(), content = await emptyFile(kindOf(path), path, this.#host.type.hasSprites && /(^|\/)Stage\/[^/]*$/i.test(path));
      if (isText(path)) this.#host.editor.setText(path, content);
      else this.#host.assets[path] = content;
    } else this.#host.sourceOf.add(path);
    this.#host.changed();
    this.#host.showFile(path);
    if (!isDrawn) this.#host.editor.focus();
    return path;
  }
  /** A new page looks like the others: it has their style sheet. */
  #emptyPage(path) {
    const css = this.#host.visible().find(p => p.endsWith(".css")), title = shortName(path).replace(/\.\w+$/, ""), up = "../".repeat(path.split("/").length - 1);
    return `<!doctype html>\n<html lang="${this.#host.text.isGerman ? "de" : "en"}">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${title}</title>\n${css ? `  <link rel="stylesheet" href="${up}${css}">\n` : ""}</head>\n<body>\n  <h1>${title}</h1>\n\n</body>\n</html>\n`;
  }
  /** Adds files from the user's computer. */
  async add(chosen, folder) {
    if (!chosen.length || !this.#host.may("upload")) return;
    for (const [name, file] of chosen) {
      const path = folder + name;
      if (this.#host.locked.has(path)) continue;
      this.#host.written.delete(path);
      if (isText(path)) {
        this.#host.editor.setText(path, await file.text());
        delete this.#host.assets[path];
      } else this.#host.assets[path] = new Uint8Array(await file.arrayBuffer());
    }
    this.#host.changed();
    this.#host.showFile(folder + chosen.at(-1)[0]);
  }
  /** `from`: a file, or a folder with "/" at the end. */
  async rename(from) {
    from = this.#host.whole(from);
    if (!this.#host.may("rename") || this.#host.isStage(from)) return;
    const T = this.#host.text, folder = from.endsWith("/") ? from : null, chosen = folder ? this.#host.visible().filter(p => p.startsWith(folder)) : [from];
    const to = (name, p) => folder ? name.replace(/\/*$/, "/") + p.slice(folder.length) : isJava(from) && !/\.java$/.test(name) ? name + ".java" : this.#host.type.isStart(from) && !/\.\w+$/.test(name) ? name + this.#host.type.ending : name;
    const name = await this.#host.ask({
      label: T.newName, value: folder ? folder.slice(0, -1) : from, ok: T.rename,
      check: n => chosen.map(p => this.#host.checkPath(to(n, p), chosen)).find(Boolean) ?? null,
    });
    if (name === null || to(name, from) === from) return;
    this.renameAll(new Map(chosen.map(p => [p, to(name, p)])));
  }
  /** `names`: old path → new path. */
  renameAll(names) {
    // some files go with others, and some name others
    const more = this.#host.jaja?.renaming?.(() => new Map([...Object.entries(this.#host.assets), ...Object.entries(this.#host.files)]), names);
    if (more) ({ names } = more);
    for (const [p, q] of names) if (p in this.#host.editor.files) this.#host.editor.rename(p, q);
    this.#host.assets = Object.fromEntries(Object.entries(this.#host.assets).map(([p, a]) => [names.get(p) ?? p, a]));
    for (const p of [...this.#host.sourceOf]) if (names.has(p)) this.#host.sourceOf.add(names.get(p));
    this.#host.opened = this.#host.opened.map(p => names.get(p) ?? p);
    const current = names.get(this.#host.current) ?? this.#host.current;
    this.#host.current = current;
    for (const [path, text] of Object.entries(more?.files ?? {})) this.#host.editor.setText(path, text);
    this.#host.changed();
    this.#host.showFile(current);
  }
  async remove(from) {
    from = this.#host.whole(from);
    if (!this.#host.may("delete") || this.#host.isStage(from)) return;
    const T = this.#host.text, folder = from.endsWith("/") ? from : null, chosen = folder ? this.#host.visible().filter(p => p.startsWith(folder)) : [from];
    if (await this.#host.ask({ question: folder && !this.#host.isSprite(folder) ? T.removeFolderQuestion(folder.slice(0, -1), chosen.length) : T.removeQuestion(shortName(from.replace(/\/$/, ""))), ok: T.remove }) === null) return;
    for (const path of chosen) {
      // of a file the program has written over, the original comes back
      if (this.#host.written.delete(path)) continue;
      if (path in this.#host.files) this.#host.editor.remove(path);
      delete this.#host.assets[path];
    }
    const left = this.#host.visible();
    if (!left.includes(this.#host.current)) this.#host.current = null;
    const next = this.#host.current ?? this.#host.first(left);
    this.#host.current = next;
    this.#host.changed();
    this.#host.showFile(next);
  }
}

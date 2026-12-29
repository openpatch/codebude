// What leaves the IDE: archives, finished programs, and the files that only one type of project can make.
import { findMains } from "@code-bude/jaja";
import { isJava, saveAs, zip } from "./files.js";
import { gamePage } from "./game-page.js";
import { codebude, scratch } from "./runtime-licenses.js";

/** @typedef {import("./project-host.js").Host} Host */

/** What an exported program must say about the parts by others. */
const LICENSES = `This program was made with Codebude and runs with Jaja, https://github.com/openpatch/codebude
${codebude}

Scratch for Java, https://github.com/openpatch/scratch-for-java
${scratch}

Bundled pictures and sounds by Kenney, https://kenney.nl, CC0.`;

export class ProjectExport {
  /** @type {Host} */ #host;
  /** `host`: see project-host.js */
  constructor(host) { this.#host = host; }

  /** All files the user sees, with what editors still hold: [[path, Uint8Array]]. */
  async files() {
    await this.#host.flush();
    const files = [];
    for (const path of this.#host.visible()) {
      const from = path in this.#host.files ? new TextEncoder().encode(this.#host.files[path]) : this.#host.written.get(path) ?? this.#host.assets[path];
      if (typeof from !== "string" && !(from instanceof URL)) files.push([path, new Uint8Array(from.buffer, from.byteOffset, from.byteLength)]);
      else {
        const answer = await fetch(from).catch(() => null);
        if (answer?.ok) files.push([path, new Uint8Array(await answer.arrayBuffer())]);
      }
    }
    return files;
  }
  /** All visible files as a ZIP archive. */
  async archive() {
    const name = this.#host.name || this.#host.type.archive, extras = this.#host.jaja?.extras?.(new Map(Object.entries(this.#host.files)), name) ?? [];
    saveAs(zip([...await this.files(), ...extras.map(([path, content]) => [path, typeof content === "string" ? new TextEncoder().encode(content) : content])]), name + ".zip");
  }
  /**
   * The program as one HTML file that runs anywhere, or as a ZIP with it for itch.io and other websites.
   * Resolves to { ok: true } or to the errors that prevent it.
   */
  async game(kind = "html") {
    await this.#host.flush();
    if (!this.#host.isJava) {
      // a website already is what browsers understand; the others need more than a page
      await this.archive();
      return { ok: true };
    }
    const T = this.#host.text, files = this.#host.sources(false);
    this.#host.status(T.exporting);
    try {
      const program = await this.#host.jaja.compile(files), main = findMains(this.#host.current in files ? { [this.#host.current]: files[this.#host.current] } : {})[0] ?? program.mains[0];
      await this.#host.showErrors(program);
      if (!program.ok || !main) {
        this.#host.status(program.ok ? T.nothingToRun : T.errors(this.#host.errors.length));
        return { ok: false, errors: program.messages.filter(m => m.error) };
      }
      const texts = Object.entries(this.#host.files).filter(([path]) => !isJava(path) && !this.#host.hidden.has(path)).map(([path, text]) => [path, new TextEncoder().encode(text)]);
      const assets = Object.fromEntries(Object.entries(this.#host.assets).filter(([path]) => !this.#host.hidden.has(path)));
      const pack = await this.#host.jaja.pack(program, { main, folder: this.#host.folder, assets: { ...assets, ...Object.fromEntries(texts) } });
      const title = this.#host.name || main.split(".").at(-1), player = await (await fetch(new URL("./player.js", import.meta.url))).text();
      const page = await gamePage(pack, { title, player, licenses: LICENSES, lang: this.#host.text.isGerman ? "de" : "en" }), name = title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "game";
      if (kind === "zip") saveAs(zip([["index.html", new TextEncoder().encode(page)]]), name + " (web).zip");
      else saveAs(new Blob([page], { type: "text/html" }), name + ".html");
      this.#host.status(T.exported);
      return { ok: true };
    } catch (e) {
      console.error(e);
      this.#host.status(T.exportFailed);
      return { ok: false, errors: [] };
    }
  }
  /** A file that only this type of project can make, see `actions` in types.js. */
  async save({ save, name: untitled, ending, mime = "" }) {
    const T = this.#host.text, runner = this.#host.jaja, name = this.#host.name || untitled;
    await this.#host.flush();
    this.#host.status(T.exporting);
    let made;
    try {
      if (runner) made = await save(runner, { contents: () => this.#host.contents(), sources: this.#host.sources(true), current: this.#host.current, name });
    } catch (e) { console.error(e); }
    const isMade = made instanceof Blob || made instanceof Uint8Array || made instanceof ArrayBuffer;
    if (isMade) saveAs(new Blob([made], { type: mime }), name + ending);
    else if (made !== undefined) this.#host.ask({ question: made?.problem ? T.exportProblems[made.problem] : T.nothingToExport, ok: T.close, only: true });
    this.#host.status(isMade ? T.exported : T.exportFailed);
  }
}

// Scratch projects for the IDE. The runner has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { Engine } from "./engine.js";
import { adopt, EXTENSIONS, extensionsOf, isSprite, readSprite, renamed, toEntries } from "./project.js";
import { words } from "./texts.js";

class Session {
  paused = false; state = "running"; stack = [];
  #engine; #options;
  constructor(engine, options) {
    this.#engine = engine;
    this.#options = options;
  }
  async show() {
    const { stage } = this.#engine;
    this.#options.onPage?.("");
    await this.#engine.sync();
    if (this.state !== "running") return;
    if (this.#engine.problem) {
      this.#options.onProblem?.({ kind: "err", text: say(this.#engine.problem, words(this.#engine.options.isGerman())).join(". ") });
      return this.#end("error");
    }
    this.#options.onScreen?.(stage.element, { width: 480, height: 360 });
    this.#engine.run(() => this.#end("finished"));
  }
  refresh() { }
  async picture(width) { return this.#engine.stage.picture(width); }
  variables() {
    const all = this.#engine.vm.runtime.targets.filter(t => t.isOriginal);
    return all.flatMap(t => Object.values(t.variables).filter(v => v.type !== "broadcast_msg").map(v => ({ name: t.isStage ? v.name : `${t.getName()}: ${v.name}`, value: v.value })));
  }
  #end(state) {
    if (this.state !== "running") return;
    this.state = state;
    if (this.#engine.isRunning) this.#engine.stop();
    this.#options.onEnd?.(state);
  }
  stop() { this.#end("stopped"); }
  dispose() { this.stop(); }
  setBreakpoints() { return {}; }
  objects() { return { objects: [] }; }
  evaluate() { }
  pause() { }
  resume() { }
  toggleDebug() { }
}
/** A problem of the engine in words: what it is, and what to do. */
export const say = (problem, T) => problem.kind === "extensions" ? [T.unsupported(problem.names.join(", ")), T.unsupportedAbout] : problem.kind === "damaged" ? [T.damaged, T.damagedAbout] : [T.load, problem.about];

const engines = new WeakMap();

export default class Blockflow {
  classes = []; ready = Promise.resolve(); schema = {}; session = null;
  #options;

  /** `host`: the element of the IDE, which has one engine for all its projects; `isGerman()`; `contents()`: all files; `write(files)`; `isLocked(path)`. */
  constructor(options) {
    this.#options = options;
    if (!engines.has(options.host)) engines.set(options.host, new Engine(options));
    this.engine = engines.get(options.host);
    this.engine.options = options;
    this.engine.setLanguage();
    this.engine.stage.showLanguage();
  }
  /** The editor for a file code.scratch. */
  static editor() { return import("./editor.js"); }
  /** A sprite of a collection for this project: see project.js. */
  static adopt(sprite, stage) { return adopt(sprite, stage); }

  /** What the stage shows before the first run. */
  idle() {
    this.engine.wake();
    return this.engine.stage.element;
  }
  findTests() { return []; }
  usesStage() { return true; }
  mainOf(files) { return Object.keys(files).find(p => /(^|\/)Stage\/code\.scratch$/i.test(p)) ?? Object.keys(files).find(isSprite) ?? null; }

  async compile(files) {
    const T = words(this.#options.isGerman()), messages = [];
    const add = (file, problem) => {
      const [title, about] = say(problem, T);
      messages.push({ file, line: 1, column: 1, text: title, title, about, error: true, imports: [], fixes: [] });
    };
    for (const [path, text] of Object.entries(files)) {
      try {
        const others = extensionsOf(readSprite(text).blocks).filter(e => !EXTENSIONS.includes(e));
        if (others.length) add(path, { kind: "extensions", names: others });
      } catch { add(path, { kind: "damaged" }); }
    }
    // a program that runs goes on; what is done with blocks reaches it at once anyway
    if (this.session?.state !== "running") await this.engine.sync();
    return { ok: true, files, mains: Object.keys(files), tests: [], classes: [], diagram: null, messages };
  }
  open(options) {
    this.session?.stop();
    return this.session = new Session(this.engine, options);
  }

  /** Files with new names: the blocks that name a sprite, a costume or a sound are changed. `files()`: Map of path to content. → { names, files: { new path: text } } */
  renaming(files, names) {
    this.engine.collect();
    const changed = renamed(files(), names);
    this.engine.renamed(names, changed);
    return { names, files: changed };
  }
  /** For the picture editor. */
  centre(file) { return this.engine.centre(file); }
  setCentre(file, at) { this.engine.setCentre(file, at); }
  /** An SVG has become a PNG, or an MP3 a WAV. True if the sprite has taken it. */
  replace(from, to, density) { return this.engine.replace(from, to, density); }
  /** The project as Scratch saves it: what to put into an .sb3, which is a ZIP archive. */
  entries(files) { return toEntries(files); }

  explain() { return ""; }
  async complete() { return null; }
  async describe() { return null; }
  async usages() { return null; }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

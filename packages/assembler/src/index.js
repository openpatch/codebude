// Assembler for the IDE. `Assembler` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { CONSTANTS, KEYS, NAMES, assemble } from "./assemble.js";
import { gameBoy, needsInput } from "./gameboy.js";
import { Fault, Machine, signed } from "./machine.js";
import { about, fixLabel, say, views } from "./texts.js";
import { Screen, View } from "./view.js";

const isMainFile = path => /(^|\/)main\.asm$/i.test(path);
const NAME = /[\p{L}_][\p{L}\p{N}_]*/u;

/** What is pressed: a key counts until it is let go, and at least once. */
class Keys {
  #down = []; #last = 0;
  on(event) {
    if (!event) return void (this.#down = []);
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = { ArrowLeft: KEYS.LEFT, ArrowUp: KEYS.UP, ArrowRight: KEYS.RIGHT, ArrowDown: KEYS.DOWN, " ": KEYS.SPACE, Enter: KEYS.ENTER }[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase().charCodeAt(0) : 0);
    if (!code) return;
    event.preventDefault();
    this.#down = this.#down.filter(c => c !== code);
    if (event.type === "keydown") this.#down.push(this.#last = code);
  }
  read() {
    const code = this.#down.at(-1) ?? this.#last;
    this.#last = 0;
    return code;
  }
}

class Session {
  paused = false; state = "running"; stack = [];
  #runner; #options; #path; #program; #machine; #view; #screen = null; #keys = new Keys(); #frame = 0; #last = 0; #time = 0; #owed = 0; #breakpoints = new Set(); #typed = null; #isWaiting = false; #text = "";
  /** Where to pause again: { depth }, with no more than so many subprograms running. */
  #goal = null;
  /** The command here has just been looked at: its breakpoint does not count again. */
  #isFree = true;

  constructor(runner, path, program, options) {
    this.#runner = runner;
    this.#path = path;
    this.#program = program;
    this.#options = options;
    this.#machine = new Machine(program.cells, {
      key: () => this.#keys.read(), random: () => Math.floor(Math.random() * 0x10000), time: () => Math.floor(this.#time) & 0xffff,
      input: () => {
        const value = this.#typed;
        this.#typed = null;
        return value;
      },
      print: n => { this.#text += n + "\n"; }, char: code => { this.#text += String.fromCharCode(code); },
    });
    if (options.isSilent) this.#screen = new Screen();
    else {
      this.#view = runner.view;
      this.#view.onKey = e => { if (this.state === "running" && !this.paused) this.#keys.on(e); };
      this.#view.onPhase = () => this.#phase();
      this.#view.use(this.#machine, program);
    }
    this.setBreakpoints(options.breakpoints ?? {});
    options.onScreen?.(this.#view?.element ?? this.#screen.canvas, { width: 512, height: 512 });
    this.#isFree = false;
    this.#go();
  }

  /** Shows the screen, and what was printed: together, so that a flood of numbers leaves the page alive. */
  #draw() {
    if (this.#text) this.#options.onOutput?.(this.#text, "out");
    this.#text = "";
    this.#view?.draw(this.paused);
    this.#screen?.draw(this.#machine.memory);
  }
  #go() {
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(now => this.#tick(now));
  }
  #tick(now) {
    if (this.state !== "running" || this.paused) return;
    // after a break, for example in another tab, it goes on where it was
    const ms = Math.min(100, Math.max(0, now - this.#last)), speed = this.#view?.speed ?? 1000000, isSlow = speed <= 5;
    this.#last = now;
    this.#time += ms;
    this.#owed = this.#isWaiting ? 0 : Math.min(this.#owed + ms * speed / 1000, speed / 10 + 1);
    // slowly, one can see the three phases
    const price = isSlow ? 1 / 3 : 1, m = this.#machine;
    for (let n = 1; this.#owed >= price; n++) {
      if (m.phase === 0 && !this.#isFree && this.#breakpoints.has(m.counter)) return this.#pause();
      this.#owed -= price;
      if (!this.#run(() => isSlow ? m.advance() : m.step())) break;
      if (m.phase === 0 && this.#goal && m.calls.length <= this.#goal.depth) return this.#pause();
      // other things on the page have to happen, too
      if (this.#text.length > 2000 || n % 5000 === 0 && performance.now() - now > 14) {
        this.#owed = 0;
        break;
      }
    }
    if (this.state !== "running") return;
    this.#draw();
    this.#frame = requestAnimationFrame(t => this.#tick(t));
  }
  /** Does something with the machine. False: it cannot go on now. */
  #run(job) {
    let isDone;
    try { isDone = job(); } catch (e) {
      if (!(e instanceof Fault)) throw e;
      const [title, hint] = say(e, this.#runner.isGerman());
      this.#end("error", { message: title, hint, stack: this.#calls(this.#machine.at) });
      return false;
    }
    if (!isDone) {
      this.#ask();
      return false;
    }
    if (this.#machine.phase === 0) this.#isFree = false;
    if (this.#machine.isOver) this.#end("finished");
    return this.state === "running";
  }

  #ask() {
    if (this.#isWaiting) return;
    this.#isWaiting = true;
    this.#draw();
    const T = views[this.#runner.isGerman() ? "de" : "en"], { askLine, onOutput, isSilent } = this.#options;
    askLine?.(line => {
      if (this.state !== "running") return;
      this.#isWaiting = false;
      const text = (line ?? "").trim(), n = Number(text);
      if (isSilent && !text) this.#typed = 0;
      else {
        onOutput?.(text + "\n", "out");
        if (!text || !Number.isInteger(n) || n < -0x8000 || n > 0xffff) {
          onOutput?.(T.noNumber + "\n", "note");
          return this.#ask();
        }
        this.#typed = n & 0xffff;
      }
    });
  }

  /** The subprograms from the inside to the outside, as the debugger shows them. */
  #calls(address) {
    const { names, lines } = this.#program, nameOf = at => [...names].find(([, n]) => n.address === at)?.[0] ?? String(at), { calls } = this.#machine;
    const lineOf = at => lines[at] ?? lines.at(-1) ?? 1;
    return [address, ...calls.map(c => c.from).reverse()].map((at, i) => ({ name: i < calls.length ? nameOf(calls[calls.length - 1 - i].to) : views[this.#runner.isGerman() ? "de" : "en"].main, file: this.#path, line: lineOf(at) }));
  }
  #look() { this.stack = this.#calls(this.#machine.phase ? this.#machine.at : this.#machine.counter); }
  #pause() {
    cancelAnimationFrame(this.#frame);
    this.paused = true;
    this.#goal = null;
    this.#isFree = true;
    this.#owed = 0;
    this.#keys.on(null);
    this.#look();
    this.#draw();
    this.#options.onPause?.();
  }
  pause() { if (this.state === "running" && !this.paused) this.#pause(); }
  /** `step`: "into" is one command, "over" also what it calls, "out" the rest of the subprogram. */
  resume(step = null) {
    if (!this.paused || this.state !== "running") return;
    const m = this.#machine, depth = m.calls.length;
    this.paused = false;
    this.stack = [];
    this.#options.onResume?.(step);
    this.#goal = step === "out" ? depth ? { depth: depth - 1 } : null : step ? { depth: step === "into" ? Infinity : depth } : null;
    // one command at once, whatever the speed is
    if (step && step !== "out" && !this.#isWaiting && this.#run(() => m.step()) && m.calls.length <= this.#goal.depth) return this.#pause();
    if (this.state === "running") this.#go();
  }
  /** One of the three phases of a command, while it is paused. */
  #phase() {
    if (!this.paused || this.state !== "running") return;
    // input is typed while the program runs
    if (!this.#run(() => this.#machine.advance())) return this.state === "running" ? this.resume("into") : undefined;
    this.#look();
    this.#draw();
    this.#options.onLook?.();
  }

  setBreakpoints(all) {
    const { lines } = this.#program, used = {};
    this.#breakpoints.clear();
    for (const [path, wanted] of Object.entries(all)) {
      if (path !== this.#path) {
        used[path] = [...wanted];
        continue;
      }
      // lines without a cell stand for the next one
      const fitting = [...new Set([...wanted].map(n => lines.find(l => l >= n)).filter(Boolean))];
      for (const line of fitting) this.#breakpoints.add(lines.indexOf(line));
      used[path] = fitting;
    }
    return used;
  }
  /** Registers, and the cells of the program that have a name and hold data. */
  variables() {
    const T = views[this.#runner.isGerman() ? "de" : "en"], m = this.#machine;
    const change = write => text => {
      const n = Number(text);
      if (text.trim() && Number.isInteger(n) && n >= -0x8000 && n <= 0xffff) write(n & 0xffff);
      this.#look();
      this.#draw();
    };
    return [
      { name: T.accumulator, text: String(signed(m.accumulator)), set: change(n => { m.accumulator = n; }) }, { name: T.counter, text: String(m.counter) },
      ...[...this.#program.names].filter(([, n]) => n.isData).map(([name, { address }]) => ({ name, text: String(signed(m.memory[address])), set: change(n => { m.memory[address] = n; }) })),
    ];
  }
  objects() { return { objects: [] }; }
  toggleDebug() { }
  #end(state, error = null) {
    if (this.state !== "running") return;
    this.state = state;
    this.paused = false;
    cancelAnimationFrame(this.#frame);
    this.#draw();
    this.#options.onEnd?.(state, error);
  }
  stop() { this.#end("stopped"); }
  dispose() { this.stop(); }
}

export default class Assembler {
  classes = []; ready = Promise.resolve(); isGerman; view; #contents; #session = null; #loaded = null;

  constructor({ isGerman, contents }) {
    this.isGerman = isGerman;
    this.#contents = contents;
    this.view = new View(isGerman);
  }
  /** Before the first run, the program can be seen in the memory. */
  idle() {
    this.view.draw();
    return this.view.element;
  }
  findTests() { return []; }
  /** The program on the screen; otherwise main.asm. */
  mainOf(files, current) { return current in files ? current : Object.keys(files).find(isMainFile) ?? Object.keys(files)[0] ?? null; }

  async compile(files) {
    const messages = [], isGerman = this.isGerman(), programs = {};
    for (const [path, text] of Object.entries(files)) {
      const { problems } = programs[path] = assemble(text);
      for (const p of problems) {
        const [title, hint] = say(p, isGerman), start = text.lastIndexOf("\n", p.from - 1) + 1;
        messages.push({ file: path, line: p.line, column: p.code === "tooLong" ? 1 : p.from - start + 1, text: title, title, about: hint, error: true, imports: [], fixes: p.insert ? [{ label: fixLabel(p.insert, isGerman), from: p.from, to: p.to, insert: p.insert }] : [] });
      }
    }
    await this.#show(programs, files);
    // every file is a program of its own: a mistake in one does not keep the others from running
    return { ok: !messages.length || Object.values(programs).some(p => !p.problems.length), files, mains: Object.keys(files), tests: [], classes: [], diagram: null, messages, programs };
  }
  /** Puts the program into the memory that is shown while nothing runs; not that of a template, which nobody may see. */
  async #show(programs, files) {
    if (this.#session?.state === "running") return;
    const own = await this.#contents?.(), path = this.mainOf(files, null);
    if (!own || this.#session?.state === "running" || !path || own.get(path) !== files[path] || programs[path].problems.length) return;
    const key = path + "\n" + files[path];
    if (key === this.#loaded) return; // what the last run left behind stays
    this.#loaded = key;
    this.view.use(new Machine(programs[path].cells, {}), programs[path]);
  }

  async run(program, options) {
    const path = options.main, { problems } = program.programs[path];
    if (!problems.length) {
      const session = new Session(this, path, program.programs[path], options);
      if (!options.isSilent) this.#session = session;
      return session;
    }
    const [title, hint] = say(problems[0], this.isGerman()), none = () => { };
    const broken = { paused: false, state: "running", stack: [], stop: none, dispose: none, pause: none, resume: none, setBreakpoints: () => ({}), variables: () => [], objects: () => ({ objects: [] }), toggleDebug: none };
    // when the IDE has the session
    setTimeout(() => {
      broken.state = "error";
      options.onEnd?.("error", { message: title, hint, stack: [{ name: "", file: path, line: problems[0].line }] });
    });
    return broken;
  }
  /** The program that would run, as a file for the Game Boy: { path, bytes }, or { problem: "errors" | "input" }. */
  gameBoy(files, current, name) {
    const path = this.mainOf(files, current), program = path && assemble(files[path]);
    if (!program || program.problems.length) return { problem: "errors" };
    if (needsInput(program)) return { problem: "input" };
    return { path, bytes: gameBoy(program.cells, name, this.isGerman()) };
  }
  explain(error) { return error.hint ?? ""; }

  // ---- help with the code

  async complete(files, file, position) {
    const text = files[file], line = text.slice(text.lastIndexOf("\n", position - 1) + 1, position), T = this.isGerman();
    if (/;/.test(line) || /["']/.test(line)) return null;
    const word = /[\p{L}_][\p{L}\p{N}_]*$/u.exec(line)?.[0] ?? "", before = line.slice(0, line.length - word.length), isFirst = /^\s*(?:[\p{L}_][\p{L}\p{N}_]*\s*:\s*)?$/u.test(before);
    const item = (name, type) => ({ label: name, type, detail: "", about: about(name, T) ?? undefined });
    if (isFirst) return { from: position - word.length, items: word ? NAMES.map(n => item(n, "keyword")) : [] };
    const own = [...assemble(text).names.keys()].map(name => ({ label: name, type: "variable", detail: "" }));
    return { from: position - word.length, items: [...own, ...[...CONSTANTS.keys()].map(n => item(n, "constant"))] };
  }
  /** The word at this place: { name, from }, or null. */
  #wordAt(text, position) {
    const start = text.lastIndexOf("\n", position - 1) + 1, end = (text.indexOf("\n", position) + 1 || text.length + 1) - 1;
    for (const m of text.slice(start, end).matchAll(new RegExp(NAME, "gu"))) {
      const from = start + m.index;
      if (from <= position && position <= from + m[0].length) return { name: m[0], from };
    }
    return null;
  }
  async describe(files, file, position) {
    const text = files[file], word = this.#wordAt(text, position);
    if (!word) return null;
    const program = assemble(text), own = program.uses.some(u => u.from === word.from) && program.names.get(word.name);
    if (own) return { ...word, description: `${word.name}: ${views[this.isGerman() ? "de" : "en"].cell} ${own.address}`, text: text.split("\n")[own.line - 1].trim(), file, line: own.line, column: 1 };
    const known = about(word.name.toUpperCase(), this.isGerman());
    return known && !/;/.test(text.slice(text.lastIndexOf("\n", word.from) + 1, word.from)) ? { ...word, text: known } : null;
  }
  async usages(files, file, position) {
    const text = files[file], word = this.#wordAt(text, position), { uses, names } = assemble(text);
    if (!word || !uses.some(u => u.from === word.from) || !names.has(word.name)) return null;
    return { name: word.name, kind: "variable", places: { [file]: uses.filter(u => u.name === word.name).map(u => u.from) } };
  }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

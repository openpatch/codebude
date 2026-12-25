// EV3 robots for the IDE. `Ev3` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
// The stage shows a simulated robot that runs the same program that a real EV3 would get.
import { say } from "./blocks.js";
import { Brick, canBluetooth, canUsb, fileName } from "./brick.js";
import { compile, everyBlock } from "./compiler.js";
import { Machine } from "./machine.js";
import { readProject } from "./project.js";
import { Robot } from "./robot.js";
import { uf2 } from "./uf2.js";
import { View } from "./view.js";

const isRobot = path => /\.blocks$/i.test(path);

/** Beeps. */
class Sound {
  #context = null; #tone = null;
  play(hz, ms, volume) {
    this.stop();
    if (!hz || !globalThis.AudioContext) return;
    const c = this.#context ??= new AudioContext(), tone = c.createOscillator(), gain = c.createGain();
    tone.type = "square";
    tone.frequency.value = Math.min(12000, Math.max(20, hz));
    gain.gain.value = volume / 1500;
    tone.connect(gain).connect(c.destination);
    tone.start();
    tone.stop(c.currentTime + ms / 1000);
    this.#tone = tone;
  }
  stop() {
    try { this.#tone?.stop(); } catch { }
    this.#tone = null;
  }
}

class Session {
  paused = false; state = "running"; stack = [];
  #ev3; #options; #machine = null; #places = []; #frame = 0; #last = 0; #variables = [];

  constructor(ev3, options) {
    this.#ev3 = ev3;
    this.#options = options;
  }
  show(files, path) {
    const { robot, view, isGerman } = this.#ev3, project = readProject(String(files.get(path) ?? "")), { bytes, places, variables, problems } = compile(project);
    this.#options.onPage?.("");
    if (!bytes) {
      this.#options.onProblem?.({ kind: "err", text: say(problems[0], isGerman()).join(". ") });
      return this.#end("error");
    }
    this.#ev3.use(project);
    this.#places = places;
    this.#variables = variables;
    robot.begin();
    this.#machine = new Machine(bytes, robot);
    this.#options.onScreen?.(view.element, { width: 4, height: 3 });
    view.draw();
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(now => this.#tick(now));
  }
  #tick(now) {
    if (this.state !== "running") return;
    const { robot, view } = this.#ev3;
    // after a break, for example in another tab, it goes on where it was
    const ms = Math.min(60, Math.max(0, now - this.#last));
    this.#last = now;
    try {
      for (let i = 0; i < ms && !this.#machine.isOver; i++) {
        this.#machine.turn();
        robot.step(1);
      }
    } catch (e) {
      console.error(e);
      this.#options.onProblem?.({ kind: "err", text: e.message });
      return this.#end("error");
    }
    view.draw();
    if (this.#machine.isOver) return this.#end("finished");
    this.#frame = requestAnimationFrame(t => this.#tick(t));
  }
  /** The blocks that run at this moment. */
  get active() {
    if (this.state !== "running" || !this.#machine) return [];
    return this.#machine.places.map(ip => this.#places.findLast(p => p.at <= ip)?.id).filter(Boolean);
  }
  variables() { return this.#machine ? this.#variables.map(v => ({ name: v.name, value: this.#machine.number(v.at) })) : []; }
  refresh() { }
  async picture(width) { return this.#ev3.view.picture(width); }
  #end(state) {
    if (this.state !== "running") return;
    this.state = state;
    cancelAnimationFrame(this.#frame);
    this.#ev3.robot.end();
    this.#ev3.view.draw();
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

export default class Ev3 {
  classes = []; ready = Promise.resolve(); schema = {}; session = null;
  robot; view; brick; isGerman; #used = ""; #sound = new Sound();

  constructor({ isGerman }) {
    this.isGerman = isGerman;
    this.robot = new Robot(readProject(""), (hz, ms, volume) => hz === null ? this.#sound.stop() : this.#sound.play(hz, ms, volume));
    this.view = new View(this.robot, isGerman);
    this.brick = new Brick(() => this.onBrick?.());
  }
  /** What the stage shows before the first run. */
  idle() {
    this.view.draw();
    return this.view.element;
  }
  /** The robot is built like this, and in this world. */
  use(project) {
    const isElsewhere = project.world !== this.#used;
    this.robot.project = project;
    if (isElsewhere) this.robot.place(this.#used = project.world);
    this.view.draw();
  }
  findTests() { return []; }
  usesStage() { return true; }
  mainOf(files, current) { return isRobot(current ?? "") && current in files ? current : Object.keys(files).find(p => /(^|\/)main\.blocks$/i.test(p)) ?? Object.keys(files)[0] ?? null; }

  async compile(files) {
    const messages = [], T = this.isGerman();
    let shown = null;
    for (const [path, text] of Object.entries(files)) {
      const add = (problem, line) => {
        const [title, about] = say(problem, T);
        messages.push({ file: path, line, column: 1, text: title, title, about, error: true, imports: [], fixes: [] });
      };
      let project;
      try { project = readProject(text); } catch {
        add({ words: "broken", about: [] }, 1);
        continue;
      }
      shown ??= project;
      const order = [...listOf(project)].map(b => b.id);
      for (const p of compile(project).problems) add(p, order.indexOf(p.id) + 1 || 1);
    }
    if (shown && this.session?.state !== "running") this.use(shown);
    // a wrong port does not keep the robot from running
    return { ok: true, files, mains: Object.keys(files), tests: [], classes: [], diagram: null, messages };
  }
  open(options) { return this.session = new Session(this, options); }

  // ---- for the connections above the blocks

  /** What the ports measure: from the real robot if there is one, or from the simulated one. */
  get live() { return this.brick.isConnected ? { values: this.brick.values, devices: this.brick.devices, modes: this.brick.modes } : { values: this.robot.values(), devices: null, modes: Object.fromEntries(["1", "2", "3", "4"].map(p => [p, this.robot.mode(p)])) }; }
  get can() { return { usb: canUsb(), bluetooth: canBluetooth() }; }
  /** A program as files: `rbf` for the EV3's own format, `uf2` to put on it as on a USB drive. */
  program(project, name) {
    const { bytes, problems } = compile(project);
    if (!bytes) return { problem: say(problems[0], this.isGerman()) };
    const short = fileName(name);
    return { name: short, rbf: bytes, uf2: uf2(`Projects/${short}.rbf`, bytes) };
  }

  explain() { return ""; }
  async complete() { return null; }
  async describe() { return null; }
  async usages() { return null; }
  async blocks() { return []; }
  async reference() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
}

/** All blocks of a project in the order in which problems count them. */
export function* listOf(project) { for (const top of project.blocks.blocks?.blocks ?? []) yield* everyBlock(top); }

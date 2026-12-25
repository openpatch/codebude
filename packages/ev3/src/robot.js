// A simulated EV3 robot with two driven wheels, its sensors, and the world around it.
import { Motors } from "./motors.js";
import { DEVICES, MOTORS, SENSORS } from "./project.js";
import { PAINT, WORLDS } from "./worlds.js";

const RAD = Math.PI / 180;
/** From the point between the wheels: how far the body reaches to the front, to the back and to the sides. */
export const BODY = { front: 11, back: 9, side: 8 };
const EYES = { front: [BODY.front, 0, 0], left: [2, -BODY.side, -90], right: [2, BODY.side, 90], back: [-BODY.back, 0, 180] };
const SPOTS = { left: [BODY.front - 1, -2.6], middle: [BODY.front - 1, 0], right: [BODY.front - 1, 2.6] };
/** Milliseconds a sensor needs to measure something else. */
const CHANGE = 60;

/** The display: 178 x 128 points. What is drawn is seen after `update`. */
class Display {
  lines = []; shown = [];
  text(colour, x, y, text) { this.lines.push({ x, y, text, colour }); }
  fill(colour, x, y, w, h) { if (!colour) this.lines = this.lines.filter(l => l.y + 4 < y || l.y + 4 > y + h || l.x + 4 < x || l.x > x + w); }
  update() { this.shown = [...this.lines]; }
  clear() { this.lines = this.shown = []; }
}

export class Robot {
  now = 0; display = new Display(); led = 1; pressed = new Set(); hasFallen = false; isStuck = false; trail = [];
  motors = new Motors(() => MOTORS.map(m => this.project.ports[m]?.type));
  #modes = new Map(); #tone = null; #wheels = [0, 0]; #turned = 0;

  /** `onTone(hz, ms)`: null when it stops. */
  constructor(project, onTone = () => { }) {
    this.onTone = onTone;
    this.project = project;
    this.place(project.world);
  }
  /** Into another world, or back to the beginning of this one. */
  place(name = this.worldName) {
    this.worldName = WORLDS[name] ? name : "table";
    this.world = WORLDS[this.worldName];
    this.boxes = this.world.boxes.map(b => [...b]);
    this.home();
  }
  /** Back to where it starts. */
  home() {
    [this.x, this.y, this.angle] = this.world.start;
    this.#turned = 0;
    this.trail = [[this.x, this.y]];
    this.hasFallen = this.isStuck = false;
    this.#wheels = this.#angles();
  }
  move(x, y, angle = this.angle) {
    Object.assign(this, { x, y, angle, hasFallen: false });
    this.trail = [[x, y]];
  }
  /** Before a program starts. */
  begin() {
    this.now = 0;
    this.#modes.clear();
    this.#tone = null;
    this.motors.release();
    this.display.clear();
    this.led = 4;
    this.trail = [[this.x, this.y]];
  }
  end() {
    this.motors.release();
    this.silence();
    this.led = 1;
  }

  // ---- for the machine

  light(n) { this.led = n; }
  isPressed(button) { return this.pressed.has(button); }
  tone(volume, hz, ms) {
    this.#tone = this.now + ms;
    this.onTone(hz, ms, volume);
  }
  silence() {
    if (this.#tone !== null) this.onTone(null);
    this.#tone = null;
  }
  get isSounding() { return this.#tone !== null && this.now < this.#tone; }
  /** The value of a sensor as the firmware gives it: NaN without a sensor, undefined while it changes its mode. */
  measure(port, mode) {
    const type = this.project.ports[SENSORS[port]]?.type;
    if (!type) return NaN;
    const have = this.#modes.get(port) ?? { mode: 0, since: -CHANGE };
    this.#modes.set(port, have);
    if (mode >= 0 && have.mode !== mode) Object.assign(have, { mode, since: this.now });
    if (this.now - have.since < CHANGE) return undefined;
    return this.#value(SENSORS[port], have.mode);
  }
  /** What the connections show: { "1": 0, "A": 360 … }. */
  values() {
    const all = {};
    for (const p of SENSORS) if (this.project.ports[p]) all[p] = this.#value(p, this.#modes.get(SENSORS.indexOf(p))?.mode ?? 0);
    MOTORS.forEach((m, i) => { if (this.project.ports[m]) all[m] = Math.round(this.motors.count(i)); });
    return all;
  }
  /** The mode a sensor is in. */
  mode(port) { return this.#modes.get(SENSORS.indexOf(port))?.mode ?? 0; }

  // ---- sensors

  /** Where a sensor sits: { x, y, angle } in the world. */
  spot(port) {
    const d = this.project.ports[port], same = SENSORS.filter(p => this.project.ports[p]?.type === d.type), i = same.indexOf(port);
    // without a place: next to each other
    const [forward, side, turn = 0] = d.type === "color" ? SPOTS[d.place ?? (same.length === 1 ? "middle" : ["left", "right", "middle", "middle"][i])] : EYES[d.place ?? ["front", "right", "left", "back"][i]] ?? EYES.front;
    return { ...this.#toWorld(forward, side), angle: this.angle + turn, forward, side, turn };
  }
  #toWorld(forward, side) {
    const c = Math.cos(this.angle * RAD), s = Math.sin(this.angle * RAD);
    return { x: this.x + forward * c - side * s, y: this.y + forward * s + side * c };
  }
  /** The colour of the ground. */
  ground(x, y) {
    const { size: [w, h], floor, edge } = this.world;
    if (x < 0 || y < 0 || x > w || y > h) return edge ? "none" : "brown";
    for (const f of floor.toReversed()) if (f.rect ? x >= f.rect[0] && y >= f.rect[1] && x <= f.rect[0] + f.rect[2] && y <= f.rect[1] + f.rect[3] : isNear(f.line, x, y, f.width / 2)) return f.colour;
    return "white";
  }
  #value(port, mode) {
    const { type } = this.project.ports[port];
    if (type === "gyro") return Math.round(this.#turned);
    const at = this.spot(port);
    if (type === "color") {
      if (mode === 1) return 12;
      if (mode === 2) return PAINT[this.ground(at.x, at.y)][0];
      // the sensor sees a small round spot
      let sum = 0;
      for (let i = 0; i < 12; i++) sum += PAINT[this.ground(at.x + 0.45 * Math.cos(i * 30 * RAD) * (i % 2 ? 1 : 0.5), at.y + 0.45 * Math.sin(i * 30 * RAD) * (i % 2 ? 1 : 0.5))][1];
      return Math.round(sum / 12);
    }
    if (type === "touch") return this.#distance(at, [0, -20, 20]) < 0.8 || this.isStuck && (at.turn === 0) === (this.stuckForward ?? true) ? 1 : 0;
    const cm = this.#distance(at, type === "ultrasonic" ? [-12, -6, 0, 6, 12] : [-6, 0, 6]);
    if (type === "infrared") return Math.min(100, Math.round(cm / 0.7));
    return cm > 250 ? 255 : Math.max(3, Math.round(cm * 10) / 10);
  }
  /** All that is in the way, as rectangles [x, y, w, h]. */
  #solids() {
    const { size: [w, h], edge, walls } = this.world;
    return [...walls, ...this.boxes.map(([x, y, bw, bh]) => [x - bw / 2, y - bh / 2, bw, bh]), ...edge ? [] : [[-10, -10, w + 20, 10], [-10, h, w + 20, 10], [-10, 0, 10, h], [w, 0, 10, h]]];
  }
  /** To the nearest thing in the directions around where the sensor looks. */
  #distance({ x, y, angle }, spread) {
    const solids = this.#solids();
    let best = Infinity;
    for (const extra of spread) {
      const dx = Math.cos((angle + extra) * RAD), dy = Math.sin((angle + extra) * RAD);
      for (const [rx, ry, rw, rh] of solids) {
        let near = 0, far = Infinity;
        for (const [o, d, low, high] of [[x, dx, rx, rx + rw], [y, dy, ry, ry + rh]]) {
          if (Math.abs(d) < 1e-9) {
            if (o < low || o > high) far = -1;
            continue;
          }
          const a = (low - o) / d, b = (high - o) / d;
          near = Math.max(near, Math.min(a, b));
          far = Math.min(far, Math.max(a, b));
        }
        if (far >= near) best = Math.min(best, near);
      }
    }
    return best;
  }

  // ---- movement

  #angles() { return this.project.drive.map(m => this.motors.angle(MOTORS.indexOf(m))); }
  #hits(x, y, angle) {
    const c = Math.cos(angle * RAD), s = Math.sin(angle * RAD), { front, back, side } = BODY, corners = [[front, -side], [front, side], [-back, side], [-back, -side]].map(([f, a]) => [x + f * c - a * s, y + f * s + a * c]);
    return this.#solids().some(([rx, ry, rw, rh]) => {
      const other = [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]];
      // apart if there is an axis on which they do not overlap
      return ![[1, 0], [0, 1], [c, s], [-s, c]].some(([ax, ay]) => {
        const a = corners.map(p => p[0] * ax + p[1] * ay), b = other.map(p => p[0] * ax + p[1] * ay);
        return Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6;
      });
    });
  }
  /** `ms` go by. */
  step(ms) {
    this.now += ms;
    this.motors.step(ms / 1000);
    const angles = this.#angles(), { wheel, track, ports, drive } = this.project, turned = angles.map((a, i) => (a - this.#wheels[i]) * (ports[drive[i]] ? 1 : 0) * RAD * wheel / 2);
    this.#wheels = angles;
    if (this.hasFallen || !turned[0] && !turned[1]) return;
    const way = (turned[0] + turned[1]) / 2, turn = (turned[0] - turned[1]) / track / RAD, middle = (this.angle + turn / 2) * RAD;
    const x = this.x + way * Math.cos(middle), y = this.y + way * Math.sin(middle), angle = this.angle + turn;
    // a robot that was put into something may still drive out of it
    this.isStuck = this.#hits(x, y, angle) && !this.#hits(this.x, this.y, this.angle);
    if (this.isStuck) return void (this.stuckForward = way >= 0);
    Object.assign(this, { x, y, angle });
    this.#turned += turn;
    const [lx, ly] = this.trail.at(-1);
    if (Math.hypot(x - lx, y - ly) > 0.8) this.trail.push([x, y]);
    if (this.trail.length > 4000) this.trail.shift();
    const [w, h] = this.world.size;
    if (this.world.edge && (x < 0 || y < 0 || x > w || y > h)) this.hasFallen = true;
  }
}

/** Whether a point is close to a line of points. */
function isNear(points, x, y, r) {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], dx = points[i][0] - ax, dy = points[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= r) return true;
  }
  return false;
}
/** For the ports: what is measured, and in which unit. */
export const unitOf = (type, mode) => ({ color: ["%", "%", "color"][mode], ultrasonic: "cm", gyro: "°", touch: "touch", infrared: "%", large: "°", medium: "°" })[type] ?? "";
export { DEVICES };

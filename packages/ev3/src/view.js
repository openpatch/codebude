// What the simulation shows: the robot from above in its world, and the front of the EV3 with display and buttons.
import { symbolPath } from "./blocks.js";
import { MOTORS, SENSORS } from "./project.js";
import { BODY } from "./robot.js";
import { PAINT } from "./worlds.js";

const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};
const LEDS = ["#5c6664", "#35c759", "#ff3b30", "#ff9500", "#35c759", "#ff3b30", "#ff9500"];
const TEXT = {
  en: { home: "Back to the start", trail: "Trace", fallen: "The robot has fallen off the table. Drag it back, or press \"Back to the start\".", hint: "Drag the robot or the box. Turn the robot at its round handle, or with the mouse wheel.", world: "The robot in its world", display: "Display of the EV3", buttons: { up: "Up", left: "Left", center: "Centre", right: "Right", down: "Down" } },
  de: { home: "Zurück zum Start", trail: "Spur", fallen: "Der Roboter ist vom Tisch gefallen. Ziehe ihn zurück oder drücke „Zurück zum Start“.", hint: "Ziehe den Roboter oder die Kiste. Drehe den Roboter an seinem runden Griff oder mit dem Mausrad.", world: "Der Roboter in seiner Welt", display: "Anzeige des EV3", buttons: { up: "Oben", left: "Links", center: "Mitte", right: "Rechts", down: "Unten" } },
};
const NUMBERS = { up: 1, center: 2, down: 3, right: 4, left: 5 };

export const viewStyle = `
.ev3-view { flex: 1; min-height: 0; width: 100%; height: 100%; align-self: stretch; box-sizing: border-box; display: flex; flex-direction: column; background: var(--canvas, var(--panel, #e9edec)); color: var(--text, #222); font: 14px/1.45 var(--font, system-ui, sans-serif); outline: none; }
.ev3-view .top { flex: none; display: flex; align-items: center; gap: 6px 14px; flex-wrap: wrap; padding: 6px 10px; background: var(--panel, #f5f5f5); border-bottom: 1px solid var(--line, #ddd); }
.ev3-view .top button { all: unset; cursor: pointer; padding: 3px 11px; border: 1px solid var(--line, #ddd); border-radius: 6px; background: var(--background, #fff); }
.ev3-view .top button:hover { background: var(--hover, #eee); }
.ev3-view button:focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: 1px; }
.ev3-view .top label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
.ev3-view .top input { margin: 0; width: auto; accent-color: var(--accent, #007864); }
.ev3-view .place { position: relative; flex: 1; min-height: 160px; overflow: hidden; }
.ev3-view .place canvas { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; max-width: none; display: block; outline: none; touch-action: none; }
.ev3-view .place canvas:not(:focus-visible) { outline: none !important; }
.ev3-view .fallen { position: absolute; inset: auto 12px 12px; margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--error, #b91c1c); color: #fff; text-align: center; }
.ev3-view .fallen[hidden] { display: none; }
.ev3-view .front { flex: none; display: flex; align-items: center; justify-content: center; gap: 18px; padding: 10px; background: var(--panel, #f5f5f5); border-top: 1px solid var(--line, #ddd); }
.ev3-view .front .display { width: 178px; height: 128px; box-sizing: content-box; margin: 0 !important; outline: none !important; border: 7px solid #30383a; border-radius: 8px; background: #c9d3c4; image-rendering: pixelated; }
.ev3-view .keys { display: grid; grid-template: repeat(3, 34px) / repeat(3, 34px); gap: 4px; padding: 8px; border-radius: 22px; border: 4px solid var(--led); background: #b9c1c1; transition: border-color .1s; }
.ev3-view .keys button { all: unset; cursor: pointer; border-radius: 9px; background: #566164; touch-action: none; -webkit-user-select: none; user-select: none; }
.ev3-view .keys button:is(:active, .down) { background: #23292b; }
.ev3-view .keys .up { grid-area: 1 / 2; } .ev3-view .keys .left { grid-area: 2 / 1; } .ev3-view .keys .center { grid-area: 2 / 2; background: #333b3d; } .ev3-view .keys .right { grid-area: 2 / 3; } .ev3-view .keys .down-key { grid-area: 3 / 2; }
`;

export class View {
  element; showTrail = true;
  #robot; #place; #canvas; #lcd; #keys; #fallen; #isGerman; #home; #trailLabel; #scale = 1; #x = 0; #y = 0; #drag = null; #frame = 0; #seen = "";

  constructor(robot, isGerman) {
    this.#robot = robot;
    this.#isGerman = isGerman;
    this.#canvas = make("canvas", { tabIndex: 0 });
    this.#lcd = make("canvas", { className: "display", width: 356, height: 256 });
    this.#fallen = make("p", { className: "fallen", role: "status", hidden: true });
    this.#keys = Object.keys(NUMBERS).map(name => {
      const b = make("button", { type: "button", className: name === "down" ? "down-key" : name });
      const press = on => e => {
        if (on && e.type === "pointerdown") b.setPointerCapture?.(e.pointerId);
        this.#robot.pressed[on ? "add" : "delete"](NUMBERS[name]);
        b.classList.toggle("down", on);
      };
      b.onpointerdown = press(true);
      b.onpointerup = b.onpointercancel = b.onblur = press(false);
      b.onkeydown = e => { if (e.key === " " || e.key === "Enter" && !e.ctrlKey) press(true)(e); };
      b.onkeyup = press(false);
      return b;
    });
    this.#home = make("button", { type: "button", onclick: () => {
      this.#robot.place();
      this.draw();
    } });
    const trail = make("input", { type: "checkbox", checked: true, onchange: () => {
      this.showTrail = trail.checked;
      this.draw();
    } });
    this.#trailLabel = make("span");
    this.#place = make("div", { className: "place" }, this.#canvas, this.#fallen);
    this.element = make("div", { className: "ev3-view" }, make("style", { textContent: viewStyle }), make("div", { className: "top" }, this.#home, make("label", {}, trail, this.#trailLabel)), this.#place,
      make("div", { className: "front" }, this.#lcd, make("div", { className: "keys" }, ...this.#keys)));
    // who focuses the stage means the place where the robot is
    this.element.focus = () => this.#canvas.focus({ preventScroll: true });
    new ResizeObserver(() => this.#draw()).observe(this.#place);
    this.#listen();
  }

  // ---- by hand

  #listen() {
    const c = this.#canvas, point = e => {
      const box = c.getBoundingClientRect();
      return [(e.clientX - box.left - this.#x) / this.#scale, (e.clientY - box.top - this.#y) / this.#scale];
    };
    const what = ([x, y]) => {
      const r = this.#robot, a = r.angle * Math.PI / 180, [hx, hy] = this.#handle();
      if (Math.hypot(x - hx, y - hy) < 3) return "turn";
      const forward = (x - r.x) * Math.cos(a) + (y - r.y) * Math.sin(a), side = (y - r.y) * Math.cos(a) - (x - r.x) * Math.sin(a);
      if (forward < BODY.front && forward > -BODY.back && Math.abs(side) < BODY.side) return "robot";
      const box = r.boxes.find(([bx, by, w, h]) => Math.abs(x - bx) < w / 2 && Math.abs(y - by) < h / 2);
      return box ?? null;
    };
    c.onpointerdown = e => {
      const p = point(e), thing = what(p);
      if (!thing) return;
      c.setPointerCapture?.(e.pointerId);
      this.#drag = { thing, p, x: this.#robot.x, y: this.#robot.y, box: Array.isArray(thing) ? [...thing] : null };
    };
    c.onpointermove = e => {
      const p = point(e), r = this.#robot;
      if (!this.#drag) {
        const over = what(p);
        c.style.cursor = over ? over === "turn" ? "ew-resize" : "grab" : "";
        return;
      }
      const { thing, p: from, x, y, box } = this.#drag, dx = p[0] - from[0], dy = p[1] - from[1], [w, h] = r.world.size, within = (v, size) => Math.max(0, Math.min(size, v));
      if (thing === "turn") r.move(r.x, r.y, Math.round(Math.atan2(p[1] - r.y, p[0] - r.x) * 180 / Math.PI));
      else if (thing === "robot") r.move(within(x + dx, w), within(y + dy, h));
      else [thing[0], thing[1]] = [within(box[0] + dx, w), within(box[1] + dy, h)];
      this.draw();
    };
    c.onpointerup = c.onpointercancel = () => { this.#drag = null; };
    c.addEventListener("wheel", e => {
      if (e.ctrlKey || what(point(e)) !== "robot") return;
      e.preventDefault();
      const r = this.#robot;
      r.move(r.x, r.y, r.angle + Math.sign(e.deltaY) * 15);
      this.draw();
    }, { passive: false });
    c.onkeydown = e => {
      const r = this.#robot, step = e.shiftKey ? 1 : 4, by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!by && !["+", "-"].includes(e.key) || e.ctrlKey) return;
      e.preventDefault();
      if (by) r.move(Math.max(0, Math.min(r.world.size[0], r.x + by[0])), Math.max(0, Math.min(r.world.size[1], r.y + by[1])));
      else r.move(r.x, r.y, r.angle + (e.key === "+" ? 15 : -15));
      this.draw();
    };
  }
  #handle() {
    const { x, y, angle } = this.#robot, a = angle * Math.PI / 180, r = BODY.front + 6;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  }

  // ---- drawing

  /** Soon: many changes are drawn once. */
  draw() { this.#frame ||= requestAnimationFrame(() => this.#draw()); }
  #draw() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    const T = TEXT[this.#isGerman() ? "de" : "en"], r = this.#robot, box = this.#place.getBoundingClientRect(), ratio = Math.min(3, globalThis.devicePixelRatio || 1);
    if (this.#seen !== T.home) {
      this.#seen = T.home;
      this.#home.textContent = T.home;
      this.#trailLabel.textContent = T.trail;
      this.#canvas.ariaLabel = T.world;
      this.#canvas.title = T.hint;
      this.#lcd.ariaLabel = T.display;
      this.#fallen.textContent = T.fallen;
      Object.keys(NUMBERS).forEach((n, i) => { this.#keys[i].ariaLabel = this.#keys[i].title = T.buttons[n]; });
    }
    this.#fallen.hidden = !r.hasFallen;
    this.element.style.setProperty("--led", r.led > 3 && Math.floor(r.now / 250) % 2 ? LEDS[0] : LEDS[r.led]);
    this.#drawDisplay();
    if (!box.width || !box.height) return;
    const w = Math.round(box.width * ratio), h = Math.round(box.height * ratio), c = this.#canvas;
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    const [ww, wh] = r.world.size, edge = 5;
    this.#scale = Math.min(box.width / (ww + 2 * edge), box.height / (wh + 2 * edge));
    this.#x = (box.width - ww * this.#scale) / 2;
    this.#y = (box.height - wh * this.#scale) / 2;
    const g = c.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(ratio * this.#scale, 0, 0, ratio * this.#scale, ratio * this.#x, ratio * this.#y);
    this.paint(g);
  }
  /** The world in centimetres. */
  paint(g) {
    const r = this.#robot, { size: [w, h], floor, walls, edge } = r.world;
    g.fillStyle = edge ? "#7a5230" : "#6b7476";
    g.beginPath();
    g.roundRect(-2.5, -2.5, w + 5, h + 5, 2.5);
    g.fill();
    g.fillStyle = PAINT.white[2];
    g.fillRect(0, 0, w, h);
    for (const f of floor) {
      g.fillStyle = g.strokeStyle = PAINT[f.colour][2];
      if (f.rect) g.fillRect(...f.rect);
      else {
        g.lineWidth = f.width;
        g.lineJoin = "round";
        g.beginPath();
        f.line.forEach(p => g.lineTo(...p));
        g.closePath();
        g.stroke();
      }
    }
    if (this.showTrail && r.trail.length > 1) {
      g.strokeStyle = "rgb(0 120 100 / .55)";
      g.lineWidth = 0.7;
      g.lineJoin = "round";
      g.beginPath();
      r.trail.forEach(p => g.lineTo(...p));
      g.lineTo(r.x, r.y);
      g.stroke();
    }
    g.fillStyle = "#6b7476";
    for (const wall of walls) g.fillRect(...wall);
    for (const [x, y, bw, bh] of r.boxes) {
      g.fillStyle = "#c48a4a";
      g.strokeStyle = "#8a5a2b";
      g.lineWidth = 0.6;
      g.fillRect(x - bw / 2, y - bh / 2, bw, bh);
      g.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
      g.beginPath();
      g.moveTo(x, y - bh / 2);
      g.lineTo(x, y + bh / 2);
      g.stroke();
    }
    this.#paintRobot(g);
  }
  #paintRobot(g) {
    const r = this.#robot, { ports, drive, wheel, track } = r.project;
    g.save();
    g.translate(r.x, r.y);
    g.rotate(r.angle * Math.PI / 180);
    if (r.hasFallen) g.globalAlpha = 0.45;
    // what the distance sensors look at
    for (const p of SENSORS) if (["ultrasonic", "infrared"].includes(ports[p]?.type)) {
      const s = r.spot(p), far = Math.min(60, r.values()[p] * (ports[p].type === "infrared" ? 0.7 : 1)), a = s.turn * Math.PI / 180;
      g.fillStyle = "rgb(31 154 196 / .16)";
      g.beginPath();
      g.moveTo(s.forward, s.side);
      g.arc(s.forward, s.side, far, a - 0.21, a + 0.21);
      g.fill();
    }
    g.strokeStyle = "rgb(60 70 72 / .5)";
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(BODY.front, 0);
    g.lineTo(BODY.front + 4.4, 0);
    g.stroke();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(BODY.front + 6, 0, 1.6, 0, 7);
    g.fill();
    g.stroke();
    // wheels: the left one is above when the robot looks to the right
    drive.forEach((m, i) => {
      const y = (i ? 1 : -1) * Math.min(track / 2, BODY.side + 2), turn = r.motors.angle(MOTORS.indexOf(m)) * Math.PI / 180;
      g.fillStyle = "#23292b";
      g.beginPath();
      g.roundRect(-wheel / 2, y - 1.2, wheel, 2.4, 0.7);
      g.fill();
      g.strokeStyle = "#7f8b8e";
      g.lineWidth = 0.35;
      for (let k = 0; k < 4; k++) {
        const a = turn + k * Math.PI / 4, x = wheel / 2 * Math.cos(a);
        if (Math.sin(a) < 0) continue;
        g.beginPath();
        g.moveTo(x, y - 1.1);
        g.lineTo(x, y + 1.1);
        g.stroke();
      }
    });
    g.fillStyle = "#eef1f1";
    g.strokeStyle = "#8b9799";
    g.lineWidth = 0.5;
    g.beginPath();
    g.roundRect(-BODY.back, -5.4, BODY.back + BODY.front - 3, 10.8, 1.4);
    g.fill();
    g.stroke();
    g.fillStyle = "#59666a";
    g.beginPath();
    g.roundRect(-1, -3.6, 6, 7.2, 0.5);
    g.fill();
    g.fillStyle = LEDS[r.led > 3 && Math.floor(r.now / 250) % 2 ? 0 : r.led];
    g.beginPath();
    g.roundRect(-5.5, -2, 3.5, 4, 1);
    g.fill();
    for (const p of SENSORS) {
      const type = ports[p]?.type;
      if (!type || type === "gyro") continue;
      const s = r.spot(p);
      g.save();
      g.translate(s.forward, s.side);
      g.rotate(s.turn * Math.PI / 180);
      if (type === "color") {
        g.fillStyle = "#23292b";
        g.beginPath();
        g.arc(0, 0, 1.25, 0, 7);
        g.fill();
        g.fillStyle = ["#ff5a4d", "#7f8b8e", "#ffffff"][r.mode(p)];
        g.beginPath();
        g.arc(0, 0, 0.6, 0, 7);
        g.fill();
      } else if (type === "touch") {
        g.fillStyle = "#d8382e";
        g.fillRect(-1.6, -1.5, 1.8, 3);
      } else {
        g.fillStyle = "#3c4648";
        g.beginPath();
        g.roundRect(-2.4, -3.2, 2.4, 6.4, 0.5);
        g.fill();
        g.fillStyle = "#d8382e";
        for (const y of [-1.6, 1.6]) {
          g.beginPath();
          g.arc(-0.9, y, 1, 0, 7);
          g.fill();
        }
      }
      g.restore();
    }
    g.restore();
  }
  #drawDisplay() {
    const g = this.#lcd.getContext("2d");
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.fillStyle = "#c9d3c4";
    g.fillRect(0, 0, 178, 128);
    g.fillStyle = "#1c2422";
    g.font = "bold 12px ui-monospace, Consolas, monospace";
    g.textBaseline = "top";
    // the font of the EV3: every letter is 8 points wide
    for (const { x, y, text } of this.#robot.display.shown) [...text].forEach((c, i) => g.fillText(c, x + i * 8, y - 1));
  }
  /** As the address of a small picture. */
  picture(width) {
    const c = make("canvas"), [w, h] = this.#robot.world.size, height = Math.round(width * 3 / 4), scale = Math.min(width / (w + 8), height / (h + 8)), g = c.getContext("2d");
    Object.assign(c, { width, height });
    g.fillStyle = "#dfe6e4";
    g.fillRect(0, 0, width, height);
    g.setTransform(scale, 0, 0, scale, (width - w * scale) / 2, (height - h * scale) / 2);
    this.paint(g);
    return c.toDataURL("image/jpeg", 0.85);
  }
}
export { symbolPath };

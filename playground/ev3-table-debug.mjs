// Debug: run the ev3-table example headlessly and trace what happens.
import fs from "node:fs";
import { compile } from "../packages/ev3/src/compiler.js";
import { Machine } from "../packages/ev3/src/machine.js";
import { readProject } from "../packages/ev3/src/project.js";
import { Robot } from "../packages/ev3/src/robot.js";

const example = id => fs.readFileSync(new URL(`../packages/ide/app/examples/${id}/main.blocks`, import.meta.url), "utf8");

function simulate(text, seconds, each = () => { }, trace = false) {
  const project = readProject(text), { bytes, problems } = compile(project);
  if (problems.length) console.log("PROBLEMS:", problems.map(p => p.words));
  const robot = new Robot(project);
  robot.place(project.world);
  robot.begin();
  const machine = new Machine(bytes, robot);
  let ms = 0;
  let lastLog = -1;
  for (; ms < seconds * 1000 && !machine.isOver; ms++) {
    machine.turn();
    robot.step(1);
    each(robot, ms / 1000);
    if (trace && Math.floor(ms / 500) !== lastLog) {
      lastLog = Math.floor(ms / 500);
      const v = robot.values();
      console.log(`t=${(ms / 1000).toFixed(1)}s x=${robot.x.toFixed(2)} y=${robot.y.toFixed(2)} a=${robot.angle.toFixed(1)} fallen=${robot.hasFallen} stuck=${robot.isStuck} ultra4=${v["4"]} refl2=${v["2"]} refl3=${v["3"]} boxes=${robot.boxes.length}`);
    }
  }
  robot.end();
  return { robot, isOver: machine.isOver, seconds: ms / 1000 };
}

console.log("=== A: box is NEVER dragged away (user does nothing) ===");
const a = simulate(example("ev3-table"), 30, () => { }, true);
console.log(`--> ended: ${a.isOver} after ${a.seconds}s, x=${a.robot.x.toFixed(1)}, fallen=${a.robot.hasFallen}`);

console.log("\n=== B: box dragged away at t=5s (as the test does) ===");
let before = null;
const b = simulate(example("ev3-table"), 60, (robot, s) => {
  if (robot.boxes.length && s > 5) { before = robot.x; robot.boxes.length = 0; }
}, true);
console.log(`--> ended: ${b.isOver} after ${b.seconds}s, x=${b.robot.x.toFixed(1)}, y=${b.robot.y.toFixed(1)}, angle=${b.robot.angle.toFixed(1)}, fallen=${b.robot.hasFallen}, before=${before}`);

console.log("\n=== C: box dragged away at t=8s (user is slow, robot already driving again) ===");
const c = simulate(example("ev3-table"), 60, (robot, s) => {
  if (robot.boxes.length && s > 8) robot.boxes.length = 0;
}, true);
console.log(`--> ended: ${c.isOver} after ${c.seconds}s, x=${c.robot.x.toFixed(1)}, fallen=${c.robot.hasFallen}`);

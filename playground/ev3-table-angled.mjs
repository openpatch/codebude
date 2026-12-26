// Debug: ev3-table with the robot placed at an angle, box removed in time.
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
  let ms = 0, lastLog = -1;
  for (; ms < seconds * 1000 && !machine.isOver; ms++) {
    machine.turn();
    robot.step(1);
    each(robot, ms / 1000);
    if (trace && Math.floor(ms / 250) !== lastLog) {
      lastLog = Math.floor(ms / 250);
      const v = robot.values();
      console.log(`t=${(ms / 1000).toFixed(2)}s x=${robot.x.toFixed(2)} y=${robot.y.toFixed(2)} a=${robot.angle.toFixed(1)} fallen=${robot.hasFallen} stuck=${robot.isStuck} refl2=${v["2"]} refl3=${v["3"]} boxes=${robot.boxes.length}`);
    }
  }
  robot.end();
  return { robot, isOver: machine.isOver, seconds: ms / 1000 };
}

for (const deg of [10, -10, 20, -20, 35, -35]) {
  console.log(`\n=== robot turned ${deg}° at the start, box dragged away at t=5s ===`);
  const r = simulate(example("ev3-table"), 60, (robot, s) => {
    if (robot.boxes.length && s > 5) robot.boxes.length = 0;
  }, false);
  // turn the robot before the run: redo with angle set
  const project = readProject(example("ev3-table"));
  const robot = new Robot(project);
  robot.place(project.world);
  robot.begin();
  robot.move(robot.x, robot.y, deg); // user turns the robot with the mouse wheel
  const { bytes } = compile(project);
  const machine = new Machine(bytes, robot);
  let ms = 0;
  const trace = [];
  for (; ms < 60000 && !machine.isOver; ms++) {
    machine.turn();
    robot.step(1);
    if (robot.boxes.length && ms / 1000 > 5) robot.boxes.length = 0;
    if (ms % 250 === 0) {
      const v = robot.values();
      trace.push(`t=${(ms / 1000).toFixed(2)} x=${robot.x.toFixed(1)} y=${robot.y.toFixed(1)} a=${robot.angle.toFixed(1)} fallen=${robot.hasFallen} refl2=${v["2"]} refl3=${v["3"]}`);
    }
  }
  robot.end();
  console.log(trace.slice(-14).join("\n"));
  console.log(`--> ended: ${machine.isOver} after ${(ms / 1000).toFixed(1)}s, x=${robot.x.toFixed(1)}, y=${robot.y.toFixed(1)}, angle=${robot.angle.toFixed(1)}, FALLEN=${robot.hasFallen}`);
  void r;
}

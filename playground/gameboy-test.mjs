// node playground/gameboy-test.mjs [programs] [seed]: the player for the Game Boy (packages/assembler/gameboy) in the emulator PyBoy, which `uv` fetches.
// Random programs have to do the same as on the mini PC: memory, picture and text. Then a game of Snake.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assemble } from "../packages/assembler/src/assemble.js";
import { gameBoy } from "../packages/assembler/src/gameboy.js";
import { Machine, PORTS } from "../packages/assembler/src/machine.js";

const count = Number(process.argv[2] ?? 40);
let seed = Number(process.argv[3] ?? Date.now() % 1000000);
console.log("seed", seed);
const random = n => {
  seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0;
  return ((seed ^ seed >>> 13) >>> 0) % n;
};
const one = list => list[random(list.length)];

/** Commands in the cells 0 to 1499, data from 1500 on, addresses from 1600 on. It only jumps forward, so it ends. */
function program() {
  const cells = new Array(1700).fill(0), data = () => 1500 + random(100), pixel = () => 2048 + random(1024);
  for (let i = 1500; i < 1600; i++) cells[i] = one([random(65536), random(16), 0, 0x8000, 0xffff, random(256) << 8]);
  for (let i = 1600; i < 1700; i++) cells[i] = random(3) ? data() : pixel();
  for (let i = 0; i < 1498; i++) {
    const what = one([1, 1, 2, 3, 4, 4, 4, 5, 6, 7, 8, 9, 9, 10, 10, 11, 13, 14, 15]);
    const n = [5, 6, 7, 11].includes(what) ? Math.min(1498, i + 1 + random(6)) : what === 8 ? random(4096) : what === 9 || what === 10 ? 1600 + random(100) : what > 13 ? one([random(18), random(4096)]) : random(3) ? data() : pixel();
    cells[i] = random(60) ? what << 12 | n : 0x4000 | PORTS.PRINT;
  }
  return cells;
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-gameboy-"));
try {
  const all = Array.from({ length: count }, (_, i) => {
    const cells = program(), out = [], none = () => 0, m = new Machine(cells, { key: none, random: none, time: none, input: none, print: n => out.push(String(n)), char: none });
    while (!m.isOver) m.step();
    fs.writeFileSync(path.join(folder, i + ".gb"), gameBoy(cells, "Test " + i));
    return { memory: [...m.memory], text: out.slice(-2) };
  });
  const snake = assemble(fs.readFileSync(new URL("../platform/server/src/web/examples/assembler-snake/main.asm", import.meta.url), "utf8"));
  fs.writeFileSync(path.join(folder, "snake.gb"), gameBoy(snake.cells, "Snake"));
  fs.writeFileSync(path.join(folder, "all.json"), JSON.stringify({ all, names: Object.fromEntries([...snake.names].map(([name, { address }]) => [name, address])) }));
  const result = JSON.parse(execFileSync("uv", ["run", "--quiet", "--no-project", "--python", "3.13", "--with", "pyboy==2.9.1", "--with", "pillow", "python", fileURLToPath(new URL("gameboy-play.py", import.meta.url)), folder], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim().split("\n").at(-1));
  assert.deepEqual(result.wrong, []);
  console.log(`ok      ${count} random programs`);
  assert.ok(result.score >= 10, `only ${result.score} apples`);
  console.log(`ok      Snake: ${result.score} apples`);
} finally { fs.rmSync(folder, { recursive: true, force: true }); }

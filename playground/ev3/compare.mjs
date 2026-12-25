// node playground/ev3/compare.mjs <program of lego.sh> [how many] [--write]: random programs in LEGO's interpreter and in ours. --write keeps what LEGO's did for ev3-test.mjs.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { compile } from "../../packages/ev3/src/compiler.js";
import { randomProject, told } from "./random.mjs";

const [lego, many = "500"] = process.argv.slice(2), folder = fs.mkdtempSync(path.join(os.tmpdir(), "ev3-")), kept = [];
const legos = async (seed, bytes) => {
  const file = path.join(folder, `${seed}.rbf`);
  fs.writeFileSync(file, bytes);
  return (await promisify(execFile)(lego, [file], { encoding: "latin1" })).stdout.trimEnd().replaceAll("-nan", "nan").split("\n");
};
let bad = 0, long = 0, lines = 0;
let next = 1;
const work = async () => {
  while (next <= Number(many) && bad <= 10) await one(next++);
};
async function one(seed) {
  const { bytes, problems } = compile(randomProject(seed));
  if (!bytes) throw new Error(`${seed}: ${problems[0].words}`);
  const theirs = await legos(seed, bytes), ours = told(bytes);
  // where one of them was cut off, up to there
  const cut = Math.min(...[theirs, ours].map(l => l.at(-1) === "..." ? l.length - 1 : Infinity)), same = l => l.slice(0, cut).join("\n");
  if (/^(refused|bad)/.test(theirs.at(-1)) || same(theirs) !== same(ours)) {
    const at = theirs.findIndex((l, i) => l !== ours[i]);
    console.log(`${seed}: line ${at}: LEGO "${theirs[at]}", ours "${ours[at]}" (before: ${theirs.slice(Math.max(0, at - 2), at).join("; ")})`);
    bad++;
  }
  lines += theirs.length;
  long += theirs.at(-1) === "...";
  if (seed <= 60) kept[seed - 1] = theirs;
}
await Promise.all(Array.from({ length: 8 }, work));
fs.rmSync(folder, { recursive: true });
console.log(`${many} programs, ${bad} different, ${lines} lines, ${long} without an end`);
if (process.argv.includes("--write") && !bad) fs.writeFileSync(new URL("lego.json", import.meta.url), JSON.stringify(kept));
process.exit(bad ? 1 : 0);

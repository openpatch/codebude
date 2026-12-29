// node scripts/test.mjs [names …]: runs the suites, some at a time, and fails if one of them does. Needs `pnpm build` and `node scripts/site.mjs`.
// JOBS: how many at a time. On GitHub (CI), a suite that fails gets a second chance by itself at the end; it is then named as one that is not reliable.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/** They need more than a build: uv, or npm's registry. */
const BY_HAND = ["gameboy", "npm"];
/** These take longest, so they begin. */
const FIRST = ["school", "live", "python", "school-types", "types", "unit-test", "edit", "projects"];
const LONGEST = 6 * 60000;
/** Suites that do one thing at a time: what they are started with. */
const ONE_BY_ONE = { compare: ["scratch", "python", "p5", "web", "openscad", "pythonscad"].map(type => ["-", "", type]) };

const suites = ["platform/server/tests", "playground"].flatMap(folder => fs.readdirSync(path.join(root, folder)).filter(f => f.endsWith("-test.mjs")).map(f => ({ name: f.slice(0, -"-test.mjs".length), file: `${folder}/${f}` })));
const wanted = process.argv.slice(2), unknown = wanted.filter(w => !suites.some(s => s.name === w));
if (unknown.length) {
  console.error(`There is no suite ${unknown.join(", ")}. There are: ${suites.map(s => s.name).sort().join(", ")}`);
  process.exit(2);
}
const parts = suite => ONE_BY_ONE[suite.name]?.map(args => ({ ...suite, args, label: `${suite.name} ${args.at(-1)}` })) ?? [{ ...suite, args: [], label: suite.name }];
const place = ({ name }) => FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length;
const queue = suites.filter(s => wanted.length ? wanted.includes(s.name) : !BY_HAND.includes(s.name)).sort((a, b) => place(a) - place(b)).flatMap(parts);
const jobs = Math.max(1, Number(process.env.JOBS) || Math.min(3, Math.floor(os.availableParallelism() / 2)));

const run = ({ file, args }) => new Promise(done => {
  const child = spawn(process.execPath, [file, ...args], { cwd: root, stdio: ["ignore", "pipe", "pipe"], timeout: LONGEST }), out = [];
  child.stdout.on("data", d => out.push(d));
  child.stderr.on("data", d => out.push(d));
  child.on("error", e => out.push(Buffer.from(String(e))));
  child.on("close", (code, signal) => done({ isFine: code === 0, how: signal ? `stopped by ${signal}` : `exit code ${code}`, text: Buffer.concat(out).toString() }));
});

const failed = [], again = [], begun = Date.now(), seconds = since => ((Date.now() - since) / 1000).toFixed(0);
await Promise.all(Array.from({ length: jobs }, async () => {
  for (let suite; (suite = queue.shift());) {
    const since = Date.now(), { isFine, how, text } = await run(suite);
    console.log(`${isFine ? "ok     " : "FAILED "} ${suite.label} (${seconds(since)} s${isFine ? "" : `, ${how}`})`);
    if (isFine) continue;
    (process.env.CI ? again : failed).push(suite);
    console.log(text.trimEnd().replace(/^/gm, "    "));
  }
}));
const unreliable = [];
// many at once are no bad luck
if (again.length > 4) failed.push(...again);
else for (const suite of again) {
  const { isFine, how, text } = await run(suite);
  console.log(`${isFine ? "ok     " : "FAILED "} ${suite.label}, again${isFine ? "" : ` (${how})\n${text.trimEnd().replace(/^/gm, "    ")}`}`);
  (isFine ? unreliable : failed).push(suite);
}
const names = list => list.map(s => s.label).join(", ");
if (unreliable.length) console.log(`${process.env.GITHUB_ACTIONS ? "::warning::" : ""}Not reliable, failed once: ${names(unreliable)}`);
console.log(failed.length ? `\n${failed.length} failed: ${names(failed)}` : `\nall fine (${seconds(begun)} s)`);
process.exit(failed.length ? 1 : 0);

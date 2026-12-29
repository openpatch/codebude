// node playground/npm-test.mjs [dev]: the packages as npm would deliver them, installed in an empty project, bundled by Vite (or served by its
// development server), and a program of each type. PUBLISHED=1: what is on npm in this version. Needs `pnpm build` and the network, for Vite and the dependencies.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { PACKAGES } from "../scripts/npm-packages.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), isDev = process.argv[2] === "dev", isPublished = !!process.env.PUBLISHED;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-npm-")), npm = (args, cwd) => promisify(execFile)("npm", args, { cwd, maxBuffer: 1e8 }), pnpm = (args, cwd) => promisify(execFile)("pnpm", args, { cwd, maxBuffer: 1e8 });
const examples = path.join(root, "platform/server/src/web/examples");
const filesOf = id => Object.fromEntries(fs.readdirSync(path.join(examples, id), { recursive: true }).filter(f => fs.statSync(path.join(examples, id, f)).isFile()).map(f => [f, fs.readFileSync(path.join(examples, id, f), "utf8")]));

const PROGRAMS = {
  java: [{ "Main.java": "public class Main { public static void main(String[] a) { System.out.println(6 * 7); } }" }, s => s.console.includes("42")],
  scratch: [{ "Main.java": "import org.openpatch.scratch.*;\npublic class Main extends Stage { public Main() { Sprite s = new Sprite(\"bee\", \"bee\"); this.add(s); System.out.println(\"there\"); } public static void main(String[] a) { new Window(\"assets\"); new Main(); } }" }, (s, seen) => seen.canvas && !/Exception/.test(s.console)],
  junit: [{ "Main.java": "class Main { static int twice(int n) { return 2 * n; } }", "MainTest.java": "import org.junit.jupiter.api.Test;\nimport static org.junit.jupiter.api.Assertions.*;\nclass MainTest { @Test void twice() { assertEquals(4, Main.twice(2)); } }" }, s => s.tests?.length === 1 && s.tests.every(t => t.ok ?? t.passed ?? !t.error)],
  python: [{ "main.py": "import numpy, json\nprint(json.dumps({'sum': int(numpy.arange(9).sum())}))" }, s => s.console.includes('{"sum": 36}')],
  web: [{ "index.html": "<h1>Hi</h1><script>console.log('from the page')</script>" }, s => s.console.includes("from the page")],
  sql: [{ "main.sql": "create table t(a); insert into t values (20), (22); select sum(a) as total from t;" }, (s, seen) => seen.text.includes("42")],
  typst: [{ "main.typ": "= Heading\nSome $x^2$ text" }, (s, seen) => seen.pages > 0],
  p5: [filesOf("p5-bubbles"), (s, seen) => seen.frame],
  openscad: [{ "main.scad": "include <BOSL2/std.scad>\ncuboid(10, rounding=2); echo(\"done\");" }, s => /"done"/.test(s.console)],
  pythonscad: [{ "main.py": "from openscad import *\nprint(\"made\")\nshow(cube(5))" }, s => s.console.includes("made")],
  assembler: [filesOf("assembler-line"), (s, seen) => seen.canvas],
  ev3: [filesOf("ev3-line"), (s, seen) => seen.robot],
  calliope: [{ "main.calliope": "<xml xmlns=\"https://developers.google.com/blockly/xml\"><block type=\"pxt-on-start\" id=\"a\" x=\"0\" y=\"0\"><statement name=\"HANDLER\"><block type=\"serial_writeline\" id=\"b\"><value name=\"text\"><shadow type=\"text\"><field name=\"TEXT\">from the board</field></shadow></value></block></statement></block></xml>" }, s => s.console.includes("from the board")],
  // only if it was added
  blockflow: [filesOf("blockflow-fish"), s => s.running],
  without: [filesOf("blockflow-fish"), (s, seen) => seen.text.includes("@code-bude/blockflow")],
};
const TYPE = { without: "blockflow", scratch: "scratch", junit: "junit", java: "java" };

let browser, stop = () => { }, failed = 0;
const timer = setTimeout(() => {
  console.log("FAILED  this took too long");
  process.exit(1);
}, 170000);
try {
  const packed = path.join(folder, "packed"), app = path.join(folder, "app");
  fs.mkdirSync(packed);
  fs.mkdirSync(app);
  for (const p of PACKAGES) await pnpm(["pack", "--pack-destination", packed], path.join(root, "packages", p));
  const archives = fs.readdirSync(packed);
  assert.equal(archives.length, PACKAGES.length);
  for (const f of archives) console.log(`        ${f} ${(fs.statSync(path.join(packed, f)).size / 1e6).toFixed(1)} MB`);
  // what is not on npm yet comes from the archives, for the dependencies too
  const local = Object.fromEntries(PACKAGES.map(p => {
    const { name, version } = JSON.parse(fs.readFileSync(path.join(root, "packages", p, "package.json"), "utf8"));
    return [name, "file:" + path.join(packed, `${name.slice(1).replace("/", "-")}-${version}.tgz`)];
  }));
  const { "@code-bude/ide": ide, "@code-bude/blockflow": blockflow, ...others } = local;
  const { version } = JSON.parse(fs.readFileSync(path.join(root, "packages/ide/package.json"), "utf8"));
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ private: true, type: "module", dependencies: { "@code-bude/ide": isPublished ? version : ide, "@code-bude/blockflow": isPublished ? "latest" : blockflow }, devDependencies: { vite: "^8.0.0" }, ...!isPublished && { overrides: others } }));
  fs.writeFileSync(path.join(app, "index.html"), '<!doctype html><html lang="en"><meta charset="utf-8"><body><script type="module" src="./main.js"></script>');
  fs.writeFileSync(path.join(app, "main.js"), 'import { CodebudeIde } from "@code-bude/ide";\nif (!location.search) {\n  CodebudeIde.blockflow = () => import("@code-bude/blockflow");\n  import("@code-bude/blockflow/editor").then(({ places }) => { places.media = "/blocks-media/"; });\n}\ndocument.body.dataset.ready = "";\n');
  // the lines that packages/ide/README.md shows
  fs.writeFileSync(path.join(app, "vite.config.js"), /```js\n\/\/ vite\.config\.js\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(root, "packages/ide/README.md"), "utf8"))[1]);
  await npm(["install", "--no-audit", "--no-fund"], app);
  fs.cpSync(path.join(app, "node_modules/@code-bude/blockflow/dist/media"), path.join(app, "public/blocks-media"), { recursive: true });
  console.log("ok      installed");
  const vite = await import(path.join(app, "node_modules/vite/dist/node/index.js"));
  if (isDev) {
    const server = await vite.createServer({ root: app, server: { port: 0, host: "127.0.0.1" }, logLevel: "warn" });
    await server.listen();
    stop = () => server.close();
    globalThis.base = server.resolvedUrls.local[0];
  } else {
    await vite.build({ root: app, logLevel: "warn" });
    const server = await vite.preview({ root: app, preview: { port: 0, host: "127.0.0.1" }, logLevel: "warn" });
    stop = () => server.close();
    globalThis.base = server.resolvedUrls.local[0];
    console.log("ok      bundled");
  }
  browser = await chromium.launch();
  const context = await browser.newContext({ locale: "en-US" });
  const check = async type => {
    const [files, isFine] = PROGRAMS[type], p = await context.newPage(), problems = [];
    p.on("pageerror", e => problems.push(String(e.stack).slice(0, 300)));
    p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) problems.push(r.status() + " " + r.url()); });
    p.on("requestfailed", r => { if (!/ERR_ABORTED/.test(r.failure()?.errorText)) problems.push(r.failure()?.errorText + " " + r.url().slice(0, 200)); });
    const look = () => p.evaluate(() => {
      const ide = document.querySelector("codebude-ide"), stage = ide.shadowRoot.querySelector("#stage");
      return [ide.state, { canvas: !!stage?.querySelector("canvas"), text: ide.shadowRoot.textContent, pages: stage?.querySelectorAll(".typst svg, .typst canvas, .typst img").length ?? 0, frame: !!stage?.querySelector("iframe"), robot: !!stage?.querySelector(".ev3-view canvas") }];
    });
    try {
      await p.goto(globalThis.base + (type === "without" ? "?without" : ""));
      await p.waitForSelector("body[data-ready]", { state: "attached", timeout: 60000 });
      await p.evaluate(([type, files]) => {
        const ide = document.createElement("codebude-ide");
        ide.setAttribute("libraries", type);
        ide.setAttribute("layout", "page");
        ide.style.height = "90vh";
        document.body.append(ide);
        ide.open({ files });
      }, [TYPE[type] ?? type, files]);
      if (type !== "without") await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
      if (type !== "without") await p.evaluate(isTest => { const ide = document.querySelector("codebude-ide"); isTest ? ide.test() : ide.run(); }, type === "junit");
      let s, seen;
      for (const end = Date.now() + 40000; ;) {
        [s, seen] = await look();
        if (isFine(s, seen)) break;
        if (Date.now() > end || s.errors) throw new Error(JSON.stringify({ ...s, frames: undefined }).slice(0, 700));
        await new Promise(r => setTimeout(r, 150));
      }
      assert.deepEqual(problems, []);
      console.log("ok      " + type);
    } catch (e) {
      failed++;
      console.log(`FAILED  ${type}\n        ${e.message}\n        ${problems.slice(0, 5).join("\n        ")}`);
      await p.screenshot({ path: path.join(root, `playground/build-npm-${type}.png`) }).catch(() => { });
    } finally { await p.close(); }
  };
  const waiting = Object.keys(PROGRAMS).filter(t => !process.argv[3] || t === process.argv[3]);
  await Promise.all(Array.from({ length: 4 }, async () => { while (waiting.length) await check(waiting.shift()); }));
} finally {
  clearTimeout(timer);
  await browser?.close();
  await stop();
  if (process.env.KEEP) console.log(folder);
  else fs.rmSync(folder, { recursive: true, force: true });
}
console.log(failed ? failed + " failed" : "all fine");
process.exit(failed ? 1 : 0);

// node playground/foreign-test.mjs [folder for pictures, or -] [only]: a page that has Codebude from another server, as a book has it from a CDN;
// what readers may do with files, starting by itself, and packages of the page.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path";
import { chromium } from "playwright-core";
import { zip } from "../packages/ide/src/files.js";
import { serve } from "./server.mjs";

const shots = process.argv[2] === "-" ? null : process.argv[2], only = process.argv[3];
setTimeout(() => { console.log("FAILED  this took too long"); process.exit(1); }, 110000).unref();
const cdn = await serve(0, { "access-control-allow-origin": "*" }), away = `http://localhost:${cdn.address().port}/ide/codebude-ide.js`;

// what the page itself has: a package for Typst, one for Python, a database
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-foreign-"));
fs.writeFileSync(path.join(folder, "typst.toml"), '[package]\nname = "hello"\nversion = "1.0.0"\nentrypoint = "lib.typ"\n');
fs.writeFileSync(path.join(folder, "lib.typ"), "#let hello(who) = rect(width: 200pt, height: 100pt, fill: red)[Hello #who]\n");
execFileSync("tar", ["-czf", "hello.tar.gz", "typst.toml", "lib.typ"], { cwd: folder });
const enc = t => new TextEncoder().encode(t), info = "shouting-1.0.dist-info/";
const wheel = Buffer.from(await zip([["shouting.py", enc("def shout(t):\n    return t.upper() + '!'\n")], [info + "METADATA", enc("Metadata-Version: 2.1\nName: shouting\nVersion: 1.0\n")], [info + "WHEEL", enc("Wheel-Version: 1.0\nGenerator: x\nRoot-Is-Purelib: true\nTag: py3-none-any\n")], [info + "RECORD", enc(`shouting.py,,\n${info}METADATA,,\n${info}WHEEL,,\n${info}RECORD,,\n`)]]).arrayBuffer());
const own = { "/": ["text/html", "<!doctype html><html lang=en><meta charset=utf-8><title>A book</title><body style='margin:0'><p id=top>A page of a book.</p>"], "/p/hello.tar.gz": ["application/gzip", fs.readFileSync(path.join(folder, "hello.tar.gz"))], "/p/shouting-1.0-py3-none-any.whl": ["application/octet-stream", wheel] };
const book = http.createServer((q, a) => { const f = own[q.url]; a.writeHead(f ? 200 : 404, { "content-type": f?.[0] ?? "text/plain" }).end(f?.[1] ?? ""); });
await new Promise(r => book.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${book.address().port}/`, browser = await chromium.launch();
process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }));

const E = "document.querySelector('codebude-ide')", state = p => p.evaluate(`${E}.state`);
async function start(p, attributes, project) {
  await p.goto(base);
  await p.evaluate(async ([away, attributes, project]) => {
    await import(away);
    const ide = document.createElement("codebude-ide");
    for (const [k, v] of Object.entries(attributes)) ide.setAttribute(k, v);
    ide.style.height = "500px";
    document.body.append(ide);
    ide.open(project);
  }, [away, attributes, project]);
  await p.waitForFunction(`${E}.state.ready`);
}
const until = (p, what) => p.waitForFunction(what, null, { timeout: 45000 }).catch(async () => assert.fail(`never ${what}: ${JSON.stringify(await state(p))}`));
const parts = [];
const type = (libraries, project, wanted) => parts.push([`from another server: ${libraries || "java"}`, async p => {
  await start(p, { libraries }, project);
  await p.evaluate(`void ${E}.run()`);
  await until(p, wanted);
  assert.equal((await state(p)).errors, 0);
}]);
const says = text => `${E}.state.console.includes(${JSON.stringify(text)})`, shows = css => `${E}.shadowRoot.querySelector("#stage ${css}")`;
const fish = (at => ({ files: Object.fromEntries(["Stage", "Fish", "Food"].map(n => [n + "/code.scratch", fs.readFileSync(new URL(n + "/code.scratch", at), "utf8")])), assets: Object.fromEntries(["Stage/sea", "Fish/fish-1", "Fish/fish-2", "Food/food"].map(n => [n + ".svg", "data:image/svg+xml;base64," + fs.readFileSync(new URL(n + ".svg", at), "base64")])) }))(new URL("../platform/server/src/web/examples/blockflow-fish/", import.meta.url));
type("junit nrw", { files: { "Main.java": "public class Main { public static void main(String[] a) { System.out.println(6 * 7); } }" } }, says("42"));
type("scratch", { files: { "Main.java": "import org.openpatch.scratch.*;\npublic class Main extends Window { Main() { super(300, 200); setStage(new Stage()); } public static void main(String[] a) { new Main(); } }" } }, shows("canvas"));
type("python", { files: { "main.py": "import numpy\nimport turtle\nturtle.forward(20)\nprint(numpy.arange(4).sum())\n" } }, says("6"));
type("web", { files: { "index.html": "<!doctype html><h1>Hi</h1><script>console.log('page')</script>" } }, says("page"));
type("p5", { files: { "sketch.js": "function setup() { createCanvas(100, 100); console.log('sketch', width); }" } }, says("sketch 100"));
type("sql", { files: { "main.sql": "SELECT 41 + 1 AS n;" } }, `${shows("td")}?.textContent === "42"`);
type("typst", { files: { "main.typ": "= Hello" } }, `${shows("img")}?.naturalWidth > 100`);
type("openscad", { files: { "main.scad": "include <BOSL2/std.scad>\ncuboid(10); echo(\"built\");" } }, says("built"));
type("pythonscad", { files: { "main.py": "from pythonscad import *\ncube(3).show()\nprint('built')" } }, says("built"));
type("assembler", { files: { "main.asm": "LOAD n\nADD n\nSTORE PRINT\nHALT\nn: 21\n" } }, says("42"));
type("ev3", { files: { "main.blocks": fs.readFileSync(new URL("../platform/server/src/web/examples/ev3-line/main.blocks", import.meta.url), "utf8") } }, shows("canvas"));
type("calliope", { files: { "main.calliope": "<xml xmlns=\"https://developers.google.com/blockly/xml\"><block type=\"pxt-on-start\" id=\"a\" x=\"0\" y=\"0\"><statement name=\"HANDLER\"><block type=\"serial_writeline\" id=\"b\"><value name=\"text\"><shadow type=\"text\"><field name=\"TEXT\">from the board</field></shadow></value></block></statement></block></xml>" } }, says("from the board"));
type("blockflow", fish, `${E}.state.running && ${shows(".blockflow-view .monitor")} && ${E}.shadowRoot.querySelector(".sprite-panel .costumes").textContent.includes("fish-2")`);

parts.push(["readers may only do what the page allows", async p => {
  const files = { "main.py": "print(1)\n", "helper.py": "x = 1\n" }, seen = () => p.evaluate(`["new", "upload", "rename", "remove", "open"].filter(i => !${E}.shadowRoot.getElementById(i).hidden)`);
  await start(p, { libraries: "python", "file-actions": "none" }, { files });
  assert.deepEqual(await seen(), []);
  await p.evaluate(`Promise.race([${E}.command("new"), ${E}.command("rename")])`);
  assert.equal(await p.locator("dialog[open]").count(), 0);
  await p.click("#editor .cm-content");
  await p.keyboard.type("#a");
  assert.match(await p.evaluate(`${E}.files["main.py"]`), /#a/);
  await p.evaluate(`${E}.setAttribute("file-actions", "create upload")`);
  assert.deepEqual(await seen(), ["new", "upload"]);
  await p.evaluate(`${E}.removeAttribute("file-actions")`);
  assert.deepEqual(await seen(), ["new", "upload", "rename", "remove", "open"]);
}]);
parts.push(["starts by itself, shows only the result, and leaves the page where it is", async p => {
  await start(p, { libraries: "p5", layout: "player", autorun: "" }, { files: { "sketch.js": "function setup() { createCanvas(200, 100); background('tomato'); }" } });
  await until(p, `${E}.state.running`);
  assert.equal(await p.evaluate(() => document.activeElement === document.body && scrollY === 0), true);
  if (shots) await p.screenshot({ path: shots + "/player-p5.png" });
  await start(p, { libraries: "typst", layout: "player", autorun: "" }, { files: { "main.typ": "#set page(height: 200pt)\n= A sheet\n$ x^2 $" } });
  await until(p, `${shows("img")}?.naturalWidth > 100`);
  assert.deepEqual([await p.locator("#run").isVisible(), await p.locator("#status").isVisible()], [false, false]);
  if (shots) await p.screenshot({ path: shots + "/player-typst.png" });
  const [file] = await Promise.all([p.waitForEvent("download"), p.click("#export-pdf")]);
  assert.match(file.suggestedFilename(), /\.pdf$/);
}]);
parts.push(["packages of the page: Typst", async p => {
  await start(p, { libraries: "typst", autorun: "" }, { files: { "main.typ": '#import "@local/hello:1.0.0": hello\n#hello("you")' }, packages: { "@local/hello:1.0.0": "p/hello.tar.gz" } });
  await until(p, `${shows("img")}?.naturalWidth > 100`);
}]);
parts.push(["packages of the page: Python", async p => {
  await start(p, { libraries: "python", autorun: "", packages: "p/shouting-1.0-py3-none-any.whl" }, { files: { "main.py": "from shouting import shout\nprint(shout('hey'))\n" } });
  await until(p, says("HEY!"));
  assert.equal((await state(p)).errors, 0);
}]);

parts.push(["a model and a page fit into a low IDE", async p => {
  for (const [libraries, files, css] of [["openscad", { "main.scad": "cube([20, 10, 5]);" }, ".openscad canvas"], ["web", { "index.html": "<h1>Hi" }, ".web"]]) {
    await start(p, { libraries, autorun: "" }, { files });
    await p.locator("codebude-ide").evaluate(e => { e.style.height = "380px"; });
    await p.locator("#stage " + css).waitFor();
    await p.waitForFunction(`(() => { const r = ${E}.shadowRoot, a = r.querySelector("#stage ${css}").getBoundingClientRect(), b = r.getElementById("results").getBoundingClientRect(); return a.height > 150 && a.bottom <= b.bottom + 1; })()`);
    if (shots) await p.screenshot({ path: `${shots}/low-${libraries}.png` });
  }
}]);

let failed = 0, next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < parts.length) {
    const [what, job] = parts[next++];
    if (only && !what.includes(only)) continue;
    const p = await browser.newPage({ viewport: { width: 1000, height: 700 } }), problems = [], began = Date.now();
    p.setDefaultTimeout(20000);
    p.on("pageerror", e => problems.push(String(e.stack).slice(0, 400)));
    p.on("console", m => { if (process.env.LOUD) console.log("        ", m.text().slice(0, 400)); });
    try {
      await job(p);
      assert.deepEqual(problems, []);
      console.log(`ok      ${what} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
    } catch (e) { failed++; console.log(`FAILED  ${what}\n${String(e.stack).split("\n").slice(0, 8).join("\n")} ${problems.join("\n")}`); }
    await p.close();
  }
}));
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

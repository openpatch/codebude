// [xvfb-run -a] node playground/types-browsers.mjs firefox|webkit [part]: all types of projects in the installed Firefox or in WebKit, Safari's engine.
import { spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { serve } from "./server.mjs";
const isWebkit = process.argv[2] === "webkit", server = await serve(0), base = `http://127.0.0.1:${server.address().port}/app/`;
setTimeout(() => { console.log("FAILED  this took too long"); end(1); }, 110000).unref();
let child, end = code => { child?.kill(); process.exit(code); }, open, run;
if (isWebkit) {
  const port = 4457;
  child = spawn("WebKitWebDriver", ["--port=" + port], { stdio: "ignore" });
  const call = async (method, path, body) => {
    const { value } = await (await fetch(`http://127.0.0.1:${port}${path}`, { method, ...body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {} })).json();
    if (value?.error) throw new Error(value.message || value.error);
    return value;
  };
  for (let i = 0; ; i++) try { await call("GET", "/status"); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); }
  const { sessionId } = await call("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: process.env.WEBKIT ?? "/usr/lib/webkitgtk-6.0/MiniBrowser", args: ["--automation"] } } } }), session = "/session/" + sessionId;
  await call("POST", session + "/timeouts", { script: 60000 });
  end = async code => { await call("DELETE", session).catch(() => { }); child.kill(); process.exit(code); };
  open = url => call("POST", session + "/url", { url });
  run = (f, arg) => call("POST", session + "/execute/async", { script: `const done = arguments[arguments.length - 1]; (${f})(${JSON.stringify(arg ?? null)}).then(done, e => done("ERROR " + e.message));`, args: [] });
} else {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-firefox-"));
  process.on("exit", () => fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }));
  child = spawn(process.env.FIREFOX ?? "firefox", ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0"], { stdio: ["ignore", "pipe", "pipe"] });
  const address = await new Promise(resolve => { for (const out of [child.stdout, child.stderr]) out.on("data", d => { const m = /WebDriver BiDi listening on (ws:\S+)/.exec(d); if (m) resolve(m[1]); }); });
  const socket = new WebSocket(address + "/session"), waiting = new Map();
  let n = 0;
  await new Promise(resolve => { socket.onopen = resolve; });
  socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const [yes, no] = waiting.get(m.id); m.type === "error" ? no(new Error(m.message)) : yes(m.result); } };
  const send = (method, params = {}) => new Promise((yes, no) => { waiting.set(++n, [yes, no]); socket.send(JSON.stringify({ id: n, method, params })); });
  await send("session.new", { capabilities: {} });
  const { contexts: [{ context }] } = await send("browsingContext.getTree");
  open = url => send("browsingContext.navigate", { context, url, wait: "complete" });
  run = async (f, arg) => {
    const r = await send("script.evaluate", { expression: `(${f})(${JSON.stringify(arg ?? null)}).then(x => x, e => "ERROR " + e.message)`, target: { context }, awaitPromise: true });
    return r.type === "exception" ? "ERROR " + r.exceptionDetails.text : r.result.value;
  };
}

/** Runs in the page: a project, what is typed when it asks, and what its state must match in the end. */
const attempt = async ({ type, files, lines = [], wanted, tests, canvas, frame, picture, blocks, compare, assets = {}, sprites, drawing }) => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await import("./standalone/codebude-ide.js");
  document.body.innerHTML = "";
  const ide = document.createElement("codebude-ide");
  ide.setAttribute("libraries", type);
  ide.setAttribute("layout", "page");
  ide.setAttribute("lang", "en");
  ide.style.height = "100vh";
  document.body.append(ide);
  ide.open({ files, assets, compare });
  const root = () => ide.shadowRoot, until = async (what, f) => {
    for (let i = 0; i < 400; i++) { if (f()) return; await wait(100); }
    throw new Error(`never ${what}: ${JSON.stringify(ide.state)} ${root().querySelector("#problems").textContent}`);
  };
  await until("ready", () => ide.state.ready);
  const start = performance.now();
  if (drawing) {
    // a shape in a mirrored group: found by a click, moved, and made larger by its corner
    ide.showFile(drawing);
    await until("the editor", () => root().querySelector(".svg-editor") && ide.tool);
    await wait(200);
    const { view } = ide.tool, box = () => {
      const m = /<rect[^>]*>/.exec(new TextDecoder().decode(ide.assets[drawing]))[0], [, ...n] = /matrix\(([-\d.]+) \S+ \S+ ([-\d.]+) ([-\d.]+) ([-\d.]+)\)/.exec(m) ?? /translate\(()()([-\d.]+) ([-\d.]+)\)/.exec(m);
      return n.map(Number).map(v => Math.round(v * 10) / 10).join();
    }, drag = async (from, to) => {
      for (const [type, at] of [["pointermove", from], ["pointerdown", from], ["pointermove", [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]], ["pointermove", to], ["pointerup", to]]) {
        const [clientX, clientY] = view.toWindow(...at);
        view.canvas.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId: 1, isPrimary: true, button: 0, buttons: 1, bubbles: true, composed: true }));
        await wait(30);
      }
    };
    await drag([160, 40], [150, 50]);
    if (box() !== "0,0,10,10") throw new Error("moved to " + box());
    await drag([170, 70], [190, 90]);
    if (!box().startsWith("1.5,1.5,")) throw new Error("scaled to " + box());
    return `${Math.round(performance.now() - start)} ms, ${box()}`;
  }
  tests ? ide.test() : ide.run();
  for (const line of lines) {
    await until("asked", () => root().querySelector("#console .asked"));
    const input = root().querySelector("#console .asked");
    input.value = line;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    input.form?.requestSubmit();
    await wait(100);
  }
  if (wanted) await until(wanted, () => new RegExp(wanted).test(ide.state.console + root().querySelector("#stage").textContent));
  if (tests) await until("tests", () => ide.state.tests?.length && ide.state.tests.every(t => /passed|failed/.test(t.state)));
  if (canvas) await until("canvas", () => root().querySelector("#stage canvas"));
  if (picture) await until("picture", () => root().querySelector("#stage img")?.naturalWidth > 100);
  if (blocks) await until("blocks", () => ide.querySelector(".codebude-blocks .runs"));
  if (sprites) await until("blocks and a stage", () => ide.state.running && ide.querySelector(".blocklyBlockCanvas .blocklyDraggable") && root().querySelector(".blockflow-view .monitor") && root().querySelectorAll(".sprite-panel .costume").length >= 2 && root().textContent.includes("fish-2"));
  if (frame) await until("frame", () => root().querySelector("#stage iframe"));
  if (compare) await until("compared", () => ide.state.compare?.isSolved);
  await wait(200);
  if (ide.state.errors) throw new Error(root().querySelector("#problems").textContent);
  const ms = Math.round(performance.now() - start), text = tests ? ide.state.tests.map(t => t.state).join() : ide.state.status;
  await ide.stop();
  return `${ms} ms, ${text}`;
};
const P5 = "function setup() {\n  createCanvas(200, 200);\n  background(255);\n  fill(255, 0, 0);\n  for (let i = 0; i < 9; i++) circle(random(200), random(200), 40);\n  console.log('sketched');\n}\n", SCAD = "color(\"red\") cube([20, 10, 5]);\necho(\"built\");\n", PYSCAD = "from pythonscad import *\ncube([20, 10, 5]).color('red').show()\nprint('built')\n", TURTLE = "import turtle\nturtle.dot(90, 'blue')\nturtle.hideturtle()\n";
const fish = (at => ({ files: Object.fromEntries(["Stage", "Fish", "Food"].map(n => [n + "/code.scratch", fs.readFileSync(new URL(n + "/code.scratch", at), "utf8")])), assets: Object.fromEntries(["Stage/sea", "Fish/fish-1", "Fish/fish-2", "Food/food"].map(n => [n + ".svg", "data:image/svg+xml;base64," + fs.readFileSync(new URL(n + ".svg", at), "base64")])) }))(new URL("../platform/server/src/web/examples/blockflow-fish/", import.meta.url));
const PARTS = [
  ["python: input, files", { type: "python", files: { "main.py": "a = input('Name? ')\nopen('x.txt', 'w').write(a)\nprint('Hi', open('x.txt').read())\nb = input('More? ')\nprint('and', b)\n" }, lines: ["Ada", "Bo"], wanted: "Hi Ada[^]*and Bo" }],
  ["python: turtle", { type: "python", files: { "main.py": "import turtle\nturtle.forward(80)\nturtle.left(90)\nturtle.forward(50)\nprint('drawn')\n" }, wanted: "drawn", canvas: true }],
  ["python: pygame", { type: "python", files: { "main.py": "import pygame\npygame.init()\ns = pygame.display.set_mode((200, 100))\nc = pygame.time.Clock()\nfor i in range(20):\n    pygame.event.get()\n    s.fill((i * 9, 0, 0))\n    pygame.display.flip()\n    c.tick(60)\nprint('over')\n" }, wanted: "over", canvas: true }],
  ["python: matplotlib", { type: "python", files: { "main.py": "import matplotlib.pyplot as plt\nplt.plot([1, 3, 2])\nplt.show()\nprint('shown')\n" }, wanted: "shown" }],
  ["python: tests", { type: "python", files: { "main.py": "def f(x):\n    return x + 1\n", "test_main.py": "from main import f\ndef test_a():\n    assert f(1) == 2\ndef test_b():\n    assert f(1) == 3\n" }, tests: true }],
  ["sql", { type: "sql", files: { "setup.sql": "CREATE TABLE a (n INT); INSERT INTO a VALUES (41);", "main.sql": "SELECT n + 1 AS answer FROM a;" }, wanted: "answer\\s*42" }],
  ["typst", { type: "typst", files: { "main.typ": "= Hello\n$ x^2 $\n#outline()" }, picture: true }],
  ["p5, compared", { type: "p5", files: { "sketch.js": P5 }, wanted: "sketched", frame: true, compare: { solution: { "sketch.js": P5 } } }],
  ["openscad, compared", { type: "openscad", files: { "main.scad": SCAD }, wanted: "built", canvas: true, compare: { solution: { "main.scad": SCAD } } }],
  ["pythonscad, compared", { type: "pythonscad", files: { "main.py": PYSCAD }, wanted: "built", canvas: true, compare: { solution: { "main.py": PYSCAD } } }],
  ["turtle, compared", { type: "python", files: { "main.py": TURTLE }, canvas: true, compare: { solution: { "main.py": TURTLE } } }],
  ["assembler, compared", { type: "assembler", files: { "main.asm": "LOAD #RED\nSTORE SCREEN\nLOAD n\nSTORE PRINT\nHALT\nn: 42\n" }, wanted: "42", canvas: true, compare: { solution: { "main.asm": "LOAD #RED\nSTORE SCREEN\n" } } }],
  ["ev3", { type: "ev3", files: { "main.blocks": fs.readFileSync(new URL("../platform/server/src/web/examples/ev3-line/main.blocks", import.meta.url), "utf8") }, canvas: true, blocks: true }],
  ["calliope", { type: "calliope", files: { "main.calliope": "<xml xmlns=\"https://developers.google.com/blockly/xml\"><block type=\"pxt-on-start\" id=\"a\" x=\"0\" y=\"0\"><statement name=\"HANDLER\"><block type=\"serial_writeline\" id=\"b\"><value name=\"text\"><shadow type=\"text\"><field name=\"TEXT\">from the board</field></shadow></value></block></statement></block></xml>" }, wanted: "from the board", frame: true }],
  ["drawing", { type: "web", files: { "index.html": "" }, assets: { "a.svg": "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><g transform="translate(200 0) scale(-1 1)"><rect x="20" y="20" width="40" height="40" fill="#f00"/><circle cx="120" cy="40" r="20"/></g></svg>') }, drawing: "a.svg" }],
  ["blockflow", { type: "blockflow", ...fish, canvas: true, sprites: true }],
  ["web", { type: "web", files: { "index.html": "<!doctype html><h1>Hi</h1><script src='a.js'></script>", "a.js": "console.log('from the page', document.querySelector('h1').textContent);" }, wanted: "from the page Hi", frame: true }],
];
let failed = 0;
try {
  await open(base);
  await new Promise(r => setTimeout(r, 1500));
  console.log(await run(async () => navigator.userAgent + ("Suspending" in WebAssembly ? ", waits in WebAssembly" : ", cannot wait in WebAssembly")));
  for (const [name, part] of PARTS.filter(([name]) => !process.argv[3] || name.startsWith(process.argv[3]))) {
    const result = await run(attempt, part), isBad = String(result).startsWith("ERROR");
    if (isBad) failed++;
    console.log(`${isBad ? "FAILED" : "ok    "}  ${name}: ${String(result).slice(0, 700)}`);
  }
} catch (e) { failed++; console.log("FAILED ", e); }
console.log(failed ? `${failed} failed` : "all fine");
await end(failed ? 1 : 0);

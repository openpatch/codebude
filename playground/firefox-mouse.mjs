// node playground/firefox-mouse.mjs: real mouse input in the installed Firefox (WebDriver BiDi): object -> class -> code by double click, dragging a block.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
import { serve } from "./server.mjs";
const server = await serve(0), profile = fs.mkdtempSync(path.join(os.tmpdir(), "jaja-firefox-"));
const firefox = spawn(process.env.FIREFOX ?? "firefox", ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0", "--window-size", "1400,900"], { stdio: ["ignore", "pipe", "pipe"] });
const address = await new Promise((resolve, reject) => {
  setTimeout(() => reject(new Error("Firefox did not start")), 20000).unref();
  for (const out of [firefox.stdout, firefox.stderr]) out.on("data", d => { const m = /WebDriver BiDi listening on (ws:\S+)/.exec(d); if (m) resolve(m[1]); });
});
const socket = new WebSocket(address + "/session"), waiting = new Map(); let n = 0, code = 1;
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const [yes, no] = waiting.get(m.id); m.type === "error" ? no(new Error(m.message)) : yes(m.result); } };
const send = (method, params = {}) => new Promise((yes, no) => { waiting.set(++n, [yes, no]); socket.send(JSON.stringify({ id: n, method, params })); });
try {
  await send("session.new", { capabilities: {} });
  const { contexts: [{ context }] } = await send("browsingContext.getTree");
  const run = async f => {
    const r = await send("script.evaluate", { expression: `(async () => JSON.stringify(await (${f})()))()`, target: { context }, awaitPromise: true });
    if (r.type === "exception") throw new Error(r.exceptionDetails.text);
    return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
  };
  const until = async f => { for (let i = 0; i < 100; i++) { if (await run(f).catch(() => false)) return; await new Promise(r => setTimeout(r, 100)); } throw new Error("never: " + f); };
  const place = async selector => run(`() => { const r = [...document.querySelector("jaja-ide").shadowRoot.querySelectorAll(${JSON.stringify(selector[0])})].find(e => e.textContent.includes(${JSON.stringify(selector[1])})).getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + 12)]; }`);
  const mouse = actions => send("input.performActions", { context, actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions }] });
  const move = ([x, y]) => ({ type: "pointerMove", x, y, duration: 50 }), down = { type: "pointerDown", button: 0 }, up = { type: "pointerUp", button: 0 };
  const double = async s => mouse([move(await place(s)), down, up, down, up]);

  await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${server.address().port}/app/#example=classes`, wait: "complete" });
  await until(() => document.querySelector("jaja-ide")?.state.ready);
  await run(() => { const ide = document.querySelector("jaja-ide"); ide.view = "objects"; ide.setBreakpoints({ "Main.java": [12] }); ide.run(); });
  await until(() => document.querySelector("jaja-ide").state.paused);
  await new Promise(r => setTimeout(r, 400)); // the panel for the debugger has opened
  await double([".diagram .object", "Rectangle"]);
  await until(() => document.querySelector("jaja-ide").view === "classes");
  await double([".diagram .box.chosen", "Rectangle"]);
  await until(() => document.querySelector("jaja-ide").shadowRoot.querySelector("#open-files .current")?.textContent.startsWith("Rectangle.java"));
  console.log("ok      Firefox: object -> class -> code by double click");
  await run(() => { location.hash = "#example=game"; });
  await until(() => document.title.startsWith("Catch"));
  await until(() => document.querySelector("jaja-ide").shadowRoot.querySelector("#palette .entry"));
  await run(() => { const ide = document.querySelector("jaja-ide"); ide.showFile("Bee.java"); ide.shadowRoot.querySelector('[data-category="motion"]').click(); });
  await run(() => { [...document.querySelector("jaja-ide").shadowRoot.querySelectorAll("#palette .entry")].find(b => b.textContent.includes("this.turnLeft(10);")).scrollIntoView({ block: "center" }); });
  const from = await place(["#palette .entry", "this.turnLeft(10);"]), to = await place([".cm-line", "this.ifOnEdgeBounce"]);
  // headless Firefox starts a drag but does not carry it on; ide-test.mjs checks the rest in Chromium
  await run(() => { addEventListener("dragstart", e => { window.dragged = e.dataTransfer.getData("text/x-jaja-block"); }); });
  await mouse([move(from), down, move([from[0] + 20, from[1] + 5]), move(to), { type: "pause", duration: 200 }, up]);
  await until(() => window.dragged === "this.turnLeft(10);");
  console.log("ok      Firefox: blocks can be dragged");
  code = 0;
} catch (e) { console.log("FAILED", e); }
firefox.kill();
await new Promise(r => firefox.once("exit", r));
fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(code);

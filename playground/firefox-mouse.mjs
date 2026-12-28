// node playground/firefox-mouse.mjs: real mouse input in the installed Firefox (WebDriver BiDi): object -> class -> code by double click, dragging a block.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
import { serve } from "./server.mjs";
const server = await serve(0), profile = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-firefox-"));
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
  const place = async selector => run(`() => { const r = [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll(${JSON.stringify(selector[0])})].find(e => e.textContent.includes(${JSON.stringify(selector[1])})).getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + 12)]; }`);
  const mouse = actions => send("input.performActions", { context, actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions }] });
  const move = ([x, y]) => ({ type: "pointerMove", x, y, duration: 50 }), down = { type: "pointerDown", button: 0 }, up = { type: "pointerUp", button: 0 };
  const double = async s => mouse([move(await place(s)), down, up, down, up]);

  await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${server.address().port}/app/#example=classes`, wait: "complete" });
  await until(() => document.querySelector("codebude-ide")?.state.ready);
  await run(() => { const ide = document.querySelector("codebude-ide"); ide.panel = "objects"; ide.setBreakpoints({ "Main.java": [12] }); ide.run(); });
  await until(() => document.querySelector("codebude-ide").state.paused);
  await new Promise(r => setTimeout(r, 400)); // the panel for the debugger has opened
  await run(() => { document.querySelector("codebude-ide").panel = "objects"; }); // back from the debugger to the objects
  await double([".diagram .object", "Rectangle"]);
  await until(() => document.querySelector("codebude-ide").panel === "classes");
  await double([".diagram .box.chosen", "Rectangle"]);
  await until(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#open-files .current")?.textContent.startsWith("Rectangle.java"));
  console.log("ok      Firefox: object -> class -> code by double click");
  await run(() => { location.hash = "#example=game"; });
  await until(() => document.title.startsWith("Catch"));
  await until(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#palette .entry"));
  await run(() => { const ide = document.querySelector("codebude-ide"); ide.showFile("Bee.java"); ide.shadowRoot.querySelector('[data-category="motion"]').click(); });
  await run(() => { [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll("#palette .entry")].find(b => b.textContent.includes("this.turnLeft(10);")).scrollIntoView({ block: "center" }); });
  const from = await place(["#palette .entry", "this.turnLeft(10);"]), to = await place([".cm-line", "this.ifOnEdgeBounce"]);
  // headless Firefox starts a drag but does not carry it on; ide-test.mjs checks the rest in Chromium
  await run(() => { addEventListener("dragstart", e => { window.dragged = e.dataTransfer.getData("text/x-codebude-block"); }); });
  await mouse([move(from), down, move([from[0] + 20, from[1] + 5]), move(to), { type: "pause", duration: 200 }, up]);
  await until(() => window.dragged === "this.turnLeft(10);");
  console.log("ok      Firefox: blocks can be dragged");
  await run(() => { document.querySelector("codebude-ide").run(); });
  await until(() => /[1-9]/.test(document.querySelector("codebude-ide").state.frames));
  await mouse([move(await place(["#stage-full", ""])), down, up]);
  await until(() => { const r = document.querySelector("codebude-ide").shadowRoot, w = r.querySelector("#stage canvas").getBoundingClientRect().width; return (r.fullscreenElement?.id === "stage" || r.host.dataset.fullStage !== undefined) && Math.abs(w - Math.min(innerWidth, innerHeight * 4 / 3)) < 2; });
  await mouse([move(await place(["#stage .leave", ""])), down, up]);
  await until(() => !document.fullscreenElement && document.querySelector("codebude-ide").dataset.fullStage === undefined);
  console.log("ok      Firefox: the stage in full screen and back");
  await run(() => { document.querySelector("codebude-ide").stop(); document.querySelector("codebude-ide").command("new-picture"); });
  await until(() => document.querySelector("codebude-ide").shadowRoot.querySelector("dialog[open] #ok"));
  await run(() => { document.querySelector("codebude-ide").shadowRoot.querySelector("dialog[open] #ok").click(); });
  await until(() => document.querySelector("codebude-ide").shadowRoot.querySelector(".picture-editor"));
  await new Promise(r => setTimeout(r, 300));
  const [a, b] = await run(() => [[5.5, 5.5], [20.5, 5.5]].map(p => document.querySelector("codebude-ide").tool.view.toWindow(...p).map(Math.round)));
  await mouse([move(a), down, move(b), up]);
  await until(async () => {
    const ide = document.querySelector("codebude-ide");
    await ide.tool.flush();
    const name = Object.keys(ide.assets).find(f => f.endsWith("picture.png")), c = new OffscreenCanvas(48, 48).getContext("2d");
    c.drawImage(await createImageBitmap(new Blob([ide.assets[name]])), 0, 0);
    return c.getImageData(12, 5, 1, 1).data[3] === 255 && c.getImageData(12, 8, 1, 1).data[3] === 0;
  });
  console.log("ok      Firefox: painting a picture");
  if (process.env.GAME) {
    await send("browsingContext.navigate", { context, url: "file://" + process.env.GAME, wait: "complete" });
    await until(() => document.documentElement.dataset.ready !== undefined);
    await run(() => { document.querySelector("#start").click(); });
    await until(() => document.querySelector("canvas") && codebudePlayer.state === "running");
    console.log("ok      Firefox: an exported game from the disk");
  }
  code = 0;
} catch (e) { console.log("FAILED", e); }
firefox.kill();
await new Promise(r => firefox.once("exit", r));
fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(code);

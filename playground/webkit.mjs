// xvfb-run -a node playground/webkit.mjs: the full page and the embedded IDE in WebKit, Safari's engine (needs WebKitGTK with its WebDriver).
import { spawn } from "node:child_process";
import { serve } from "./server.mjs";
const server = await serve(0), base = `http://127.0.0.1:${server.address().port}`, port = 4455;
const driver = spawn("WebKitWebDriver", ["--port=" + port], { stdio: "ignore" });
const call = async (method, path, body) => {
  const { value } = await (await fetch(`http://127.0.0.1:${port}${path}`, { method, ...body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {} })).json();
  if (value?.error) throw new Error(value.message || value.error);
  return value;
};
for (let i = 0; ; i++) try { await call("GET", "/status"); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); }
let failed = 1, session = null;
try {
  const { sessionId, capabilities } = await call("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: process.env.WEBKIT ?? "/usr/lib/webkitgtk-6.0/MiniBrowser", args: ["--automation"] } } } });
  session = "/session/" + sessionId;
  console.log(capabilities.browserName, capabilities.browserVersion);
  await call("POST", session + "/timeouts", { script: 40000 });
  const run = f => call("POST", session + "/execute/async", { script: `const done = arguments[arguments.length - 1]; (${f})().then(done, e => done("ERROR " + (e.stack ?? e.message) + e.message));`, args: [] });
  /** Opening an example leads on to the page of its project. */
  const openExample = async path => {
    await call("POST", session + "/url", { url: base + path });
    for (let i = 0; !/projects/.test(await call("GET", session + "/url")); i++) {
      if (i > 100) throw new Error("no project");
      await new Promise(r => setTimeout(r, 100));
    }
  };
  await openExample("/app/#example=game");
  console.log("game     ", await run(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 300; i++) { if (f()) return; await wait(100); } throw new Error("never " + f + JSON.stringify(document.querySelector("codebude-ide")?.state) + document.body.innerText.slice(0, 300)); };
    await until(() => document.querySelector("codebude-ide")?.state.ready);
    const ide = document.querySelector("codebude-ide"), start = performance.now();
    await ide.run();
    const ms = Math.round(performance.now() - start);
    await wait(2500);
    const canvas = ide.shadowRoot.querySelector("#stage canvas"), copy = document.createElement("canvas"), g = copy.getContext("2d");
    copy.width = copy.height = 60;
    g.drawImage(canvas, 0, 0, 60, 60);
    const { status, frames, console: text } = ide.state;
    await ide.command("stage-full"); // without a click browsers refuse, so the stage fills the window
    await wait(300);
    const box = canvas.getBoundingClientRect(), fills = Math.abs(box.width - Math.min(innerWidth, innerHeight * 4 / 3)) < 2;
    if (!fills) throw new Error(`not full: ${box.width} x ${box.height} in ${innerWidth} x ${innerHeight}`);
    ide.stop();
    await wait(100);
    if (canvas.getBoundingClientRect().width === box.width) throw new Error("still full after the end");
    return [ms + " ms", status, frames, new Set(new Uint32Array(g.getImageData(0, 0, 60, 60).data.buffer)).size + " colours", text];
  }));
  await openExample("/app/#example=tests");
  console.log("tests    ", await run(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < 100 && !document.querySelector("codebude-ide")?.state.ready; i++) await wait(100);
    const ide = document.querySelector("codebude-ide"), results = new Promise(r => ide.addEventListener("codebude-tests", e => r(e.detail), { once: true }));
    await ide.test();
    const { passed, failed } = await results;
    ide.view = "classes";
    await wait(300);
    ide.setBreakpoints({ "Account.java": [9] });
    ide.test();
    for (let i = 0; i < 50 && !ide.state.paused; i++) await wait(100);
    return [passed, failed, ide.shadowRoot.querySelectorAll(".diagram .box").length + " boxes", ide.state.status];
  }));
  await openExample("/app/?editors#example=tiled");
  console.log("editors  ", await run(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 200; i++) { if (f()) return; await wait(50); } throw new Error("never " + f); };
    await until(() => document.querySelector("codebude-ide")?.state.ready && document.querySelector("codebude-ide").files["Level1.tmx"]);
    const ide = document.querySelector("codebude-ide"), root = ide.shadowRoot, out = [];
    const paint = async (x, y) => {
      const canvas = ide.tool.view.canvas, [clientX, clientY] = ide.tool.view.toWindow(x, y);
      for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerdown" ? 1 : 0, bubbles: true }));
      await ide.tool.flush();
    };
    ide.showFile("Level1.tmx");
    await until(() => root.querySelector(".map-editor"));
    await wait(300);
    const map = ide.files["Level1.tmx"];
    await paint(40, 40);
    if (ide.files["Level1.tmx"] === map) throw new Error("no tile");
    ide.command("undo");
    await wait(100);
    out.push("map");
    const picture = Object.keys(ide.assets).find(f => f.endsWith("Skeleton.png")), before = ide.assets[picture];
    ide.showFile(picture);
    await until(() => root.querySelector(".picture-editor"));
    await wait(300);
    await paint(3.5, 3.5);
    if (ide.assets[picture] === before || !(ide.assets[picture] instanceof Uint8Array)) throw new Error("no pixel");
    out.push("picture");
    ide.command("new-sound");
    await until(() => root.querySelector("dialog[open] #ok"));
    root.querySelector("dialog[open] #ok").click();
    await until(() => root.querySelector(".sound-editor"));
    out.push("sound");
    return out;
  }));
  if (process.env.GAME) {
    await call("POST", session + "/url", { url: "file://" + process.env.GAME });
    console.log("export   ", await run(async () => {
      const until = async f => { for (let i = 0; i < 200; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error("never " + f + document.body.innerText); };
      await until(() => document.documentElement.dataset.ready !== undefined);
      document.querySelector("#start").click();
      await until(() => document.querySelector("canvas"));
      return codebudePlayer.state;
    }));
  }
  const fs = await import("node:fs");
  if (process.argv[2]) fs.writeFileSync(process.argv[2], Buffer.from(await call("GET", session + "/screenshot"), "base64"));
  failed = 0;
} catch (e) { console.log("FAILED", e); }
if (session) await call("DELETE", session).catch(() => { });
driver.kill();
process.exit(failed);

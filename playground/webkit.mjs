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
  await call("POST", session + "/url", { url: base + "/app/#example=game" });
  console.log("game     ", await run(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 300; i++) { if (f()) return; await wait(100); } throw new Error("never " + f + JSON.stringify(document.querySelector("jaja-ide")?.state) + document.body.innerText.slice(0, 300)); };
    await until(() => document.querySelector("jaja-ide")?.state.ready);
    const ide = document.querySelector("jaja-ide"), start = performance.now();
    await ide.run();
    const ms = Math.round(performance.now() - start);
    await wait(2500);
    const canvas = ide.shadowRoot.querySelector("#stage canvas"), copy = document.createElement("canvas"), g = copy.getContext("2d");
    copy.width = copy.height = 60;
    g.drawImage(canvas, 0, 0, 60, 60);
    const { status, frames, console: text } = ide.state;
    ide.stop();
    return [ms + " ms", status, frames, new Set(new Uint32Array(g.getImageData(0, 0, 60, 60).data.buffer)).size + " colours", text];
  }));
  await call("POST", session + "/url", { url: base + "/app/#example=tests" });
  await call("POST", session + "/refresh", {});
  console.log("tests    ", await run(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < 100 && !document.querySelector("jaja-ide")?.state.ready; i++) await wait(100);
    const ide = document.querySelector("jaja-ide"), results = new Promise(r => ide.addEventListener("jaja-tests", e => r(e.detail), { once: true }));
    await ide.test();
    const { passed, failed } = await results;
    ide.view = "classes";
    await wait(300);
    ide.setBreakpoints({ "Account.java": [9] });
    ide.test();
    for (let i = 0; i < 50 && !ide.state.paused; i++) await wait(100);
    return [passed, failed, ide.shadowRoot.querySelectorAll(".diagram .box").length + " boxes", ide.state.status];
  }));
  const fs = await import("node:fs");
  if (process.argv[2]) fs.writeFileSync(process.argv[2], Buffer.from(await call("GET", session + "/screenshot"), "base64"));
  failed = 0;
} catch (e) { console.log("FAILED", e); }
if (session) await call("DELETE", session).catch(() => { });
driver.kill();
process.exit(failed);

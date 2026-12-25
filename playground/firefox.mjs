// node playground/firefox.mjs: the test page in the installed Firefox. It gets a script that uses the page and reports back.
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import { spawn } from "node:child_process"; import { serve } from "./server.mjs";
const inner = await serve(0), base = `http://127.0.0.1:${inner.address().port}`; let done; const result = new Promise(r => done = r);
const drive = async () => {
  const out = [], wait = ms => new Promise(r => setTimeout(r, ms)), tell = () => fetch("/report", { method: "POST", body: out.join("\n") });
  try {
    out.push(navigator.userAgent); for (let i = 0; !window.play?.state.ready; i++) { if (i > 200) throw new Error("never ready: " + document.getElementById("status")?.textContent); await wait(100); }
    for (const [n, ms] of [["First steps/Hello", 300], ["Scratch demos/saving", 600], ["Scratch demos/tiled", 3000], ["Scratch demos/donutIO", 3000], ["Scratch demos/shader", 2500], ["Scratch demos/ui", 2500], ["Scratch demos/shakespeare", 5000], ["Spielwerkstatt/q-07-testen", 2500]]) {
      play.open(n); await play.run(); const compiled = play.state.status; await wait(ms); const s = play.state, c = document.querySelector("canvas"); let colours = "";
      if (c) { const d = document.createElement("canvas"); d.width = d.height = 40; const x = d.getContext("2d"); x.drawImage(c, 0, 0, 40, 40); const p = new Uint32Array(x.getImageData(0, 0, 40, 40).data.buffer); colours = new Set(p).size + " colours"; }
      out.push(`${n}: ${s.status} | ${/\d+ ms/.exec(compiled)?.[0] ?? ""} ${colours} | ${s.console.trim().split("\n").slice(0, 2).join(" / ").slice(0, 160)}`); play.stop();
    }
    play.open("Spielwerkstatt/q-07-testen"); await play.test(); await wait(800); out.push("tests: " + play.state.console.trim().split("\n").at(-1));
  } catch (e) { out.push(String(e.stack ?? e)); } tell();
};
const outer = http.createServer(async (q, a) => {
  if (q.url === "/report") { let t = ""; for await (const c of q) t += c; a.end(); return done(t); }
  const r = await fetch(base + q.url); let b = Buffer.from(await r.arrayBuffer()); if (q.url === "/") b = Buffer.from(b.toString().replace("</body>", "") + `<script>(${drive})()</script>`);
  a.writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "application/octet-stream" }); a.end(b);
}).listen(0, "127.0.0.1", () => {
  const profile = fs.mkdtempSync(os.tmpdir() + "/jaja-firefox-"); fs.writeFileSync(profile + "/user.js", 'user_pref("browser.shell.checkDefaultBrowser", false); user_pref("datareporting.policy.dataSubmissionEnabled", false); user_pref("browser.startup.homepage_override.mstone", "ignore"); user_pref("webgl.force-enabled", true);\n');
  const p = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, `http://127.0.0.1:${outer.address().port}/`], { stdio: "ignore" });
  Promise.race([result, new Promise(r => setTimeout(r, 70000, "no answer from Firefox"))]).then(t => { console.log(t); p.once("exit", () => { fs.rmSync(profile, { recursive: true, force: true }); process.exit(); }); p.kill(); });
});

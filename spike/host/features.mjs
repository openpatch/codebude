// Draws all scenes in the browser and compares them with the desktop's frames.
import { serve } from "./server.mjs"; import { png } from "./node.mjs"; import { createRequire } from "node:module"; import fs from "node:fs";
const { chromium } = createRequire(new URL("../../../online-ide/package.json", import.meta.url))("playwright-core");
const s = await serve(0), b = await chromium.launch({ headless: true, args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") });
const refs = { true: "out/desk/feature", false: "../../scratch-for-java/examples/src/test/resources/parity/frames" };
for (const features of [false, true]) {
  const p = await b.newPage(); p.on("pageerror", e => console.log("PAGE ERROR", (e.stack ?? e.message).slice(0, 700))); p.on("console", m => m.type() === "error" && console.log("console:", m.text().slice(0, 700)));
  await p.goto(`http://127.0.0.1:${s.address().port}/host/features.html`); await p.waitForFunction(() => window.shots, null, { timeout: 8000 });
  const r = await p.evaluate(f => { try { return window.shots(f); } catch (e) { return { error: (e.stack ?? $N.str(e)).slice(0, 900) }; } }, features); if (r.error) console.log("ERROR", r.error);
  const dir = "out/web/" + (features ? "feature" : "core"); fs.mkdirSync(dir, { recursive: true });
  for (const n of fs.readdirSync(refs[features]).filter(f => f.endsWith(".png"))) {
    if (!r[n]) { console.log(n.padEnd(28), "NOT DRAWN"); continue; }
    const buf = Buffer.from(r[n].split(",")[1], "base64"); fs.writeFileSync(dir + "/" + n, buf); const x = png(buf), y = png(fs.readFileSync(refs[features] + "/" + n));
    if (x[0] !== y[0] || x[1] !== y[1]) { console.log(n, "size", x[0], x[1], y[0], y[1]); continue; }
    let any = 0, big = 0, max = 0; for (let i = 2; i < x.length; i++) { let d = 0; for (const k of [0, 8, 16]) d = Math.max(d, Math.abs((x[i] >> k & 255) - (y[i] >> k & 255))); any += d > 0; big += d > 32; max = Math.max(max, d); }
    const t = (x.length - 2) / 100; console.log(n.padEnd(28), "differs at all", (any / t).toFixed(2).padStart(6) + "%", " clearly", (big / t).toFixed(2).padStart(6) + "%", " max", max);
  }
}
await b.close(); s.close();

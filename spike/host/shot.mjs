// Tries the demo page: draws, breakpoint, stepping, changing a variable.
import { serve } from "./server.mjs"; import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../../../online-ide/package.json", import.meta.url))("playwright-core");
const s = await serve(0), b = await chromium.launch({ headless: true, args: ["--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 1660, height: 620 } });
p.on("pageerror", e => console.log("PAGE ERROR", e.message.slice(0, 600))); p.on("console", m => m.type() === "error" && console.log("console", m.text().slice(0, 600)));
await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction(() => window.jaja, null, { timeout: 5000 }); await p.waitForTimeout(2500); console.log("running:", await p.textContent("#info")); await p.screenshot({ path: "out/running.png" });
const at = async w => console.log(w.padEnd(22), await p.evaluate(() => { const f = jaja.D.frames.at(-1); return jaja.paused ? f.name + ":" + f.line + "  stack " + jaja.D.frames.length + "  before=" + f.scope().before?.[0]() + " x=" + f.self._x : "not paused"; }));
await p.click("#code div:nth-child(21)"); await p.waitForFunction(() => jaja.paused, null, { timeout: 4000 }); await at("breakpoint line 21");
await p.click("#over"); await at("step over"); await p.click("#over"); await at("step over");
await p.fill('[aria-label="this.speed"]', "25"); await p.press('[aria-label="this.speed"]', "Enter"); await p.screenshot({ path: "out/paused.png" }); console.log("speed is now", await p.evaluate(() => jaja.D.frames.at(-1).self._speed));
await p.click("#out"); await at("step out"); await p.click("#code div:nth-child(21)"); await p.click("#go"); await p.waitForTimeout(1200); console.log("continued:", await p.textContent("#info")); await b.close(); s.close();

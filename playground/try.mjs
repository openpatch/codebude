// node playground/try.mjs <example name or .java file> [milliseconds] [picture.png] [keys, e.g. "ArrowRight:800 Space"]: runs one program in the page
import { serve } from "./server.mjs"; import { chromium } from "playwright-core"; import fs from "node:fs";
const [, , what, ms = 1500, pic, keys] = process.argv;
setTimeout(() => { console.log("FROZEN"); process.exit(1); }, +ms + 25000); const s = await serve(0), b = await chromium.launch({ headless: true, args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") }), p = await b.newPage({ viewport: { width: 1700, height: 1000 } }); p.on("dialog", d => d.accept("1")); p.on("pageerror", e => console.log("PAGE ERROR", e.stack));
await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction(() => window.play?.state.ready, null, { timeout: 30000 });
await p.evaluate(async ([n, t, test]) => { if (t) { play.open("First steps/Hello"); play.set("Main.java", t); } else play.open(n); if (test) await play.test(); else await play.run(); }, [what, fs.existsSync(what) ? fs.readFileSync(what, "utf8") : null, !!process.env.TEST]);
for (const k of (keys ?? "").split(" ").filter(Boolean)) { const [key, t = 60] = k.split(":"); await p.keyboard.down(key); await p.waitForTimeout(+t); await p.keyboard.up(key); } await p.waitForTimeout(+ms); if (pic) await p.locator("canvas").screenshot({ path: pic, timeout: 3000 }).catch(() => console.log("no picture"));
const r = await p.evaluate(() => play.state); console.log(r.status + " " + r.frames + "\n" + r.console.slice(0, 1500)); process.exit();

// node playground/profile.mjs <example> [seconds]: where the time goes while a program runs in the page
import { serve } from "./server.mjs"; import { chromium } from "playwright-core"; 
const s = await serve(0), b = await chromium.launch({ headless: true, args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") }), p = await b.newPage({ viewport: { width: 1700, height: 1000 } });
await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction(() => window.play?.state.ready); await p.evaluate(async n => { play.open(n); await play.run(); }, process.argv[2]); await p.waitForTimeout(1000);
const c = await p.context().newCDPSession(p); await c.send("Profiler.enable"); await c.send("Profiler.start"); await p.waitForTimeout(1000 * (process.argv[3] ?? 3)); const { profile: f } = await c.send("Profiler.stop");
const self = {}, by = new Map(f.nodes.map(n => [n.id, n])); f.samples.forEach((id, i) => { const n = by.get(id), k = n.callFrame.functionName + ":" + n.callFrame.lineNumber; self[k] = (self[k] ?? 0) + f.timeDeltas[i] / 1000; });
console.log((await p.evaluate(() => play.state.frames))); for (const [k, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(v.toFixed(0).padStart(6) + " ms  " + k); process.exit();

// node host/compare.mjs <A|B> <scene:n>...: main-thread script time per game step, drawing included, same student code and browser.
import { serve } from "./server.mjs"; import { createRequire } from "node:module"; import fs from "node:fs";
const req = createRequire(new URL("../../../online-ide/package.json", import.meta.url)), { chromium } = req("playwright-core");
let shown = false; const [which, ...scenes] = process.argv.slice(2), ide = new URL("../../../online-ide/", import.meta.url).pathname;
let s, close, url;
if (which === "A") { s = await serve(0); url = `http://127.0.0.1:${s.address().port}/`; close = () => s.close(); }
else { const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js")); s = await createServer({ root: ide, configFile: false, logLevel: "error", server: { host: "127.0.0.1", port: 0 }, define: { APP_VERSION: '"t"', BUILD_DATE: '"t"' } }); await s.listen(); url = `http://127.0.0.1:${s.httpServer.address().port}/src/test/browser/scratch.html`; close = () => s.close(); }
const strip = f => fs.readFileSync(new URL("../java/bench/" + f, import.meta.url), "utf8").replace(/^package.*$|^import.*$/gm, "").replace("public class", "class");
const b = await chromium.launch({ headless: true, args: (process.env.GPU ?? "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu").split(" ") });
for (const sc of scenes) {
  const [scene, n] = sc.split(":"), p = await b.newPage({ viewport: { width: 1660, height: 900 } }), cdp = await p.context().newCDPSession(p); await cdp.send("Performance.enable");
  p.on("pageerror", e => console.log("PAGE ERROR", e.message.slice(0, 500)));
  await p.goto(url); let steps, t0;
  if (which === "A") { await p.waitForFunction(() => window.jaja, null, { timeout: 8000 }); await p.evaluate(([a, c]) => { jaja.H.setup$String$int$int$int(a, c, 960, 720); }, [scene, +n]); steps = () => p.evaluate(() => Number(jaja.H._game._game._tick)); }
  else { await p.waitForFunction(() => window.scratchTest, null, { timeout: 25000 });
    const src = `import org.openpatch.scratch.*;\nimport java.util.*;\npublic class Main {\n public static void main(String[] args) {\n  Window w = new Window(960, 720);\n  Stage s = new Stage();\n  for (int i = 0; i < ${n}; i++) {\n   s.add(new ${scene === "collide" ? "Ball" : "Mover"}(i));\n  }\n  w.setStage(s);\n }\n}\n${strip("Mover.java").replace("double before", "if (this.first) {\n runs++;\n if (runs % 5 == 0) System.out.println(runs);\n }\n double before").replace("private int speed;", "private int speed; private boolean first; static int runs = 0;").replace("this.setSize(40);", "this.setSize(40); this.first = i == 0;")}\n${strip("Ball.java")}`;
    await p.evaluate(x => scratchTest.start(x), src); steps = () => p.evaluate(() => { const x = scratchTest.snapshot(); if (x.error) throw new Error(x.exception + x.output); const l = (x.output ?? '').trim().split('\n'); window.clockSteps = x.steps; return Number(l.at(-1) || 0); }); }
  if (!shown) { shown = true; console.log(which, 'WebGL:', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })); }
  const metric = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
  t0 = Date.now(); for (let i = 0; i < 140 && !(await steps() > 10); i++) await p.waitForTimeout(250);
  const began = (Date.now() - t0) / 1000; await p.waitForTimeout(1500); const a = await metric(), x = await steps(), t = Date.now(); await p.waitForTimeout(3000); const c = await metric(), y = await steps(), sec = (Date.now() - t) / 1000;
  console.log(`${which} (run ${x}..${y}) ${sc.padEnd(12)} ${((c.ScriptDuration - a.ScriptDuration) * 1000 / (y - x)).toFixed(2)} ms script per step, ${((y - x) / sec).toFixed(0)} runs/s of each sprite, main thread busy ${((c.TaskDuration - a.TaskDuration) / sec * 100).toFixed(0)}%, running after ${began.toFixed(1)} s`);
  await p.screenshot({ path: `out/cmp-${which}-${scene}-${n}.png` }); await p.close();
}
await b.close(); await close(); process.exit(0);

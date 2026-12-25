// node host/speed.mjs <module> <plain|pausable> scene:n ...
import { N } from "./node.mjs"; import path from "node:path";
const [file, mode, ...scenes] = process.argv.slice(2); const J = await import(path.resolve(file));
const H = J.spike_Harness, D = J.$D; J.spike_SpikePlatform.install$();
const pausable = mode === "pausable"; const run = g => { let r; do r = g.next(); while (!r.done); return r.value; };
const tick = pausable ? () => run(H.tick$$$g()) : () => H.tick$();
if (!process.env.SKIP) for (const w of ["fib", "primes", "bubble", "shapes"]) { let best = 1e9, r; for (let i = 0; i < 8; i++) { D.fuel = 1e12; const t = performance.now(); r = pausable ? run(H.compute$String$$g(w)) : H.compute$String(w); best = Math.min(best, performance.now() - t); } console.log("compute", w, r, best.toFixed(2), "ms"); }
for (const s of scenes) {
  const [scene, n] = s.split(":"); H.setup$String$int$int$int(scene, +n, 960, 720); D.fuel = 1e12;
  for (let i = 0; i < 300; i++) tick();
  let t = performance.now(); for (let i = 0; i < 300; i++) tick(); const ms = (performance.now() - t) / 300;
  t = performance.now(); let items; for (let i = 0; i < 300; i++) items = H.drawList$();
  console.log(scene, n, "tick", ms.toFixed(3), "ms, drawList", ((performance.now() - t) / 300).toFixed(3), "ms, items", items, "state", H.checksum$());
}

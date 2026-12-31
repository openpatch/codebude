import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

let output = "";
const tasks = new Set();
globalThis.$N = {
  resources: new Map(), images: new Map(),
  out: s => { output += s + "\n"; },
  err: s => { output += s + "\n"; },
  write: (kind, s) => { output += s; },
  spawn(thread, gen) { tasks.add({ thread, gen, wake: 0 }); },
};
const J = await import(pathToFileURL(resolve(process.argv[2])).href);
J.$D.watch = false;
J.$D.fast = true;
J.Main.$clinit?.();
tasks.add({ gen: J.Main.main$String_A$$g([]), wake: 0 });

// Let blocked reads yield to the other endpoints, just like Jaja's Session.
const start = performance.now();
while (tasks.size && performance.now() - start < 5000) {
  for (const task of [...tasks]) {
    if (task.wake > performance.now()) continue;
    const step = task.gen.next();
    if (step.done) {
      if (task.thread) task.thread.alive = false;
      tasks.delete(task);
    } else task.wake = performance.now() + (step.value ?? 0);
  }
  await new Promise(resolve => setTimeout(resolve, 1));
}
assert.equal(tasks.size, 0, "main and all receivers finished");
assert.equal(output.trim(), "passed");
console.log("nrw network: ok");

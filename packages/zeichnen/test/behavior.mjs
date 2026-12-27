import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { create } from "../src/host.js";

let keyListener = null;
globalThis.window = {
  addEventListener(name, listener) { if (name === "keydown") keyListener = listener; },
  removeEventListener(name, listener) { if (name === "keydown" && keyListener === listener) keyListener = null; },
};
let output = "";
const session = {
  host: {
    resources: new Map(), images: new Map(),
    out: s => { output += s + "\n"; }, err: s => { output += s + "\n"; },
    write: (kind, s) => { output += s; },
  },
  paused: false,
  show() { throw new Error("headless host tried to show a screen"); },
  advance(task, ms = 40) {
    const start = performance.now();
    for (let i = 0; i < 100000; i++) {
      const step = task.gen.next();
      if (step.done) return true;
      if (typeof step.value === "number") { task.wake = performance.now() + step.value; return false; }
      if (performance.now() - start >= ms) return false;
    }
    throw new Error("callback did not finish");
  },
};
const part = create(session);
Object.assign(session.host, part.natives);
globalThis.$N = session.host;
const J = await import(pathToFileURL(resolve(process.argv[2])).href);
J.$D.watch = false;
J.$D.fast = true;
part.begin(J);
J.Main.$clinit?.();
const main = { name: "main", gen: J.Main.main$String_A$$g([]), frames: [], wake: 0 };
let mainDone = false, sent = false;
const start = performance.now();
const expectedKeys = String.fromCharCode(97, 10, 8, 127, 27, 9);
for (let i = 0; i < 600; i++) {
  const timestamp = performance.now();
  if (!mainDone && timestamp >= main.wake) mainDone = session.advance(main);
  part.frame(timestamp);
  if (!sent && keyListener && output.includes("ready")) {
    sent = true;
    for (const [key, ctrlKey = false] of [["a"], ["Enter"], ["Backspace"], ["Delete"], ["Escape"], ["Tab"], ["ArrowLeft"], ["x", true]]) {
      keyListener({ key, ctrlKey, altKey: false, target: null, preventDefault() {} });
    }
  }
  const repaintDone = part.inspect(2)?.operations.some(op => op === "drawLine 20 0 20 10 #0000ff");
  const imperativeDone = part.inspect(3)?.operations.some(op => op === "fillOval -1 0 4 4 #000000");
  const turtleDone = part.inspect(4)?.operations.some(op => op === "drawLine 20 20 20 15 #000000");
  if (mainDone && sent && J.Main._ticks >= 2 && J.Main._keys === expectedKeys && repaintDone && imperativeDone && turtleDone) break;
  if (performance.now() - start > 3000) break;
  await new Promise(resolve => setTimeout(resolve, 5));
}
part.end();
assert.ok(mainDone, "pausable main and warte finish");
assert.ok(sent, "keyboard listener was installed");
assert.ok(J.Main._ticks >= 2, "timer calls agiere repeatedly");
assert.equal(J.Main._keys, expectedKeys, "AWT key characters and ignored keys");
assert.ok(output.includes("ready\nmain-done "), "main output");
const baseFigure = output.indexOf("(1 | 1)"), childFigure = output.indexOf("(2 | 2)");
assert.ok(baseFigure >= 0 && childFigure > baseFigure, "KomplexeForm uses superclass-first method order");
assert.ok(part.inspect(2).operations.includes("drawLine 20 0 20 10 #0000ff"), "repaint during paint is not lost");
assert.ok(part.inspect(3).operations.includes("fillOval -1 0 4 4 #000000"), "static imperative drawing");
assert.ok(part.inspect(4).operations.includes("drawLine 20 20 20 15 #000000"), "persistent turtle drawing");
part.dispose();
console.log("zeichnen behavior: ok");

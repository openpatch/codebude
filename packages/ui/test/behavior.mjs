import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { create } from "../src/host.js";

let output = "";
const session = {
  host: {
    resources: new Map(), images: new Map(),
    out: s => { output += s + "\n"; }, err: s => { output += s + "\n"; },
    write: (kind, s) => { output += s; },
  },
  paused: false,
  show() {},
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
let mainDone = false;
const start = performance.now();
for (let i = 0; i < 600; i++) {
  const timestamp = performance.now();
  if (!mainDone && timestamp >= main.wake) mainDone = session.advance(main);
  part.frame(timestamp);
  if (mainDone && output.includes("ready")) break;
  if (performance.now() - start > 3000) break;
  await new Promise(resolve => setTimeout(resolve, 5));
}
part.end();

assert.ok(mainDone, "main finished");
assert.ok(output.includes("label: World"), "label text set and read back");
assert.ok(output.includes("field: abc"), "text field initial text");
assert.ok(output.includes("field after setText: def"), "text field setText");
assert.ok(output.includes("area: Line 1|Line 2"), "text area appendLine");
assert.ok(output.includes("list size: 3"), "list item count");
assert.ok(output.includes("list selection: b"), "list selection");
assert.ok(output.includes("button: Click"), "button label");
assert.ok(output.includes("window visible: true"), "window visible");
assert.ok(output.includes("window title: Test"), "window title");
assert.ok(output.includes("window title new: New"), "window title changed");
assert.ok(output.includes("cleared selection: -1:null"), "clear resets Java and host selection");
assert.equal(part.inspect(7)?.selected, -1, "clear resets the host selection cache");
assert.ok(output.includes("closed window visible: false"), "close is final and updates visibility");
assert.equal(part.inspect(8), null, "closed window is destroyed");
assert.equal(part.inspect(9), null, "closing a window destroys its components");

// ---- simulate user events by calling the Java host callbacks directly ----
const UiHost = J.ui_internal_UiHost;

// Simulate a button click: both the overridable method and the listener fire.
await runCallback(UiHost.click$int$$g ? UiHost.click$int$$g(6) : (function* () { UiHost.click$int(6); })());
// Simulate text changes in the field and the editable text area.
await runCallback(UiHost.text$int$$g ? UiHost.text$int$$g(3) : (function* () { UiHost.text$int(3); })());
await runCallback(UiHost.text$int$$g ? UiHost.text$int$$g(4) : (function* () { UiHost.text$int(4); })());
// Simulate a list selection change.
await runCallback(UiHost.select$int$int$$g ? UiHost.select$int$int$$g(5, 2) : (function* () { UiHost.select$int$int(5, 2); })());

// Run the frames to process any queued tasks.
for (let i = 0; i < 10; i++) part.frame(performance.now());

const result = J.Main.getResult$();
assert.ok(result.includes("clicks=11"), `button click: overridable (+1) and listener (+10), got: ${result}`);
assert.ok(result.includes("lastText=def"), `text field callback, got: ${result}`);
assert.ok(result.includes("lastAreaText=Area edited"), `text area override callback, got: ${result}`);
assert.ok(result.includes("areaChanges=11"), `text area override and listener callbacks, got: ${result}`);
assert.ok(result.includes("lastSelection=2"), `list selection callback, got: ${result}`);

part.dispose();
console.log("ui behavior: ok");

async function runCallback(gen) {
  const task = { name: "test", gen, frames: [], wake: 0 };
  session.advance(task);
}

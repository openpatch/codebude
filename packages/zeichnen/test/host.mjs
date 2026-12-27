import assert from "node:assert/strict";
import { create, keyChar } from "../src/host.js";

assert.equal(keyChar("a"), "a");
assert.equal(keyChar("Enter"), "\n");
assert.equal(keyChar("Tab"), "\t");
assert.equal(keyChar("Backspace"), "\b");
assert.equal(keyChar("Escape"), "\u001b");
assert.equal(keyChar("Delete"), "\u007f");
assert.equal(keyChar("ArrowLeft"), undefined);
assert.equal(keyChar("a", true), undefined);

const session = { host: {}, paused: false, show() {}, advance() { return true; } };
const part = create(session);
const n = part.natives, prefix = "zeichnen.internal.ZeichnenHost.";
const ordinary = n[prefix + "createSurface"](100, 80, false);
const persistent = n[prefix + "createSurface"](100, 80, true);
n[prefix + "drawLine"](ordinary, 1, 2, 3, 4, 255, 0, 0);
n[prefix + "drawRect"](ordinary, 5, 6, 7, 8, 0, 255, 0);
n[prefix + "fillRect"](ordinary, 5, 6, 0, 8, 0, 255, 0);
n[prefix + "drawOval"](ordinary, 1, 2, 3, 4, 0, 0, 255);
n[prefix + "fillOval"](ordinary, 1, 2, 3, 4, 0, 0, 255);
n[prefix + "drawPolyline"](ordinary, Int32Array.of(1, 2, 3), Int32Array.of(4, 5, 6), 3, 1, 2, 3);
n[prefix + "drawPolygon"](ordinary, Int32Array.of(1, 2, 3), Int32Array.of(4, 5, 6), 3, 1, 2, 3);
n[prefix + "fillPolygon"](ordinary, Int32Array.of(1, 2, 3), Int32Array.of(4, 5, 6), 3, 1, 2, 3);
n[prefix + "drawArc"](ordinary, 0, 0, 10, 20, 0, 90, 4, 5, 6);
n[prefix + "fillArc"](ordinary, 0, 0, 10, 20, 0, 90, 4, 5, 6);
n[prefix + "drawString"](ordinary, "hello", 7, 8, 9, 10, 11);
assert.deepEqual(part.inspect(ordinary).operations, [
  "drawLine 1 2 3 4 #ff0000",
  "drawRect 5 6 7 8 #00ff00",
  "fillRect 5 6 0 8 #00ff00",
  "drawOval 1 2 3 4 #0000ff",
  "fillOval 1 2 3 4 #0000ff",
  "drawPolyline (1|4) (2|5) (3|6) #010203",
  "drawPolygon (1|4) (2|5) (3|6) #010203",
  "fillPolygon (1|4) (2|5) (3|6) #010203",
  "drawArc 0 0 10 20 0 90 #040506",
  "fillArc 0 0 10 20 0 90 #040506",
  "drawString \"hello\" 7 8 #090a0b",
]);
n[prefix + "beginPaint"](ordinary);
assert.deepEqual(part.inspect(ordinary).operations, [], "ordinary repaint clears its layer");
n[prefix + "drawLine"](persistent, 1, 1, 2, 2, 0, 0, 0);
n[prefix + "beginPaint"](persistent);
assert.equal(part.inspect(persistent).operations.length, 1, "turtle repaint preserves strokes");
n[prefix + "endPaint"](persistent);
part.dispose();
console.log("zeichnen host: ok");

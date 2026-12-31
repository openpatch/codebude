import assert from "node:assert/strict";
import { create } from "../src/host.js";

// Headless: no DOM. The host records component state without creating elements.
const session = { host: {}, paused: false, show() {}, advance() { return true; } };
const part = create(session);
const n = part.natives, prefix = "ui.internal.UiHost.";

// ---- window lifecycle ----
const win = n[prefix + "createWindow"]("Test", 400, 300);
assert.equal(part.inspect(win).title, "Test");
assert.equal(part.inspect(win).width, 400);
assert.equal(part.inspect(win).visible, false);

n[prefix + "showWindow"](win);
assert.equal(part.inspect(win).visible, true);
assert.equal(part.active, true, "active while a window is visible");

n[prefix + "setTitle"](win, "Neu");
assert.equal(part.inspect(win).title, "Neu");

n[prefix + "hideWindow"](win);
assert.equal(part.inspect(win).visible, false);
assert.equal(part.active, false, "inactive when no window is visible");

// ---- label ----
const label = n[prefix + "createLabel"]("Hallo");
assert.equal(part.inspect(label).type, "label");
assert.equal(part.inspect(label).text, "Hallo");
n[prefix + "setText"](label, "Welt");
assert.equal(part.inspect(label).text, "Welt");
assert.equal(n[prefix + "getText"](label), "Welt");

// ---- button ----
const button = n[prefix + "createButton"]("Klick");
assert.equal(part.inspect(button).type, "button");
n[prefix + "setText"](button, "Neu");
assert.equal(part.inspect(button).text, "Neu");

// ---- text field ----
const field = n[prefix + "createTextField"]("abc", 20);
assert.equal(part.inspect(field).type, "textfield");
assert.equal(n[prefix + "getText"](field), "abc");
n[prefix + "setText"](field, "def");
assert.equal(n[prefix + "getText"](field), "def");

// ---- text area ----
const area = n[prefix + "createTextArea"](5, 30, false);
assert.equal(part.inspect(area).type, "textarea");
assert.equal(part.inspect(area).editable, false);
n[prefix + "setEditable"](area, true);
assert.equal(part.inspect(area).editable, true);
n[prefix + "setText"](area, "Zeile 1");
n[prefix + "appendLine"](area, "Zeile 2");
assert.equal(n[prefix + "getText"](area), "Zeile 1\nZeile 2");

// ---- list ----
const list = n[prefix + "createList"]();
assert.equal(part.inspect(list).type, "list");
n[prefix + "setItems"](list, ["a", "b", "c"]);
assert.deepEqual(part.inspect(list).items, ["a", "b", "c"]);
n[prefix + "setSelectedIndex"](list, 1);
assert.equal(part.inspect(list).selected, 1);
n[prefix + "setItems"](list, []);
assert.equal(part.inspect(list).selected, -1, "empty items clear the host selection");
n[prefix + "setItems"](list, ["x", "y"]);
assert.equal(part.inspect(list).selected, -1, "new items do not resurrect a cleared selection");

// ---- add to window ----
n[prefix + "addToWindow"](win, label);
n[prefix + "addToWindow"](win, button);
assert.equal(part.inspect(win).components.length, 2);

// ---- visibility ----
n[prefix + "setVisible"](label, false);
// (headless: no element, but the call must not throw)

// ---- destroy ----
n[prefix + "destroy"](button);
assert.equal(part.inspect(button), null);
assert.equal(part.inspect(win).components.length, 1, "destroy removes window bookkeeping");
n[prefix + "destroy"](win);
assert.equal(part.inspect(win), null);
assert.equal(part.inspect(label), null, "destroying a window destroys its components");

part.dispose();
console.log("ui host: ok");

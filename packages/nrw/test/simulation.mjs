import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { create } from "../src/classroom.js";

const prefix = "nrw.Classroom.";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(predicate, message) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 2000) throw new Error(message);
    await delay(2);
  }
}

const commands = [];
let runs = 0;
const request = async body => {
  if (body.join === true) return { run: `run-${++runs}` };
  const events = [];
  for (const command of body.commands ?? []) {
    commands.push(command);
    if (command.op === "listen" || command.op === "connect") events.push({ op: "ready", id: command.id });
    else if (command.op === "send") events.push({ op: "line", id: command.id, text: command.text });
  }
  return { events };
};
let output = "";
const host = {
  properties: {}, classroomNetwork: request,
  resources: new Map(), images: new Map(),
  out: text => { output += text + "\n"; }, err: text => { output += text + "\n"; },
  write: (kind, text) => { output += text; },
};
const part = create({ host });
Object.assign(host, part.natives);
globalThis.$N = host;
const id = host[prefix + "listen"](8000);
await waitFor(() => host[prefix + "status"](id) === 1, "listener did not open");

const random = Math.random;
Math.random = () => 0.25;
try {
  const J = await import(pathToFileURL(resolve(process.argv[2])).href);
  J.$D.watch = false;
  J.$D.fast = true;
  J.nrw_Main.$clinit?.();
  const gen = J.nrw_Main.main$String_A$$g
    ? J.nrw_Main.main$String_A$$g([])
    : (function* () { J.nrw_Main.main$String_A([]); })();
  const start = Date.now();
  for (;;) {
    const step = gen.next();
    if (step.done) break;
    if (Date.now() - start > 2000) throw new Error("Java bridge main did not finish");
    await delay(typeof step.value === "number" ? step.value : 0);
  }

  const sent = () => commands.filter(command => command.op === "send");
  await waitFor(() => sent().length >= 3, "simulated lines were not relayed");
  await delay(20);
  assert.deepEqual(sent().map(command => command.text), ["delayed", "second", "first"]);
  assert.ok(output.includes("read1=delayed"), output);
  assert.ok(output.includes("read2=second"), output);
  assert.ok(output.includes("read3=first"), output);
} finally {
  Math.random = random;
  part.end();
  await delay(30);
}

console.log("nrw Java classroom bridge: ok");

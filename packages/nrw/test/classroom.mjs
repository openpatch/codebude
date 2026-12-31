import assert from "node:assert/strict";
import { create } from "../src/classroom.js";

const prefix = "nrw.Classroom.";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(predicate, message) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 1500) throw new Error(message);
    await delay(2);
  }
}

async function harness() {
  const commands = [];
  let runs = 0;
  const request = async body => {
    if (body.join === true) return { run: `run-${++runs}` };
    const events = [];
    for (const command of body.commands ?? []) {
      commands.push(command);
      if (command.op === "listen" || command.op === "connect") events.push({ op: "ready", id: command.id });
    }
    return { events };
  };
  const part = create({ host: { classroomNetwork: request, properties: {} } });
  const n = part.natives;
  const id = n[prefix + "listen"](8000);
  await waitFor(() => n[prefix + "status"](id) === 1, "classroom listener did not open");
  const sent = () => commands.filter(command => command.op === "send");
  return {
    commands, n, id, sent,
    async close() {
      part.end();
      await delay(30);
    },
  };
}

// Loss and delay are applied by the sending bridge, and close follows queued lines.
{
  const h = await harness();
  try {
    h.n[prefix + "send"](h.id, "dropped", 0, 1, false);
    await delay(20);
    assert.equal(h.sent().length, 0, "loss probability one drops the line");

    h.n[prefix + "send"](h.id, "delayed", 40, 0, false);
    await delay(10);
    assert.equal(h.sent().length, 0, "a delayed line is not sent immediately");
    await waitFor(() => h.sent().some(command => command.text === "delayed"), "delayed line was not sent");

    h.n[prefix + "send"](h.id, "before-close", 40, 0, false);
    h.n[prefix + "close"](h.id);
    await waitFor(() => h.commands.some(command => command.op === "close"), "close was not relayed");
    const operations = h.commands.filter(command => command.op === "send" || command.op === "close");
    assert.deepEqual(operations.map(command => command.op === "close" ? "close" : command.text),
      ["delayed", "before-close", "close"], "close follows accepted lines");
  } finally {
    await h.close();
  }
}

// Reordering is deterministic with a fixed random source and happens only once.
{
  const random = Math.random;
  Math.random = () => 0.25;
  const h = await harness();
  try {
    h.n[prefix + "send"](h.id, "first", 0, 0, true);
    h.n[prefix + "send"](h.id, "second", 0, 0, true);
    await waitFor(() => h.sent().length >= 2, "reordered lines were not sent");
    assert.deepEqual(h.sent().map(command => command.text), ["second", "first"]);
  } finally {
    Math.random = random;
    await h.close();
  }
}

console.log("nrw classroom simulation: ok");

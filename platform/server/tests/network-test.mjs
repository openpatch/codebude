// Separate signed-in browsers running the NRW classes in the same assignment.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-network-"));
const data = new Data(folder), app = fileURLToPath(new URL("../../../packages/ide/dist/app", import.meta.url));
const server = createServer({ data, app, setupCode: "setup" });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const errors = [];

async function page() {
  const p = await browser.newPage({ locale: "en-US" });
  p.setDefaultTimeout(12000);
  p.on("pageerror", e => errors.push(e.message));
  return p;
}
async function call(p, address, body) {
  const answer = await p.request.fetch(base + "api/" + address, { method: body ? "POST" : "GET", data: body });
  assert.equal(answer.status(), 200, address);
  return answer.json();
}
async function ready(p, id) {
  await p.goto(base + "tasks/" + id);
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
}
async function run(p, code) {
  await p.evaluate(source => {
    const ide = document.querySelector("codebude-ide");
    ide.setFile("Main.java", source);
    ide.run();
  }, "import nrw.*;\npublic class Main { public static void main(String[] args) throws Exception {\n" + code + "\n}}");
}
async function printed(p, text) {
  try {
    await p.waitForFunction(t => document.querySelector("codebude-ide").state.console.includes(t), text);
  } catch (e) {
    console.error(await p.evaluate(() => document.querySelector("codebude-ide").state.console), errors);
    throw e;
  }
}

try {
  const teacher = await page(), alice = await page(), bob = await page();
  await call(teacher, "setup", { code: "setup", school: "Example", name: "Teacher", password: "password-t" });
  const room = (await call(teacher, "classes", { name: "10a" })).id;
  const { code } = await call(teacher, "classes/" + room);
  for (const p of [alice, bob]) await call(p, "join", { code });
  const { id } = await call(teacher, `classes/${room}/tasks`, {
    title: "Network", published: true, libraries: ["nrw"], files: { "Main.java": "public class Main {}" },
  });
  await ready(teacher, id);
  const panel = teacher.locator("#panel");
  const option = panel.getByLabel("Enable classroom networking");
  assert.equal(await option.isChecked(), false);
  const save = async enabled => {
    await option.setChecked(enabled);
    const response = teacher.waitForResponse(r => r.url().endsWith("/api/tasks/" + id) && r.request().method() === "PUT");
    await panel.getByRole("button", { name: "Save", exact: true }).click();
    assert.equal((await response).status(), 200);
  };
  await ready(alice, id);
  await alice.locator("#panel .network").waitFor({ state: "attached" });
  assert.equal(await alice.locator("#panel .network").isVisible(), false);
  await save(true);
  await panel.locator(".network").waitFor();
  await ready(bob, id);
  await alice.locator("#panel .network").waitFor();
  const address = async p => (await p.locator("#panel .network").textContent()).match(/10\.\d+\.\d+\.\d+/)[0];
  const host = await address(alice), client = await address(bob);
  assert.notEqual(host, client);

  await run(alice, `Server server = new Server(8000) {
    public void processNewConnection(String ip, int port) { System.out.println("joined " + ip); }
    public void processMessage(String ip, int port, String text) { send(ip, port, "echo " + text); }
    public void processClosingConnection(String ip, int port) { System.out.println("left " + ip); }
  };
  System.out.println("open " + server.isOpen());
  while (server.isOpen()) Thread.sleep(20);
  System.out.println("closed");`);
  await printed(alice, "open true");
  await run(bob, `Connection c = new Connection("${host}", 8000);
    c.send("hello");
    System.out.println(c.receive());
    c.close();`);
  await printed(bob, "echo hello");
  await printed(alice, "joined " + client);
  await printed(alice, "left " + client);

  await run(bob, `Client c = new Client("${host}", 8000) {
    public void processMessage(String text) { System.out.println(text); }
  };
  c.send("again");
  while (c.isConnected()) Thread.sleep(20);
  System.out.println("disconnected");`);
  await printed(bob, "echo again");
  await save(false);
  await printed(alice, "closed");
  await printed(bob, "disconnected");
  // Assign the shipped example without editing any Java.
  await teacher.goto(base + `classes/${room}/tasks/new?from=example+messenger&title=Messenger`);
  await panel.getByLabel("Students can see the task").check();
  await option.check();
  const created = teacher.waitForResponse(r => r.url().endsWith(`/api/classes/${room}/tasks`) && r.request().method() === "POST");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  const chat = await (await created).json();
  const start = async (p, name) => {
    await ready(p, chat.id);
    await address(p);
    await p.evaluate(() => document.querySelector("codebude-ide").run());
    await p.locator("#stage input").first().fill(name);
  };
  await start(alice, "Alice");
  await alice.getByRole("button", { name: "Host chat" }).click();
  await alice.locator("#stage textarea").waitFor();
  await start(bob, "Bob");
  await bob.locator("#stage input").last().fill(await address(alice));
  await bob.getByRole("button", { name: "Join chat" }).click();
  await bob.locator("#stage textarea").waitFor();
  for (const [sender, receiver, text] of [[bob, alice, "Hi"], [alice, bob, "Hello"]]) {
    await sender.locator("#stage input").fill(text);
    await sender.locator("#stage").getByRole("button", { name: "Send", exact: true }).click();
    await receiver.waitForFunction(t => document.querySelector("codebude-ide").shadowRoot.querySelector("#stage textarea").value.endsWith(t), text);
  }
  assert.deepEqual(errors, []);
  console.log("ok      classroom connections, callbacks and teacher revocation");
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
  data.close();
  fs.rmSync(folder, { recursive: true, force: true });
}

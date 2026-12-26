// node playground/live-test.mjs [folder for pictures]: the solution of a task beside what students get, and the live view while a class works.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { Data } from "../packages/server/src/data.js";
import { createServer } from "../packages/server/src/server.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), shots = process.argv[2], folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-live-"));
const problems = [], data = new Data(folder), server = createServer({ data, app: path.join(root, "packages/ide/dist/app"), setupCode: "letmein", log: { error: e => problems.push(e) } });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), pages = {};
let failed = 0;
async function check(name, job) {
  if (failed) return;
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 12).join("\n"));
    for (const n in pages) await pages[n].screenshot({ path: `playground/build-live-${n}.png` }).catch(() => { });
  }
}
const ask = (p, method, address, body) => p.evaluate(async ([method, address, body]) => {
  const a = await fetch("/api/" + address, { method, ...method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) } }), value = await a.json();
  if (!a.ok) throw new Error(`${method} ${address}: ${value.error}`);
  return value;
}, [method, address, body]);
const enter = async (name, address, body) => {
  const p = pages[name] = await (await browser.newContext({ locale: "en-US", viewport: { width: 1300, height: 860 } })).newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", e => problems.push(`${name}: ${e.stack ?? e.message}`));
  await p.goto(base);
  p.answer = await ask(p, "POST", address, body);
  await p.goto(base);
  return p;
};
const picture = (p, name) => shots && p.screenshot({ path: `${shots}/${name}.png` });
const button = (p, name, box = "#panel") => p.locator(box).getByRole("button", { name, exact: true }).first().click();
const toast = (p, part) => p.waitForFunction(part => document.getElementById("toast").textContent.includes(part), part);
const ready = p => p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const files = p => p.evaluate(() => document.querySelector("codebude-ide").files);
const set = (p, file, text) => p.evaluate(([f, t]) => document.querySelector("codebude-ide").setFile(f, t), [file, text]);
const until = async (job, what) => { for (let i = 0; !await job(); i++) {
  assert.ok(i < 120, what);
  await new Promise(done => setTimeout(done, 100));
} };

const teacher = await enter("teacher", "setup", { code: "letmein", school: "Lake School", name: "Ms Lake", password: "password-t" });
const room = (await ask(teacher, "POST", "classes", { name: "10a" })).id, { code } = await ask(teacher, "GET", `classes/${room}`);
let task;

for (const [type, name, file] of [["java", "Java", "Account.java"], ["python", "Python", "numbers_tools.py"], ["scratch", "Scratch", "Bunny.java"]]) await check(`${name}: the ready solution passes all tests, and is only on its side`, async () => {
  await teacher.goto(`${base}classes/${room}/tasks/new?from=test+${type}&title=${name}`);
  await ready(teacher);
  const before = (await files(teacher))[file];
  assert.match(before, /TODO/);
  await button(teacher, "Check with the solution");
  await teacher.waitForSelector("#panel .outcome .passed", { timeout: 60000 });
  assert.match(await teacher.locator("#panel .outcome").textContent(), /All \d tests pass/);
  assert.equal(await teacher.locator("#panel .sides [aria-pressed=true]").textContent(), "Solution");
  assert.doesNotMatch((await files(teacher))[file], /TODO/);
  assert.equal(await teacher.evaluate(() => document.querySelector("codebude-ide").cursor?.file), file);
  if (type === "java") await picture(teacher, "solution");
  await button(teacher, "What students get");
  assert.equal((await files(teacher))[file], before);
  assert.equal(await teacher.locator(`#panel .roles label:has-text("${file} (with solution)")`).count(), 1);
});
await check("a solution written beside the task: what is shared, what is new, a wrong one; saved and opened again", async () => {
  await teacher.goto(`${base}classes/${room}/tasks/new?from=test+java&title=Account`);
  await ready(teacher);
  await button(teacher, "Solution");
  const good = (await files(teacher))["Account.java"];
  await set(teacher, "Account.java", good.replace("balance += amount", "balance -= amount"));
  await set(teacher, "Helper.java", "class Helper { }\n");
  const test = (await files(teacher))["AccountTest.java"];
  await set(teacher, "AccountTest.java", test + "// more\n");
  assert.equal(await teacher.locator('#panel .roles label:has-text("Helper.java") select').inputValue(), "teacher");
  await button(teacher, "Check with the solution");
  await teacher.waitForSelector("#panel .outcome .failed", { timeout: 60000 });
  assert.match(await teacher.locator("#panel .outcome").textContent(), /of 3 tests fail.*expected/s);
  await set(teacher, "Account.java", good);
  await button(teacher, "What students get");
  const start = await files(teacher);
  assert.match(start["Account.java"], /TODO/);
  assert.match(start["AccountTest.java"], /\/\/ more/, "a test is the same on both sides");
  await set(teacher, "Main.java", start["Main.java"].replace("80", "90"));
  await button(teacher, "Solution");
  assert.match((await files(teacher))["Main.java"], /90/);
  await teacher.locator("#panel").getByLabel("Students can see the task").check();
  await button(teacher, "Save");
  await toast(teacher, "The task is saved");
  task = teacher.url().split("/").at(-1);
  const kept = await ask(teacher, "GET", `tasks/${task}`);
  assert.deepEqual([Object.keys(kept.solution.files), kept.roles], [["Account.java"], { "AccountTest.java": "hidden", "Helper.java": "teacher" }]);
  assert.match(kept.files["Main.java"], /90/);
  await teacher.reload();
  await ready(teacher);
  assert.match((await files(teacher))["Account.java"], /TODO/);
  await button(teacher, "Solution");
  assert.equal((await files(teacher))["Account.java"], good);
  // into the library, where it is a file in solution/
  await button(teacher, "Put into the library");
  await toast(teacher, "In the library: java/account");
  assert.equal((await ask(teacher, "GET", "library/task?path=java/account")).solution.files["Account.java"], good);
});
await check("a task from an example with pictures can be saved, also after changing sides", async () => {
  await teacher.goto(`${base}classes/${room}/tasks/new?from=example+game&title=Game`);
  await ready(teacher);
  await button(teacher, "Solution");
  await button(teacher, "What students get");
  await button(teacher, "Save");
  await toast(teacher, "Students do not see it yet");
  const kept = await ask(teacher, "GET", `tasks/${teacher.url().split("/").at(-1)}`);
  assert.equal(kept.solution, undefined);
  await button(teacher, "Put into the library");
  await toast(teacher, "In the library");
});

let mia, tom;
const tile = name => teacher.locator(".tile", { hasText: name });
await check("live: who has not begun; and somebody begins, without loading the page again", async () => {
  mia = await enter("mia", "join", { code });
  tom = await enter("tom", "join", { code });
  await teacher.goto(base + "classes/" + room);
  await teacher.locator(".overview thead a.live").first().click();
  await teacher.waitForURL(`${base}live/${task}`);
  await teacher.waitForSelector(".tile.open >> nth=1");
  assert.equal(await teacher.title(), "Account – Codebude");
  await mia.goto(`${base}tasks/${task}`);
  await ready(mia);
  assert.match(await mia.locator("#panel").textContent(), /Your teacher can see your progress/);
  await tile(mia.answer.user.name).and(teacher.locator(".working")).waitFor();
  assert.equal(await teacher.locator(".tile.open").count(), 1);
});
await check("the tests of the student, and what has changed since", async () => {
  await set(mia, "Account.java", (await files(mia))["Account.java"].replace("// TODO", "balance += amount;"));
  await mia.evaluate(() => void document.querySelector("codebude-ide").test());
  await tile(mia.answer.user.name).locator("small", { hasText: "of 3 tests" }).waitFor();
  assert.doesNotMatch(await tile(mia.answer.user.name).textContent(), /changed since/);
  await set(mia, "Main.java", "// hello\n" + (await files(mia))["Main.java"]);
  await tile(mia.answer.user.name).locator("text=changed since").waitFor();
});
await check("her work, as she writes it; what the teacher tries out is not overwritten and not kept", async () => {
  await tile(mia.answer.user.name).click();
  await teacher.waitForURL(`${base}live/${task}/${mia.answer.user.id}`);
  await ready(teacher);
  assert.match((await files(teacher))["Main.java"], /^\/\/ hello/);
  await teacher.waitForTimeout(500);
  await set(mia, "Main.java", (await files(mia))["Main.java"].replace("hello", "good morning"));
  await set(mia, "New.java", "class New { }\n");
  await until(async () => /good morning/.test((await files(teacher))["Main.java"]) && (await files(teacher))["New.java"], "the new text does not come");
  await picture(teacher, "live-work");
  await set(teacher, "New.java", "class New { int tried; }\n");
  await set(mia, "Main.java", (await files(mia))["Main.java"].replace("morning", "evening"));
  await teacher.waitForSelector("#panel .notice:has-text('has changed something')");
  assert.match((await files(teacher))["New.java"], /tried/);
  await button(teacher, "Show it");
  assert.match((await files(teacher))["Main.java"], /evening/);
  assert.doesNotMatch((await files(teacher))["New.java"], /tried/);
  // a deleted file goes here as well
  await mia.evaluate(() => {
    const ide = document.querySelector("codebude-ide"), { files } = ide;
    ide.showFile("New.java");
    return files["New.java"];
  });
  mia.evaluate(() => { document.querySelector("codebude-ide").command("remove"); });
  await mia.locator("codebude-ide dialog #ok").click();
  await until(async () => !((await files(teacher))["New.java"]), "the file is still there");
  assert.equal((await files(mia))["New.java"], undefined);
  assert.equal((await ask(mia, "GET", "projects")).length, 1);
});
await check("handed in, quiet for a while, gone; only some of them", async () => {
  await mia.locator("#panel").getByRole("button", { name: "Hand in", exact: true }).click();
  await toast(mia, "Handed in");
  await tom.goto(`${base}tasks/${task}`);
  await ready(tom);
  await until(() => data.get("SELECT count(*) AS n FROM projects WHERE task = ?", task).n === 2, "Tom's work does not arrive");
  data.run("UPDATE projects SET received = received - ? WHERE user = ?", 8 * 6e4, tom.answer.user.id);
  await button(teacher, "Live view");
  await teacher.waitForSelector(".tile.new");
  await tile(tom.answer.user.name).and(teacher.locator(".quiet", { hasText: "no change for 8 min" })).waitFor();
  await picture(teacher, "live");
  await teacher.locator(".chips button", { hasText: "No change" }).click();
  assert.equal(await teacher.locator(".tile").count(), 1);
  await teacher.locator(".chips button", { hasText: "Everybody" }).click();
  data.run("UPDATE projects SET received = received - ? WHERE user = ?", 80 * 6e4, tom.answer.user.id);
  await teacher.waitForSelector(".tile.away");
  await teacher.locator(".tile.new").click();
  await teacher.waitForURL(/\/submissions\//);
  await mia.goto(`${base}live/${task}`);
  await mia.waitForSelector("text=This does not exist any more");
});
await check("a whole class, on a phone and dark", async () => {
  const members = await ask(teacher, "POST", `classes/${room}/students`, { count: 26 });
  members.slice(0, 18).forEach((m, i) => data.run("INSERT INTO projects (id, user, task, name, time, rev, received, progress) VALUES ('x', ?, ?, 'x', ?, 1, ?, ?)", m.id, task, Date.now(), Date.now() - i * 5e4, i % 3 ? JSON.stringify({ passed: i % 4, all: 3, at: Date.now() - (i % 2 ? -1 : 1e7) }) : null));
  await teacher.goto(`${base}live/${task}`);
  await teacher.waitForSelector(".tile >> nth=27");
  await teacher.waitForSelector(".tile.ready:has-text('not handed in')");
  await picture(teacher, "live-class");
  await teacher.setViewportSize({ width: 390, height: 800 });
  await teacher.emulateMedia({ colorScheme: "dark" });
  await teacher.reload();
  await teacher.waitForSelector(".tile >> nth=27");
  await picture(teacher, "live-phone");
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
await browser.close();
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true, force: true });
if (problems.length) console.log("problems:", problems);
console.log(failed || problems.length ? "failed" : "all fine");
process.exit(failed || problems.length ? 1 : 0);

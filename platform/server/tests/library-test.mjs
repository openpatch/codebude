// node platform/server/tests/library-test.mjs [folder for pictures]: the task library in the browser: a new task, folders, assigning, newer versions, git beside it.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const root = fileURLToPath(new URL("../../../", import.meta.url)), shots = process.argv[2], folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-library-page-"));
const problems = [], data = new Data(path.join(folder, "data")), server = createServer({ data, app: path.join(root, "packages/ide/dist/app"), setupCode: "letmein", log: { error: e => problems.push(e) } });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch();
const context = await browser.newContext({ locale: "en-US", viewport: { width: 1300, height: 860 }, permissions: ["clipboard-read", "clipboard-write"] }), p = await context.newPage();
p.setDefaultTimeout(9000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
p.on("console", m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); });
let failed = 0;
async function check(name, job) {
  if (failed) return;
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 12).join("\n"));
    await p.screenshot({ path: "playground/build-library.png" }).catch(() => { });
  }
}
const ask = (method, address, body) => p.evaluate(async ([method, address, body]) => {
  const a = await fetch("/api/" + address, { method, ...method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) } }), value = await a.json();
  if (!a.ok) throw new Error(`${method} ${address}: ${value.error}`);
  return value;
}, [method, address, body]);
const picture = name => shots && p.screenshot({ path: `${shots}/${name}.png` });
const button = (text, box = ".page") => p.locator(box).getByRole("button", { name: text, exact: true }).first().click();
const toast = part => p.waitForFunction(part => document.getElementById("toast").textContent.includes(part), part);
const ready = () => p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const field = (label, box = "#panel") => p.locator(box).getByLabel(label);
const here = path.join(folder, "here"), git = async (...args) => (await promisify(execFile)("git", args, { cwd: fs.existsSync(here) ? here : folder, env: { PATH: process.env.PATH, HOME: folder, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_AUTHOR_NAME: "L", GIT_AUTHOR_EMAIL: "l@example.org", GIT_COMMITTER_NAME: "L", GIT_COMMITTER_EMAIL: "l@example.org" } })).stdout;

await p.goto(base);
await ask("POST", "setup", { code: "letmein", school: "Lake School", name: "Ms Lake", password: "password-t" });
const room = (await ask("POST", "classes", { name: "10a" })).id;
await ask("POST", "classes", { name: "10b" });

await check("an empty library; a new task with tests goes into a folder", async () => {
  await p.goto(base);
  await p.locator("nav a", { hasText: "Library" }).click();
  await p.waitForURL(base + "library");
  await p.waitForSelector("text=Nothing here yet");
  await button("New task …");
  await p.locator("dialog").getByLabel("Title").fill("Add: two numbers");
  await button("Edit task", "dialog");
  await ready();
  assert.equal(await p.locator("#panel").getByText("Students can see the task").count(), 0);
  await field("What to do (Markdown)").fill("Write **add**.");
  await button("Save", "#panel");
  await toast("Saved in the library");
  assert.equal(await field("Folder in the library").inputValue(), "java/add-two-numbers");
  assert.equal(p.url(), base + "library/task?path=java%2Fadd-two-numbers");
  await field("Folder in the library").fill("java/first steps/add");
  await button("Save", "#panel");
  await p.waitForURL(base + "library/task?path=java%2Ffirst+steps%2Fadd");
  await picture("library-task");
  await p.reload();
  await ready();
  assert.equal(await field("Title").inputValue(), "Add: two numbers");
  const { roles, text } = await ask("GET", "library/task?path=java/first%20steps/add");
  assert.equal(text, "Write **add**.");
  assert.ok(Object.values(roles).includes("hidden"));
  await field("Folder in the library").fill("../x");
  await button("Save", "#panel");
  await toast("This folder name does not work");
  await field("Folder in the library").fill("java/first steps/add");
});
await check("for two classes at once, with an end", async () => {
  await button("Assign …", "#panel");
  const box = p.locator("dialog");
  await box.getByLabel("10a").check();
  await box.getByLabel("10b").check();
  await box.getByLabel("Ends").fill("2099-01-02T10:00");
  await picture("library-assign");
  await button("Assign", "dialog");
  await toast("Assigned: 10a, 10b");
  const { tasks } = await ask("GET", `classes/${room}`);
  assert.deepEqual([tasks.length, tasks[0].published, tasks[0].title, new Date(tasks[0].due).getFullYear()], [1, true, "Add: two numbers", 2099]);
  await button("Back", "#panel");
  await p.waitForSelector(".library li:has-text('in 10a, 10b'), .library li:has-text('in 10b, 10a')");
});
await check("git: a key, the address to copy, a push; the page has it", async () => {
  await button("Work with git …");
  await p.locator("dialog").getByLabel("Name, such as Laptop").fill("Laptop");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".keys li:has-text('Laptop')");
  const [key, clone] = await p.locator("dialog .copied code").allTextContents();
  await picture("library-git");
  await p.locator("dialog .copied button").nth(1).click();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), clone);
  assert.equal(clone, `git clone ${base.replace("//", "//git@")}git/library.git codebude`);
  await button("Close", "dialog");
  await git("clone", "--quiet", clone.split(" ")[2].replace("git@", `git:${key}@`), "here");
  const put = (at, text) => {
    fs.mkdirSync(path.dirname(path.join(here, at)), { recursive: true });
    fs.writeFileSync(path.join(here, at), text);
  };
  for (let i = 1; i <= 9; i++) {
    put(`python/loops/task-${i}/task.md`, `# Loop ${i}\n\nCount.`);
    put(`python/loops/task-${i}/start/main.py`, `print(${i})\n`);
  }
  put("python/loops/task-1/solution/main.py", "print(2)\n");
  put("python/loops/task-2/tests/main.py", "print(3)\n");
  put("java/first steps/add/task.md", "---\ntitle: Add two numbers\ntype: java\nlibraries: junit\n---\n\nWrite **add** well.\n");
  await git("add", "-A");
  await git("commit", "--quiet", "-m", "more");
  await git("push", "--quiet", "origin", "main");
  await p.reload();
  await p.waitForSelector(".library li:nth-child(9)");
  assert.deepEqual(await p.locator(".library h2").allTextContents(), ["java/first steps", "python/loops"]);
  await p.waitForSelector(".library li:has-text('10a') small:has-text('older version in')");
  await p.waitForSelector(".library li:has-text('Loop 2') small:has-text('does not count')");
  assert.equal(await p.locator(".library li:has-text('Loop 1') small.over").count(), 0, "a solution of the same name is no problem");
  await picture("library");
  await p.locator(".page .search").fill("loop 7");
  assert.equal(await p.locator(".library li").count(), 1);
});
await check("the class tells of the newer version, and takes it over", async () => {
  await p.goto(base + "classes/" + room);
  await p.waitForSelector(".overview thead small:has-text('newer version in the library')");
  await p.click(".overview thead a");
  await ready();
  await p.waitForSelector("#panel .notice:has-text('newer version')");
  await picture("library-newer");
  await button("Take over", "#panel");
  await button("Take over", "dialog");
  await p.waitForFunction(() => document.querySelector("#panel input")?.value === "Add two numbers");
  assert.equal(await p.locator("#panel .notice:has-text('newer version')").count(), 0);
  await ready();
  // and changes of the class go back
  await field("What to do (Markdown)").fill("Best text.");
  await button("Save changes there, too", "#panel");
  await toast("Save the task first");
  await button("Save", "#panel");
  await toast("The task is saved");
  await button("Save changes there, too", "#panel");
  await toast("In the library: java/first steps/add");
  assert.match(await git("pull", "--quiet", "origin", "main") + fs.readFileSync(path.join(here, "java/first steps/add/task.md"), "utf8"), /Best text\./);
});
await check("changed on both sides: it asks before writing over", async () => {
  await p.goto(base + "library/task?path=" + encodeURIComponent("python/loops/task-7"));
  await ready();
  fs.writeFileSync(path.join(here, "python/loops/task-7/start/main.py"), "print('pushed')\n");
  await git("commit", "--quiet", "-am", "7");
  await git("push", "--quiet", "origin", "main");
  await field("What to do (Markdown)").fill("From the browser");
  await button("Save", "#panel");
  await p.waitForSelector("dialog[open] h1:has-text('Changed in the meantime')");
  await button("Cancel", "dialog");
  assert.match((await ask("GET", "library/task?path=python/loops/task-7")).files["main.py"], /pushed/);
  await button("Save", "#panel");
  await button("Write over it", "dialog");
  await toast("Saved in the library");
  assert.equal((await ask("GET", "library/task?path=python/loops/task-7")).text, "From the browser");
});
await check("a task of the library as the beginning of one for a class; deleting; what does not exist", async () => {
  await p.goto(base + "classes/" + room);
  await button("New task …");
  await p.locator("dialog").getByLabel("Start from").selectOption("library python/loops/task-3");
  await button("Edit task", "dialog");
  await ready();
  assert.equal(await field("Title").inputValue(), "Loop 3");
  await button("Save", "#panel");
  await toast("Students do not see it yet");
  await p.waitForURL(/\/tasks\//);
  await p.reload();
  await ready();
  await p.locator("#panel .origin a", { hasText: "python/loops/task-3" }).click();
  await p.waitForURL(/library\/task/);
  await ready();
  await button("Delete task …", "#panel");
  await button("Delete task", "dialog");
  await p.waitForURL(base + "library");
  assert.equal((await ask("GET", "library")).tasks.length, 9);
  await p.goto(base + "library/task?path=no/such");
  await p.waitForSelector("text=This does not exist any more");
});
await check("narrow and dark: nothing sticks out", async () => {
  await p.setViewportSize({ width: 390, height: 800 });
  await p.emulateMedia({ colorScheme: "dark" });
  await p.goto(base + "library");
  await p.waitForSelector(".library li");
  await picture("library-phone");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await button("Work with git …");
  await picture("library-git-phone");
  assert.ok(await p.evaluate(() => document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth + 1));
});
await browser.close();
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true, force: true });
if (problems.length) console.log("problems:", problems);
console.log(failed || problems.length ? "failed" : "all fine");
process.exit(failed || problems.length ? 1 : 0);

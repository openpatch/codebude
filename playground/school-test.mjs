// node playground/school-test.mjs [folder for pictures]: the app on a server for schools, with a teacher and a student in two browsers.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { Data } from "../packages/server/src/data.js";
import { createServer } from "../packages/server/src/server.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), shots = process.argv[2], folder = fs.mkdtempSync(path.join(os.tmpdir(), "jaja-school-"));
const data = new Data(folder), problems = [], server = createServer({ data, app: path.join(root, "packages/ide/dist/app"), setupCode: "letmein", log: { error: e => problems.push(e) } });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), pages = {};
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 12).join("\n"));
    for (const n in pages) await pages[n].screenshot({ path: `playground/build-school-${n}.png` }).catch(() => { });
  }
}
const enter = async (name, options = {}) => {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 860 }, acceptDownloads: true, ...options }), p = pages[name] = await context.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", e => problems.push(`${name}: ${e.stack ?? e.message}`));
  p.on("console", m => { if (/Content Security Policy/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
  await p.goto(base);
  return p;
};
const picture = (p, name) => shots && p.screenshot({ path: `${shots}/${name}.png` });
const fill = async (p, values, box = ".login") => { for (const label in values) await p.locator(`${box} label:visible`, { hasText: label }).first().locator("input:not([type=checkbox]), textarea").fill(values[label]); };
const click = (p, text, box = "") => p.locator(`${box} button`, { hasText: text }).first().click();
const toast = (p, part) => p.waitForFunction(part => document.getElementById("toast").textContent.includes(part), part);
const ready = p => p.waitForFunction(() => document.querySelector("jaja-ide")?.state.ready);
const text = (p, file) => p.evaluate(f => document.querySelector("jaja-ide").files[f], file);
const set = (p, file, text) => p.evaluate(([f, t]) => document.querySelector("jaja-ide").setFile(f, t), [file, text]);
const saved = async p => {
  await p.evaluate(() => document.querySelector("jaja-ide").save());
  await p.waitForFunction(() => document.querySelector("#server-state, .menus .server")?.textContent === "Saved on the server");
};
const menu = async (p, head, item) => {
  await p.click(`.menus [data-menu="${head}"]`);
  await p.click(`.menu > div button:has-text("${item}")`);
};
const answer = (p, ok = "#ok") => p.click(`dialog ${ok}`);

const teacher = await enter("teacher");
let password, code, student, mia;
await check("set up, a class, a student with a first password", async () => {
  await fill(teacher, { "Code from the server": "letmein", "Name of the school": "Lake School", "New password (": "password-t", "New password again": "password-x" });
  await teacher.locator(".login input[autocomplete=username]").fill("Ms Lake");
  await click(teacher, "Create account");
  await teacher.waitForSelector(".problem:has-text('different')");
  await fill(teacher, { "New password again": "password-t" });
  await click(teacher, "Create account");
  await teacher.waitForSelector("h1:has-text('Hello, Ms Lake')");
  await click(teacher, "New class", "#start .cards");
  await fill(teacher, { "Name of the class": "10a" }, "dialog");
  await answer(teacher);
  code = await teacher.locator(".code b").textContent();
  await click(teacher, "Add students");
  await fill(teacher, { Names: "Mia Realname\nTom Realname\n" }, "dialog");
  await answer(teacher);
  mia = await teacher.locator(".passwords div:has-text('Mia') b").textContent();
  assert.match(mia, /^\w+ \d{3}$/);
  password = await teacher.locator(".passwords div:has-text('Mia') code").textContent();
  await picture(teacher, "passwords");
  await answer(teacher);
  await teacher.waitForSelector(".overview th:has-text('Tom Realname')");
  // nothing of it has reached the server
  for (const f of fs.readdirSync(folder).filter(f => f.startsWith("jaja.sqlite"))) assert.ok(!fs.readFileSync(path.join(folder, f)).includes("Realname"), f);
});
await check("a task with a hidden test and a solution", async () => {
  await click(teacher, "New task");
  await fill(teacher, { Title: "Add two numbers" }, "dialog");
  await answer(teacher);
  await ready(teacher);
  await teacher.evaluate(() => {
    const i = document.querySelector("jaja-ide");
    i.setFile("Main.java", "public class Main {\n  static int add(int a, int b) {\n    return 0;\n  }\n  public static void main(String[] args) {\n    System.out.println(add(1, 2));\n  }\n}\n");
    i.setFile("AddTest.java", "import org.junit.jupiter.api.*;\nimport static org.junit.jupiter.api.Assertions.*;\n\nclass AddTest {\n  @Test void adds() { assertEquals(5, Main.add(2, 3)); }\n  @Test void zero() { assertEquals(0, Main.add(0, 0)); }\n}\n");
    i.setFile("Solution.md", "return a + b");
  });
  await teacher.locator("#panel textarea").fill("Write **add**.\n\n- Test it <img src=x onerror=alert(1)>");
  await teacher.locator("#panel .roles label:has-text('AddTest.java') select").selectOption("hidden");
  await teacher.locator("#panel .roles label:has-text('Solution.md') select").selectOption("teacher");
  await teacher.locator("#panel label:has-text('Students can see') input").check();
  await picture(teacher, "task");
  await menu(teacher, "file", "All projects");
  assert.match(await teacher.locator("dialog p").first().textContent(), /not saved/);
  await answer(teacher, "#cancel");
  await click(teacher, "Save", "#panel");
  await toast(teacher, "The task is saved");
  await teacher.locator("#panel").getByRole("button", { name: "Back", exact: true }).click();
  await teacher.waitForSelector(".overview thead button:has-text('Add two numbers')");
});
await check("the student logs in, chooses a password, opens the task", async () => {
  student = await enter("student");
  await fill(student, { Name: mia.toLowerCase(), Password: "wrong" });
  await click(student, "Log in");
  await student.waitForSelector(".problem:has-text('wrong')");
  await fill(student, { Password: password });
  await click(student, "Log in");
  await student.waitForSelector("h1:has-text('Choose your own')");
  await fill(student, { "New password (": "password-m", "New password again": "password-m" });
  await click(student, "Save");
  await student.waitForSelector(`h1:has-text('Hello, ${mia}')`);
  await picture(student, "home");
  await student.click(".task:has-text('Add two numbers')");
  await ready(student);
  assert.equal(await student.locator("#panel .markdown strong").textContent(), "add");
  assert.equal(await student.locator("#panel .markdown img").count(), 0);
  assert.equal(await text(student, "Solution.md"), undefined);
  assert.equal(await student.locator("jaja-ide #tree :text('AddTest')").count(), 0);
});
const right = "public class Main {\n  static int add(int a, int b) {\n    return a * b;\n  }\n  public static void main(String[] args) {\n    System.out.println(add(1, 2));\n  }\n}\n";
await check("work is saved, runs, and is handed in with its tests", async () => {
  await set(student, "Main.java", right);
  await saved(student);
  await student.evaluate(() => document.querySelector("jaja-ide").run());
  await student.waitForFunction(() => document.querySelector("jaja-ide").state.console.includes("2"));
  await click(student, "Hand in", "#panel");
  await toast(student, "Handed in");
  await student.waitForSelector("#panel section:has-text('1 of 2 tests')");
  await picture(student, "handed-in");
  // the same once more says so
  await click(student, "Hand in again", "#panel");
  await toast(student, "just what you have handed in");
});
await check("the teacher sees it, the tests run again, a comment, giving back", async () => {
  await teacher.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await teacher.click(".overview td button.new:has-text('1 of 2 tests')");
  await ready(teacher);
  await teacher.waitForSelector("#panel .tests .passed");
  assert.equal(await teacher.locator("#panel .tests .failed, #panel .tests .error").count(), 1);
  assert.equal(await teacher.locator("#panel .changed button").textContent(), "Main.java");
  await teacher.evaluate(() => document.querySelector("jaja-ide").showFile("Main.java", 3, 1));
  await click(teacher, "Comment on the line", "#panel");
  await fill(teacher, { Comment: "Really times?" }, "dialog");
  await answer(teacher);
  await teacher.locator("#panel label:has-text('To the student') textarea").fill("Nearly!");
  await picture(teacher, "review");
  await click(teacher, "Give back", "#panel");
  await toast(teacher, "can read it now");
  await teacher.locator("#panel").getByRole("button", { name: "Back", exact: true }).click();
  await teacher.waitForSelector(".overview td button.returned");
});
await check("the student reads the answer; the comment finds its line", async () => {
  await set(student, "Main.java", "// new\n" + right);
  await student.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await student.waitForSelector("#panel .comment:has-text('Really times?')");
  assert.match(await student.locator("#panel").textContent(), /Given back.*Nearly!/s);
  await click(student, "Main.java, line 3", "#panel");
  await student.waitForFunction(() => document.querySelector("jaja-ide").cursor?.line === 4);
  await picture(student, "answer");
  await saved(student);
});
await check("without a connection nothing is lost", async () => {
  await student.context().setOffline(true);
  await set(student, "Main.java", "// offline\n" + right);
  await student.waitForSelector(".menus .server.lost", { timeout: 12000 });
  await student.context().setOffline(false);
  await student.evaluate(() => dispatchEvent(new Event("online")));
  await saved(student);
  await student.reload();
  await ready(student);
  assert.match(await text(student, "Main.java"), /^\/\/ offline/);
});
await check("the page itself opens without a connection", async () => {
  await student.goto(base + "?offline");
  await ready(student);
  await student.evaluate(() => navigator.serviceWorker.ready);
  await student.reload();
  await ready(student);
  assert.ok(await student.evaluate(() => !!navigator.serviceWorker.controller));
  await student.context().setOffline(true);
  await student.reload();
  await ready(student);
  assert.match(await text(student, "Main.java"), /^\/\/ offline/);
  await set(student, "Main.java", "// offline again\n" + right);
  await student.waitForSelector(".menus .server.lost");
  await student.context().setOffline(false);
  await student.evaluate(() => dispatchEvent(new Event("online")));
  await saved(student);
});
await check("a second device has it all, and changes reach the first one", async () => {
  const phone = await enter("second", { viewport: { width: 820, height: 1100 } });
  await fill(phone, { Name: mia, Password: "password-m" });
  await click(phone, "Log in");
  await phone.waitForSelector(".task:has-text('Given back')");
  await phone.click(".task:has-text('Add two numbers')");
  await ready(phone);
  assert.match(await text(phone, "Main.java"), /^\/\/ offline/);
  await picture(phone, "tablet");
  await set(phone, "Main.java", "// second device\n" + right);
  await saved(phone);
  await student.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await student.waitForFunction(() => document.querySelector("jaja-ide")?.files["Main.java"]?.startsWith("// second device"));
  await menu(student, "file", "Versions");
  await student.waitForSelector(".versions div:has-text('Handed in')");
  await answer(student);
});
await check("an own project of the student, an example with pictures", async () => {
  await menu(student, "file", "All projects");
  await student.waitForSelector("h1:has-text('Hello')");
  await student.locator("#start .cards").last().locator("button").first().click();
  await ready(student);
  await student.evaluate(() => document.querySelector("jaja-ide").run());
  await student.waitForFunction(() => /\d/.test(document.querySelector("jaja-ide").state.frames) || document.querySelector("jaja-ide").state.running);
  await saved(student);
  await student.reload();
  await ready(student);
  assert.equal(await student.locator("#panel").count(), 0);
});
await check("the session ends while working: log in again, go on", async () => {
  data.run("DELETE FROM sessions WHERE user = (SELECT id FROM users WHERE name = ?)", mia);
  await student.evaluate(() => { const i = document.querySelector("jaja-ide"); i.setFile("New.java", "class New { }"); });
  await student.waitForSelector("dialog[open] input[type=password]");
  await fill(student, { Password: "password-m" }, "dialog");
  await answer(student);
  await saved(student);
});
await check("logging out leaves nothing on the computer", async () => {
  await menu(student, "file", "All projects");
  await click(student, "Log out", ".top");
  await student.waitForSelector(".login h1:has-text('Lake School')");
  assert.deepEqual((await student.evaluate(() => indexedDB.databases())).filter(d => d.name.startsWith("jaja")), []);
});
await check("joining with the code gives a pseudonym; the teacher enters who it is", async () => {
  const tom = await enter("joined");
  await click(tom, "I have a code");
  assert.equal(await tom.locator(".login input[autocomplete=username]").count(), 0);
  await fill(tom, { "Code of the class": data.get("SELECT code FROM classes").code, "New password (": "password-z", "New password again": "password-z" });
  await click(tom, "Create account");
  const name = await tom.locator(".pseudonym").textContent();
  await answer(tom);
  await tom.waitForSelector(`h1:has-text('Hello, ${name}')`);
  await teacher.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await teacher.click(`.overview th button:has-text('${name}')`);
  await fill(teacher, { "only in this browser": "Zoe Realname" }, "dialog");
  await answer(teacher);
  await teacher.waitForSelector(".overview th:has-text('Zoe Realname')");
});
await check("the name list: as a file, lost, and back", async () => {
  await click(teacher, "Name list");
  const [file] = await Promise.all([teacher.waitForEvent("download"), click(teacher, "Save list", "dialog")]), list = path.join(folder, "names.csv");
  await file.saveAs(list);
  assert.match(fs.readFileSync(list, "utf8"), new RegExp(`Mia Realname;${mia}`));
  await answer(teacher);
  await teacher.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes("names/")) delete localStorage[k]; });
  await teacher.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await teacher.waitForFunction(() => !document.querySelector(".overview").textContent.includes("Realname"));
  await click(teacher, "Name list");
  await teacher.locator("dialog input[type=file]").setInputFiles(list);
  await toast(teacher, "3 names");
  await teacher.waitForSelector(".overview th:has-text('Mia Realname')");
  fs.rmSync(list);
});
await check("the download of a class, the page for the server", async () => {
  const [file] = await Promise.all([teacher.waitForEvent("download"), click(teacher, "Download everything")]);
  assert.equal(file.suggestedFilename(), "10a.zip");
  assert.ok(fs.readFileSync(await file.path()).includes("return a * b"));
  assert.ok(fs.readFileSync(await file.path()).includes(`Mia Realname (${mia})`));
  await picture(teacher, "class");
  await click(teacher, "Back");
  await click(teacher, "Manage the server");
  await click(teacher, "Add teacher");
  await fill(teacher, { Name: "Mr Hill" }, "dialog");
  await answer(teacher);
  await teacher.waitForSelector(".passwords div:has-text('Mr Hill')");
  await answer(teacher);
  await teacher.waitForSelector(".people th:has-text('Mr Hill')");
  await picture(teacher, "admin");
  const [copy] = await Promise.all([teacher.waitForEvent("download"), teacher.locator("a:has-text('Download a backup')").click()]);
  assert.match(fs.readFileSync(await copy.path()).toString("latin1"), /^SQLite format 3/);
  await teacher.waitForTimeout(200);
  assert.deepEqual(fs.readdirSync(folder).filter(f => f.startsWith("download")), []);
});
await check("no real name is anywhere on the server", async () => {
  data.tidy();
  for (const f of fs.readdirSync(folder, { recursive: true }).filter(f => f.includes("sqlite"))) assert.ok(!fs.readFileSync(path.join(folder, f)).includes("Realname"), f);
});
await check("no errors in the pages and the server", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

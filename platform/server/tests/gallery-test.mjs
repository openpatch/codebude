// node platform/server/tests/gallery-test.mjs [folder for pictures]: the gallery of a server for schools: asking, deciding, studios, playing a game and a program with input.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const root = fileURLToPath(new URL("../../../", import.meta.url)), shots = process.argv[2], folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-gallery-"));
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
    for (const n in pages) await pages[n].screenshot({ path: `playground/build-gallery-${n}.png` }).catch(() => { });
  }
}
/** Asks the server from the page: { status, value }. */
const ask = (p, method, address, body) => p.evaluate(async ([method, address, body]) => {
  const a = await fetch("/api/" + address, { method, ...method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) } });
  return { status: a.status, value: await a.json() };
}, [method, address, body]);
const ok = async (...what) => {
  const { status, value } = await ask(...what);
  assert.equal(status, 200, `${what.slice(1, 3)} ${JSON.stringify(value)}`);
  return value;
};
const no = async (...what) => assert.equal((await ask(...what)).status, 404, String(what.slice(1, 3)));
/** Somebody who is logged in by `body`. */
const enter = async (name, address, body) => {
  const p = pages[name] = await (await browser.newContext({ locale: "en-US", viewport: { width: 1300, height: 900 } })).newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", e => problems.push(`${name}: ${e.stack ?? e.message}`));
  p.on("console", m => { if (/Content Security Policy/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
  await p.goto(base);
  p.answer = await ok(p, "POST", address, body);
  await p.goto(base);
  await p.waitForSelector("h1:has-text('Hello')");
  return p;
};
const picture = (p, name) => shots && p.screenshot({ path: `${shots}/${name}.png` });
const button = (p, text, box = ".page") => p.locator(`${box} button`, { hasText: text }).first().click();
const toast = (p, part) => p.waitForFunction(part => document.getElementById("toast").textContent.includes(part), part);
const ready = p => p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const state = p => p.evaluate(() => document.querySelector("codebude-ide").state);
const menu = async (p, item) => {
  await p.click('.menus [data-menu="file"]');
  await p.click(`.menu > div button:has-text("${item}")`);
};
const fillIn = async (p, values) => { for (const label in values) await p.locator("dialog .fields label", { hasText: label }).first().locator("input").fill(values[label]); };
const cards = p => p.locator(".page > .exhibits b").allTextContents();
const QUIZ = 'import java.util.Scanner;\n\npublic class Quiz {\n  public static void main(String[] args) {\n    Scanner in = new Scanner(System.in);\n    System.out.println("Who are you?");\n    String name = in.nextLine();\n    System.out.println("Hello, " + name + "!");\n  }\n}\n';

const teacher = await enter("teacher", "setup", { code: "letmein", school: "Lake School", name: "Ms Lake", password: "password-t" });
const room = await ok(teacher, "POST", "classes", { name: "10a" }), [first] = await ok(teacher, "GET", "classes");
const student = await enter("student", "join", { code: first.code }), other = await enter("other", "join", { code: first.code });
await ok(teacher, "POST", "classes", { name: "10b" });
/** Of another class. */
const outsider = await enter("outsider", "join", { code: (await ok(teacher, "GET", "classes")).find(c => c.name === "10b").code });
/** Without an account. */
const nobody = async address => { const a = await fetch(`${base}api/${address}`); return { status: a.status, value: await a.json() }; };
let game, quiz;

await check("a student asks with the picture of the running game", async () => {
  await student.goto(base + "#example=game");
  await ready(student);
  await student.evaluate(() => document.querySelector("codebude-ide").run());
  await student.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas"));
  await student.waitForTimeout(500);
  await menu(student, "Show in the gallery");
  await student.waitForSelector("dialog .shot");
  await student.locator("dialog .fields input").fill("Bee hunt");
  await student.locator("dialog textarea").fill("Catch the bees.\nUse the arrow keys.");
  await picture(student, "gallery-ask");
  await student.click("dialog #ok");
  await toast(student, "in the studio of your class");
  const { waiting, items } = await ok(teacher, "GET", "gallery");
  assert.deepEqual([waiting.map(w => w.name), items], [["Bee hunt"], []]);
  game = waiting[0].id;
  assert.match(waiting[0].picture, /^\/api\/gallery\/[\w-]+\/picture\?v=[\w-]{16}$/);
  // it is only for whoever sees the project, and is kept as long as it is the same
  const load = (p, address) => p.evaluate(async address => {
    const a = await fetch(address);
    return [a.status, a.headers.get("content-type"), a.headers.get("cache-control"), (await a.arrayBuffer()).byteLength > 500];
  }, address);
  assert.deepEqual(await load(teacher, waiting[0].picture), [200, "image/jpeg", "private, max-age=31536000, immutable", true]);
  assert.deepEqual(await load(teacher, waiting[0].picture.replace(/v=.*/, "v=old")), [200, "image/jpeg", "private, no-cache", true]);
  assert.equal((await fetch(new URL(waiting[0].picture, base))).status, 404);
});
await check("the class sees it at once in its studio, nobody else does, and students decide nothing", async () => {
  await other.goto(base + "gallery");
  await other.click(".studios a:has-text('10a')");
  await other.waitForSelector("h1:has-text('Studio of 10a')");
  assert.deepEqual(await cards(other), ["Bee hunt"]);
  await picture(other, "gallery-class");
  await other.click(".exhibit");
  await other.waitForSelector(".back:has-text('Studio of 10a')");
  assert.equal(await other.locator(".deciding").count(), 0);
  await no(outsider, "GET", `gallery/${game}`);
  await no(outsider, "GET", `gallery?studio=${room.id}`);
  assert.deepEqual((await ok(outsider, "GET", "gallery")).items, []);
  for (const address of [`gallery/${game}`, `gallery?studio=${room.id}`]) assert.equal((await nobody(address)).status, 404);
  assert.deepEqual((await nobody("gallery")).value, { items: [], more: false, studio: null, classes: [], studios: [], waiting: [] });
  assert.deepEqual((await ok(other, "GET", "gallery")).waiting, []);
  await no(student, "PATCH", `gallery/${game}`, { state: "accepted" });
  await no(student, "POST", "studios", { name: "Mine" });
  await no(other, "DELETE", `gallery/${game}`);
  await student.goto(base + "gallery/" + game);
  await student.waitForSelector(".notice:has-text('Only the class 10a sees this')");
});
await check("the teacher tries it, makes a studio and shows it to everybody", async () => {
  await teacher.goto(base);
  await teacher.click(".notice a");
  await teacher.waitForSelector(".waiting-room .exhibit");
  await picture(teacher, "gallery-waiting");
  await teacher.click(".waiting-room .exhibit");
  await teacher.locator(".deciding input:not([type=checkbox])").fill("Games");
  await picture(teacher, "gallery-decide");
  await button(teacher, "Everybody", ".deciding");
  await toast(teacher, "Everybody can see it now");
  await teacher.waitForSelector(".page a:has-text('Games')");
});
await check("others find it and play it: only the game, no code", async () => {
  await other.goto(base);
  await other.click(".places a:has-text('Gallery')");
  await other.waitForSelector(".exhibits .exhibit");
  await picture(other, "gallery");
  await other.click(".studios a:has-text('Games')");
  await other.waitForSelector("h1:has-text('Games')");
  assert.deepEqual(await cards(other), ["Bee hunt"]);
  await other.click(".exhibit");
  await other.waitForSelector("h1:has-text('Bee hunt')");
  await picture(other, "gallery-project");
  assert.equal(await other.locator(".deciding").count(), 0);
  await other.click(".poster:enabled");
  await other.waitForFunction(() => document.querySelector("codebude-ide").state.running && document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas"));
  await other.waitForTimeout(400);
  await picture(other, "gallery-game");
  assert.deepEqual(await other.evaluate(() => { const r = document.querySelector("codebude-ide").shadowRoot; return [!!r.querySelector("#editor").offsetParent, !!r.querySelector("#poster").offsetParent, !!r.querySelector("#console").offsetParent]; }), [false, false, false]);
  await other.locator("codebude-ide #stop").click();
  await other.waitForFunction(() => !document.querySelector("codebude-ide").state.running);
  // it stays while somebody plays
  await other.locator("codebude-ide #run").click();
  await other.waitForFunction(() => document.querySelector("codebude-ide").state.running);
  await other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await other.waitForTimeout(300);
  assert.ok((await state(other)).running);
});
await check("a plain Java program: the teacher shows it at once, and it asks for input", async () => {
  await ok(teacher, "PUT", "projects/quiz-1", { name: "Quiz", time: Date.now(), changes: null, rev: 0, base: { files: { "Quiz.java": QUIZ }, assets: {} } });
  await teacher.goto(base + "projects/quiz-1");
  await ready(teacher);
  await menu(teacher, "Show in the gallery");
  // it has not run yet: what it asks first is the picture
  await teacher.waitForSelector("dialog .shot");
  assert.equal((await state(teacher)).running, false);
  await picture(teacher, "gallery-ask-console");
  await teacher.click("dialog #ok");
  await toast(teacher, "Everybody can see it now");
  await other.goto(base + "gallery");
  await other.locator(".exhibit", { hasText: "Quiz" }).click();
  await other.click(".poster:enabled");
  const input = other.locator("codebude-ide #console input");
  await input.fill("Ada");
  await input.press("Enter");
  await other.waitForFunction(() => /Hello, Ada!/.test(document.querySelector("codebude-ide").state.console));
  await picture(other, "gallery-quiz");
  quiz = other.url().split("/").at(-1);
});
await check("everybody who sees a project can look at its code, and changes nothing by that", async () => {
  await other.goto(base + "gallery/" + quiz);
  await button(other, "See the code");
  await ready(other);
  assert.deepEqual(await other.evaluate(() => document.querySelector("codebude-ide").files), { "Quiz.java": QUIZ });
  assert.deepEqual(await ok(other, "GET", "projects"), []);
});
await check("a project that is there already gets a picture, and nothing else changes", async () => {
  const kept = () => data.get("SELECT name, text, content, time, state FROM exhibits WHERE id = ?", quiz), before = kept(), shot = () => data.get("SELECT picture FROM exhibits WHERE id = ?", quiz).picture;
  data.run("UPDATE exhibits SET picture = NULL WHERE id = ?", quiz);
  await teacher.goto(base + "gallery/" + quiz);
  await button(teacher, "Take a picture");
  await teacher.waitForSelector("dialog[open] .shot");
  await picture(teacher, "gallery-take");
  await teacher.click("dialog #cancel");
  assert.equal(shot(), null);
  await button(teacher, "Take a picture");
  await teacher.click("dialog[open] #ok");
  await teacher.waitForFunction(() => document.getElementById("toast").classList.contains("shown"));
  assert.match(shot(), /^data:image\/jpeg/);
  assert.deepEqual(kept(), before);
  // only teachers do that, not even the author
  const one = { picture: shot() };
  await no(other, "POST", `gallery/${quiz}/picture`, one);
  await no(student, "POST", `gallery/${game}/picture`, one);
  await student.goto(base + "gallery/" + game);
  await student.waitForSelector(".page .actions button");
  assert.equal(await student.locator("button:has-text('Take a picture')").count(), 0);
  await ok(teacher, "PATCH", `gallery/${game}`, { state: "new" });
  await no(student, "POST", `gallery/${game}/picture`, one);
  await ok(teacher, "PATCH", `gallery/${game}`, { state: "accepted" });
  for (const picture of [null, "data:image/svg+xml;base64,AAAA"]) assert.equal((await ask(teacher, "POST", `gallery/${quiz}/picture`, { picture })).status, 400);
});
await check("a program in Python has a picture without having run", async () => {
  await ok(teacher, "PUT", "projects/py-1", { name: "Py", time: Date.now(), changes: null, rev: 0, base: { files: { "main.py": 'for i in range(20):\n    print("line", i, "of a program in Python that prints rather long lines")\n' }, assets: {}, libraries: ["python"] } });
  await teacher.goto(base + "projects/py-1");
  await ready(teacher);
  await menu(teacher, "Show in the gallery");
  await teacher.locator("dialog .shot").waitFor({ timeout: 20000 });
  await picture(teacher, "gallery-ask-python");
  await teacher.click("dialog #cancel");
});
await check("a program with mistakes has none", async () => {
  await ok(teacher, "PUT", "projects/bad-1", { name: "Bad", time: Date.now(), changes: null, rev: 0, base: { files: { "Bad.java": "class Bad { void x( }" }, assets: {} } });
  await teacher.goto(base + "projects/bad-1");
  await ready(teacher);
  await menu(teacher, "Show in the gallery");
  await teacher.waitForSelector("dialog:has-text('Without a picture')");
  await teacher.click("dialog #cancel");
});
await check("pictures that are on the server are not sent again, and problems are told in the dialog", async () => {
  const bytes = size => Buffer.alloc(size, "0123456789").toString("base64"), [a, b] = [bytes(30000), bytes(40000)];
  await ok(teacher, "PUT", "projects/kept-1", { name: "Kept", time: Date.now(), rev: 0, base: { files: { "Quiz.java": QUIZ }, assets: { "a.png": { data: a }, "old.png": { data: a } } }, changes: { version: 1, files: {}, assets: { "b.png": { data: b }, "c.png": { from: "a.png" } }, removed: ["old.png"], written: {}, places: [] } });
  await teacher.goto(base + "projects/kept-1");
  await ready(teacher);
  await menu(teacher, "Show in the gallery");
  await teacher.waitForSelector("dialog .shot");
  await teacher.route("**/api/projects/kept-1/gallery", r => r.request().method() === "POST" ? r.fulfill({ status: 413, contentType: "application/json", body: '{"error":"space"}' }) : r.continue());
  await teacher.click("dialog #ok");
  await teacher.waitForFunction(() => document.querySelector("dialog[open] .problem")?.textContent);
  await teacher.unroute("**/api/projects/kept-1/gallery");
  const [request] = await Promise.all([teacher.waitForRequest(r => r.method() === "POST" && r.url().endsWith("kept-1/gallery")), teacher.click("dialog #ok")]);
  assert.deepEqual(request.postDataJSON().content.assets, { "a.png": { kept: true }, "b.png": { kept: true }, "c.png": { kept: true } });
  await toast(teacher, "Everybody can see it now");
  const { id } = (await ok(teacher, "GET", "projects/kept-1/gallery"))[0];
  assert.deepEqual((await ok(teacher, "GET", `gallery/${id}`)).content.assets, { "a.png": { data: a }, "b.png": { data: b }, "c.png": { data: a } });
  const { rev } = await ok(teacher, "GET", "projects/kept-1"), send = (path, rev) => ask(teacher, "POST", "projects/kept-1/gallery", { name: "Kept", rev, content: { files: { "Quiz.java": QUIZ }, assets: { [path]: { kept: true } } } });
  for (const [path, r] of [["a.png", rev - 1], ["a.png"], ["old.png", rev], ["Quiz.java", rev], ["missing.png", rev], ["__proto__x", rev]]) assert.deepEqual(await send(path, r), { status: 409, value: { error: "changed" } }, path);
  await ok(teacher, "DELETE", `gallery/${id}`);
});
await check("searching", async () => {
  await other.goto(base + "gallery");
  await other.waitForSelector(".exhibits .exhibit");
  assert.deepEqual(await cards(other), ["Quiz", "Bee hunt"]);
  await other.fill("input[type=search]", "arrow KEYS");
  await other.waitForFunction(() => document.querySelectorAll(".page > .exhibits .exhibit").length === 1);
  assert.deepEqual(await cards(other), ["Bee hunt"]);
  await other.fill("input[type=search]", "nothing like this");
  await other.waitForSelector("text=Nothing found.");
});
await check("a new version waits while the earlier one is shown, is given back with a reason, and then takes its place", async () => {
  const id = (await ok(student, "GET", "projects"))[0].id, send = name => ok(student, "POST", `projects/${id}/gallery`, { name, text: "", picture: null, content: { files: { "Main.java": "class Main { }" }, assets: {} } });
  const second = await send("Bee hunt 2");
  assert.equal(second.state, "new");
  assert.equal((await ok(other, "GET", `gallery/${game}`)).name, "Bee hunt");
  await teacher.goto(base + "gallery/" + second.id);
  await teacher.waitForSelector(".notice:has-text('A new version')");
  await button(teacher, "Give back", ".deciding");
  await teacher.locator("dialog textarea").fill("The bees are gone.");
  await teacher.click("dialog #ok");
  await teacher.waitForSelector(".notice:has-text('The bees are gone.')");
  await no(other, "GET", `gallery/${second.id}`);
  await student.goto(base + "projects/" + id);
  await ready(student);
  await menu(student, "Show in the gallery");
  await student.waitForSelector("dialog .notice:has-text('The bees are gone.')");
  await student.click("dialog #cancel");
  const third = await send("Bee hunt 3"), kept = await ok(teacher, "PATCH", `gallery/${third.id}`, { state: "accepted", studios: (await ok(teacher, "GET", `gallery/${game}`)).studios.map(s => s.id) });
  assert.equal(kept.id, game);
  const now = await ok(other, "GET", `gallery/${game}`);
  assert.deepEqual([now.name, now.studios.map(s => s.name), now.note], ["Bee hunt 3", ["Games"], undefined]);
  assert.equal(data.get("SELECT count(*) AS n FROM exhibits WHERE name LIKE 'Bee%'").n, 1);
});
await check("what belongs to the teacher of a task does not get out", async () => {
  const task = await ok(teacher, "POST", `classes/${room.id}/tasks`, { title: "Sum", text: "", published: true, files: { "Main.java": "class Main { }", "MainTest.java": "SECRET", "Solution.java": "SECRET" }, assets: {}, roles: { "MainTest.java": "hidden", "Solution.java": "teacher" } });
  await ok(student, "PUT", "projects/sum-1", { name: "Sum", time: Date.now(), changes: null, rev: 0, task: task.id });
  const { id } = await ok(student, "POST", "projects/sum-1/gallery", { name: "Sum", content: { files: { "Main.java": "class Main { }", "MainTest.java": "SECRET", "Solution.java": "SECRET" }, assets: {} } });
  const found = await ok(teacher, "GET", `gallery/${id}`);
  assert.deepEqual([Object.keys(found.content.files), found.task], [["Main.java"], "Sum"]);
  await no(other, "GET", `gallery/${id}`);
  // classmates see it when they have handed in the task themselves
  await ok(other, "PUT", "projects/sum-2", { name: "Sum", time: Date.now(), changes: null, rev: 0, task: task.id });
  await ok(other, "POST", `tasks/${task.id}/submissions`, { changes: null, results: null });
  assert.equal((await ok(other, "GET", `gallery/${id}`)).name, "Sum");
  // the decision "only the class": it no longer waits
  const waits = async () => (await ok(teacher, "GET", "gallery")).waiting.length;
  assert.equal(await waits(), 1);
  await ok(teacher, "PATCH", `gallery/${id}`, { state: "new" });
  assert.equal(await waits(), 0);
  await no(outsider, "GET", `gallery/${id}`);
});
await check("from everybody back to the class only; a newer version there stays", async () => {
  await ok(teacher, "PATCH", `gallery/${game}`, { state: "new" });
  await no(outsider, "GET", `gallery/${game}`);
  await ok(other, "GET", `gallery/${game}`);
  await ok(teacher, "PATCH", `gallery/${game}`, { state: "accepted" });
  const id = data.get("SELECT project FROM exhibits WHERE id = ?", game).project, next = await ok(student, "POST", `projects/${id}/gallery`, { name: "Bee hunt 4", text: "", picture: null, content: { files: { "Main.java": "class Main { }" }, assets: {} } });
  assert.deepEqual((await ok(other, "GET", `gallery?studio=${room.id}`)).items.map(e => e.name).filter(n => /Bee/.test(n)), ["Bee hunt 4"]);
  assert.equal((await ok(outsider, "GET", `gallery/${game}`)).name, "Bee hunt 3");
  assert.equal((await ok(teacher, "PATCH", `gallery/${game}`, { state: "new" })).id, next.id);
  await no(outsider, "GET", `gallery/${next.id}`);
  await ok(teacher, "PATCH", `gallery/${next.id}`, { state: "accepted" });
  game = next.id;
});
await check("bad pictures and studios are refused; tidying keeps what is shown; an account goes with its projects", async () => {
  const send = picture => ask(student, "POST", "projects/sum-1/gallery", { name: "Sum", picture, content: { files: { "Main.java": "" }, assets: {} } });
  for (const bad of ["https://example.org/a.png", "data:image/svg+xml;base64,AAAA", "data:image/png;base64,AA\" onload"]) assert.equal((await send(bad)).status, 400);
  await no(teacher, "GET", "gallery?studio=missing");
  await data.tidy();
  assert.ok((await ok(other, "GET", `gallery/${quiz}`)).content.files["Quiz.java"]);
  const { user } = await ok(student, "GET", "me");
  await ok(teacher, "DELETE", `classes/${room.id}/students/${user.id}`);
  await no(other, "GET", `gallery/${game}`);
});
await check("a studio with a password: closed for others, also by address, until they enter it", async () => {
  await teacher.goto(base + "gallery");
  await button(teacher, "New studio");
  await fillIn(teacher, { Name: "Only 10a", Password: "honey" });
  await teacher.click("dialog #ok");
  await teacher.waitForSelector("h1:has-text('Only 10a')");
  const studio = teacher.url().split("/").at(-1);
  await teacher.goto(base + "gallery/" + quiz);
  await teacher.locator(".choice-of-studios label", { hasText: "Only 10a" }).click();
  await button(teacher, "Save");
  await toast(teacher, "Saved.");
  await no(other, "GET", `gallery/${quiz}`);
  assert.equal((await ask(teacher, "POST", "studios", { name: "x", password: "abc" })).value.error, "studioShort");
  const all = await ok(other, "GET", "gallery"), closed = await ok(other, "GET", `gallery?studio=${studio}`);
  assert.deepEqual([all.items, closed.items, closed.studio.isClosed, all.studios.find(s => s.id === studio)], [[], [], true, { id: studio, name: "Only 10a", isPrivate: true, isClosed: true }]);
  assert.ok(!JSON.stringify([data.all("SELECT * FROM studios"), all, closed]).includes("honey"));
  await other.goto(base + "studios/" + studio);
  await other.fill("form input[type=password]", "wrong");
  await other.click("form .main");
  await other.waitForSelector(".problem:has-text('wrong')");
  await picture(other, "gallery-password");
  await other.fill("form input[type=password]", "honey");
  await other.click("form .main");
  await other.waitForSelector(".exhibit:has-text('Quiz')");
  assert.equal((await ok(other, "GET", `gallery/${quiz}`)).name, "Quiz");
  // another teacher who cannot enter it does not make it public
  const { password } = await ok(teacher, "POST", "admin/teachers", { name: "Mr Hill" });
  const hill = await browser.newContext(), page = await hill.newPage();
  await page.goto(base);
  await ok(page, "POST", "login", { name: "Mr Hill", password });
  await ok(page, "POST", "password", { old: password, password: "password-h" });
  await no(page, "GET", `gallery/${quiz}`);
  await no(page, "PATCH", `studios/${studio}`, { name: "x", password: "" });
  await hill.close();
  // changing only the name keeps it open for them; a new password does not
  await ok(teacher, "PATCH", `studios/${studio}`, { name: "Ours" });
  await ok(other, "GET", `gallery/${quiz}`);
  await ok(teacher, "PATCH", `studios/${studio}`, { name: "Ours", password: "honey2" });
  await no(other, "GET", `gallery/${quiz}`);
  // without the studio it does not become public by itself
  await ok(teacher, "DELETE", `studios/${studio}`);
  await no(other, "GET", `gallery/${quiz}`);
  await ok(teacher, "PATCH", `gallery/${quiz}`, { state: "accepted" });
  await ok(other, "GET", `gallery/${quiz}`);
});
await check("the author takes it out again", async () => {
  await teacher.goto(base + "gallery/" + quiz);
  await button(teacher, "Take out");
  await teacher.click("dialog #ok");
  await teacher.waitForURL(base + "gallery");
  await no(other, "GET", `gallery/${quiz}`);
});
await check("no errors in the pages or the server", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

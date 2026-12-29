// node platform/server/tests/front-test.mjs [folder for pictures]: a server used without an account: projects in the browser, the gallery on the front page, logging in, taking projects along.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const root = fileURLToPath(new URL("../../../", import.meta.url)), shots = process.argv[2], folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-front-"));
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
    for (const n in pages) await pages[n].screenshot({ path: `playground/build-front-${n}.png` }).catch(() => { });
  }
}
/** Somebody without a browser: { status, value }; keeps the cookie. */
const person = () => {
  let cookie = "";
  const ask = async (method, address, body) => {
    const a = await fetch(base + "api/" + address, { method, headers: { cookie, ...method === "GET" ? {} : { "content-type": "application/json" } }, ...method === "GET" ? {} : { body: JSON.stringify(body ?? {}) } });
    cookie = a.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return { status: a.status, value: await a.json() };
  };
  return { ask, ok: async (...what) => {
    const { status, value } = await ask(...what);
    assert.equal(status, 200, `${what.slice(0, 2)} ${JSON.stringify(value)}`);
    return value;
  }, no: async (...what) => assert.ok([401, 404].includes((await ask(...what)).status), String(what.slice(0, 2))) };
};
const enter = async (name, options = {}) => {
  const p = pages[name] = await (await browser.newContext({ locale: "en-US", viewport: { width: 1300, height: 900 }, ...options })).newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", e => problems.push(`${name}: ${e.stack ?? e.message}`));
  p.on("console", m => { if (/Content Security Policy/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
  return p;
};
const picture = (p, name, more) => shots && p.screenshot({ path: `${shots}/${name}.png`, ...more });
const ready = p => p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const cards = async p => {
  await p.waitForSelector(".cards.examples");
  return p.locator(".page .exhibits b").allTextContents();
};

const admin = person(), teacher = person(), student = person(), nobody = person();
await admin.ok("POST", "setup", { code: "letmein", school: "Codebude", name: "Real Admin", password: "password-a" });
const { password } = await admin.ok("POST", "admin/teachers", { name: "Real Teacher" });
await teacher.ok("POST", "login", { name: "Real Teacher", password });
await teacher.ok("POST", "password", { old: password, password: "password-t" });
await teacher.ok("POST", "classes", { name: "10a" });
const [{ code: classCode }] = await teacher.ok("GET", "classes"), { code, user } = await student.ok("POST", "join", { code: classCode });
const project = (who, id, name) => who.ok("PUT", `projects/${id}`, { name, time: Date.now(), changes: null, rev: 0, base: { files: { "Main.java": "" }, assets: {} } });
const show = (who, id, name) => who.ok("POST", `projects/${id}/gallery`, { name, text: `About ${name}`, picture: null, content: { files: { "Main.java": `void main() {\n  IO.println("I am ${name}");\n}\n` }, assets: {}, libraries: ["java"] } });
const front = async () => (await nobody.ok("GET", "gallery")).items.map(e => e.name);

let mine, theirs;
await check("only what a teacher makes public is on the front page, and without real names", async () => {
  await project(student, "s-1", "Maze 3");
  await project(teacher, "t-1", "Clock");
  mine = (await show(student, "s-1", "Maze 3")).id;
  assert.deepEqual(await front(), []);
  await nobody.no("GET", `gallery/${mine}`);
  await nobody.no("PATCH", `gallery/${mine}`, { state: "accepted" });
  await student.no("PATCH", `gallery/${mine}`, { state: "accepted" });
  theirs = (await show(teacher, "t-1", "Clock")).id;
  await new Promise(done => setTimeout(done, 5));
  await teacher.ok("POST", "studios", { name: "Secret", password: "password-s" });
  await teacher.ok("PATCH", `gallery/${mine}`, { state: "accepted" });
  assert.deepEqual((await front()).sort(), ["Clock", "Maze 3"]);
  const all = JSON.stringify([await nobody.ok("GET", "gallery"), await nobody.ok("GET", `gallery/${mine}`), await nobody.ok("GET", `gallery/${theirs}`)]);
  assert.ok(all.includes(user.name) && !/Real|password|Secret|10a/.test(all) && !all.includes(user.id), all);
  data.run("UPDATE exhibits SET time = time + 1000 WHERE id = ?", mine);
});
const guest = await enter("guest");
await check("navigation keeps the layout and the previous page until the next page is ready", async () => {
  await guest.goto(base);
  await guest.waitForSelector(".tiles");
  const shell = await guest.evaluateHandle(() => [document.querySelector("header.top"), document.querySelector("footer.bottom")]);
  const sameShell = () => guest.evaluate(([header, footer]) =>
    header === document.querySelector("header.top") && footer === document.querySelector("footer.bottom"), shell);
  const resume = Promise.withResolvers();
  await guest.route("**/api/gallery?*", async route => {
    await resume.promise;
    await route.continue();
  }, { times: 1 });
  try {
    const pending = guest.waitForRequest("**/api/gallery?*");
    await guest.click(".places a[href$='/gallery']");
    await pending;
    assert.ok(await sameShell());
    assert.ok(await guest.isVisible(".tiles"));
  } finally { resume.resolve(); }
  await guest.waitForSelector(".page input[type=search]");
  assert.ok(await sameShell());
  assert.equal(await guest.locator(".places [aria-current]").textContent(), "Gallery");
  await guest.goBack();
  await guest.waitForSelector(".tiles");
  assert.ok(await sameShell());
  await guest.goForward();
  await guest.waitForSelector(".page input[type=search]");
  assert.ok(await sameShell());
  await shell.dispose();
});
await check("without an account: the front page, a project from it, the whole gallery", async () => {
  await guest.goto(base);
  assert.deepEqual(await cards(guest), ["Maze 3", "Clock"]);
  assert.equal(await guest.locator(".page h1").textContent(), "What do you want to make?");
  assert.equal(await guest.locator(".tiles button").count(), 12);
  await picture(guest, "front");
  await guest.click(".exhibit:has-text('Maze 3')");
  await guest.click(".poster:enabled");
  await guest.waitForFunction(() => document.querySelector("codebude-ide").state.console.includes("I am Maze 3"));
  assert.equal(await guest.locator(".deciding").count(), 0);
  assert.deepEqual(await guest.locator(".page .actions button").allTextContents(), ["See the code"]);
  await guest.click(".back");
  await guest.waitForSelector("input[type=search]");
  await guest.fill("input[type=search]", "clo");
  await guest.waitForFunction(() => document.querySelectorAll(".exhibit").length === 1);
});
await check("without an account: a project stays in the browser", async () => {
  await guest.goto(base);
  await guest.click(".examples button:has-text('Classes and lists')");
  await ready(guest);
  assert.match(guest.url(), /\/projects\/[\w-]+$/);
  await guest.evaluate(() => document.querySelector("codebude-ide").setFile("Mine.java", "class Mine { }"));
  await guest.evaluate(() => document.querySelector("codebude-ide").save());
  await guest.reload();
  await ready(guest);
  assert.ok(await guest.evaluate(() => document.querySelector("codebude-ide").files["Mine.java"]));
  await guest.click('.menus [data-menu="file"]');
  assert.equal(await guest.locator(".menu > div button:has-text('gallery')").count(), 0);
  await guest.keyboard.press("Escape");
  assert.equal(data.get("SELECT count(*) AS n FROM projects").n, 2);
  const resume = Promise.withResolvers();
  await guest.route("**/api/gallery", async route => {
    await resume.promise;
    await route.continue();
  }, { times: 1 });
  try {
    const pending = guest.waitForRequest("**/api/gallery");
    await guest.click(".menus .home");
    await pending;
    assert.ok(await guest.isVisible("#work[inert] codebude-ide"));
  } finally { resume.resolve(); }
  await guest.waitForSelector(".tiles");
  assert.equal(await guest.locator("#work codebude-ide").count(), 0);
  await guest.goto(base + "projects/nothing");
  await guest.waitForSelector(".page > .notice:has-text('browser')");
});
await check("pages of accounts ask who is there and go on where they were asked for", async () => {
  const [{ id }] = await teacher.ok("GET", "classes"), p = await enter("teacher");
  await p.goto(base + "classes/" + id);
  await p.click("text=Go on without an account");
  await p.waitForSelector(".tiles");
  await p.goto(base + "classes/" + id);
  await p.click("text=For teachers");
  await p.fill(".login input[autocomplete=username]", "Real Teacher");
  await p.fill(".login input[type=password]", "password-t");
  await p.click(".login button.main");
  await p.waitForSelector("h1:has-text('10a')");
  // the session is over: the login first, not a page without the own projects
  data.run("DELETE FROM sessions");
  await p.goto(base);
  await p.waitForSelector(".login");
});
await check("after logging in, projects of this browser move into the account", async () => {
  await guest.goto(base);
  await guest.click(".enter");
  await guest.waitForURL(base + "login");
  await picture(guest, "front-login");
  await guest.fill(".login .login-code", code);
  await guest.click(".login button.main");
  await guest.waitForSelector("h1:has-text('Hello')");
  assert.equal(guest.url(), base);
  assert.equal(await guest.locator(".yours a:has-text('Classes and lists')").count(), 0);
  await guest.click("button:has-text('From this browser')");
  await guest.check("dialog label:has-text('Classes and lists') input");
  await picture(guest, "front-take");
  await guest.click("dialog #ok");
  await guest.waitForSelector(".yours a:has-text('Classes and lists')");
  await guest.waitForFunction(() => document.getElementById("toast").textContent.includes("in your account"));
  assert.equal(await guest.locator("button:has-text('From this browser')").count(), 0);
  await guest.click(".yours a:has-text('Classes and lists')");
  await ready(guest);
  assert.ok(await guest.evaluate(() => document.querySelector("codebude-ide").files["Mine.java"]));
  assert.equal(data.get("SELECT count(*) AS n FROM projects WHERE user = ?", user.id).n, 2);
});
await check("on a phone, dark, in German", async () => {
  const p = await enter("phone", { locale: "de-DE", viewport: { width: 390, height: 800 }, colorScheme: "dark" });
  await p.goto(base);
  await p.waitForSelector("h2:has-text('Aus der Galerie')");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await picture(p, "front-phone", { fullPage: true });
});
await check("no errors in the pages or the server", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

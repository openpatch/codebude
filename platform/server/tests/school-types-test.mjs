// node platform/server/tests/school-types-test.mjs [folder for pictures]: all types of projects on a server for schools: they run under its strict rules, in the gallery and as a task.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const root = fileURLToPath(new URL("../../../", import.meta.url)), shots = process.argv[2], folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-school-types-"));
const data = new Data(folder), problems = [], server = createServer({ data, app: path.join(root, "packages/ide/dist/app"), setupCode: "letmein", isLocalFine: true, log: { error: e => problems.push(e) } });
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
    for (const n in pages) await pages[n].screenshot({ path: `playground/build-school-types-${n}.png` }).catch(() => { });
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
/** Somebody who is logged in by `body`. */
const enter = async (name, address, body) => {
  const p = pages[name] = await (await browser.newContext({ locale: "en-US", viewport: { width: 1300, height: 900 } })).newPage();
  p.setDefaultTimeout(15000);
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


const teacher = await enter("teacher", "setup", { code: "letmein", school: "Lake School", name: "Ms Lake", password: "password-t" });
const room = await ok(teacher, "POST", "classes", { name: "10a" }), [first] = await ok(teacher, "GET", "classes");
const student = await enter("student", "join", { code: first.code }), other = await enter("other", "join", { code: first.code });
const EXAMPLES = [["python-turtle", "python", s => s.status === "Finished"], ["python-data", "python", s => s.console.includes("Warmest")], ["web-pages", "web", s => s.running], ["p5-landscape", "p5", s => s.running], ["blockflow-fish", "blockflow", s => s.running], ["assembler-line", "assembler", s => s.status === "Finished"], ["openscad-nameplate", "openscad", s => s.running], ["pythonscad-vase", "pythonscad", s => s.running], ["sql-library", "sql", s => s.status === "Ready for more"], ["typst-report", "typst", s => s.running], ["ev3-line", "ev3", s => s.running], ["calliope-face", "calliope", s => s.running]];
const until = async (p, job) => {
  for (let i = 0; i < (process.env.CI ? 1200 : 300); i++) {
    if (job(await state(p))) return;
    await p.waitForTimeout(50);
  }
  assert.fail(JSON.stringify(await state(p)));
};

await Promise.all([teacher, student, other].map(async (p, worker) => {
  for (const [id, type, isThere] of EXAMPLES.filter((_, i) => i % 3 === worker)) await check(`${id}: runs, goes into the gallery, runs there`, async () => {
    await p.goto(base + "?" + id + "#example=" + id);
    await ready(p);
    assert.equal(await p.getAttribute("codebude-ide", "libraries"), type);
    await p.evaluate(() => void document.querySelector("codebude-ide").run());
    await until(p, isThere);
    assert.equal((await state(p)).errors, 0);
    await p.waitForTimeout(300);
    const project = /projects\/([\w-]+)/.exec(p.url())[1];
    await menu(p, "Show in the gallery");
    await p.waitForSelector("dialog[open] .fields");
    assert.ok(await p.locator("dialog .shot").count(), "no picture");
    await p.locator("dialog .choices #ok[value=ok]").click();
    await toast(p, p === teacher ? "Everybody can see it now" : "in the studio of your class");
    const [mine] = await ok(p, "GET", `projects/${project}/gallery`);
    await p.goto(base + "gallery/" + mine.id);
    await p.click(".poster:enabled");
    await until(p, isThere);
    if (type === "sql") await p.locator("#stage td:has-text('Frankenstein')").first().waitFor();
    await p.waitForTimeout(300);
    await picture(p, "gallery-" + id);
  });
}));
await check("a task in Python with hidden tests: from the menu of tasks to the results", async () => {
  await teacher.goto(`${base}classes/${room.id}/tasks/new?from=test%20python&title=Numbers`);
  await ready(teacher);
  await teacher.locator("#panel label:has-text('visible') input[type=checkbox], #panel .tick input").first().check();
  assert.equal(await teacher.locator("#panel .libraries").count(), 0);
  assert.equal(await teacher.locator("#panel button:has-text('Add unit test')").count(), 1);
  await button(teacher, "Save", "#panel");
  await toast(teacher, "aved");
  const id = /tasks\/([\w-]+)/.exec(teacher.url())[1];
  await student.goto(base + "tasks/" + id);
  await ready(student);
  assert.deepEqual(await student.locator("codebude-ide").evaluate(i => Object.keys(i.files).filter(f => /test_|Solution/.test(f) && i.shadowRoot.querySelector("#files")?.textContent.includes(f))), []);
  await student.evaluate(() => document.querySelector("codebude-ide").setFile("numbers_tools.py", "def mean(numbers):\n    return sum(numbers) / len(numbers)\n\ndef count_even(numbers):\n    return len([n for n in numbers if n % 2 == 0])\n"));
  await button(student, "Hand in", "#panel");
  await toast(student, "Handed in");
  await student.waitForSelector("#panel :text('2 of 3 tests')");
  await picture(student, "task-python");
  await teacher.goto(base + "classes/" + room.id);
  await teacher.click(".overview td a");
  await ready(teacher);
  await teacher.waitForSelector("#panel .tests :text('test_mean_of_an_empty_list')");
  assert.deepEqual([await teacher.locator("#panel .tests .passed").count(), await teacher.locator("#panel .tests .failed, #panel .tests .error").count()], [2, 1]);
  await picture(teacher, "review-python");
});
await check("a drawing to copy: the template comes from the solution, students see it and are compared with it", async () => {
  await teacher.goto(`${base}classes/${room.id}/tasks/new?from=example%20openscad-empty&title=Wheel`);
  await ready(teacher);
  await teacher.locator("#panel .sides .chips button", { hasText: "Solution" }).click();
  await teacher.evaluate(() => document.querySelector("codebude-ide").setFile("main.scad", "color(\"red\") cylinder(r = 10, h = 4);\n"));
  await teacher.locator("#panel button:has-text('Make a template')").click();
  await toast(teacher, "template.png");
  await teacher.locator("#compare .compare-view canvas").waitFor();
  await picture(teacher, "template-teacher");
  await teacher.locator("#panel button:has-text('Check with the solution')").click();
  await teacher.locator("#panel .outcome .passed").waitFor();
  await teacher.locator("#panel label:has-text('visible') input[type=checkbox], #panel .tick input").first().check();
  await button(teacher, "Save", "#panel");
  await toast(teacher, "aved");
  const id = /tasks\/([\w-]+)/.exec(teacher.url())[1], given = await ok(student, "GET", "tasks/" + id);
  assert.equal(given.roles["template.png"], "target");
  assert.ok(!JSON.stringify(given).includes("cylinder"), "the solution is given away");
  await student.goto(base + "tasks/" + id);
  await ready(student);
  await student.locator("#compare .compare-view canvas").waitFor();
  assert.ok(!(await student.locator("#side").innerText()).includes("template.png"));
  await student.evaluate(() => void document.querySelector("codebude-ide").run());
  await student.waitForFunction(() => document.querySelector("codebude-ide").state.compare);
  assert.equal((await state(student)).compare.isSolved, false);
  await picture(student, "template-student");
  await button(student, "Hand in", "#panel");
  await student.waitForSelector("#panel :text('0 of 1 test')");
  await student.evaluate(() => document.querySelector("codebude-ide").setFile("main.scad", "color(\"red\") cylinder(h = 4, r = 10);\n"));
  await student.waitForFunction(() => document.querySelector("codebude-ide").state.compare?.isSolved);
  await button(student, "Hand in", "#panel");
  await student.waitForSelector("#panel :text('1 of 1 test')");
  const live = await ok(teacher, "GET", `tasks/${id}`);
  assert.equal(live.roles["template.png"], "target");
  await teacher.goto(base + "classes/" + room.id);
  await teacher.locator(".overview td a").first().click();
  await ready(teacher);
  await teacher.waitForSelector("#panel .tests .passed:has-text('Looks like the template')");
  await picture(teacher, "template-review");
});
await check("a collection: made on its page, offered by a task, and only what is taken is in the student's project", async () => {
  const star = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="#fc0"/></svg>'), dialog = teacher.locator("dialog:modal");
  await teacher.goto(base + "collections");
  await teacher.locator("main button.main").click();
  await dialog.locator(".fields input").first().fill("Sea");
  await dialog.locator(".choices #ok").click();
  await teacher.waitForURL(/collections\/[\w-]+$/);
  const collection = teacher.url().split("/").at(-1);
  const importer = teacher.locator(".importer"), into = files => importer.locator("input[type=file]").first().setInputFiles(files), row = text => importer.locator(".import-rows li", { hasText: text });
  await teacher.locator("main button.main").click();
  await into([{ name: "Star.svg", mimeType: "image/svg+xml", buffer: star }]);
  await row("Star.svg").locator("label:has-text('Folder') input").fill("Sky");
  await importer.locator(".import-end button.main").click();
  const enter = name => teacher.locator(".asset-tiles .folder", { hasText: name }).locator(".view").click(), up = () => teacher.locator(".asset-path button").first().click();
  await enter("Sky");
  await teacher.locator(".asset-tiles li", { hasText: "Star.svg" }).waitFor();
  await up();
  // a whole folder: what fits goes where it belongs, and it can be seen before
  const from = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-assets-"));
  for (const [f, bytes] of Object.entries({ "Pack/Tiere/Hund.svg": star, "Pack/weather.csv": "a,b", "Pack/ping.wav": "RIFF", "Pack/sprites/lost.svg": star, "Pack/.DS_Store": "x" })) {
    fs.mkdirSync(path.dirname(path.join(from, f)), { recursive: true });
    fs.writeFileSync(path.join(from, f), bytes);
  }
  await teacher.locator("main button.main").click();
  await importer.locator("input[webkitdirectory]").setInputFiles(path.join(from, "Pack"));
  await row("Hund.svg").waitFor();
  await teacher.waitForFunction(() => [...document.querySelectorAll(".samples img")].some(i => i.naturalWidth));
  await picture(teacher, "assets-import");
  await importer.locator("button", { hasText: "Add 4 files" }).click();
  await enter("Pack");
  await teacher.locator(".asset-tiles li", { hasText: "weather.csv" }).waitFor();
  assert.deepEqual((await teacher.locator(".asset-tiles b").allInnerTexts()), ["sprites", "Tiere", "ping.wav", "weather.csv"]);
  await picture(teacher, "assets-folder");
  // large, and the next one
  await teacher.locator(".asset-tiles li", { hasText: "ping.wav" }).locator(".view").click();
  await teacher.locator(".viewer audio[controls]").waitFor();
  await teacher.locator(".viewer button[aria-label=Next]").press("ArrowRight");
  await teacher.locator(".viewer b", { hasText: "weather.csv" }).waitFor();
  await teacher.keyboard.press("Escape");
  await teacher.locator(".viewer").waitFor({ state: "detached" });
  await up();
  await enter("Sky");
  fs.rmSync(from, { recursive: true });
  assert.deepEqual((await ok(teacher, "GET", "collections/" + collection)).files.map(f => f.path), ["Pack/Tiere/Hund.svg", "Pack/ping.wav", "Pack/sprites/lost.svg", "Pack/weather.csv", "Sky/Star.svg"].sort(new Intl.Collator("en", { numeric: true }).compare));
  await teacher.locator(".asset-tiles li", { hasText: "Star.svg" }).getByRole("button", { name: /Change/ }).click();
  await dialog.locator(".fields input").first().fill("Sun");
  await dialog.locator(".choices #ok").click();
  await teacher.locator(".asset-tiles li", { hasText: "Sun.svg" }).waitFor();
  // the same file again: it stays unless it shall be replaced
  await teacher.locator(".asset-tiles li", { hasText: "Sun.svg" }).locator(".view").click();
  await teacher.waitForFunction(() => document.querySelector(".viewer img")?.naturalWidth === 40);
  await teacher.locator(".viewer small", { hasText: "40 × 40" }).waitFor();
  await picture(teacher, "assets-viewer");
  await teacher.locator(".viewer button", { hasText: "Close" }).click();
  await up();
  await enter("Pack");
  // new files go into the folder that is open
  await teacher.locator("main button.main").click();
  await into([{ name: "weather.csv", mimeType: "text/csv", buffer: Buffer.from("new") }]);
  await importer.locator("label", { hasText: "Replace 1 file" }).waitFor();
  assert.ok(await importer.locator(".import-end button.main").isDisabled());
  await importer.locator("label", { hasText: "Replace 1 file" }).locator("input").check();
  await importer.locator(".import-end button.main").click();
  await importer.waitFor({ state: "detached" });
  assert.equal(await teacher.evaluate(async c => (await fetch(`/api/assets/${c}/Pack%2Fweather.csv`)).text(), collection), "new");
  // several at once: another topic, and gone
  await up();
  await teacher.locator("input[type=search]").fill(".svg");
  for (const n of ["Sun.svg", "Hund.svg"]) await teacher.locator(".asset-tiles li", { hasText: n }).locator("input").check();
  assert.ok(await teacher.locator(".picked-bar").evaluate(e => { const { top, bottom } = e.getBoundingClientRect(); return top > 0 && bottom <= innerHeight; }), "what can be done with them is in sight");
  await picture(teacher, "assets-picked");
  await teacher.locator(".picked-bar button", { hasText: "Put into a folder" }).click();
  await dialog.locator(".fields input").fill("Space");
  await dialog.locator(".choices #ok").click();
  await teacher.locator(".asset-tiles small", { hasText: "Space" }).first().waitFor();
  await teacher.locator("input[type=search]").fill("");
  // a folder gets another name, with everything in it
  await teacher.locator(".asset-tiles .folder", { hasText: "Pack" }).getByRole("button", { name: /Change/ }).click();
  await dialog.locator(".fields input").first().fill("Things");
  await dialog.locator(".choices #ok").click();
  await teacher.locator(".asset-tiles .folder", { hasText: "Things" }).waitFor();
  // a folder into another one stays a folder
  await teacher.locator(".asset-tiles .folder", { hasText: "Space" }).locator("input").check();
  await teacher.locator(".picked-bar button", { hasText: "Put into a folder" }).click();
  await dialog.locator(".fields input").fill("Things");
  await dialog.locator(".choices #ok").click();
  await enter("Things");
  await enter("Space");
  await up();
  assert.deepEqual((await ok(teacher, "GET", "collections/" + collection)).files.map(f => f.path).filter(f => f.includes("Space")), ["Things/Space/Hund.svg", "Things/Space/Sun.svg"]);
  await enter("Things");
  assert.equal(await teacher.locator(".picked-bar").count(), 0);
  await teacher.locator(".asset-tiles li", { hasText: "ping.wav" }).locator("input").check();
  await teacher.locator(".picked-bar button", { hasText: "Remove" }).click();
  await dialog.locator(".choices #ok").click();
  await teacher.locator(".asset-tiles li", { hasText: "ping.wav" }).waitFor({ state: "detached" });
  await up();
  await teacher.locator("input[type=search]").fill("hund");
  assert.deepEqual(await teacher.locator(".asset-tiles b").allInnerTexts(), ["Hund.svg"]);
  await teacher.locator("input[type=search]").fill("");
  await teacher.waitForFunction(() => [...document.querySelectorAll(".asset-tiles img")].every(i => i.complete && i.naturalWidth));
  await picture(teacher, "assets-page");
  const size = teacher.viewportSize();
  await teacher.setViewportSize({ width: 390, height: 800 });
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing is wider than a phone");
  await picture(teacher, "assets-phone");
  await teacher.setViewportSize(size);
  await teacher.goto(base + "collections");
  await teacher.locator(".asset-cards a", { hasText: "Sea" }).waitFor();
  // many collections at once, from an archive and a Scratch project
  const zipped = await teacher.evaluate(async star => {
    const { zip } = await import("/standalone/codebude-files.js"), text = t => new TextEncoder().encode(t);
    const pack = async all => [...new Uint8Array(await zip(all).arrayBuffer())], hash = "0123456789abcdef0123456789abcdef";
    const target = (name, more) => ({ name, isStage: false, variables: {}, lists: {}, broadcasts: {}, blocks: {}, comments: {}, currentCostume: 0, costumes: [{ name: name + "-1", assetId: hash, md5ext: hash + ".svg", dataFormat: "svg", rotationCenterX: 0, rotationCenterY: 0 }], sounds: [], ...more });
    return { packs: await pack([["Woods/Trees/oak.svg", text(star)], ["Woods/Trees/elm.svg", text(star)], ["Town/sounds/bell.wav", text("RIFF")], ["Town/house.svg", text(star)]]), game: await pack([["project.json", text(JSON.stringify({ targets: [target("Stage", { isStage: true }), target("Cat")], monitors: [], extensions: [], meta: { semver: "3.0.0" } }))], [hash + ".svg", text(star)]]) };
  }, star.toString());
  await teacher.locator("main button", { hasText: "Import" }).click();
  await into([{ name: "Packs.zip", mimeType: "application/zip", buffer: Buffer.from(zipped.packs) }, { name: "Game.sb3", mimeType: "", buffer: Buffer.from(zipped.game) }]);
  await row("Cat").waitFor();
  await picture(teacher, "assets-import-many");
  const wide = teacher.viewportSize();
  await teacher.setViewportSize({ width: 390, height: 800 });
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the import fits on a phone");
  await picture(teacher, "assets-import-phone");
  await teacher.setViewportSize(wide);
  await importer.locator("button", { hasText: "Add 7 files to 3 collections" }).click();
  await teacher.locator(".asset-cards a", { hasText: "Woods" }).waitFor();
  const made = Object.fromEntries(await Promise.all((await ok(teacher, "GET", "collections")).map(async c => [c.name, (await ok(teacher, "GET", "collections/" + c.id)).files.map(f => f.path)])));
  assert.deepEqual([made.Woods, made.Town, made.Game], [["Trees/elm.svg", "Trees/oak.svg"], ["house.svg", "sounds/bell.wav"], ["backdrops/Stage-1.svg", "sprites/Cat/Cat-1.svg", "sprites/Cat/code.scratch"]]);
  await picture(teacher, "assets-list");
  await teacher.locator("main button", { hasText: "git" }).click();
  await dialog.locator("code", { hasText: "git/assets.git codebude-assets" }).waitFor();
  await picture(teacher, "assets-git");
  await dialog.locator(".choices #ok").click();
  // in a task: also a sprite of the project, with its blocks
  await teacher.goto(`${base}classes/${room.id}/tasks/new?from=example%20blockflow-fish&title=Sea`);
  await ready(teacher);
  await teacher.locator("#panel .offers button").click();
  await dialog.locator("select").first().selectOption("Fish");
  await dialog.locator("select").nth(1).selectOption({ label: "Game" });
  await dialog.locator(".choices #ok").click();
  await toast(teacher, "have been added");
  await teacher.locator("#panel .offers label", { hasText: "of the server" }).locator("input").uncheck();
  await teacher.locator("#panel .offers label", { hasText: "Sea" }).locator("input").check();
  await teacher.locator("#panel .offers label", { hasText: "Game" }).locator("input").check();
  await teacher.locator("#panel .tick", { hasText: "visible" }).or(teacher.locator("#panel .fields .tick")).first().locator("input").check();
  await teacher.locator("#panel .offers").scrollIntoViewIfNeeded();
  await picture(teacher, "assets-teacher");
  await button(teacher, "Save", "#panel");
  await toast(teacher, "aved");
  const id = /tasks\/([\w-]+)/.exec(teacher.url())[1];
  const { offer } = await ok(teacher, "GET", "tasks/" + id), named = (await ok(teacher, "GET", "collections")).filter(c => ["Sea", "Game"].includes(c.name)).map(c => c.id);
  assert.deepEqual([offer.server, offer.collections.toSorted()], [false, named.sort()]);
  await student.goto(base + "tasks/" + id);
  await ready(student);
  const add = student.locator('codebude-ide .sprite-panel [data-key="add-sprite"]'), items = student.locator("dialog.asset-library .asset-item");
  await add.click();
  await student.locator("[role=menuitem]", { hasText: "From the asset library" }).click();
  await items.first().waitFor();
  assert.deepEqual(await items.allInnerTexts(), ["Cat", "Fish"]);
  await picture(student, "assets-choose");
  await items.filter({ hasText: "Fish" }).click();
  await student.waitForFunction(() => document.querySelector("codebude-ide").files["Fish 2/code.scratch"]?.includes("blocks"));
  await button(student, "Hand in", "#panel");
  await toast(student, "Handed in");
  const { changes } = await student.evaluate(() => ({ changes: document.querySelector("codebude-ide").changes }));
  assert.deepEqual(Object.keys(changes.assets).sort(), ["Fish 2/fish-1.svg", "Fish 2/fish-2.svg"]);
  // what has been taken stays, whatever happens to the collection
  await teacher.goto(base + "collections/" + collection);
  await teacher.locator("main button", { hasText: "Delete collection" }).click();
  await dialog.locator("text=also from 1 task").waitFor();
  await dialog.locator(".choices #ok").click();
  await teacher.waitForURL(/collections$/);
  await student.reload();
  await ready(student);
  assert.ok(await student.evaluate(() => "Fish 2/fish-1.svg" in document.querySelector("codebude-ide").assets));
});
await check("where to go: a list for several classes, at the bottom when narrow", async () => {
  await ok(teacher, "POST", "classes", { name: "9b" });
  await teacher.goto(base);
  await teacher.waitForSelector(".places");
  await picture(teacher, "nav-teacher");
  await teacher.click(".places button:has-text('Classes')");
  await picture(teacher, "nav-classes");
  await teacher.click(".places .list a:has-text('9b')");
  await teacher.waitForSelector("h1:has-text('9b')");
  assert.equal(await teacher.locator(".places [aria-current]").first().innerText(), "Classes");
  for (const [p, name] of [[teacher, "teacher"], [student, "student"]]) {
    await p.goto(base);
    await p.waitForSelector(".tiles");
    await p.setViewportSize({ width: 400, height: 800 });
    const bar = await p.locator(".places").boundingBox();
    assert.deepEqual([bar.x, bar.width, bar.y + bar.height], [0, 400, 800]);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 400);
    await picture(p, "nav-narrow-" + name);
  }
  assert.deepEqual(await student.locator(".places li").allInnerTexts(), ["Overview", "Gallery"]);
  await teacher.click(".places button:has-text('Classes')");
  await picture(teacher, "nav-narrow-classes");
  await teacher.click(".places .list a:has-text('10a')");
  await teacher.waitForSelector("h1:has-text('10a')");
});
await check("collections from an address, and what is new there", async () => {
  const files = { "library.json": JSON.stringify({ collections: [{ name: "Heroes", type: "general" }, { name: "Pets", type: "blocks" }], pictures: { library: ["Knight", "Boy"].map(n => ({ name: "walk", url: `Heroes/${n}/walk.svg`, folder: `Heroes/${n}` })) }, sprites: { library: [{ name: "Tom", costumes: [{ name: "tom", url: "Pets/sprites/Tom/tom.svg" }], sounds: [] }] } }) };
  for (const n of ["Heroes/Knight/walk", "Heroes/Boy/walk", "Pets/sprites/Tom/tom"]) files[n + ".svg"] = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9" fill="#c33"/></svg>';
  const far = http.createServer((q, a) => a.writeHead(files[decodeURIComponent(q.url.slice(1))] ? 200 : 404).end(files[decodeURIComponent(q.url.slice(1))]));
  await new Promise(done => far.listen(0, "127.0.0.1", done));
  await teacher.setViewportSize({ width: 1300, height: 900 });
  await teacher.goto(base + "collections");
  const from = async address => {
    await button(teacher, "From an address", "main");
    await teacher.locator("dialog[open] .fields input").fill(address);
    await picture(teacher, "address");
    await teacher.locator("dialog[open] button", { hasText: "Next" }).click();
  }, there = `http://127.0.0.1:${far.address().port}`;
  await from(there + "/nothing");
  await toast(teacher, "Nothing comes from this address");
  await from(there);
  await teacher.locator("dialog[open] label", { hasText: "Heroes (2 files)" }).waitFor();
  await picture(teacher, "address-choose");
  await teacher.locator("dialog[open] label", { hasText: "Pets" }).locator("input").uncheck();
  await teacher.locator("dialog[open] button", { hasText: "Copy" }).click();
  await teacher.waitForURL(/collections\/[\w-]+$/);
  await toast(teacher, "2 new");
  await teacher.locator(".asset-tiles .folder", { hasText: "Knight" }).waitFor();
  files["Heroes/Boy/walk.svg"] = files["Heroes/Boy/walk.svg"].replace("#c33", "#3c3");
  await teacher.locator("main button", { hasText: "Update" }).click();
  await toast(teacher, "1 changed");
  await picture(teacher, "address-collection");
  await teacher.locator("main button", { hasText: "Update" }).click();
  await toast(teacher, "Everything is up to date");
  // what is here already is not chosen again
  await teacher.goto(base + "collections");
  await from(there);
  assert.equal(await teacher.locator("dialog[open] label", { hasText: "Heroes" }).locator("input").isChecked(), false);
  assert.match(await teacher.locator("dialog[open] label", { hasText: "Heroes" }).innerText(), /already here/);
  await teacher.locator("dialog[open] button", { hasText: "Cancel" }).click();
  far.close();
});
await check("no errors in the pages and the server", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
data.close?.();
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

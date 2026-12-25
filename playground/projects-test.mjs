// node playground/projects-test.mjs: nothing gets lost: versions, a folder on the disk, the copy of everything, working offline.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`, temp = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-projects-"));
const browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US" }), p = await context.newPage(), problems = [];
p.setDefaultTimeout(8000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
// the browser's own file system stands in for the computer's: the same interface, without the dialog
await context.addInitScript(() => { window.showDirectoryPicker = () => navigator.storage.getDirectory(); });
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 10).join("\n"));
    await p.screenshot({ path: "playground/build-projects-failed.png" }).catch(() => { });
  }
}
const ready = () => p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const menu = async (head, item) => {
  await p.click(`.menus [data-menu="${head}"]`);
  await p.click(`.menu > div button:has-text("${item}")`);
};
const text = path => p.evaluate(path => document.querySelector("codebude-ide").files[path], path);
const set = (path, text) => p.evaluate(([path, text]) => document.querySelector("codebude-ide").setFile(path, text), [path, text]);
const toast = part => p.waitForFunction(part => document.getElementById("toast").textContent.includes(part), part);
/** Reads, writes or deletes (null) a file in the folder. */
const disk = (file, content) => p.evaluate(async ([file, content]) => {
  let folder = await navigator.storage.getDirectory();
  const parts = file.split("/"), name = parts.pop();
  try {
    for (const part of parts) folder = await folder.getDirectoryHandle(part);
    if (content === null) return void await folder.removeEntry(name);
    const handle = await folder.getFileHandle(name, { create: content !== undefined });
    if (content === undefined) return await (await handle.getFile()).text();
    const out = await handle.createWritable();
    await out.write(content);
    await out.close();
  } catch { return null; }
}, [file, content]);
const later = f => p.waitForFunction(f);

await p.goto(base + "app/#example=classes");
await ready();
const first = await p.evaluate(() => Object.keys(document.querySelector("codebude-ide").files).find(f => f.endsWith(".java"))), original = await text(first);

await check("a named version: go back, and forward again", async () => {
  await set(first, original + "// one\n");
  await menu("file", "Save version");
  await p.fill("#name", "First idea");
  await p.click("dialog #ok");
  await toast("saved");
  await set(first, original + "// two\n");
  await set("New.java", "class New { }\n");
  await menu("file", "Versions");
  await p.waitForSelector("dialog[open] .versions > div");
  const row = p.locator(".versions > div", { hasText: "First idea" });
  assert.match(await row.textContent(), /different: .*New\.java|different: New\.java/);
  await row.locator("button:has-text('Go back')").click();
  await toast("as it was");
  await ready();
  assert.equal(await text(first), original + "// one\n");
  assert.equal(await text("New.java"), undefined);
  await menu("file", "Versions");
  await p.waitForSelector("dialog[open] .versions > div");
  await p.locator(".versions > div", { hasText: "Automatic" }).first().locator("button:has-text('Go back')").click();
  await ready();
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["New.java"]);
  assert.equal(await text(first), original + "// two\n");
});
await check("while working, a version is kept every ten minutes", async () => {
  await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 11 * 60000; });
  await set(first, original + "// three\n");
  await p.waitForTimeout(700);
  await menu("file", "Versions");
  await p.waitForSelector("dialog[open] .versions > div");
  const rows = await p.locator(".versions > div").count();
  assert.ok(rows >= 3, String(rows));
  await p.click("dialog #ok");
});
let name;
await check("a project in a folder: writing, reading, deleting", async () => {
  await menu("file", "Save in a folder");
  await toast("also in the folder");
  name = await p.textContent(".menus .folder");
  assert.equal(await disk(`${name}/${first}`), original + "// three\n");
  await set("zoo/Lion.java", "package zoo;\nclass Lion { }\n");
  await p.waitForTimeout(2200);
  assert.match(await disk(`${name}/zoo/Lion.java`), /class Lion/);
  // somebody works with another program in the folder
  await disk(`${name}/${first}`, original + "// outside\n");
  await disk(`${name}/Extra.java`, "class Extra { }\n");
  await p.evaluate(() => dispatchEvent(new Event("focus")));
  await toast("Changed in the folder");
  assert.equal(await text(first), original + "// outside\n");
  assert.match(await text("Extra.java"), /Extra/);
  await disk(`${name}/zoo/Lion.java`, null);
  await p.evaluate(() => dispatchEvent(new Event("focus")));
  await p.waitForTimeout(2000);
  assert.match(await disk(`${name}/zoo/Lion.java`), /class Lion/, "a file that is missing there is written again");
});
await check("the folder is there again after loading the page, also with changes made meanwhile", async () => {
  await disk(`${name}/Extra.java`, "class Extra { int n; }\n");
  await p.reload();
  await ready();
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Extra.java"]?.includes("int n"));
  assert.equal(await p.textContent(".menus .folder"), name);
  const versions = await p.evaluate(async () => (await new Promise(r => { const q = indexedDB.open("codebude-app"); q.onsuccess = () => { const a = q.result.transaction("versions").objectStore("versions").getAll(); a.onsuccess = () => r(a.result); }; })).length);
  assert.ok(versions >= 4);
});
await check("all projects in one ZIP, and back", async () => {
  await menu("file", "All projects");
  await p.click(".cards button:has-text('Catch the bees')");
  await p.waitForURL(/projects\/\?id=/);
  await ready();
  await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.setFile("mine.bin", new Uint8Array([1, 2, 255])); });
  await p.waitForTimeout(600);
  await menu("file", "All projects");
  await p.waitForSelector(".notice");
  const [download] = await Promise.all([p.waitForEvent("download"), p.click(".notice button")]), file = path.join(temp, "backup.zip");
  await download.saveAs(file);
  await toast("2 projects are");
  assert.equal(await p.locator(".notice").count(), 0);
  const other = await browser.newContext({ locale: "en-US" }), q = await other.newPage();
  await q.goto(base + "app/");
  await q.setInputFiles("#zip", file);
  await q.click(".cards a:has-text('Catch the bees')");
  await q.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  assert.deepEqual(await q.evaluate(() => [...document.querySelector("codebude-ide").assets["mine.bin"]]), [1, 2, 255]);
  await other.close();
});
await check("every project has an address: at once back, loading again, what does not exist", async () => {
  const card = p.locator(".cards a").first(), title = await card.locator("b").textContent();
  await card.click();
  await ready();
  const address = p.url();
  assert.match(address, /projects\/\?id=[\w-]+$/);
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("Late.java", "class Late { }"));
  await p.goBack(); // before it has saved by itself
  await p.waitForSelector(".cards");
  await p.goForward();
  await ready();
  assert.equal(p.url(), address);
  assert.equal(await p.title(), `${title} – Codebude`);
  assert.equal(await text("Late.java"), "class Late { }");
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("Later.java", "class Later { }"));
  await p.click(".menus .home");
  await p.waitForSelector(".cards");
  await p.goto(address);
  await ready();
  assert.equal(await text("Later.java"), "class Later { }");
  await p.goto(base + "app/projects/?id=nothing");
  await p.waitForSelector(".notice:has-text('not in this browser')");
  await p.waitForSelector(".cards a");
});
await check("without a place to keep projects, everything stays on one page", async () => {
  const other = await browser.newContext({ locale: "en-US" }), q = await other.newPage();
  await q.addInitScript(() => { indexedDB.open = () => { throw new Error("private"); }; });
  await q.goto(base + "app/");
  await q.click(".cards button:has-text('Catch the bees')");
  await q.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  await q.evaluate(() => document.querySelector("codebude-ide").setFile("Mine.java", "class Mine { }"));
  await q.click(".menus .home");
  await q.click(".cards a:has-text('Catch the bees')");
  await q.waitForFunction(() => document.querySelector("codebude-ide")?.files["Mine.java"]);
  await other.close();
});
await check("the app without a connection, with everything it needs to run a game", async () => {
  const own = await serve(0), address = `http://127.0.0.1:${own.address().port}/site/app/?offline`, other = await browser.newContext({ locale: "en-US" }), q = await other.newPage();
  q.setDefaultTimeout(10000);
  await q.goto(address);
  await q.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
  // Python is large, so it is only kept once it has been used
  const python = async () => {
    await q.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
    await q.evaluate(() => document.querySelector("codebude-ide").run());
    await q.waitForFunction(() => document.querySelector("codebude-ide").state.status === "Finished", null, { timeout: 20000 });
  };
  await q.goto("about:blank");
  await q.goto(address + "#example=python-turtle");
  await python();
  await q.waitForTimeout(500);
  own.closeAllConnections();
  await new Promise(r => own.close(r));
  await q.goto("about:blank"); // only another hash would not load the page again
  await q.goto(address + "#example=python-turtle");
  await python();
  await q.goto("about:blank");
  await q.goto(address + "#example=tiled");
  await q.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  await q.evaluate(() => document.querySelector("codebude-ide").run());
  await q.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas"));
  await q.evaluate(() => { document.querySelector("codebude-ide").stop(); document.querySelector("codebude-ide").showFile("Level1.tmx"); });
  await q.waitForSelector("#preview .map-editor");
  await q.reload(); // the project's own page
  await q.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  await other.close();
});
await check("no errors in the page", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
fs.rmSync(temp, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

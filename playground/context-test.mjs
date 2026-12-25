// node playground/context-test.mjs [folder for pictures]: the menus at a right click, for files, tabs and code.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), browser = await chromium.launch(), p = await (await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 860 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage(), problems = [], shots = process.argv[2];
p.setDefaultTimeout(8000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 14).join("\n"));
    await p.screenshot({ path: "playground/build-context-failed.png" }).catch(() => { });
  }
}
await p.goto(`http://127.0.0.1:${server.address().port}/app/#example=empty`);
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const start = () => p.evaluate(() => {
  const i = document.querySelector("codebude-ide");
  i.storage = null;
  i.open({ assets: {}, files: {
    "Main.java": "public class Main {\n  public static void main(String[] args) {\n    Dog dog = new Dog();\n    dog.bark();\n    System.out.println(dog.age);\n  }\n}\n",
    "Dog.java": "public class Dog {\n  int age = 3;\n  void bark() { System.out.println(\"Dog\" + age); }\n}\n", "levels/one.txt": "abc",
  } });
});
const files = () => p.evaluate(() => document.querySelector("codebude-ide").files), row = path => p.locator(`#tree [data-path="${path}"]`), menu = p.locator(".context"), choose = text => menu.locator(`button:has-text("${text}")`).click();
const texts = () => menu.locator("button:enabled").evaluateAll(l => l.map(b => b.firstChild.textContent)), answer = async name => {
  await p.locator("codebude-ide dialog[open] input").fill(name);
  await p.keyboard.press("Enter");
}, until = async (file, part) => (await p.waitForFunction(([f, t]) => document.querySelector("codebude-ide").files[f]?.includes(t), [file, part]), files());
/** The right mouse button on a word in the code. */
const word = async (text, nth = 0) => {
  const at = await p.evaluate(([text, nth]) => {
    const all = document.createTreeWalker(document.querySelector("codebude-ide").shadowRoot.querySelector(".cm-content"), NodeFilter.SHOW_TEXT);
    for (let n; (n = all.nextNode());) for (let i = n.data.indexOf(text); i >= 0; i = n.data.indexOf(text, i + 1)) if (nth-- === 0) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + text.length);
      const b = r.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2];
    }
  }, [text, nth]);
  await p.mouse.click(...at, { button: "right" });
  await menu.waitFor();
};

await check("a class gets another name everywhere, from the tree", async () => {
  await start();
  await row("Dog.java").click({ button: "right" });
  if (shots) await p.screenshot({ path: shots + "/context-tree.png" });
  await choose("Rename class everywhere");
  await answer("Cat");
  const f = await until("Cat.java", "class Cat");
  assert.match(f["Main.java"], /Cat dog = new Cat\(\)/);
  assert.equal("Dog.java" in f, false);
});
await check("a file: move, duplicate, save, copy the path, delete", async () => {
  await start();
  await row("levels/one.txt").click({ button: "right" });
  assert.equal((await texts()).includes("Rename class everywhere …"), false);
  await choose("Rename or move");
  await answer("two.txt");
  await until("two.txt", "abc");
  await row("Dog.java").click({ button: "right" });
  await choose("Duplicate");
  const f = await until("Dog2.java", "class Dog2");
  assert.match(f["Dog2.java"], /void bark/);
  await row("two.txt").click({ button: "right" });
  const [file] = await Promise.all([p.waitForEvent("download"), choose("Save to this")]);
  assert.equal(fs.readFileSync(await file.path(), "utf8"), "abc");
  await row("two.txt").click({ button: "right" });
  await choose("Copy path");
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "two.txt");
  await row("two.txt").click({ button: "right" });
  await choose("Delete");
  await p.locator("codebude-ide dialog[open] #ok").click();
  await p.waitForFunction(() => !("two.txt" in document.querySelector("codebude-ide").files));
});
await check("a folder: a new file in it, another name", async () => {
  await start();
  await row("levels/").click({ button: "right" });
  await choose("New file here");
  assert.equal(await p.locator("codebude-ide dialog[open] input").inputValue(), "levels/");
  await answer("levels/three.txt");
  await p.waitForFunction(() => "levels/three.txt" in document.querySelector("codebude-ide").files);
  await row("levels/").click({ button: "right" });
  await choose("Rename or move folder");
  await answer("maps");
  await until("maps/one.txt", "abc");
  assert.ok("maps/three.txt" in await files());
});
await check("the code: rename, where it is used, go to the declaration", async () => {
  await start();
  await p.evaluate(() => document.querySelector("codebude-ide").showFile("Main.java"));
  await word("bark");
  if (shots) await p.screenshot({ path: shots + "/context-code.png" });
  await choose("Rename bark");
  await answer("speak");
  assert.match((await until("Dog.java", "void speak()"))["Main.java"], /dog\.speak\(\)/);
  await word("speak");
  await choose("Where speak is used");
  await menu.locator("kbd:text('Dog.java:3')").waitFor();
  assert.deepEqual(await menu.locator("kbd").allTextContents(), (await menu.locator("kbd").allTextContents()).filter(t => /^(Dog|Main)\.java:\d+$/.test(t)));
  await choose("void speak");
  await p.waitForFunction(() => document.querySelector("codebude-ide").cursor.file === "Dog.java" && document.querySelector("codebude-ide").cursor.line === 3);
  await p.evaluate(() => document.querySelector("codebude-ide").showFile("Main.java"));
  await word("speak");
  await choose("Go to where speak");
  await p.waitForFunction(() => document.querySelector("codebude-ide").cursor.file === "Dog.java");
});
await check("cut, copy and paste; keywords have no name to change", async () => {
  await start();
  await p.evaluate(() => document.querySelector("codebude-ide").showFile("Main.java"));
  await word("public");
  assert.deepEqual(await texts(), ["Paste", "Select all", "Breakpoint on or off"]);
  await choose("Select all");
  await word("Main");
  await choose("Cut");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Main.java"] === "");
  await p.locator(".cm-content").click({ button: "right" });
  await choose("Paste");
  await until("Main.java", "dog.bark();");
});
await check("keys, a click elsewhere, a tab, the edge of the window", async () => {
  await start();
  await p.evaluate(() => { for (const f of ["Dog.java", "Main.java"]) document.querySelector("codebude-ide").showFile(f); });
  await row("Dog.java").click({ button: "right" });
  await p.keyboard.press("Escape");
  assert.equal(await menu.count(), 0);
  await row("Dog.java").click({ button: "right" });
  await p.mouse.click(700, 20);
  assert.equal(await menu.count(), 0);
  await row("Dog.java").click({ button: "right" });
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("codebude-ide").cursor.file === "Dog.java");
  await p.locator("#open-files .opened", { hasText: "Main.java" }).click({ button: "right" });
  await choose("Close other tabs");
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelectorAll("#open-files .opened").length === 1);
  await p.setViewportSize({ width: 1400, height: 420 });
  await p.locator("#tree").click({ button: "right", position: { x: 60, y: 90 } });
  const box = await menu.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 420, JSON.stringify(box));
});
await check("a box of the class diagram is whole while it is dragged", async () => {
  await p.setViewportSize({ width: 1400, height: 860 });
  await start();
  const box = p.locator('#diagram .box[data-id="Dog"]');
  await box.waitFor();
  const from = await box.boundingBox();
  await p.mouse.move(from.x + 20, from.y + 10);
  await p.mouse.down();
  await p.mouse.move(from.x + 60, from.y + 210, { steps: 5 });
  const [svg, now] = [await p.locator("#diagram svg").boundingBox(), await box.boundingBox()];
  if (shots) await p.screenshot({ path: shots + "/drag.png" });
  await p.mouse.up();
  assert.ok(Math.abs(now.y - from.y - 200) < 3 && Math.abs(now.x - from.x - 40) < 3, JSON.stringify([from, now]));
  assert.ok(svg.y + svg.height >= now.y + now.height && svg.x + svg.width >= now.x + now.width, JSON.stringify([svg, now]));
});
await check("no errors in the page", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

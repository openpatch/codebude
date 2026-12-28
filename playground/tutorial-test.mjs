// node playground/tutorial-test.mjs [folder for pictures or -]: tutorial.md as a card with steps, in the element and in the app.
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";
import { readSteps, tutorialIn } from "../packages/ide/src/tutorial.js";
import { serve } from "./server.mjs";

const shots = process.argv[2] === "-" ? null : process.argv[2];
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 14).join("\n"));
  }
}
await check("steps begin with ##, but not inside code", () => {
  assert.deepEqual(readSteps("# All\n\nHello\n\n## One ##\r\ntext\n```md\n## no\n````\n~~~\n## Two\n### small\n"), { title: "All", steps: [{ title: "", text: "Hello" }, { title: "One", text: "text\n```md\n## no\n````\n~~~\n## Two\n### small" }] });
  assert.deepEqual(readSteps("## A\n```\n# x\n```\n## B"), { title: "", steps: [{ title: "A", text: "```\n# x\n```" }, { title: "B", text: "" }] });
  assert.deepEqual(readSteps("only text"), { title: "", steps: [{ title: "", text: "only text" }] });
  assert.deepEqual(readSteps("\n \n").steps, []);
});
await check("the file for the language comes first", () => {
  assert.equal(tutorialIn(["a.md", "tutorial.md", "tutorial.de.md"], "de"), "tutorial.de.md");
  assert.equal(tutorialIn(["tutorial.md", "tutorial.de.md"], "en"), "tutorial.md");
  assert.equal(tutorialIn(["Tutorial.de.md"], "en"), "Tutorial.de.md");
  assert.equal(tutorialIn(["docs/tutorial.md", "my-tutorial.md"], "en"), undefined);
});

const files = await serve(0, { "access-control-allow-origin": "*" }), at = `http://127.0.0.1:${files.address().port}`;
const page = `<!doctype html><html lang="en"><meta charset="utf-8"><title>x</title><script type="module" src="${at}/ide/codebude-ide.js"></script>
<codebude-ide lang="en" storage-key="t"><script type="text/x-java" data-file="Main.java">public class Main { public static void main(String[] a) { System.out.println("hi"); } }</script>
<script type="text/plain" data-file="tutorial.md" data-readonly>
# Bees

Hello **you**

## First
![red](red.svg) <b onclick=x>no</b>

## Second
[the program](Main.java) ![film](film.mp4)
</script><link data-file="red.svg" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'/%3E"><link data-file="film.mp4" href="data:video/mp4;base64,AAAA"></codebude-ide></html>`;
const outer = http.createServer((q, r) => { r.writeHead(q.url === "/" ? 200 : 404, { "content-type": "text/html" }); r.end(page); });
await new Promise(r => outer.listen(0, "127.0.0.1", r));
const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" }), p = await context.newPage(), problems = [];
p.setDefaultTimeout(8000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
const picture = name => shots && p.screenshot({ path: path.join(shots, `tutorial-${name}.png`) }), count = () => p.textContent("#tutorial .count"), step = () => p.evaluate(() => document.querySelector("codebude-ide").step);
const button = name => p.locator("#tutorial").getByRole("button", { name, exact: true });

await p.goto(`http://127.0.0.1:${outer.address().port}/`);
await check("in a page: forward, back, by the dots, with pictures, films and links", async () => {
  await p.locator("#tutorial").waitFor();
  assert.equal(await p.textContent("#tutorial .bar b"), "Bees");
  assert.equal(await count(), "1 / 3");
  assert.equal(await p.textContent("#tutorial .step strong"), "you");
  assert.equal(await button("Back").isDisabled(), true);
  const told = p.evaluate(() => new Promise(r => document.addEventListener("codebude-step", e => r(e.detail), { once: true })));
  await button("Next").click();
  assert.deepEqual(await told, { step: 2, steps: 3, title: "First" });
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#tutorial img")?.naturalWidth === 16);
  assert.equal(await p.locator("#tutorial .step b").count(), 0); // HTML stays text
  await button("Next").focus();
  await p.keyboard.press("Enter");
  assert.equal(await button("Next").count(), 0);
  assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").shadowRoot.activeElement.textContent), "Back"); // the keyboard is not lost at the end
  assert.match(await p.getAttribute("#tutorial video", "src"), /^data:video/);
  await button("Step 1").click();
  assert.equal(await step(), 1);
  await button("Step 3: Second").click();
  assert.equal(await p.getAttribute("#tutorial [aria-current]", "title"), "Step 3: Second");
  await picture("page");
  // it takes its own room and covers nothing
  const [card, columns] = await Promise.all(["#tutorial", "#columns"].map(s => p.locator(s).boundingBox()));
  assert.ok(card.y + card.height <= columns.y);
});
await check("folds, remembers the step, and follows its file", async () => {
  await p.reload();
  await p.locator("#tutorial").waitFor();
  assert.equal(await step(), 3);
  await button("Fold the tutorial").click();
  assert.equal(await p.locator("#tutorial .step").count(), 0);
  await button("Unfold the tutorial").click();
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("tutorial.md", "## Only one\nx"));
  assert.equal(await count(), "1 / 1");
  assert.deepEqual(await p.locator("#tutorial .ways button").allTextContents(), ["Hide"]);
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("tutorial.de.md", "## Eins\n## Zwei"));
  await p.evaluate(() => { document.querySelector("codebude-ide").lang = "de"; });
  assert.equal(await p.textContent("#tutorial .bar b"), "Anleitung");
  assert.equal(await count(), "2 / 2"); // the step is still known
  await p.evaluate(() => {
    const ide = document.querySelector("codebude-ide");
    ide.removeAttribute("storage-key"); // what the reader has added would come back
    ide.open({ files: { "Main.java": "" } });
  });
  assert.equal(await p.locator("#tutorial").isVisible(), false);
  assert.equal(await step(), null);
});
await check("at the end it can be hidden, stays so, and starts again", async () => {
  const again = p.locator("#tutorial-again");
  await p.goto(`http://127.0.0.1:${outer.address().port}/`);
  await p.evaluate(() => localStorage.clear());
  await p.goto("about:blank");
  await p.goto(`http://127.0.0.1:${outer.address().port}/`);
  await p.locator("#tutorial").waitFor();
  assert.equal(await step(), 1);
  assert.equal(await again.isVisible(), false);
  assert.equal(await button("Hide").count(), 0);
  await button("Next").click();
  await button("Next").dblclick(); // the second click meets "Hide", and is not meant
  assert.equal(await step(), 3);
  await p.waitForTimeout(600);
  const told = p.evaluate(() => new Promise(r => document.addEventListener("codebude-step", e => r(e.detail), { once: true })));
  await button("Hide").click();
  assert.deepEqual(await told, { step: 0, steps: 3, title: null });
  assert.equal(await p.locator("#tutorial").isVisible(), false);
  assert.equal(await again.textContent(), "Tutorial");
  await picture("hidden");
  await p.reload();
  await again.waitFor();
  assert.equal(await p.locator("#tutorial").isVisible(), false);
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("notes.txt", "x"));
  assert.equal(await step(), 0);
  await again.focus();
  await p.keyboard.press("Enter");
  assert.equal(await step(), 1);
  assert.equal(await again.isVisible(), false);
  assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").shadowRoot.activeElement.textContent), "Next");
});
await check("in the app: the example with blocks; the card floats, moves, and stays inside", async () => {
  await p.goto(at + "/app/#example=blockflow-steps");
  await p.locator("#tutorial .step").waitFor();
  assert.equal(await count(), "1 / 6");
  await p.locator(".blocklyBlockCanvas").first().waitFor({ state: "attached" });
  await button("Next").click();
  await picture("app");
  const bar = p.locator("#tutorial .bar"), before = await bar.boundingBox();
  await p.mouse.move(before.x + 60, before.y + 15);
  await p.mouse.down();
  await p.mouse.move(before.x - 40, before.y - 85, { steps: 4 });
  await p.mouse.up();
  const after = await bar.boundingBox();
  assert.deepEqual([Math.round(after.x - before.x), Math.round(after.y - before.y)], [-100, -100]);
  await p.setViewportSize({ width: 900, height: 600 });
  const small = await p.locator("#tutorial").boundingBox();
  assert.ok(small.x >= 0 && small.x + small.width <= 900 && small.y + 40 <= 600);
  await p.setViewportSize({ width: 390, height: 800 });
  await picture("phone");
  const [card, columns] = await Promise.all(["#tutorial", "#columns"].map(s => p.locator(s).boundingBox()));
  assert.ok(card.y + card.height <= columns.y && card.width <= 390);
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.reload();
  await p.locator("#tutorial .step").waitFor();
  assert.equal(await step(), 2);
  await button("Step 6: Your turn").click();
  await button("Hide").click();
  await picture("app-hidden");
  await p.reload();
  await p.locator("#tutorial-again").waitFor();
  assert.equal(await p.locator("#tutorial").isVisible(), false);
  await p.setViewportSize({ width: 390, height: 800 });
  await picture("phone-hidden");
  await p.locator("#tutorial-again").click();
  assert.equal(await count(), "1 / 6");
  await p.setViewportSize({ width: 1280, height: 800 });
});
await check("a card at the lower edge grows upwards, and the page stays where it is", async () => {
  await p.goto("about:blank");
  await p.goto(at + "/app/#example=python-empty");
  await p.locator(".cm-content").waitFor();
  const long = Array.from({ length: 12 }, (_, i) => `Line ${i}`).join("\n\n"), card = p.locator("#tutorial");
  await p.evaluate(text => document.querySelector("codebude-ide").setFile("tutorial.md", text), `## Short\nx\n\n## Long\n${long}\n\n## Short again\nx`);
  const shifted = () => p.evaluate(() => {
    const all = [];
    for (let e = document.querySelector("codebude-ide").shadowRoot.getElementById("tutorial"); e; e = e.parentElement ?? e.getRootNode().host) if (e.scrollTop) all.push([e.id || e.localName, e.scrollTop]);
    return all;
  });
  const drag = async (dx, dy) => {
    const b = await p.locator("#tutorial .bar").boundingBox();
    await p.mouse.move(b.x + 60, b.y + 15);
    await p.mouse.down();
    await p.mouse.move(b.x + 60 + dx, b.y + 15 + dy, { steps: 4 });
    await p.mouse.up();
  };
  const bottom = async () => { const b = await card.boundingBox(); return b.y + b.height; };
  await drag(-200, 800 - await bottom());
  const low = await card.boundingBox();
  await button("Next").click();
  await p.waitForTimeout(100);
  await picture("grown");
  assert.deepEqual(await shifted(), []);
  assert.ok(await bottom() <= 800.5, `ends at ${await bottom()}`);
  // where it was put is not forgotten
  await button("Next").click();
  await p.waitForTimeout(100);
  assert.equal(Math.round((await card.boundingBox()).y), Math.round(low.y));
  await button("Back").click();
  await p.waitForTimeout(100);
  // it may still be moved out of the way
  await drag(0, 250);
  assert.ok(await bottom() > 900);
  assert.deepEqual(await shifted(), []);
  await button("Fold the tutorial").click();
  await button("Unfold the tutorial").click();
  await p.waitForTimeout(100);
  assert.ok(await bottom() <= 800.5);
  assert.deepEqual(await shifted(), []);
});
await check("in the app: the menu writes the beginning, and the card follows while writing", async () => {
  await p.goto("about:blank");
  await p.goto(at + "/app/#example=python-empty");
  await p.locator(".cm-content").waitFor();
  assert.equal(await p.locator("#tutorial").isVisible(), false);
  await p.evaluate(() => document.querySelector("codebude-ide").command("new-tutorial"));
  assert.equal(await count(), "1 / 3");
  await p.keyboard.press("Control+End");
  await p.keyboard.type("\n## Third one\n");
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#tutorial .count").textContent === "1 / 4");
  await picture("write");
});
await check("no errors in the page", () => assert.deepEqual(problems, []));
await browser.close();
outer.close();
files.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);

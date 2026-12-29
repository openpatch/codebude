// node playground/panels-test.mjs [folder for pictures, or -] [only]: what each type of project has around the editor, what a page leaves out, and panels of a type.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const { base, all, ended, example, printed, run, shot, start } = await open("assembler");
const E = "document.querySelector('codebude-ide')", ide = (p, what) => p.evaluate(`${E}.${what}`);
const tabs = p => p.locator("#panels button:visible").evaluateAll(l => l.map(b => b.dataset.panel));
/** An IDE with these attributes, on a full page. */
async function make(p, attributes, files) {
  await p.goto(base);
  await p.waitForSelector("html[data-ready]");
  await p.evaluate(async ([attributes, files]) => {
    await import("./standalone/codebude-ide.js");
    const ide = document.createElement("codebude-ide");
    for (const [k, v] of Object.entries({ layout: "page", lang: "en", ...attributes })) ide.setAttribute(k, v);
    ide.style.height = "100vh";
    document.body.replaceChildren(ide);
    ide.open({ files });
  }, [attributes, files]);
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
}
const HELLO = { "Main.java": 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello");\n  }\n}\n' }, WRONG = { "Main.java": HELLO["Main.java"].replace('"Hello"', "hello") };

await all([
  ["the panels and exports of each type", async p => {
    const TEXT = ["problems", "console"];
    for (const [id, panels, exports, hasTree] of [
      ["classes", [...TEXT, "classes", "objects"], [], true], ["python-guess", TEXT, [], true], ["web-pages", TEXT, [], true], ["sql-library", [...TEXT, "classes"], ["export-database"], true], ["typst-worksheet", TEXT, ["export-pdf"], true],
      ["openscad-nameplate", TEXT, ["export-stl"], true], ["ev3-line", ["console"], [], false], ["calliope-face", ["console"], [], false], ["blockflow-fish", [], ["export-sb3"], true], ["assembler-dot", [...TEXT, "memory"], ["export-gb"], true],
    ]) {
      await example(p, id);
      assert.deepEqual(await ide(p, "panels"), panels, id);
      assert.deepEqual(await tabs(p), panels, id);
      assert.deepEqual(await ide(p, "actions.filter(a => a.isExport).map(a => a.id)"), exports, id);
      assert.equal(await ide(p, "canShowFiles"), hasTree, id);
      // sprites are below the stage: their tree waits until somebody opens it
      assert.equal(await p.locator("#side").isVisible(), hasTree && id !== "blockflow-fish", id);
      assert.equal(await p.locator("#show-tree").isVisible(), hasTree, id);
    }
  }],
  ["a robot with a second file has a file tree", async p => {
    await example(p, "ev3-line");
    await p.evaluate(`${E}.setFile("second.blocks", ${E}.files["main.blocks"])`);
    await p.locator("#side").waitFor();
    assert.ok(await p.locator("#show-tree").isVisible());
  }],
  ["a page leaves out panels and the file tree", async p => {
    await make(p, { panels: "console", "file-tree": "none" }, HELLO);
    assert.deepEqual([await ide(p, "panels"), await ide(p, "panel")], [["console"], "console"]);
    assert.ok(!await p.locator("#side").isVisible() && !await p.locator("#show-tree").isVisible());
    await run(p);
    await printed(p, "Hello");
    await make(p, { "file-tree": "none", layout: "compact" }, HELLO);
    assert.ok(!await p.locator("#show-tree").isVisible());
  }],
  ["without problems, mistakes are in the console; the way back", async p => {
    await make(p, { panels: "none" }, WRONG);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors);
    assert.ok(!await p.locator("#bottom").isVisible(), "nothing to say yet");
    await run(p);
    await printed(p, "Main.java:3");
    assert.equal(await ide(p, "panel"), "console");
    assert.ok(await p.locator("#console").isVisible());
    await p.evaluate(text => document.querySelector("codebude-ide").setFile("Main.java", text), HELLO["Main.java"]);
    await run(p);
    await printed(p, "Hello");
    await ended(p);
    assert.ok(await p.locator("#console").isVisible());
  }],
  ["with problems, Run opens them", async p => {
    await make(p, {}, WRONG);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors);
    await ide(p, "panel = 'console'");
    await run(p);
    await p.locator("#problems button").waitFor();
    assert.equal(await ide(p, "panel"), "problems");
  }],
  ["the memory stays open step by step, with the buttons for it", async p => {
    await start(p, { "main.asm": "        LOAD #5\n        STORE n\n        STORE PRINT\n        HALT\nn:      0\n" }, { run: false });
    assert.equal(await ide(p, "panel"), "memory");
    assert.equal(await p.locator("#stage .memory").count(), 0);
    await ide(p, "setBreakpoints({ 'main.asm': [1] })");
    await run(p);
    const paused = line => p.waitForFunction(l => { const s = document.querySelector("codebude-ide").state; return s.paused && s.status.endsWith("line " + l); }, line);
    await paused(1);
    assert.equal(await ide(p, "panel"), "memory");
    assert.ok(await p.locator("#own .cells").isVisible() && !await p.locator("#variables").isVisible());
    for (const line of [2, 3, 4]) {
      await p.locator('#debugger [data-step="into"]').click();
      await paused(line);
    }
    await shot(p, "panel-memory");
    assert.ok((await p.locator("#own .cells").boundingBox()).height > 140, "too few cells are seen");
    assert.equal(await ide(p, "panel"), "memory", "a text does not take the memory away from somebody who watches");
    assert.match(await p.locator("#own .row:not([hidden])", { hasText: /^\s*4n/ }).textContent(), /5/);
    await p.click('[data-panel="debugger"]');
    assert.ok(await p.locator("#variables").isVisible() && !await p.locator("#own").isVisible());
    await p.locator('#debugger [data-step=""]').click();
    await ended(p);
    assert.ok(!await p.locator("#debugger").isVisible());
  }],
  ["the first text of the mini PC is seen", async p => {
    await start(p, { "main.asm": "LOAD #5\nSTORE PRINT\nHALT\n" });
    await ended(p);
    assert.equal(await ide(p, "panel"), "console");
  }],
]);

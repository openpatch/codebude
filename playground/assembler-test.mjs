// node playground/assembler-test.mjs [folder for pictures, or -] [only]: the mini PC in the IDE: screen, registers, memory, input, debugger, keys, mistakes, help.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open } from "./ide-parts.mjs";

const { start, run, printed, ended, line, shot, state, example, all, themed } = await open("assembler");
const E = "document.querySelector('codebude-ide')", program = id => fs.readFileSync(new URL(`../platform/server/src/web/examples/assembler-${id}/main.asm`, import.meta.url), "utf8");
/** The colour of the pixel at this column and row. */
const pixel = (p, x, y) => p.locator("#stage canvas").evaluate((c, [x, y]) => [...c.getContext("2d").getImageData(x * 16 + 8, y * 16 + 8, 1, 1).data].slice(0, 3).join(), [x, y]);
const RED = "229,56,59", BLACK = "0,0,0", YELLOW = "255,214,10";
const until = (p, what, arg) => p.waitForFunction(what, arg).catch(async () => assert.fail(`never ${what}: ${JSON.stringify(await state(p))}`));
const paused = p => until(p, () => document.querySelector("codebude-ide").state.paused);
const register = (p, i) => p.locator(".asm-view dd b").nth(i).textContent();
/** The row of a cell in the memory: [mark, address, name, bits, number, command]. */
const row = (p, address) => p.locator(".asm-view .cells").evaluate((box, address) => {
  const found = [...box.querySelectorAll(".row:not([hidden])")].find(r => r.children[1].textContent === String(address));
  return found && [...found.children].map(c => c.textContent);
}, address);
const breakpoints = (p, lines) => p.evaluate(lines => document.querySelector("codebude-ide").setBreakpoints({ "main.asm": lines }), lines);
const variables = p => p.locator("#variables tr").evaluateAll(rows => Object.fromEntries(rows.map(r => [r.cells[0].textContent, r.cells[1].querySelector("input")?.value ?? r.cells[1].textContent])));
const step = (p, kind) => p.evaluate(k => document.querySelector("codebude-ide").resume(k), kind);

await all([
  ["before the start the program is in the memory; then the pixel shines", async p => {
    await start(p, { "main.asm": program("empty") }, { run: false });
    await until(p, () => document.querySelector("codebude-ide").shadowRoot.querySelector(".asm-view .row .other")?.textContent);
    await p.waitForTimeout(700);
    assert.deepEqual(await row(p, 0), ["▶", "0", "", "1000 000000000010", "-32766", "LOAD #2"]);
    assert.equal(await pixel(p, 16, 16), BLACK);
    await shot(p, "assembler-idle");
    await run(p);
    await ended(p);
    assert.equal(await pixel(p, 16, 16), RED);
    assert.equal(await pixel(p, 15, 16), BLACK);
    assert.equal(await register(p, 0), "2");
  }],
  ["input and output", async p => {
    await start(p, { "main.asm": program("cinema") });
    await line(p, "many");
    await printed(p, "whole number");
    await line(p, "6");
    await printed(p, "30\n");
    await ended(p);
  }],
  ["breakpoints, steps, registers and cells to change", async p => {
    await start(p, { "main.asm": "        CALL twice\n        LOAD n\n        STORE PRINT\n        HALT\n; doubles n\ntwice:  LOAD n\n        SHL 1\n        STORE n\n        RET\nn:      21\n" }, { run: false });
    await breakpoints(p, [1, 5]);
    await run(p);
    await paused(p);
    assert.deepEqual(await p.evaluate(`${E}.breakpoints["main.asm"]`), [1, 6], "a comment stands for the next line");
    assert.match((await state(p)).status, /main program, line 1/);
    await step(p, "into");
    await paused(p);
    assert.match((await state(p)).status, /twice, line 6/);
    assert.equal(await p.locator("#stack tr").count(), 2);
    await step(p, "into");
    await paused(p);
    assert.deepEqual(await variables(p), { Accumulator: "21", "Program counter": "5", n: "21" });
    await shot(p, "assembler-paused");
    await p.click('[data-panel="debugger"]');
    await p.locator("#variables input").first().fill("50");
    await p.locator("#variables input").first().press("Enter");
    assert.equal(await register(p, 0), "50");
    await step(p, "out");
    await paused(p);
    assert.match((await state(p)).status, /main program, line 2/);
    await step(p, null);
    await printed(p, "100\n");
    await ended(p);
    // over a whole subprogram
    await breakpoints(p, [1]);
    await run(p);
    await paused(p);
    await step(p, "over");
    await paused(p);
    assert.match((await state(p)).status, /line 2/);
    assert.equal((await variables(p)).n, "42");
    await p.evaluate(`${E}.stop()`);
    await ended(p, "Stopped");
  }],
  ["fetch, decode, execute", async p => {
    await start(p, { "main.asm": "LOAD n\nHALT\nn: 7\n" }, { run: false });
    await breakpoints(p, [1]);
    await run(p);
    await paused(p);
    const now = () => p.locator(".asm-view .phases .now").textContent(), next = () => p.locator(".asm-view .phases button").click();
    assert.equal(await now(), "Fetch");
    await next();
    assert.deepEqual([await now(), await register(p, 0), await register(p, 1), await register(p, 2)], ["Decode", "0", "1", "0001 000000000010"]);
    await next();
    assert.deepEqual([await now(), await register(p, 0)], ["Execute", "0"]);
    await next();
    assert.deepEqual([await now(), await register(p, 0)], ["Fetch", "7"]);
    assert.equal(await p.locator(".asm-view .bar output").textContent(), "reads cell 2");
    for (let i = 0; i < 3; i++) await next();
    await ended(p);
  }],
  ["slowly, one can watch; full screen; stop and pause", async p => {
    await start(p, { "main.asm": program("line") }, { run: false });
    await p.locator(".asm-view .speed input").fill("4");
    await run(p);
    await until(p, () => document.querySelector("codebude-ide").state.running);
    await p.waitForTimeout(1500);
    assert.equal(await pixel(p, 0, 0), RED);
    assert.equal(await pixel(p, 31, 0), BLACK);
    await shot(p, "assembler-slow");
    await p.evaluate(`${E}.pause()`);
    await paused(p);
    await p.evaluate(`${E}.resume()`);
    await p.locator(".asm-view .speed input").fill("7");
    await ended(p);
    assert.equal(await pixel(p, 31, 0), RED);
    assert.equal(await pixel(p, 0, 1), BLACK);
  }],
  ["keys move the dot", async p => {
    await start(p, { "main.asm": program("dot") });
    await until(p, () => document.querySelector("codebude-ide").state.running);
    await p.locator("#stage canvas").click();
    await p.waitForTimeout(300);
    assert.equal(await pixel(p, 16, 16), YELLOW);
    await p.keyboard.press("ArrowUp");
    await p.waitForTimeout(300);
    assert.equal(await pixel(p, 16, 15), YELLOW);
    assert.equal(await pixel(p, 16, 16), BLACK);
    await p.keyboard.down("ArrowRight");
    await p.waitForTimeout(400);
    await p.keyboard.up("ArrowRight");
    assert.equal(await pixel(p, 16, 15), BLACK);
    // full screen shows only the screen
    await p.click("#stage-full");
    await p.waitForTimeout(400);
    assert.equal(await p.locator("#stage .memory").count(), 0);
    const box = await p.locator("#stage canvas").boundingBox(), size = p.viewportSize();
    assert.ok(Math.abs(box.height - size.height) < 3 && Math.abs(box.x + box.width / 2 - size.width / 2) < 3, JSON.stringify(box));
  }],
  ["mistakes: explained, corrected, while it runs", async p => {
    await start(p, { "main.asm": "loop: LAOD 5\n  JUMP lop\n  RET\n", "other.asm": "HALT\n" }, { run: false });
    await p.locator("#problems button", { hasText: "There is no command LAOD" }).waitFor({ state: "attached" });
    await p.locator("#problems button", { hasText: "There is no name lop" }).waitFor({ state: "attached" });
    await shot(p, "assembler-mistakes");
    await run(p);
    await ended(p, "Stopped by an error");
    await printed(p, "Did you mean LOAD?");
    await p.evaluate(() => document.querySelector("codebude-ide").setFile("main.asm", "LOAD 1\nRET\n"));
    await run(p);
    await printed(p, "RET without CALL");
    await printed(p, "main.asm:2");
    await printed(p, "HALT missing");
    await p.evaluate(() => document.querySelector("codebude-ide").showFile("other.asm"));
    await run(p);
    await ended(p);
  }],
  ["an endless loop that prints leaves the page alive", async p => {
    await start(p, { "main.asm": "a: STORE PRINT\nADD one\nJUMP a\none: 1\n" });
    await p.waitForTimeout(1500);
    const began = Date.now();
    await p.evaluate(`${E}.stop()`);
    await ended(p, "Stopped");
    assert.ok(Date.now() - began < 1500, `${Date.now() - began} ms`);
  }],
  ["completion, descriptions, renaming", async p => {
    await start(p, { "main.asm": "        LOAD counter\n        STORE counter\n        HALT\ncounter: 1\n" }, { run: false });
    const complete = async (text, label) => {
      await p.keyboard.type(text);
      await p.locator(".cm-tooltip-autocomplete li", { hasText: label }).first().waitFor({ timeout: 5000 });
    };
    await p.locator(".cm-content").click();
    await p.keyboard.press("Control+End");
    await complete("ST", "STORE");
    await shot(p, "assembler-completion");
    await p.waitForTimeout(150); // CodeMirror ignores the key right after the list has opened
    await p.keyboard.press("Enter");
    await complete(" cou", "counter");
    await p.keyboard.press("Escape");
    await p.locator(".cm-line", { hasText: "HALT" }).locator("span", { hasText: "HALT" }).hover();
    await p.locator(".cm-tooltip .about", { hasText: "Ends the program" }).waitFor();
    await p.evaluate(() => document.querySelector("codebude-ide").setFile("main.asm", "  LOAD counter\n  STORE counter\n  HALT\ncounter: 1\n"));
    await p.locator(".cm-line", { hasText: "STORE" }).click();
    await p.keyboard.press("End");
    await p.keyboard.press("F2");
    await p.getByLabel("New name").fill("n");
    await p.locator("#ok").click();
    await until(p, () => document.querySelector("codebude-ide").files["main.asm"] === "  LOAD n\n  STORE n\n  HALT\nn: 1\n");
  }],
  ["a template is compared, and does not appear in the memory", async p => {
    await start(p, { "main.asm": "HALT\n" }, { run: false });
    await p.evaluate(text => document.querySelector("codebude-ide").open({ files: { "main.asm": "HALT\n" }, compare: { solution: { "main.asm": text } } }), program("line"));
    await until(p, () => document.querySelector("codebude-ide").shadowRoot.querySelector('[data-compare="target"]:not([hidden]):not([disabled])'));
    await p.waitForTimeout(1200);
    assert.ok(!(await p.locator(".asm-view .cells").textContent()).includes("pointer"), "the template is a secret");
    await run(p);
    await until(p, () => document.querySelector("codebude-ide").state.compare);
    assert.ok(!(await state(p)).compare.isSolved);
    await p.evaluate(text => document.querySelector("codebude-ide").setFile("main.asm", text), program("line"));
    await run(p);
    await until(p, () => document.querySelector("codebude-ide").state.compare?.isSolved);
  }],
  ["exports for the Game Boy, and says when that is not possible", async p => {
    await start(p, { "main.asm": program("snake"), "wrong.asm": "LAOD 1\n", "ask.asm": "LOAD INPUT\nHALT\n" }, { run: false });
    const gb = () => p.evaluate(() => void document.querySelector("codebude-ide").command("export-gb"));
    const [file] = await Promise.all([p.waitForEvent("download"), gb()]);
    assert.match(file.suggestedFilename(), /\.gb$/);
    assert.equal(fs.statSync(await file.path()).size, 32768);
    for (const [path, message] of [["wrong.asm", "has mistakes"], ["ask.asm", "uses INPUT"]]) {
      await p.locator(`#tree [data-path="${path}"]`).click();
      await gb();
      await p.locator("dialog[open]", { hasText: message }).waitFor();
      await p.locator("dialog[open] #ok").click();
    }
  }],
  ["in German, in a narrow page, and as a player", async p => {
    await start(p, { "main.asm": program("pattern") }, { layout: "compact", lang: "de" });
    await ended(p, "Beendet");
    assert.match(await p.locator(".asm-view").textContent(), /Akkumulator.*Befehlszähler.*Befehlsregister/);
    await shot(p, "assembler-compact");
    await start(p, { "main.asm": program("pattern") }, { layout: "player" });
    await ended(p);
    assert.ok(await p.locator("#stage canvas").isVisible() && !await p.locator(".asm-view .memory").isVisible());
  }],
  ["the examples in the app", async p => {
    for (const id of ["empty", "line", "pattern", "snake"]) {
      await example(p, "assembler-" + id);
      await run(p);
      if (id === "snake") {
        await p.waitForTimeout(1000);
        await shot(p, "assembler-snake");
      }
      await ended(p);
      assert.equal((await state(p)).errors, 0);
    }
    assert.match((await state(p)).console, /^\d+\n$/);
  }],
  ["dark and light in the compact layout", async p => {
    await start(p, { "main.asm": program("empty") }, { layout: "compact" });
    await p.waitForFunction(s => document.querySelector("codebude-ide").shadowRoot.querySelector(s), ".asm-view .speed output");
    await themed(p, ".asm-view .speed output");
  }],
]);

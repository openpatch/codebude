// node playground/phone-test.mjs [folder for pictures, or -] [only]: every type of project on a phone, as a full page and beside other content.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const { context, example, run, shot, all } = await open("phone");
/** An example of each type with something to see, and what shows it. */
const TYPES = {
  java: ["game", "#stage > canvas"], python: ["python-turtle", "#stage > canvas"], web: ["web-pages", ".web"], p5: ["p5-bubbles", ".web"], sql: ["sql-library", ".sql"], typst: ["typst-worksheet", ".typst"],
  openscad: ["openscad-nameplate", ".openscad"], pythonscad: ["pythonscad-vase", ".openscad"], ev3: ["ev3-line", ".ev3-view"], calliope: ["calliope-face", "#stage > :not(.leave)"], blockflow: ["blockflow-fish", ".blockflow-view"], assembler: ["assembler-dot", ".asm-view"],
};
const PANE = p => p.locator("codebude-ide #ide").getAttribute("data-pane"), tab = (p, name) => p.tap(`codebude-ide #panels [data-pane="${name}"]`);
const size = (p, selector) => p.locator("codebude-ide").locator(selector).first().boundingBox();
/** Waits until what the program shows is there, and is not only a line. */
const seen = (p, selector) => p.waitForFunction(s => document.querySelector("codebude-ide").shadowRoot.querySelector(s)?.getBoundingClientRect().height > 60, selector, { timeout: 30000 })
  .catch(async () => assert.fail(`${selector} is too small or missing: ${JSON.stringify(await p.evaluate(s => document.querySelector("codebude-ide").shadowRoot.querySelector(s)?.getBoundingClientRect() ?? null, selector))}`));

/** The same example, without its pictures, in an IDE beside other content. */
async function beside(p, layout = null) {
  await p.evaluate(async layout => {
    const old = document.querySelector("codebude-ide"), files = { ...old.files }, ide = document.createElement("codebude-ide");
    if (old.hasAttribute("libraries")) ide.setAttribute("libraries", old.getAttribute("libraries"));
    if (layout) ide.setAttribute("layout", layout);
    else ide.style.height = "600px";
    ide.setAttribute("lang", "en");
    document.body.replaceChildren(ide);
    ide.open({ files });
  }, layout);
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
}

const phone = job => async () => {
  const own = await context.browser().newContext({ locale: "en-US", viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }), p = await own.newPage();
  p.setDefaultTimeout(30000);
  try { await job(p); } finally { await own.close(); }
};

await all(Object.entries(TYPES).flatMap(([type, [id, shown]]) => [
  [`${type}: full page`, phone(async p => {
    await example(p, id);
    await run(p);
    await seen(p, shown);
    await p.waitForTimeout(500);
    await shot(p, `phone-page-${type}`);
    const { panel, text } = await p.evaluate(() => { const i = document.querySelector("codebude-ide"); return { panel: i.panel, text: i.state.console }; });
    assert.ok(panel !== "console" || text.trim(), "an empty console takes the place of the program");
    assert.equal(await PANE(p), "visual", "Run shows the program");
    assert.ok((await size(p, "#stage")).height > 440, "the program has the whole place");
    assert.equal(await p.evaluate(() => { const e = document.querySelector("codebude-ide").shadowRoot.querySelector("#ide"); return e.scrollWidth - e.clientWidth; }), 0);
    // the keys are below what the program shows, not on top of it
    if (await p.locator("codebude-ide .keypad").count()) {
      const covered = await p.evaluate(s => {
        const root = document.querySelector("codebude-ide").shadowRoot, view = root.querySelector(s), keys = root.querySelector(".keypad").getBoundingClientRect(), box = view.getBoundingClientRect();
        return Math.min(box.bottom, keys.bottom) - Math.max(box.top, keys.top) > 1 || getComputedStyle(view).overflowY === "visible" && view.scrollHeight > view.clientHeight + 1;
      }, shown);
      assert.ok(!covered, "the keys cover what the program shows");
    } else assert.notEqual(type, "assembler", "there are no keys");
    await tab(p, "code");
    assert.ok((await size(p, "#content")).height > 440, "the editor has the whole place");
    assert.ok(!await p.locator("codebude-ide #visual").isVisible());
    await shot(p, `phone-code-${type}`);
    // buttons for fingers
    const small = await p.evaluate(() => [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll("#header button, #panels button, #show-tree")].filter(b => b.checkVisibility()).map(b => [b.id || b.dataset.pane || b.dataset.panel, b.getBoundingClientRect()]).filter(([, r]) => r.height < 42 || r.width < 40).map(([id, r]) => `${id} ${r.width}x${r.height}`));
    assert.deepEqual(small, []);
    // on its side: beside each other
    await p.setViewportSize({ width: 740, height: 360 });
    await p.locator("codebude-ide #visual").waitFor();
    await p.waitForTimeout(300);
    const code = await size(p, "#content"), stage = await size(p, "#visual");
    assert.ok(stage.x >= code.x + code.width - 1 && code.height > 130 && stage.height > 130, JSON.stringify([code, stage]));
    await shot(p, `phone-side-${type}`);
  })],
  [`${type}: beside other content`, phone(async p => {
    await example(p, id);
    await beside(p);
    assert.equal(await PANE(p), "code");
    assert.ok(!await p.locator("codebude-ide #output").isVisible(), "an empty output takes place");
    assert.ok((await size(p, "#content")).height > 330, "the editor is too small");
    await shot(p, `phone-beside-code-${type}`);
    const before = await size(p, "#run");
    await run(p);
    await seen(p, shown);
    await shot(p, `phone-beside-${type}`);
    assert.ok((await size(p, "#output")).height > 380, "the output is too small");
    assert.ok(Math.abs((await size(p, "#run")).y - before.y) < 3, "the buttons stay where they are");
    assert.equal(await p.locator("codebude-ide #ide").evaluate(e => e.scrollHeight > e.clientHeight + 1), false, "the IDE scrolls");
    await p.tap('codebude-ide #switch [data-pane="code"]');
    assert.ok(await p.locator("codebude-ide #editor, codebude-ide #preview").first().isVisible() || await p.locator("codebude-ide #preview").isVisible());
    await p.setViewportSize({ width: 1000, height: 760 });
    await p.waitForTimeout(200);
    await seen(p, shown);
  })],
  ...type === "blockflow" ? [[`${type}: only the program`, phone(async p => {
    await example(p, id);
    await beside(p, "player");
    await run(p);
    await seen(p, shown);
    await shot(p, "phone-player-blockflow");
  })]] : [],
]).concat([
  ["text: Run shows the console; a mistake leads to the code", phone(async p => {
    await example(p, "python-guess");
    assert.deepEqual(await p.locator("codebude-ide #panels button:visible").evaluateAll(l => l.map(b => b.dataset.pane ?? b.dataset.panel)), ["code", "problems", "console"]);
    await run(p);
    await p.locator("codebude-ide #console .asked").waitFor();
    assert.deepEqual([await PANE(p), await p.evaluate(() => document.querySelector("codebude-ide").panel)], ["panel", "console"]);
    await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.stop(); i.setFile("main.py", "x = 1\nprint(x\n"); });
    await run(p);
    await p.locator("codebude-ide #problems button").first().tap();
    assert.equal(await PANE(p), "code");
  })],
  ["typing with a mistake leaves the code where it is", phone(async p => {
    await example(p, "empty");
    await p.evaluate(() => document.querySelector("codebude-ide").setFile("Main.java", "public class Main {"));
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors);
    assert.equal(await PANE(p), "code");
  })],
  ["text beside a stage: a dot at the console", phone(async p => {
    await example(p, "assembler-empty");
    await p.evaluate(() => document.querySelector("codebude-ide").setFile("main.asm", "LOAD #5\nSTORE PRINT\nHALT\n"));
    await run(p);
    await p.locator('codebude-ide [data-panel="console"].news').waitFor();
    assert.equal(await PANE(p), "visual");
    await p.tap('codebude-ide [data-panel="console"]');
    assert.equal(await p.locator("codebude-ide .news").count(), 0);
  })],
  ["step by step: the code and the debugger; then the stage", phone(async p => {
    await example(p, "assembler-dot");
    const paused = () => p.waitForFunction(() => document.querySelector("codebude-ide").state.paused);
    await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.setBreakpoints({ "main.asm": [2] }); i.run(); });
    await paused();
    assert.equal(await PANE(p), "split");
    assert.ok((await size(p, "#content")).height > 150 && (await size(p, "#debugger")).height > 150);
    await p.tap('codebude-ide #debugger [data-step="into"]');
    await paused();
    assert.equal(await PANE(p), "split");
    await shot(p, "phone-steps");
    await p.evaluate(() => document.querySelector("codebude-ide").setBreakpoints({}));
    await p.tap('codebude-ide #debugger [data-step=""]');
    await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#ide").dataset.pane === "visual");
  })],
  ["sprites are chosen below the stage, and it stays in sight", phone(async p => {
    await example(p, "blockflow-fish");
    await tab(p, "visual");
    const panel = p.locator("codebude-ide .sprite-panel"), sprite = name => panel.locator(".pick.sprite", { hasText: name }), costumes = async () => (await panel.locator(".pick.costume").allTextContents()).join();
    for (const [name, wanted] of [["Food", "food"], ["Fish", "fish-1,fish-2"], ["Food", "food"]]) {
      await sprite(name).tap();
      await p.waitForFunction(n => document.querySelector("codebude-ide").shadowRoot.querySelector('.pick.sprite[aria-pressed="true"]')?.textContent === n, name);
      assert.equal(await costumes(), wanted);
      assert.equal(await PANE(p), "visual");
    }
    const { x, width } = await size(p, ".sprite-panel .places");
    assert.ok(x >= 0 && x + width <= 390);
    await shot(p, "phone-sprites");
    await tab(p, "code");
    await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector('#open-files [aria-selected="true"]')?.textContent.includes("Food"));
    await p.locator(".codebude-sprites .blocklyBlockCanvas > .blocklyDraggable").first().waitFor();
  })],
  ["the blocks for sprites come and go", phone(async p => {
    await example(p, "blockflow-fish");
    const flyout = p.locator(".codebude-sprites .blocklyToolboxFlyout"), blocks = () => p.evaluate(() => (document.querySelector("codebude-ide").files["Fish/code.scratch"].match(/"opcode"/g) ?? []).length);
    await p.locator(".codebude-sprites .blocklyToolbox").waitFor();
    await p.waitForTimeout(800);
    assert.ok(!await flyout.isVisible());
    const kind = p.locator(".codebude-sprites .blocklyToolboxCategory, .codebude-sprites .blocklyToolboxCategoryContainer").nth(1);
    await kind.tap();
    await flyout.waitFor();
    await shot(p, "phone-drawer");
    const before = await blocks(), block = await flyout.locator(".blocklyDraggable").evaluateAll(l => l.map(e => e.getBoundingClientRect()).filter(r => r.top > 0 && r.height > 20 && r.left < 200).map(r => [r.x + 12, r.y + r.height / 2]).find(([, y]) => document.elementsFromPoint(100, y).length && y > 330 && y < 560));
    const touch = await p.context().newCDPSession(p), at = (type, x, y) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await at("touchStart", ...block);
    for (let i = 1; i <= 12; i++) { await at("touchMove", block[0] + i * 18, block[1] + i * 6); await p.waitForTimeout(20); }
    assert.ok(!await flyout.isVisible(), "the blocks are out of the way while one is moved");
    await at("touchEnd");
    await p.waitForTimeout(700);
    await shot(p, "phone-dragged");
    assert.equal(await blocks(), before + 1, "the block is in the program");
    await kind.tap();
    await flyout.waitFor();
    await p.touchscreen.tap(330, 600);
    await p.waitForTimeout(200);
    assert.ok(!await flyout.isVisible());
  })],
]), 5);

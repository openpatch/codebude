// node playground/phone-test.mjs [folder for pictures, or -] [only]: every type of project on a phone, as a full page and beside other content.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const { context, example, run, shot, all } = await open("phone");
/** An example of each type with something to see, and what shows it. */
const TYPES = {
  java: ["game", "#stage > canvas"], python: ["python-turtle", "#stage > canvas"], web: ["web-pages", ".web"], p5: ["p5-bubbles", ".web"], sql: ["sql-library", ".sql"], typst: ["typst-worksheet", ".typst"],
  openscad: ["openscad-nameplate", ".openscad"], pythonscad: ["pythonscad-vase", ".openscad"], ev3: ["ev3-line", ".ev3-view"], calliope: ["calliope-face", "#stage > :not(.leave)"], blockflow: ["blockflow-fish", ".blockflow-view"], assembler: ["assembler-dot", ".asm-view"],
};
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
    assert.ok((await size(p, "#content")).height > 200, "the editor is too small");
    assert.equal(await p.evaluate(() => { const e = document.querySelector("codebude-ide").shadowRoot.querySelector("#ide"); return e.scrollWidth - e.clientWidth; }), 0);
    // the keys are below what the program shows, not on top of it
    if (await p.locator("codebude-ide .keypad").count()) {
      const covered = await p.evaluate(s => {
        const root = document.querySelector("codebude-ide").shadowRoot, view = root.querySelector(s), keys = root.querySelector(".keypad").getBoundingClientRect(), box = view.getBoundingClientRect();
        return Math.min(box.bottom, keys.bottom) - Math.max(box.top, keys.top) > 1 || getComputedStyle(view).overflowY === "visible" && view.scrollHeight > view.clientHeight + 1;
      }, shown);
      assert.ok(!covered, "the keys cover what the program shows");
    } else assert.notEqual(type, "assembler", "there are no keys");
  })],
  [`${type}: beside other content`, phone(async p => {
    await example(p, id);
    await beside(p);
    await run(p);
    await seen(p, shown);
    await shot(p, `phone-beside-${type}`);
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
]), 4);

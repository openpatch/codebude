// node playground/typst-test.mjs [folder for pictures, or -] [only]: Typst projects: pages, following what is typed, files, mistakes, PDF, completion.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open } from "./ide-parts.mjs";

const { start, run, state, printed, shot, all } = await open("typst");
const ide = "document.querySelector('codebude-ide')";
const pages = (p, n) => p.waitForFunction(n => document.querySelector("codebude-ide").shadowRoot.querySelectorAll(".typst img").length === n, n).catch(async () => assert.fail(`not ${n} pages: ${JSON.stringify(await state(p))}`));
/** How much is drawn on the first page. */
const ink = p => p.evaluate(() => {
  const img = document.querySelector("codebude-ide").shadowRoot.querySelector(".typst img"), c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 300; c.height = 420;
  g.drawImage(img, 0, 0, 300, 420);
  const d = g.getImageData(0, 0, 300, 420).data;
  let dark = 0, blue = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { if (d[i] < 120 && d[i + 1] < 120 && d[i + 2] < 120) dark++; if (d[i + 2] > 150 && d[i] < 100) blue++; }
  return { dark, blue };
});
const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAUCAIAAAA7jDsBAAAAFUlEQVR4nGNQcDiABzGMSo9KU0saAAtc4QGbfPpfAAAAAElFTkSuQmCC";

await all([
  ["pages, follows what is typed, also after a mistake", async p => {
    await start(p, { "main.typ": "= Hello\nSome *bold* text and $x^2 + sum_(i=1)^n i$.\n#pagebreak()\nTwo\n" });
    await pages(p, 2);
    const before = await ink(p);
    assert.ok(before.dark > 50, JSON.stringify(before));
    await shot(p, "typst-pages");
    await p.evaluate(`${ide}.setFile("main.typ", "= Hello\\n#rect(width: 100%, height: 50%, fill: blue)")`);
    await pages(p, 1);
    await p.waitForTimeout(200);
    assert.ok((await ink(p)).blue > 5000);
    await p.evaluate(`${ide}.setFile("main.typ", "= Hello\\n#rec(width: 100%)")`);
    await p.locator('#problems button:has-text("Nothing has the name rec")').waitFor({ state: "attached" });
    await printed(p, "main.typ:2 unknown variable: rec");
    await pages(p, 1); // the last version stays
    await p.evaluate(`${ide}.setFile("main.typ", "a\\n#pagebreak()\\nb\\n#pagebreak()\\nc")`);
    await pages(p, 3);
    assert.equal((await state(p)).console, "");
    assert.match(await p.evaluate(`${ide}.picture()`), /^data:image\/jpeg/);
  }],
  ["files: parts, pictures, data, sources", async p => {
    await start(p, {
      "main.typ": `#import "parts/lib.typ": big\n#include "parts/one.typ"\n#big[Large]\n#image("img/dot.png", width: 2cm)\n#let rows = csv("data.csv")\n#table(columns: 2, ..rows.flatten())\n#json("d.json").name\nSee @knuth.\n#bibliography("sources.bib")\n#raw("code") \`mono\``,
      "parts/lib.typ": "#let big(body) = text(size: 20pt, body)", "parts/one.typ": "== One\n#image(\"../img/dot.png\")", "data.csv": "a,b\n1,2\n", "d.json": "{\"name\": \"N\"}",
      "sources.bib": "@book{knuth, title = {The Art}, author = {Knuth, Donald}, year = {1968}, publisher = {AW}}",
    }, { assets: { "img/dot.png": DOT } });
    await pages(p, 1);
    assert.equal((await state(p)).console, "");
  }],
  ["mistakes are explained; packages that cannot be loaded", async p => {
    await start(p, { "main.typ": "#image(\"no.png\")" }, { run: false });
    for (const [text, title] of [["#image(\"no.png\")", "not in the project"], ["*bold", "opened here and not closed"], ["#let x = \nfoo", "a value is missing"], ["$foo$", "Nothing has the name foo"], ["@nope", "There is no label <nope>"], ["#table(colums: 2)", "no argument colums"], ["#(1 + \"a\")", "do not fit together"]]) {
      await p.evaluate(`${ide}.setFile("main.typ", ${JSON.stringify(text)})`);
      await p.locator(`#problems button:has-text(${JSON.stringify(title)})`).waitFor().catch(async () => assert.fail(`${title}: ${await p.locator("#problems").innerText()}`));
    }
    await p.context().route(/packages\.typst\.org/, r => r.abort());
    await p.evaluate(`${ide}.setFile("main.typ", '#import "@preview/none:0.0.1": x')`);
    await p.locator('#problems button:has-text("The package was not loaded")').waitFor({ timeout: 5000 }).catch(async () => assert.fail(await p.locator("#problems button").first().getAttribute("title")));
    await shot(p, "typst-mistakes");
  }],
  ["PDF", async p => {
    await start(p, { "main.typ": "= Title\nText" }, { run: false });
    const [file] = await Promise.all([p.waitForEvent("download"), p.evaluate(`void ${ide}.command("export-pdf")`)]), bytes = fs.readFileSync(await file.path());
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    await p.evaluate(`${ide}.setFile("main.typ", "#nope")`);
    await p.evaluate(`void ${ide}.command("export-pdf")`);
    await p.locator("dialog[open]:has-text('no PDF yet')").waitFor();
  }],
  ["completion: functions, arguments, labels, symbols, files", async p => {
    await start(p, { "main.typ": "" }, { run: false, assets: { "img/bee.png": DOT } });
    await p.click(".cm-content");
    for (const [text, wanted] of [["#tab", "table"], ["#set text(si", "size"], ["#let mine = 2\n= A <intro>\nSee @int", "intro"], ["#mi", "mine"], ["$alph", "alpha"], ["$\n#image(\"", "img/bee.png"]]) {
      await p.keyboard.type(text, { delay: 20 });
      await p.locator(`.cm-tooltip-autocomplete li:has-text("${wanted}")`).first().waitFor();
      await p.keyboard.press("Escape");
      await p.keyboard.press("Control+End");
      await p.keyboard.press("Enter");
    }
  }],
  ["compact and player", async p => {
    await start(p, { "main.typ": "= Hallo\nText" }, { layout: "", lang: "de" });
    await pages(p, 1);
    await shot(p, "typst-compact");
    await start(p, { "main.typ": "= Hallo\nText" }, { layout: "player" });
    await pages(p, 1);
    await shot(p, "typst-player");
  }],
]);

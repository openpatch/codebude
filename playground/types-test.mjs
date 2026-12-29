// node playground/types-test.mjs [folder for pictures or -] [only]: the app with all types of projects: start page, menus, examples, links, archives.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const { base, state, shot, all, example, ended } = await open("types");
const ide = p => p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const home = async p => {
  await p.goto(base + "?" + Math.random());
  await p.waitForSelector("html[data-ready]");
};
const entries = async (p, menu) => {
  await p.click(`.menus [data-menu="${menu}"]`);
  const list = await p.locator(".menu > div:not([hidden]) > button").evaluateAll(l => l.map(b => b.firstChild.textContent));
  await p.keyboard.press("Escape");
  return list;
};
const fine = async (p, id) => {
  const s = await state(p);
  assert.equal(s.errors, 0, id + ": " + JSON.stringify(s));
  return s;
};
const run = p => p.evaluate(() => void document.querySelector("codebude-ide").run());
const TYPES = [["java", "Main.java"], ["python", "main.py"], ["web", "index.html"], ["sql", "setup.sql"], ["typst", "main.typ"], ["p5", "sketch.js"], ["openscad", "main.scad"], ["pythonscad", "main.py"], ["ev3", "main.blocks"], ["calliope", "main.calliope"], ["assembler", "main.asm"]];

const parts = [
  ["the files can be hidden, and stay hidden", async p => {
    await example(p, "python-guess");
    const isShown = () => p.locator("#side").isVisible(), width = async () => (await p.locator("#main").boundingBox()).width, before = await width();
    assert.ok(await isShown());
    await p.click("#show-tree");
    assert.ok(!await isShown());
    assert.ok(await width() > before + 150);
    await shot(p, "files-hidden");
    await p.reload();
    await ide(p);
    assert.ok(!await isShown());
    await p.click('.menus [data-menu="view"]');
    await p.locator(".menu > div:not([hidden]) > button", { hasText: "Files" }).click();
    assert.ok(await isShown());
    await p.setViewportSize({ width: 600, height: 800 });
    await p.click("#show-tree");
    assert.ok(!await isShown());
    await p.click("#show-tree");
    assert.ok(await isShown());
    // the panel that covered nothing before comes back with the room
    const panel = () => p.evaluate(() => document.querySelector("codebude-ide").panel);
    assert.equal(await panel(), null);
    await p.setViewportSize({ width: 1300, height: 800 });
    await p.waitForFunction(() => document.querySelector("codebude-ide").panel !== null);
  }],
  ["phone: edit, open panels and run a stage without scrolling the IDE", async desktop => {
    // Separate storage so a saved desktop file-tree preference cannot change the initial layout.
    const p = await desktop.context().browser().newPage({ viewport: { width: 412, height: 780 }, locale: "de-DE", colorScheme: "dark", isMobile: true, hasTouch: true });
    const editor = p.locator("codebude-ide");
    const fits = async () => {
      for (const id of ["ide", "work", "panels"]) {
        assert.ok(await editor.locator("#" + id).evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1), id);
      }
    };
    try {
      await example(p, "empty");
      assert.ok(await editor.locator("#side").isHidden());
      assert.equal(await editor.evaluate(i => i.panel), null);
      await fits();
      await p.tap("#show-tree");
      await p.tap('[data-panel="objects"]');
      await editor.locator("#diagrams").waitFor();
      await fits();
      // a panel has the whole place; a second tap leads back
      await editor.locator("#editor").waitFor({ state: "hidden" });
      assert.ok((await editor.locator("#diagrams").boundingBox()).height > 400);
      await p.tap('[data-panel="objects"]');
      await p.setViewportSize({ width: 360, height: 360 });
      assert.ok((await editor.locator("#editor").boundingBox()).height >= 50);
      await fits();
      await p.tap("#show-tree");
      await p.setViewportSize({ width: 320, height: 568 });
      await p.tap("#run");
      await ended(p, "Beendet");
      await editor.locator("#console").getByText("Hello!").waitFor();
      await p.tap('#panels [data-pane="code"]');
      assert.ok(await editor.locator(".cm-scroller").evaluate(e => e.scrollWidth <= e.clientWidth + 1));
      await fits();
      await example(p, "game");
      await p.tap("#run");
      await editor.locator("#stage canvas").waitFor();
      // the stage comes by itself
      await editor.locator("#editor").waitFor({ state: "hidden" });
      assert.equal(await editor.evaluate(i => i.panel), null);
      assert.deepEqual(await editor.evaluate(i => [i.arrangement, i.arrangements]), ["visual", ["code", "visual"]]);
      await fits();
      await p.tap("#stop");
      await example(p, "ev3-table");
      await p.tap("#run");
      // the values of the ports are above the blocks, and follow the robot while they are seen
      await editor.locator(".ev3-view").waitFor();
      await p.tap('#panels [data-pane="code"]');
      await p.waitForFunction(() => parseFloat(document.querySelector("codebude-ide").shadowRoot.querySelector('.port[data-port="B"] span')?.textContent) > 100);
      for (const viewport of [{ width: 320, height: 568 }, { width: 412, height: 780 }]) {
        await p.setViewportSize(viewport);
        await fits();
        await p.tap('#panels [data-pane="code"]');
        assert.ok((await editor.locator(".blocks-place").boundingBox()).height > 200);
        await p.tap('#panels [data-pane="visual"]');
        const stage = await editor.locator("#stage").boundingBox();
        const keys = await editor.locator(".ev3-view .keys").boundingBox();
        assert.ok(keys.y + keys.height <= stage.y + stage.height + 1);
        assert.ok(keys.x + keys.width <= stage.x + stage.width + 1);
      }
      await p.tap(".ev3-view .top input");
      assert.ok(!await editor.locator(".ev3-view .top input").isChecked());
      await p.tap("#stop");
    } finally { await p.close(); }
  }],
  ["beside other content: nothing sticks out, and the buttons fit", async p => {
    await home(p);
    await p.evaluate(async () => {
      await import("./standalone/codebude-ide.js");
      document.body.innerHTML = '<div id="frame"></div><p id="after">after</p>';
      const ide = document.createElement("codebude-ide");
      for (const [k, v] of Object.entries({ libraries: "java junit", lang: "de" })) ide.setAttribute(k, v);
      document.querySelector("#frame").append(ide);
      ide.open({ files: {
        "Main.java": 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("A line that is too long for the narrow screen of a phone: " + args.length);\n  }\n}',
        "MainTest.java": "import org.junit.jupiter.api.Test;\nclass MainTest {\n  @Test void works() { }\n}",
      } });
    });
    await ide(p);
    const editor = p.locator("codebude-ide");
    await editor.locator("#test").waitFor();
    for (const width of [320, 360, 412, 660, 875, 1200]) {
      await p.setViewportSize({ width, height: 800 });
      // as a page that lets the element grow on narrow screens
      await editor.evaluate((e, isNarrow) => {
        e.style.height = isNarrow ? "auto" : "500px";
        e.style.setProperty("--codebude-min-height", "500px");
      }, width <= 760);
      await p.waitForTimeout(100);
      await shot(p, "beside-" + width);
      assert.ok(await editor.locator("dialog.search-panel").isHidden(), "closed search at " + width);
      const wrong = await editor.evaluate(e => {
        const box = e.getBoundingClientRect(), of = id => e.shadowRoot.getElementById(id), found = [];
        if (of("ide").scrollHeight > of("ide").clientHeight + 1) found.push("the IDE scrolls");
        if (of("work").getBoundingClientRect().bottom > box.bottom + 1) found.push("the editor is cut off");
        for (const b of of("actions").querySelectorAll("button:not([hidden])")) {
          const text = b.lastElementChild;
          if (b.scrollWidth > b.clientWidth + 1 || text.scrollWidth > text.clientWidth + 1 && text.clientWidth) found.push("label of " + b.id);
        }
        const code = e.shadowRoot.querySelector("#editor .cm-scroller");
        if (box.width <= 760 && code.scrollWidth > code.clientWidth + 1) found.push("the code scrolls sideways");
        return found;
      });
      assert.deepEqual(wrong, [], "at " + width);
    }
    await editor.evaluate(e => e.command("search-files"));
    assert.ok(await editor.locator("dialog.search-panel").isVisible());
    await p.keyboard.press("Escape");
    assert.ok(await editor.locator("dialog.search-panel").isHidden());
  }],
  ["start page: tiles, chips, one column when narrow", async p => {
    await home(p);
    assert.equal(await p.title(), "Codebude");
    assert.deepEqual(await p.locator(".tiles b").allTextContents(), ["Java", "Python", "Website", "p5.js", "SQL", "Typst", "OpenSCAD", "PythonSCAD", "EV3 robot", "Calliope mini", "Blocks", "Assembler"]);
    await shot(p, "app-start");
    const before = await p.locator(".examples > *").count();
    await p.click(".chips button:has-text('SQL')");
    assert.ok(await p.locator(".examples > *").count() < before);
    assert.deepEqual(await p.locator(".examples b").allTextContents(), ["Library", "Weather data"]);
    await p.click(".chips button:has-text('All')");
    for (const width of [820, 390]) {
      await p.setViewportSize({ width, height: 800 });
      assert.equal(await p.evaluate(() => document.querySelector(".page").scrollWidth - document.querySelector(".page").clientWidth), 0);
      await shot(p, "app-start-" + width);
    }
  }],
  ...TYPES.map(([type, file]) => [`${type}: from the tile to a project that runs`, async p => {
    await home(p);
    await p.click(`.tiles [data-type="${type}"]`);
    assert.ok(await p.locator("#types").isHidden());
    await p.fill("#name", "Mine " + type);
    await p.click("dialog #ok");
    await ide(p);
    assert.ok(file in await p.evaluate(() => document.querySelector("codebude-ide").files));
    const menus = { file: await entries(p, "file"), edit: await entries(p, "editMenu"), run: await entries(p, "run"), view: await entries(p, "view") };
    const has = (menu, text) => menus[menu].some(e => e.includes(text)), only = (menu, text, ...types) => assert.equal(has(menu, text), types.includes(type), `${type}: ${text} in ${menus[menu]}`);
    only("file", "PDF", "typst");
    only("file", "database", "sql");
    only("file", "Game Boy", "assembler");
    only("file", "3D printer", "openscad", "pythonscad");
    only("file", "Libraries", "java");
    only("file", "HTML file", "java");
    only("edit", "New map", "java");
    only("edit", "unit test", "java", "python");
    only("edit", "Rename class", "java", "python");
    only("run", "Run tests", "java", "python");
    only("edit", "Rename a name", "assembler");
    only("run", "Step over", "java", "python", "assembler");
    if (type === "assembler") assert.ok(!has("run", "Debug mode"), "nothing to see there");
    only("view", "Page", "web");
    only("view", "Result", "sql");
    only("view", "Document", "typst");
    only("view", "Sketch", "p5");
    only("view", "Model", "openscad", "pythonscad");
    await run(p);
    await p.waitForFunction(() => { const s = document.querySelector("codebude-ide").state; return !s.busy && (s.running || s.status === "Finished" || s.status === "Ready for more"); });
    await fine(p, type);
    await home(p);
    assert.equal(await p.locator(`.yours > :has(:text-is("Mine ${type}")) .type-icon`).getAttribute("data-type"), type);
  }]),
  ["the menu asks for the type first", async p => {
    await example(p, "python-guess");
    await p.click('.menus [data-menu="file"]');
    await p.click('.menu > div button:has-text("New project")');
    assert.ok(await p.locator("dialog > form > .choices > #ok[value=ok]").isDisabled());
    await shot(p, "app-new");
    await p.click("#types label:has-text('Typst')");
    assert.deepEqual(await p.locator("#kinds label").evaluateAll(l => l.map(n => n.childNodes[1].textContent)), ["Empty document", "Report", "Worksheet"]);
    await shot(p, "app-new-typst");
  }],
  ...["p5-empty", "p5-bubbles", "p5-landscape", "openscad-empty", "openscad-nameplate", "openscad-box", "pythonscad-empty", "pythonscad-vase", "pythonscad-castle"].map(id => [`example: ${id}`, async p => {
    await example(p, id);
    await run(p);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.running);
    const frame = p.frameLocator("codebude-ide iframe").last();
    await (id.startsWith("p5") ? frame.locator("canvas") : p.locator(".openscad canvas")).waitFor();
    await p.waitForTimeout(id === "p5-bubbles" ? 2500 : 400);
    await fine(p, id);
    assert.ok(!/rror|WARNING/.test((await state(p)).console), (await state(p)).console);
    await shot(p, "ex-" + id);
  }]),
  ["example: guess the number, in the console", async p => {
    await example(p, "python-guess");
    await run(p);
    for (let low = 1, high = 100; ;) {
      await p.locator("#console .asked").waitFor();
      const middle = low + high >> 1, before = (await state(p)).console.length;
      await p.fill("#console .asked", String(middle));
      await p.press("#console .asked", "Enter");
      await p.waitForFunction(n => /larger|smaller|Right/.test(document.querySelector("codebude-ide").state.console.slice(n)), before);
      const said = (await state(p)).console.slice(before);
      if (/Right/.test(said)) break;
      if (/larger/.test(said)) low = middle + 1; else high = middle - 1;
      await p.waitForFunction(n => document.querySelector("codebude-ide").state.console.slice(n).includes("Your guess"), before);
    }
    await ended(p);
    await shot(p, "ex-guess");
  }],
  ["example: turtle", async p => {
    await example(p, "python-turtle");
    await run(p);
    await ended(p);
    await fine(p, "turtle");
    await shot(p, "ex-turtle");
  }],
  ["example: zeichnen", async p => {
    await example(p, "zeichnen");
    await run(p);
    const canvas = p.locator("#stage canvas");
    await canvas.waitFor();
    await p.waitForFunction(() => {
      const c = document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas");
      if (!c) return false;
      const p = c.getContext("2d").getImageData(300, 300, 1, 1).data;
      return p[0] === 255 && p[1] === 255 && p[2] === 0 && p[3] === 255;
    });
    await fine(p, "zeichnen");
    assert.deepEqual(await p.locator("#stage canvas").evaluate(canvas => [...canvas.getContext("2d").getImageData(300, 300, 1, 1).data]), [255, 255, 0, 255]);
    await canvas.click();
    await p.keyboard.press("d");
    await p.waitForFunction(() => {
      const c = document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas");
      if (!c) return false;
      const p = c.getContext("2d").getImageData(125, 475, 1, 1).data;
      return p[0] === 255 && p[1] === 0 && p[2] === 0 && p[3] === 255;
    });
    const before = await canvas.evaluate(c => c.toDataURL());
    await p.waitForTimeout(350);
    assert.notEqual(await canvas.evaluate(c => c.toDataURL()), before, "the timer animates the cloud");
    await fine(p, "zeichnen");
    await p.evaluate(() => document.querySelector("codebude-ide").stop());
    await shot(p, "ex-zeichnen");
  }],
  ["example: pygame", async p => {
    await example(p, "python-pygame");
    await run(p);
    await p.waitForFunction(() => Number(document.querySelector("codebude-ide").state.frames) > 60 || document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas"));
    await p.waitForTimeout(2500);
    await shot(p, "ex-pygame");
    await p.waitForFunction(() => /Game over/.test(document.querySelector("codebude-ide").state.console));
    await fine(p, "pygame");
  }],
  ["example: Java test reports replace diagrams and reopen a folded panel", async p => {
    await example(p, "tests");
    const editor = p.locator("codebude-ide");
    for (const panel of ["classes", "objects", null]) {
      await editor.evaluate((ide, panel) => { ide.panel = panel; }, panel);
      await p.click("#test");
      await ended(p);
      assert.equal(await editor.evaluate(ide => ide.panel), "console");
      await p.getByText("2 of 4 tests passed").waitFor();
    }
  }],
  ["example: classes and tests; a new test file", async p => {
    await example(p, "python-classes");
    await p.evaluate(() => void document.querySelector("codebude-ide").test());
    await ended(p);
    assert.deepEqual((await state(p)).tests.map(t => t.state), ["passed", "passed", "passed", "failed"]);
    await p.getByText("3 of 4 tests passed").waitFor();
    await shot(p, "ex-classes");
    await p.evaluate(() => document.querySelector("codebude-ide").setFile("tools.py", "def double(n, times=2):\n    return n * times\n"));
    await p.click('.menus [data-menu="editMenu"]');
    await p.click('.menu > div button:has-text("New unit test")');
    await p.click("dialog #ok");
    await p.waitForFunction(() => "test_tools.py" in document.querySelector("codebude-ide").files);
    assert.match(await p.evaluate(() => document.querySelector("codebude-ide").files["test_tools.py"]), /from tools import double[^]*assert double\(1\) == 0/);
  }],
  ["example: data with matplotlib", async p => {
    await example(p, "python-data");
    await run(p);
    await ended(p);
    assert.match((await fine(p, "data")).console, /Warmest month:\s+Jul/);
    await shot(p, "ex-data");
  }],
  ...[["sql-library", "1-books.sql"], ["sql-weather", "queries.sql"]].map(([id, first]) => ["example: " + id, async p => {
    await example(p, id);
    for (const file of Object.keys(await p.evaluate(() => document.querySelector("codebude-ide").files)).filter(f => /\.sql$/.test(f) && f !== "setup.sql")) {
      await p.evaluate(f => document.querySelector("codebude-ide").showFile(f), file);
      await run(p);
      await p.waitForFunction(() => document.querySelector("codebude-ide").state.status === "Ready for more");
      await fine(p, file);
      if (file === first) await shot(p, "ex-" + id);
    }
  }]),
  ...["typst-report", "typst-worksheet"].map(id => ["example: " + id, async p => {
    await example(p, id);
    await run(p);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.running);
    await p.waitForTimeout(800);
    await fine(p, id);
    await shot(p, "ex-" + id);
  }]),
  ["links and archives keep the type", async p => {
    for (const [id, type, file] of [["python-guess", "python", "main.py"], ["sql-library", "sql", "setup.sql"], ["typst-worksheet", "typst", "main.typ"]]) {
      await example(p, id);
      await p.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: async t => { window.copied = t; } } }); });
      await p.click('.menus [data-menu="file"]');
      await p.click('.menu > div button:has-text("Copy link")');
      const link = await p.waitForFunction(() => window.copied).then(h => h.jsonValue());
      const saved = p.waitForEvent("download");
      await p.click('.menus [data-menu="file"]');
      await p.click('.menu > div button:has-text("as ZIP")');
      const zip = await (await saved).path();
      await p.goto("about:blank");
      await p.goto(link);
      await p.waitForFunction(f => f in (document.querySelector("codebude-ide")?.files ?? {}), file);
      assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").getAttribute("libraries")), type);
      await home(p);
      await p.setInputFiles("#zip", { name: "again.zip", mimeType: "application/zip", buffer: (await import("node:fs")).readFileSync(zip) });
      await p.waitForFunction(f => f in (document.querySelector("codebude-ide")?.files ?? {}), file);
      assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").getAttribute("libraries")), type);
      assert.match(await p.title(), /Codebude/);
    }
  }],
];
await all(parts);

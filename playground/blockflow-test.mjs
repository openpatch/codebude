// node playground/blockflow-test.mjs [folder for pictures or -] [only]: projects with sprites and blocks: files and .sb3, the stage, the editor, renaming. Needs `pnpm build`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { adopt, fromEntries, readSprite, toEntries, toProject, writeSprite } from "../packages/blockflow/src/project.js";
import { unzip, zip } from "../packages/ide/src/files.js";
import { serve } from "./server.mjs";

const pictures = process.argv[2] === "-" ? null : process.argv[2], only = process.argv[3], example = new URL("../platform/server/src/web/examples/blockflow-fish/", import.meta.url);
if (pictures) fs.mkdirSync(pictures, { recursive: true });
const svg = (w, h, colour) => new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${colour}"/></svg>`);
const block = (opcode, more = {}) => ({ opcode, next: null, parent: null, inputs: {}, fields: {}, shadow: false, topLevel: false, ...more });
const top = (opcode, more) => block(opcode, { topLevel: true, x: 40, y: 40, ...more });

// ---- without a browser: files, .sb3, new names
{
  const at = f => fs.readFileSync(new URL(f, example)), files = new Map([...["Stage", "Fish", "Food"].map(n => [`${n}/code.scratch`, at(`${n}/code.scratch`).toString()]), ...["Stage/sea.svg", "Fish/fish-1.svg", "Fish/fish-2.svg", "Food/food.svg"].map(f => [f, new Uint8Array(at(f))])]);
  const { project } = toProject(files), back = fromEntries(await unzip(new Uint8Array(await zip(toEntries(files)).arrayBuffer())));
  assert.deepEqual(Object.keys(back.files).sort(), ["Fish/code.scratch", "Food/code.scratch", "Stage/code.scratch"]);
  assert.deepEqual(Object.keys(back.assets).sort(), ["Fish/fish-1.svg", "Fish/fish-2.svg", "Food/food.svg", "Stage/sea.svg"]);
  assert.deepEqual(toProject(new Map([...Object.entries(back.files), ...Object.entries(back.assets)])).project, project);
  // pictures nobody has named are costumes too, in the order of people; a new sprite is an empty file
  files.set("Cat/code.scratch", "").set("Cat/run 10.svg", svg(9, 9, "red")).set("Cat/run 2.svg", svg(9, 9, "blue"));
  assert.deepEqual(toProject(files).project.targets.find(t => t.name === "Cat").costumes.map(c => c.name), ["run 2", "run 10"]);
  // names that are no names of files
  const odd = fromEntries([["project.json", new TextEncoder().encode(JSON.stringify({ targets: [{ ...project.targets[0], costumes: [] }, ...["a/b", "A-B", "con", "a/b "].map((name, i) => ({ ...project.targets[1], name, costumes: [], sounds: [], blocks: {}, layerOrder: i + 1 }))] }))]]);
  assert.deepEqual(Object.keys(odd.files).sort(), ["A-B 2/code.scratch", "Stage/code.scratch", "_con/code.scratch", "a-b 3/code.scratch", "a-b/code.scratch"]);
  assert.deepEqual(toProject(new Map(Object.entries(odd.files))).project.targets.map(t => t.name).slice(1), ["a/b", "A-B", "con", "a/b "]);
  assert.throws(() => readSprite("{"));
  assert.throws(() => readSprite('{"blocks": []}'));
  // what its blocks need from the stage comes along: a variable with the same name is the same, one with the same id and another name is not
  const taken = adopt(writeSprite({ isStage: true, variables: { own: ["mine", 1] }, blocks: {
    a: top("data_changevariableby", { inputs: { VALUE: [3, [12, "Points", "p"], [4, "1"]] }, fields: { VARIABLE: ["Score", "s"] } }), b: top("data_setvariableto", { fields: { VARIABLE: ["mine", "own"] } }),
    c: top("event_whenbroadcastreceived", { fields: { BROADCAST_OPTION: ["Go", "g"] } }), d: [13, "List", "l", 1, 1],
  } }), writeSprite({ isStage: true, variables: { x: ["Score", 5], p: ["Other", 0] }, broadcasts: { h: "go" } })), sprite = readSprite(taken.sprite), stage = readSprite(taken.stage);
  assert.deepEqual([sprite.isStage, sprite.blocks.a.fields.VARIABLE[1], sprite.blocks.a.inputs.VALUE[1][2], sprite.blocks.b.fields.VARIABLE[1], sprite.blocks.c.fields.BROADCAST_OPTION[1], sprite.blocks.d[2]], [undefined, "x", "p-2", "own", "h", "l"]);
  assert.deepEqual([stage.variables, stage.lists, stage.broadcasts], [{ x: ["Score", 5], p: ["Other", 0], "p-2": ["Points", 0] }, { l: ["List", []] }, { h: "go" }]);
  assert.equal(adopt("{}", "{}").stage, null);
  assert.deepEqual(readSprite(adopt(writeSprite({ blocks: { a: top("data_showvariable", { fields: { VARIABLE: ["Score", "s"] } }) } }), null).sprite).variables, { s: ["Score", 0] });
  console.log("ok files");
}

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
let failed = 0;

/** One part of the test with a page of its own; they run at the same time. */
const waiting = [];
let free = 4;
async function part(name, address, job) {
  if (only && only !== name) return;
  // each has a stage to draw, so not all of them at once
  if (free) free--;
  else await new Promise(done => waiting.push(done));
  try { await inPage(name, address, job); } finally { waiting.length ? waiting.shift()() : free++; }
}
async function inPage(name, address, job) {
  const context = await browser.newContext({ locale: "de-DE", viewport: { width: 1400, height: 850 }, acceptDownloads: true }), p = await context.newPage(), problems = [], outside = [];
  p.setDefaultTimeout(process.env.CI ? 40000 : 12000);
  p.on("pageerror", e => problems.push(e.stack ?? e.message));
  p.on("console", m => m.type() === "error" && problems.push(m.text()));
  p.on("request", r => { if (/^http/.test(r.url()) && !r.url().startsWith(base)) outside.push(r.url()); });
  const ide = {
    p, files: () => p.evaluate(() => document.querySelector("codebude-ide").files), state: () => p.evaluate(() => document.querySelector("codebude-ide").state),
    sprite: async f => readSprite((await ide.files())[f]), run: () => p.evaluate(() => document.querySelector("codebude-ide").run()), stop: () => p.evaluate(() => document.querySelector("codebude-ide").stop()),
    /** Waits until the blocks of a file are there. */
    show: async f => {
      await p.evaluate(f => document.querySelector("codebude-ide").showFile(f), f);
      await p.waitForFunction(() => { const e = document.querySelector("codebude-ide").shadowRoot; return e.querySelector(".sprite-editor") && e.querySelector(".sprite-panel")?.childElementCount && document.querySelector(".codebude-sprites .blocklyFlyout"); });
      await p.waitForTimeout(500);
    },
    until: async (what, check) => {
      for (let i = 0; i < (process.env.CI ? 200 : 60); i++) {
        if (await check().catch(() => false)) return;
        await p.waitForTimeout(100);
      }
      throw new Error("Never came true: " + what);
    },
    monitor: () => p.locator(".blockflow-view .monitor output").first().textContent(),
    category: name => p.locator(".codebude-sprites .blocklyToolboxCategory", { hasText: name }).click(),
    problems,
  };
  try {
    await p.goto(base + address);
    await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
    await job(ide);
    assert.deepEqual(problems, []);
    assert.deepEqual(outside, []);
    console.log("ok", name);
  } catch (e) {
    failed++;
    console.error(`FAILED ${name}:`, e.stack, problems);
    if (pictures) await p.screenshot({ path: path.join(pictures, `failed-${name}.png`) });
  }
  if (pictures) await p.screenshot({ path: path.join(pictures, `${name}.png`) });
  await context.close();
}
const blocksOf = async (ide, f) => Object.values((await ide.sprite(f)).blocks ?? {});

await Promise.all([
  part("play", "app/#example=blockflow-fish", async ide => {
    const { p } = ide, y = p.locator('.sprite-panel [data-key="y"]');
    await ide.show("Fish/code.scratch");
    // as high as the food
    await y.fill("60");
    await y.press("Enter");
    await ide.until("y", async () => (await ide.sprite("Fish/code.scratch")).y === 60);
    const before = JSON.stringify(await ide.files());
    await ide.run();
    await p.locator("#stage .leave").waitFor({ state: "attached" });
    await p.locator(".blockflow-view").focus();
    await p.keyboard.down("ArrowRight");
    await ide.until("the fish eats", async () => +await ide.monitor() > 0);
    await p.keyboard.up("ArrowRight");
    assert.equal((await ide.state()).running, true, "keys can still do something");
    await ide.stop();
    assert.equal((await ide.state()).running, false);
    assert.equal(JSON.stringify(await ide.files()), before, "running changes no file");
    await ide.run();
    await ide.until("points begin at 0", async () => await ide.monitor() === "0");
    await ide.stop();
  }),

  part("edit", "app/#example=blockflow-fish", async ide => {
    const { p } = ide;
    await ide.show("Fish/code.scratch");
    const old = await ide.files();
    // a number in a block
    const six = p.locator(".codebude-sprites .blocklyBlockCanvas > .blocklyDraggable .blocklyEditableField", { hasText: /^6$/ }).first();
    await six.click();
    await p.keyboard.press("Control+a");
    await p.keyboard.type("9");
    await p.keyboard.press("Enter");
    await ide.until("the number is in the file", async () => (await blocksOf(ide, "Fish/code.scratch")).some(b => b.inputs?.DX?.[1]?.[1] === "9"));
    const now = await ide.files();
    assert.equal(now["Food/code.scratch"], old["Food/code.scratch"]);
    assert.equal(now["Stage/code.scratch"], old["Stage/code.scratch"]);
    // and back
    await p.keyboard.press("Control+z");
    await ide.until("undone", async () => !(await blocksOf(ide, "Fish/code.scratch")).some(b => b.inputs?.DX?.[1]?.[1] === "9"));
    // where it starts, by number and by dragging
    const x = p.locator('.sprite-panel [data-key="x"]');
    await x.fill("-50");
    // whatever is drawn again meanwhile leaves alone what is being typed
    await p.setViewportSize({ width: 1390, height: 850 });
    await p.waitForTimeout(200);
    assert.equal(await x.inputValue(), "-50");
    await p.setViewportSize({ width: 1400, height: 850 });
    await p.waitForTimeout(200);
    await x.press("Enter");
    await ide.until("x", async () => (await ide.sprite("Fish/code.scratch")).x === -50);
    const box = await p.locator(".blockflow-view .screen").boundingBox(), at = (x, y) => [box.x + (x + 240) / 480 * box.width, box.y + (180 - y) / 360 * box.height];
    await p.mouse.move(...at(-50, 0));
    await p.mouse.down();
    await p.mouse.move(...at(20, 40), { steps: 5 });
    await p.mouse.up();
    await ide.until("dragged", async () => { const s = await ide.sprite("Fish/code.scratch"); return Math.abs(s.x - 20) < 3 && Math.abs(s.y - 40) < 3; });
    assert.equal(await x.inputValue(), String((await ide.sprite("Fish/code.scratch")).x));
    // the arrow is turned by hand, and the size has a slider
    const dial = await p.locator(".sprite-panel .dial").boundingBox();
    await p.mouse.move(dial.x + 30, dial.y + 17);
    await p.mouse.down();
    await p.mouse.move(dial.x + 17, dial.y + 33, { steps: 6 });
    await p.mouse.up();
    await p.locator('.sprite-panel input[type="range"]').fill("150");
    await ide.until("turned and larger", async () => { const s = await ide.sprite("Fish/code.scratch"); return s.direction === 180 && s.size === 150; });
    if (pictures) await p.screenshot({ path: path.join(pictures, "settings.png") });
    await p.locator('.sprite-panel [data-key="size"]').fill("100");
    await p.keyboard.press("Enter");
    // a variable for all sprites is one of the stage
    await ide.category("Variablen");
    await p.locator(".codebude-sprites .blocklyFlyoutButton", { hasText: "Neue Variable" }).first().click();
    await p.locator("dialog.fields input").fill("Leben");
    await p.locator("dialog.fields button.main").click();
    await ide.until("the variable", async () => Object.values((await ide.sprite("Stage/code.scratch")).variables).some(v => v[0] === "Leben"));
    // its number is not above that of the points
    const [one, two] = await Promise.all([0, 1].map(i => p.locator(".blockflow-view .monitor").nth(i).boundingBox()));
    assert.ok(Math.abs(one.y - two.y) >= Math.min(one.height, two.height));
    // one for this sprite only
    await p.locator(".codebude-sprites .blocklyFlyoutButton", { hasText: "Neue Variable" }).first().click();
    await p.locator("dialog.fields input").fill("Hunger");
    await p.locator("dialog.fields select").selectOption("local");
    await p.locator("dialog.fields button.main").click();
    await ide.until("the own variable", async () => Object.values((await ide.sprite("Fish/code.scratch")).variables ?? {}).some(v => v[0] === "Hunger"));
    // a block of one's own
    await ide.category("Meine Blöcke");
    await p.locator(".codebude-sprites .blocklyFlyoutButton", { hasText: "Neuer Block" }).first().click();
    await p.locator(".codebude-new-block").waitFor();
    await p.waitForTimeout(400);
    await p.keyboard.press("Control+a");
    await p.keyboard.type("tanze");
    await p.locator(".codebude-new-block button", { hasText: "Zahl oder Text" }).click();
    await p.waitForTimeout(200);
    if (pictures) await p.screenshot({ path: path.join(pictures, "new-block.png") });
    await p.locator(".codebude-new-block button.main").click();
    await ide.until("the new block", async () => (await blocksOf(ide, "Fish/code.scratch")).some(b => b.mutation?.proccode?.startsWith("tanze")));
    // the pen
    await p.locator(".codebude-sprites > .more-blocks").click();
    await p.locator("[role=menuitem]", { hasText: "Malstift" }).click();
    await p.locator(".codebude-sprites .blocklyFlyout .blocklyDraggable", { hasText: "schalte Stift ein" }).waitFor();
    // the stage has other blocks
    await ide.show("Stage/code.scratch");
    assert.match(await p.locator(".sprite-panel").textContent(), /Bühnenbild/);
    await ide.category("Bewegung");
    await p.waitForTimeout(400);
    assert.equal(await p.locator(".codebude-sprites .blocklyFlyout .blocklyDraggable", { hasText: "er Schritt" }).count(), 0);
    await ide.show("Fish/code.scratch");
    await ide.until("the blocks of the sprite", async () => await p.locator(".codebude-sprites .blocklyFlyout .blocklyDraggable", { hasText: "er Schritt" }).count() === 1);
    // only the kinds of blocks, for more room
    const flyout = p.locator(".codebude-sprites .blocklyToolboxFlyout"), fold = p.locator(".codebude-sprites > .fold-blocks");
    const left = () => p.evaluate(() => Math.min(...[...document.querySelectorAll(".codebude-sprites .blocklyBlockCanvas > .blocklyDraggable")].filter(e => !e.closest(".blocklyFlyout")).map(e => e.getBoundingClientRect().x)));
    const before = await left();
    await fold.click();
    assert.ok(!await flyout.isVisible());
    assert.ok(before - await left() > 150, "the program moves into the room");
    await ide.category("Aussehen");
    await flyout.waitFor();
    if (pictures) await p.screenshot({ path: path.join(pictures, "folded-open.png") });
    await p.mouse.click(...await p.locator(".codebude-sprites .injectionDiv").evaluate(e => { const r = e.getBoundingClientRect(); return [r.right - 90, r.bottom - 25]; }));
    assert.ok(!await flyout.isVisible());
    if (pictures) await p.screenshot({ path: path.join(pictures, "folded.png") });
    assert.equal(await p.evaluate(() => localStorage["codebude-ide/blocks-folded"]), "true");
    await fold.click();
    await flyout.waitFor();
    assert.ok(Math.abs(before - await left()) < 3, "the program is where it was");
    // a block is run by a click
    await ide.run();
    await ide.stop();
  }),

  part("sprites", "app/#example=blockflow-fish", async ide => {
    const { p } = ide, panel = p.locator(".sprite-panel"), sprite = name => panel.locator(".pick.sprite", { hasText: name });
    const inMenu = text => p.locator("[role=menuitem]", { hasText: text }).click(), names = async () => (await panel.locator(".pick.sprite").allTextContents()).join(), tree = () => p.locator("codebude-ide #side").isVisible();
    await panel.locator(".pick.sprite").first().waitFor();
    assert.equal(await names(), "Bühne,Food,Fish");
    // the files are at hand here; the tree is there for whoever wants it, and closed again in the next project
    assert.equal(await tree(), false);
    await p.click("#show-tree");
    assert.equal(await tree(), true);
    await p.click("#show-tree");
    // below the stage, and nothing above the blocks
    const [stage, below, blocks, work] = await Promise.all([".blockflow-view .screen", ".sprite-panel", ".sprite-blocks", "#project"].map(s => p.locator("codebude-ide " + s).first().boundingBox()));
    assert.ok(below.y >= stage.y + stage.height - 1 && stage.height > 300, JSON.stringify([stage, below]));
    assert.ok(blocks.height > work.height - 45, JSON.stringify([blocks, work]));
    // another sprite: its blocks and its values
    await sprite("Food").click();
    await ide.until("the food", async () => await sprite("Food").getAttribute("aria-pressed") === "true" && (await panel.locator(".pick.costume").allTextContents()).join() === "food");
    await panel.locator('[data-key="visible"]').click();
    await ide.until("hidden", async () => (await ide.sprite("Food/code.scratch")).visible === false);
    assert.equal((await ide.sprite("Fish/code.scratch")).visible ?? true, true);
    await panel.locator('[data-key="visible"]').click();
    await ide.until("visible", async () => (await ide.sprite("Food/code.scratch")).visible === true);
    // the stage has a backdrop, but no place
    await sprite("Bühne").click();
    await ide.until("the stage", async () => (await panel.locator(".pick.costume").allTextContents()).join() === "sea");
    assert.equal(await panel.locator(".places").count(), 0);
    // copy, name, remove
    await sprite("Fish").click({ button: "right" });
    await inMenu("Duplizieren");
    await ide.until("the copy", async () => (await names()).includes("Fish 2"));
    await ide.until("the copy is chosen", async () => await sprite("Fish 2").getAttribute("aria-pressed") === "true");
    await panel.locator('.tile.sprite .dots').click();
    await inMenu("umbenennen");
    await p.locator("codebude-ide dialog:modal input").fill("Hai");
    await p.keyboard.press("Enter");
    await ide.until("the new name", async () => (await names()).includes("Hai"));
    await ide.until("still chosen", async () => await sprite("Hai").getAttribute("aria-pressed") === "true");
    if (pictures) await p.screenshot({ path: path.join(pictures, "sprites.png") });
    await panel.locator('.tile.sprite .dots').click();
    await inMenu("öschen");
    await p.locator("codebude-ide dialog:modal button#ok").click();
    await ide.until("gone", async () => await names() === "Bühne,Food,Fish");
    // what is typed here does not steer the game
    await sprite("Fish").click();
    await ide.run();
    const x = panel.locator('[data-key="x"]');
    await x.focus();
    const start = await ide.monitor();
    await p.keyboard.down("ArrowRight");
    await p.waitForTimeout(1200);
    await p.keyboard.up("ArrowRight");
    assert.equal(await ide.monitor(), start, "the fish stays where it is");
    await ide.stop();
    // beside other content they are there before the first run, too
    await p.evaluate(() => {
      const old = document.querySelector("codebude-ide"), ide = document.createElement("codebude-ide"), { files, assets } = old;
      for (const [k, v] of Object.entries({ libraries: "blockflow", lang: "de", style: "display: block; width: 1000px" })) ide.setAttribute(k, v);
      old.replaceWith(ide);
      ide.open({ files, assets });
    });
    await p.locator(".sprite-panel .pick.sprite").first().waitFor();
    assert.equal(await p.locator(".sprite-panel .pick.sprite").count(), 3);
    if (pictures) await p.screenshot({ path: path.join(pictures, "sprites-beside.png") });
  }),

  part("rename", "app/#example=blockflow-fish", async ide => {
    const { p } = ide, tree = () => p.evaluate(() => { const i = document.querySelector("codebude-ide"); return [...Object.keys(i.files), ...Object.keys(i.assets)].sort(); });
    const rename = async (from, to) => {
      await p.evaluate(f => document.querySelector("codebude-ide").showFile(f), from);
      await p.waitForTimeout(500);
      await p.evaluate(() => void document.querySelector("codebude-ide").command("rename"));
      await p.locator("codebude-ide dialog:modal input").fill(to);
      await p.keyboard.press("Enter");
      await ide.until(`${from} is ${to}`, async () => (await tree()).some(f => f === to || f.startsWith(to + "/")) && !(await tree()).includes(from));
      await p.waitForTimeout(500);
    };
    await rename("Fish/code.scratch", "Wal");
    assert.deepEqual(await tree(), ["Food/code.scratch", "Food/food.svg", "Stage/code.scratch", "Stage/sea.svg", "Wal/code.scratch", "Wal/fish-1.svg", "Wal/fish-2.svg"]);
    assert.ok((await blocksOf(ide, "Food/code.scratch")).some(b => b.fields?.TOUCHINGOBJECTMENU?.[0] === "Wal"), "the other sprite still looks for it");
    // what is changed in the moment after a renaming, before the engine has the new files, does not bring the old names back
    await ide.show("Wal/code.scratch");
    await p.evaluate(() => {
      const i = document.querySelector("codebude-ide"), x = i.shadowRoot.querySelector('.sprite-panel [data-key="x"]'), wait = () => {
        if (!("Wal/wal-1.svg" in i.assets)) return setTimeout(wait);
        x.value = "33";
        x.dispatchEvent(new Event("change"));
      };
      wait();
    });
    await rename("Wal/fish-1.svg", "Wal/wal-1.svg");
    assert.equal((await ide.sprite("Wal/code.scratch")).x, 33);
    assert.deepEqual((await ide.sprite("Wal/code.scratch")).costumes.map(c => c.file), ["wal-1.svg", "fish-2.svg"]);
    await ide.show("Wal/code.scratch");
    await ide.run();
    await ide.until("runs", async () => (await ide.state()).running);
    await ide.stop();
    // a copy has the costumes too, and the stage stays
    await p.locator("codebude-ide #show-tree").click();
    await p.locator('codebude-ide #tree [data-path="Wal/"]').click({ button: "right" });
    await p.locator("[role=menuitem]", { hasText: "Duplizieren" }).click();
    await ide.until("the copy", async () => (await tree()).filter(f => f.startsWith("Wal 2/")).join() === "Wal 2/code.scratch,Wal 2/fish-2.svg,Wal 2/wal-1.svg");
    await p.evaluate(() => void document.querySelector("codebude-ide").command("remove"));
    await p.locator("codebude-ide dialog:modal button#ok").click();
    await ide.until("the copy is gone", async () => !(await tree()).some(f => f.startsWith("Wal 2/")));
    assert.deepEqual(await p.locator("codebude-ide #tree [role=treeitem]").evaluateAll(l => l.map(e => e.dataset.path)), ["Stage/", "Stage/code.scratch", "Stage/sea.svg", "Food/", "Food/code.scratch", "Food/food.svg", "Wal/", "Wal/code.scratch", "Wal/fish-2.svg", "Wal/wal-1.svg"]);
    await ide.show("Stage/code.scratch");
    assert.equal(await p.locator("codebude-ide #remove").isDisabled(), true);
    // a new one needs only a name
    await p.evaluate(() => void document.querySelector("codebude-ide").shadowRoot.querySelector("#new").click());
    await p.locator("[role=menuitem]", { hasText: "Leere Figur" }).click();
    await p.locator("codebude-ide dialog:modal input").fill("Krabbe");
    await p.keyboard.press("Enter");
    await ide.until("the new sprite", async () => (await tree()).includes("Krabbe/code.scratch"));
    if (pictures) await p.screenshot({ path: path.join(pictures, "tree.png") });
    await p.evaluate(() => void document.querySelector("codebude-ide").command("remove"));
    await p.locator("codebude-ide dialog:modal button#ok").click();
    await ide.show("Wal/code.scratch");
    // a sprite goes with its folder
    await p.evaluate(() => void document.querySelector("codebude-ide").command("remove"));
    await p.locator("codebude-ide dialog:modal button#ok").click();
    await ide.until("removed", async () => (await tree()).join() === "Food/code.scratch,Food/food.svg,Stage/code.scratch,Stage/sea.svg");
  }),

  part("pictures", "app/#example=blockflow-fish", async ide => {
    const { p } = ide, assets = () => p.evaluate(() => Object.keys(document.querySelector("codebude-ide").assets).sort()), costumes = async () => (await ide.sprite("Fish/code.scratch")).costumes;
    await ide.show("Fish/code.scratch");
    // a drawing is changed and seen on the stage at once
    await p.evaluate(() => document.querySelector("codebude-ide").showFile("Fish/fish-1.svg"));
    await p.locator(".svg-editor").waitFor();
    const body = await p.evaluate(() => document.querySelector("codebude-ide").tool.view.toWindow(60, 36));
    await p.mouse.click(...body);
    const fill = p.locator('.svg-editor input[type="color"]').first();
    await fill.fill("#00ff00");
    await fill.dispatchEvent("change");
    await ide.until("the new colour in the file", async () => await p.evaluate(() => new TextDecoder().decode(document.querySelector("codebude-ide").assets["Fish/fish-1.svg"])).then(t => /#00ff00/.test(t), () => false));
    if (pictures) await p.screenshot({ path: path.join(pictures, "svg-costume.png") });
    // it becomes pixels in its place
    await p.locator(".svg-editor .menu-button").click();
    await p.locator("[role=menuitem]", { hasText: "Pixelbild" }).click();
    await p.locator(".picture-editor").waitFor();
    assert.deepEqual(await assets(), ["Fish/fish-1.png", "Fish/fish-2.svg", "Food/food.svg", "Stage/sea.svg"]);
    assert.deepEqual(await costumes(), [{ file: "fish-1.png", bitmapResolution: 2 }, { file: "fish-2.svg" }]);
    // its centre is kept in the sprite
    await p.locator('.picture-editor [data-tool="centre"]').click();
    assert.equal(await p.locator('.picture-editor [data-tool="hitbox"]').count(), 0);
    const x = p.locator(".picture-editor .marks input").first();
    assert.equal(await x.inputValue(), "90");
    await x.fill("20");
    await x.press("Enter");

    await ide.until("the centre", async () => (await costumes())[0].rotationCenterX === 20);
    assert.deepEqual((await costumes())[0], { file: "fish-1.png", bitmapResolution: 2, rotationCenterX: 20, rotationCenterY: 60 });
    if (pictures) await p.screenshot({ path: path.join(pictures, "centre.png") });
    // a new costume from the bar above the blocks
    await ide.show("Fish/code.scratch");
    await p.locator('.sprite-panel [data-key="add-costume"]').click();
    await p.locator("[role=menuitem]", { hasText: "Selbst malen" }).click();
    await p.locator(".svg-editor").waitFor();
    assert.ok((await assets()).includes("Fish/Kostüm.svg"));
    await ide.show("Fish/code.scratch");
    await ide.until("the new costume can be chosen", async () => (await p.locator(".sprite-panel .pick.costume").allTextContents()).join() === "fish-1,fish-2,Kostüm");
    await ide.until("the pictures", () => p.locator(".sprite-panel .pick.costume img").evaluateAll(l => l.every(i => i.naturalWidth > 0)));
    assert.equal(await p.locator('.sprite-panel .pick.costume[aria-pressed="true"]').textContent(), "Kostüm");
    // a click chooses one, and another click edits it
    await p.locator(".sprite-panel .pick.costume", { hasText: "fish-2" }).click();
    assert.equal((await ide.sprite("Fish/code.scratch")).costume, "fish-2.svg");
    await p.locator(".sprite-panel .pick.costume", { hasText: "fish-2" }).click();
    await p.locator(".svg-editor").waitFor();
    await ide.show("Fish/code.scratch");
    await ide.run();
    await ide.until("runs", async () => (await ide.state()).running);
    await ide.stop();
  }),

  ...[["menus", "blockflow-fish", "Fish/code.scratch", ".codebude-sprites"], ["menus-ev3", "ev3-line", "main.blocks", ".codebude-blocks"]].map(([name, example, file, box]) => part(name, "app/#example=" + example, async ide => {
    const { p } = ide;
    await p.evaluate(f => document.querySelector("codebude-ide").showFile(f), file);
    await p.locator(box + " .blocklyToolboxCategory").first().waitFor();
    assert.equal(await p.locator("codebude-ide #bottom").isVisible(), name !== "menus", "problems and console");
    // nothing is below the page: the search is hidden until it is opened
    assert.equal(await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight), 0);
    const search = p.locator("codebude-ide dialog.search-panel");
    assert.equal(await search.isVisible(), false);
    await p.evaluate(() => void document.querySelector("codebude-ide").command("search-files"));
    await search.waitFor();
    await p.keyboard.press("Escape");
    await search.waitFor({ state: "hidden" });
    // the menus of the page are above the blocks
    await p.getByText("Datei", { exact: true }).first().click();
    const covered = await p.evaluate(box => {
      const blocks = document.querySelector(box).getBoundingClientRect(), items = [...document.querySelectorAll("[role=menuitem]")].filter(e => e.offsetWidth);
      return [items.length, items.map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.right > blocks.left && r.bottom > blocks.top + 5).map(([e, r]) => e.contains(document.elementFromPoint(r.right - 6, r.y + r.height / 2)))];
    }, box);
    if (pictures) await p.screenshot({ path: path.join(pictures, name + ".png") });
    assert.ok(covered[1].length > 3, JSON.stringify(covered));
    assert.ok(covered[1].every(Boolean), JSON.stringify(covered));
  })),

  part("collection", "app/#example=blockflow-fish", async ide => {
    const { p } = ide, dialog = p.locator("codebude-ide dialog.asset-library"), assets = () => p.evaluate(() => Object.keys(document.querySelector("codebude-ide").assets));
    const choose = async (key, name) => {
      await p.locator(`.sprite-panel [data-key="${key}"]`).click();
      await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).click();
      await dialog.waitFor();
      if (pictures) {
        await p.waitForTimeout(400);
        await p.screenshot({ path: path.join(pictures, `collection-${name}.png`) });
      }
      await dialog.getByText(name, { exact: true }).click();
    };
    await ide.show("Fish/code.scratch");
    await choose("add-costume", "Rakete");
    await ide.until("the costume is worn", async () => (await p.locator('.sprite-panel .pick.costume[aria-pressed="true"]').allTextContents()).join() === "Rakete");
    assert.deepEqual((await ide.sprite("Fish/code.scratch")).costumes.map(c => c.file), ["fish-1.svg", "fish-2.svg", "Rakete.svg"]);
    // a search without accents, a category, and a sound to listen to
    await p.locator('.sprite-panel [data-key="add-sound"]').click();
    await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).click();
    await dialog.locator("input").fill("munz");
    assert.equal(await dialog.locator(".asset-item").count(), 1);
    await dialog.locator(".play").click();
    await dialog.getByText("Münze", { exact: true }).click();
    await ide.until("the sound", async () => (await assets()).includes("Fish/Münze.wav"));
    await p.locator(".sprite-panel .note", { hasText: "Münze" }).waitFor();
    // a backdrop
    await ide.show("Stage/code.scratch");
    await choose("add-costume", "Weltraum");
    await ide.until("the backdrop", async () => (await ide.sprite("Stage/code.scratch")).costume === "Weltraum.svg");
    // a whole sprite, twice
    for (const folder of ["Katze", "Katze 2"]) {
      await p.locator('.sprite-panel [data-key="add-sprite"]').click();
      await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).click();
      await dialog.getByText("Katze", { exact: true }).click();
      await ide.until(folder, async () => (await assets()).filter(f => f.startsWith(folder + "/")).sort().join() === ["Katze 1.svg", "Katze 2.svg", "Plopp.wav"].map(f => `${folder}/${f}`).join());
    }
    await ide.until("its costumes", async () => (await p.locator(".sprite-panel .pick.costume").allTextContents()).join() === "Katze 1,Katze 2");
    await ide.run();
    await ide.until("runs", async () => (await ide.state()).running);
    if (pictures) await p.screenshot({ path: path.join(pictures, "collection-run.png") });
    await ide.stop();
    // an own one, with the addresses of the page; without one there is nothing to choose
    await p.evaluate(() => { document.querySelector("codebude-ide").assetLibrary = { costumes: [{ name: "Mein Bild", url: "/app/asset-library/costumes/ball.svg", centerX: 5, centerY: 6 }] }; });
    await p.waitForTimeout(200);
    await p.locator('.sprite-panel [data-key="add-sound"]').click();
    assert.equal(await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).count(), 0);
    await p.keyboard.press("Escape");
    await choose("add-costume", "Mein Bild");
    await ide.until("its centre", async () => (await ide.sprite("Katze 2/code.scratch")).costumes.some(c => c.file === "Mein Bild.svg" && c.rotationCenterX === 5 && c.rotationCenterY === 6));
  }),

  part("library", "app/#example=blockflow-empty", async ide => {
    const { p } = ide, dialog = p.locator("codebude-ide dialog.asset-library"), text = bytes => new TextDecoder().decode(bytes);
    // a library with a sprite that brings its blocks
    const crab = writeSprite({ costume: "crab-2.svg", size: 50, costumes: [{ file: "crab-1.svg", rotationCenterX: 1, rotationCenterY: 2 }, { file: "crab-2.svg" }], blocks: {
      a: top("event_whenflagclicked", { next: "b" }), b: block("data_changevariableby", { parent: "a", inputs: { VALUE: [1, [4, "7"]] }, fields: { VARIABLE: ["Punkte", "far"] } }),
    } });
    await p.evaluate(([crab, picture]) => {
      const ide = document.createElement("codebude-ide"), bytes = new TextEncoder().encode(picture);
      for (const [k, v] of Object.entries({ libraries: "blockflow", layout: "page", lang: "de", style: "height: 100vh" })) ide.setAttribute(k, v);
      document.querySelector("codebude-ide").replaceWith(ide);
      const url = (type, content) => `data:${type},${encodeURIComponent(content)}`, entry = file => ({ name: file.replace(/\.\w+$/, ""), file, url: url("image/svg+xml", picture) });
      ide.assetLibrary = { costumes: [entry("Seestern.svg")], sprites: [{ name: "Krabbe", costumes: [entry("crab-1.svg"), entry("crab-2.svg")], code: { name: "code", file: "code.scratch", url: url("application/json", crab) } }] };
      ide.open({ files: { "Stage/code.scratch": JSON.stringify({ isStage: true, variables: { here: ["Punkte", 3] }, monitors: [{ id: "here", mode: "default", opcode: "data_variable", params: { VARIABLE: "Punkte" }, spriteName: null, value: 0, width: 0, height: 0, x: 5, y: 5, visible: true }] }), "Fisch/code.scratch": "" }, assets: { "Fisch/fisch.svg": bytes } });
    }, [crab, text(svg(40, 30, "#f60"))]);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
    await ide.show("Fisch/code.scratch");
    assert.ok(!(await p.locator("codebude-ide #tree").innerText()).includes("asset-library"));
    await p.locator('.sprite-panel [data-key="add-costume"]').click();
    await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).click();
    assert.deepEqual(await dialog.locator(".asset-item").allInnerTexts(), ["Seestern"]);
    await dialog.getByText("Seestern", { exact: true }).click();
    await ide.until("the costume", async () => (await ide.sprite("Fisch/code.scratch")).costume === "Seestern.svg");
    // no sounds in it: then there are none to choose, not those of the page
    await p.locator('.sprite-panel [data-key="add-sound"]').click();
    assert.equal(await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).count(), 0);
    await p.keyboard.press("Escape");
    await p.locator('.sprite-panel [data-key="add-sprite"]').click();
    await p.locator("[role=menuitem]", { hasText: "Aus der Asset-Bibliothek" }).click();
    if (pictures) await p.screenshot({ path: path.join(pictures, "library-sprites.png") });
    await dialog.getByText("Krabbe", { exact: true }).click();
    await ide.until("the sprite", async () => !!(await ide.files())["Krabbe/code.scratch"]);
    const taken = await ide.sprite("Krabbe/code.scratch");
    assert.deepEqual([taken.costume, taken.size, taken.costumes[0].rotationCenterY, taken.blocks.b.fields.VARIABLE], ["crab-2.svg", 50, 2, ["Punkte", "here"]]);
    // its blocks run, with the variable of the stage; what was not chosen is not in the project
    await ide.run();
    await ide.until("its blocks run", async () => await ide.monitor() === "10");
    await ide.stop();
    const { changes, kept } = await p.evaluate(async () => { const ide = document.querySelector("codebude-ide"); return { changes: ide.changes, kept: (await ide.readFiles()).map(f => f[0]) }; });
    assert.deepEqual(kept.sort(), ["Fisch/Seestern.svg", "Fisch/code.scratch", "Fisch/fisch.svg", "Krabbe/code.scratch", "Krabbe/crab-1.svg", "Krabbe/crab-2.svg", "Stage/code.scratch"]);
    assert.ok(![...Object.keys(changes.files), ...Object.keys(changes.assets), ...changes.removed].some(f => f.startsWith("asset-library/")));
  }),

  part("sound", "app/#example=blockflow-empty", async ide => {
    const { p } = ide, rate = 8000, wav = Buffer.alloc(44 + rate * 2);
    // a second of 440 Hz
    wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(rate * 2, 40);
    for (let i = 0; i < rate; i++) wav.writeInt16LE(Math.sin(i / rate * 440 * 2 * Math.PI) * 20000, 44 + i * 2);
    const block = (opcode, next, parent, inputs = {}, fields = {}, more = {}) => ({ opcode, next, parent, inputs, fields, shadow: false, topLevel: !parent, ...more });
    const sprite = { blocks: { a: block("event_whenflagclicked", "s", null, {}, {}, { x: 20, y: 20 }), s: block("sound_playuntildone", null, "a", { SOUND_MENU: [1, "m"] }), m: block("sound_sounds_menu", null, "s", {}, { SOUND_MENU: ["beep", null] }, { shadow: true }) } };
    await p.evaluate(([sprite, bytes]) => {
      const start = AudioBufferSourceNode.prototype.start;
      window.sounds = [];
      AudioBufferSourceNode.prototype.start = function (...a) { window.sounds.push(this.buffer?.duration); window.begun = performance.now(); return start.apply(this, a); };
      // an element of its own: the app stores what is in the first one
      const ide = document.createElement("codebude-ide");
      for (const [k, v] of Object.entries({ libraries: "blockflow", layout: "page", lang: "de", style: "height: 100vh" })) ide.setAttribute(k, v);
      document.querySelector("codebude-ide").replaceWith(ide);
      ide.open({ files: { "Stage/code.scratch": "", "Beep/code.scratch": sprite }, assets: { "Beep/beep.wav": Uint8Array.from(bytes) } });
    }, [JSON.stringify(sprite), [...wav]]);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready && document.querySelector("codebude-ide").shadowRoot.querySelector(".sprite-panel")?.childElementCount);
    const lasted = await p.evaluate(async () => {
      const ide = document.querySelector("codebude-ide"), wait = () => new Promise(r => setTimeout(r, 10));
      ide.run();
      while (!window.begun) await wait();
      while (ide.state.running) await wait();
      return performance.now() - window.begun;
    });
    assert.ok(lasted > 900, `waits until the sound is over: ${lasted}`);
    assert.deepEqual(await p.evaluate(() => window.sounds), [1]);
  }),

  part("sb3", "app/#example=blockflow-empty", async ide => {
    const { p } = ide, files = new Map([
      ["Stage/code.scratch", writeSprite({ isStage: true, variables: { v: ["Name", ""] }, monitors: [{ id: "v", mode: "default", opcode: "data_variable", params: { VARIABLE: "Name" }, spriteName: null, value: "", width: 0, height: 0, x: 5, y: 5, visible: true, sliderMin: 0, sliderMax: 100, isDiscrete: true }] })], ["Stage/blau.svg", svg(480, 360, "#04f")],
      ["Kiste/code.scratch", writeSprite({ blocks: {
        a: top("event_whenflagclicked", { next: "b" }), b: block("sensing_askandwait", { parent: "a", next: "c", inputs: { QUESTION: [1, [10, "Wie heißt du?"]] } }), c: block("data_setvariableto", { parent: "b", inputs: { VALUE: [3, "d", [10, "0"]] }, fields: { VARIABLE: ["Name", "v"] } }), d: block("sensing_answer", { parent: "c" }),
      } })], ["Kiste/kiste.svg", svg(60, 60, "#fa0")],
    ]);
    const open = async (name, bytes) => {
      await p.setInputFiles("#zip", { name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
      await p.locator('dialog input[value="blocks"]').waitFor();
      await p.locator("dialog #ok").first().click();
      await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
      await p.waitForTimeout(1500);
    };
    const sb3 = async all => new Uint8Array(await zip(toEntries(all)).arrayBuffer());
    await open("Frage.sb3", await sb3(files));
    assert.deepEqual(Object.keys(await ide.files()).sort(), ["Kiste/code.scratch", "Stage/code.scratch"]);
    await ide.run();
    const input = p.locator(".blockflow-view form input");
    await input.waitFor();
    assert.equal(await p.locator(".blockflow-view form label").count(), 0, "a visible sprite asks with a bubble");
    await input.fill("Ada");
    await input.press("Enter");
    await ide.until("the answer", async () => await ide.monitor() === "Ada");
    await ide.until("a program without keys ends by itself", async () => !(await ide.state()).running);
    // and as Scratch saves it
    const [download] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => void document.querySelector("codebude-ide").command("export-sb3"))]);
    assert.equal(download.suggestedFilename(), "Frage.sb3");
    const { project } = toProject(files), saved = new Map(await unzip(new Uint8Array(fs.readFileSync(await download.path()))));
    assert.deepEqual(JSON.parse(new TextDecoder().decode(saved.get("project.json"))), JSON.parse(JSON.stringify(project)));
    // blocks that need the internet are named, and nothing is lost
    files.set("Kiste/code.scratch", writeSprite({ blocks: { t: top("translate_getTranslate", { inputs: { WORDS: [1, [10, "hi"]] } }) } }));
    await open("Fremd.sb3", await sb3(files));
    await p.locator(".sprite-editor .says", { hasText: "translate" }).waitFor();
    assert.ok((await ide.state()).errors > 0);
    assert.ok(!await p.locator("codebude-ide #bottom").isVisible());
    await p.evaluate(() => void document.querySelector("codebude-ide").run());
    await p.locator("codebude-ide #console", { hasText: "translate" }).waitFor(); // only now is there something to say
    assert.equal((await blocksOf(ide, "Kiste/code.scratch"))[0].opcode, "translate_getTranslate");
  }),
  part("player", "app/#example=blockflow-fish", async ({ p }) => {
    // a page without the app
    await p.setContent("<main></main>");
    await p.evaluate(async code => {
      await import("/app/standalone/codebude-ide.js");
      const ide = document.createElement("codebude-ide");
      ide.setAttribute("libraries", "blockflow");
      ide.setAttribute("layout", "player");
      ide.open({ files: { "Stage/code.scratch": "", "Cat/code.scratch": code } });
      document.body.replaceChildren(ide);
    }, writeSprite({ blocks: {} }));
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
    await p.evaluate(() => void document.querySelector("codebude-ide").run());
    await p.locator(".blockflow-view .screen canvas").first().waitFor();
    await p.waitForTimeout(1500);
    assert.equal(await p.locator(".sprite-panel").count(), 0, "only the stage is there");
    await p.evaluate(() => {
      const ide = document.querySelector("codebude-ide"), next = ide.cloneNode();
      next.removeAttribute("layout");
      next.open({ files: ide.files });
      ide.replaceWith(next);
    });
    await p.locator(".sprite-panel .tile.sprite").first().waitFor();
    assert.equal(await p.locator(".sprite-panel .pick img").count(), 0, "no broken picture for a sprite without a costume");
  }),
  // in the compact layout, as in a Hyperbook, what surrounds the stage is dark in a dark page
  part("dark", "app/#example=blockflow-fish", async ({ p }) => {
    await p.evaluate(() => {
      const ide = document.querySelector("codebude-ide");
      ide.removeAttribute("layout");
      ide.setAttribute("theme", "dark");
    });
    const back = await p.waitForFunction(() => {
      const view = document.querySelector("codebude-ide").shadowRoot.querySelector(".blockflow-view");
      return view && getComputedStyle(view).backgroundColor;
    });
    assert.ok(Math.max(...(await back.jsonValue()).match(/\d+/g).slice(0, 3)) < 80, `the background is ${await back.jsonValue()}`);
  }),
]);
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

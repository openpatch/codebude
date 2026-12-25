// node playground/designer-test.mjs [folder for pictures]: figures are placed with the mouse, and the code follows.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const pictures = process.argv[2], server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 860 } }), p = await context.newPage(), problems = [];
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
    await p.screenshot({ path: "playground/build-designer-failed.png" }).catch(() => { });
  }
}
const files = {
  "MyStage.java": 'import org.openpatch.scratch.*;\n\npublic class MyStage extends Stage {\n  private Bunny bunny = new Bunny();\n\n  public MyStage() {\n    this.add(this.bunny);\n    this.add(new Coin(100, 50));\n  }\n\n  public static void main(String[] args) {\n    new Window(480, 360).setStage(new MyStage());\n  }\n}\n',
  "Bunny.java": 'import org.openpatch.scratch.*;\n\npublic class Bunny extends Sprite {\n  public Bunny() {\n    this.addCostume("bunny1_stand");\n    this.setSize(50);\n  }\n}\n',
  "Coin.java": 'import org.openpatch.scratch.*;\n\npublic class Coin extends Sprite {\n  public Coin(double x, double y) {\n    this.addCostume("bronze_1");\n    this.setPosition(x, y);\n  }\n}\n',
};
await p.goto(base + "app/#example=classes");
await p.waitForFunction(() => document.querySelector("jaja-ide")?.state.ready);
await p.evaluate(async files => {
  const i = document.querySelector("jaja-ide");
  i.storage = null;
  await i.open({ files, assets: {}, main: "MyStage", open: ["MyStage.java"] });
}, files);
await p.waitForFunction(() => document.querySelector("jaja-ide").state.ready);
const text = (file = "MyStage.java") => p.evaluate(f => document.querySelector("jaja-ide").files[f], file);
const at = (x, y) => p.evaluate(([x, y]) => document.querySelector("jaja-ide").designer.toWindow(x, y), [x, y]);
const code = part => p.waitForFunction(part => document.querySelector("jaja-ide").files["MyStage.java"].includes(part), part);
const drag = async (from, to) => {
  await p.mouse.move(...await at(...from));
  await p.mouse.down();
  await p.mouse.move(...await at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
  await p.mouse.move(...await at(...to));
  await p.mouse.up();
};
const shot = name => pictures && p.waitForTimeout(250).then(() => p.screenshot({ path: `${pictures}/${name}.png` }));
const runs = async () => {
  await p.locator("#run").first().click();
  await p.waitForFunction(() => { const s = document.querySelector("jaja-ide").state; return s.running || s.errors; });
  const state = await p.evaluate(() => { const s = document.querySelector("jaja-ide").state; return [s.running, s.errors, s.console]; });
  await p.evaluate(() => document.querySelector("jaja-ide").stop());
  assert.deepEqual(state, [true, 0, ""]);
  await p.locator('[data-view="designer"]').click();
};

await check("the tab shows the stage as the code builds it", async () => {
  await p.locator('[data-view="designer"]').click();
  await p.waitForFunction(() => document.querySelector("jaja-ide").designer?.figures.length === 2);
  // the bunny's picture is there, not just a box: many colours in the middle
  await p.waitForFunction(() => {
    const d = document.querySelector("jaja-ide").designer, canvas = d.element.querySelector("canvas"), box = canvas.getBoundingClientRect(), [x, y] = d.toWindow(-10, 10), k = canvas.width / box.width;
    return new Set(canvas.getContext("2d").getImageData((x - box.x) * k, (y - box.y) * k, 20 * k, 20 * k).data).size > 8;
  });
  await shot("designer");
});
await check("dragging writes the position, once", async () => {
  await drag([0, 0], [-100, 40]);
  await code("    this.bunny.setPosition(-100, 40);\n    this.add(this.bunny);");
  await drag([-100, 40], [-150, -60]);
  await code("this.bunny.setPosition(-150, -60);");
  assert.equal((await text()).match(/setPosition/g).length, 1);
  await drag([100, 50], [150, 100]);
  await code("new Coin(150, 100)");
});
await check("undo and redo", async () => {
  await p.locator('[title^="Undo"]').first().click();
  await code("new Coin(100, 50)");
  await p.keyboard.press("Control+y");
  await code("new Coin(150, 100)");
});
await check("arrow keys, size, direction, fields", async () => {
  await p.mouse.click(...await at(-150, -60));
  await p.keyboard.press("ArrowRight");
  await code("setPosition(-149, -60)");
  await p.locator('[data-value="size"]').fill("80");
  await p.keyboard.press("Enter");
  await code("this.bunny.setSize(80);");
  await p.locator('[data-value="direction"]').fill("120");
  await p.keyboard.press("Enter");
  await code("this.bunny.setDirection(120);");
  await shot("designer-turned");
  assert.match(await text("Bunny.java"), /setSize\(50\)/);
});
await check("a new figure from a bundled picture", async () => {
  await p.locator('[data-do="add"]').click();
  await p.locator("dialog.choose input").fill("alienGreen_st");
  await shot("designer-choose");
  await p.locator('dialog.choose .tile[title="alienGreen_stand"]').first().click();
  await code("private AlienGreenStand alienGreenStand = new AlienGreenStand();");
  assert.match(await text("AlienGreenStand.java"), /this\.addCostume\("alienGreen_stand"\);/);
  await p.waitForFunction(() => document.querySelector("jaja-ide").designer.figures.length === 3);
  await p.locator('[title="To the back"]').click();
  await p.waitForFunction(() => document.querySelector("jaja-ide").designer.figures[0].type === "AlienGreenStand");
});
await check("a backdrop, and the program runs", async () => {
  await p.locator('[data-do="backdrop"]').click();
  await p.locator("dialog.choose .tile").first().click();
  await code("this.addBackdrop(");
  await shot("designer-backdrop");
  await runs();
});
await check("taking a figure off", async () => {
  await p.waitForFunction(() => document.querySelector("jaja-ide").designer.figures.length === 3);
  await p.mouse.click(...await at(-149, -60));
  await p.keyboard.press("Delete");
  await p.waitForFunction(() => !/bunny/.test(document.querySelector("jaja-ide").files["MyStage.java"]));
  await runs();
});
await check("a picture and a sound for the code", async () => {
  const insert = async (command, search, tile) => {
    await p.evaluate(() => document.querySelector("jaja-ide").showFile("Bunny.java", 5, 24));
    await p.evaluate(c => { document.querySelector("jaja-ide").command(c); }, command);
    await p.locator("dialog.choose input").fill(search);
    await p.locator(tile).first().click();
  };
  await insert("insert-picture", "bunny2_sta", "dialog.choose .tile");
  await p.waitForFunction(() => document.querySelector("jaja-ide").files["Bunny.java"].includes('addCostume("bunny2_stand");'));
  await insert("insert-sound", "carpet_000", "dialog.choose .name");
  await p.waitForFunction(() => document.querySelector("jaja-ide").files["Bunny.java"].includes('addCostume("sounds/impact/footstep_carpet_000.ogg");'));
});
await check("no stage, no tab", async () => {
  await p.evaluate(() => document.querySelector("jaja-ide").open({ files: { "Main.java": "class Main { public static void main(String[] a) { } }" }, assets: {} }));
  await p.waitForFunction(() => document.querySelector("jaja-ide").shadowRoot.querySelector('[data-view="designer"]').hidden);
});
await check("stage and reference are only there for Scratch, and come back with it", async () => {
  const tabs = () => p.evaluate(() => [...document.querySelector("jaja-ide").shadowRoot.querySelectorAll("[data-view]")].filter(b => !b.hidden).map(b => b.dataset.view).join()), view = () => p.evaluate(() => document.querySelector("jaja-ide").view);
  const open = files => p.evaluate(files => { const i = document.querySelector("jaja-ide"); i.storage = null; i.open({ files, assets: {} }); }, files), set = (f, t) => p.evaluate(([f, t]) => document.querySelector("jaja-ide").setFile(f, t), [f, t]);
  await open({ "Main.java": "public class Main { public static void main(String[] a) { System.out.println(1); } }", "Notes.md": "org.openpatch.scratch" });
  assert.deepEqual([await tabs(), await view()], ["classes,objects", "classes"]);
  await p.evaluate(() => { document.querySelector("jaja-ide").view = "reference"; });
  assert.equal(await view(), "classes");
  await p.click('.menus [data-menu="view"]');
  assert.equal(await p.locator(".menu > div button:has-text('Stage'), .menu > div button:has-text('Reference')").count(), 0);
  await p.keyboard.press("Escape");
  // the import alone brings them, without taking the user away from the class diagram
  await set("Main.java", "import org.openpatch.scratch.*;\npublic class Main { public static void main(String[] a) { new Window(200, 100).setStage(new Stage()); } }");
  await p.waitForFunction(() => document.querySelector("jaja-ide").views.includes("stage"));
  assert.deepEqual([await tabs(), await view()], ["stage,classes,objects,reference", "classes"]);
  await p.locator("#run").first().click();
  await p.waitForFunction(() => document.querySelector("jaja-ide").view === "stage");
  await p.evaluate(() => { const i = document.querySelector("jaja-ide"); i.stop(); i.view = "reference"; });
  await open({ "Main.java": "public class Main { }" });
  assert.deepEqual([await tabs(), await view()], ["classes,objects", "classes"]);
});
assert.deepEqual(problems, []);
await browser.close();
server.close();
if (pictures) fs.readdirSync(pictures);
process.exit(failed ? 1 : 0);

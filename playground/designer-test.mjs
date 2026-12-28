// node playground/designer-test.mjs [figures | stage | program | facing] [folder for pictures]: figures are placed with the mouse, and the code follows. The parts do not depend on each other.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const part = process.argv[2] ?? "all", pictures = process.argv[3], server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 860 } }), p = await context.newPage(), problems = [];
p.setDefaultTimeout(8000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
let failed = 0, group = "figures";
async function check(name, job) {
  if (part !== "all" && part !== group) return;
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 14).join("\n"));
    console.log(await p.evaluate(() => document.querySelector("codebude-ide").files["MyStage.java"]).catch(() => ""));
    await p.screenshot({ path: `playground/build-designer-failed-${part}.png` }).catch(() => { });
  }
}
const files = {
  "MyStage.java": 'import org.openpatch.scratch.*;\n\npublic class MyStage extends Stage {\n  private Bunny bunny = new Bunny();\n\n  public MyStage() {\n    this.add(this.bunny);\n    this.add(new Coin(100, 50));\n  }\n\n  public static void main(String[] args) {\n    new Window(480, 360).setStage(new MyStage());\n  }\n}\n',
  "Bunny.java": 'import org.openpatch.scratch.*;\n\npublic class Bunny extends Sprite {\n  public Bunny() {\n    this.addCostume("bunny1_stand");\n    this.setSize(50);\n  }\n}\n',
  "Coin.java": 'import org.openpatch.scratch.*;\n\npublic class Coin extends Sprite {\n  public Coin(double x, double y) {\n    this.addCostume("bronze_1");\n    this.setPosition(x, y);\n  }\n}\n',
};
await p.goto(base + "app/#example=classes");
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const begin = async (name, files) => {
  group = name;
  if (part !== "all" && part !== group) return;
  await p.evaluate(async files => {
    const i = document.querySelector("codebude-ide");
    i.storage = null;
    await i.open({ files, assets: {}, main: "MyStage", open: ["MyStage.java"] });
  }, files);
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready && document.querySelector("codebude-ide").designer);
};
await begin("figures", files);
const text = (file = "MyStage.java") => p.evaluate(f => document.querySelector("codebude-ide").files[f], file);
const at = (x, y) => p.evaluate(([x, y]) => document.querySelector("codebude-ide").designer.toWindow(x, y), [x, y]);
const code = part => p.waitForFunction(part => document.querySelector("codebude-ide").files["MyStage.java"].includes(part), part);
const drag = async (from, to) => {
  await p.mouse.move(...await at(...from));
  await p.mouse.down();
  await p.mouse.move(...await at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
  await p.mouse.move(...await at(...to));
  await p.mouse.up();
};
const shot = name => pictures && p.waitForTimeout(250).then(() => p.screenshot({ path: `${pictures}/${name}.png` }));
const shown = () => p.evaluate(() => ["#stage", "#designer"].map(s => !document.querySelector("codebude-ide").shadowRoot.querySelector(s).hidden));
const runs = async () => {
  await p.locator("#run").first().click();
  await p.waitForFunction(() => { const s = document.querySelector("codebude-ide").state; return s.running || s.errors; });
  const state = await p.evaluate(() => { const s = document.querySelector("codebude-ide").state; return [s.running, s.errors, s.console]; });
  assert.deepEqual(state, [true, 0, ""]);
  // the stage is the running game now, and the place to arrange it again afterwards
  assert.deepEqual(await shown(), [true, false]);
  await p.evaluate(() => document.querySelector("codebude-ide").stop());
  assert.deepEqual(await shown(), [false, true]);
};

await check("the tab shows the stage as the code builds it", async () => {
  await p.waitForFunction(() => document.querySelector("codebude-ide").designer?.figures.length === 2);
  // the bunny's picture is there, not just a box: many colours in the middle
  await p.waitForFunction(() => {
    const d = document.querySelector("codebude-ide").designer, canvas = d.element.querySelector("canvas"), box = canvas.getBoundingClientRect(), [x, y] = d.toWindow(-10, 10), k = canvas.width / box.width;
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
  await p.waitForFunction(() => document.querySelector("codebude-ide").designer.figures.length === 3);
  await p.locator('[title="To the back"]').click();
  await p.waitForFunction(() => document.querySelector("codebude-ide").designer.figures[0].type === "AlienGreenStand");
});
await check("a backdrop, and the program runs", async () => {
  await p.locator('[data-do="backdrop"]').click();
  await p.locator("dialog.choose .tile").first().click();
  await code("this.addBackdrop(");
  await p.locator('[data-do="backdrop"]').click();
  await p.locator("dialog.choose .tile").nth(1).click();
  await code("this.switchBackdrop(");
  const pressed = () => p.locator(".backdrops .tile").evaluateAll(all => all.map(t => t.ariaPressed).join());
  await p.waitForFunction(() => document.querySelector("codebude-ide").designer.element.querySelectorAll(".backdrops .tile").length === 2);
  assert.equal(await pressed(), "false,true");
  await p.locator(".backdrops .tile").first().click();
  await p.waitForFunction(() => document.querySelector("codebude-ide").designer.element.querySelector(".backdrops .tile").ariaPressed === "true");
  await shot("designer-backdrop");
  await runs();
});
await check("taking a figure off", async () => {
  await p.waitForFunction(() => document.querySelector("codebude-ide").designer.figures.length === 3);
  await p.mouse.click(...await at(-149, -60));
  await p.keyboard.press("Delete");
  await p.waitForFunction(() => !/bunny/.test(document.querySelector("codebude-ide").files["MyStage.java"]));
  await p.locator('.sprite.off[data-type="Bunny"]').waitFor();
  await runs();
});
await check("the sprites below: onto the stage by hand and with the button, copies", async () => {
  const types = () => p.evaluate(() => document.querySelector("codebude-ide").designer.figures.map(f => `${f.type} ${f.x.value} ${f.y.value}`)), before = await types();
  const box = await p.locator('.sprite[data-type="Bunny"] .tile').boundingBox();
  await p.mouse.move(box.x + 30, box.y + 40);
  await p.mouse.down();
  await p.mouse.move(box.x + 50, box.y - 30, { steps: 3 });
  await shot("designer-pull");
  await p.mouse.move(...await at(-101, 62), { steps: 3 });
  await p.mouse.up();
  await code("private Bunny bunny = new Bunny();");
  assert.deepEqual(await types(), [...before, "Bunny -100 60"]);
  await p.keyboard.press("Control+d");
  await code("this.bunny2.setPosition(-80, 40);");
  await p.locator('.sprite[data-type="Bunny"] .count:has-text("×2")').waitFor();
  // its constructor wants x and y: that is the place
  await p.locator('.sprite[data-type="Coin"] .more').click();
  await code("new Coin(20, 20)"); // the alien stands in the middle
  // the tile leads from one to the next
  const name = () => p.locator(".figure-name").textContent();
  await p.locator('.sprite[data-type="Bunny"] .tile').click();
  assert.equal(await name(), "bunny · Bunny");
  await p.locator('.sprite[data-type="Bunny"] .tile').click();
  assert.equal(await name(), "bunny2 · Bunny");
  await p.locator('[title="Visible"]').click();
  await code("this.bunny2.hide();");
  await p.mouse.click(...await at(-100, 60), { button: "right" });
  await shot("designer-menu");
  await p.locator('.context button:has-text("Duplicate")').click();
  await code("bunny3");
  await shot("designer-full");
  await runs();
});
await check("a class that needs a name asks for it", async () => {
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("Pet.java", 'import org.openpatch.scratch.*;\npublic class Pet extends Sprite {\n  public Pet(String name, int age) {\n    this.addCostume("bunny2_stand");\n  }\n}\n'));
  await p.locator('.sprite[data-type="Pet"] .more').click();
  await p.locator("dialog.fields input").first().fill('Mo "x"');
  await p.locator("dialog.fields input").last().fill("3");
  await p.keyboard.press("Enter");
  await code('new Pet("Mo \\"x\\"", 3)');
});
await begin("stage", {
  ...files, "Main.java": "import org.openpatch.scratch.*;\n\npublic class Main {\n  public static void main(String[] args) {\n    new Window(480, 360).setStage(new MyStage());\n  }\n}\n",
  "MyStage.java": 'import org.openpatch.scratch.*;\n\npublic class MyStage extends Stage {\n  private Bunny bunny = new Bunny();\n  private Bunny bunny3 = new Bunny();\n\n  public MyStage() {\n    this.addBackdrop("background");\n    this.addBackdrop("bronze_1");\n    this.add(this.bunny);\n    this.add(this.bunny3);\n  }\n}\n',
});
await check("texts: words, width, look; another name; rotation style", async () => {
  await p.locator('[data-do="text"]').click();
  await p.locator("dialog.fields input").fill("Hello you\\nthere");
  await p.keyboard.press("Enter");
  await code('private Text text = new Text("Hello you\\nthere", -100, 0, 200);');
  await p.locator(".designer input.words").fill("Catch them all");
  await p.keyboard.press("Tab");
  await code('new Text("Catch them all", -100, 0, 200)');
  await p.locator('.designer [title="Look"]').selectOption("SPEAK");
  await code("this.text.setStyle(TextStyle.SPEAK);");
  await p.locator(".designer .options input:visible").last().fill("60");
  await p.keyboard.press("Tab");
  await code('-100, 0, 60)');
  await p.locator(".figure-name").click();
  await p.locator("dialog.fields input").fill("bunny3");
  await p.keyboard.press("Enter");
  await p.locator('.designer .tool-status:has-text("cannot be used")').waitFor();
  await p.locator(".figure-name").click();
  await p.locator("dialog.fields input").fill("title");
  await p.keyboard.press("Enter");
  await code("this.title.setStyle(TextStyle.SPEAK);");
  await p.locator('.sprite[data-type="Bunny"] .tile').click();
  await p.locator('[title="Rotation style"]').selectOption("LEFT_RIGHT");
  await code("setRotationStyle(RotationStyle.LEFT_RIGHT);");
  await p.locator('[title="Show hitboxes"]').click();
  await shot("designer-text");
  await runs();
});
await check("the colour behind, the order of the backdrops, a sound of the stage", async () => {
  await p.locator('.behind input').fill("#102030");
  await code("this.setColor(16, 32, 48);");
  const order = async () => (await text()).match(/addBackdrop\(.*\)/g), [first, second] = await order();
  await p.locator(".backdrops .more").first().click();
  await p.locator('.context button:has-text("Move down")').click();
  await p.waitForFunction(first => document.querySelector("codebude-ide").files["MyStage.java"].match(/addBackdrop\(.*\)/g)[1] === first, first);
  assert.deepEqual(await order(), [second, first]);
  await p.locator(".backdrops .more").first().click();
  await p.locator('.context button:has-text("Fill the whole stage")').click();
  await code(", true);");
  await p.locator('.for-backdrops [title="New sound"]').click();
  await p.locator("dialog.choose input").fill("carpet_000");
  await p.locator("dialog.choose .name").first().click();
  await code("this.addSound(");
  await p.locator(".designer .stage-sounds .sound").waitFor();
  await shot("designer-stage");
  await runs();
});
await check("costumes and sounds of a class", async () => {
  await p.locator('.sprite[data-type="Bunny"] .tile').click({ button: "right" });
  await p.locator('.context button:has-text("Costumes and sounds")').click();
  const dialog = p.locator("dialog.assets"), names = () => dialog.locator(".costume input").evaluateAll(all => all.map(i => i.value).join());
  const before = await names();
  await dialog.locator('button:has-text("New costume")').click();
  await p.locator("dialog.choose input").fill("bunny1_jump");
  await p.locator("dialog.choose .tile").first().click();
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Bunny.java"].includes('"bunny1_jump"'));
  assert.equal(await names(), before + ",bunny1_jump");
  await dialog.locator(".costume input").last().fill("jump");
  await p.keyboard.press("Tab");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Bunny.java"].includes('this.addCostume("jump", "bunny1_jump");'));
  await dialog.locator('.costume [title="Move up"]').last().click();
  assert.match(await names(), /^jump,/);
  await shot("designer-assets");
  await dialog.locator('.costume [title="Remove"]').first().click();
  assert.equal(await names(), before);
  await dialog.locator(".main").click();
});
await check("stages: a new one, a copy, the first one, away again; the window", async () => {
  const menu = async name => {
    await p.locator('.designer .menu-button').click();
    await p.locator(`.context button:has-text("${name}")`).click();
  }, main = () => p.evaluate(() => Object.values(document.querySelector("codebude-ide").files).find(t => t.includes("new Window("))), stage = () => p.locator('.designer select[aria-label="The stage with its sprites"]').inputValue();
  await menu("New stage");
  await p.locator("dialog.fields input").fill("Level2");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Level2.java"]?.includes("public class Level2 extends Stage"));
  assert.equal(await stage(), "Level2");
  await menu("Begin with this stage");
  assert.match(await main(), /setStage\(new Level2\(\)\)/);
  await menu("Delete this stage");
  await p.locator('.designer .tool-status:has-text("Still used in")').waitFor();
  await p.locator('.designer select[aria-label="The stage with its sprites"]').selectOption("MyStage");
  await menu("Begin with this stage");
  await p.locator('.designer select[aria-label="The stage with its sprites"]').selectOption("Level2");
  await menu("Delete this stage");
  await p.locator("dialog.fields .main").click();
  await p.waitForFunction(() => !document.querySelector("codebude-ide").files["Level2.java"]);
  await menu("Window …");
  await p.locator("dialog.fields input").first().fill("600");
  await p.locator('dialog.fields input[type="checkbox"]').first().check();
  await p.keyboard.press("Enter");
  await p.locator("dialog.fields").waitFor({ state: "detached" });
  assert.match(await main(), /Window\.usePixelArt\(\);[^]*new Window\(600, /);
  await runs();
});
await check("a map of the editor Tiled lies behind the figures", async () => {
  await p.evaluate(async () => {
    const i = document.querySelector("codebude-ide"), c = Object.assign(document.createElement("canvas"), { width: 32, height: 32 }), k = c.getContext("2d");
    k.fillStyle = "#ff00ff";
    k.fillRect(0, 0, 32, 32);
    i.setFile("tile.png", new Uint8Array(await (await new Promise(r => c.toBlob(r))).arrayBuffer()));
    i.setFile("level.tmx", '<?xml version="1.0"?><map orientation="orthogonal" width="2" height="1" tilewidth="32" tileheight="32"><tileset firstgid="1" name="t" tilewidth="32" tileheight="32" tilecount="1" columns="1"><image source="tile.png" width="32" height="32"/></tileset><layer id="1" name="ground" width="2" height="1"><data encoding="csv">1,1</data></layer></map>');
    i.setFile("MyStage.java", i.files["MyStage.java"].replace("this.setColor", 'var map = new TiledMap("level.tmx", this);\n    this.setColor'));
  });
  await p.waitForFunction(() => {
    const d = document.querySelector("codebude-ide").designer, canvas = d.element.querySelector("canvas"), box = canvas.getBoundingClientRect(), [x, y] = d.toWindow(55, -25), k = canvas.width / box.width;
    const [r, g, b] = canvas.getContext("2d").getImageData((x - box.x) * k, (y - box.y) * k, 1, 1).data;
    return r > 200 && g < 60 && b > 200;
  });
  await shot("designer-map");
});
await begin("program", files);
await check("the debug mode: F12 on the stage, and in the menu", async () => {
  // without the edge, where the focus is shown
  const looks = () => p.locator("#stage canvas").boundingBox().then(b => p.screenshot({ clip: { x: b.x + 8, y: b.y + 8, width: b.width - 16, height: b.height - 16 } })).then(b => b.toString("base64"));
  await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.run(); });
  await p.waitForFunction(() => /[1-9]/.test(document.querySelector("codebude-ide").state.frames));
  await p.locator("#stage canvas").focus();
  await p.waitForTimeout(300);
  const before = await looks();
  assert.ok(await looks() === before, "nothing moves");
  await p.keyboard.press("F12");
  await p.waitForTimeout(300);
  assert.ok(await looks() !== before);
  await shot("debug");
  await p.click('.menus [data-menu="run"]');
  await p.click('.menu > div button:has-text("Debug mode")');
  await p.waitForTimeout(300);
  assert.ok(await looks() === before);
  await p.evaluate(() => document.querySelector("codebude-ide").stop());
});
await check("saved games are in the folder saves", async () => {
  await p.evaluate(() => {
    const i = document.querySelector("codebude-ide");
    i.setFile("Score.java", 'public class Score {\n  public int points;\n}\n');
    i.setFile("Keep.java", 'import org.openpatch.scratch.save.*;\n\npublic class Keep {\n  public static void main(String[] args) throws Exception {\n    SaveData<Score> saves = new SaveData<>("my.game", "slot1", Score.class);\n    Score s = saves.loadOrDefault(Score::new);\n    s.points += 7;\n    saves.save(s);\n    System.out.println("points " + s.points + " in " + saves.getLocation());\n  }\n}\n');
  });
  for (const points of [7, 14]) {
    await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.showFile("Keep.java"); i.run(); });
    await p.waitForFunction(n => document.querySelector("codebude-ide").state.console.includes(`points ${n} in /saves/slot1.json`), points);
  }
  await p.locator('[role="treeitem"]:has-text("slot1.json")').waitFor();
  assert.equal(await p.locator('[role="treeitem"]:has-text("home")').count(), 0);
});
await check("a picture and a sound for the code", async () => {
  const insert = async (command, search, tile) => {
    await p.evaluate(() => document.querySelector("codebude-ide").showFile("Bunny.java", 5, 24));
    await p.evaluate(c => { document.querySelector("codebude-ide").command(c); }, command);
    await p.locator("dialog.choose input").fill(search);
    await p.locator(tile).first().click();
  };
  await insert("insert-picture", "bunny2_sta", "dialog.choose .tile");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Bunny.java"].includes('addCostume("bunny2_stand");'));
  await insert("insert-sound", "carpet_000", "dialog.choose .name");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Bunny.java"].includes('addCostume("sounds/impact/footstep_carpet_000.ogg");'));
});
await begin("facing", {
  "MyStage.java": "import org.openpatch.scratch.*;\n\npublic class MyStage extends Stage {\n  public MyStage() {\n    this.add(new Slime());\n  }\n}\n",
  "Slime.java": 'import org.openpatch.scratch.*;\n\npublic class Slime extends Sprite {\n  public Slime() {\n    this.addCostume("slimeGreen");\n  }\n}\n',
});
await check("a bundled picture drawn facing left is mirrored, not upside down, as in the library", async () => {
  // the slime fills the lower half of its picture
  const isGreen = y => p.evaluate(y => {
    const d = document.querySelector("codebude-ide").designer, canvas = d.element.querySelector("canvas"), box = canvas.getBoundingClientRect(), [wx, wy] = d.toWindow(-10, y), k = canvas.width / box.width;
    const [r, g, b] = canvas.getContext("2d").getImageData((wx - box.x) * k, (wy - box.y) * k, 1, 1).data;
    return g > r + 30 && g > b + 60;
  }, y);
  for (let i = 0; i < 40 && !await isGreen(-40) && !await isGreen(40); i++) await p.waitForTimeout(100);
  await shot("facing");
  assert.deepEqual([await isGreen(-40), await isGreen(40)], [true, false]);
});
await check("no stage, no tab", async () => {
  await p.evaluate(() => document.querySelector("codebude-ide").open({ files: { "Main.java": "class Main { public static void main(String[] a) { } }" }, assets: {} }));
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#designer").hidden && !document.querySelector("codebude-ide").views.includes("stage"));
});
await check("stage and reference are only there for Scratch, and come back with it", async () => {
  const tabs = () => p.evaluate(() => [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll("[data-view]")].filter(b => !b.hidden).map(b => b.dataset.view).join());
  const panels = () => p.evaluate(() => [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll('[data-panel="classes"], [data-panel="objects"]')].filter(b => !b.hidden).map(b => b.dataset.panel).join());
  const view = () => p.evaluate(() => document.querySelector("codebude-ide").view), panel = () => p.evaluate(() => document.querySelector("codebude-ide").panel);
  const open = files => p.evaluate(files => { const i = document.querySelector("codebude-ide"); i.storage = null; i.open({ files, assets: {} }); }, files), set = (f, t) => p.evaluate(([f, t]) => document.querySelector("codebude-ide").setFile(f, t), [f, t]);
  await open({ "Main.java": "public class Main { public static void main(String[] a) { System.out.println(1); } }", "Notes.md": "org.openpatch.scratch" });
  // without Scratch there is no stage: the class diagram opens as the panel below
  assert.deepEqual([await tabs(), await panels(), await view(), await panel()], ["", "classes,objects", "stage", "classes"]);
  await p.evaluate(() => { document.querySelector("codebude-ide").view = "reference"; });
  assert.equal(await view(), "stage");
  await p.click('.menus [data-menu="view"]');
  assert.equal(await p.locator(".menu > div button:has-text('Stage'), .menu > div button:has-text('Reference')").count(), 0);
  assert.equal(await p.locator(".menu > div button:has-text('Classes'), .menu > div button:has-text('Objects')").count(), 2);
  await p.keyboard.press("Escape");
  // the import alone brings them, without taking the user away from the class diagram
  await set("Main.java", "import org.openpatch.scratch.*;\npublic class Main { public static void main(String[] a) { new Window(200, 100).setStage(new Stage()); } }");
  await p.waitForFunction(() => document.querySelector("codebude-ide").views.includes("stage"));
  assert.deepEqual([await tabs(), await panels(), await view(), await panel()], ["stage,reference", "classes,objects", "stage", "classes"]);
  await p.locator("#run").first().click();
  // running shows the stage and leaves the class diagram open below
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas"));
  assert.deepEqual([await view(), await panel()], ["stage", "classes"]);
  await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.stop(); i.view = "reference"; });
  assert.equal(await view(), "reference");
  await open({ "Main.java": "public class Main { }" });
  assert.deepEqual([await tabs(), await panels(), await view(), await panel()], ["", "classes,objects", "stage", "classes"]);
});
assert.deepEqual(problems, []);
await browser.close();
server.close();
if (pictures) fs.readdirSync(pictures);
process.exit(failed ? 1 : 0);

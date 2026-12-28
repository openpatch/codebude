// node playground/edit-test.mjs [picture | layers | sound | map | more] [folder for screenshots]: the editors for pictures, sounds and maps on the full page, used with mouse and keys.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ headless: true, args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required".split(" ") });
const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: "en-US", permissions: ["clipboard-read", "clipboard-write", "microphone"] }), p = await context.newPage();
p.setDefaultTimeout(6000);
const problems = [];
p.on("pageerror", e => problems.push(e.stack ?? e.message));
p.on("console", m => { if (m.type() === "error") problems.push(m.text()); });
const part = process.argv[2] ?? "all", folder = process.argv[3];
let failed = 0, group = "";
/** After a failure the rest of its part is left out: it builds on what came before. */
async function check(name, job) {
  if (failed || part !== "all" && group && part !== group) return;
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 12).join("\n"));
    await p.screenshot({ path: `playground/build-edit-failed-${part}.png` }).catch(() => { });
  }
}
const ide = f => p.evaluate(`(ide => (${f})(ide))(document.querySelector("codebude-ide"))`);
/** Opens a new file by the menu's command. */
const create = async (command, name) => {
  ide(`i => { i.command("${command}"); }`);
  await p.waitForSelector("codebude-ide dialog[open] input");
  await p.fill("codebude-ide dialog[open] input:visible", name);
  await p.click("codebude-ide #ok");
  await p.waitForSelector("#preview .tool");
  await p.waitForFunction(n => Object.keys({ ...document.querySelector("codebude-ide").files, ...document.querySelector("codebude-ide").assets }).some(f => f.endsWith(n)), name, { timeout: 3000 }).catch(() => { });
};
const flush = () => ide("i => i.tool.flush()");
/** The window's position of a point of the content. */
const at = (x, y) => p.evaluate(([x, y]) => document.querySelector("codebude-ide").tool.view.toWindow(x, y), [x, y]);
const drag = async (from, to, options = {}) => {
  await p.mouse.move(...await at(...from));
  await p.mouse.down(options);
  await p.mouse.move(...await at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
  await p.mouse.move(...await at(...to));
  await p.mouse.up(options);
};
const click = async (x, y, options) => p.mouse.click(...await at(x, y), options);
const fields = async values => {
  await p.waitForSelector(".tool dialog[open]");
  const inputs = p.locator(".tool dialog[open] :is(input, select)");
  for (const [i, v] of values.entries()) {
    if (v === undefined) continue;
    if (typeof v === "boolean") await inputs.nth(i).setChecked(v);
    else if (await inputs.nth(i).evaluate(e => e.localName === "select")) await inputs.nth(i).selectOption(v);
    else await inputs.nth(i).fill(String(v));
  }
  await p.click(".tool dialog[open] .main");
  await p.waitForSelector(".tool dialog", { state: "detached" });
};
/** Width, height and the colours of some pixels of a picture of the project, read by the browser. */
const pixels = async (path, points) => {
  await flush();
  return p.evaluate(async ([path, points]) => {
    const image = await createImageBitmap(new Blob([document.querySelector("codebude-ide").assets[path]])), c = new OffscreenCanvas(image.width, image.height).getContext("2d");
    c.drawImage(image, 0, 0);
    return [image.width, image.height, ...points.map(q => [...c.getImageData(...q, 1, 1).data].join())];
  }, [path, points]);
};
const tool = name => p.click(`.tool [data-tool="${name}"]`);
/** A button of the editor, or an entry of its menu. */
const button = async name => {
  await p.waitForSelector(".tool:not(.designer) .tool-bar");
  const found = p.locator(`.tool:not(.designer) button[title^="${name}"]:visible`).first();
  if (await found.count()) return found.click();
  await p.locator(".tool:not(.designer) .tool-bar .menu-button").click();
  await p.locator(`.context button:has-text("${name}")`).first().click();
};
const wave = async path => {
  await p.waitForFunction(path => document.querySelector("codebude-ide").assets[path], path); // a new file is there after its dialog has closed
  await flush();
  return p.evaluate(path => {
    const b = document.querySelector("codebude-ide").assets[path], v = new DataView(b.buffer, b.byteOffset);
    let peak = 0;
    for (let i = 44; i < b.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
    return { rate: v.getUint32(24, true), seconds: (b.length - 44) / v.getUint16(32, true) / v.getUint32(24, true), peak: peak / 32767 };
  }, path);
};
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);

await p.goto(base + "app/#example=game");
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
await ide(`i => { i.arrangement = "code"; }`);

group = "picture";
await check("a new picture: pencil, shapes, fill, undo, and it is saved", async () => {
  await create("new-picture", "hero.png");
  await drag([2.5, 2.5], [12.5, 2.5]);
  assert.deepEqual(await pixels("hero.png", [[2, 2], [7, 2], [12, 2], [13, 2]]), [48, 48, "0,0,0,255", "0,0,0,255", "0,0,0,255", "0,0,0,0"]);
  await p.click('.swatches [title="#e03131"]');
  await p.keyboard.press("r");
  await drag([20.5, 20.5], [30.5, 30.5]);
  await p.keyboard.press("g");
  await click(25.5, 25.5);
  assert.deepEqual(await pixels("hero.png", [[20, 20], [25, 25], [31, 31]]), [48, 48, "224,49,49,255", "224,49,49,255", "0,0,0,0"]);
  await p.keyboard.press("Control+z");
  assert.deepEqual((await pixels("hero.png", [[20, 20], [25, 25]])).slice(2), ["224,49,49,255", "0,0,0,0"]);
  await p.keyboard.press("Control+y");
  assert.equal((await pixels("hero.png", [[25, 25]]))[2], "224,49,49,255");
  await p.keyboard.press("e");
  await click(25.5, 25.5);
  assert.equal((await pixels("hero.png", [[25, 25]]))[2], "0,0,0,0");
});
await check("half transparent strokes stay even, and only whole pixels are painted", async () => {
  await p.locator('.tool input[type="range"]').first().fill("128");
  await p.keyboard.press("b");
  await drag([40.5, 40.5], [46.5, 40.5]);
  const [, , a, b] = await pixels("hero.png", [[40, 40], [43, 40]]);
  assert.equal(a, b);
  near(Number(a.split(",")[3]), 128, 1);
});
await check("selection: move, copy, paste, delete; crop, turn, resize", async () => {
  await p.keyboard.press("m");
  await drag([20.5, 20.5], [30.5, 30.5]);
  await drag([22.5, 22.5], [22.5, 32.5]);
  assert.deepEqual((await pixels("hero.png", [[20, 20], [20, 30], [30, 40]])).slice(2), ["0,0,0,0", "224,49,49,255", "224,49,49,255"]);
  await drag([20.5, 30.5], [30.5, 40.5]);
  await p.keyboard.press("Control+c");
  await p.keyboard.press("Control+v");
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector(".tool-status").textContent.includes("11 × 11"));
  await p.keyboard.press("Escape");
  assert.equal((await pixels("hero.png", [[0, 0]]))[2], "224,49,49,255");
  await drag([0.5, 0.5], [10.5, 10.5]);
  await button("Crop");
  await button("Change the size");
  await fields([22, 33, true]);
  assert.deepEqual((await pixels("hero.png", [[0, 0], [21, 32]])), [22, 33, "224,49,49,255", "224,49,49,255"]);
  await button("Turn");
  assert.deepEqual((await pixels("hero.png", [])), [33, 22]);
});
await check("text, hitbox and code for the sprite", async () => {
  await p.keyboard.press("t");
  await click(2, 2);
  await fields(["Hi", 12]);
  await p.keyboard.press("Enter");
  await tool("hitbox");
  for (const c of [[1, 1], [30, 1], [30, 20]]) await click(...c);
  await button("Copy code");
  const code = () => p.evaluate(() => navigator.clipboard.readText());
  assert.equal(await code(), "this.setHitbox(new Polygon(new double[] {1, 30, 30}, new double[] {1, 1, 20}));");
  await tool("pencil");
  await button("Copy code");
  assert.equal(await code(), 'this.addCostume("hero", "hero.png");');
});
await check("the program shows the drawn picture", async () => {
  await ide(`i => i.setFile("Slime.java", i.files["Slime.java"].replace(/this\\.addCostume\\([^;]*;/, 'this.addCostume("hero", "hero.png"); System.out.println("w " + this.getWidth());'))`);
  await ide("i => i.run()");
  await p.waitForFunction(() => /w 33/.test(document.querySelector("codebude-ide").state.console));
  await ide("i => i.stop()");
});
await check("the undo steps survive looking at another file", async () => {
  await ide(`i => i.showFile("Main.java")`);
  await ide(`i => i.showFile("hero.png")`);
  await p.waitForSelector("#preview .tool");
  await ide(`i => i.command("undo")`);
  await ide(`i => i.command("undo")`);
  await ide(`i => i.command("undo")`);
  assert.deepEqual((await pixels("hero.png", [])), [11, 11]);
});
await check("an animation: choosing frames, their order, the preview, and the code in the class", async () => {
  await create("new-picture", "sheet.png");
  await button("Change the size");
  await fields([64, 32, false]);
  // four tiles in a row, each with its own colour
  for (const [i, c] of ["#e03131", "#ffd43b", "#4c97ff", "#1f7a3a"].entries()) {
    await p.click(`.swatches [title="${c}"]`);
    await tool("rectangle");
    await p.locator(".tool label:has-text('Filled') input").setChecked(true);
    await drag([i * 16 + 2.5, 2.5], [i * 16 + 13.5, 13.5]);
  }
  await button("Animation");
  const input = title => p.locator(`.animation-panel:not(.frames-panel) [title="${title}"]`), order = () => p.locator(".frame small").allTextContents().then(t => t.join());
  assert.deepEqual([await input("Width of a tile").inputValue(), await input("Height of a tile").inputValue()], ["32", "32"]);
  await input("Width of a tile").fill("16");
  await input("Height of a tile").fill("16");
  await drag([8, 8], [56, 8]);
  assert.equal(await order(), "0,1,2,3");
  await click(24, 8);
  assert.equal(await order(), "0,2,3");
  await p.keyboard.down("Shift");
  await click(8, 8);
  await p.keyboard.up("Shift");
  assert.equal(await order(), "0,2,3,0");
  await p.keyboard.press("Control+z");
  assert.equal(await order(), "0,2,3");
  const box = i => p.locator(".frame").nth(i).boundingBox(), [a, c] = [await box(0), await box(2)];
  await p.mouse.move(a.x + 20, a.y + 20);
  await p.mouse.down();
  await p.mouse.move(c.x + 45, c.y + 20, { steps: 4 });
  await p.mouse.up();
  assert.equal(await order(), "2,3,0");
  await p.locator(".frame").nth(2).press("ArrowLeft");
  assert.equal(await order(), "2,0,3");
  // it moves
  const seen = await p.evaluate(async () => {
    const c = document.querySelector("codebude-ide").shadowRoot.querySelector("canvas.playing").getContext("2d"), found = new Set();
    for (let i = 0; i < 60; i++) {
      found.add([...c.getImageData(92, 92, 1, 1).data].join());
      await new Promise(r => setTimeout(r, 15));
    }
    return [...found].sort();
  });
  assert.deepEqual(seen, ["224,49,49,255", "31,122,58,255", "76,151,255,255"]);
  if (folder) await p.screenshot({ path: `${folder}/animation.png` });
  await input("Name of the animation").fill("glow");
  await input("Frames per second").fill("10");
  await input("The class that gets the code").selectOption("Slime");
  await button("Write into the code");
  assert.match(await ide(`i => i.files["Slime.java"]`), /this\.addAnimation\("glow", "sheet\.png", 16, 16, 2, 0, 3\);\n    this\.setAnimationInterval\(0\.1\);/);
  // changing it changes the same line; painting goes on beside it
  await click(24, 8);
  await button("Write into the code");
  assert.deepEqual((await ide(`i => i.files["Slime.java"]`)).match(/addAnimation.*/g), ['addAnimation("glow", "sheet.png", 16, 16, 2, 0, 3, 1);']);
  await tool("eraser");
  await click(8, 8);
  assert.equal((await pixels("sheet.png", [[8, 8]]))[2], "0,0,0,0");
  assert.equal(await order(), "2,0,3,1");
  // the program knows it, and a picture opened again shows it
  await ide(`i => i.setFile("Slime.java", i.files["Slime.java"].replace("this.setAnimationInterval", 'this.playAnimation("glow"); System.out.println("s " + this.getWidth()); this.setAnimationInterval'))`);
  await ide("i => i.run()");
  await p.waitForFunction(() => /s 16/.test(document.querySelector("codebude-ide").state.console));
  await ide("i => i.stop()");
  await p.reload();
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  await ide(`i => { i.arrangement = "code"; i.showFile("sheet.png"); }`);
  await button("Animation");
  assert.deepEqual([await order(), await input("Name of the animation").inputValue(), await input("Frames per second").inputValue()], ["2,0,3,1", "glow", "10"]);
  await ide(`i => i.showFile("hero.png")`);
  await p.waitForSelector("#preview .tool");
});
group = "layers";
await check("layers: painting, order, opacity, merging, and they are there after loading again", async () => {
  await create("new-picture", "layers.png");
  await button("Layers");
  await p.click('.swatches [title="#e03131"]');
  await tool("fill");
  await click(5, 5);
  await button("New layer");
  await p.click('.swatches [title="#4c97ff"]');
  await click(5, 5);
  assert.equal((await pixels("layers.png", [[5, 5]]))[2], "76,151,255,255");
  await p.locator('.tool [title="Opacity"][max="100"]').fill("50");
  await p.waitForTimeout(100);
  const half = (await pixels("layers.png", [[5, 5]]))[2].split(",").map(Number);
  [150, 100, 152, 255].forEach((n, i) => near(half[i], n, 2));
  await button("Move the layer down");
  assert.equal((await pixels("layers.png", [[5, 5]]))[2], "224,49,49,255");
  await p.keyboard.press("Control+z");
  assert.equal((await pixels("layers.png", [[5, 5]]))[2], half.join());
  await p.click('.layers [title=\'Show "Layer 1"\']');
  assert.equal((await pixels("layers.png", [[5, 5]]))[2].split(",")[3], "128");
  await p.waitForTimeout(800);
  await p.reload();
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  await ide(`i => { i.arrangement = "code"; i.showFile("layers.png"); }`);
  await p.waitForSelector("#preview .tool");
  assert.deepEqual(await p.locator(".picture-editor .layers button:not(.eye)").allTextContents(), ["Layer 2", "Layer 1"]);
  await p.click('.layers [title=\'Show "Layer 1"\']');
  if (folder) await p.screenshot({ path: `${folder}/layers.png` });
  await button("Merge with the layer below");
  assert.deepEqual([await p.locator(".picture-editor .layers [role=option]").count(), (await pixels("layers.png", [[5, 5]]))[2]], [1, half.join()]);
});
await check("a selection is turned and scaled, and back again without loss", async () => {
  await create("new-picture", "turn.png");
  await p.click('.swatches [title="#e03131"]');
  await tool("rectangle");
  await p.locator(".tool label:has-text('Filled') input").setChecked(true);
  await drag([10.5, 20.5], [29.5, 23.5]);
  await tool("select");
  await drag([10.5, 20.5], [29.5, 23.5]);
  await p.locator('.turns input').fill("90");
  await p.locator('.turns input').press("Tab");
  assert.deepEqual((await pixels("turn.png", [[20, 14], [20, 30], [12, 21]])).slice(2), ["224,49,49,255", "224,49,49,255", "0,0,0,0"]);
  await tool("pencil");
  await p.keyboard.press("Control+z");
  assert.deepEqual((await pixels("turn.png", [[12, 21], [20, 14]])).slice(2), ["224,49,49,255", "0,0,0,0"]);
  await tool("select");
  await drag([10.5, 20.5], [29.5, 23.5]);
  // the round handle above, a quarter turn with Shift's steps; then the corner
  const top = await at(20, 20), z = await p.evaluate(() => document.querySelector("codebude-ide").tool.view.zoom);
  await p.mouse.move(top[0], top[1] - 24);
  await p.mouse.down();
  await p.keyboard.down("Shift");
  await p.mouse.move(top[0] + 100, top[1] + 2 * z, { steps: 5 });
  await p.mouse.up();
  await p.keyboard.up("Shift");
  assert.equal(await p.locator('.turns input').inputValue(), "90");
  await p.locator('.turns input').fill("0");
  await p.locator('.turns input').press("Tab");
  await drag([30, 24], [40, 28]);
  assert.deepEqual((await pixels("turn.png", [[10, 20], [39, 27], [40, 27]])).slice(2), ["224,49,49,255", "224,49,49,255", "0,0,0,0"]);
});
await check("hitbox, rotation centre and nine-slice are written into the class and read from it", async () => {
  await ide(`i => i.setFile("Slime.java", i.files["Slime.java"] + "")`);
  await tool("centre");
  await p.locator(".marks select").selectOption("Bee");
  await click(12, 30);
  await p.click(".marks .go");
  const bee = () => ide(`i => i.files["Bee.java"]`);
  assert.match(await bee(), /\n    this\.setRotationCenter\(12, 30\);/);
  await click(14, 31);
  await p.click(".marks .go");
  assert.deepEqual((await bee()).match(/setRotationCenter.*/g), ["setRotationCenter(14, 31);"]);
  await tool("hitbox");
  for (const c of [[1, 1], [30, 1], [30, 20]]) await click(...c);
  await p.click(".marks .go");
  assert.match(await bee(), /this\.setHitbox\(new Polygon\(new double\[\] \{1, 30, 30\}, new double\[\] \{1, 1, 20\}\)\);/);
  await tool("slice");
  await drag([16, 40], [8, 40]);
  await p.click(".marks .go");
  assert.match(await bee(), /this\.setNineSlice\(16, 16, 16, 8\);/);
  if (folder) await p.screenshot({ path: `${folder}/marks.png` });
});
await check("marks: defaults, presets, corners on a side, back again; frames of a sheet; @2x", async () => {
  const bee = () => ide(`i => i.files["Bee.java"]`), write = () => p.click(".marks .go");
  await tool("hitbox");
  await click(16, 1);
  await write();
  assert.match(await bee(), /new double\[\] \{1, 16, 30, 30\}, new double\[\] \{1, 1, 1, 20\}/);
  await button("Around the picture");
  await write();
  assert.match(await bee(), /new double\[\] \{10, 40, 40, 10\}, new double\[\] \{20, 20, 28, 28\}/);
  await button("Back to the default, also in the code");
  assert.doesNotMatch(await bee(), /setHitbox/);
  await tool("centre");
  await button("At the feet");
  await write();
  assert.match(await bee(), /setRotationCenter\(25, 28\)/);
  if (folder) await p.screenshot({ path: `${folder}/origin.png` });
  // the same picture as a sheet of 24 x 24, seen in its fourth frame
  await ide(`i => i.setFile("Bee.java", i.files["Bee.java"].replace("this.setRotationCenter(25, 28);", 'this.setRotationCenter(3, 4);\\n    this.addAnimation("spin", "turn.png", 24, 24, 0, 1, 2, 3);'))`);
  await ide(`i => i.showFile("Bee.java")`);
  await ide(`i => i.showFile("turn.png")`);
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector('.marks input[type="number"]').value === "3");
  await click(30, 30);
  await click(30, 40);
  if (folder) await p.screenshot({ path: `${folder}/sheet.png` });
  await write();
  assert.match(await bee(), /setRotationCenter\(6, 16\)/);
  await p.evaluate(async () => {
    const i = document.querySelector("codebude-ide");
    i.setFile("big@2x.png", i.assets["turn.png"]);
    i.showFile("big@2x.png");
  });
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#preview .picture-editor"));
  await p.waitForTimeout(300);
  await tool("centre");
  await p.locator(".marks select").selectOption("Bee");
  await click(10, 20);
  await write();
  assert.match(await bee(), /setRotationCenter\(5, 10\)/);
  await ide(`i => { i.showFile("turn.png"); }`);
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector(".tool-status").textContent.includes("48 × 48"));
});
await check("a palette of the project: made from the picture, a colour added, used", async () => {
  await tool("pencil");
  await p.locator('.tool [title="Palette"]').selectOption("+");
  await p.waitForSelector("codebude-ide dialog[open] input");
  await p.click("codebude-ide #ok");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["palette.gpl"]);
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelectorAll(".swatches button").length === 1);
  await p.locator('.picture-editor input[type="color"]').fill("#123456");
  await button("Add the colour");
  await p.locator('.swatches [title="#123456"]').click();
  assert.match(await ide(`i => i.files["palette.gpl"]`), /^GIMP Palette\nName: turn\nColumns: 8\n#\n224  49  49\tUntitled\n 18  52  86\tUntitled\n$/);
});
await check("frames in files: making, adding, moving, deleting, onion skin, code", async () => {
  await button("Animation");
  await button("A file for each frame");
  await button("Make frames");
  await p.waitForFunction(() => document.querySelector("codebude-ide").assets["turn2.png"]);
  const frames = () => p.locator(".frames-panel .frame small").allTextContents().then(t => t.join()), mine = () => p.locator(".frames-panel .frame.mine small").textContent(), shows = n => p.waitForFunction(n => document.querySelector("codebude-ide").shadowRoot.querySelector(".frames-panel:not([hidden]) .frame.mine small")?.textContent === n, n);
  await shows("1");
  await p.locator('.tool [title="Palette"]').selectOption({ label: "Basic colours" });
  await p.click('.swatches [title="#1f7a3a"]');
  await tool("fill");
  await click(1, 1);
  await flush();
  await button("Duplicate this frame");
  await shows("2");
  assert.equal(await frames(), "1,2,3");
  await button("Move this frame to the right");
  await shows("3");
  assert.deepEqual([(await pixels("turn2.png", [[1, 1]]))[2], (await pixels("turn3.png", [[1, 1]]))[2]], ["0,0,0,0", "31,122,58,255"]);
  await button("Add an empty frame");
  await shows("4");
  if (folder) await p.screenshot({ path: `${folder}/frames.png` });
  await p.locator(".frames-panel select").selectOption("Slime");
  await p.click(".frames-panel .go");
  assert.match(await ide(`i => i.files["Slime.java"]`), /this\.addAnimation\("turn", "turn%d\.png", 4\);/);
  await p.locator(".frames-panel .frame button").first().click();
  await shows("1");
  await button("Delete this frame");
  await p.click(".tool dialog[open] .main");
  await p.waitForFunction(() => !document.querySelector("codebude-ide").assets["turn4.png"]);
  await shows("1");
  await p.locator(".frames-panel .frame small").nth(2).waitFor();
  assert.deepEqual([await frames(), (await pixels("turn1.png", [[1, 1]]))[2]], ["1,2,3", "0,0,0,0"]);
});

group = "sound";
await check("a sound is recorded, cut and changed", async () => {
  await create("new-sound", "beep.wav");
  assert.equal((await wave("beep.wav")).seconds, 0);
  await button("Record");
  await p.waitForTimeout(1600);
  await button("Stop recording");
  await p.waitForFunction(() => !document.querySelector("codebude-ide").shadowRoot.querySelector('.tool button[title="Play"]')?.disabled);
  const all = await wave("beep.wav");
  assert.ok(all.seconds > 1 && all.seconds < 3 && all.peak > 0.02, JSON.stringify(all));
  const box = await p.locator(".wave").boundingBox(), x = share => box.x + box.width * share;
  await p.mouse.move(x(0.25), box.y + 40);
  await p.mouse.down();
  await p.mouse.move(x(0.75), box.y + 40, { steps: 4 });
  await p.mouse.up();
  await p.click('.effects button:text-is("Keep only this")');
  near((await wave("beep.wav")).seconds, all.seconds / 2, 0.03);
  await p.click('.effects button:text-is("Slower")');
  near((await wave("beep.wav")).seconds, all.seconds / 2 * 1.25, 0.04);
  await p.click('.effects button:text-is("Echo")');
  near((await wave("beep.wav")).seconds, all.seconds / 2 * 1.25 + 1, 0.04);
  await p.click('.effects button:text-is("As loud as possible")');
  near((await wave("beep.wav")).peak, 0.988, 0.002);
  await p.locator(".wave").focus();
  for (let i = 0; i < 4; i++) await p.keyboard.press("Control+z");
  near((await wave("beep.wav")).seconds, all.seconds, 0.001);
  await p.keyboard.press("Space");
  await p.waitForSelector('.tool button[title="Pause"]');
  await p.keyboard.press("Space");
  await p.waitForSelector('.tool button[title="Play"]');
});
group = "map";
await check("other kinds of pictures and sounds become PNG and WAV", async () => {
  await ide(`async i => { const c = new OffscreenCanvas(30, 20); c.getContext("2d").fillRect(0, 0, 30, 20); const b = new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg" })).arrayBuffer());
    i.shadowRoot.querySelector("#chooser"); const t = new DataTransfer(); t.items.add(new File([b], "photo.jpg")); t.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"><rect width="40" height="50" fill="red"/></svg>'], "sign.svg")); const e = i.shadowRoot.querySelector("#chooser"); e.files = t.files; e.dispatchEvent(new Event("change")); }`);
  for (const [name, w, h] of [["sign", 40, 50], ["photo", 30, 20]]) {
    await p.waitForFunction(() => Object.keys(document.querySelector("codebude-ide").assets).includes("photo.jpg"));
    await ide(`i => i.showFile("${name}.${name === "sign" ? "svg" : "jpg"}")`);
    // a drawing has an editor of its own, where this is in the menu
    if (name === "sign") {
      await p.click(".svg-editor .menu-button");
      await p.click('[role=menuitem]:has-text("pixels")');
    } else await p.click("#preview .convert");
    await p.waitForSelector("#preview .picture-editor");
    assert.deepEqual((await pixels(name + ".png", [])), [w, h]);
  }
});

await check("a new map: a tileset from a picture, tiles, fill, and Tiled's format", async () => {
  await create("new-map", "level.tmx");
  await button("Add tiles from a picture");
  await fields(["sign.png", 10, 10]);
  assert.match(await ide(`i => i.files["level.tmx"]`), /<tileset firstgid="1" name="sign" tilewidth="10" tileheight="10" tilecount="20" columns="4">\n  <image source="sign.png" width="40" height="50"\/>\n <\/tileset>/);
  const cells = async () => (await ide(`i => i.files["level.tmx"]`)).match(/<data encoding="csv">\n([\s\S]*?)\n<\/data>/)[1].split(",\n").map(r => r.split(",").map(Number));
  await drag([16, 16], [112, 16]);
  let c = await cells();
  assert.deepEqual(c[0].slice(0, 5), [1, 1, 1, 1, 0]);
  assert.equal(c.length, 15);
  const box = await p.locator("canvas.tiles").boundingBox();
  await p.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 3 });
  await p.mouse.up();
  await click(80, 80);
  c = await cells();
  assert.deepEqual([c[2].slice(2, 4), c[3].slice(2, 4)], [[6, 7], [10, 11]]);
  await p.keyboard.press("x"); // no key
  await button("Flip the chosen tiles left");
  await click(208, 80);
  c = await cells();
  assert.deepEqual(c[2].slice(6, 8), [7 + 0x80000000, 6 + 0x80000000]);
  await p.keyboard.press("g");
  await click(400, 400);
  c = await cells();
  assert.ok(c[14].every(n => n > 0));
  await p.keyboard.press("Control+z");
  await flush();
  assert.ok((await cells())[14].every(n => n === 0));
});
await check("objects with names and properties, moved, copied and deleted", async () => {
  const objects = async () => (await ide(`i => i.files["level.tmx"]`)).match(/<objectgroup[\s\S]*<\/objectgroup>/)?.[0] ?? "";
  await p.keyboard.press("n");
  await drag([64, 64], [128, 160]);
  await p.locator(".object-form input").nth(0).fill("door");
  await p.locator(".object-form input").nth(1).fill("Warp");
  await p.keyboard.press("Tab");
  await button("Add a property");
  await p.locator('.object-form input[placeholder="Name"]').fill("to");
  await p.locator('.object-form input[placeholder="Value"]').fill("Level <2>");
  await p.keyboard.press("Tab");
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["level.tmx"].includes("Level &lt;2&gt;"));
  assert.match(await objects(), /<object id="1" x="64" y="64" width="64" height="96" name="door" type="Warp">\n   <properties>\n    <property name="to" value="Level &lt;2&gt;"\/>/);
  await p.keyboard.press("Escape");
  await p.locator(".map-editor .surface").focus();
  await p.keyboard.press("s");
  await click(100, 100);
  await drag([100, 100], [132, 100]);
  assert.match(await objects(), /id="1" x="96" y="64"/);
  await p.keyboard.press("Control+c");
  await p.keyboard.press("Control+v");
  assert.match(await objects(), /id="2" x="128" y="96"[^>]*name="door"/);
  await p.keyboard.press("Delete");
  assert.doesNotMatch(await objects(), /object id="2"/);
  await p.keyboard.press("y");
  for (const c of [[320, 64], [384, 64], [384, 128]]) await click(...c);
  await p.keyboard.press("Enter");
  assert.match(await objects(), /<object id="3" x="320" y="64">\n   <polygon points="0,0 64,0 64,64"\/>/);
});
await check("the program reads the drawn map", async () => {
  await ide(`i => i.setFile("Main.java", 'import org.openpatch.scratch.*;\\nimport org.openpatch.scratch.tiled.*;\\npublic class Main { public static void main(String[] a) { new Window(640, 480); Stage s = new Stage(); Window.getInstance().setStage(s); TiledMap map = new TiledMap("level.tmx", s); map.showLayer("Ground", Layer.BACKGROUND); System.out.println(map.getWidth() + " " + map.getTileId("Ground", 0, 0) + " " + map.getObjectsFromLayer("Objects").length); } }')`);
  await ide("i => i.run()");
  await p.waitForFunction(() => { const s = document.querySelector("codebude-ide").state; return /20 \d+ 2\n/.test(s.console) || s.errors || /Error|Exception/.test(s.console); });
  assert.match((await ide("i => i.state")).console, /^20 \d+ 2\n/);
  await ide("i => i.stop()");
});
await check("the text of the map can be edited, and the editor follows", async () => {
  await ide(`i => i.showFile("level.tmx")`);
  assert.equal(await p.textContent("#toggle"), "Show text");
  await p.click("#toggle");
  await ide(`i => i.setFile("level.tmx", i.files["level.tmx"].replace('name="Ground"', 'name="Grass"'))`);
  await p.click("#toggle");
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector(".layers")?.textContent.includes("Grass"));
});
await check("a map that cannot be edited is shown, and says so", async () => {
  await ide(`i => { i.setFile("endless.tmx", i.files["level.tmx"].replace('infinite="0"', 'infinite="1"')); i.showFile("endless.tmx"); }`);
  await p.waitForFunction(() => /cannot open this file/.test(document.querySelector("codebude-ide").shadowRoot.querySelector("#preview").textContent));
  assert.equal(await ide(`i => i.tool`), null);
});
await check("everything is there after loading the page again", async () => {
  await p.waitForTimeout(700);
  await p.reload();
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  const [names, map] = await ide(`i => [Object.keys(i.assets), i.files["level.tmx"]]`);
  for (const n of ["sign.png", "photo.png"]) assert.ok(names.includes(n), n);
  assert.match(map, /Grass/);
});
await check("the example's maps open and keep everything they had", async () => {
  await ide("i => i.remove()");
  await p.goto(base + "app/?2#example=tiled");
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready && document.querySelector("codebude-ide").files["Level1.tmx"]);
  const before = await ide(`i => i.files["Level1.tmx"]`);
  await ide(`i => { i.arrangement = "both"; i.showFile("Level1.tmx"); }`);
  await p.waitForSelector("#preview .map-editor");
  await p.keyboard.press("s");
  await ide(`i => i.tool.view.canvas.focus()`);
  await p.keyboard.press("b");
  await click(16, 16);
  await flush();
  const after = await ide(`i => i.files["Level1.tmx"]`), count = (t, r) => (t.match(r) ?? []).length;
  assert.ok(after !== before, "the click changed nothing: " + await ide(`i => { const r = i.shadowRoot; return JSON.stringify([i.tool.view.zoom, r.activeElement?.className, [...r.querySelectorAll(".tool [aria-pressed=true], .tool [aria-checked=true]")].map(b => b.title), r.querySelector(".tool").innerText.slice(0, 200)]); }`));
  for (const r of [/<object /g, /<property /g, /<tileset /g, /<layer /g, /<editorsettings/g]) assert.equal(count(after, r), count(before, r), String(r));
  const flat = t => t.replace(/\s+/g, "").split(",");
  const a = flat(before), b = flat(after);
  assert.equal(a.length, b.length);
  console.log("        changed parts of the file:", a.filter((x, i) => x !== b[i]).length);
  await p.keyboard.press("Control+z");
  await flush();
});
group = "more";
if (part === "all" && !failed) {
  // the map part ends in another project
  await p.goto(base + "app/?3#example=game");
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready && document.querySelector("codebude-ide").files["Meadow.java"]);
}
await check("a palette: colours, names, order, blends, from a picture, undo", async () => {
  await create("new", "warm.gpl");
  const colours = async () => (await ide(`i => i.files["warm.gpl"]`)).split("\n").slice(4).filter(Boolean).map(l => l.split("\t")[0].trim().split(/\s+/).join());
  assert.deepEqual(await colours(), ["0,0,0", "255,255,255"]);
  await p.locator(".colours button").nth(1).click();
  await p.locator('.palette-editor [title="The colour as #rrggbb"]').fill("#f80");
  await p.keyboard.press("Tab");
  await p.locator('.palette-editor [title="Name of the colour"]').fill("Orange");
  await p.keyboard.press("Tab");
  assert.match(await ide(`i => i.files["warm.gpl"]`), /255 136   0\tOrange/);
  await p.locator(".colours button").nth(0).click({ modifiers: ["Shift"] });
  await button("Blend");
  await fields([1]);
  assert.deepEqual(await colours(), ["0,0,0", "128,68,0", "255,136,0"]);
  const box = i => p.locator(".colours button").nth(i).boundingBox(), a = await box(2), b = await box(0);
  await p.mouse.move(a.x + 20, a.y + 20);
  await p.mouse.down();
  await p.mouse.move(b.x + 20, b.y + 20, { steps: 4 });
  await p.mouse.up();
  assert.deepEqual(await colours(), ["255,136,0", "0,0,0", "128,68,0"]);
  await button("Sort by brightness");
  assert.deepEqual(await colours(), ["0,0,0", "128,68,0", "255,136,0"]);
  await button("Undo");
  assert.deepEqual(await colours(), ["255,136,0", "0,0,0", "128,68,0"]);
  await ide(`async i => { const c = new OffscreenCanvas(4, 4), g = c.getContext("2d"); g.fillStyle = "#123456"; g.fillRect(0, 0, 4, 4); i.setFile("dot.png", new Uint8Array(await (await c.convertToBlob()).arrayBuffer())); }`);
  await button("Add colours from a picture");
  await fields(["dot.png"]);
  await p.locator('.tool-status:has-text("added")').waitFor();
  assert.equal((await colours()).at(-1), "18,52,86");
  if (folder) await p.screenshot({ path: `${folder}/palette.png` });
});
await check("a shader: what it does to a picture, its values, its errors", async () => {
  await create("new", "tone.frag");
  await p.locator('.shader-editor select').selectOption("dot.png");
  const middle = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => {
    const c = document.querySelector("codebude-ide").shadowRoot.querySelector(".shader-picture canvas"), g = new OffscreenCanvas(c.width, c.height).getContext("2d");
    g.drawImage(c, 0, 0);
    r([...g.getImageData(c.width / 2, c.height / 2, 1, 1).data].join());
  }))), becomes = async colour => {
    for (let i = 0; i < 20 && await middle() !== colour; i++) await p.waitForTimeout(100);
    assert.equal(await middle(), colour);
  };
  await becomes("52,52,52,255");
  const source = p.locator(".shader-editor textarea");
  await source.fill("uniform float amount;\nvoid main() {\n  color = vec4(amount, uv.y * 0.0, texture(costume, uv).b, 1.0);\n}\n");
  await becomes("255,0,86,255");
  await p.locator('.uniforms input').fill("0.2");
  await becomes("51,0,86,255");
  await source.fill("void main() {\n  color = vec4(1.0)\n}\n");
  await p.locator('.shader-problems:has-text("Line 3:")').waitFor();
  await becomes("51,0,86,255");
  assert.match(await ide(`i => i.files["tone.frag"]`), /vec4\(1\.0\)\n/);
  if (folder) await p.screenshot({ path: `${folder}/shader.png` });
});
await check("a map: more room on the other side, on a stage, the overview", async () => {
  await create("new-map", "world.tmx");
  await button("Add tiles from a picture");
  await fields(["dot.png", 4, 4]);
  await click(16, 16);
  await button("Change the size of the map");
  await fields([60, 45, "8"]);
  const first = (await ide(`i => i.files["world.tmx"]`)).match(/<data encoding="csv">\n([\s\S]*?)\n<\/data>/)[1].split(",\n").map(r => r.split(",").map(Number));
  assert.deepEqual([first[0][0], first[30][40]], [0, 1]);
  assert.ok(await p.locator(".overview").isHidden());
  for (let i = 0; i < 4; i++) await button("Larger");
  await p.locator(".overview").waitFor();
  await p.waitForTimeout(100);
  const before = await at(0, 0);
  if (folder) await p.screenshot({ path: `${folder}/overview.png` });
  await p.locator(".overview").click({ position: { x: 5, y: 5 } });
  assert.notDeepEqual(await at(0, 0), before);
  await button("Use in a stage");
  await p.locator('.tool-status:has-text("shows this map now")').waitFor();
  assert.match(await ide(`i => i.files["Meadow.java"]`), /import org\.openpatch\.scratch\.tiled\.TiledMap;[^]*TiledMap map = new TiledMap\("world\.tmx", this\);\n    map\.showLayer\("[^"]+", Layer\.BACKGROUND\);/);
  await button("Use in a stage");
  await p.locator('.tool-status:has-text("already has this map")').waitFor();
});
await check("a part of a picture as a costume", async () => {
  await ide(`i => i.showFile("dot.png")`);
  await p.waitForSelector("#preview .picture-editor");
  await tool("select");
  await drag([1.5, 1.5], [2.5, 2.5]);
  await button("As a costume");
  await fields(["corner", "Bee"]);
  await p.waitForFunction(() => document.querySelector("codebude-ide").files["Bee.java"].includes('this.addCostume("corner", "dot.png", 1, 1, 2, 2);'));
});
await check("the class diagram is moved by its empty space, and Ctrl and the wheel zoom where the mouse is", async () => {
  await ide(`i => { i.showFile("Main.java"); i.arrangement = "visual"; i.view = "classes"; }`);
  const first = p.locator("#diagram .box").first(), place = () => first.boundingBox(), area = await p.locator("#diagram").boundingBox();
  await first.waitFor();
  await p.waitForTimeout(300);
  const last = p.locator("#diagram .box").last();
  const before = await place(), from = [area.x + area.width - 30, area.y + area.height - 30];
  await p.mouse.move(...from);
  await p.mouse.down();
  await p.mouse.move(from[0] - 200, from[1] - 100, { steps: 4 });
  await p.mouse.up();
  const after = await place(), near = (a, b) => assert.ok(Math.abs(a - b) < 2, `${a} ${b}`);
  near(after.x, before.x - 200), near(after.y, before.y - 100);
  const seen = await last.boundingBox();
  await p.mouse.move(seen.x, seen.y);
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, -100);
  await p.keyboard.up("Control");
  await p.waitForTimeout(100);
  const larger = await last.boundingBox();
  assert.ok(larger.width > seen.width * 1.05, JSON.stringify([seen, larger, from]));
  near(larger.x, seen.x), near(larger.y, seen.y);
  await p.click("#whole");
  await p.waitForTimeout(100);
  const all = await place();
  assert.ok(all.x >= area.x && all.y >= area.y);
  if (folder) await p.screenshot({ path: `${folder}/diagram.png` });
});
group = "";
await check("no errors in the page", async () => assert.deepEqual(problems, []));
if (folder) await p.screenshot({ path: `${folder}/edit-${part}.png` });
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

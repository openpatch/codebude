// node playground/edit-test.mjs [picture | sound | map] [folder for screenshots]: the editors for pictures, sounds and maps on the full page, used with mouse and keys.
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
const ide = f => p.evaluate(`(ide => (${f})(ide))(document.querySelector("jaja-ide"))`);
/** Opens a new file by the menu's command. */
const create = async (command, name) => {
  ide(`i => { i.command("${command}"); }`);
  await p.waitForSelector("jaja-ide dialog[open] input");
  await p.fill("jaja-ide dialog[open] input:visible", name);
  await p.click("jaja-ide #ok");
  await p.waitForSelector("#preview .tool");
};
const flush = () => ide("i => i.tool.flush()");
/** The window's position of a point of the content. */
const at = (x, y) => p.evaluate(([x, y]) => document.querySelector("jaja-ide").tool.view.toWindow(x, y), [x, y]);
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
    const image = await createImageBitmap(new Blob([document.querySelector("jaja-ide").assets[path]])), c = new OffscreenCanvas(image.width, image.height).getContext("2d");
    c.drawImage(image, 0, 0);
    return [image.width, image.height, ...points.map(q => [...c.getImageData(...q, 1, 1).data].join())];
  }, [path, points]);
};
const tool = name => p.click(`.tool [data-tool="${name}"]`);
const button = name => p.click(`.tool button[title^="${name}"]`);
const wave = async path => {
  await p.waitForFunction(path => document.querySelector("jaja-ide").assets[path], path); // a new file is there after its dialog has closed
  await flush();
  return p.evaluate(path => {
    const b = document.querySelector("jaja-ide").assets[path], v = new DataView(b.buffer, b.byteOffset);
    let peak = 0;
    for (let i = 44; i < b.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
    return { rate: v.getUint32(24, true), seconds: (b.length - 44) / v.getUint16(32, true) / v.getUint32(24, true), peak: peak / 32767 };
  }, path);
};
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);

await p.goto(base + "app/#example=game");
await p.waitForFunction(() => document.querySelector("jaja-ide")?.state.ready);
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
  await p.waitForFunction(() => document.querySelector("jaja-ide").shadowRoot.querySelector(".tool-status").textContent.includes("11 × 11"));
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
  await p.waitForFunction(() => /w 33/.test(document.querySelector("jaja-ide").state.console));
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

group = "sound";
await check("a sound is recorded, cut and changed", async () => {
  await create("new-sound", "beep.wav");
  assert.equal((await wave("beep.wav")).seconds, 0);
  await button("Record");
  await p.waitForTimeout(1600);
  await button("Stop recording");
  await p.waitForFunction(() => !document.querySelector("jaja-ide").shadowRoot.querySelector('.tool button[title="Play"]')?.disabled);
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
    await p.waitForFunction(() => Object.keys(document.querySelector("jaja-ide").assets).includes("photo.jpg"));
    await ide(`i => i.showFile("${name}.${name === "sign" ? "svg" : "jpg"}")`);
    await p.click("#preview .convert");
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
  await button("Flip left");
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
  await p.waitForFunction(() => document.querySelector("jaja-ide").files["level.tmx"].includes("Level &lt;2&gt;"));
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
  await p.waitForFunction(() => { const s = document.querySelector("jaja-ide").state; return /20 \d+ 2\n/.test(s.console) || s.errors || /Error|Exception/.test(s.console); });
  assert.match((await ide("i => i.state")).console, /^20 \d+ 2\n/);
  await ide("i => i.stop()");
});
await check("the text of the map can be edited, and the editor follows", async () => {
  await ide(`i => i.showFile("level.tmx")`);
  assert.equal(await p.textContent("#toggle"), "Show text");
  await p.click("#toggle");
  await ide(`i => i.setFile("level.tmx", i.files["level.tmx"].replace('name="Ground"', 'name="Grass"'))`);
  await p.click("#toggle");
  await p.waitForFunction(() => document.querySelector("jaja-ide").shadowRoot.querySelector(".layers")?.textContent.includes("Grass"));
});
await check("a map that cannot be edited is shown, and says so", async () => {
  await ide(`i => { i.setFile("endless.tmx", i.files["level.tmx"].replace('infinite="0"', 'infinite="1"')); i.showFile("endless.tmx"); }`);
  await p.waitForFunction(() => /cannot open this file/.test(document.querySelector("jaja-ide").shadowRoot.querySelector("#preview").textContent));
  assert.equal(await ide(`i => i.tool`), null);
});
await check("everything is there after loading the page again", async () => {
  await p.waitForTimeout(700);
  await p.reload();
  await p.waitForFunction(() => document.querySelector("jaja-ide")?.state.ready);
  const [names, map] = await ide(`i => [Object.keys(i.assets), i.files["level.tmx"]]`);
  for (const n of ["sign.png", "photo.png"]) assert.ok(names.includes(n), n);
  assert.match(map, /Grass/);
});
await check("the example's maps open and keep everything they had", async () => {
  await ide("i => i.remove()");
  await p.goto(base + "app/?2#example=tiled");
  await p.waitForFunction(() => document.querySelector("jaja-ide")?.state.ready && document.querySelector("jaja-ide").files["Level1.tmx"]);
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
group = "";
await check("no errors in the page", async () => assert.deepEqual(problems, []));
if (folder) await p.screenshot({ path: `${folder}/edit-${part}.png` });
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

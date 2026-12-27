// node playground/stage-test.mjs: what a game asks the browser for: saving pictures, copying and pasting, its own mouse pointer.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US" }), p = await context.newPage();
let failed = 0;
p.setDefaultTimeout(8000);
p.on("pageerror", e => { failed++; console.log("FAILED  " + e.message); });
await p.goto(`http://127.0.0.1:${server.address().port}/app/`);
await p.waitForSelector("html[data-ready]");
await p.evaluate(async () => {
  await import("./standalone/codebude-ide.js");
  document.body.innerHTML = "";
  const ide = document.createElement("codebude-ide");
  ide.setAttribute("libraries", "scratch");
  ide.setAttribute("lang", "en");
  ide.style.height = "600px";
  document.body.append(ide);
});
const run = async body => {
  await p.evaluate(code => { const i = document.querySelector("codebude-ide"); i.stop(); i.open({ files: { "Main.java": code } }); },
    `import org.openpatch.scratch.*;\n\nvoid main() {\n  Window window = new Window(320, 240);\n  window.setStage(new Game());\n}\n\nclass Game extends Stage {\n${body}\n}\n`);
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
  await p.evaluate(() => document.querySelector("codebude-ide").run());
  await p.locator("#stage canvas").waitFor();
}, says = text => p.waitForFunction(text => document.querySelector("codebude-ide").state.console.includes(text), text).catch(async () => assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").state.console), text));
const check = async (what, job) => {
  try {
    await job();
    console.log("ok      " + what);
  } catch (e) {
    failed++;
    console.log(`FAILED  ${what}\n${String(e.stack).split("\n").slice(0, 8).join("\n")}\n${JSON.stringify(await p.evaluate(() => document.querySelector("codebude-ide").state.console))}`);
  }
};
/** The size and one pixel of a PNG file. */
const look = async (download, x, y) => p.evaluate(async ([data, x, y]) => {
  const image = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob()), c = new OffscreenCanvas(image.width, image.height).getContext("2d");
  c.drawImage(image, 0, 0);
  return [image.width, image.height, ...c.getImageData(x, y, 1, 1).data];
}, [fs.readFileSync(await download.path()).toString("base64"), x, y]);

await check("a picture of the stage is downloaded, and then the program goes on", async () => {
  const saved = p.waitForEvent("download");
  await run(`  Game() {
    this.setColor(255, 0, 0);
    this.saveScreenshot("pictures/shot.png", this::after);
  }
  void after() { System.out.println("saved " + java.nio.file.Files.exists(java.nio.file.Path.of("pictures/shot.png"))); }`);
  const file = await saved;
  assert.equal(file.suggestedFilename(), "shot.png");
  assert.deepEqual(await look(file, 5, 5), [320, 240, 255, 0, 0, 255]);
  await says("saved true");
});
await check("a drawing is saved and becomes a costume", async () => {
  const saved = p.waitForEvent("download");
  await run(`  Game() {
    try { Pixels.of("slimeGreen").save("dot.png"); } catch (java.io.IOException e) { System.out.println(e); }
    Sprite s = new Sprite();
    s.addCostume("dot", "dot.png");
    this.add(s);
    System.out.println("costume " + s.getWidth() + " x " + s.getHeight());
  }`);
  const [width, height, red, green, blue, alpha] = await look(await saved, 64, 90);
  assert.ok(green > red && green > blue && alpha === 255, [red, green, blue, alpha].join());
  await says(`costume ${width}.0 x ${height}.0`);
});
await check("copies text and gets what was pasted", async () => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await run(`  public void whenKeyPressed(KeyCode key) {
    if (key == KeyCode.C) this.setClipboard("LEVEL-7");
    if (key == KeyCode.P) System.out.println("got " + this.getClipboard());
  }`);
  await p.locator("#stage canvas").click();
  await p.keyboard.press("c");
  await p.waitForFunction(async () => await navigator.clipboard.readText() === "LEVEL-7");
  await p.keyboard.press("p");
  await says("got LEVEL-7");
  await p.evaluate(() => navigator.clipboard.writeText("from outside"));
  await p.keyboard.press("Control+v");
  await p.keyboard.press("p");
  await says("got from outside");
});
await check("its own mouse pointer, and the usual one again", async () => {
  await run(`  Game() { this.setCursor("slimeGreen"); }
  public void whenKeyPressed(KeyCode key) { Window.getInstance().setStage(new Stage()); }`);
  const pointer = () => p.locator("#stage canvas").evaluate(c => c.style.cursor);
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas").style.cursor.startsWith("url("));
  assert.match(await pointer(), /, auto$/);
  await p.locator("#stage canvas").press("x");
  await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas").style.cursor === "");
});
await browser.close();
server.close();
server.closeAllConnections();
console.log(failed ? `${failed} failed` : "all right");
process.exit(failed ? 1 : 0);

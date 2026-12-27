// node playground/zeichnen-test.mjs: Zeichnen mit Java in the real IDE and canvas.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0);
const browser = await chromium.launch();
const page = await browser.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/app/`);
await page.waitForSelector("html[data-ready]");
await page.evaluate(async () => {
  await import("./standalone/codebude-ide.js");
  document.body.innerHTML = "";
  const ide = document.createElement("codebude-ide");
  ide.setAttribute("libraries", "zeichnen");
  ide.setAttribute("lang", "en");
  ide.style.height = "600px";
  document.body.append(ide);
});

async function run(source) {
  await page.evaluate(code => {
    const ide = document.querySelector("codebude-ide");
    ide.stop();
    ide.open({ files: { "Main.java": code } });
  }, source);
  await page.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
  await page.evaluate(() => document.querySelector("codebude-ide").run());
  await page.locator("#stage canvas").waitFor();
}
async function says(text) {
  try {
    await page.waitForFunction(text => document.querySelector("codebude-ide").state.console.includes(text), text);
  } catch (error) {
    console.log("IDE state at timeout", await page.evaluate(() => document.querySelector("codebude-ide").state));
    console.log("page errors", errors);
    throw error;
  }
}
async function pixel(x, y) {
  return page.locator("#stage canvas").evaluate((canvas, [x, y]) => [...canvas.getContext("2d").getImageData(x, y, 1, 1).data], [x, y]);
}

await run(`import zeichnen.*;
import farbmanagment.*;
public class Main {
  public static void main(String[] args) {
    Zeichenflaeche flaeche = new Zeichenflaeche(120, 80);
    flaeche.fuegeHinzu(new Rechteck(10, 10, 20, 15, true, "rot"));
    flaeche.zeigeInfofenster();
    System.out.println(Farbmanager.gibFarbname(new Color(1, 2, 3)));
    System.out.println(new Haus());
  }
}
class Haus extends KomplexeForm {
  private Rechteck wand = new Rechteck(0, 0, 5, 5, true, "blau");
  public Rechteck getWand() { return wand; }
}`);
await page.waitForFunction(() => {
  const canvas = document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas");
  if (!canvas) return false;
  const p = canvas.getContext("2d").getImageData(15, 15, 1, 1).data;
  return p[0] === 255 && p[1] === 0 && p[2] === 0 && p[3] === 255;
});
assert.deepEqual(await pixel(15, 15), [255, 0, 0, 255]);
await page.locator("#stage pre").waitFor();
assert.match(await page.locator("#stage pre").textContent(), /Rechteck/);
await says("[r=1,g=2,b=3]");
await says("class Haus");
console.log("ok      figure pixels, info window, legacy Color and reflection");

await run(`import turtle.*;
public class Main {
  public static void main(String[] args) {
    Turtleflaeche flaeche = new Turtleflaeche(100, 100);
    flaeche.getTurtle().machePunkt(10);
  }
}`);
await page.waitForFunction(() => {
  const canvas = document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas");
  if (!canvas) return false;
  const p = canvas.getContext("2d").getImageData(50, 50, 1, 1).data;
  return p[0] === 0 && p[1] === 0 && p[2] === 0 && p[3] === 255;
});
assert.deepEqual(await pixel(50, 50), [0, 0, 0, 255]);
console.log("ok      persistent turtle pixels");

await run(`import zeichnen.*;
public class Main {
  public static void main(String[] args) {
    Tastenflaeche flaeche = new Tastenflaeche();
    flaeche.setzeIntervall(20);
    flaeche.fuegeHinzu(new Actor());
    flaeche.fuegeHinzu(new Key());
  }
}
class Actor extends Rechteck implements AgierendesObjekt {
  Actor() { super(0, 0, 2, 2, true, "blau"); }
  public void agiere() { System.out.println("tick"); }
}
class Key implements SteuerbaresObjekt {
  public void setFlaeche(Zeichenflaeche flaeche) {}
  public void zeichneDich() {}
  public void reagiereAufTaste(char key) { System.out.println("key " + (int) key); }
}`);
await says("tick");
await page.locator("#stage canvas").click();
await page.keyboard.press("a");
await says("key 97");
console.log("ok      timer and keyboard callbacks");
await page.evaluate(() => document.querySelector("codebude-ide").stop());

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-zeichnen-"));
const [download, result] = await Promise.all([
  page.waitForEvent("download"),
  page.evaluate(() => document.querySelector("codebude-ide").exportGame("html")),
]);
assert.ok(result.ok, JSON.stringify(result.errors));
const file = path.join(folder, download.suggestedFilename());
await download.saveAs(file);
const exported = await browser.newPage(), exportErrors = [];
exported.on("pageerror", error => exportErrors.push(error.message));
await exported.goto(pathToFileURL(file).href);
await exported.waitForSelector("html[data-ready]");
await exported.click("#start");
await exported.locator("canvas").waitFor();
await exported.waitForFunction(() => {
  const canvas = document.querySelector("canvas");
  if (!canvas) return false;
  const p = canvas.getContext("2d").getImageData(0, 0, 1, 1).data;
  return p[0] === 0 && p[1] === 0 && p[2] === 255 && p[3] === 255;
});
assert.equal(await exported.evaluate(() => codebudePlayer.state), "running");
assert.deepEqual(exportErrors, []);
await exported.close();
fs.rmSync(folder, { recursive: true });
console.log("ok      exported single-file drawing");

await browser.close();
server.close();
server.closeAllConnections();
assert.deepEqual(errors, []);
console.log("zeichnen browser: all right");

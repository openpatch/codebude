// node playground/export-test.mjs [firefox]: exported programs, opened from the disk and from a website.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`, folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-export-"));
const browser = await chromium.launch({ args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") });
const context = await browser.newContext({ locale: "en-US", viewport: { width: 1100, height: 700 } });
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 10).join("\n"));
  }
}
const save = async (p, kind) => {
  const [download, result] = await Promise.all([p.waitForEvent("download"), p.evaluate(kind => document.querySelector("codebude-ide").exportGame(kind), kind)]), file = path.join(folder, download.suggestedFilename());
  assert.ok(result.ok);
  await download.saveAs(file);
  return file;
};
const opened = async hash => {
  const p = await context.newPage();
  await p.goto(base + "app/?" + Math.random() + hash);
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  return p;
};
const play = async address => {
  const p = await context.newPage(), problems = [];
  p.on("pageerror", e => problems.push(e.message));
  p.on("console", m => { if (m.type() === "error") problems.push(m.text()); });
  await p.goto(address);
  await p.waitForSelector("html[data-ready]");
  await p.click("#start");
  return [p, problems];
};
const colours = p => p.evaluate(() => {
  const c = new OffscreenCanvas(80, 60).getContext("2d");
  c.drawImage(document.querySelector("canvas"), 0, 0, 80, 60);
  return new Set(new Uint32Array(c.getImageData(0, 0, 80, 60).data.buffer)).size;
});

let game;
await check("a game as one HTML file, opened by a double click", async () => {
  const p = await opened("#example=tiled");
  game = await save(p, "html");
  console.log(`        ${(fs.statSync(game).size / 1e6).toFixed(1)} MB`);
  const [q, problems] = await play(pathToFileURL(game).href);
  await q.waitForSelector("canvas");
  await q.waitForTimeout(1500);
  assert.ok(await colours(q) > 20);
  assert.equal(await q.evaluate(() => codebudePlayer.state), "running");
  const box = await q.locator("canvas").boundingBox();
  assert.ok(Math.abs(box.height - 700) < 2 || Math.abs(box.width - 1100) < 2, JSON.stringify(box));
  if (process.argv[2]) await q.screenshot({ path: process.argv[2] });
  assert.deepEqual(problems, []);
  await q.close();
});
await check("the ZIP for a website holds the same page, also inside a frame", async () => {
  const p = await opened("#example=game"), file = await save(p, "zip"), bytes = fs.readFileSync(file), size = bytes.readUInt32LE(18), start = 30 + bytes.readUInt16LE(26);
  assert.equal(bytes.toString("utf8", 30, start), "index.html");
  const page = bytes.subarray(start, start + size);
  const site = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html" }); r.end(q.url === "/game" ? page : `<!doctype html><iframe src="/game" style="width:800px;height:600px"></iframe>`); });
  await new Promise(r => site.listen(0, "127.0.0.1", r));
  const q = await context.newPage();
  await q.goto(`http://127.0.0.1:${site.address().port}/`);
  const frame = q.frameLocator("iframe");
  await frame.locator("html[data-ready]").waitFor();
  await frame.locator("#start").click();
  await frame.locator("canvas").waitFor();
  site.close();
});
await check("a program without graphics shows its text, errors and can start again", async () => {
  const p = await opened("#example=empty");
  await p.evaluate(() => document.querySelector("codebude-ide").setFile(Object.keys(document.querySelector("codebude-ide").files).find(f => f.endsWith("Main.java")), `import java.util.*;
public class Main { public static void main(String[] a) { Scanner s = new Scanner(System.in); String n = s.nextLine(); System.out.println("Hi " + n + " </script><!-- ä"); int[] x = new int[1]; x[n.length()] = 1; } }`));
  const file = await save(p, "html"), r = await context.newPage();
  r.on("dialog", d => { failed++; d.dismiss(); });
  await r.goto(pathToFileURL(file).href);
  await r.waitForSelector("html[data-ready]");
  for (let i = 0; i < 2; i++) {
    await r.click("#start");
    await r.fill("#console .asked", "Ada");
    await r.press("#console .asked", "Enter");
    await r.waitForSelector("#cover.crashed:not([hidden])");
    const text = await r.textContent("#console");
    assert.match(text, /Hi Ada <\/script><!-- ä/);
    assert.match(text, /ArrayIndexOutOfBounds[\s\S]*Main\.java:2/);
  }
});
await check("a program with errors is not exported", async () => {
  const p = await opened("#example=empty");
  const result = await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.setFile(Object.keys(i.files)[0], "class"); return i.exportGame("html"); });
  assert.equal(result.ok, false);
  assert.ok(result.errors.length);
});
await browser.close();
server.close();
if (process.env.KEEP && game) fs.copyFileSync(game, process.env.KEEP);
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

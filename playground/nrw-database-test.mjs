// Run the Abitur connector through javac, Jaja, SQLite and the IDE's project files.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), browser = await chromium.launch();
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-sqlite-"));
const errors = [], page = await browser.newPage();
page.setDefaultTimeout(15000);
page.on("pageerror", e => errors.push(e.message));

async function open(source, database) {
  await page.evaluate(([code, base64]) => {
    const ide = document.querySelector("codebude-ide");
    ide.open({
      files: { "Main.java": code },
      assets: base64 ? { "test.db": Uint8Array.from(atob(base64), c => c.charCodeAt(0)) } : {},
    });
  }, [source, database]);
  await page.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
}

async function run() {
  await page.evaluate(() => document.querySelector("codebude-ide").run());
  await page.waitForFunction(() => !document.querySelector("codebude-ide").state.running);
  return page.evaluate(() => document.querySelector("codebude-ide").state.console.trim());
}

try {
  await page.goto(`http://127.0.0.1:${server.address().port}/app/`);
  await page.waitForSelector("html[data-ready]");
  await page.evaluate(async () => {
    await import("./standalone/codebude-ide.js");
    const ide = document.createElement("codebude-ide");
    ide.setAttribute("libraries", "nrw");
    document.body.replaceChildren(ide);
  });
  const test = fs.readFileSync(new URL("../packages/nrw/test/database/Main.java", import.meta.url), "utf8");
  await open(test);
  assert.equal(await run(), "previous=0\npassed");
  const files = await page.evaluate(() => document.querySelector("codebude-ide").changes.written);
  assert.deepEqual(Object.keys(files), ["test.db"]);
  assert.equal(Buffer.from(files["test.db"], "base64").subarray(0, 16).toString(), "SQLite format 3\0");
  assert.equal(await run(), "previous=2\npassed");
  await open(test, files["test.db"]);
  assert.equal(await run(), "previous=2\npassed");

  const example = fs.readFileSync(new URL("../platform/server/src/web/examples/nrw-sqlite/Main.java", import.meta.url), "utf8");
  await open(example);
  const books = "Frankenstein (1818)\nThe Last Man (1826)";
  assert.equal(await run(), books);
  const [download, result] = await Promise.all([
    page.waitForEvent("download"), page.evaluate(() => document.querySelector("codebude-ide").exportGame("html")),
  ]);
  assert.ok(result.ok);
  const file = path.join(folder, "books.html");
  await download.saveAs(file);
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(file).href);
  await page.click("#start");
  await page.waitForFunction(() => codebudePlayer.state !== "running");
  assert.equal((await page.locator("#console").textContent()).trim(), books);
  assert.deepEqual(errors, []);
  console.log("ok      SQLite results, rollback, persistence, project assets and offline export");
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
  fs.rmSync(folder, { recursive: true, force: true });
}

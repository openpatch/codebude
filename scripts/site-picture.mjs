// node scripts/site-picture.mjs: takes site/app.png, the picture of the full-page IDE on the website, and draws app/logo.png from logo.svg.
import fs from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "../playground/server.mjs";
const server = await serve(0), browser = await chromium.launch({ args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") });
const p = await browser.newPage({ viewport: { width: 1400, height: 820 }, locale: "en-US" });
await p.goto(`http://127.0.0.1:${server.address().port}/app/#example=game`);
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
await p.evaluate(() => document.querySelector("codebude-ide").showFile("Slime.java"));
await p.click("#palette .fold");
await p.click("#run");
await p.waitForTimeout(3500);
await p.screenshot({ path: "site/app.png" });
const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
await icon.setContent(`<style>body { margin: 0; padding: 14px; background: #fff } svg { display: block }</style>${fs.readFileSync("platform/server/src/web/public/logo.svg", "utf8").replace("<svg", '<svg width="152" height="152"')}`);
await icon.screenshot({ path: "platform/server/src/web/public/logo.png" });
// for the installed app: the block alone on the brand's green, small enough for round masks
for (const size of [192, 512]) {
  await icon.setViewportSize({ width: size, height: size });
  await icon.setContent(`<style>body { margin: 0; height: 100vh; display: grid; place-items: center; background: #007864 }</style>${fs.readFileSync("docs/logo/codebude-plain.svg", "utf8").replace("<svg", `<svg width="${size * 0.66}"`)}`);
  await icon.screenshot({ path: `platform/server/src/web/public/icon-${size}.png` });
}
process.exit();

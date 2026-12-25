// node scripts/site-picture.mjs: takes site/app.png, the picture of the full-page IDE on the website.
import { chromium } from "playwright-core";
import { serve } from "../playground/server.mjs";
const server = await serve(0), browser = await chromium.launch({ args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") });
const p = await browser.newPage({ viewport: { width: 1400, height: 820 }, locale: "en-US" });
await p.goto(`http://127.0.0.1:${server.address().port}/app/#example=game`);
await p.waitForFunction(() => document.querySelector("jaja-ide")?.state.ready);
await p.evaluate(() => document.querySelector("jaja-ide").showFile("Slime.java"));
await p.click("#palette .fold");
await p.click("#run");
await p.waitForTimeout(3500);
await p.screenshot({ path: "site/app.png" });
process.exit();

// Presses real keys and clicks real mouse buttons in the browser, and prints what the Java program got.
import { serve } from "./server.mjs"; import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../../../online-ide/package.json", import.meta.url))("playwright-core");
const s = await serve(0), b = await chromium.launch({ headless: true, args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") });
const p = await b.newPage(); p.on("pageerror", e => console.log("PAGE ERROR", e.stack ?? e.message)); p.on("console", m => m.type() === "error" && console.log("console:", m.text().slice(0, 500)));
await p.goto(`http://127.0.0.1:${s.address().port}/host/live.html`); await p.waitForFunction(() => window.ready, null, { timeout: 8000 });
const box = await p.locator("#stage").boundingBox(), at = (x, y) => [box.x + 240 + x, box.y + 180 - y], w = () => p.waitForTimeout(80);
const step = async (name, f) => { const n = (await p.evaluate(() => log())).length; await f(); await w(); console.log(name.padEnd(26), JSON.stringify((await p.evaluate(() => log())).slice(n).trim().split("\n"))); };
const click = (x, y, o) => p.mouse.click(...at(x, y), { delay: 50, ...o });
await step("click the sprite", () => click(-150, 0));
await step("hold right arrow 500 ms", async () => { await p.keyboard.down("ArrowRight"); await p.waitForTimeout(500); await p.keyboard.up("ArrowRight"); });
await step("sprite is gone from there", () => click(-190, 0));
await step("right click", () => click(200, 60, { button: "right" }));
await step("wheel down", () => p.mouse.wheel(0, 100));
await step("click the button", () => click(0, 120));
await step("click field, type Hi 5", async () => { await click(0, -120); await p.keyboard.type("Hi 5", { delay: 50 }); });
await step("backspace", () => p.keyboard.press("Backspace", { delay: 50 }));
await p.screenshot({ path: "out/live.png" }); await b.close(); s.close();

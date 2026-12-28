// node playground/site-test.mjs [address]: the programs and links on the website (site/dist, or the published one).
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";
const address = process.argv[2] ?? `http://127.0.0.1:${(await serve(0)).address().port}/site/`;
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] }), problems = [];
async function visit(page, f) {
  const p = await browser.newPage({ locale: "en-US", viewport: { width: 1280, height: 860 } });
  p.setDefaultTimeout(50000);
  p.on("pageerror", e => problems.push(`${page}: ${e.message}`));
  p.on("response", r => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  try {
    await p.goto(address + page);
    const localAppLinks = await p.locator('a[href^="app/"], a[href^="/app/"]').count();
    if (localAppLinks) throw new Error(`${localAppLinks} local app links`);
    const open = p.locator(".top .try");
    if (await open.textContent() !== "Open Codebude" || await open.getAttribute("href") !== "https://codebude.openpatch.org/") throw new Error("wrong app link");
    console.log(page || "start", await f(p));
  } catch (e) { problems.push(`${page || "start"}: ${e.message}`); }
}
const ready = p => p.waitForFunction(() => document.querySelector("codebude-ide")?.state?.ready);
await Promise.all([
  visit("", async p => {
    await ready(p);
    if (await p.evaluate(() => scrollY)) throw new Error("the IDE has moved the page");
    await p.click("#run");
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.console.includes("Balance: -30"));
    await p.click("#test");
    const results = await p.waitForFunction(() => {
      const { tests, busy, running } = document.querySelector("codebude-ide").state;
      return !busy && !running && tests;
    }).then(handle => handle.jsonValue());
    if (results.map(t => t.state).sort().join() !== "failed,failed,passed,passed") throw new Error(JSON.stringify(results));
    return "ran, 2 of 4 tests failed as they should";
  }),
  visit("embed.html", async p => {
    const ide = p.locator("codebude-ide[name=house]");
    await ide.scrollIntoViewIfNeeded();
    await ide.locator("#compare .compare-view canvas").waitFor({ timeout: 40000 });
    await ide.evaluate(i => void i.run());
    await p.waitForFunction(() => document.querySelector("codebude-ide[name=house]").state.compare, null, { timeout: 40000 });
    const { score, isSolved } = await ide.evaluate(i => i.state.compare);
    if (isSolved || score < 20) throw new Error("score " + score);
    return `a house that is too small: ${score} %`;
  }),
  visit("examples.html", async p => {
    await ready(p);
    return "ready";
  }),
  visit("jaja.html", async p => {
    await p.click("#go");
    await p.waitForFunction(() => document.getElementById("out").textContent.includes("5 * 5 = 25"));
    return "ran";
  }),
]);
for (const p of problems) console.log("PROBLEM", p);
process.exit(problems.length ? 1 : 0);

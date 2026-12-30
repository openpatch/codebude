// What the tests of the project types share: a page with an IDE that runs these files, and parts that run side by side.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

export async function open(name) {
  const server = await serve(0), shots = process.argv[2] === "-" ? null : process.argv[2], only = process.argv[3], base = `http://127.0.0.1:${server.address().port}/app/`, browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  let failed = 0;
  setTimeout(() => {
    console.log("FAILED  this took too long");
    process.exit(1);
  }, process.env.CI ? 330000 : 110000).unref();
  const check = async (what, job) => {
    const p = await context.newPage(), problems = [], started = Date.now();
    p.setDefaultTimeout(process.env.CI ? 60000 : 20000); // the computers of GitHub are slow
    // not those of the programs in the frame
    p.on("pageerror", e => problems.length < 2 && !/blob:null|about:srcdoc/.test(String(e.stack)) && problems.push(String(e.stack).slice(0, 600)));
    p.on("console", m => { if (process.env.LOUD || m.type() === "warning" && /Codebude/.test(m.text())) console.log("        ", m.text().slice(0, 600)); });
    try {
      await job(p);
      assert.deepEqual(problems, []);
      console.log(`ok      ${what} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    } catch (e) {
      failed++;
      console.log(`FAILED  ${what}\n${String(e.stack).split("\n").slice(0, 12).join("\n")}\n${await p.evaluate(() => JSON.stringify(document.querySelector("codebude-ide")?.state)).catch(() => "")} ${problems.join("\n")}`);
      await p.screenshot({ path: `playground/build-${name}-${failed}.png` }).catch(() => { });
    } finally { await p.close(); }
  };
  const tools = {
    base, context, shots,
    /** An IDE with these files; it runs them unless `run` is false. */
    async start(p, files, { assets = {}, layout = "page", run = true, lang = "en", hidden = [] } = {}) {
      await p.goto(base);
      await p.waitForSelector("html[data-ready]");
      await p.evaluate(async ([files, assets, layout, lang, type, hidden]) => {
        await import("./standalone/codebude-ide.js");
        document.body.innerHTML = "";
        const ide = document.createElement("codebude-ide");
        for (const [k, v] of Object.entries({ libraries: type, layout, lang })) ide.setAttribute(k, v);
        if (layout === "page") ide.style.height = "100vh";
        document.body.append(ide);
        ide.open({ files, hidden, assets: Object.fromEntries(Object.entries(assets).map(([k, v]) => [k, Uint8Array.from(atob(v), c => c.charCodeAt(0))])) });
      }, [files, assets, layout, lang, name, hidden]);
      await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
      if (run) await tools.run(p);
    },
    /** In the compact layout, as in a Hyperbook, what is behind this part of the stage is dark in a dark page and light in a light one. */
    async themed(p, selector) {
      for (const theme of ["dark", "light"]) {
        const light = await p.evaluate(async ([selector, theme]) => {
          const ide = document.querySelector("codebude-ide");
          ide.setAttribute("theme", theme);
          await new Promise(done => setTimeout(done, 300)); // colours may change slowly
          const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), backs = [];
          for (let b = ide.shadowRoot.querySelector(selector); b; b = b.parentElement ?? b.getRootNode().host) backs.unshift(getComputedStyle(b).backgroundColor);
          for (const back of backs) { c.fillStyle = back; c.fillRect(0, 0, 1, 1); }
          return Math.max(...c.getImageData(0, 0, 1, 1).data.slice(0, 3));
        }, [selector, theme]);
        assert.ok(theme === "dark" ? light < 80 : light > 200, `${selector} in ${theme}: ${light}`);
      }
    },
    run: p => p.evaluate(() => void document.querySelector("codebude-ide").run()),
    state: p => p.evaluate(() => document.querySelector("codebude-ide").state),
    async printed(p, text) {
      await p.waitForFunction(t => document.querySelector("codebude-ide").state.console.includes(t), text).catch(async () => assert.fail(`${JSON.stringify(text)} is not in ${JSON.stringify((await tools.state(p)).console.slice(-900))}`));
    },
    ended: (p, status = "Finished") => p.waitForFunction(s => { const t = document.querySelector("codebude-ide").state; return !t.running && !t.busy && t.status === s; }, status).catch(async () => assert.fail(`not ${status}: ${JSON.stringify(await tools.state(p))}`)),
    async line(p, text) {
      await p.fill("#console .asked", text);
      await p.press("#console .asked", "Enter");
    },
    async example(p, id) {
      await p.goto(base + "?" + id + "#example=" + id);
      await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready).catch(async () => assert.fail(`no project at ${p.url()}: ${await p.evaluate(() => document.documentElement.outerHTML.slice(0, 200) + document.body.innerText.slice(0, 300))}`));
    },
    shot: async (p, file) => { if (shots) await p.screenshot({ path: `${shots}/${file}.png` }); },
  };
  return {
    ...tools,
    async all(parts, side = 3) {
      let next = 0;
      await Promise.all(Array.from({ length: side }, async () => { while (next < parts.length) { const [what, job] = parts[next++]; if (!only || what.includes(only)) await check(what, job); } }));
      await browser.close();
      server.close();
      console.log(failed ? `${failed} failed` : "all fine");
      process.exit(failed ? 1 : 0);
    },
  };
}

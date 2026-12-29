// node playground/svg-test.mjs [folder for pictures or -] [part]: the editor for drawings, used with mouse and keys.
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const folder = process.argv[2] && process.argv[2] !== "-" ? process.argv[2] : null, only = process.argv[3];
const server = await serve(0), browser = await chromium.launch(), base = `http://127.0.0.1:${server.address().port}/app/`;
setTimeout(() => { console.log("FAILED  this took too long"); process.exit(1); }, 60000).unref();
let failed = 0;
/** A project with one drawing, open in the editor. */
async function part(name, svg, job) {
  if (only && only !== name) return;
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1300, height: 850 } }), p = await context.newPage(), problems = [];
  p.setDefaultTimeout(6000);
  p.on("pageerror", e => problems.push(e.stack ?? e.message));
  p.on("console", m => m.type() === "error" && problems.push(m.text()));
  p.on("request", r => { if (/^http/.test(r.url()) && !r.url().startsWith(new URL(base).origin)) problems.push("asked " + r.url()); });
  try {
    await p.goto(base);
    await p.evaluate(async svg => {
      await import("./standalone/codebude-ide.js");
      document.body.innerHTML = "";
      const ide = document.createElement("codebude-ide");
      for (const [k, v] of Object.entries({ libraries: "web", layout: "page", lang: "en", style: "height: 100vh" })) ide.setAttribute(k, v);
      document.body.append(ide);
      ide.open({ files: { "index.html": "<img src=a.svg>" }, assets: { "a.svg": new TextEncoder().encode(svg) } });
      ide.showFile("a.svg");
    }, svg);
    await p.locator(".svg-editor").waitFor();
    await p.waitForTimeout(150);
    const t = {
      p, text: () => p.evaluate(() => new TextDecoder().decode(document.querySelector("codebude-ide").assets["a.svg"])),
      /** Values of the shapes, computed by the browser from the file. */
      shapes: () => p.evaluate(() => {
        const host = document.createElement("div");
        host.innerHTML = new TextDecoder().decode(document.querySelector("codebude-ide").assets["a.svg"]);
        document.body.append(host);
        const root = host.firstElementChild, zero = root.getScreenCTM().inverse(), found = [...root.querySelectorAll("path,rect,circle,ellipse,line,polygon,polyline,text")].filter(e => !e.closest("defs")).map(e => {
          const b = e.getBBox(), m = zero.multiply(e.getScreenCTM()), all = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]), [xs, ys] = [0, 1].map(i => all.map(q => q[i])), s = getComputedStyle(e), r = n => Math.round(n * 10) / 10;
          return { name: e.localName, x: r(Math.min(...xs)), y: r(Math.min(...ys)), w: r(Math.max(...xs) - Math.min(...xs)), h: r(Math.max(...ys) - Math.min(...ys)), fill: s.fill, stroke: s.stroke, id: e.id, parent: e.parentNode.localName, d: e.getAttribute("d"), text: e.textContent };
        });
        host.remove();
        return found;
      }),
      at: (x, y) => p.evaluate(([x, y]) => document.querySelector("codebude-ide").tool.view.toWindow(x, y), [x, y]),
      tool: id => p.locator(`.svg-editor [data-tool="${id}"]`).click(), button: label => p.locator(`.svg-editor button[title^="${label}"]`).click(),
      // a selection can change the height of the foot, and with it the place of the drawing
      settled: () => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))))),
      click: async (x, y, options) => {
        await p.mouse.click(...await t.at(x, y), options);
        await t.settled();
      },
      twice: async (x, y) => p.mouse.dblclick(...await t.at(x, y)),
      drag: async (from, to, key = null) => {
        await p.mouse.move(...await t.at(...from));
        await p.mouse.down();
        if (key) await p.keyboard.down(key);
        for (const k of [0.3, 0.7, 1]) await p.mouse.move(...await t.at(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k));
        await p.mouse.up();
        if (key) await p.keyboard.up(key);
        await t.settled();
      },
      look: file => folder && p.screenshot({ path: path.join(folder, file + ".png") }),
    };
    await job(t);
    assert.deepEqual(problems, []);
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log(`FAILED  ${name}: ${String(e.stack ?? e).split("\n").slice(0, 14).join("\n")}\n${problems.join("\n")}`);
    if (folder) await p.screenshot({ path: path.join(folder, `failed-svg-${name}.png`) });
  }
  await context.close();
}
const near = (a, b, by = 1.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`), file = (inside, more = 'width="200" height="100" viewBox="0 0 200 100"') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${more}>${inside}</svg>`;

await Promise.all([
  part("draw", file(""), async t => {
    const before = await t.text();
    await t.tool("rectangle");
    await t.drag([20, 20], [80, 60]);
    let [r] = await t.shapes();
    near(r.x, 20), near(r.y, 20), near(r.w, 60), near(r.h, 40);
    await t.tool("ellipse");
    await t.drag([100, 20], [130, 40], "Shift");
    r = (await t.shapes())[1];
    near(r.w, 30), near(r.h, 30);
    await t.tool("line");
    await t.drag([10, 80], [60, 90]);
    await t.tool("polygon");
    for (const c of [[140, 60], [180, 60], [160, 90]]) await t.click(...c);
    await t.p.keyboard.press("Enter");
    await t.tool("pencil");
    await t.drag([90, 70], [120, 90]);
    assert.deepEqual((await t.shapes()).map(s => s.name), ["rect", "ellipse", "line", "polygon", "path"]);
    await t.tool("text");
    await t.click(90, 60);
    await t.p.locator(".svg-editor dialog input").first().fill("Hi <b>");
    await t.p.keyboard.press("Enter");
    await t.p.waitForFunction(() => new TextDecoder().decode(document.querySelector("codebude-ide").assets["a.svg"]).includes("Hi &lt;b&gt;"));
    await t.look("svg-draw");
    // a click alone draws nothing
    await t.tool("rectangle");
    const now = await t.text();
    await t.click(5, 5);
    assert.equal(await t.text(), now);
    for (let i = 0; i < 6; i++) await t.p.keyboard.press("Control+z");
    assert.equal((await t.text()).trim(), before.replace("></svg>", "/>"));
    for (let i = 0; i < 6; i++) await t.p.keyboard.press("Control+y");
    assert.equal(await t.text(), now);
  }),

  // inside of a group that is mirrored, as many programs write it
  part("change", file('<g transform="translate(200 0) scale(-1 1)" stroke="#000"><rect id="a" x="20" y="20" width="40" height="40" fill="#f00"/><circle id="b" cx="120" cy="40" r="20" fill="#00f"/></g>'), async t => {
    const get = async id => (await t.shapes()).find(s => s.id === id);
    // pressed and dragged at once, by a slow hand: the drawing stays where it is, although the foot gets lower
    const [x, y] = await t.at(160, 40), zoom = await t.p.evaluate(() => document.querySelector("codebude-ide").tool.view.zoom);
    await t.p.mouse.move(x, y);
    await t.p.mouse.down();
    await t.p.waitForTimeout(200);
    await t.p.mouse.move(x, y + 5 * zoom);
    await t.p.mouse.move(x, y + 10 * zoom);
    await t.p.mouse.up();
    near((await get("a")).y, 30, 0.5);
    await t.p.keyboard.press("Control+z");
    await t.p.keyboard.press("Escape");
    await t.settled();
    await t.click(160, 40);
    await t.drag([160, 40], [150, 50]);
    let a = await get("a");
    near(a.x, 130), near(a.y, 30), near(a.w, 40);
    // larger by its corner: the opposite one stays
    await t.drag([170, 70], [190, 90]);
    a = await get("a");
    near(a.x, 130), near(a.y, 30), near(a.w, 60), near(a.h, 60);
    await t.p.keyboard.press("ArrowLeft");
    near((await get("a")).x, 129, 0.5);
    await t.p.keyboard.press("Control+z");
    // its colour, and only its own
    const fill = t.p.locator('.svg-editor input[type="color"]').first();
    assert.equal(await fill.inputValue(), "#ff0000");
    await fill.fill("#00ff00");
    await fill.dispatchEvent("change");
    assert.equal((await get("a")).fill, "rgb(0, 255, 0)");
    assert.equal((await get("b")).fill, "rgb(0, 0, 255)");
    // turned by the handle at the top
    const top = await t.p.evaluate(() => { const v = document.querySelector("codebude-ide").tool.view; return 26 / v.zoom; });
    await t.drag([160, 30 - top], [220, 60], "Shift");
    near((await get("a")).w, 60);
    await t.look("svg-change");
    // both together
    await t.p.keyboard.press("Control+a");
    await t.p.keyboard.press("Control+g");
    assert.equal((await t.text()).match(/<g/g).length, 2);
    await t.button("Undo the group");
    assert.equal((await t.text()).match(/<g/g).length, 1);
    const all = await t.shapes();
    await t.p.keyboard.press("Control+d");
    assert.equal((await t.shapes()).length, 4);
    near((await t.shapes())[2].x, all[0].x + 10);
    await t.p.keyboard.press("Delete");
    assert.equal((await t.shapes()).length, 2);
    // the order
    await t.click(80, 40);
    await t.button("To the back");
    assert.deepEqual((await t.shapes()).map(s => s.id), ["b", "a"]);
    await t.button("One step up");
    assert.deepEqual((await t.shapes()).map(s => s.id), ["a", "b"]);
  }),

  part("groups", file('<g id="g" transform="translate(10 10) rotate(10)" fill="#f00" opacity=".5"><rect id="a" width="40" height="40"/><rect id="b" x="60" width="40" height="40" style="fill:#00f"/></g><rect id="c" x="150" y="50" width="30" height="30"/>'), async t => {
    const before = await t.shapes();
    await t.click(25, 30);
    await t.button("Undo the group");
    const after = await t.shapes();
    assert.deepEqual(after.map(({ parent, ...s }) => s), before.map(({ parent, ...s }) => s));
    assert.ok(after.every(s => s.parent === "svg"));
    assert.equal((await t.text()).match(/opacity="0.5"/g).length, 2);
    await t.p.keyboard.press("Control+z");
    // a double click goes into it
    await t.twice(25, 30);
    await t.p.keyboard.press("Delete");
    assert.deepEqual((await t.shapes()).map(s => s.id), ["b", "c"]);
  }),

  part("points", file('<circle id="a" cx="50" cy="50" r="30" fill="#f00" class="x"/><path d="M100 20L160 20L160 80Z" fill="#0f0"/>'), async t => {
    await t.tool("points");
    await t.click(50, 50);
    await t.click(50, 20);
    await t.drag([50, 20], [50, 5]);
    const [a] = await t.shapes();
    assert.equal(a.name, "path");
    assert.equal(a.id, "a");
    near(a.y, 5), near(a.y + a.h, 80), near(a.x, 20);
    await t.look("svg-points");
    // a point more on a side, moved, and away again
    await t.click(140, 30);
    await t.twice(130, 20);
    const nodes = (await t.shapes())[1].d;
    assert.match(nodes, /^M100 20L1[23]\d(\.\d+)? 20L160 20L160 80Z$/);
    await t.drag([130, 20], [130, 5]);
    near((await t.shapes())[1].y, 5);
    await t.p.keyboard.press("Delete");
    assert.equal((await t.shapes())[1].d, "M100 20L160 20L160 80Z");
    // round and pointed
    await t.twice(160, 20);
    assert.match((await t.shapes())[1].d, /C/);
  }),

  part("text", file('<text id="a" x="20" y="40" font-size="20" fill="#000"><tspan x="20" dy="0">one</tspan><tspan x="20" dy="24">two</tspan></text>'), async t => {
    await t.twice(30, 35);
    const fields = t.p.locator(".svg-editor dialog input");
    assert.equal(await fields.count(), 3);
    await fields.nth(1).fill("three");
    await t.p.keyboard.press("Enter");
    await t.p.waitForFunction(() => new TextDecoder().decode(document.querySelector("codebude-ide").assets["a.svg"]).includes("three"));
    assert.match(await t.text(), /<tspan x="20" dy="0">one<\/tspan><tspan x="20" dy="24">three<\/tspan>/);
  }),

  part("page", file('<rect id="a" x="20" y="10" width="40" height="30" stroke="#000" stroke-width="4"/>', 'width="400" height="200" viewBox="0 0 200 100"'), async t => {
    await t.p.locator(".svg-editor .menu-button").click();
    await t.p.locator("[role=menuitem]", { hasText: "Fit the page" }).click();
    assert.match(await t.text(), /width="88" height="68" viewBox="18 8 44 34"/);
    await t.p.locator(".svg-editor .menu-button").click();
    await t.p.locator("[role=menuitem]", { hasText: "Change the size" }).click();
    for (const [i, v] of [176, 136].entries()) await t.p.locator(".svg-editor dialog input").nth(i).fill(String(v));
    await t.p.keyboard.press("Enter");
    await t.p.waitForFunction(() => new TextDecoder().decode(document.querySelector("codebude-ide").assets["a.svg"]).includes('width="176"'));
    const [a] = await t.shapes();
    near(a.w, 80, 0.2);
    // as pixels
    await t.p.locator(".svg-editor .menu-button").click();
    await t.p.locator("[role=menuitem]", { hasText: "pixels" }).click();
    await t.p.locator(".picture-editor").waitFor();
  }),

  // what a stranger's file may not do; nothing of it runs, and nothing asks another server
  part("strangers", file(`<script>window.bad = 1</script><style>@import "https://example.invalid/a.css"; .x { fill: url( "#g" ); stroke: url(https://example.invalid/s) } * { cursor: pointer }</style><defs><linearGradient id="g"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs>
    <foreignObject width="50" height="50"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="window.bad = 2"/></body></foreignObject><image href="https://example.invalid/a.png" width="20" height="20"/><image xlink:href="data:image/png;base64,AA" x="1"/>
    <a xlink:href="javascript:window.bad=3"><rect class="x" x="20" y="20" width="60" height="60" onclick="window.bad = 4"/></a><circle cx="150" cy="50" r="20"><set attributeName="onmouseover" to="window.bad=5"/><set attributeName="xlink:href" to="javascript:window.bad=6"/></circle>`, 'onload="window.bad = 7" width="200" height="100"'), async t => {
    assert.match(await t.p.locator(".svg-editor .tool-status").textContent(), /left out/);
    await t.p.waitForTimeout(300);
    assert.equal(await t.p.evaluate(() => window.bad), undefined);
    // looking at it changes nothing
    assert.match(await t.text(), /<script>/);
    await t.click(150, 50);
    await t.p.keyboard.press("ArrowRight");
    const text = await t.text();
    assert.doesNotMatch(text, /script|example\.invalid|foreignObject|\bon\w+=|bad/);
    assert.match(text, /url\( "#g" \)/);
    assert.match(text, /data:image\/png/);
    // the style of the file stays inside of it
    assert.notEqual(await t.p.evaluate(() => getComputedStyle(document.querySelector("codebude-ide").shadowRoot.querySelector(".svg-editor .tool-status")).cursor), "pointer");
  }),
]);
await browser.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

// node playground/web-test.mjs [folder for pictures]: web projects (HTML, CSS, JavaScript): the page, its console, links, storage, mistakes, and that it is shut in.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), shots = process.argv[2] === "-" ? null : process.argv[2], base = `http://127.0.0.1:${server.address().port}/app/`, browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 900 }, acceptDownloads: true });
let failed = 0;
const check = async (what, job) => {
  const p = await context.newPage(), problems = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", e => { if (e.stack && !/blob:null|about:srcdoc/.test(String(e.stack)) && !/^[\w:]*Error: page/.test(String(e))) problems.push(String(e.stack)); });
  try {
    await job(p);
    assert.deepEqual(problems, []);
    console.log("ok      " + what);
  } catch (e) {
    failed++;
    console.log(`FAILED  ${what}\n${String(e.stack).split("\n").slice(0, 9).join("\n")}\n${await p.evaluate(() => JSON.stringify(document.querySelector("codebude-ide")?.state)).catch(() => "")} ${problems.join("\n")}`);
    await p.screenshot({ path: `playground/build-web-${failed}.png` }).catch(() => { });
  } finally { await p.close(); }
};
const html = (body, head = "") => `<!doctype html>\n<html>\n<head>${head}</head>\n<body>\n${body}\n</body>\n</html>\n`;
/** An IDE with these files, running. */
const start = async (p, files, assets = {}, layout = "") => {
  await p.goto(base);
  await p.waitForSelector("html[data-ready]");
  await p.evaluate(async ([files, assets, layout]) => {
    await import("./standalone/codebude-ide.js");
    document.body.innerHTML = "";
    const ide = document.createElement("codebude-ide");
    ide.setAttribute("libraries", "web");
    if (layout) ide.setAttribute("layout", layout);
    document.body.append(ide);
    ide.open({ files, assets: Object.fromEntries(Object.entries(assets).map(([k, v]) => [k, Uint8Array.from(atob(v), c => c.charCodeAt(0))])) });
  }, [files, assets, layout]);
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
  await p.evaluate(() => document.querySelector("codebude-ide").run());
  return p.frameLocator(".web iframe:not(.coming)");
};
const state = p => p.evaluate(() => document.querySelector("codebude-ide").state);
const printed = async (p, text) => {
  await p.waitForFunction(t => document.querySelector("codebude-ide").state.console.includes(t), text).catch(async () => assert.fail(`"${text}" is not in ${JSON.stringify((await state(p)).console)}`));
};
const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAUCAIAAAA7jDsBAAAAGklEQVR42mP8z8Dwn4EIwESMolGFQ1ghAAAdGgEDaMqxRQAAAABJRU5ErkJggg==";

const parts = [
  ["the type comes first; a new website runs and follows what is typed", async p => {
    await p.goto(base);
    await p.waitForSelector("html[data-ready]");
    await p.click(".tiles [data-type=web]");
    await p.locator("#kinds label:has-text('Empty website')").waitFor();
    await p.click("#cancel");
    await p.evaluate(() => { location.hash = "example=web-empty"; });
    await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
    await p.click('[data-menu=file]');
    await p.click('.menu button:has-text("New project")');
    assert.equal(await p.isVisible("#name"), false);
    assert.equal(await p.isDisabled(".choices #ok[value=ok]"), true);
    if (shots) await p.screenshot({ path: `${shots}/web-type.png` });
    await p.click("#types label:has-text('Website')");
    assert.deepEqual(await p.locator("#kinds label").evaluateAll(l => l.map(n => n.childNodes[1].textContent)), ["Empty website", "Website with several pages", "To-do list", "Catch the stars"]);
    await p.click("#types label:has-text('Java')");
    assert.equal(await p.locator("#kinds label").count(), 7);
    await p.click("#types label:has-text('Website')");
    if (shots) await p.screenshot({ path: `${shots}/web-new.png` });
    await p.fill("#name", "My site");
    await Promise.all([p.waitForNavigation(), p.click(".choices #ok[value=ok]")]);
    await p.waitForSelector("codebude-ide");
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
    assert.deepEqual(await p.evaluate(() => document.querySelector("codebude-ide").views), ["stage"]);
    for (const [menu, there, not] of [["file", "Export project as ZIP", "Libraries"], ["editMenu", "New file", "New unit test"], ["run", "Run", "Step over"]]) {
      await p.click(`[data-menu=${menu}]`);
      const text = await p.locator(`[data-menu=${menu}] + [role=menu]`).innerText();
      assert.ok(text.includes(there) && !text.includes(not), text);
      await p.keyboard.press("Escape");
    }
    await p.keyboard.press("F5");
    const f = p.frameLocator(".web iframe:not(.coming)");
    await f.locator("h1:has-text('Hello!')").waitFor();
    await printed(p, "The page is ready.");
    await p.click(".cm-content");
    await p.keyboard.press("Control+End");
    await p.keyboard.type("<p id='late'>typed</p>");
    await f.locator("#late").waitFor();
    // the editor keeps the keyboard
    await p.keyboard.type("!");
    assert.match((await p.evaluate(() => Object.values(document.querySelector("codebude-ide").files)[0])), /typed[^]*!/);
    await p.reload();
    await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
    assert.equal(await p.getAttribute("codebude-ide", "libraries"), "web");
    await p.goto(base);
    await p.locator(".yours a:has-text('My site')").waitFor();
  }],
  ["all examples run without a mistake", async p => {
    for (const [id, look] of [["web-empty", "h1"], ["web-pages", "nav"], ["web-list", "li"], ["web-canvas", "canvas"]]) {
      await p.goto(base + "?" + id + "#example=" + id);
      await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
      await p.evaluate(() => document.querySelector("codebude-ide").run());
      const f = p.frameLocator(".web iframe:not(.coming)");
      await f.locator(look).first().waitFor();
      await p.waitForTimeout(300);
      const { errors, console: text } = await state(p);
      assert.deepEqual([errors, text.replace("script.js:1 The page is ready.\n", "")], [0, ""], id);
      if (shots) await p.screenshot({ path: `${shots}/${id}.png` });
      if (id === "web-pages") {
        await f.locator("a:has-text('Facts')").first().click();
        await f.locator("table").waitFor();
        await f.locator("a:has-text('Contact')").click();
        await f.locator("[name=place]").fill("the garden");
        await f.locator("button").click();
        await f.locator("h1:has-text('Thank you')").waitFor();
      }
      if (id === "web-list") {
        await f.locator("#text").fill("Water the plants");
        await f.locator("button").click();
        await f.locator("li:has-text('Water')").click();
        // still there after the next run
        await p.waitForTimeout(200);
        await p.evaluate(() => document.querySelector("codebude-ide").run());
        await f.locator("li.done:has-text('Water')").waitFor();
      }
      if (id === "web-canvas") {
        const picture = await p.evaluate(() => document.querySelector("codebude-ide").picture());
        assert.match(picture, /^data:image\/jpeg/);
        assert.ok(picture.length > 3000, "empty picture");
      }
    }
  }],
  ["files: pictures, styles, modules, fetch, from HTML and from scripts", async p => {
    const f = await start(p, {
      "index.html": html(`<img id="a" src="img/dot.png"><img id="b"><div id="c"></div><div id="e" style="background: url('img/dot.png')"></div><div id="d" class="box"></div>`, `<link rel="stylesheet" href="css/main.css"><script type="module" src="js/main.js"></script>`),
      "css/main.css": `@import "more.css";\n.box { width: 10px; height: 10px; background: url(../img/dot.png) }`, "css/more.css": "body { color: rgb(1, 2, 3) }",
      "js/main.js": `import { two, count } from "./lib/two.js";
const late = await import("./late.js");
const b = document.getElementById("b");
b.src = "img/dot.png";
b.onload = () => console.log("loaded", b.naturalWidth, b.src.endsWith("img/dot.png"), b.getAttribute("src"));
document.getElementById("c").innerHTML = '<img class="x" src="img/dot.png">';
document.querySelector(".x").onload = e => console.log("inner", e.target.naturalWidth);
document.getElementById("d").style.backgroundImage = "url(img/dot.png)";
const data = await (await fetch("data.json")).json();
const none = await fetch("none.json");
console.log("sum", two() + late.three + data.four, count, none.status);
const im = new Image(); im.src = "img/dot.png"; await im.decode();
console.log("drawn", im.width, im.height);`,
      "js/lib/two.js": `import * as main from "../late.js"; export const two = () => main.three - 1; export let count = 1;`, "js/late.js": "export const three = 3;", "data.json": '{"four": 4}',
    }, { "img/dot.png": DOT });
    for (const t of ["loaded 10 true img/dot.png", "inner 10", "sum 9 1 404", "drawn 10 20", "none.json"]) await printed(p, t);
    assert.equal(await f.locator("#a").evaluate(i => i.naturalHeight), 20);
    assert.equal(await f.locator("body").evaluate(b => getComputedStyle(b).color), "rgb(1, 2, 3)");
    for (const id of ["#d", "#e"]) assert.match(await f.locator(id).evaluate(d => getComputedStyle(d).backgroundImage), /blob:/);
  }],
  ["errors name file and line, also in a page; words for beginners", async p => {
    await start(p, { "index.html": html(`<p>x</p>\n<script>\nlet a = 1;\nnothing();\n</script>`, `<script src="script.js"></script><script src="broken.js"></script>`), "script.js": `\n\ndocument.querySelector("#no").textContent = "x";`, "broken.js": `const a = 1;\nlet b = = 2;` });
    for (const t of ["script.js:3 ", "Something was not found", "broken.js:2 ", "index.html:8 ", "nothing is not defined", "Nothing has the name nothing."]) await printed(p, t);
    await p.click("#console .place:has-text('script.js:3')");
    assert.deepEqual(await p.evaluate(() => { const { file, line } = document.querySelector("codebude-ide").cursor; return [file, line]; }), ["script.js", 3]);
  }],
  ["loops without an end are stopped, others are not", async p => {
    const f = await start(p, { "index.html": html(`<p id="p">before</p>`, `<script src="a.js" defer></script><script src="b.js" defer></script>`), "a.js": `let n = 0; for (let i = 0; i < 300000; i++) n += i % 7; do n++; while (n < 0); for (const x of [1, 2]) n += x\nif (n) while (n % 2) n--; else n = 0;\nconsole.log("n", n);\nwhile (true) { }`, "b.js": `document.querySelector("#p").textContent = "after";` });
    await printed(p, "n 900000");
    await printed(p, "a.js:4 ");
    await printed(p, "does not end");
    await f.locator("#p:has-text('after')").waitFor();
  }],
  ["console: values that open, tables, groups, places, and typing JavaScript", async p => {
    const f = await start(p, {
      "index.html": html(`<b id="x" class="y"><i>z</i></b><script src="x.js"></script>`),
      "x.js": `const team = [{ name: "Ada", age: 36 }];\nclass Dog { constructor() { this.legs = 4; } bark() {} }\nlet rex = new Dog();\nfunction tell() {\n  console.log("dog", rex);\n}\ntell();\nfor (let i = 0; i < 5; i++) console.log("again");\nconsole.warn("%cred%c and %s is %d", "color: red; position: fixed", "", "Ada", 36.5);\nconsole.group("outer"); console.log("inner"); console.groupCollapsed("folded"); console.log("deep"); console.groupEnd(); console.groupEnd(); console.log("after");\n`,
    });
    const row = (text, kind = "") => p.locator(`.live-console .row${kind}`, { hasText: text }).last(), prompt = p.locator(".prompt .cm-content");
    const type = async text => {
      await prompt.click();
      await prompt.pressSequentially(text);
      await p.keyboard.press("Escape");
      await p.keyboard.press("Enter");
    };
    // where it was printed, and a click leads there
    assert.equal(await row("dog").locator(".place").textContent(), "x.js:5");
    await row("dog").locator(".place").click();
    assert.deepEqual(await p.evaluate(() => { const { file, line } = document.querySelector("codebude-ide").cursor; return [file, line]; }), ["x.js", 5]);
    assert.equal(await row("again").count(), 1);
    assert.equal(await row("again").getAttribute("data-times"), "5");
    assert.match(await row("red").textContent(), /red and Ada is 36\n$/);
    assert.deepEqual(await row("red").locator(".text").first().evaluate(n => [n.style.color, n.style.position]), ["red", ""]);
    // values open, step by step
    await row("dog").locator(".arrow").click();
    assert.equal(await row("dog").locator(".entry").textContent(), "legs: 4");
    // groups
    assert.equal(await row("inner").isVisible(), true);
    assert.equal(await row("deep").isVisible(), false);
    await row("folded", ".group").click();
    assert.equal(await row("deep").isVisible(), true);
    assert.equal(await row("after").evaluate(n => n.parentNode.className), "rows");
    if (shots) await p.locator("codebude-ide").screenshot({ path: `${shots}/web-console.png` });
    // typing
    await type("1 + 1");
    await printed(p, "1 + 1\n2\n");
    await type("const a = { list: [1, 'x'], deep: new Map([[1, { b: null }]]) }");
    await type("a.self = a; a");
    await printed(p, `{list: [1, "x"], deep: Map {1 => {b: null}}, self: …}`);
    await type("{ n: 5 }");
    await printed(p, "{n: 5}");
    await type("document.querySelector('#x')");
    await row(`<b id="x" class="y">`).locator(".arrow").click();
    assert.equal(await row(`<b id="x" class="y">`).locator(".entry .value").first().textContent(), "<i>");
    await type("const later = await Promise.resolve(41)");
    await type("later + 1");
    await printed(p, "later + 1\n42\n");
    await type("await Promise.reject(new TypeError('no'))");
    await printed(p, "TypeError: no");
    await type("console.table([{ n: 'Ada', age: 36 }, { n: 'Bo', age: 7 }])");
    await p.locator(".live-console table").waitFor();
    assert.deepEqual(await p.locator(".live-console tr").evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.textContent.trim()))), [["", "n", "age"], ["0", "Ada", "36"], ["1", "Bo", "7"]]);
    await type("nope");
    await printed(p, "Nothing has the name nope");
    // an endless loop does not stop the browser
    await type("while (true) ;");
    await printed(p, "does not end");
    // completion: names of the page, and what a value has; arrows bring back what was typed
    await prompt.click();
    await prompt.pressSequentially("re");
    const options = p.locator(".cm-tooltip-autocomplete li");
    await options.first().waitFor();
    assert.equal(await options.first().textContent(), "rex");
    await p.waitForTimeout(150);
    await p.keyboard.press("Tab");
    await prompt.pressSequentially(".");
    await options.filter({ hasText: "bark" }).waitFor();
    assert.equal(await options.first().textContent(), "legs");
    await p.waitForTimeout(150);
    await p.keyboard.press("Enter");
    assert.equal(await prompt.textContent(), "rex.legs");
    await p.keyboard.press("Enter");
    await printed(p, "rex.legs\n4\n");
    await p.keyboard.press("ArrowUp");
    assert.equal(await prompt.textContent(), "rex.legs");
    await p.keyboard.press("ArrowUp");
    assert.equal(await prompt.textContent(), "while (true) ;");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("ArrowDown");
    // an open bracket goes on in the next line
    await prompt.pressSequentially("if (rex) {");
    await p.keyboard.press("Enter");
    assert.equal(await p.locator(".prompt .cm-line").count() > 1, true);
    await prompt.pressSequentially("'yes'");
    await p.keyboard.press("Control+Enter");
    await p.waitForFunction(() => { const text = document.querySelector("codebude-ide").state.console; return text.includes("after") && !text.includes("rex.legs"); });
    await p.click(".prompt .icon-button");
    assert.equal((await state(p)).console, "");
    await type("console.log('after')");
    await printed(p, "after\n");
    await type("console.clear()");
    await p.waitForFunction(() => !document.querySelector("codebude-ide").state.console.includes("after"));
    await type("for (let i = 0; i < 1e5; i++) console.log(i)");
    await printed(p, "more output left out");
    await p.evaluate(() => document.querySelector("codebude-ide").stop());
    assert.equal(await p.locator(".prompt").count(), 0);
    await printed(p, "more output left out");
  }],
  ["pages: links, location, places in a page, forms, storage", async p => {
    const f = await start(p, {
      "index.html": html(`<a href="sub/two.html?x=1#end">two</a><a id="out" href="https://example.org/">out</a><script>document.cookie = "c=1; path=/"; sessionStorage.s = "S"; localStorage.setItem("n", 5);</script>`),
      "sub/two.html": html(`<h1>two</h1><div style="height: 3000px"></div><p id="end">end</p><script>const q = new URLSearchParams(location.search); console.log("q", q.get("x"), location.hash, location.pathname, document.cookie, sessionStorage.s, localStorage.n, localStorage.length, Object.keys(localStorage)); function home() { window.location.href = "../index.html"; }</script><button onclick="home()">home</button><a href="#end" id="j">j</a>`),
    });
    await f.locator("a").first().click();
    await printed(p, `q 1 #end /sub/two.html c=1 S 5 1 ["n"]`);
    await p.waitForTimeout(200);
    assert.ok(await f.locator("body").evaluate(() => scrollY > 1000));
    await f.locator("button").click();
    await f.locator("#out").waitFor();
    await context.route("https://example.org/", r => r.fulfill({ contentType: "text/html", body: "outside" }));
    const [other] = await Promise.all([context.waitForEvent("page"), f.locator("#out").click()]);
    await other.waitForURL("https://example.org/");
    assert.equal(await other.evaluate(() => window.opener), null);
    await other.close();
    assert.equal(p.url(), base);
  }],
  ["the browser window: title, address, back and forward, list of pages, history in scripts", async p => {
    const f = await start(p, {
      "index.html": html(`<h1>home</h1><a href="sub/two.html?x=1">two</a><a href="#low">low</a><div style="height: 3000px"></div><p id="low">low</p>`, "<title>My home</title>"),
      "sub/two.html": html(`<h1>two</h1><a href="gone.html">gone</a><button onclick="history.back()">back</button><script>document.title = "Page two"; console.log("length", history.length);</script>`),
      "app.html": html(`<h1>app</h1><button onclick="history.pushState({ n: 7 }, '', '?view=7')">push</button><script>addEventListener("popstate", e => console.log("pop", JSON.stringify(e.state), location.search + "!"));</script>`, "<title>App</title>"),
    });
    const at = (address, title) => p.waitForFunction(([a, t]) => {
      const box = document.querySelector("codebude-ide").shadowRoot.querySelector(".web");
      return box?.querySelector("input").value === a && box.querySelector(".browser-tab").textContent === t;
    }, [address, title]).catch(async () => assert.fail(`not at ${address} (${title}) but ${await p.locator(".address input").inputValue()} (${await p.locator(".browser-tab").textContent()})`));
    const go = name => p.click(`[data-go=${name}]`), can = async () => [await p.isEnabled("[data-go=back]"), await p.isEnabled("[data-go=forward]")];
    const heading = text => f.locator("h1", { hasText: text }).waitFor();
    const type = async text => { await p.fill(".address input", text); await p.press(".address input", "Enter"); };
    const steps = await p.evaluate(() => history.length);
    await at("localhost/index.html", "My home");
    assert.deepEqual(await can(), [false, false]);
    await f.locator("a", { hasText: "two" }).click();
    await at("localhost/sub/two.html?x=1", "Page two");
    await printed(p, "length 2");
    await go("back");
    await at("localhost/index.html", "My home");
    assert.deepEqual(await can(), [false, true]);
    await go("forward");
    await at("localhost/sub/two.html?x=1", "Page two");
    await f.locator("button").click();
    await at("localhost/index.html", "My home");
    if (shots) await p.locator("codebude-ide").screenshot({ path: `${shots}/web-window.png` });
    // places in a page are steps, too, and take away what was ahead
    await f.locator("a", { hasText: "low" }).click();
    await at("localhost/index.html#low", "My home");
    assert.deepEqual(await can(), [true, false]);
    assert.ok(await f.locator("body").evaluate(() => scrollY > 1000));
    await go("back");
    await at("localhost/index.html", "My home");
    await f.locator("body").evaluate(() => new Promise(done => { const look = () => scrollY === 0 ? done() : setTimeout(look, 20); look(); }));
    // the list, typed addresses and pages that are not there
    assert.deepEqual(await p.locator(".pages option").allTextContents(), ["index.html", "app.html", "sub/two.html"]);
    await p.selectOption(".pages select", "app.html");
    await at("localhost/app.html", "App");
    await f.locator("button").click();
    await at("localhost/app.html?view=7", "App");
    await go("back");
    await at("localhost/app.html", "App");
    await go("forward");
    await printed(p, "pop null !");
    await printed(p, 'pop {"n":7} ?view=7!');
    await type("sub/two.html");
    await at("localhost/sub/two.html", "Page two");
    await f.locator("a").click();
    await at("localhost/sub/gone.html", "Page not found");
    await printed(p, "There is no file sub/gone.html");
    await type("/<b>x");
    await heading("Page not found");
    assert.equal(await f.locator("p b").textContent(), "<b>x");
    await type("localhost");
    await at("localhost/index.html", "My home");
    // typing goes on with the page that is shown, and its past
    for (let i = 0; i < 3; i++) await go("back");
    await at("localhost/sub/two.html", "Page two");
    await p.evaluate(() => { const ide = document.querySelector("codebude-ide"); ide.setFile("sub/two.html", ide.files["sub/two.html"].replace("<h1>two", "<h1>changed")); });
    await heading("changed");
    assert.deepEqual(await can(), [true, true]);
    await go("reload");
    await heading("changed");
    await context.route("https://example.org/", r => r.fulfill({ contentType: "text/html", body: "outside" }));
    const [other] = await Promise.all([context.waitForEvent("page"), type("https://example.org/")]);
    await other.close();
    // nothing of this moved the app itself
    assert.equal(await p.evaluate(() => history.length), steps);
  }],
  ["the page fills its place, and the whole screen", async p => {
    for (const layout of ["page", ""]) {
      const f = await start(p, { "index.html": html("<h1>one</h1>") }, {}, layout);
      await f.locator("h1").waitFor();
      const sizes = () => p.evaluate(() => {
        const root = document.querySelector("codebude-ide").shadowRoot, size = s => { const { x, y, width, height } = root.querySelector(s).getBoundingClientRect(); return [x, y, width, height].map(Math.round); };
        return { stage: size("#stage"), web: size(".web"), view: size(".web .view"), window: [0, 0, innerWidth, innerHeight], isFull: root.fullscreenElement?.id === "stage" };
      });
      const small = await sizes();
      assert.deepEqual(small.web.slice(0, 3), small.stage.slice(0, 3));
      if (layout) assert.deepEqual(small.web, small.stage);
      if (layout) assert.equal(await p.locator("#visual > .bar").isVisible(), false);
      await p.click(layout ? "[data-go=full]" : "#stage-full");
      await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.fullscreenElement);
      await p.waitForTimeout(200);
      assert.equal(await p.locator("#stage [data-go=full]").isVisible(), false);
      const full = await sizes();
      assert.deepEqual(full.web, full.window);
      assert.ok(full.view[3] > full.window[3] - 100);
      await p.click("#stage .leave");
      await p.waitForFunction(() => !document.querySelector("codebude-ide").shadowRoot.fullscreenElement);
      await p.waitForTimeout(200);
      assert.deepEqual(await sizes(), small);
    }
  }],
  ["mistakes in HTML and CSS are explained, with a correction", async p => {
    await start(p, { "index.html": html(`<div><p>a</p>\n</section>\n<img src="Bee.png">\n<img src="gone.png">\n<ul><li>one<li>two</ul>`), "style.css": "p {\n  color red;\n}\nb { color: blue }" }, { "bee.png": DOT });
    await p.evaluate(() => document.querySelector("codebude-ide").stop());
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors >= 5);
    const { errors } = await state(p);
    assert.equal(errors, 5);
    await p.evaluate(() => document.querySelector("codebude-ide").setAttribute("lang", "de"));
  }],
  ["shut in: no way to the app, its storage or its address", async p => {
    await start(p, { "index.html": html(`<script>
const tries = { parent: () => parent.document.body, top: () => { top.location.href = "about:blank#gone"; }, storage: () => Object.getPrototypeOf(window).localStorage ?? parent.localStorage, frame: () => frameElement.ownerDocument, cookie: () => Object.getOwnPropertyDescriptor(Document.prototype, "cookie").get.call(document) };
for (const k in tries) { let r; try { r = tries[k](); } catch (e) { r = "no: " + e.name; } console.log(k, String(r)); }
addEventListener("message", e => console.log("LEAK", e.data));
</script>`) });
    await p.waitForTimeout(400);
    const { console: text } = await state(p);
    for (const k of ["parent", "top", "cookie"]) assert.match(text, new RegExp(`${k} no: \\w*Error`), text);
    assert.match(text, /frame no: TypeError/);
    assert.doesNotMatch(text, /LEAK|\[object Storage/);
    assert.equal(p.url(), base);
  }],
  ["export and import as ZIP", async p => {
    await p.goto(base + "#example=web-pages");
    await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
    const [file] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => document.querySelector("codebude-ide").command("export"))]), at = await file.path();
    await p.goto(base);
    await p.waitForSelector("html[data-ready]");
    await p.setInputFiles("#zip", { name: "site.zip", mimeType: "application/zip", buffer: (await import("node:fs")).readFileSync(at) });
    await p.waitForFunction(() => document.querySelector("codebude-ide")?.getAttribute("name") === "site" && document.querySelector("codebude-ide").state.ready);
    assert.deepEqual(await p.evaluate(() => { const i = document.querySelector("codebude-ide"); return [i.getAttribute("libraries"), Object.keys({ ...i.files, ...i.assets }).sort()]; }), ["web", ["contact.html", "facts.html", "index.html", "pictures/hedgehog.svg", "style.css", "thanks.html"]]);
  }],
  ["completion: tags, properties, names of the browser, files", async p => {
    await start(p, { "index.html": html(""), "script.js": "", "style.css": "" }, { "img/bee.png": DOT }, "page");
    const offers = async (file, text, wanted) => {
      await p.evaluate(f => { const i = document.querySelector("codebude-ide"); i.setFile(f, ""); i.showFile(f); }, file);
      await p.click(".cm-content");
      await p.keyboard.type(text, { delay: 15 });
      await p.locator(`.cm-tooltip-autocomplete li:has-text("${wanted}")`).first().waitFor();
      await p.keyboard.press("Escape");
    };
    await offers("index.html", "<butt", "button");
    await offers("index.html", '<img src="', "img/bee.png");
    await offers("style.css", "p { backgr", "background");
    await offers("style.css", "p { background: url(", "img/bee.png");
    await offers("script.js", "document.quer", "querySelector");
  }],
];
const only = process.argv[3];
let next = 0;
await Promise.all([1, 2, 3].map(async () => { while (next < parts.length) { const [what, job] = parts[next++]; if (!only || what.includes(only)) await check(what, job); } }));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

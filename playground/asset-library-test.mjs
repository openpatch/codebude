// node playground/asset-library-test.mjs [folder for pictures, or -] [only]: what readers copy from the asset library into projects of all types, and the tool that lists a folder.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { open } from "./ide-parts.mjs";

const { all, base, example, run, printed, shot } = await open("python");
// a website of somebody else, with a folder that the tool has listed
const site = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-library-")), tool = "packages/ide/dist/standalone/asset-library.mjs", svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="#c33"/></svg>';
const wav = Buffer.alloc(44 + 16000);
wav.write("RIFF", 0);
wav.writeUInt32LE(36 + 16000, 4);
wav.write("WAVEfmt ", 8);
for (const [at, size, n] of [[16, 4, 16], [20, 2, 1], [22, 2, 1], [24, 4, 8000], [28, 4, 16000], [32, 2, 2], [34, 2, 16], [40, 4, 16000]]) wav.writeUIntLE(n, at, size);
wav.write("data", 36);
for (const [f, text] of Object.entries({ "one/costumes/Obst/Roter Apfel.svg": svg, "one/files/Städte.csv": "name,people\nKöln,1087353\n", "one/files/Wetter/data.bin": "\u0001\u0002", "one/pictures/Haus.svg": svg, "one/files/theme.css": "body { color: rgb(1, 2, 3); }", "one/files/hello.js": "document.title = 1;", "one/backdrops/Strand.svg": svg, "one/sprites/Hund/hund.svg": svg, "one/notes.txt": "no", "two/costumes/Birne.svg": svg, "two/sounds/Ping.wav": wav, "free/Icons/Home.svg": svg, "free/menu/menu.js": "1", "free/menu/menu.css": "a{}", "free/menu/img/a b.svg": svg, "free/menu/LICENSE": "CC0", "free/collection.json": "{}", "empty/.hidden": "" })) {
  fs.mkdirSync(path.dirname(path.join(site, f)), { recursive: true });
  fs.writeFileSync(path.join(site, f), text);
}
const list = folder => execFileSync("node", [tool, path.join(site, folder)], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
assert.match(list("one"), /1 pictures, 1 costumes, 1 backdrops, 1 sprites, 4 files/);
assert.match(list("one"), /1 pictures, 1 costumes, 1 backdrops, 1 sprites, 4 files/); // its own library.json is not in it
list("two");
for (const f of ["Knight/extra/walk", "Boy/extra/walk", "ball", "../top"]) {
  fs.mkdirSync(path.dirname(path.join(site, "alike/Heroes", f)), { recursive: true });
  fs.writeFileSync(path.join(site, "alike/Heroes", f + ".svg"), svg);
}
list("alike");
fs.mkdirSync(path.join(site, "languages"));
fs.writeFileSync(path.join(site, "languages/library.json"), JSON.stringify({ languages: { de: "../nothing/library.json", en: "../two/library.json" } }));
assert.match(list("free"), /: 2 pictures, 3 files\n/); // any folders
assert.throws(() => list("empty"), /there is nothing in it/);
assert.throws(() => list("missing"));
const server = http.createServer((q, a) => {
  const f = path.join(site, decodeURIComponent(new URL(q.url, "http://x").pathname)), isThere = fs.existsSync(f) && fs.statSync(f).isFile();
  a.writeHead(isThere ? 200 : 404, { "access-control-allow-origin": "*", "content-type": f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".json") ? "application/json" : "application/octet-stream" }).end(isThere ? fs.readFileSync(f) : "");
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const away = `http://127.0.0.1:${server.address().port}/`;
process.on("exit", () => fs.rmSync(site, { recursive: true, force: true }));

const dialog = p => p.locator("codebude-ide dialog.asset-library"), seen = async p => {
  await dialog(p).locator(".asset-item").first().waitFor();
  return dialog(p).locator(".asset-item").evaluateAll(all => all.map(e => e.title));
}, enter = (p, ...folders) => folders.reduce((before, f) => before.then(() => dialog(p).locator(`.folder[title="${f}"]`).click()), Promise.resolve()), take = async (p, name) => {
  await dialog(p).locator(".asset-item", { hasText: name }).locator("visible=true").first().click().catch(() => { throw new Error(name); });
  await dialog(p).locator(".add").click();
  await dialog(p).locator(".done p", { hasText: "is in your project now" }).waitFor();
  await dialog(p).locator(".close").click();
}, crumbs = p => dialog(p).locator(".asset-path button").allTextContents(), names = p => p.evaluate(() => { const ide = document.querySelector("codebude-ide"); return [...Object.keys(ide.files), ...Object.keys(ide.assets)].sort(); });
async function make(p, attributes, files, library = null) {
  await p.goto(base);
  await p.waitForSelector("html[data-ready]");
  await p.evaluate(async ([attributes, files, library]) => {
    await import("./standalone/codebude-ide.js");
    const ide = document.createElement("codebude-ide");
    for (const [k, v] of Object.entries({ lang: "en", ...attributes })) ide.setAttribute(k, v);
    if (library) ide.assetLibrary = library;
    if (attributes.layout) ide.style.height = "100vh";
    document.body.replaceChildren(ide);
    ide.open({ files });
  }, [attributes, files, library]);
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
}
const PYTHON = { "main.py": 'print(open("Städte.csv", encoding="utf-8").read().split()[1])\n' };

await all([
  ["beside other content: two folders of another website", async p => {
    await make(p, { libraries: "python", "asset-library": `${away}one/ ${away}two/` }, PYTHON);
    const asked = [];
    p.on("request", r => { if (r.url().startsWith(away)) asked.push(r.url()); });
    await p.click("#show-tree");
    assert.deepEqual(asked, []); // only when somebody wants it
    await p.click("#library-open");
    // one folder in another, as on a computer; what is for sprites is a picture like the others
    assert.deepEqual(await seen(p), ["Hund", "Obst", "Wetter", "Birne", "Haus", "hello.js", "Ping", "Städte.csv", "Strand", "theme.css"]);
    // its style is there without an editor for pictures
    assert.equal(await dialog(p).locator(".asset-items").evaluate(e => getComputedStyle(e).display), "grid");
    await shot(p, "library-folders");
    await enter(p, "Wetter");
    assert.deepEqual([await seen(p), await crumbs(p)], [["data.bin"], ["All", "Wetter"]]);
    await dialog(p).locator(".asset-path button").first().click();
    // a search looks into the folders
    await dialog(p).locator("input[type=search]").fill("apfel");
    assert.deepEqual(await seen(p), ["Roter Apfel"]);
    await dialog(p).locator("input[type=search]").fill("");
    await take(p, "Städte");
    await p.waitForFunction(() => document.querySelector("codebude-ide").files["Städte.csv"]?.includes("Köln"));
    // nothing else of the library is in the project, and what was taken is a change of its own
    assert.deepEqual(await names(p), ["Städte.csv", "main.py"]);
    assert.match((await p.evaluate(() => document.querySelector("codebude-ide").state)).status, /Städte\.csv is in your project/);
    await run(p);
    await printed(p, "Köln,1087353");
    await p.click("#library-open");
    await enter(p, "Obst");
    await take(p, "Apfel");
    await p.waitForFunction(() => document.querySelector("codebude-ide").assets["Roter Apfel.svg"]);
    // it opens where it was; a second one gets another name
    await p.click("#library-open");
    assert.deepEqual(await crumbs(p), ["All", "Obst"]);
    await take(p, "Apfel");
    await p.waitForFunction(() => Object.keys(document.querySelector("codebude-ide").assets).filter(f => f.includes("Apfel")).length === 2);
  }],
  ["a website: pictures of all kinds, and what a script or a style needs", async p => {
    await make(p, { libraries: "web", "asset-library": `${away}one/`, layout: "page" }, { "index.html": "<p>a</p>", "b.html": "" });
    // several, one after the other, and what the page needs for each
    await p.click("#library-open");
    await seen(p);
    const done = dialog(p).locator(".done"), get = async name => {
      await dialog(p).locator(`button[title="${name}"]`).click();
      await dialog(p).locator(".add").click();
      await done.locator("code").waitFor();
      return done.locator("code").innerText();
    };
    assert.equal(await get("Strand"), '<img src="Strand.svg" alt="">');
    assert.equal(await get("theme.css"), '<link rel="stylesheet" href="theme.css">');
    // the beginning of a text can be read
    assert.match(await dialog(p).locator(".asset-preview pre").innerText(), /rgb\(1, 2, 3\)/);
    await shot(p, "library-added");
    assert.equal(await get("hello.js"), '<script src="hello.js"></script>');
    assert.equal(await dialog(p).locator(".taken").count(), 3);
    // with the keys: a folder, back, and Enter twice takes something
    await dialog(p).locator('button[title="Obst"]').press("Enter");
    assert.deepEqual(await seen(p), ["Roter Apfel"]);
    await p.keyboard.press("Enter");
    await p.keyboard.press("Enter");
    await p.waitForFunction(() => document.querySelector("codebude-ide").assets["Roter Apfel.svg"]);
    await p.keyboard.press("Backspace");
    assert.equal(await dialog(p).locator(":focus").getAttribute("title"), "Obst");
    await p.keyboard.press("ArrowRight");
    assert.equal(await dialog(p).locator(":focus").getAttribute("title"), "Wetter");
    await dialog(p).locator("input[type=search]").fill("apfel");
    assert.equal(await dialog(p).locator(".where:visible").innerText(), "Obst");
    await dialog(p).locator(".close").click();
    assert.match(await p.evaluate(() => document.querySelector("codebude-ide").files["theme.css"]), /rgb/);
  }],
  ["a list for each language, and addresses on GitHub", async p => {
    await make(p, { libraries: "python", "asset-library": `${away}languages/` }, PYTHON);
    await p.click("#show-tree");
    await p.click("#library-open");
    assert.ok((await seen(p)).length);
    const { librariesIn } = await import("../packages/ide/src/asset-library.js"), raw = "https://raw.githubusercontent.com/some/assets/";
    assert.deepEqual(librariesIn("https://github.com/some/assets https://github.com/some/assets.git https://github.com/some/assets/tree/main/de/Under%20water/ https://example.org/a/ b.json"), [raw + "HEAD/library.json", raw + "HEAD/library.json", raw + "main/de/Under%20water/library.json", "https://example.org/a/library.json", "b.json"]);
  }],
  ["many files with the same name: the folder is in the name", async p => {
    await make(p, { libraries: "python", "asset-library": `${away}alike/` }, PYTHON);
    await p.click("#show-tree");
    await p.click("#library-open");
    // a search finds folders further down, too
    await seen(p);
    await dialog(p).locator("input[type=search]").fill("knight");
    assert.deepEqual(await seen(p), ["Knight"]);
    assert.equal(await dialog(p).locator(".folder small").innerText(), "Heroes");
    await shot(p, "library-alike");
    await dialog(p).locator(".folder").click();
    await enter(p, "extra");
    const add = async () => {
      await dialog(p).locator(".add").click();
      await dialog(p).locator(".done p", { hasText: "is in your project now" }).waitFor();
    };
    await dialog(p).locator("button[title=walk]").click();
    await add();
    await dialog(p).locator(".asset-path button", { hasText: "Heroes" }).click();
    await enter(p, "Boy", "extra");
    await dialog(p).locator("button[title=walk]").click();
    await add();
    await dialog(p).locator(".asset-path button", { hasText: "Heroes" }).click();
    await dialog(p).locator("button[title=ball]").click();
    await add();
    assert.deepEqual((await names(p)).filter(n => n.endsWith(".svg")), ["ball.svg", "Boy-walk.svg", "Knight-walk.svg"].sort());
  }],
  ["a preview: nothing is taken before somebody says so", async p => {
    await make(p, { libraries: "web", "asset-library": `${away}one/ ${away}two/`, layout: "page" }, { "index.html": "<p>a</p>", "b.html": "" });
    const before = await names(p), aside = dialog(p).locator(".asset-preview"), item = name => dialog(p).locator(`button[title="${name}"]`);
    await p.click("#library-open");
    await seen(p);
    assert.equal(await aside.isVisible(), false);
    await item("Haus").click();
    await aside.locator("small", { hasText: "40 × 40" }).waitFor();
    assert.ok((await aside.locator("img").boundingBox()).width > 200);
    await shot(p, "library-preview-picture");
    // the player has the sound that can be heard, and only one plays
    await item("Ping").click();
    assert.equal(await aside.locator("img").count(), 0);
    await aside.locator("audio[controls]").evaluate(a => new Promise((done, failed) => {
      if (a.readyState) return done();
      a.onloadedmetadata = done;
      setTimeout(() => failed(new Error("no sound")), 5000);
    }));
    assert.ok(await aside.locator("audio").evaluate(a => a.play().then(() => !a.paused)));
    await shot(p, "library-preview-sound");
    await item("Obst").click();
    assert.equal(await aside.isVisible(), false);
    await p.keyboard.press("Escape");
    assert.deepEqual(await names(p), before);
  }],
  ["a whole folder: with all names, or not at all", async p => {
    const library = `${away}free/`;
    await make(p, { libraries: "web", "asset-library": library, layout: "page" }, { "index.html": "<p>a</p>", "b.html": "" });
    const before = await names(p), whole = dialog(p).locator(".whole"), done = dialog(p).locator(".done"), open = async () => {
      await p.click("#library-open");
      await seen(p);
    };
    await open();
    assert.equal(await whole.isVisible(), false); // not everything there is
    await enter(p, "menu");
    assert.equal(await whole.textContent(), "Add folder (4 files)");
    await shot(p, "library-whole");
    await whole.click();
    const files = to => ["LICENSE", "img/a b.svg", "menu.css", "menu.js"].map(f => `${to}/${f}`);
    await p.waitForFunction(() => document.querySelector("codebude-ide").files["menu/menu.js"] === "1");
    assert.deepEqual((await names(p)).filter(f => !before.includes(f)), files("menu"));
    await done.locator("code").waitFor();
    assert.match(await done.innerText(), /menu\/ with 4 files[^]*href="menu\/menu\.css"[^]*src="menu\/menu\.js"/);
    await shot(p, "library-whole-done");
    await dialog(p).locator(".close").click();
    // again: beside the first one
    await p.evaluate(() => document.querySelector("codebude-ide").showFile("index.html"));
    await open();
    assert.deepEqual(await crumbs(p), ["All", "menu"]); // where it was before
    await whole.click();
    await p.waitForFunction(() => Object.keys(document.querySelector("codebude-ide").files).some(f => f.endsWith("menu 2/menu.js")));
    await dialog(p).locator(".close").click();
    // one file is missing: then nothing comes
    const now = await names(p);
    await open();
    await p.route("**/free/menu/img/**", r => r.abort());
    await whole.click();
    await done.locator(".failed").waitFor();
    assert.deepEqual(await names(p), now);
  }],
  ["Java: the same pictures", async p => {
    await make(p, { libraries: "", "asset-library": `${away}one/`, layout: "page" }, { "Main.java": "class Main {}", "B.java": "class B {}" });
    await p.click("#library-open");
    assert.ok((await seen(p)).includes("Haus"));
    await take(p, "Haus");
    await p.waitForFunction(() => document.querySelector("codebude-ide").assets["Haus.svg"]);
  }],
  ["one folder is missing, or all are", async p => {
    await make(p, { libraries: "python", "asset-library": `${away}nothing/ ${away}two/`, layout: "page" }, PYTHON);
    await p.click("#library-open");
    assert.deepEqual(await seen(p), ["Birne", "Ping"]);
    await p.keyboard.press("Escape");
    await p.evaluate(at => document.querySelector("codebude-ide").setAttribute("asset-library", at), `${away}nothing/`);
    await p.click("#library-open");
    await p.locator("codebude-ide dialog:modal", { hasText: "could not be loaded" }).waitFor();
    await p.locator("codebude-ide dialog:modal #ok").click();
    await p.evaluate(() => document.querySelector("codebude-ide").removeAttribute("asset-library"));
    assert.equal(await p.locator("#library-open").isVisible(), false);
  }],
  ["who may use it", async p => {
    const library = { files: [{ name: "a", url: "data:text/csv,1" }], sounds: [{ name: "b", url: "b.wav" }] };
    await make(p, { libraries: "sql", layout: "page" }, { "main.sql": "SELECT 1;", "b.sql": "" }, library);
    await p.click("#library-open");
    assert.deepEqual(await seen(p), ["a"]); // no sounds in a database
    await p.keyboard.press("Escape");
    await p.evaluate(() => document.querySelector("codebude-ide").setAttribute("file-actions", "rename"));
    assert.equal(await p.locator("#library-open").isVisible(), false);
    await make(p, { libraries: "ev3", layout: "page" }, { "main.blocks": "", "b.blocks": "" }, library);
    assert.equal(await p.locator("#library-open").isVisible(), false);
  }],
  ["in the app: the library of the server", async p => {
    await example(p, "classes");
    const before = await names(p);
    await p.click("#library-open");
    await seen(p);
    await shot(p, "library-app-folders");
    await enter(p, "Animals");
    await dialog(p).locator("input[type=search]").fill("cat 1");
    await shot(p, "library-app");
    await dialog(p).locator(".asset-item").click();
    await dialog(p).locator(".add").click();
    await dialog(p).locator(".done p").first().waitFor();
    await dialog(p).locator(".close").click();
    await p.waitForFunction(n => Object.keys(document.querySelector("codebude-ide").assets).length + Object.keys(document.querySelector("codebude-ide").files).length === n + 1, before.length);
    assert.ok((await names(p)).includes("cat 1.svg"));
  }],
  ["on a phone", async p => {
    await p.setViewportSize({ width: 390, height: 780 });
    await make(p, { libraries: "python", "asset-library": `${away}one/ ${away}two/`, layout: "page" }, { ...PYTHON, "b.py": "" });
    if (!await p.locator("#side").isVisible()) await p.click("#show-tree");
    await p.click("#library-open");
    await seen(p);
    const { x, width } = await dialog(p).boundingBox();
    assert.ok(x >= 0 && x + width <= 390);
    await dialog(p).locator('button[title="Haus"]').click();
    assert.ok(await dialog(p).locator(".add").evaluate(b => { const { bottom } = b.getBoundingClientRect(); return bottom <= b.closest("dialog").getBoundingClientRect().bottom; }), "the button is in sight");
    await shot(p, "library-phone");
  }],
]);

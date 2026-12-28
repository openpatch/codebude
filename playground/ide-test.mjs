// node playground/ide-test.mjs: the IDE element itself: files, errors, imports, saving, and how it is embedded.
import assert from "node:assert/strict";
import http from "node:http";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const page = body => `<!doctype html><html lang="en"><meta charset="utf-8"><title>x</title>${body}</html>`;
// the IDE comes from another origin than the page, as from a CDN
const files = await serve(0, { "access-control-allow-origin": "*" });
const ide = `<script type="module" src="http://127.0.0.1:${files.address().port}/ide/codebude-ide.js"></script>`;
const hello = `<script type="text/x-java" data-file="Main.java">
      public class Main {
        public static void main(String[] args) {
          System.out.println("Hello");
        }
      }
    </script>`;
const pages = {
  "/one": page(`${ide}<codebude-ide lang="en" storage-key="one">${hello}</codebude-ide>`),
  "/two": page(`${ide}<codebude-ide id="a" lang="de" libraries="" style="height:300px">${hello}</codebude-ide><codebude-ide id="b" lang="en" theme="dark" readonly style="height:300px"></codebude-ide>`),
  "/plain": page(`${ide}<codebude-ide lang="en"></codebude-ide>`),
  "/three": page(`${ide}<style>codebude-ide { height: 100vh }</style><codebude-ide lang="en" layout="page" name="Zoo"></codebude-ide>`),
};
const outer = http.createServer((q, r) => { r.writeHead(pages[q.url] ? 200 : 404, { "content-type": "text/html" }); r.end(pages[q.url]); });
await new Promise(r => outer.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${outer.address().port}`;

const browser = await chromium.launch({ headless: true, args: "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu".split(" ") });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const p = await context.newPage();
p.setDefaultTimeout(6000);
const problems = [];
p.on("pageerror", e => problems.push(e.stack ?? e.message));

let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 14).join("\n"));
    await p.screenshot({ path: `playground/build-failed-${failed}.png` }).catch(() => { });
  }
}
const state = (id = "codebude-ide") => p.evaluate(id => document.querySelector(id).state, id);
const until = (f, arg) => p.waitForFunction(f, arg);
const ready = (id = "codebude-ide") => until(id => document.querySelector(id)?.state?.ready, id);
const ended = (id = "codebude-ide") => until(id => { const s = document.querySelector(id).state; return !s.busy && !s.running; }, id);
const source = (path = "Main.java") => p.evaluate(path => document.querySelector("codebude-ide").files[path], path);
const set = (text, path = "Main.java") => p.evaluate(([path, text]) => document.querySelector("codebude-ide").setFile(path, text), [path, text]);
const exists = (path, is = true) => until(([path, is]) => path in document.querySelector("codebude-ide").files === is, [path, is]);
const tabs = () => p.$$eval("#open-files [role=tab]", t => t.map(x => x.textContent));
const paths = () => p.$$eval("#tree [role=treeitem]", t => t.map(x => x.dataset.path));
const main = body => `public class Main {\n  public static void main(String[] args) {\n    ${body}\n  }\n}\n`;

await p.goto(base + "/one");
await check("starts from another origin, takes its code from the page", async () => {
  await ready();
  assert.equal((await source()).split("\n")[0], "public class Main {");
  await p.click("#run");
  await ended();
  const s = await state();
  assert.equal(s.console, "Hello\n");
  assert.equal(s.status, "Finished");
});
await check("shows errors while typing and adds a missing import", async () => {
  await set(main("List<String> a = new ArrayList<>(); System.out.println(a);"));
  await p.locator(".cm-lintRange-error").first().waitFor();
  assert.equal((await state()).errors, 2);
  await p.locator(".cm-lintRange-error").first().hover();
  await p.click('.cm-diagnosticAction:has-text("import java.util.List;")');
  await until(() => document.querySelector("codebude-ide").state.errors === 1);
  await p.locator(".cm-lintRange-error").first().hover();
  await p.click('.cm-diagnosticAction:has-text("import java.util.ArrayList;")');
  assert.match(await source(), /^import java\.util\.List;\nimport java\.util\.ArrayList;\n\npublic class/);
  await p.click("#run");
  await ended();
  assert.equal((await state()).console, "[]\n");
});
await check("typing works, Ctrl+Enter runs", async () => {
  await set(main(""));
  await p.click(".cm-content");
  await p.keyboard.press("Control+Home");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("End");
  await p.keyboard.type('System.out.println("typed");');
  await p.keyboard.press("Control+Enter");
  await until(() => /typed/.test(document.querySelector("codebude-ide").state.console));
});
await check("new class, rename, delete", async () => {
  // the buttons for files are in the tree, which is closed at first
  assert.equal(await p.locator("#new").isVisible(), false);
  await p.click("#show-tree");
  await p.click("#new");
  await p.fill("dialog input", "1x");
  await p.click("#ok");
  assert.match(await p.textContent("dialog .problem"), /letters/i);
  await p.fill("dialog input", "Main");
  await p.click("#ok");
  assert.match(await p.textContent("dialog .problem"), /already/);
  await p.fill("dialog input", "Dog");
  await p.keyboard.press("Enter");
  await p.click('#open-files button:has-text("Dog.java")');
  await set("public class Cat { public String toString() { return \"miau\"; } }\n", "Dog.java");
  await p.click("#rename");
  await p.fill("dialog input", "Cat");
  await p.click("#ok");
  await exists("Cat.java");
  assert.deepEqual(await paths(), ["Cat.java", "Main.java"]);
  // "×" closes a tab, and the file stays
  await p.click('#open-files .current [title="Close Cat.java"]');
  assert.deepEqual(await tabs(), ["Main.java"]);
  await exists("Cat.java");
  // the bin deletes one
  await p.click("#new");
  await p.fill("dialog input", "Mouse");
  await p.click("#ok");
  await exists("Mouse.java");
  await p.click("#remove");
  await p.click("#ok");
  await exists("Mouse.java", false);
  assert.deepEqual(await paths(), ["Cat.java", "Main.java"]);
  await set(main("System.out.println(new Cat());"));
  await p.click("#run");
  await ended();
  assert.equal((await state()).console, "miau\n");
});
await check("makes an object of a class that has the name of something in JavaScript", async () => {
  await set(`public class Main {
  static class Map { String name = "map"; Map() { } Map(int n) { name = "map " + n; } }
  public static void main(String[] args) throws Exception {
    System.out.println(Set.class.getDeclaredConstructor().newInstance().name);
    System.out.println(Map.class.getDeclaredConstructor(int.class).newInstance(3).name);
  }
}
class Set { String name = "set"; }
`);
  await p.click("#run");
  await ended();
  assert.equal((await state()).console, "set\nmap 3\n");
});
await check("an uploaded file can be read by the program", async () => {
  await p.locator("#chooser").setInputFiles({ name: "words.txt", mimeType: "text/plain", buffer: Buffer.from("one\ntwo\n") });
  await p.click('#open-files button:has-text("words.txt")');
  await set('import java.nio.file.*;\n' + main("try { System.out.println(Files.readAllLines(Path.of(\"words.txt\"))); } catch (java.io.IOException e) { System.out.println(e); }"));
  await p.click("#run");
  await ended();
  assert.equal((await state()).console, "[one, two]\n");
});
await check("changes survive a reload, starting over removes them", async () => {
  await p.waitForTimeout(600);
  await p.reload();
  await ready();
  // only the main file is open again; the others are in the tree
  assert.deepEqual(await tabs(), ["Main.java"]);
  await p.click("#show-tree");
  assert.deepEqual(await paths(), ["Cat.java", "Main.java", "words.txt"]);
  await p.click("#run");
  await ended();
  assert.equal((await state()).console, "[one, two]\n");
  await p.click("#reset");
  await p.click("#ok");
  await until(() => document.querySelector("codebude-ide").shadowRoot.querySelectorAll("#tree [role=treeitem]").length === 1);
  assert.match(await source(), /"Hello"/);
  assert.equal(await p.evaluate(() => Object.keys(localStorage).length), 0);
});
await check("breakpoint by click moves with the text; stepping, variables, changing one", async () => {
  await set(main("int a = 1;\n    int b = a + 1;\n    System.out.println(a + b);"));
  await p.locator(".cm-breakpoints .cm-gutterElement").nth(4).click(); // the first one only gives the gutter its width
  assert.deepEqual(await p.evaluate(() => document.querySelector("codebude-ide").breakpoints), { "Main.java": [4] });
  await p.click(".cm-content");
  await p.keyboard.press("Control+Home");
  await p.keyboard.press("Enter");
  assert.deepEqual(await p.evaluate(() => document.querySelector("codebude-ide").breakpoints), { "Main.java": [5] });
  await p.click("#run");
  await until(() => document.querySelector("codebude-ide").state.paused);
  assert.equal((await state()).status, "Paused in Main.main, line 5");
  assert.match(await p.textContent(".cm-line.here"), /int b/);
  await p.locator('#variables input[aria-label="a"]').fill("20");
  await p.keyboard.press("Enter");
  await p.click("[data-step=over]");
  await until(() => /line 6/.test(document.querySelector("codebude-ide").state.status));
  assert.equal(await p.locator('#variables input[aria-label="b"]').inputValue(), "21");
  await p.click('[data-step=""]');
  await ended();
  assert.equal((await state()).console, "41\n");
  await p.evaluate(() => document.querySelector("codebude-ide").setBreakpoints({}));
});
await check("tests with a failure", async () => {
  await set("import static org.junit.jupiter.api.Assertions.*;\nimport org.junit.jupiter.api.Test;\n\nclass Main {\n  @Test void good() { assertEquals(2, 1 + 1); }\n  @Test void bad() { assertEquals(3, 1 + 1); }\n}\n");
  await p.click("#test");
  await until(() => document.querySelector("codebude-ide").state.tests?.every(t => ["passed", "failed"].includes(t.state)));
  assert.deepEqual((await state()).tests.map(t => [t.name, t.state, t.message]), [["good", "passed", null], ["bad", "failed", "expected: <3> but was: <2>"]]);
  assert.equal(await p.textContent("#report .title"), "1 of 2 tests passed");
  await p.click('#report button:has-text("Main.java:6")');
});
await check("starting again at once, stopping at once, stopping an endless loop", async () => {
  await set(main("int i = 0; while (true) { i++; }"));
  await p.evaluate(() => { const ide = document.querySelector("codebude-ide"); ide.run(); ide.stop(); });
  await p.waitForTimeout(300);
  assert.deepEqual([(await state()).running, (await state()).status], [false, "Stopped"]);
  await p.click("#run");
  await until(() => document.querySelector("codebude-ide").state.running);
  await p.click("#run");
  await p.waitForTimeout(400);
  assert.equal((await state()).running, true);
  await p.click("#stop");
  assert.equal((await state()).running, false);
});
await check("removing the element ends its program", async () => {
  await p.click("#run");
  await until(() => document.querySelector("codebude-ide").state.running);
  assert.equal(await p.evaluate(async () => {
    const ide = document.querySelector("codebude-ide"), { session } = ide;
    ide.remove();
    await new Promise(r => setTimeout(r, 50));
    return session.state;
  }), "stopped");
});

const Account = `public class Account {\n  private int money;\n  public void add(int n) { money += n; }\n  public int getMoney() { return money; }\n}\n`;
const hiddenTest = `import static org.junit.jupiter.api.Assertions.*;\nimport org.junit.jupiter.api.*;\nclass AccountTest {\n  @Test @DisplayName("adding (once) works") void add() { Account a = new Account(); a.add(3); System.out.println("I print"); assertEquals(3, a.getMoney()); }\n}\n`;
await p.goto(base + "/plain");
await check("hidden tests: not shown, reported, and no obstacle when they do not fit", async () => {
  await ready();
  const open = files => p.evaluate(files => document.querySelector("codebude-ide").open({ files, hidden: ["AccountTest.java", "Fits.java"] }), files);
  const files = { "Account.java": Account, "Main.java": main('System.out.println("runs");'), "AccountTest.java": hiddenTest };
  await open(files);
  assert.deepEqual(await paths(), ["Account.java", "Main.java"]);
  await p.click("#test");
  await until(() => document.querySelector("codebude-ide").state.tests?.[0].state === "passed");
  assert.equal(await p.textContent("#report .title"), "The test passed");
  assert.match(await p.textContent("#report .test"), /adding \(once\) works.*Passed.*I print/);
  await open({ ...files, "Account.java": "public class Account { }\n", "Fits.java": hiddenTest.replace("AccountTest", "Fits").replace(/Account a = .*;(?= })/, "") });
  await p.waitForTimeout(1000);
  assert.equal((await state()).errors, 0);
  await p.click("#run");
  await ended();
  assert.equal((await state()).console, "runs\n");
  const detail = p.evaluate(() => new Promise(r => document.querySelector("codebude-ide").addEventListener("codebude-tests", e => r(e.detail), { once: true })));
  await p.click("#test");
  const { passed, failed: wrong, tests } = await detail;
  assert.deepEqual([passed, wrong, tests.map(t => t.state)], [1, 1, ["error", "passed"]]);
  assert.match(tests[0].message, /method add\(int\)|symbol/);
});
await check("folders, pictures, Markdown and maps in the compact layout; paths are completed", async () => {
  const map = '<map version="1.10" orientation="orthogonal" width="2" height="1" tilewidth="16" tileheight="16"><tileset firstgid="1" name="t" tilewidth="16" tileheight="16" tilecount="1" columns="1"><image source="../pictures/red.png" width="16" height="16"/></tileset><layer id="1" name="ground" width="2" height="1"><data encoding="csv">1,1</data></layer><objectgroup id="2" name="things"><object id="1" name="door" type="Warp" x="0" y="0" width="16" height="16"/></objectgroup></map>';
  await p.evaluate(async ([Main, map]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 16, height: 16 }), g = canvas.getContext("2d");
    g.fillStyle = "red";
    g.fillRect(0, 0, 16, 16);
    const png = new Uint8Array(await (await new Promise(r => canvas.toBlob(r))).arrayBuffer());
    document.querySelector("codebude-ide").open({
      files: { "Main.java": Main, "maps/one.tmx": map, "notes.md": "# Notes\n\n- [x] done\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![red](pictures/red.png)\n\n<b onclick=x>html</b>" }, assets: { "pictures/red.png": png, "broken.wav": new Uint8Array(4) }, readonly: ["notes.md"],
    });
  }, [main("String file = ;"), map]);
  await p.click("#show-tree");
  await p.click('#tree [data-path="notes.md"]');
  await p.locator("#preview h1").waitFor();
  assert.equal(await p.textContent("#preview td"), "1");
  assert.equal(await p.locator("#preview b").count(), 0); // HTML in Markdown stays text
  await until(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#preview img")?.naturalWidth === 16);
  await p.click('#tree [data-path="maps/one.tmx"]');
  await until(() => {
    const canvas = document.querySelector("codebude-ide").shadowRoot.querySelector("#preview canvas");
    return canvas && canvas.getContext("2d").getImageData(Math.floor(canvas.width * .75), Math.floor(canvas.height / 2), 1, 1).data[0] === 255;
  });
  assert.match(await p.textContent("#preview"), /ground.*things.*door.*Warp/s);
  await p.click('#tree [data-path="pictures/red.png"]');
  await p.locator("#preview img").waitFor();
  await p.click('#tree [data-path="broken.wav"]');
  await p.locator("#preview audio").waitFor();
  await p.click('#open-files button:has-text("Main.java")');
  await p.locator(".cm-line").nth(2).click();
  await p.keyboard.press("End");
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.type('"');
  await p.keyboard.press("Control+Space");
  await p.locator('.cm-tooltip-autocomplete li:has-text("red.png")').click();
  assert.match(await source(), /String file = "pictures\/red\.png";/);
});
await check("files in folders: new, rename and delete a folder", async () => {
  await p.click("#new");
  await p.fill("dialog input", "zoo/Lion");
  await p.click("#ok");
  await exists("zoo/Lion.java");
  assert.match(await source("zoo/Lion.java"), /^package zoo;/);
  await p.click('#tree [data-path="maps/"]');
  await p.click("#rename");
  await p.fill("dialog input", "levels");
  await p.click("#ok");
  await exists("levels/one.tmx");
  assert.match(await source("levels/one.tmx"), /^<map/);
  await p.click('#tree [data-path="levels/"]');
  await p.click("#remove");
  await p.click("#ok");
  await exists("levels/one.tmx", false);
});
await check("export as ZIP, start over, open it again", async () => {
  const before = await p.evaluate(() => { const { files, assets } = document.querySelector("codebude-ide"); return [files, Object.keys(assets)]; });
  const [download] = await Promise.all([p.waitForEvent("download"), p.click("#download")]);
  assert.equal(download.suggestedFilename(), "java.zip");
  const zip = await download.path();
  await p.click("#reset");
  await p.click("#ok");
  await exists("zoo/Lion.java", false);
  await p.locator("#archive").setInputFiles({ name: "java.zip", mimeType: "application/zip", buffer: (await import("node:fs")).readFileSync(zip) });
  await until(() => document.querySelector("codebude-ide").files["zoo/Lion.java"]);
  const after = await p.evaluate(() => { const { files, assets } = document.querySelector("codebude-ide"); return [files, Object.keys(assets)]; });
  const sorted = ([files, names]) => [Object.entries(files).sort(), names.sort()];
  assert.deepEqual(sorted(after), sorted(before));
  await p.locator("#archive").setInputFiles({ name: "x.zip", mimeType: "application/zip", buffer: Buffer.from("no archive") });
  await until(() => /not a ZIP/.test(document.querySelector("codebude-ide").shadowRoot.querySelector("dialog[open] p")?.textContent));
  await p.click("#ok");
});
await check("a storage of the page that answers later", async () => {
  await p.evaluate(Main => {
    const old = document.querySelector("codebude-ide"), ide = document.createElement("codebude-ide");
    window.kept = { version: 1, files: { "Main.java": Main }, assets: {}, removed: [], written: {}, places: [] };
    ide.storage = { load: () => new Promise(r => setTimeout(() => r(window.kept), 200)), save: async c => { window.kept = c; } };
    ide.lang = "en";
    ide.open({ files: { "Main.java": "public class Main { }\n" } });
    old.replaceWith(ide);
  }, main('System.out.println("kept");'));
  await ready();
  await until(() => /kept/.test(document.querySelector("codebude-ide").files["Main.java"]));
  await set(main('System.out.println("newer");'));
  await until(() => /newer/.test(window.kept.files["Main.java"]));
  await p.evaluate(() => document.querySelector("codebude-ide").open({ files: { "Main.java": "public class Main { }\n" } }));
  await until(() => /newer/.test(document.querySelector("codebude-ide").files["Main.java"] ?? ""));
});
await check("the look follows the page's CSS", async () => {
  const colour = () => p.evaluate(() => getComputedStyle(document.querySelector("codebude-ide").shadowRoot.getElementById("work")).backgroundColor);
  await p.evaluate(() => document.body.style.setProperty("--codebude-background", "rgb(1, 2, 3)"));
  assert.equal(await colour(), "rgb(1, 2, 3)");
  await p.addStyleTag({ content: "codebude-ide::part(run) { background: rgb(9, 9, 9) }" });
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector("codebude-ide").shadowRoot.getElementById("run")).backgroundColor), "rgb(9, 9, 9)");
  assert.equal(await p.locator("#views [data-view], #views button:not([hidden])").count(), 0); // no diagrams here
});

await p.goto(base + "/three");
await check("full page: from an object to its class to its code", async () => {
  await ready();
  await p.evaluate(() => document.querySelector("codebude-ide").open({ files: {
    "Animal.java": "public abstract class Animal {\n  String name = \"x\";\n}\n", "Lion.java": "public class Lion extends Animal {\n}\n",
    "Main.java": "public class Main {\n  public static void main(String[] args) {\n    Animal a = new Lion();\n    System.out.println(a.name);\n  }\n}\n",
  } }));
  assert.equal(await p.textContent("#title"), "Zoo");
  await p.click("[data-panel=objects]");
  await p.evaluate(() => { const ide = document.querySelector("codebude-ide"); ide.setBreakpoints({ "Main.java": [4] }); return ide.run(); });
  await until(() => document.querySelector("codebude-ide").state.paused);
  assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").panel), "debugger");
  await p.click("[data-panel=objects]"); // the pause opened the debugger; back to the objects
  await p.locator('.diagram .object:has-text("Lion")').dblclick();
  assert.equal(await p.evaluate(() => document.querySelector("codebude-ide").panel), "classes");
  await p.locator('.diagram .box.chosen:has-text("Lion")').dblclick();
  await p.locator('#open-files .current:has-text("Lion.java")').waitFor();
  await p.click("#stop");
});
await check("full page: problems, panels, arrangement, closing tabs", async () => {
  await set("public class Lion extends Animal {\n  int x = y;\n}\n", "Lion.java");
  await p.locator('#problems button:has-text("Lion.java, line 2")').click();
  assert.equal(await p.textContent("#count"), "1");
  await p.click("#fold");
  assert.equal(await p.locator("#problems").isVisible(), false);
  await p.click("[data-panel=console]");
  // without a stage there is nothing to arrange beside the code
  assert.equal(await p.locator("#arrangement").isVisible(), false);
  assert.equal(await p.locator("#visual").isVisible(), false);
  await p.click('#tree [data-path="Animal.java"]');
  assert.equal(await p.locator("#editor").isVisible(), true);
  await p.click('#open-files .current [title="Close Animal.java"]');
  assert.ok(!(await tabs()).includes("Animal.java"));
  assert.match(await source("Animal.java"), /abstract/);
  // with a stage, code and visual swap places
  await p.evaluate(() => document.querySelector("codebude-ide").open({ files: { "Main.java": "import org.openpatch.scratch.*;\n\npublic class Main extends Stage {\n  public void run() {\n  }\n}\n" } }));
  await p.click("button[data-show=code]");
  assert.equal(await p.locator("#visual").isVisible(), false);
  await p.click("button[data-show=visual]");
  assert.equal(await p.locator("#editor").isVisible(), false);
  await p.click("button[data-show=both]");
  assert.equal(await p.locator("#editor").isVisible(), true);
});
await check("full page: blocks go into the code by click and by dragging", async () => {
  await p.evaluate(() => document.querySelector("codebude-ide").open({ files: { "Bee.java": "import org.openpatch.scratch.*;\n\npublic class Bee extends Sprite {\n  public void run() {\n  }\n}\n" } }));
  await p.locator("#palette").waitFor();
  await p.locator(".cm-line").nth(3).click();
  await p.click('#palette .rail [data-category="motion"]');
  await p.click('#palette .entry:has-text("this.move(10);")');
  assert.match(await source("Bee.java"), /run\(\) \{\n    this\.move\(10\);\n  \}/);
  await p.keyboard.type("4");
  assert.match(await source("Bee.java"), /this\.move\(4\);/);
  await p.click('#palette .rail [data-category="events"]');
  await p.click('#palette .entry:has-text("whenClicked")');
  await p.locator('#palette .entry:has-text("whenStartsAsClone")').dragTo(p.locator(".cm-line").nth(4));
  assert.match(await source("Bee.java"), /\n  \}\n\n  @Override\n  public void whenClicked\(\) \{\n    \n  \}\n\n  @Override\n  public void whenStartsAsClone\(\) \{\n    \n  \}\n\}\n$/);
  await p.click('#palette .rail [data-category="motion"]');
  await p.locator('#palette .entry:has-text("this.turnLeft(10);")').dragTo(p.locator(".cm-line").nth(4));
  assert.match(await source("Bee.java"), /this\.move\(4\);\n    this\.turnLeft\(10\);/);
  await until(() => document.querySelector("codebude-ide").state.errors === 0);
  assert.equal(await p.locator('#palette .entry:has-text("nextBackdrop")').count(), 0); // that is a stage's
});

await check("full page: the stage in full screen, by button, key and program, and where the browser refuses", async () => {
  await p.evaluate(() => document.querySelector("codebude-ide").open({ files: { "Main.java": `import org.openpatch.scratch.*;
public class Main extends Stage {
  public static void main(String[] args) { new Window(480, 360).setStage(new Main()); }
  public void whenKeyPressed(KeyCode k) {
    Window w = Window.getInstance();
    if (k == KeyCode.F) w.setFullScreen(!w.isFullScreen());
    if (k == KeyCode.I) System.out.println(w.isFullScreen());
    if (k == KeyCode.X) throw new RuntimeException("x");
  }
  public void whenMouseClicked(MouseCode c) { System.out.println(Math.round(getMouseX()) + " " + Math.round(getMouseY())); }
}` } }));
  const full = on => p.waitForFunction(on => { const i = document.querySelector("codebude-ide"); return (i.shadowRoot.fullscreenElement?.id === "stage" || i.dataset.fullStage !== undefined) === on; }, on);
  const said = text => p.waitForFunction(text => document.querySelector("codebude-ide").state.console.endsWith(text), text);
  const start = async () => {
    await p.evaluate(() => document.querySelector("codebude-ide").run());
    await until(() => /[1-9]/.test(document.querySelector("codebude-ide").state.frames));
    await p.locator("#stage canvas").focus();
  };
  const fills = async () => {
    await p.waitForTimeout(150);
    const box = await p.locator("#stage canvas").boundingBox(), { innerWidth: w, innerHeight: h } = await p.evaluate(() => ({ innerWidth, innerHeight }));
    assert.ok(Math.abs(box.width - Math.min(w, h * 4 / 3)) < 2 && Math.abs(box.height - box.width * 3 / 4) < 2, JSON.stringify([box, w, h]));
    await p.mouse.click(box.x + box.width / 2 + box.width / 480 * 100, box.y + box.height / 2 - box.width / 480 * 50);
    await said("100 50\n");
  };
  assert.equal(await p.locator("#stage-full").isVisible(), false);
  await start();
  await p.click("#stage-full");
  await full(true);
  await fills();
  await p.keyboard.press("i");
  await said("true\n");
  await p.keyboard.press("Alt+Enter");
  await full(false);
  await p.keyboard.press("i");
  await said("false\n");
  await p.keyboard.press("f");
  await full(true);
  await p.keyboard.press("f");
  await full(false);
  await p.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("no")); });
  await p.click("#stage-full");
  await full(true);
  await fills();
  await p.keyboard.press("Escape");
  await full(false);
  await p.click("#stage-full");
  await p.click("#stage .leave");
  await full(false);
  await p.click("#stage-full");
  await full(true);
  await p.keyboard.press("x"); // an error ends the program: its message must be visible
  await full(false);
  await p.evaluate(() => document.querySelector("codebude-ide").stop());
  assert.equal(await p.locator("#stage-full").isVisible(), false);
});

await p.goto(base + "/two");
await check("two IDEs run at the same time, each with its own output", async () => {
  await ready("#a");
  await ready("#b");
  const count = name => `public class Main { public static void main(String[] args) throws Exception { for (int i = 0; i < 5; i++) { System.out.println("${name}" + i); Thread.sleep(20); } } }`;
  await p.evaluate(([a, b]) => { document.querySelector("#a").open({ files: { "Main.java": a } }); document.querySelector("#b").open({ files: { "Main.java": b } }); }, [count("a"), count("b")]);
  await p.evaluate(() => Promise.all([document.querySelector("#a").run(), document.querySelector("#b").run()]));
  await ended("#a");
  await ended("#b");
  assert.equal((await state("#a")).console, "a0\na1\na2\na3\na4\n");
  assert.equal((await state("#b")).console, "b0\nb1\nb2\nb3\nb4\n");
  assert.equal((await state("#a")).status, "Beendet");
});
await check("without libraries, theirs are unknown; readonly has no file buttons", async () => {
  await p.evaluate(() => document.querySelector("#a").open({ files: { "Main.java": "import nrw.*;\npublic class Main { public static void main(String[] args) { } }" } }));
  await p.evaluate(() => document.querySelector("#a").run());
  assert.match((await state("#a")).console, /package nrw does not exist/);
  assert.equal(await p.locator("#b #new").isVisible(), false);
  await p.locator("#b .cm-content").click();
  await p.keyboard.type("x");
  assert.doesNotMatch(await p.evaluate(() => document.querySelector("#b").files["Main.java"]), /^x/);
});
await check("fits a narrow page", async () => {
  await p.setViewportSize({ width: 400, height: 800 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 400));
});
await check("no errors in the page", async () => assert.deepEqual(problems, []));

await browser.close();
files.close();
outer.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

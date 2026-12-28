// node playground/unit-test-test.mjs [folder for pictures]: unit tests that Codebude writes, tasks with tests, and choosing libraries.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { testFor, testTasks, testable } from "../platform/server/src/web/lib/unit-test.js";
import { serve } from "./server.mjs";

const server = await serve(0), browser = await chromium.launch(), p = await (await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 860 } })).newPage(), problems = [], shots = process.argv[2];
p.setDefaultTimeout(9000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 25).join("\n"));
    await p.screenshot({ path: "playground/build-unit-failed.png" }).catch(() => { });
  }
}
await p.goto(`http://127.0.0.1:${server.address().port}/app/#example=empty`);
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
/** Runs all tests: { name: state }. */
const test = (files, libraries = null) => p.evaluate(async ([files, libraries]) => {
  const i = document.querySelector("codebude-ide");
  i.storage = null;
  i[libraries ? "setAttribute" : "removeAttribute"]("libraries", libraries?.join(" "));
  i.open({ files, assets: {} });
  const done = new Promise((yes, no) => {
    i.addEventListener("codebude-tests", e => yes(e.detail.tests), { once: true });
    setTimeout(() => no(new Error("no end: " + JSON.stringify(i.state) + i.shadowRoot.querySelector("#problems").textContent)), 8000);
  });
  while (!i.state.ready) await new Promise(next => setTimeout(next, 20)); // another type has another runner
  await i.test();
  if (i.state.errors) throw new Error(i.shadowRoot.querySelector("#problems").textContent);
  return Object.fromEntries((await done).map(t => [t.name, t.state === "passed" ? "passed" : `${t.state}: ${t.message}`]));
}, [files, libraries]);

for (const language of ["en", "de"]) for (const t of testTasks) await check(`task ${t.id}, ${language}: fails at first, the solution passes`, async () => {
  const { files, roles, solution } = t.make(language), libraries = t.id === "python" ? t.libraries : null, before = await test(files, libraries);
  assert.ok(Object.keys(before).length > 2 && Object.values(before).some(s => s !== "passed"), JSON.stringify(before));
  assert.deepEqual(Object.values(roles), ["hidden"]);
  for (const p in solution.files) assert.ok(files[p] !== undefined && files[p] !== solution.files[p], p);
  const after = await test({ ...files, ...solution.files }, libraries);
  assert.ok(Object.values(after).every(s => s === "passed"), JSON.stringify(after));
});
await check("names with umlauts are found and run, in Java and in Python", async () => {
  const java = await test({ "Zähler.java": "class Zähler { int größe() { return 3; } }\n", "ZählerPrüfung.java": "import static org.junit.jupiter.api.Assertions.*;\nimport org.junit.jupiter.api.*;\nclass ZählerPrüfung {\n  @Test void größeStimmt() { assertEquals(3, new Zähler().größe()); }\n  @Test @DisplayName(\"überall\") void überall() { assertEquals(4, new Zähler().größe()); }\n}\n" });
  assert.deepEqual(Object.keys(java), ["größeStimmt", "überall"]);
  assert.equal(java.größeStimmt, "passed");
  assert.match(java.überall, /^failed/);
  const python = await test({ "zahl.py": "def größer(a, b):\n    return a > b\n", "test_zahl.py": "from zahl import größer\n\ndef test_größer():\n    assert größer(2, 1)\n\nclass TestÜbung:\n    def test_überall(self):\n        assert größer(1, 2)\n" }, ["python"]);
  assert.deepEqual(Object.keys(python), ["test_größer", "test_überall"]);
  assert.equal(python.test_größer, "passed");
  assert.match(python.test_überall, /^failed/);
});
await check("what can be tested is found; tests for all kinds of methods compile", async () => {
  const files = {
    "Tool.java": "import java.util.*;\n/** class Fake { void no() {} } */\npublic class Tool<T> {\n  private int n;\n  interface Inner { void hidden(); }\n  public Tool(int n, String text) { this.n = n; }\n  public Tool(int n) { this(n, \"} void x() {\"); }\n  public static int add(int a, int b) { return a + b; }\n  int get() { return n; }\n  public double half(final double x) { return x / 2; }\n  public String name(char c, boolean b) { return \"\"; }\n  public List<String> list(List<String> in, Map<String, Integer> m) { return in; }\n  public int[] array(int[] a, String... more) { return a; }\n  public void change(long l) { n++; }\n  public void change(float f) { n++; }\n  private void secret() { }\n  public static void main(String[] args) { }\n}\n",
    "Shape.java": "abstract class Shape { abstract double area(); }", "Data.java": "record Data(int a) { }", "Empty.java": "class Empty { }",
    "Walker.java": "import org.openpatch.scratch.*;\nclass Walker extends Sprite { public void run() { if (isKeyPressed(KeyCode.RIGHT)) changeX(2); if (isKeyPressed(KeyCode.UP)) changeY(2); if (isKeyPressed(KeyCode.SPACE)) ((World) getStage()).hit(); } public int lives() { return 0; } }",
    "Fast.java": "class Fast extends Walker { }", "World.java": "import org.openpatch.scratch.*;\nclass World extends Stage { int hits; void hit() { hits++; } }",
  };
  const found = testable(files);
  assert.deepEqual(found.map(c => `${c.name} ${c.kind}`), ["Tool java", "Walker sprite", "Fast sprite", "World stage"]);
  assert.deepEqual(found[0].methods.map(m => m.name), ["add", "get", "half", "name", "list", "array", "change", "change"]);
  const tests = Object.fromEntries(found.map(c => Object.values(testFor(c, "en", files))));
  assert.match(tests["ToolTest.java"], /new Tool\(1\)/);
  assert.match(tests["WalkerTest.java"], /Stage stage = new World\(\)/);
  const result = await test({ ...files, ...tests });
  assert.equal(result["moves to the right"], "passed", JSON.stringify(result));
  assert.equal(result["moves up"], "passed");
  assert.match(result["after a second with the key SPACE"], /failed: This test is not written yet/);
  assert.match(result.change2, /not written yet/);
  assert.equal(result.get, "failed: expected: <0> but was: <1>");
});
const menu = async (head, item) => {
  await p.click(`.menus [data-menu="${head}"]`);
  await p.click(`.menu > div button:has-text("${item}")`);
};
await check("from the menu; the libraries of a project stay chosen", async () => {
  await p.goto("about:blank");
  await p.goto(`http://127.0.0.1:${server.address().port}/app/#example=tests`);
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready && document.querySelector("codebude-ide").files["Account.java"]);
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("Dice.java", "public class Dice { public int roll() { return 0; } }"));
  await p.evaluate(() => document.querySelector("codebude-ide").save());
  await menu("file", "Libraries");
  for (const l of ["scratch", "junit"]) await p.locator(`.libraries input[value=${l}]`).uncheck();
  if (shots) await p.screenshot({ path: shots + "/libraries.png" });
  await p.click("dialog #ok");
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready && document.querySelector("codebude-ide").state.errors > 0); // no JUnit
  await p.reload();
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready && document.querySelector("codebude-ide").state.errors > 0);
  await menu("edit", "New unit test").catch(() => menu("editMenu", "New unit test"));
  await p.locator("dialog select").selectOption("Dice");
  await p.click("dialog #ok");
  // a test needs JUnit: it is on again, Scratch is not
  await p.waitForFunction(() => document.querySelector("codebude-ide").getAttribute("libraries") === "nrw junit" && document.querySelector("codebude-ide").state.ready && document.querySelector("codebude-ide").state.errors === 0);
  await p.evaluate(() => document.querySelector("codebude-ide").setFile("Game.java", "import org.openpatch.scratch.*;\nclass Game extends Stage { }"));
  await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors > 0);
  assert.deepEqual(await p.evaluate(() => document.querySelector("codebude-ide").views), []);
  assert.deepEqual(await p.evaluate(() => document.querySelector("codebude-ide").panels), ["problems", "console", "classes", "objects"]);
});
await check("in a narrow window, the menus are one", async () => {
  const wide = p.locator('.menus [data-menu="file"]'), one = p.locator('.menus [data-menu="all"]');
  assert.deepEqual([await wide.isVisible(), await one.isVisible()], [true, false]);
  await p.setViewportSize({ width: 390, height: 800 });
  await one.waitFor();
  assert.equal(await wide.isVisible(), false);
  await one.click();
  assert.equal(await p.locator(".menu.all > div button").count(), 5);
  await p.locator(".menu.all > div button:has-text('View')").click();
  if (shots) await p.screenshot({ path: shots + "/phone-menu.png" });
  await p.locator(".menu.all > div .back").click();
  await p.locator(".menu.all > div button:has-text('View')").click();
  await p.locator(".menu.all > div button:has-text('Objects')").click();
  await p.waitForFunction(() => document.querySelector("codebude-ide").panel === "objects");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll("#actions button")].every(b => b.getBoundingClientRect().right <= innerWidth)));
  await p.setViewportSize({ width: 1400, height: 860 });
  await wide.waitFor();
  await p.click(".menus .home"); // the logo leads to the start page
  await p.click(".person");
  await p.locator(".list button:has-text('Deutsch')").click();
  await p.locator("h1:has-text('Was möchtest du machen?')").waitFor();
  if (shots) for (const [n, w, h] of [["start", 1400, 860], ["start-phone", 390, 800]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.screenshot({ path: `${shots}/${n}.png` });
  }
});
await check("no errors in the page", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

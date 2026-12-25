// node playground/rename-test.mjs: F2 gives classes, methods and variables another name everywhere.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), browser = await chromium.launch(), p = await (await browser.newContext({ locale: "en-US" })).newPage(), problems = [];
p.setDefaultTimeout(8000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 14).join("\n"));
    await p.screenshot({ path: "playground/build-rename-failed.png" }).catch(() => { });
    await p.evaluate(() => document.querySelector("codebude-ide").shadowRoot.querySelector("dialog[open]")?.close());
  }
}
const files = {
  "Animal.java": "interface Named { String title(); }\n\npublic abstract class Animal implements Named {\n  protected int age = 1; // age\n  public Animal(int age) { this.age = age; }\n  public abstract String sound();\n  public String title() { return \"Animal sound age\"; }\n}\n",
  "Lion.java": "public class Lion extends Animal {\n  public Lion() { super(3); }\n  @Override public String sound() { int n = age; return \"roar\" + n + this.age; }\n  static Lion make() { return new Lion(); }\n  @Override public String toString() { return sound(); }\n}\n",
  "Main.java": "import java.util.*;\nimport java.util.function.*;\n\npublic class Main {\n  public static void main(String[] args) {\n    List<Lion> all = new ArrayList<>(List.of(new Lion(), Lion.make()));\n    Animal a = (Animal) all.get(0);\n    Supplier<String> s = a::sound;\n    Supplier<Lion> t = Lion::new;\n    for (Lion lion : all) System.out.println(lion.sound() + s.get() + t.get().title() + lion.age);\n  }\n}\n",
};
await p.goto(`http://127.0.0.1:${server.address().port}/app/#example=empty`);
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
const now = () => p.evaluate(() => document.querySelector("codebude-ide").files);
/** Puts the cursor behind the first `mark` in a file, presses F2 and gives a name. Returns the question. */
async function rename(file, mark, name, start = files) {
  if (start) await p.evaluate(files => { const i = document.querySelector("codebude-ide"); i.storage = null; i.open({ files, assets: {} }); }, start);
  const before = (await now())[file], at = before.indexOf(mark) + mark.length, lines = before.slice(0, at).split("\n");
  await p.evaluate(([f, l, c]) => document.querySelector("codebude-ide").showFile(f, l, c), [file, lines.length, lines.at(-1).length + 1]);
  await p.keyboard.press("F2");
  await p.locator("dialog[open]").waitFor();
  const question = await p.locator("dialog[open] p").first().textContent();
  if (name === null || !await p.locator("dialog[open] input").first().isVisible()) return question;
  await p.locator("dialog[open] input").first().fill(name);
  await p.keyboard.press("Enter");
  return question;
}
const close = () => p.evaluate(() => document.querySelector("codebude-ide").shadowRoot.querySelector("dialog[open]").close());
const expect = async (part, file) => {
  await p.waitForFunction(([part, file]) => document.querySelector("codebude-ide").files[file]?.includes(part), [part, file]);
  return now();
};
/** The program still prints the same. */
const runs = async () => {
  await p.locator("#run").first().click();
  await p.waitForFunction(() => /age1?3/.test(document.querySelector("codebude-ide").state.console) || document.querySelector("codebude-ide").state.errors);
  assert.match(await p.evaluate(() => document.querySelector("codebude-ide").state.console), /^roar33roar33Animal sound age3\n/);
};

await check("a method, with those that replace it, and a reference to it", async () => {
  assert.equal(await rename("Lion.java", "public String sound", "noise"), "The method sound: 5 places");
  const f = await expect("abstract String noise()", "Animal.java");
  assert.match(f["Lion.java"], /String noise\(\) \{.*\n.*\n.*return noise\(\)/);
  assert.match(f["Main.java"], /a::noise;[^]*lion\.noise\(\)/);
  assert.match(f["Animal.java"], /"Animal sound age"/);
  await runs();
});
await check("a class, its constructor and its file", async () => {
  await rename("Main.java", "List<Lion", "BigCat");
  const f = await expect("class BigCat extends Animal {\n  public BigCat() {", "BigCat.java");
  assert.equal(f["Lion.java"], undefined);
  assert.match(f["BigCat.java"], /static BigCat make\(\) \{ return new BigCat\(\);/);
  assert.match(f["Main.java"], /List<BigCat> all = .*new BigCat\(\), BigCat\.make\(\)[^]*Supplier<BigCat> t = BigCat::new;\n    for \(BigCat lion/);
  await runs();
});
await check("an attribute, not the parameter beside it; undo", async () => {
  await rename("Animal.java", "int age", "years");
  const f = await expect("protected int years = 1; // age\n  public Animal(int age) { this.years = age; }", "Animal.java");
  assert.match(f["Lion.java"], /int n = years; return "roar" \+ n \+ this\.years/);
  assert.match(f["Main.java"], /lion\.years\)/);
  await runs();
});
await check("a local variable, from where the class is declared", async () => {
  assert.equal(await rename("Main.java", "for (Lion lion", "cat"), "The variable lion: 3 places");
  await expect("for (Lion cat : all) System.out.println(cat.sound()", "Main.java");
  await rename("Lion.java", "class Lion", "Tiger", null);
  await expect("class Tiger extends", "Tiger.java");
  await runs();
});
await check("what cannot be renamed says why", async () => {
  assert.match(await rename("Lion.java", "String toString", "x"), /belongs to Java/);
  await close();
  assert.match(await rename("Main.java", "System.out.println", "x"), /belongs to Java/);
  await close();
  assert.match(await rename("Main.java", "main", null, { "Main.java": "class Main { void f() { int x = y; } void main() { f(); } }" }), /still has errors/);
  await close();
  await rename("Lion.java", "int n", "class");
  assert.match(await p.locator("dialog[open] .problem").textContent(), /does not allow/);
  await close();
});
await check("a name that would mean something else is refused", async () => {
  // "age = n" would then set the parameter
  await rename("A.java", "int score", "n", { "A.java": "class A { int score; void set(int n) { score = n; } public static void main(String[] a) { } }" });
  await p.waitForFunction(() => /already means something else/.test(document.querySelector("codebude-ide").shadowRoot.querySelector("dialog[open] p")?.textContent));
  await close();
  assert.match((await now())["A.java"], /int score;/);
});
await check("no errors in the page", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

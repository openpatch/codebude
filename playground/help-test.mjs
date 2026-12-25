// node playground/help-test.mjs [folder for pictures]: what helps while writing: errors in plain words, completion, descriptions, the reference.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`, shots = process.argv[2];
const browser = await chromium.launch(), problems = [];
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 12).join("\n"));
  }
}
const open = async (example, language = "en-US") => {
  const p = await (await browser.newContext({ locale: language, viewport: { width: 1400, height: 860 } })).newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", e => problems.push(e.stack ?? e.message));
  await p.goto(base + "app/#example=" + example);
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);
  return p;
};
/** Opens a program with the cursor at "|", as if it had been typed. */
const write = async (p, text, file = "Main.java") => {
  const at = text.indexOf("|"), plain = text.replace("|", "");
  await p.evaluate(([file, plain]) => { const i = document.querySelector("codebude-ide"); i.storage = null; i.open({ files: { [file]: plain } }); i.showFile(file); }, [file, plain]);
  if (at < 0) return;
  const before = plain.slice(0, at).split("\n");
  await p.evaluate(([file, line, column]) => document.querySelector("codebude-ide").showFile(file, line, column), [file, before.length, before.at(-1).length + 1]);
};
const code = (p, file = "Main.java") => p.evaluate(file => document.querySelector("codebude-ide").files[file], file);
const list = async p => {
  await p.waitForSelector(".cm-tooltip-autocomplete li");
  return p.locator(".cm-tooltip-autocomplete .cm-completionLabel").allTextContents();
};
const main = body => `import java.util.*;\n\npublic class Main {\n  int score;\n  public static void main(String[] args) {\n    ${body}\n  }\n}\n`;
const picture = (p, name) => shots && p.screenshot({ path: `${shots}/${name}.png` });

await Promise.all([
  (async () => {
    const p = await open("empty");
    const first = async (body, expected, fixed) => {
      await write(p, main(body));
      await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector("#problems li:not(.none)"));
      const text = await p.locator("#problems li").first().textContent();
      assert.match(text, expected);
      if (!fixed) return;
      await p.locator(".cm-lintRange-error").first().hover();
      await p.locator(".cm-diagnosticAction").first().click();
      assert.equal(await code(p), main(fixed));
    };
    await check("errors in plain words, with a correction", async () => {
      await first("int x = 1", /Main\.java, line 6: A semicolon ; is missing here/, "int x = 1;");
      await first("int number = 1; System.out.println(numbr);", /does not know a variable named numbr/, "int number = 1; System.out.println(number);");
      await first("Sytem.out.println(1);", /./, "System.out.println(1);");
      await first("int x = 2; if (x = 2) { }", /To compare, write ==/, "int x = 2; if (x == 2) { }");
      await first("String s = \"a\"; s.lenght();", /does not know a method named lenght\(\)/, "String s = \"a\"; s.length();");
      await first("Scaner s = null;", /class named Scaner/, "Scanner s = null;");
      await first("score = 1;", /score belongs to an object, but this code is static/);
      await first("int i = 1.5;", /double does not fit into int/);
      await first("if (true) { ]", /The \{ opened on line 6 needs \}, but this is \]/);
      await first("\tint a = 1; \tString b = a;", /int does not fit where String is needed/);
    });
    await check("the place of an error is right after a tab", async () => assert.equal(await p.locator(".cm-lintRange-error").first().textContent(), "a"));
    await check("a crash in plain words", async () => {
      const crash = async (body, expected) => {
        await write(p, main(body));
        await p.evaluate(() => document.querySelector("codebude-ide").run());
        await p.waitForSelector("#console .note", { state: "attached" });
        assert.match(await p.textContent("#console"), expected);
      };
      await crash("int[] a = new int[3]; a[3] = 1;", /The counter went to 3; the last position is 2/);
      await crash("String word = null; System.out.println(word.length());", /word is null/);
      await crash("Integer.parseInt(\"3,5\");", /"3,5" is not a number/);
    });
    await check("completion: members, variables, imports, keywords", async () => {
      await write(p, main("List<String> names = new ArrayList<>();\n    names.|"));
      await p.keyboard.type("ad");
      assert.ok((await list(p)).slice(0, 2).every(l => /^add(First|Last|All)?\(/.test(l)));
      await p.waitForSelector(".cm-completionInfo .about p");
      await picture(p, "complete");
      await p.waitForTimeout(100); // the editor ignores Enter right after the list has opened
      await p.keyboard.press("Enter");
      await p.keyboard.type("\"Ada\"");
      assert.match(await code(p), /names\.add\("Ada"\)/);
      await write(p, "public class Main {\n  int score;\n  void go(int speed) {\n    int size = 1;\n    |\n  }\n}\n");
      await p.keyboard.type("s");
      const names = await list(p);
      assert.ok(names.indexOf("size") >= 0 && names.indexOf("speed") >= 0 && names.indexOf("score") >= 0 && names.indexOf("size") < 4, names.slice(0, 8).join());
      await p.keyboard.press("Escape");
      await p.keyboard.type("canner = new Scan");
      assert.ok((await list(p))[0] === "Scanner");
      await p.waitForTimeout(150);
      await p.keyboard.press("Enter");
      assert.match(await code(p), /^import java\.util\.Scanner;/);
      assert.match(await code(p), /new Scanner\(\)/);
    });
    await check("nothing is offered in strings, comments and numbers", async () => {
      for (const body of ["String s = \"|\";", "// |", "double d = 1|;"]) {
        await write(p, main(body));
        await p.keyboard.type(body.includes("1") ? ".5" : "ab");
        await p.waitForTimeout(350);
        assert.equal(await p.locator(".cm-tooltip-autocomplete").count(), 0, body);
      }
    });
    await check("the name below the mouse, and Ctrl+click to its declaration", async () => {
      await write(p, "public class Main {\n  /* */\n  int count(int step) { return step; }\n  void go() { count(1); }\n}\n");
      await p.waitForTimeout(300);
      const word = await p.evaluate(() => {
        const line = [...document.querySelector("codebude-ide").shadowRoot.querySelectorAll(".cm-line")][3], walk = document.createTreeWalker(line, 4);
        for (let n; (n = walk.nextNode());) if (n.data.includes("count")) {
          const r = document.createRange();
          r.setStart(n, n.data.indexOf("count") + 1);
          r.setEnd(n, n.data.indexOf("count") + 3);
          const b = r.getBoundingClientRect();
          return [b.x, b.y + b.height / 2];
        }
      });
      await p.mouse.move(...word);
      await p.waitForSelector(".cm-tooltip-hover .about");
      assert.match(await p.textContent(".cm-tooltip-hover .about code"), /^int count\(int step\)$/);
      await p.keyboard.down("Control");
      await p.mouse.click(...word);
      await p.keyboard.up("Control");
      await p.waitForFunction(() => {
        const s = document.querySelector("codebude-ide").shadowRoot.querySelector(".cm-activeLine");
        return s?.textContent.includes("int count");
      });
    });
  })(),
  (async () => {
    const p = await open("game", "de-DE"), files = await p.evaluate(() => document.querySelector("codebude-ide").files), sprite = Object.keys(files).find(f => /extends Sprite/.test(files[f]));
    await check("Scratch for Java: methods with their description in German", async () => {
      const text = files[sprite], end = text.lastIndexOf("}"), at = /void run\(\)[^{]*\{/.exec(text);
      await write(p, text.slice(0, at.index + at[0].length) + "\n    this.|\n" + text.slice(at.index + at[0].length), sprite);
      await p.keyboard.type("mov");
      assert.match((await list(p))[0], /^move\(double steps\)$/);
      await p.waitForSelector(".cm-completionInfo .about p");
      assert.match(await p.textContent(".cm-completionInfo"), /Bewegt die Figur/);
      await picture(p, "scratch");
      await p.waitForTimeout(100);
      await p.keyboard.press("Enter");
      await p.keyboard.type("7");
      assert.match(await code(p, sprite), /this\.move\(7\);/);
    });
    await check("between the methods: those that can be replaced", async () => {
      const text = files[sprite], end = text.lastIndexOf("}");
      await write(p, text.slice(0, end) + "\n  |\n}\n", sprite);
      await p.keyboard.type("whenKeyP");
      assert.match((await list(p))[0], /^whenKeyPressed\(KeyCode/);
      await p.waitForTimeout(100);
      await p.keyboard.press("Enter");
      assert.match(await code(p, sprite), /  @Override\n  public void whenKeyPressed\(KeyCode \w+\) \{\n    \n  \}/);
    });
    await check("the reference: search, insert", async () => {
      await p.click("[data-view=reference]");
      await p.fill("#reference input", "mauszeiger");
      const n = await p.locator("#reference .entry").count();
      assert.ok(n > 0 && n < 20, String(n));
      await p.fill("#reference input", "sprite turnleft");
      assert.match(await p.locator("#reference .entry code").first().textContent(), /^void turnLeft\(double/);
      await picture(p, "reference");
      await p.locator("#reference .entry button").first().click();
      assert.match(await code(p, sprite), /this\.turnLeft\(/);
    });
    await check("errors in German", async () => {
      await write(p, "public class Main { void f() { int x = 1 } }");
      await p.waitForSelector("#problems li:has-text('Semikolon')");
      await picture(p, "german");
    });
  })(),
]);
await check("no errors in the page", async () => assert.deepEqual(problems, []));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

// node playground/input-test.mjs [webkit]: programs that wait for a line in the console. WebKit (Safari) needs its libraries, see webkit.mjs.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0);
let failed = 0;
const main = body => `import java.util.*;\npublic class Main {\n  static int twice(Scanner in) { return 2 * in.nextInt(); }\n  public static void main(String[] args) {\n    ${body}\n  }\n}\n`;
/** [name, code, what is typed (null: Ctrl+D), output] */
const CASES = [
  ["lines, also empty ones", "Scanner in = new Scanner(System.in); String a = in.nextLine(), b = in.nextLine(), c = in.nextLine(); System.out.println(a + \"|\" + b + \"|\" + c);", ["Ada L", "", " x"], "Ada L\n\n x\nAda L|| x\n"],
  ["numbers, several in a line, and the rest of it", "Scanner in = new Scanner(System.in); int a = twice(in), b = in.nextInt(); double d = in.nextDouble(); String r = in.nextLine(), n = in.nextLine(); System.out.println(a + b + \" \" + d + \" [\" + r + \"] \" + n);", ["3 4", "2.5 rest", "end"], "3 4\n2.5 rest\nend\n10 2.5 [ rest] end\n"],
  ["asking again after a wrong number", "Scanner in = new Scanner(System.in); while (!in.hasNextInt()) { System.out.println(\"no: \" + in.next()); } System.out.println(in.nextInt() + 1);", ["abc", "41"], "abc\nno: abc\n41\n42\n"],
  ["until the input ends", "Scanner in = new Scanner(System.in); int sum = 0; while (in.hasNextLine()) sum += in.nextLine().length(); System.out.println(sum);", ["ab", "", "cde", null], "ab\n\ncde\n5\n"],
  ["IO.readln in an object of its own", "String n = IO.readln(\"Name: \"); System.out.println(\"Hi \" + n);", ["Bo"], "Name: Bo\nHi Bo\n"],
  ["in a constructor and a method of an object", "class P { String n; P(Scanner in) { n = in.nextLine(); } String more(Scanner in) { return n + in.next(); } } Scanner in = new Scanner(System.in); System.out.println(new P(in).more(in));", ["a", "b"], "a\nb\nab\n"],
  ["a Scanner for text does not ask", "Scanner in = new Scanner(\"1 2\\nx\"); System.out.println(in.nextInt() + in.nextInt()); in.nextLine(); System.out.println(in.hasNextLine() + in.nextLine() + in.hasNextLine());", [], "3\ntruexfalse\n"],
  ["input in a try, and what is missing at the end", "Scanner in = new Scanner(System.in); try { in.nextLine(); } catch (NoSuchElementException e) { System.out.println(\"over\"); }", [null], "over\n"],
];
await Promise.all([process.argv[2] === "webkit" ? webkit : chromium].map(async kind => {
  const browser = await kind.launch(), p = await (await browser.newContext({ locale: "en-US" })).newPage(), name = kind.name();
  p.setDefaultTimeout(8000);
  p.on("dialog", d => { failed++; console.log(`FAILED  ${name}: a dialog`); d.dismiss(); });
  p.on("pageerror", e => { failed++; console.log(`FAILED  ${name}: ${e.message}`); });
  await p.goto(`http://127.0.0.1:${server.address().port}/app/`);
  await p.waitForSelector("html[data-ready]");
  await p.evaluate(async () => {
    await import("./standalone/codebude-ide.js");
    document.body.innerHTML = "";
    const ide = document.createElement("codebude-ide");
    ide.setAttribute("libraries", "");
    document.body.append(ide);
  });
  const state = () => p.evaluate(() => document.querySelector("codebude-ide").state), input = p.locator("#console .asked"), run = async code => {
    await p.evaluate(code => { const i = document.querySelector("codebude-ide"); i.stop(); i.open({ files: { "Main.java": code } }); }, code);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
    await p.evaluate(() => document.querySelector("codebude-ide").run());
  }, over = () => p.waitForFunction(() => { const { running, busy } = document.querySelector("codebude-ide").state; return !running && !busy; });
  const check = async (what, job) => {
    try {
      await job();
      console.log(`ok      ${name}: ${what}`);
    } catch (e) {
      failed++;
      console.log(`FAILED  ${name}: ${what}\n${String(e.stack).split("\n").slice(0, 8).join("\n")}\n${JSON.stringify((await state()).console)}`);
    }
  };
  for (const [what, code, typed, wanted] of CASES) await check(what, async () => {
    await run(main(code));
    for (const line of typed) {
      await input.waitFor();
      if (line === null) await input.press("Control+d");
      else {
        // it has the keyboard by itself
        await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.activeElement?.className === "asked");
        await p.keyboard.type(line);
        await p.keyboard.press("Enter");
      }
      await input.waitFor({ state: "detached" }).catch(() => { }); // the next one may be there already
    }
    await over();
    assert.equal((await state()).console, wanted);
  });
  await check("stopping while it waits", async () => {
    await run(main("new Scanner(System.in).nextLine(); System.out.println(\"never\");"));
    await input.waitFor();
    await p.evaluate(() => document.querySelector("codebude-ide").stop());
    assert.equal(await input.count(), 0);
    assert.equal((await state()).console, "");
  });
  await check("step by step over a line that asks", async () => {
    await run(main("Scanner in = new Scanner(System.in);\n    int a = in.nextInt();\n    System.out.println(a);\n    a++;"));
    await input.waitFor();
    await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.stop(); i.setBreakpoints({ "Main.java": [6] }); return i.run(); });
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.paused);
    await p.evaluate(() => document.querySelector("codebude-ide").resume("over"));
    await input.fill("7");
    await input.press("Enter");
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.paused);
    assert.match(`${(await state()).status} ${await p.evaluate(() => document.querySelector("codebude-ide").session.variables(0).map(v => v.name + v.text).join())}`, /line 7.*a7/);
    await p.evaluate(() => { const i = document.querySelector("codebude-ide"); i.setBreakpoints({}); i.resume(); });
    await over();
    assert.equal((await state()).console, "7\n7\n");
  });
  await browser.close();
}));
server.close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);

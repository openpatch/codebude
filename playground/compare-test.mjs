// node playground/compare-test.mjs [folder for pictures, or -] [only] [type]: a drawing beside its template, for all types that draw.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const ide = "document.querySelector('codebude-ide')", TURTLE = c => `from turtle import *\nspeed(0)\nhideturtle()\ncolor("${c}")\nbegin_fill()\nfor i in range(4):\n    forward(100)\n    left(90)\nend_fill()\n`;
const FIGURE = c => `import org.openpatch.scratch.*;\n\npublic class Main extends Window {\n  public Main() {\n    super(400, 300);\n    this.setStage(new Room());\n  }\n  public static void main(String[] args) { new Main(); }\n}\nclass Room extends Stage {\n  public Room() {\n    this.setColor(${c});\n  }\n}\n`;
/** type: [file, what is right, what is nearly right, something else]. */
const cases = {
  scratch: ["Main.java", FIGURE("0, 120, 255"), null, FIGURE("255, 255, 0")],
  python: ["main.py", TURTLE("red"), TURTLE("red").replace("100", "101"), "from turtle import *\ncircle(20)\nhideturtle()\n"],
  p5: ["sketch.js", "function setup() {\n  createCanvas(300, 200);\n  background(255);\n  fill(255, 0, 0);\n  for (let i = 0; i < 5; i++) circle(random(300), random(200), 60);\n}\n", null, "function setup() {\n  createCanvas(300, 200);\n  background(255);\n  fill(0, 0, 255);\n  square(10, 10, 40);\n}\n"],
  web: ["index.html", "<!doctype html><body style=\"margin: 0\"><h1 style=\"background: red; color: white; height: 80px\">Hello</h1>", null, "<!doctype html><body><p>Hello"],
  openscad: ["main.scad", "color(\"red\") cube([20, 10, 5]);\n", null, "sphere(4);\n"],
  pythonscad: ["main.py", "from pythonscad import *\ncube([20, 10, 5]).color('red').show()\n", null, "from pythonscad import *\nsphere(4).show()\n"],
};
const wanted = process.argv[4];
const types = await Promise.all(Object.keys(cases).filter(t => !wanted || t === wanted).map(async t => [t, await open(t)]));
const result = p => p.waitForFunction(() => document.querySelector("codebude-ide").state.compare, null, { timeout: 25000 }).then(r => r.jsonValue()).catch(async () => assert.fail(`no result: ${await p.evaluate(`JSON.stringify(${ide}.state)`)}`));
const mode = (p, name) => p.locator(name === "yours" ? '#views :is([data-view="stage"], [data-compare="yours"])' : `#views [data-compare="${name}"]`);
const prepare = async ([type, tools], p, files, compare, options = {}) => {
  await tools.start(p, files, { run: false, ...options });
  await p.evaluate(([files, compare]) => {
    window.told = [];
    document.querySelector("codebude-ide").addEventListener("codebude-compare", e => told.push(e.detail));
    document.querySelector("codebude-ide").open({ files, compare });
  }, [files, compare]);
  await p.locator("#compare .compare-view canvas").waitFor();
};
const run = p => p.evaluate(`void ${ide}.run()`);

const jobs = types.map(([type, tools]) => {
  const [file, right, nearly, wrong] = cases[type], me = [type, tools];
  return [tools, [
    [`${type}: the template first, then the score, right and wrong`, async p => {
      await prepare(me, p, { [file]: wrong }, { solution: { [file]: right } });
      assert.equal(await mode(p, "target").getAttribute("aria-pressed"), "true");
      assert.ok(await p.locator("#stage").isHidden());
      await tools.shot(p, `compare-${type}-template`);
      assert.ok(await p.evaluate(() => { const v = document.querySelector("codebude-ide").shadowRoot.getElementById("views"); return v.scrollWidth <= v.clientWidth; }), "a tab is cut off");
      await run(p);
      const bad = await result(p);
      assert.ok(!bad.isSolved && bad.score < 95, JSON.stringify(bad));
      assert.equal(await mode(p, "yours").getAttribute("aria-pressed"), "true");
      assert.ok(await p.locator("#stage").isVisible());
      await tools.shot(p, `compare-${type}-yours`);
      await mode(p, "both").click();
      assert.ok(await p.locator("#stage").isHidden());
      assert.equal(await p.locator('#views [aria-pressed="true"]').count(), 1);
      await p.locator("#compare input[type=range]").fill("30");
      await tools.shot(p, `compare-${type}-split`);
      await p.locator("#compare input[type=checkbox]").check();
      await p.locator("#compare canvas.differences").waitFor();
      await tools.shot(p, `compare-${type}-differences`);
      await mode(p, "yours").click();
      assert.ok(await p.locator("#stage").isVisible() && await p.locator("#compare").isHidden());
      await p.evaluate(([file, text]) => document.querySelector("codebude-ide").open({ files: { [file]: text }, compare: { solution: { [file]: text } } }), [file, right]);
      await p.locator("#compare .compare-view canvas").waitFor();
      await run(p);
      const good = await result(p);
      assert.ok(good.isSolved && good.score > 99.5, JSON.stringify(good));
      await tools.shot(p, `compare-${type}-solved`);
      assert.equal(await p.evaluate(() => told.at(-1).isSolved), true);
      if (nearly) {
        await p.evaluate(([file, text]) => document.querySelector("codebude-ide").setFile(file, text), [file, nearly]);
        const { score } = await p.evaluate(`${ide}.compare()`);
        assert.ok(score > 90 && score < 100, `${score}`);
      }
    }],
    [`${type}: a picture as template, made from the solution; compact`, async p => {
      await tools.start(p, { [file]: right }, { run: false });
      const picture = await p.evaluate(async () => Array.from(await document.querySelector("codebude-ide").drawing()));
      assert.ok(picture.length > 500);
      await tools.start(p, { [file]: right }, { run: false, layout: "compact", lang: "de" });
      await p.evaluate(([files, bytes]) => document.querySelector("codebude-ide").open({ files, compare: { picture: new Uint8Array(bytes) } }), [{ [file]: right }, picture]);
      await p.locator("#compare .compare-view canvas").waitFor();
      await run(p);
      const { isSolved, score } = await result(p);
      assert.ok(isSolved && score > 99.5, `${score}`);
      await p.locator("#score.solved", { hasText: "Geschafft" }).waitFor();
      await tools.shot(p, `compare-${type}-compact-yours`);
      await mode(p, "both").click();
      await tools.shot(p, `compare-${type}-compact-both`);
      // as narrow as in a page of a Hyperbook
      for (const width of ["860px", "980px"]) for (const which of ["yours", "both"]) {
        await p.evaluate(w => { document.querySelector("codebude-ide").style.width = w; }, width);
        await mode(p, which).click();
        assert.ok(await p.evaluate(() => { const r = document.querySelector("codebude-ide").shadowRoot, v = r.getElementById("views"), h = r.getElementById("head"); return v.scrollWidth <= v.clientWidth && h.scrollWidth <= h.clientWidth; }), "a tab is cut off at " + width);
      }
      // low and narrow: nothing is cut off
      await p.evaluate(() => { const e = document.querySelector("codebude-ide"); e.style.height = "380px"; e.style.width = "720px"; });
      await mode(p, "target").click();
      await tools.shot(p, `compare-${type}-compact`);
      const cut = await p.evaluate(() => {
        const r = document.querySelector("codebude-ide").shadowRoot, all = r.getElementById("results").getBoundingClientRect(), head = r.getElementById("head"), at = r.querySelector("#compare canvas").getBoundingClientRect();
        return [at.height > 80, at.top >= all.top, at.bottom <= all.bottom, head.scrollWidth <= head.clientWidth, Math.abs(at.width / at.height - r.querySelector("#compare canvas").width / r.querySelector("#compare canvas").height) < .05];
      });
      assert.deepEqual(cut, [true, true, true, true, true]);
    }],
  ]];
});
if (jobs.length > 1) {
  console.log("give a type as third argument: " + Object.keys(cases).join(", "));
  process.exit(1);
}
await jobs[0][0].all(jobs[0][1], 2);

// node playground/p5-test.mjs [folder for pictures, or -] [only]: p5.js: sketches, following what is typed, several files, pages of one's own, mistakes, completion, ZIP.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open } from "./ide-parts.mjs";

const { start, printed, shot, state, all } = await open("p5");
const ide = "document.querySelector('codebude-ide')", frame = p => p.frameLocator("codebude-ide iframe").last(), set = (p, file, text) => p.evaluate(([file, text]) => document.querySelector("codebude-ide").setFile(file, text), [file, text]);
/** The colour of a point of the sketch. */
const point = (p, x, y) => frame(p).locator("canvas").evaluate((c, [x, y]) => [...c.getContext("2d").getImageData(x * c.width / c.clientWidth, y * c.height / c.clientHeight, 1, 1).data].slice(0, 3).join(), [x, y]);
const is = async (p, x, y, colour) => {
  let found;
  for (let i = 0; i < 60; i++) {
    if ((found = await point(p, x, y).catch(() => null)) === colour) return;
    await p.waitForTimeout(100);
  }
  assert.fail(`${found} and not ${colour} at ${x}, ${y}`);
};
const complete = async (p, text, label) => {
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.type(text);
  await p.locator(".cm-tooltip-autocomplete li", { hasText: label }).first().waitFor({ timeout: 5000 }).catch(async () => assert.fail(`${label}: ${await p.locator(".cm-tooltip-autocomplete").innerText().catch(() => "nothing")}`));
};
const problem = (p, title) => p.locator(`#problems button:has-text(${JSON.stringify(title)})`).waitFor({ state: "attached" }).catch(async () => assert.fail(`${title}: ${await p.locator("#problems").textContent()}`));

await all([
  ["a sketch, print, follows what is typed", async p => {
    await start(p, { "sketch.js": "function setup() {\n  createCanvas(300, 200);\n  print(\"ready\", 2);\n}\nfunction draw() {\n  background(255, 0, 0);\n  if (frameCount > 5) { fill(0, 0, 255); circle(150, 100, 80); }\n}\n" });
    await is(p, 150, 100, "0,0,255");
    await is(p, 5, 5, "255,0,0");
    await printed(p, "ready 2");
    assert.equal(await p.locator("codebude-ide .browser-bar").count(), 0, "no address bar");
    await shot(p, "p5-sketch");
    await set(p, "sketch.js", "function setup() {\n  createCanvas(300, 200);\n  background(0, 255, 0);\n}\n");
    await is(p, 150, 100, "0,255,0");
  }],
  ["mouse and keys", async p => {
    await start(p, { "sketch.js": "let c = 0;\nfunction setup() { createCanvas(300, 200); }\nfunction draw() { background(c, 0, 0); }\nfunction mousePressed() { c = 255; }\nfunction keyPressed() { print(\"key\", key); }\n" });
    await is(p, 5, 5, "0,0,0");
    await frame(p).locator("canvas").click();
    await is(p, 5, 5, "255,0,0");
    await p.keyboard.press("a");
    await printed(p, "key a");
  }],
  ["without setup, several files, pictures, pages of one's own", async p => {
    const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAUCAIAAAA7jDsBAAAAFUlEQVR4nGNQcDiABzGMSo9KU0saAAtc4QGbfPpfAAAAAElFTkSuQmCC";
    await start(p, { "sketch.js": "background(0, 0, 255);" });
    await is(p, 5, 5, "0,0,255");
    await start(p, { "sketch.js": "let ball, dot;\nasync function setup() {\n  dot = await loadImage(\"img/dot.png\");\n  createCanvas(200, 200);\n  ball = new Ball();\n  background(255);\n  ball.show();\n  print(dot.width, dot.height);\n}\n", "ball.js": "class Ball { show() { noStroke(); fill(255, 0, 0); square(50, 50, 100); } }\n" }, { assets: { "img/dot.png": DOT } });
    await is(p, 100, 100, "255,0,0");
    await printed(p, "10 20");
    await start(p, { "index.html": "<!doctype html><body><h1>My page</h1><main></main><script src=\"https://cdn.jsdelivr.net/npm/p5@1.9.0/lib/p5.min.js\"></script><script src=\"sketch.js\"></script></body>", "sketch.js": "function setup() { createCanvas(100, 100); background(255, 0, 0); }\n" });
    await is(p, 50, 50, "255,0,0");
    assert.equal(await frame(p).locator("h1").innerText(), "My page");
    await p.evaluate(() => document.querySelector("codebude-ide").setFile("sketch.js", "async function setup() { await loadImage('no.png'); }"));
    await printed(p, "no.png");
  }],
  ["mistakes", async p => {
    await start(p, { "sketch.js": "function setup() {\n  createCanvas(100, 100);\n}\nfunction draw() {\n  circel(50, 50, 10);\n}\n" });
    await printed(p, "circel");
    await printed(p, "sketch.js:5");
    await set(p, "sketch.js", "let cat;\nfunction preload() {\n  cat = loadImage(\"cat.png\");\n}\nfunction setup() {\n  createCanvas(100, 100);\n}\n");
    await problem(p, "p5.js 2 has no preload()");
    await shot(p, "p5-mistake");
    await set(p, "sketch.js", "function setup() {\n  createCanvas(100, 100;\n}\n");
    await p.locator("#problems button").first().waitFor({ state: "attached" });
  }],
  ["completion", async p => {
    await start(p, { "sketch.js": "let place = createVector(1, 2);\n" }, { run: false });
    await complete(p, "ellip", "ellipse");
    await shot(p, "p5-completion");
    await p.keyboard.press("Escape");
    await complete(p, "\nplace.no", "normalize");
    await p.keyboard.press("Escape");
    await complete(p, "\ndocument.quer", "querySelector");
  }],
  ["a ZIP runs without Codebude and comes back as a sketch", async p => {
    await start(p, { "sketch.js": "function setup() { createCanvas(100, 100); background(255, 0, 0); }\n" });
    const [file] = await Promise.all([p.waitForEvent("download"), p.evaluate(`${ide}.command("export")`)]), bytes = [...fs.readFileSync(await file.path())];
    const back = await p.evaluate(async bytes => {
      const { unzip, toProject } = await import("/app/standalone/codebude-ide.js");
      const all = await unzip(new Uint8Array(bytes)), project = toProject(all);
      return { all: all.map(f => f[0]).sort(), project: { libraries: project.libraries, files: Object.keys(project.files) } };
    }, bytes);
    assert.deepEqual(back, { all: ["index.html", "p5.min.js", "sketch.js"], project: { libraries: ["p5"], files: ["sketch.js"] } });
    assert.equal((await state(p)).console, "");
  }],
]);

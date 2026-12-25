// node playground/python-test.mjs [folder for pictures, or -] [only]: Python projects: programs, input, debugger, turtle, pygame, matplotlib, tests, help with the code, and that they are shut in.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const { start, run, state, printed, ended, line, example, shot, context, all } = await open("python");
const evaluate = (p, f, arg) => p.evaluate(`(${f})(document.querySelector("codebude-ide"), ${JSON.stringify(arg ?? null)})`);
/** The colours in the picture of the program: { "255,0,0": count }. */
const colours = p => p.evaluate(async () => {
  const from = document.querySelector("codebude-ide").shadowRoot.querySelector("#stage canvas");
  if (!from) return {};
  const c = document.createElement("canvas"), g = c.getContext("2d");
  Object.assign(c, { width: from.width, height: from.height });
  g.drawImage(from, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, all = { size: `${c.width}x${c.height}` };
  for (let i = 0; i < d.length; i += 4) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; all[k] = (all[k] ?? 0) + 1; }
  return all;
});

await all([
  ["output, input, files, modules of the project", async p => {
    await start(p, { "main.py": `import helper, sys
from pack.inner import two
print("Hello", helper.name, two(), sep="-", end="!\\n")
print("to err", file=sys.stderr)
name = input("Name? ")
age = int(input())
print(f"{name} is {age + 1}")
with open("out.txt", "w") as f: f.write("written\\nlines")
print(open("notes.txt").read().strip(), [l.strip() for l in open("out.txt")])
`, "helper.py": `name = "Ada"`, "pack/__init__.py": "", "pack/inner.py": "def two(): return 2\n", "notes.txt": "a note\n" });
    await printed(p, "Hello-Ada-2!\nto err\nName? ");
    await line(p, "Bo");
    await line(p, "41");
    await printed(p, "Name? Bo\n41\nBo is 42\na note ['written', 'lines']\n");
    await ended(p);
    await p.click('[data-path="out.txt"]');
    await p.locator("#preview:has-text('written')").waitFor();
    // again, from the beginning
    await run(p);
    await printed(p, "Name? ");
    await evaluate(p, i => i.stop());
    await ended(p, "Stopped");
  }],
  ["much output and a loop without an end can be stopped", async p => {
    await start(p, { "main.py": "import time\nt = time.time()\nn = 0\nwhile time.time() - t < 1: n += 1\nprint('counted', n > 10000)\ntime.sleep(1)\nwhile True:\n    print('x' * 50)\n" });
    await printed(p, "counted True");
    await printed(p, "xxx");
    await p.waitForTimeout(700);
    await evaluate(p, i => i.stop());
    await ended(p, "Stopped");
  }],
  ["errors: place, words for beginners, chains of calls", async p => {
    await start(p, { "main.py": `def half(n):\n    return 10 / n\n\nprint("go")\nhalf(0)\n` });
    await ended(p, "Stopped by an error");
    await printed(p, "ZeroDivisionError: division by zero");
    await printed(p, "Nothing can be divided by 0");
    await p.click("#console .place:has-text('main.py:2')");
    assert.equal(await evaluate(p, i => i.cursor.line), 2);
    await evaluate(p, i => i.setFile("main.py", "import sys\nprint('bye')\nsys.exit()\n"));
    await run(p);
    await ended(p);
    await evaluate(p, i => i.setFile("main.py", "def f(n): return f(n + 1)\nf(0)\n"));
    await run(p);
    await printed(p, "RecursionError");
  }],
  ["checks: names, colons, brackets, missing imports, and their corrections", async p => {
    await start(p, { "main.py": "total = 5\nprint(totl)\n" }, { run: false });
    const errors = async n => p.waitForFunction(n => document.querySelector("codebude-ide").state.errors === n, n);
    await errors(1);
    await p.locator("#problems:has-text('Did you mean total?')").waitFor();
    for (const [code, title, n = 1] of [["if True\n    print(1)\n", "colon missing"], ["print((1)\n", "is not closed"], ["print(random.random())\n", "has to be imported"], ["def f():\nprint(1)\n", "indented part is missing"], ["import tkinter\n", "no module tkinter"], ["import nump\n", "no module nump"], ["x = 5\nif x = 5:\n    pass\n", "two equals"], ["class A:\n    def f(self):\n        return self.x\nimport math, numpy as np\nfrom math import *\nprint(sin(1), np.pi)\n", "", 0]]) {
      await evaluate(p, (i, c) => i.setFile("main.py", c), code);
      if (n) await p.locator(`#problems:has-text("${title}")`).waitFor();
      else await p.locator("#problems .none").waitFor();
    }
    await evaluate(p, (i, c) => i.setFile("main.py", c), "for i in range(3)\n    print(i)\n");
    await errors(1);
    await p.hover(".cm-lintRange-error, .cm-lintPoint-error");
    await p.click(".cm-diagnosticAction:has-text('Add the colon')");
    await errors(0);
    assert.equal(await evaluate(p, i => i.files["main.py"]), "for i in range(3):\n    print(i)\n");
  }],
  ["debugger: breakpoints, steps, variables, changing them, objects, classes", async p => {
    await start(p, { "main.py": `class Dog:
    def __init__(self, name):
        self.name = name
        self.friend = None

def add(a, b):
    c = a + b
    return c

rex = Dog("Rex")
bo = Dog("Bo")
rex.friend = bo
total = 0
for i in range(3):
    total = add(total, i)
print("total", total)
` }, { run: false });
    await evaluate(p, i => i.setBreakpoints({ "main.py": [15] }));
    await run(p);
    const paused = line => p.waitForFunction(l => { const s = document.querySelector("codebude-ide").session; return s?.paused && s.stack[0].line === l; }, line).catch(async () => assert.fail(`not paused in ${line}: ${JSON.stringify(await state(p))} ${await evaluate(p, i => i.session?.stack?.[0]?.line)}`));
    const values = () => evaluate(p, i => Object.fromEntries(i.session.variables(0).map(v => [v.name, v.text])));
    await paused(15);
    const v = await values();
    assert.equal(v.total, "0");
    assert.equal(v.i, "0");
    await evaluate(p, i => { i.view = "objects"; });
    await p.locator("#diagram:has-text('rex : Dog')").waitFor();
    await p.locator("#diagram:has-text('Bo')").waitFor();
    await shot(p, "python-objects");
    await evaluate(p, i => i.resume("into"));
    await paused(7);
    assert.deepEqual(await evaluate(p, i => i.session.stack.map(s => s.name)).then(s => s.length), 2);
    await evaluate(p, i => i.resume("over"));
    await paused(8);
    await evaluate(p, i => i.resume("out"));
    await paused(14).catch(() => paused(15));
    await evaluate(p, i => { i.setBreakpoints({}); });
    await p.locator("#variables tr:has-text('total') input").fill("100");
    await p.locator("#variables tr:has-text('total') input").press("Enter");
    await p.waitForFunction(() => document.querySelector("codebude-ide").session.variables(0).find(v => v.name === "total").text === "100");
    await evaluate(p, i => i.resume());
    await printed(p, "total 10");
    await ended(p);
    await evaluate(p, i => { i.view = "classes"; });
    await p.locator("#diagram:has-text('- name')").or(p.locator("#diagram:has-text('+ name')")).waitFor();
    // pausing somewhere in a long loop
    await evaluate(p, i => i.setFile("main.py", "n = 0\nwhile n >= 0:\n    n += 1\n"));
    await run(p);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.running);
    await p.waitForTimeout(1000);
    await evaluate(p, i => i.pause());
    await p.waitForFunction(() => document.querySelector("codebude-ide").session?.paused);
    // lines that ran before: steps, and breakpoints that are set meanwhile
    const n = async () => Number((await values()).n), before = await n();
    for (let i = 0; i < 4; i++) {
      await evaluate(p, i => i.resume("over"));
      await p.waitForFunction(() => document.querySelector("codebude-ide").session?.paused);
    }
    assert.equal(await n(), before + 2);
    await evaluate(p, i => i.resume());
    await p.waitForTimeout(300);
    assert.equal((await state(p)).paused, false);
    await evaluate(p, i => i.setBreakpoints({ "main.py": [3] }));
    await paused(3);
    assert.ok(await n() > before + 100);
    await evaluate(p, i => i.stop());
    // while it waits
    await evaluate(p, i => { i.setBreakpoints({}); i.setFile("main.py", "import time\nprint('on')\nfor i in range(100):\n    time.sleep(5)\n    print(i)\n"); });
    await run(p);
    await printed(p, "on");
    await evaluate(p, i => i.pause());
    await paused(5);
    await evaluate(p, i => i.stop());
  }],
  ["turtle: drawing, keys, clicks, timers", async p => {
    await start(p, { "main.py": `import turtle
s = turtle.Screen()
s.setup(400, 300)
s.bgcolor("yellow")
t = turtle.Turtle()
t.color("red")
t.pensize(10)
t.speed(0)
t.forward(100)
print("drawn", t.pos())
def right():
    t.forward(20)
    print("key", t.xcor())
s.onkey(right, "Right")
s.onkeypress(lambda: print("a"), "a")
s.onclick(lambda x, y: print("click", round(x), round(y)))
s.ontimer(lambda: print("timer"), 300)
s.listen()
turtle.mainloop()
` });
    await printed(p, "drawn (100.00,0.00)");
    await printed(p, "timer");
    const c = await colours(p);
    assert.ok(c["255,0,0"] > 500 && c["255,255,0"] > 50000, JSON.stringify(Object.entries(c).slice(0, 5)));
    const canvas = p.locator("#stage canvas"), box = await canvas.boundingBox();
    await canvas.click({ position: { x: box.width / 2 + 50, y: box.height / 2 - 50 } });
    await printed(p, "click ");
    await p.keyboard.press("ArrowRight");
    await printed(p, "key 120");
    await p.keyboard.press("a");
    await shot(p, "python-turtle");
    assert.equal((await state(p)).running, true);
    await evaluate(p, i => i.stop());
    await ended(p, "Stopped");
  }],
  ["pygame: frames, keys, mouse, clock, text", async p => {
    await start(p, { "main.py": `import pygame
pygame.init()
screen = pygame.display.set_mode((320, 240))
pygame.display.set_caption("Game")
clock = pygame.time.Clock()
font = pygame.font.SysFont(None, 24)
x, frames, running = 10, 0, True
while running:
    for e in pygame.event.get():
        if e.type == pygame.QUIT: running = False
        if e.type == pygame.KEYDOWN: print("down", pygame.key.name(e.key), e.unicode)
        if e.type == pygame.MOUSEBUTTONDOWN: print("mouse", e.pos, e.button)
        if e.type == pygame.KEYDOWN and e.key == pygame.K_ESCAPE: running = False
    if pygame.key.get_pressed()[pygame.K_RIGHT]: x += 2
    screen.fill((0, 0, 255))
    pygame.draw.rect(screen, (255, 0, 0), (x, 20, 50, 50))
    screen.blit(font.render("Hi", True, "white"), (100, 100))
    pygame.display.flip()
    clock.tick(60)
    frames += 1
    if frames == 30: print("fps", clock.get_fps() > 30)
print("over", x > 10)
pygame.quit()
` });
    await printed(p, "fps ");
    const c = await colours(p);
    assert.equal(c.size, "320x240");
    assert.equal(c["255,0,0"], 2500);
    const canvas = p.locator("#stage canvas"), box = await canvas.boundingBox();
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await p.waitForFunction(() => /mouse \((159|160), (119|120)\) 1/.test(document.querySelector("codebude-ide").state.console));
    await p.keyboard.down("ArrowRight");
    await printed(p, "down right");
    await p.waitForTimeout(300);
    await p.keyboard.up("ArrowRight");
    await p.keyboard.press("a");
    await printed(p, "down a a");
    await shot(p, "python-pygame");
    await p.keyboard.press("Escape");
    await printed(p, "over True");
    await ended(p);
    assert.match(await evaluate(p, i => i.picture()), /^data:image\/jpeg/);
  }],
  ["matplotlib, pandas, numpy, PIL", async p => {
    await start(p, { "main.py": `import pandas as pd
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image
t = pd.read_csv("data.csv")
print(t["n"].sum(), np.arange(3).sum())
Image.new("RGB", (4, 4), "red").save("red.png")
plt.bar(t["name"], t["n"], color="red")
plt.title("Counts")
plt.show()
print("shown")
plt.savefig("plot.png")
`, "data.csv": "name,n\na,3\nb,4\n" });
    await printed(p, "7 3");
    await printed(p, "shown");
    await ended(p);
    const c = await colours(p);
    assert.ok(c["255,0,0"] > 1000, JSON.stringify(c).slice(0, 200));
    await shot(p, "python-plot");
    await p.locator('[data-path="plot.png"]').waitFor();
  }],
  ["tests: functions, classes, unittest, hidden ones", async p => {
    await start(p, { "main.py": "def double(n):\n    return n * 2\n\nif __name__ == '__main__':\n    print(double(2))\n", "test_double.py": `from main import double
import unittest

def test_two():
    assert double(2) == 4

def test_wrong():
    """Three doubled"""
    assert double(3) == 7, "should be seven"

def test_breaks():
    double(None)

class TestMore:
    def setup_method(self):
        self.n = 5
    def test_five(self):
        print("in five")
        assert double(self.n) == 10

class Old(unittest.TestCase):
    def test_equal(self):
        self.assertEqual(double(1), 3)
` }, { run: false });
    await evaluate(p, i => i.test());
    await ended(p);
    const { tests } = await state(p);
    assert.deepEqual(tests.map(t => [t.suite, t.test, t.state]), [["test_double", "test_two", "passed"], ["test_double", "test_wrong", "failed"], ["test_double", "test_breaks", "error"], ["TestMore", "test_five", "passed"], ["Old", "test_equal", "failed"]], JSON.stringify(tests));
    await shot(p, "python-tests");
    await run(p);
    await printed(p, "4");
  }],
  ["help: completion, description, going to a name, renaming in all files", async p => {
    await start(p, { "main.py": "from animal import Animal\nimport turtle\nimport random\n\nrex = Animal('Rex')\nrex.speak()\n", "animal.py": "class Animal:\n    \"\"\"Something that lives.\"\"\"\n    def __init__(self, name):\n        self.name = name\n\n    def speak(self):\n        \"\"\"Says something.\"\"\"\n        print(self.name)\n", "bee.png.txt": "" }, { run: false });
    await p.click(".cm-content");
    await p.keyboard.press("Control+End");
    for (const [text, wanted] of [["rex.sp", "speak"], ["random.rand", "randint"], ["turtle.forw", "forward"], ["pri", "print"]]) {
      await p.keyboard.type(text, { delay: 20 });
      await p.locator(`.cm-tooltip-autocomplete li:has-text("${wanted}")`).first().waitFor();
      await p.keyboard.press("Escape");
      await p.keyboard.press("Enter");
    }
    const at = await p.locator(".cm-line:has-text('rex.speak()')").boundingBox(), position = { x: 6 + 6 * 8.4, y: at.height / 2 };
    await p.locator(".cm-line:has-text('rex.speak()')").hover({ position });
    await p.locator(".cm-tooltip:has-text('Says something.')").waitFor();
    await p.locator(".cm-line:has-text('rex.speak()')").click({ position, modifiers: ["Control"] });
    await p.waitForFunction(() => document.querySelector("codebude-ide").cursor?.file === "animal.py");
    assert.equal(await evaluate(p, i => i.cursor.line), 6);
    await p.keyboard.press("F2");
    await p.locator("dialog[open] input").first().fill("say");
    await p.keyboard.press("Enter");
    await p.waitForFunction(() => /rex\.say\(\)/.test(document.querySelector("codebude-ide").files["main.py"]));
    assert.match(await evaluate(p, i => i.files["animal.py"]), /def say\(self\)/);
  }],
  ["shut in: no network, no storage, no way to the page", async p => {
    const asked = [];
    p.on("request", r => asked.push(r.url()));
    await start(p, { "main.py": `import js
for name in ["fetch", "XMLHttpRequest", "WebSocket", "indexedDB", "caches", "Worker", "importScripts", "EventSource", "BroadcastChannel"]:
    print(name, getattr(js, name, None) is None)
print("proto", [n for n in ("fetch", "indexedDB", "caches", "importScripts") if hasattr(js.Object.getPrototypeOf(js.globalThis), n)])
try:
    import urllib.request
    urllib.request.urlopen("http://127.0.0.1:9/leak")
except Exception as e: print("urllib", type(e).__name__)
try:
    from pyodide.http import pyfetch
    from pyodide.ffi import run_sync
    run_sync(pyfetch("/leak"))
except BaseException as e: print("pyfetch", type(e).__name__)
try:
    from pyodide.code import run_js
    run_js("import('/leak.js').then(() => console.log('LEAK'), () => {})")
    print("ran")
except BaseException as e: print("run_js", type(e).__name__)
print("end")
` });
    await printed(p, "end");
    await ended(p);
    const { console: text } = await state(p);
    assert.doesNotMatch(text, / False/, text);
    assert.match(text, /proto \[\]/);
    console.log("        ", asked.filter(u => /leak/.test(u)), text.split("\n").slice(-5).join(" | "));
  }],
  ["compact and player layouts", async p => {
    await start(p, { "main.py": "import turtle\nturtle.forward(50)\nprint(input('x? '))\n" }, { layout: "" });
    await printed(p, "x? ");
    await line(p, "yes");
    await printed(p, "yes");
    await ended(p);
    await shot(p, "python-compact");
    await start(p, { "main.py": "import turtle\nturtle.forward(50)\nprint('hi')\n" }, { layout: "player" });
    await printed(p, "hi");
    await shot(p, "python-player");
    await start(p, { "main.py": "print('plain')\n" });
    await printed(p, "plain");
    assert.deepEqual(await evaluate(p, i => i.views), []);
    await shot(p, "python-plain");
  }],
]);

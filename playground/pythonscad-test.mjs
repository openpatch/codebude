// node playground/pythonscad-test.mjs [folder for pictures, or -] [only]: PythonSCAD: models in Python, .scad files, sliders, mistakes, programs without an end, completion.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";
import { complete, ide, model, problem, seen, set } from "./scad-parts.mjs";

const { start, printed, shot, all } = await open("pythonscad");

await all([
  ["model, colours, print, other files, scad files", async p => {
    await start(p, { "main.py": "from pythonscad import *\nfrom wheel import wheel\nprint('hello', 3)\nbox = osuse('box.scad')\nshow([wheel(6).color('red'), box.box(8).translate([15, 0, 0]).color('blue')])\n", "wheel.py": "from pythonscad import *\ndef wheel(r):\n    return cylinder(r=r, h=3)\n", "box.scad": "module box(a) cube(a);\n" });
    await model(p);
    await seen(p, "red");
    await seen(p, "blue");
    await printed(p, "hello 3");
    await shot(p, "pythonscad-model");
    await set(p, "main.py", "from openscad import *\ncircle(5).show()\n");
    await p.locator(".openscad .model img").waitFor();
    await set(p, "main.py", "from openscad import *\ntext('Ab').linear_extrude(3).show()\n");
    await model(p);
    await seen(p, "yellow");
  }],
  ["sliders", async p => {
    await start(p, { "main.py": "from pythonscad import *\nwidth = add_parameter('width', 10, description='Width', range=range(5, 51))\nadd_parameter('paint', 'red', options=['red', 'blue'], group='Colour')\nvalues = Customizer()\nh = values.add_parameter('height', 2.5, range=(1, 9, 0.5))\nprint(width, h, paint)\ncube([width, 10, h]).color(paint).show()\n" });
    await model(p);
    await printed(p, "10 2.5 red");
    const sliders = p.locator(".openscad .values input[type=range]");
    assert.deepEqual(await sliders.first().evaluate(e => [e.min, e.max, e.step, e.value]), ["5", "50", "1", "10"]);
    await sliders.first().fill("40");
    await printed(p, "40 2.5 red");
    await sliders.nth(1).fill("4");
    await printed(p, "40 4.0 red");
    await p.locator(".openscad .values select").selectOption("blue");
    await seen(p, "blue");
    await shot(p, "pythonscad-sliders");
  }],
  ["mistakes", async p => {
    await start(p, { "main.py": "from pythonscad import *\ncube(5).show()\n", "part.py": "def f():\n    return 1 / 0\n" });
    await model(p);
    for (const [text, title, where] of [["from pythonscad import *\nkube(3)\n", "name 'kube' is not defined", "main.py:2"], ["from pythonscad import *\ncube(3\nx = 1\n", "is not closed", "main.py:2"], ["from part import f\nf()\n", "division by zero", "part.py:2"], ["import nothing_here\n", "nothing_here", "main.py:1"]]) {
      await set(p, "main.py", text);
      await problem(p, title);
      await printed(p, where);
    }
    await shot(p, "pythonscad-mistake");
    await set(p, "main.py", "from pythonscad import *\nsphere(5).color('blue').show()\n");
    await seen(p, "blue");
  }],
  ["no end: stop, and typing on", async p => {
    await start(p, { "main.py": "while True:\n    pass\n" });
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.busy);
    await p.waitForTimeout(2500);
    await p.evaluate(`${ide}.stop()`);
    await p.waitForFunction(() => !document.querySelector("codebude-ide").state.busy);
    await set(p, "main.py", "from pythonscad import *\ncube(5).color('red').show()\n");
    await p.evaluate(`${ide}.run()`);
    await model(p);
    await seen(p, "red");
    await set(p, "main.py", "while True:\n    pass\n");
    await p.waitForTimeout(1500);
    await set(p, "main.py", "from pythonscad import *\ncube(5).color('blue').show()\n");
    await seen(p, "blue");
  }],
  ["completion", async p => {
    await start(p, { "main.py": "from pythonscad import *\nbox = cube(3)\n" }, { run: false });
    await complete(p, "main.py", "cyl", "cylinder");
    await p.keyboard.press("Escape");
    await complete(p, "main.py", "\nbox.tra", "translate");
  }],
]);

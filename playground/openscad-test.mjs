// node playground/openscad-test.mjs [folder for pictures, or -] [only]: OpenSCAD: models, drawings, sliders, libraries, mistakes, files for printers, completion.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";
import { complete, ide, model, problem, seen, set } from "./scad-parts.mjs";

const { start, printed, shot, all } = await open("openscad");

await all([
  ["model, colours, follows what is typed, sides", async p => {
    await start(p, { "main.scad": "color(\"red\") cube([20, 10, 5]);\ntranslate([30, 0, 0]) color(\"blue\") sphere(6);\necho(\"width\", 20);\n" });
    await model(p);
    await seen(p, "red");
    await seen(p, "blue");
    await printed(p, "\"width\", 20");
    await shot(p, "scad-model");
    await set(p, "main.scad", "cube(5);");
    await seen(p, "red", false);
    await seen(p, "yellow");
    await p.locator(".openscad .tools button").nth(3).click();
    await set(p, "main.scad", "cube(5)\nsphere(2);\ncub(3);");
    await problem(p, "Is a semicolon missing");
    await set(p, "main.scad", "cub(3);");
    await problem(p, "There is no cub");
    await seen(p, "yellow"); // the last model stays
    await set(p, "main.scad", "x = 3;");
    await p.locator(".openscad .model p").waitFor();
  }],
  ["files, drawing, text, libraries", async p => {
    await start(p, { "main.scad": "use <parts/wheel.scad>\nwheel(8);\n", "parts/wheel.scad": "module wheel(r) color(\"blue\") cylinder(r = r, h = 3);\n" });
    await model(p);
    await seen(p, "blue");
    await set(p, "main.scad", "use </parts/wheel.scad>\nrotate([90, 0, 0]) wheel(9);");
    await seen(p, "blue");
    assert.equal(await p.locator("#problems button").count(), 0);
    await set(p, "main.scad", "circle(10);\ntranslate([12, 0]) text(\"Äb\");");
    await p.locator(".openscad .model img").waitFor();
    assert.deepEqual(await p.locator(".openscad .tools button").allTextContents(), ["SVG", "DXF"]);
    await set(p, "main.scad", "include <BOSL2/std.scad>\ncuboid([20, 20, 10], rounding = 3);");
    await model(p);
    await seen(p, "yellow");
    await set(p, "main.scad", "use <MCAD/boxes.scad>\nroundedBox([20, 30, 10], 3, true);");
    await seen(p, "yellow");
    assert.equal(await p.locator("#problems button").count(), 0);
  }],
  ["sliders", async p => {
    await start(p, { "main.scad": "// Width\nwidth = 10; // [5:1:50]\nround = true;\n/* [Colour] */\npaint = \"red\"; // [red, green, blue]\ncolor(paint) cube([width, 10, 5]);\necho(width, round);\n" });
    await model(p);
    const slider = p.locator(".openscad .values input[type=range]");
    await slider.waitFor();
    assert.deepEqual(await slider.evaluate(e => [e.min, e.max, e.step, e.value]), ["5", "50", "1", "10"]);
    await slider.fill("40");
    await printed(p, "40, true");
    await p.locator(".openscad .values select").selectOption("blue");
    await seen(p, "blue");
    await shot(p, "scad-sliders");
    await p.locator(".openscad .values button").click();
    await seen(p, "red");
    await printed(p, "10, true");
  }],
  ["files for printers", async p => {
    await start(p, { "main.scad": "cube(10);" });
    await model(p);
    for (const [i, end] of [[4, ".stl"], [5, ".3mf"]]) {
      const [file] = await Promise.all([p.waitForEvent("download"), p.locator(".openscad .tools button").nth(i).click()]);
      assert.equal(file.suggestedFilename(), "main" + end);
    }
    const [file] = await Promise.all([p.waitForEvent("download"), p.evaluate(`${ide}.command("export-stl")`)]);
    assert.match(file.suggestedFilename(), /\.stl$/);
  }],
  ["completion", async p => {
    await start(p, { "main.scad": "module wheel(r) cylinder(r = r, h = 2);\n" }, { run: false });
    await complete(p, "main.scad", "cyl", "cylinder");
    await p.keyboard.press("Escape");
    await complete(p, "main.scad", "\nwhe", "wheel");
  }],
  ["no end is ended", async p => {
    await start(p, { "main.scad": "function f(x) = f(x + 1);\ncube(f(1));" });
    await problem(p, "calls itself without an end");
    await set(p, "main.scad", "cube(3);");
    await model(p);
  }],
]);

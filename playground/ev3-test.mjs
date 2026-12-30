// node playground/ev3-test.mjs [folder for pictures or -] [only]: robots with blocks: the compiler, the simulated robot, the connection to an EV3 (a pretended one), the editor.
import assert from "node:assert/strict";
import fs from "node:fs";
import { compile } from "../packages/ev3/src/compiler.js";
import { Brick, fileName } from "../packages/ev3/src/brick.js";
import { Machine } from "../packages/ev3/src/machine.js";
import { readProject, writeProject } from "../packages/ev3/src/project.js";
import { Robot } from "../packages/ev3/src/robot.js";
import { uf2 } from "../packages/ev3/src/uf2.js";
import { WORLDS } from "../packages/ev3/src/worlds.js";
import { randomProject, told } from "./ev3/random.mjs";
import { open } from "./ide-parts.mjs";

const example = id => fs.readFileSync(new URL(`../platform/server/src/web/examples/${id}/main.blocks`, import.meta.url), "utf8");
/** Runs a project without a browser for up to so many seconds; `each(robot, seconds)` may interfere. */
function simulate(text, seconds, each = () => { }) {
  const project = readProject(text), { bytes, problems } = compile(project);
  assert.deepEqual(problems, []);
  const robot = new Robot(project);
  robot.place(project.world);
  robot.begin();
  const machine = new Machine(bytes, robot);
  let ms = 0;
  for (; ms < seconds * 1000 && !machine.isOver; ms++) {
    machine.turn();
    robot.step(1);
    each(robot, ms / 1000);
  }
  robot.end();
  return { robot, isOver: machine.isOver, seconds: ms / 1000 };
}
const { base, start, state, shot, all, example: show, ended, run, themed } = await open("ev3");
const ide = "document.querySelector('codebude-ide')", file = p => p.evaluate(() => JSON.parse(document.querySelector("codebude-ide").files["main.blocks"]));
const blocks = p => p.waitForSelector(".codebude-blocks .blocklyBlockCanvas .blocklyDraggable");
/** An EV3 in the page: answers like LEGO's firmware, over what `navigator.hid` or `navigator.serial` give. `types`: of the eight ports. */
const pretend = ([how, types]) => {
  const brick = window.brick = { files: {}, started: [], stopped: 0, open: null };
  const answer = d => {
    const number = [d[2], d[3]], type = d[4], reply = (kind, body) => {
      const out = new Uint8Array(5 + body.length);
      out.set([out.length - 2 & 255, out.length - 2 >> 8, ...number, kind, ...body]);
      return out;
    };
    if (type === 0x01) {
      const command = d[5];
      if (command === 0x92) {
        const end = d.indexOf(0, 10);
        brick.open = { path: new TextDecoder().decode(d.slice(10, end)), size: d[6] | d[7] << 8 | d[8] << 16, bytes: [] };
        return reply(0x03, [command, brick.isFull ? 9 : 0, 0]);
      }
      if (command === 0x93) {
        brick.open.bytes.push(...d.slice(7));
        const isDone = brick.open.bytes.length >= brick.open.size;
        if (isDone) brick.files[brick.open.path] = brick.open.bytes;
        return reply(0x03, [command, isDone ? 8 : 0, 0]);
      }
      return reply(0x05, [command, 1, 0]);
    }
    if (type === 0x80) {
      brick.started.push(/\.\.\/prjs[^\0]*/.exec(new TextDecoder("latin1").decode(d.slice(7)))?.[0]);
      return null;
    }
    const globals = d[5] | (d[6] & 3) << 8, out = new Uint8Array(globals), view = new DataView(out.buffer);
    if (!globals) brick.stopped++;
    else {
      types.forEach((t, i) => { out[i < 4 ? i : 12 + i] = t; });
      for (let i = 0; i < 4; i++) {
        view.setFloat32(36 + 4 * i, 11 * (i + 1), true);
        view.setInt32(52 + 4 * i, 100 * (i + 1), true);
      }
    }
    return reply(0x02, out);
  };
  brick.answer = answer;
  if (how === "usb") {
    const device = { opened: false, collections: [{ outputReports: [{ reportId: 0, items: [{ reportSize: 8, reportCount: 1024 }] }] }], async open() { this.opened = true; }, async close() { this.opened = false; }, async sendReport(id, data) {
      const size = data[0] | data[1] << 8, a = answer(data.slice(0, size + 2)), full = new Uint8Array(1024);
      if (data.length !== 1024) throw new Error("a report has 1024 bytes");
      if (!a) return;
      full.set(a);
      setTimeout(() => this.oninputreport?.({ data: new DataView(full.buffer) }));
    } };
    Object.defineProperty(navigator, "hid", { configurable: true, value: { requestDevice: async () => [device], addEventListener(type, f) { brick.unplug = () => f({ device }); }, removeEventListener() { } } });
  } else {
    let out;
    const port = { async open() {
      this.readable = new ReadableStream({ start(c) { out = c; } });
      this.writable = new WritableStream({ write(d) {
        const a = answer(d);
        // in pieces, as a serial line gives them
        if (a) for (let i = 0; i < a.length; i += 7) out.enqueue(a.slice(i, i + 7));
      } });
    }, async close() { } };
    Object.defineProperty(navigator, "serial", { configurable: true, value: { requestPort: async () => port } });
  }
};
const menu = async (p, button, entry) => {
  await p.click(button);
  await p.locator(".context button", { hasText: entry }).first().click();
};

await all([
  ["programs do in our interpreter what they do in LEGO's", async () => {
    const lego = JSON.parse(fs.readFileSync(new URL("ev3/lego.json", import.meta.url), "utf8"));
    assert.equal(lego.length, 60);
    lego.forEach((theirs, i) => {
      const ours = told(compile(randomProject(i + 1)).bytes), cut = Math.min(...[theirs, ours].map(l => l.at(-1) === "..." ? l.length - 1 : Infinity));
      assert.deepEqual(ours.slice(0, cut), theirs.slice(0, cut), `program ${i + 1}`);
    });
  }],
  ["the examples do what they promise", async () => {
    // the box is taken away while the robot waits
    let before = null;
    const table = simulate(example("ev3-table"), 60, (robot, s) => {
      if (robot.boxes.length && s > 5) {
        before = robot.x;
        robot.boxes.length = 0;
      }
    });
    assert.ok(table.isOver && !table.robot.hasFallen, JSON.stringify([table.seconds, table.robot.x, table.robot.hasFallen]));
    assert.ok(Math.abs(Math.sin(table.robot.angle * (Math.abs(table.robot.angle) > 7 ? Math.PI / 180 : 1))) < 0.12, `not straight: ${table.robot.angle}`);
    assert.ok(before !== null && table.robot.x > before + 10, "did not go on");
    const line = simulate(example("ev3-line"), 30);
    assert.ok(!line.isOver && !line.robot.hasFallen);
    const maze = simulate(example("ev3-maze"), 120);
    assert.ok(maze.isOver, "still in the maze");
    assert.equal(maze.robot.values()["3"], 3);
  }],
  ["what is damaged or missing is said", async () => {
    assert.throws(() => readProject("{"));
    assert.throws(() => readProject("[1]"));
    const p = readProject("");
    assert.equal(writeProject(readProject(writeProject(p))), writeProject(p));
    assert.equal(compile({ ...p, blocks: {} }).problems[0].words, "noStart");
    const bad = JSON.parse(example("ev3-table"));
    delete bad.ports["4"];
    const { bytes, problems } = compile(readProject(JSON.stringify(bad)));
    assert.equal(problems.length, 1);
    assert.ok(problems[0].id);
    void bytes;
    for (const world of Object.keys(WORLDS)) new Robot(p).place(world);
  }],
  ["files for the EV3", async () => {
    const bytes = compile(readProject(example("ev3-maze"))).bytes, out = uf2("Projects/Maze.rbf", bytes), view = new DataView(out.buffer);
    assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), "LEGO");
    assert.equal(new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true), bytes.length);
    assert.equal(out.length, Math.ceil(bytes.length / 256) * 512);
    const back = new Uint8Array(bytes.length);
    for (let at = 0; at < out.length; at += 512) {
      assert.deepEqual([view.getUint32(at, true), view.getUint32(at + 4, true), view.getUint32(at + 508, true)], [0x0a324655, 0x9e5d5157, 0x0ab16f30]);
      back.set(out.slice(at + 32, at + 288).slice(0, bytes.length - view.getUint32(at + 12, true)), view.getUint32(at + 12, true));
      assert.equal(new TextDecoder().decode(out.slice(at + 288, at + 305)), "Projects/Maze.rbf");
    }
    assert.deepEqual(back, bytes);
    assert.equal(fileName("Räuber & Gendarm.blocks"), "Raeuber_Gendarmblocks");
    assert.equal(fileName("☃"), "Program");
    assert.ok(!new Brick().isConnected);
  }],
  ["an example in the app: blocks, connections, values, the robot drives", async p => {
    await show(p, "ev3-table");
    await blocks(p);
    assert.equal(await p.locator(".ports .port").count(), 8);
    assert.match(await p.locator('.port[data-port="4"]').getAttribute("title"), /Ultrasonic/);
    await shot(p, "ev3-idle");
    await p.click("#run");
    await p.waitForSelector(".codebude-blocks .runs");
    await p.waitForFunction(() => {
      const root = document.querySelector("codebude-ide").shadowRoot;
      return parseFloat(root.querySelector('.port[data-port="B"] span').textContent) > 100 && /cm$/.test(root.querySelector('.port[data-port="4"] span').textContent);
    });
    await shot(p, "ev3-runs");
    await p.click("#stop");
    await ended(p, "Stopped");
    await p.waitForFunction(() => !document.querySelector(".codebude-blocks .runs"));
  }],
  ["blocks are taken from the palette, undone, and kept in the file", async p => {
    await show(p, "ev3-empty");
    await blocks(p);
    const kinds = async () => JSON.stringify((await file(p)).blocks).match(/"type":"ev3_[a-z_]+"/g).map(t => t.slice(12, -1));
    assert.deepEqual(await kinds(), ["start"]);
    const hat = await p.locator(".blocklyBlockCanvas .blocklyDraggable").first().boundingBox();
    await p.locator(".blocklyToolbox [role=treeitem]").nth(1).click();
    const from = await p.locator(".blocklyFlyout .blocklyDraggable").first().boundingBox();
    await shot(p, "ev3-palette");
    // to where the next block under the hat begins
    await p.mouse.move(from.x + 14, from.y + 12);
    await p.mouse.down();
    await p.mouse.move(hat.x + 60, hat.y + hat.height + 40, { steps: 8 });
    await p.mouse.move(hat.x + 16, hat.y + hat.height + 10, { steps: 8 });
    await p.mouse.up();
    await p.waitForFunction(() => /"next"/.test(document.querySelector("codebude-ide").files["main.blocks"]));
    const first = (await file(p)).blocks.blocks.blocks;
    assert.equal(first.length, 1);
    assert.match(first[0].next.block.type, /^ev3_drive/);
    await p.keyboard.press("Control+z");
    await p.waitForFunction(() => !/"next"/.test(document.querySelector("codebude-ide").files["main.blocks"]));
  }],
  ["the blocks to choose from can stay beside the program", async desktop => {
    // the choice is kept in the browser, and the other parts run at the same time
    const p = await desktop.context().browser().newPage({ viewport: { width: 1400, height: 860 }, locale: "en-US" });
    try {
      await show(p, "ev3-line");
      await blocks(p);
      const flyout = p.locator(".blocklyToolboxFlyout, .blocklyFlyout").first(), fold = p.locator(".fold-blocks"), first = p.locator(".blocklySvg .blocklyBlockCanvas > .blocklyDraggable").first(), kind = n => p.locator(".blocklyToolbox [role=treeitem]").nth(n).click();
      await p.waitForTimeout(500);
      const before = await first.boundingBox(), text = await file(p);
      assert.ok(!await flyout.isVisible());
      await fold.click();
      await flyout.waitFor();
      await p.waitForTimeout(300);
      const isBeside = async () => { const f = await flyout.boundingBox(), b = await first.boundingBox(); return b.x >= f.x + Math.min(f.width, 200) - 1; };
      assert.ok(await isBeside(), "the program is beside the blocks");
      await shot(p, "ev3-stay");
      // another kind, the same kind again, and a click on the program: something stays open
      for (const n of [1, 1, 2]) {
        await kind(n);
        await p.waitForTimeout(250);
        assert.ok(await flyout.isVisible() && await flyout.locator(".blocklyDraggable").count() > 0, "kind " + n);
      }
      const area = await p.locator(".blocks-place").boundingBox();
      await p.mouse.click(area.x + area.width - 40, area.y + area.height - 90);
      await p.waitForTimeout(250);
      assert.ok(await flyout.isVisible());
      assert.deepEqual(await file(p), text, "looking does not change the program");
      // a block is taken, and the others stay
      const from = await flyout.locator(".blocklyDraggable").first().boundingBox();
      await p.mouse.move(from.x + 14, from.y + 10);
      await p.mouse.down();
      await p.mouse.move(area.x + area.width - 220, area.y + area.height - 160, { steps: 10 });
      await p.mouse.up();
      await p.waitForTimeout(400);
      assert.ok(await flyout.isVisible());
      assert.notDeepEqual(await file(p), text, "the block is in the program");
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(300);
      // it is remembered
      await show(p, "ev3-line");
      await blocks(p);
      await flyout.waitFor();
      await fold.click();
      await p.waitForTimeout(300);
      assert.ok(!await flyout.isVisible());
      assert.ok(Math.abs((await first.boundingBox()).x - before.x) < 3, "the program is where it was");
      await p.setViewportSize({ width: 390, height: 780 });
      await fold.waitFor({ state: "hidden" });
    } finally { await p.close(); }
  }],
  ["connections: choose, take away, the world, how it is built", async p => {
    await show(p, "ev3-table");
    await blocks(p);
    await menu(p, '.port[data-port="1"]', "Touch sensor");
    assert.equal((await file(p)).ports["1"].type, "touch");
    await menu(p, '.port[data-port="1"]', "at the back");
    assert.equal((await file(p)).ports["1"].place, "back");
    await menu(p, '.port[data-port="4"]', "nothing");
    assert.equal((await file(p)).ports["4"], undefined);
    // the block that uses the port is marked, and there is a problem
    await p.waitForSelector(".codebude-blocks .wrong");
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors === 1);
    await shot(p, "ev3-wrong");
    await menu(p, ".ports .world", "Maze");
    assert.equal((await file(p)).world, "maze");
    await menu(p, ".ports .world", "Robot");
    await p.locator(".tool input").first().fill("4,3");
    await p.locator(".tool input").first().press("Enter");
    await p.waitForFunction(() => /"wheel": ?4\.3/.test(document.querySelector("codebude-ide").files["main.blocks"]));
  }],
  ["variables and own blocks", async p => {
    await show(p, "ev3-empty");
    await blocks(p);
    const answer = async (category, button, text) => {
      await p.locator(".blocklyToolbox [role=treeitem]").nth(category).click();
      await p.locator(".blocklyFlyout .blocklyFlyoutButton", { hasText: button }).click();
      await p.locator(".tool input").first().fill(text);
      await p.locator(".tool input").first().press("Enter");
    };
    await answer(8, "Make a variable", "speed");
    await p.waitForFunction(() => /"name": ?"speed"/.test(document.querySelector("codebude-ide").files["main.blocks"]));
    await p.waitForFunction(() => document.querySelectorAll(".blocklyFlyout .blocklyDraggable").length >= 3);
    await answer(9, "Make a block", "turn around");
    await p.waitForFunction(() => /"NAME": ?"turn around"/.test(document.querySelector("codebude-ide").files["main.blocks"]));
    await p.locator(".blocklyToolbox [role=treeitem]").nth(9).click();
    await p.waitForFunction(() => /turn around/.test(document.querySelector(".blocklyFlyout")?.textContent.replaceAll("\u00a0", " ")));
    await shot(p, "ev3-own");
  }],
  ["compact and read-only, two at once, a damaged file, dark and German", async p => {
    await start(p, { "main.blocks": example("ev3-line") }, { layout: "compact", run: false });
    await blocks(p);
    await run(p);
    await p.locator(".ev3-view canvas").first().waitFor();
    await p.waitForSelector(".codebude-blocks .runs");
    await shot(p, "ev3-compact");
    await p.evaluate(text => {
      const e = document.createElement("codebude-ide");
      for (const [k, v] of Object.entries({ libraries: "ev3", layout: "compact", readonly: "", lang: "de" })) e.setAttribute(k, v);
      document.body.append(e);
      e.open({ files: { "main.blocks": text } });
    }, example("ev3-maze"));
    await p.waitForFunction(() => !!document.querySelectorAll("codebude-ide")[1].querySelector(".codebude-blocks .blocklyBlock"));
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("codebude-ide")].map(e => e.querySelectorAll(".codebude-blocks").length)), [1, 1]);
    assert.equal(await p.evaluate(() => document.querySelectorAll("codebude-ide")[1].querySelectorAll(".blocklyToolbox").length), 0);
    assert.match(await p.evaluate(() => document.querySelectorAll("codebude-ide")[1].querySelector(".codebude-blocks").textContent), /wenn/);
    assert.match(await p.evaluate(() => document.querySelectorAll("codebude-ide")[0].querySelector(".codebude-blocks").textContent), /when/);
    await shot(p, "ev3-two");
    await p.emulateMedia({ colorScheme: "dark" });
    await start(p, { "main.blocks": "{ damaged" }, { lang: "de", run: false });
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors === 1);
    await shot(p, "ev3-damaged");
  }],
  ...["usb", "bluetooth"].map(how => [`a real EV3 by ${how}: values, other devices, the program is sent and started`, async p => {
    await p.addInitScript(pretend, [how, [16, 29, 29, 30, 126, 7, 7, 126]]);
    await show(p, "ev3-table");
    await blocks(p);
    await menu(p, ".ports .ev3", how === "usb" ? "USB" : "Bluetooth");
    await p.waitForFunction(() => document.querySelector("codebude-ide").shadowRoot.querySelector('.port[data-port="4"] span').textContent === "44 cm");
    // the touch sensor at port 1 is not in the project
    await p.locator(".robot-says button", { hasText: "Take over" }).click();
    assert.equal((await file(p)).ports["1"].type, "touch");
    assert.equal((await file(p)).ports["2"].place, "left");
    await p.locator(".ports .go").click();
    await p.waitForFunction(() => window.brick.started.length === 1);
    const [path, bytes] = await p.evaluate(() => Object.entries(window.brick.files)[0]);
    assert.match(path, /^\.\.\/prjs\/Codebude\/[\w-]+\.rbf$/);
    assert.equal(await p.evaluate(() => window.brick.started[0]), path);
    assert.deepEqual(bytes, [...compile(readProject(JSON.stringify(await file(p)))).bytes]);
    await shot(p, "ev3-" + how);
    await menu(p, ".ports .ev3", "Stop the robot");
    await p.waitForFunction(() => window.brick.stopped >= 2);
    if (how === "usb") {
      await p.evaluate(() => { window.brick.isFull = true; });
      await p.locator(".ports .go").click();
      await p.locator(".robot-says.bad", { hasText: "no space" }).waitFor();
      await p.evaluate(() => window.brick.unplug());
    } else await menu(p, ".ports .ev3", "Disconnect");
    await p.locator(".ports .go").waitFor({ state: "hidden" });
  }]),
  ["a file for the EV3's drive; what a browser cannot do is said", async p => {
    await p.addInitScript(() => { delete Navigator.prototype.hid; delete Navigator.prototype.serial; });
    await show(p, "ev3-maze");
    await blocks(p);
    await menu(p, ".ports .ev3", "USB");
    await p.locator(".robot-says", { hasText: "Edge and Chrome" }).waitFor();
    const download = p.waitForEvent("download");
    await menu(p, ".ports .ev3", ".uf2");
    const got = await download;
    assert.match(got.suggestedFilename(), /^[\w-]+\.uf2$/);
    assert.equal(fs.readFileSync(await got.path()).length % 512, 0);
  }],
  ["dark and light in the compact layout", async p => {
    await start(p, { "main.blocks": example("ev3-line") }, { layout: "compact" });
    await p.waitForFunction(s => document.querySelector("codebude-ide").shadowRoot.querySelector(s), ".ev3-view");
    await themed(p, ".ev3-view");
  }],
]);
void base; void state; void ide;

// node playground/calliope-test.mjs [folder for pictures or -] [only]: the Calliope mini with MakeCode's blocks: the compiler, the simulator, the file for a real one, the editor.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open } from "./ide-parts.mjs";

const text = id => fs.readFileSync(new URL(`../platform/server/src/web/examples/${id}/main.calliope`, import.meta.url), "utf8");
/** What Blockly says when it leaves out a part of a program: only there, and the part is gone with the next change. */
const lost = p => {
  const said = [];
  p.on("console", m => { if (/not registered|non-existent field/.test(m.text())) said.push(m.text().slice(0, 200)); });
  return said;
};
/** A pretended Calliope at the USB cable. `kind`: "dap" with endpoints, "hid" without, "jlink"; `window.board` holds what it got. */
const pretend = kind => {
  const board = window.board = { got: [], isStarted: false, asked: 0, isOpen: false, cancel: false, end: 0, unplugAt: Infinity, trouble: null }, answers = [], listeners = new Set(), isJ = kind === "jlink";
  const result = bytes => ({ status: "ok", data: new DataView(new Uint8Array(bytes).buffer) });
  const take = bytes => {
    if (!board.isOpen) throw new DOMException("closed", "InvalidStateError");
    if (board.got.length > board.unplugAt) {
      for (const l of listeners) l({ device });
      throw new DOMException("The device was disconnected.", "NotFoundError");
    }
    const [c, a] = bytes;
    if (isJ) {
      if (c === 0xed) answers.push(new Array(32).fill(1));
      else if (a === 0) answers.push([1, 0, 0, 0]);
      else if (a === 5) {
        if ((bytes[2] | bytes[3] << 8) !== bytes.length - 6) throw new Error("wrong length");
        for (const b of bytes.subarray(6)) board.got.push(b);
      } else if (a === 6) {
        board.isStarted = !board.end;
        answers.push([board.end, 0, 0, 0]);
      }
      return;
    }
    if (bytes.length > 64) throw new Error("too long");
    if (c === 0x00) answers.push([0x83, 0]); // left over from before
    if (c === 0x02) answers.push([2, 1]);
    else if (c === 0x80) answers.push([0x80, 4, ...new TextEncoder().encode(kind === "hid" ? "9900" : "9904")]);
    else if (c === 0x8c) {
      for (const b of bytes.subarray(2, 2 + a)) board.got.push(b);
      answers.push([c, 0]);
    } else if (c === 0x8b) answers.push([c, board.end]);
    else {
      if (c === 0x89) board.isStarted = true;
      answers.push([c, 0]);
    }
  };
  const endpoints = kind === "hid" ? [] : [{ direction: "in", endpointNumber: 4, packetSize: 64 }, { direction: "out", endpointNumber: 5, packetSize: 64 }];
  const device = {
    vendorId: isJ ? 0x1366 : 0x0d28, productId: isJ ? 0x1025 : 0x0204, configuration: null,
    async open() {
      if (board.trouble) throw new DOMException("no", board.trouble);
      board.isOpen = true;
    },
    async close() { board.isOpen = false; },
    async selectConfiguration() { this.configuration = { interfaces: [{ interfaceNumber: isJ ? 2 : 1, alternates: [{ interfaceClass: 0xff, interfaceSubclass: kind === "hid" ? 3 : 0, endpoints }] }] }; },
    async claimInterface(n) { if (n !== (isJ ? 2 : 1)) throw new Error("another interface"); },
    async transferOut(e, bytes) {
      if (e !== 5) throw new Error("another endpoint");
      take(bytes);
      return { status: "ok" };
    },
    transferIn: async () => result(answers.shift()),
    async controlTransferOut({ request, value }, bytes) {
      if (request !== 9 || value !== 0x200) throw new Error("another request");
      take(bytes);
      return { status: "ok" };
    },
    controlTransferIn: async () => result(answers.shift()),
  };
  const usb = {
    getDevices: async () => board.asked && !board.cancel ? [device] : [],
    async requestDevice() {
      if (!navigator.userActivation.isActive) throw new DOMException("no click", "SecurityError");
      if (board.cancel) throw new DOMException("No device selected.", "NotFoundError");
      board.asked++;
      return device;
    },
    addEventListener: (_, l) => listeners.add(l), removeEventListener: (_, l) => listeners.delete(l),
  };
  Object.defineProperty(Navigator.prototype, "usb", { configurable: true, get: () => usb });
};
/** The buttons beside Run fit at every width. */
const fits = async (p, name) => {
  for (const width of [1400, 1100, 900, 700, 390, 340]) {
    await p.setViewportSize({ width, height: 800 });
    await p.waitForTimeout(150);
    await shot(p, `calliope-bar-${name}-${width}`);
    const outside = await p.locator("#header #actions button:visible").evaluateAll(all => all.filter((b, i) => { const r = b.getBoundingClientRect(), next = all[i + 1]?.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1 || next && next.left < r.right; }).map(b => b.id));
    assert.deepEqual(outside, [], `at ${width}`);
  }
};
const { base, start, shot, all, example: show, ended, printed, run, themed } = await open("calliope");
const blocks = p => p.waitForSelector(".codebude-calliope .blocklyBlockCanvas .blocklyDraggable");
const file = p => p.evaluate(() => document.querySelector("codebude-ide").files["main.calliope"]);
/** The frame with the simulator, once the Calliope is drawn. */
const board = async p => {
  const frame = p.frameLocator("codebude-ide iframe");
  await frame.locator("svg.sim").first().waitFor();
  return frame;
};
/** Compiles a file in the page of a project. */
const inApp = (p, xml) => p.evaluate(async xml => {
  const { default: Calliope } = await import("/app/standalone/calliope/index.js"), calliope = new Calliope({ isGerman: () => false, page: null });
  await calliope.ready;
  return calliope.compile({ "main.calliope": xml });
}, xml);
/** The runner itself, without an IDE: in the page of the app, whose rules hold for it. */
const inPage = (p, job, data) => p.evaluate(`(async data => {
  const { default: Calliope, openHex } = await import("./standalone/calliope/index.js");
  const calliope = new Calliope({ isGerman: () => false, page: null });
  await calliope.ready;
  return (${job})(calliope, data, openHex);
})(${JSON.stringify(data)})`);

await all([
  ["the examples become programs, and .hex files that hold their blocks", async p => {
    await p.goto(base);
    for (const id of ["calliope-empty", "calliope-face", "calliope-dice", "calliope-radio"]) {
      const made = await inPage(p, async (calliope, xml, openHex) => {
        const result = await calliope.compile({ "main.calliope": xml }), { name, hex, problem } = await calliope.program(xml, "Übung 1");
        return { messages: result.messages, ok: result.ok, name, problem, start: hex?.slice(0, 1), size: hex?.length, end: hex?.trimEnd().slice(-11), back: await openHex(new TextEncoder().encode(hex)) };
      }, text(id));
      assert.deepEqual(made.messages, [], id);
      assert.ok(made.ok && !made.problem, JSON.stringify(made.problem));
      assert.equal(made.name, "mini-Ubung-1.hex");
      assert.equal(made.start, ":");
      assert.equal(made.end, ":00000001FF");
      assert.ok(made.size > 1e6, `both boards: ${made.size}`);
      assert.deepEqual(made.back, { name: "Übung 1", xml: text(id), others: [] });
    }
  }],
  ["every block of the toolbox can be drawn and becomes a program", async p => {
    const said = lost(p);
    for (const isGerman of [false, true]) {
      await p.goto(base + "?" + isGerman);
      const { count, bad } = await p.evaluate(async isGerman => {
        const { blocksIn } = await import("./standalone/calliope/index.js"), blocks = await blocksIn(isGerman), { Blockly } = blocks, box = document.createElement("div"), bad = [];
        box.style.cssText = "position: fixed; inset: 0; z-index: 99";
        document.body.append(box);
        const ws = Blockly.inject(box, { ...blocks.options, media: "data:,/", sounds: false });
        addEventListener("error", e => bad.push(["error", e.message]));
        const all = [], walk = c => { for (const x of c.contents ?? []) x.kind === "block" ? all.push(x.blockxml) : walk(x); };
        walk(blocks.toolbox());
        for (const xml of all) {
          try {
            ws.clear();
            blocks.load(`<xml>${xml}</xml>`, ws);
            await Blockly.renderManagement.finishQueuedRenders();
            const [block] = ws.getTopBlocks(), size = block.getHeightWidth(), { problems } = await blocks.compile(ws);
            if (!(size.width > 20 && size.height > 15)) bad.push([block.type, size]);
            if (problems.length) bad.push([block.type, problems]);
          } catch (e) { bad.push([xml.slice(0, 120), String(e.stack).slice(0, 300)]); }
        }
        ws.dispose();
        return { count: all.length, bad };
      }, isGerman);
      assert.deepEqual(bad.slice(0, 6), []);
      assert.ok(count > 200, String(count));
    }
    assert.deepEqual(said, []);
  }],
  ["moving a block keeps everything else: the same program as before", async p => {
    await p.goto(base);
    const bad = await p.evaluate(async texts => {
      const { blocksIn } = await import("./standalone/calliope/index.js"), blocks = await blocksIn(false), bad = [];
      const facts = xml => [...new DOMParser().parseFromString(xml, "text/xml").querySelectorAll("block, shadow")].map(b => [b.getAttribute("type"), ...[...b.children].filter(c => c.localName === "field").map(f => `${f.getAttribute("name")}=${f.textContent}`).sort()].join(" ")).sort();
      for (const xml of texts) {
        const ws = new blocks.Blockly.Workspace();
        blocks.load(xml, ws);
        const before = facts(xml), after = facts(blocks.save(ws)), gone = before.filter(b => !after.includes(b));
        if (gone.length || before.length > after.length) bad.push(...gone);
      }
      return bad;
    }, ["calliope-face", "calliope-dice", "calliope-radio"].map(text));
    assert.deepEqual(bad, []);
  }],
  ["damaged files and blocks of extensions are said, not deleted", async p => {
    await start(p, { "main.calliope": "<xml><block" }, { run: false });
    await p.locator(".robot-says.bad").waitFor();
    assert.equal(await file(p), "<xml><block");
    const strange = text("calliope-empty").replace("</xml>", '  <block type="neopixel_show" id="n" x="0" y="200"></block>\n</xml>');
    await start(p, { "main.calliope": strange }, { run: false });
    await p.locator(".robot-says.bad", { hasText: "neopixel_show" }).waitFor();
    assert.equal(await file(p), strange);
    await run(p);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.problems > 0 || document.querySelector("codebude-ide").shadowRoot.textContent.includes("Blocks from an extension"));
    await shot(p, "calliope-strange");
  }],
  ["an example in the app: blocks, the simulator, a button on it", async p => {
    await show(p, "calliope-face");
    await blocks(p);
    await shot(p, "calliope-idle");
    await p.click("#run");
    const frame = await board(p);
    await p.waitForTimeout(1500);
    await shot(p, "calliope-runs");
    const lit = () => frame.locator("svg.sim").first().evaluate(svg => [...svg.querySelectorAll(".sim-led")].map(l => +(parseFloat(getComputedStyle(l).opacity) > 0.3)).join(""));
    const heart = await lit();
    assert.equal(heart.length, 25);
    assert.ok(heart.includes("1"), heart);
    const a = await frame.locator(".sim-button-outer").first().boundingBox();
    await p.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
    await p.waitForTimeout(1500);
    assert.notEqual(await lit(), heart);
    await shot(p, "calliope-pressed");
    await p.click("#stop");
    await ended(p, "Stopped");
  }],
  ["what a program writes is in the console", async p => {
    const program = `<xml xmlns="https://developers.google.com/blockly/xml"><block type="pxt-on-start" id="a" x="0" y="0"><statement name="HANDLER"><block type="serial_writeline" id="b"><value name="text"><shadow type="text"><field name="TEXT">hello from the board</field></shadow></value></block></statement></block></xml>`;
    await start(p, { "main.calliope": program });
    await printed(p, "hello from the board");
  }],
  ["blocks are taken from the toolbox, undone, and kept in the file", async p => {
    await show(p, "calliope-empty");
    await blocks(p);
    const before = await file(p), hat = await p.locator(".blocklyBlockCanvas .blocklyDraggable").first().boundingBox();
    await p.locator(".blocklyToolbox [role=treeitem]").first().click();
    const from = await p.locator(".blocklyFlyout .blocklyDraggable").first().boundingBox();
    await shot(p, "calliope-toolbox");
    await p.mouse.move(from.x + 12, from.y + 8);
    await p.mouse.down();
    await p.mouse.move(hat.x + 60, hat.y + 80, { steps: 8 });
    await p.mouse.move(hat.x + 26, hat.y + 36, { steps: 8 });
    await p.mouse.up();
    await p.waitForFunction(() => /<statement name="HANDLER">/.test(document.querySelector("codebude-ide").files["main.calliope"]));
    assert.match(await file(p), /device_print_message/);
    await p.keyboard.press("Control+z");
    await p.waitForFunction(() => !/device_print_message/.test(document.querySelector("codebude-ide").files["main.calliope"]));
    assert.notEqual(before, "");
  }],
  ["the blocks to choose from can stay beside the program", async desktop => {
    // the choice is kept in the browser, and the other parts run at the same time
    const p = await desktop.context().browser().newPage({ viewport: { width: 1400, height: 860 }, locale: "en-US" });
    try {
      await show(p, "calliope-face");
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
      await shot(p, "calliope-stay");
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
      await show(p, "calliope-face");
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
  ["variables and functions are made with our own dialogs", async p => {
    p.setDefaultTimeout(8000);
    await show(p, "calliope-empty");
    await blocks(p);
    const category = name => p.locator(".blocklyToolboxCategory", { has: p.locator(`.blocklyToolboxCategoryLabel:text-is("${name}")`) }).click();
    await category("Variables");
    await p.locator(".blocklyFlyoutButton").first().click();
    await p.locator("dialog[open] input").first().fill("points");
    await p.locator("dialog[open] button", { hasText: "OK" }).click();
    await p.locator(".blocklyFlyout .blocklyText", { hasText: "points" }).first().waitFor();
    await shot(p, "calliope-variable");
    await category("Advanced");
    await category("Functions");
    await p.locator(".blocklyFlyoutButton").first().click();
    await p.locator("dialog[open] input").first().fill("greet");
    await p.locator("dialog[open] select").first().selectOption("string");
    await shot(p, "calliope-function");
    await p.locator("dialog[open] button", { hasText: "OK" }).click();
    await p.waitForFunction(() => /function_definition/.test(document.querySelector("codebude-ide").files["main.calliope"]));
    const made = await file(p);
    assert.match(made, /name="greet"/);
    assert.match(made, /<arg [^>]*type="string"/);
    const { messages } = await inApp(p, made);
    assert.deepEqual(messages, []);
  }],
  ["looking at a program does not change it", async p => {
    const said = lost(p);
    for (const id of ["calliope-face", "calliope-dice", "calliope-radio"]) {
      await show(p, id);
      await blocks(p);
      await p.waitForTimeout(600);
      assert.equal(await file(p), text(id));
    }
    assert.deepEqual(said, []);
  }],
  ["German: toolbox, blocks, the file for the Calliope", async p => {
    await start(p, { "main.calliope": text("calliope-radio") }, { run: false, lang: "de" });
    await blocks(p);
    const words = async selector => (await p.locator(selector).allTextContents()).join("|").replaceAll("\u00a0", " ");
    assert.match(await words(".blocklyToolbox"), /Grundlagen.*Eingabe.*Funk/s);
    assert.match(await words(".blocklyBlockCanvas"), /über Funk empfangen.*setze Funkgruppe auf/s);
    await p.locator(".blocklyToolbox [role=treeitem]", { hasText: "Funk" }).first().click();
    await shot(p, "calliope-german");
    await p.keyboard.press("Escape");
    const [download] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Als Datei sichern" }).click()]);
    assert.match(download.suggestedFilename(), /^mini-.*\.hex$/);
    assert.match(fs.readFileSync(await download.path(), "latin1").slice(0, 60), /^:/);
    await shot(p, "calliope-saved");
  }],
  ...[["dap", "mbcodal"], ["hid", "mbdal"], ["jlink", "mbdal"]].map(([kind, variant]) => [`a real Calliope by USB (${kind}): the program for this board is sent and started`, async p => {
    await p.addInitScript(pretend, kind);
    await show(p, "calliope-dice");
    await blocks(p);
    const send = p.locator("#to-board"), says = p.locator(".robot-says");
    assert.equal(await send.textContent(), "To the Calliope");
    await send.click();
    await says.getByText("is on the Calliope and runs").waitFor();
    await shot(p, "calliope-sent-" + kind);
    // other tests may have opened the example too: then this one is "Dice 2", and the name is in the file
    const name = (await p.getByText(/^Dice( \d+)?$/).first().textContent()).trim(), wanted = await p.evaluate(async ([xml, variant, name]) => {
      const { default: Calliope } = await import("/app/standalone/calliope/index.js"), calliope = new Calliope({ isGerman: () => false, page: null });
      const hex = (await calliope.program(xml, name)).hexes[variant], got = new TextDecoder().decode(new Uint8Array(board.got));
      return { isSame: got === hex, size: hex.length, isStarted: board.isStarted, isOpen: board.isOpen, asked: board.asked };
    }, [text("calliope-dice"), variant, name]);
    assert.ok(wanted.size > 6e5);
    assert.deepEqual({ ...wanted, size: 0 }, { isSame: true, size: 0, isStarted: true, isOpen: false, asked: 1 });
    // the second time nobody is asked; and what goes wrong is said
    const fails = async (change, words) => {
      await p.evaluate(change);
      await send.click();
      await p.locator(".robot-says.bad", { hasText: words }).waitFor();
      assert.ok(await send.isEnabled());
      assert.equal(await p.evaluate(() => board.isOpen), false);
      await p.evaluate(() => Object.assign(board, { got: [], end: 0, unplugAt: Infinity, trouble: null, cancel: false }));
    };
    // the menu has it too
    await p.evaluate(() => { board.isStarted = false; });
    await p.click('[data-menu="run"]');
    assert.deepEqual((await p.getByRole("menuitem").allTextContents()).filter(t => /Calliope|file$/.test(t)), ["To the Calliope", "Save as a file"]);
    assert.deepEqual(await p.getByRole("menuitem").evaluateAll(all => all.filter(b => b.offsetWidth && b.closest(".menu > div")).filter(b => {
      const r = b.getBoundingClientRect();
      return [8, r.width / 2, r.width - 8].some(x => !b.contains(document.elementFromPoint(r.left + x, r.top + r.height / 2)));
    }).map(b => b.textContent)), [], "nothing lies on the menu");
    await p.getByRole("menuitem", { name: "To the Calliope" }).click();
    await p.waitForFunction(() => board.isStarted);
    await p.locator("#to-board:enabled").waitFor();
    await fails(() => Object.assign(board, { got: [], end: 5 }), "does not take the program");
    await fails(() => Object.assign(board, { unplugAt: 9000 }), "was unplugged");
    await fails(() => Object.assign(board, { trouble: "SecurityError" }), "does not allow access");
    await fails(() => Object.assign(board, { trouble: "NetworkError" }), "in use by another");
    assert.equal(await p.evaluate(() => board.asked), 1);
    await fails(() => Object.assign(board, { cancel: true }), "No Calliope was chosen");
    await fits(p, kind);
  }]),
  ["a browser without USB offers the file", async p => {
    await p.addInitScript(() => { delete Navigator.prototype.usb; });
    await show(p, "calliope-face");
    await blocks(p);
    assert.deepEqual(await p.locator("#actions button:visible").evaluateAll(all => all.map(b => b.id)), ["run", "to-file", "stop"]);
    // from the simulator alone: the blocks come back, because they say what to do with the file
    await p.click('[data-show="visual"]');
    const [download] = await Promise.all([p.waitForEvent("download"), p.click("#to-file")]);
    assert.match(download.suggestedFilename(), /\.hex$/);
    await p.locator(".robot-says", { hasText: "is in your downloads" }).waitFor();
    await fits(p, "file");
  }],
  ["a .hex file is opened as a project; others are refused", async p => {
    await p.goto(base);
    await p.waitForSelector("html[data-ready]");
    const hex = await inPage(p, async (calliope, xml) => (await calliope.program(xml, "From MakeCode")).hex, text("calliope-dice"));
    await p.setInputFiles("#zip", { name: "strange.hex", mimeType: "application/octet-stream", buffer: Buffer.from(":00000001FF\n") });
    await p.getByText("This file holds no blocks").waitFor();
    await p.setInputFiles("#zip", { name: "mini-x.hex", mimeType: "application/octet-stream", buffer: Buffer.from(hex) });
    await blocks(p);
    assert.equal(await file(p), text("calliope-dice"));
    await p.getByText("From MakeCode").first().waitFor();
  }],
  ["a small window", async p => {
    await p.setViewportSize({ width: 390, height: 780 });
    await start(p, { "main.calliope": text("calliope-dice") }, { layout: "compact" });
    await board(p);
    await shot(p, "calliope-small");
  }],
  ["dark and light in the compact layout", async p => {
    await start(p, { "main.calliope": text("calliope-dice") }, { layout: "compact" });
    await p.waitForFunction(s => document.querySelector("codebude-ide").shadowRoot.querySelector(s), ".web iframe:not(.coming)");
    await themed(p, ".web iframe:not(.coming)");
  }],
]);

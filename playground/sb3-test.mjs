// node playground/sb3-test.mjs [file.sb3 …]: projects of Scratch become Java that compiles and runs. SHOW=1 prints the Java, PICTURE=folder keeps pictures.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(), context = await browser.newContext({ locale: "en-US" }), p = await context.newPage(), problems = [];
p.setDefaultTimeout(20000);
p.on("pageerror", e => problems.push(e.stack ?? e.message));
await p.goto(base + "app/#example=classes");
await p.waitForFunction(() => document.querySelector("codebude-ide")?.state.ready);

/** Opens an .sb3 as a user does, starts it and returns what became of it. */
async function open(name, buffer) {
  const before = problems.length;
  await p.evaluate(() => { document.getElementById("toast").textContent = ""; });
  await p.setInputFiles("#zip", { name, mimeType: "application/octet-stream", buffer });
  await p.locator('dialog input[value="java"]').check();
  await p.locator("dialog #ok").first().click();
  await p.waitForFunction(() => /Java now|not a project/.test(document.getElementById("toast").textContent));
  const toast = await p.textContent("#toast");
  if (/not a project/.test(toast)) return { toast };
  await p.waitForFunction(() => document.querySelector("codebude-ide")?.files["MyStage.java"] && document.querySelector("codebude-ide").state.ready);
  const files = await p.evaluate(() => document.querySelector("codebude-ide").files);
  if (process.env.SHOW) for (const [file, text] of Object.entries(files)) if (file !== "ScratchValues.java") console.log(`---- ${file}\n${text}`);
  await p.evaluate(() => { document.querySelector("codebude-ide").run(); });
  await p.waitForFunction(() => { const s = document.querySelector("codebude-ide").state; return s.running || s.errors; }).catch(() => { });
  await p.waitForTimeout(1500);
  if (process.env.PICTURE) await p.screenshot({ path: path.join(process.env.PICTURE, path.basename(name, ".sb3") + ".png") });
  const state = await p.evaluate(() => { const i = document.querySelector("codebude-ide"); return { running: i.state.running, count: i.state.errors, problems: i.state.errors ? [...i.shadowRoot.querySelectorAll(".problem, [class*=problem] li, .problems button")].map(x => x.innerText.replaceAll("\n", " ")).slice(0, 12) : [], console: i.state.console }; });
  await p.evaluate(() => document.querySelector("codebude-ide").stop());
  return { toast, files, ...state, errors: problems.slice(before) };
}

if (process.argv.length > 2) {
  let bad = 0;
  for (const file of process.argv.slice(2)) {
    const r = await open(path.basename(file), fs.readFileSync(file)).catch(e => ({ toast: "STUCK " + e.message.split("\n")[0], errors: problems.splice(0) }));
    const wrong = r.problems ?? [], fine = r.running && !r.count && !r.errors.length && !/Exception|Error/.test(r.console);
    if (!fine) bad++;
    console.log(`${fine ? "ok    " : "LOOK  "} ${path.basename(file)}: ${r.toast}${fine ? "" : "\n   " + [...wrong, ...r.errors ?? [], (r.console ?? "").slice(0, 400)].join("\n   ")}`);
  }
  await browser.close();
  server.close();
  process.exit(bad ? 1 : 0);
}

// ---- a project with every block there is

let next = 0;
/** Blocks of one target; `script(hat, …blocks)` chains them. */
function target(fields) {
  const blocks = {}, add = (b, parent) => {
    const id = "b" + next++;
    const { opcode, inputs = {}, fields = {}, mutation } = b;
    blocks[id] = { opcode, next: null, parent, inputs: {}, fields, shadow: !!b.shadow, topLevel: !parent, ...mutation && { mutation } };
    for (const [name, v] of Object.entries(inputs)) blocks[id].inputs[name] = Array.isArray(v) ? typeof v[0] === "number" ? [1, v] : [2, chain(v, id)] : [v.shadow ? 1 : 2, add(v, id)];
    return id;
  }, chain = (list, parent) => {
    let first = null, last = null;
    for (const b of list) {
      const id = add(b, last ?? parent ?? null);
      if (last) blocks[last].next = id; else first = id;
      last = id;
    }
    return first;
  };
  return { ...fields, blocks, script(...list) { chain(list, null); return this; } };
}
const b = (opcode, inputs = {}, fields = {}, more = {}) => ({ opcode, inputs, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, Array.isArray(v) ? v : [v, null]])), ...more });
const n = v => [4, String(v)], t = v => [10, v], menu = (name, v) => b(name.toLowerCase(), {}, { [name]: v }, { shadow: true });
const score = ["score", "v1"], word = ["my word!", "v2"], items = ["class", "l1"], own = ["speed", "v3"];
const read = v => b("data_variable", {}, { VARIABLE: v }), log = v => b("data_addtolist", { ITEM: v }, { LIST: ["log", "l2"] });
const flag = b("event_whenflagclicked"), image = 'data:<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40"><rect width="60" height="40" fill="COLOR"/></svg>'.slice(5);
const svg = (id, color, x = 30, y = 20) => ({ name: id + " 1", assetId: id, md5ext: id + ".svg", dataFormat: "svg", rotationCenterX: x, rotationCenterY: y });
const math = (op, a, c) => b("operator_" + op, { NUM1: a, NUM2: c }), rule = (op, a, c) => b("operator_" + op, { OPERAND1: a, OPERAND2: c }), effect = (name, value) => ({ EFFECT: name });

const stage = target({ isStage: true, name: "Stage", currentCostume: 0, costumes: [{ ...svg("sky", "") }], sounds: [{ name: "pop", assetId: "pop", md5ext: "pop.wav", dataFormat: "wav" }], variables: { v1: ["score", 0], v2: ["my word!", "hello"] }, lists: { l1: ["class", ["a", 2]], l2: ["log", []] } })
  .script(b("event_whenstageclicked"), b("looks_nextbackdrop")).script(flag, b("sensing_resettimer"), b("looks_switchbackdropto", { BACKDROP: menu("BACKDROP", "next backdrop") }), b("control_create_clone_of", { CLONE_OPTION: menu("CLONE_OPTION", "Ball 2") }))
  .script(b("event_whenbroadcastreceived", {}, { BROADCAST_OPTION: "go" }), b("data_changevariableby", { VALUE: n(100) }, { VARIABLE: score }));
const cat = target({ name: "class", currentCostume: 0, costumes: [svg("cat", "", 10, 5)], sounds: [{ name: "pop", assetId: "pop", md5ext: "pop.wav", dataFormat: "wav" }], variables: { v3: ["speed", "2.5"] }, x: 10.123456, y: -20, direction: 45, size: 80, rotationStyle: "left-right", visible: true, layerOrder: 2 });
// how text, numbers and lists behave
cat.script(flag,
  log(math("divide", n(1), n(2))), log(math("mod", n(-1), n(5))), log(rule("equals", t("10"), n(10))), log(rule("equals", t("ABC"), t("abc"))), log(rule("lt", t("9"), t("10"))),
  log(b("operator_join", { STRING1: t("a \"quote\" \\"), STRING2: math("add", n(1), n(2)) })), log(b("operator_letter_of", { LETTER: n(1), STRING: t("world") })), log(b("operator_length", { STRING: t("world") })),
  log(b("operator_contains", { STRING1: t("Apple"), STRING2: t("a") })), log(b("operator_round", { NUM: n(2.6) })), log(b("operator_mathop", { NUM: n(-3) }, { OPERATOR: "abs" })),
  b("data_setvariableto", { VALUE: n("007") }, { VARIABLE: score }), b("control_repeat", { TIMES: n(3), SUBSTACK: [b("control_repeat", { TIMES: n(2), SUBSTACK: [b("data_changevariableby", { VALUE: read(own) }, { VARIABLE: score })] })] }), log(read(score)),
  b("data_setvariableto", { VALUE: read(score) }, { VARIABLE: word }), b("data_changevariableby", { VALUE: n(1) }, { VARIABLE: word }), log(read(word)),
  b("data_insertatlist", { ITEM: t("first"), INDEX: n(1) }, { LIST: items }), b("data_replaceitemoflist", { ITEM: n(5), INDEX: n(3) }, { LIST: items }), b("data_deleteoflist", { INDEX: n(2) }, { LIST: items }), log(b("data_listcontents", {}, { LIST: items })),
  log(b("data_itemoflist", { INDEX: n(1) }, { LIST: items })), log(b("data_itemnumoflist", { ITEM: t("5") }, { LIST: items })), log(b("data_lengthoflist", {}, { LIST: items })), log(b("data_listcontainsitem", { ITEM: t("FIRST") }, { LIST: items })),
  b("procedures_call", { a1: t("4"), a2: n(3), a3: rule("gt", n(1), n(2)) }, {}, { mutation: { proccode: "move %n %s if %b", argumentids: '["a1","a2","a3"]' } }), b("event_broadcast", { BROADCAST_INPUT: [11, "go", "m1"] }),
  b("control_if_else", { CONDITION: b("operator_not", { OPERAND: rule("and", rule("gt", read(score), n(50)), rule("or", b("sensing_mousedown"), b("sensing_touchingobject", { TOUCHINGOBJECTMENU: menu("TOUCHINGOBJECTMENU", "_edge_") }))) }), SUBSTACK: [log(t("then"))], SUBSTACK2: [log(t("else"))] }),
  log(t("end")), b("control_stop", {}, { STOP_OPTION: "this script" }));
const prototype = b("procedures_prototype", {}, {}, { shadow: true, mutation: { proccode: "move %n %s if %b", argumentids: '["a1","a2","a3"]', argumentnames: '["how far","int","yes?"]' } });
cat.script(b("procedures_definition", { custom_block: prototype }), log(math("multiply", b("argument_reporter_string_number", {}, { VALUE: "how far" }), n(2))), log(b("argument_reporter_string_number", {}, { VALUE: "int" })), b("control_if", { CONDITION: b("argument_reporter_boolean", {}, { VALUE: "yes?" }) }));
// everything else has to compile
cat.script(b("event_whenkeypressed", {}, { KEY_OPTION: "space" }), b("motion_movesteps", { STEPS: n(10) }), b("motion_turnright", { DEGREES: n(15) }), b("motion_turnleft", { DEGREES: t("15") }), b("motion_goto", { TO: menu("TO", "_random_") }), b("motion_goto", { TO: menu("TO", "Ball 2") }), b("motion_gotoxy", { X: n(""), Y: b("operator_random", { FROM: n(1), TO: n(2.5) }) }),
  b("motion_pointindirection", { DIRECTION: n(90) }), b("motion_pointtowards", { TOWARDS: menu("TOWARDS", "Ball 2") }), b("motion_changexby", { DX: n(1) }), b("motion_changeyby", { DY: n(1) }), b("motion_setx", { X: b("motion_yposition") }), b("motion_sety", { Y: b("motion_xposition") }), b("motion_ifonedgebounce"), b("motion_setrotationstyle", {}, { STYLE: "don't rotate" }),
  b("motion_glidesecstoxy", { SECS: n(1), X: n(0), Y: n(0) }), b("motion_glideto", { SECS: n(1), TO: menu("TO", "Ball 2") }), b("looks_sayforsecs", { MESSAGE: t("Hi"), SECS: n(2) }), b("looks_say", { MESSAGE: read(score) }), b("looks_thinkforsecs", { MESSAGE: t("Hm"), SECS: n(2) }), b("looks_think", { MESSAGE: b("sensing_answer") }),
  b("looks_switchcostumeto", { COSTUME: menu("COSTUME", "cat 1") }), b("looks_switchcostumeto", { COSTUME: n(1) }), b("looks_switchcostumeto", { COSTUME: b("operator_join", { STRING1: t("cat "), STRING2: n(1) }) }), b("looks_nextcostume"), b("looks_switchbackdropto", { BACKDROP: menu("BACKDROP", "sky 1") }), b("looks_nextbackdrop"), b("looks_changesizeby", { CHANGE: n(1) }), b("looks_setsizeto", { SIZE: b("looks_size") }),
  b("looks_gotofrontback", {}, { FRONT_BACK: "front" }), b("looks_goforwardbackwardlayers", { NUM: n(1) }, { FORWARD_BACKWARD: "backward" }), b("looks_goforwardbackwardlayers", { NUM: read(score) }, { FORWARD_BACKWARD: "forward" }), ...["COLOR", "BRIGHTNESS", "GHOST", "WHIRL"].flatMap(e => [b("looks_changeeffectby", { CHANGE: n(1) }, effect(e)), b("looks_seteffectto", { VALUE: n(1) }, effect(e))]), b("looks_cleargraphiceffects"), b("looks_show"), b("looks_hide"),
  b("sound_play", { SOUND_MENU: menu("SOUND_MENU", "pop") }), b("sound_playuntildone", { SOUND_MENU: menu("SOUND_MENU", "pop") }), b("sound_stopallsounds"), b("sound_setvolumeto", { VOLUME: b("sound_volume") }), b("sound_changevolumeby", { VOLUME: n(1) }), b("event_broadcastandwait", { BROADCAST_INPUT: [11, "go", "m1"] }),
  b("sensing_askandwait", { QUESTION: t("Name?") }), b("sensing_setdragmode", {}, { DRAG_MODE: "draggable" }), b("control_wait", { DURATION: n(1) }), b("control_repeat_until", { CONDITION: b("sensing_mousedown"), SUBSTACK: [b("looks_nextcostume")] }), b("control_repeat", { TIMES: n(10), SUBSTACK: [b("control_wait", { DURATION: n(1) }), b("looks_show")] }),
  b("data_showvariable", {}, { VARIABLE: score }), b("data_hidevariable", {}, { VARIABLE: score }), b("pen_clear"), b("pen_stamp"), b("pen_penDown"), b("pen_penUp"), b("pen_setPenColorToColor", { COLOR: [9, "#ff0000"] }), b("pen_setPenSizeTo", { SIZE: n(2) }), b("pen_changePenSizeBy", { SIZE: n(2) }), b("music_playDrumForBeats", { BEATS: n(1) }), b("control_stop", {}, { STOP_OPTION: "other scripts in sprite" }));
cat.script(b("event_whenkeypressed", {}, { KEY_OPTION: "any" }), ...[b("sensing_touchingobject", { TOUCHINGOBJECTMENU: menu("TOUCHINGOBJECTMENU", "Ball 2") }), b("sensing_touchingobject", { TOUCHINGOBJECTMENU: menu("TOUCHINGOBJECTMENU", "_mouse_") }), b("sensing_touchingcolor", { COLOR: [9, "#00ff00"] }), b("sensing_coloristouchingcolor", { COLOR: [9, "#00ff00"], COLOR2: [9, "#00ff01"] }), b("sensing_distanceto", { DISTANCETOMENU: menu("DISTANCETOMENU", "Ball 2") }),
  b("sensing_distanceto", { DISTANCETOMENU: menu("DISTANCETOMENU", "_mouse_") }), b("sensing_keypressed", { KEY_OPTION: menu("KEY_OPTION", "left arrow") }), b("sensing_mousex"), b("sensing_mousey"), b("sensing_timer"), b("sensing_dayssince2000"), b("sensing_of", { OBJECT: menu("OBJECT", "Ball 2") }, { PROPERTY: "x position" }), b("sensing_loudness"), b("sensing_username"),
  ...["YEAR", "MONTH", "DATE", "DAYOFWEEK", "HOUR", "MINUTE", "SECOND"].map(c => b("sensing_current", {}, { CURRENTMENU: c })), b("motion_direction"), b("looks_costumenumbername", {}, { NUMBER_NAME: "number" }), b("looks_costumenumbername", {}, { NUMBER_NAME: "name" }), b("looks_backdropnumbername", {}, { NUMBER_NAME: "name" }),
  ...["floor", "ceiling", "sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "ln", "log", "e ^", "10 ^"].map(o => b("operator_mathop", { NUM: n(1) }, { OPERATOR: o }))].map(log), b("control_if", {}));
cat.script(b("event_whenkeypressed", {}, { KEY_OPTION: "," }), b("looks_show")).script(b("event_whenbackdropswitchesto", {}, { BACKDROP: "sky 1" }), b("looks_show")).script(b("event_whengreaterthan", { VALUE: n(10) }, { WHENGREATERTHANMENU: "LOUDNESS" }), b("looks_show")).script(b("motion_movesteps", { STEPS: n(1) }));
const ball = target({ name: "Ball 2", currentCostume: 1, costumes: [svg("ball", ""), svg("ball", ""), { ...svg("gone", ""), name: "gone" }], variables: { v4: ["clones", 0] }, x: -100, y: 50, layerOrder: 1 })
  .script(flag, b("control_forever", { SUBSTACK: [b("motion_changexby", { DX: n(1) }), b("control_wait", { DURATION: n(0.5) })] })).script(flag, b("control_forever", { SUBSTACK: [b("motion_turnright", { DEGREES: n(3) })] })).script(flag, b("control_create_clone_of", { CLONE_OPTION: menu("CLONE_OPTION", "_myself_") }))
  .script(b("control_start_as_clone"), b("motion_sety", { Y: n(-100) }), log(t("clone")), b("control_forever", { SUBSTACK: [b("motion_changeyby", { DY: n(1) })] })).script(b("event_whenthisspriteclicked"), b("control_delete_this_clone"), b("motion_movesteps", { STEPS: n(1) }));

const wav = Buffer.alloc(44 + 200);
wav.write("RIFF", 0); wav.writeUInt32LE(236, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(200, 40);
const plain = ({ script, ...rest }) => rest, contents = { "project.json": JSON.stringify({ targets: [stage, cat, ball].map(plain), monitors: [{ id: "v1", opcode: "data_variable", visible: true, spriteName: null, params: { VARIABLE: "score" } }] }), "sky.svg": image.replace("COLOR", "skyblue").replaceAll("60", "480").replaceAll("40", "360"), "cat.svg": image.replace("COLOR", "orange"), "ball.svg": image.replace("COLOR", "red"), "pop.wav": [...wav] };
const zipped = files => p.evaluate(async files => {
  const { zip } = await import("/app/standalone/codebude-ide.js"), out = await zip(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : new Uint8Array(v)]));
  return [...new Uint8Array(out instanceof Blob ? await out.arrayBuffer() : out)];
}, files).then(Buffer.from);

const r = await open("All blocks.sb3", await zipped(contents));
assert.deepEqual(r.problems, []);
assert.deepEqual(r.errors, []);
assert.ok(r.running && !r.count, r.console);
assert.doesNotMatch(r.console, /Exception/);
const all = Object.values(r.files).join("\n");
for (const part of ["TODO Scratch: playDrumForBeats", "TODO Scratch: stop [other scripts in sprite]", "TODO Scratch: a script that starts with \"whengreaterthan", "showVariable(\"score\"", "setRotationCenter(10, 5)", "setPosition(10.12, -20)", "every(0.5)", "this.isClone()"]) assert.ok(all.includes(part), part);
assert.match(r.files["README.md"], /"gone" is missing/);
console.log("ok      every block compiles and the project runs");

// what the list `log` holds, and that without a doubt only one clone per request came to be
const main = r.files["MyStage.java"].replace("window.setStage(new MyStage());", "window.setStage(new MyStage());\n    for (Object o : MyStage.log) System.out.println(\"> \" + ScratchValues.str(o));\n    System.out.println(\"score \" + MyStage.score);");
await p.evaluate(main => document.querySelector("codebude-ide").setFile("MyStage.java", main), main);
await p.evaluate(() => { document.querySelector("codebude-ide").run(); });
await p.waitForFunction(() => { const s = document.querySelector("codebude-ide").state; return /score/.test(s.console) || s.errors; });
const lines = (await p.evaluate(() => document.querySelector("codebude-ide").state.console)).split("\n").filter(l => l.startsWith("> ")).map(l => l.slice(2));
assert.deepEqual(lines.filter(l => l !== "clone"), ["0.5", "4", "true", "true", "true", "a \"quote\" \\3", "w", "5", "true", "3", "3", "22", "23", "first 5", "first", "2", "2", "true", "8", "3", "then", "end"]);
assert.equal(lines.filter(l => l === "clone").length, 2);
console.log("ok      values, lists, clones and custom blocks behave as in Scratch");

assert.match((await open("broken.sb3", Buffer.from("nothing"))).toast, /not a project/);
console.log("ok      something else is refused");
assert.deepEqual(problems, []);
await browser.close();
server.close();

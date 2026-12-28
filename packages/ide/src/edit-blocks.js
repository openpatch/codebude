// The editor for robot files: blocks in the middle, and above them what is connected to the EV3.
// Blockly does not work inside a shadow root (it looks at the document for what has the focus), so its part is a child of the IDE that is shown through a slot.
import * as Blockly from "blockly/core";
import * as german from "blockly/msg/de";
import * as english from "blockly/msg/en";
import { COLOURS, definitions, forToolbox, symbolPath, toolbox } from "@code-bude/ev3/blocks";
import { compile, everyBlock } from "@code-bude/ev3/compiler";
import { DEVICES, MOTORS, SENSORS, readProject, writeProject } from "@code-bude/ev3/project";
import { WORLDS } from "@code-bude/ev3/worlds";
import { askFields, button, gap, make, menuButton } from "./edit-parts.js";
import { openMenu } from "./menu.js";

/** Blockly's pictures and pointers. It puts their addresses together from a folder and a name; bundlers move and rename files, so the real address is put in afterwards. */
const MEDIA = "data:,/", PICTURES = {
  "resize-handle.svg": new URL("./blockly/resize-handle.svg", import.meta.url).href,
  "delete-icon.svg": new URL("./blockly/delete-icon.svg", import.meta.url).href,
  "foldout-icon.svg": new URL("./blockly/foldout-icon.svg", import.meta.url).href,
  "handopen.cur": new URL("./blockly/handopen.cur", import.meta.url).href,
  "handclosed.cur": new URL("./blockly/handclosed.cur", import.meta.url).href,
  "handdelete.cur": new URL("./blockly/handdelete.cur", import.meta.url).href,
};
const realAddress = text => text.replace(/data:,\/*([\w-]+\.(?:svg|cur))/g, (all, name) => PICTURES[name] ?? all);
function givePictures(box) {
  const style = document.getElementById("blockly-common-style");
  if (style?.textContent.includes(MEDIA.slice(0, -1))) style.textContent = realAddress(style.textContent);
  const change = root => {
    for (const image of root.querySelectorAll?.("image") ?? []) if (image.getAttribute("href")?.startsWith("data:,/")) image.setAttribute("href", realAddress(image.getAttribute("href")));
  };
  change(box);
  new MutationObserver(list => { for (const { addedNodes } of list) for (const n of addedNodes) change(n.parentNode ?? n); }).observe(box, { childList: true, subtree: true });
}

const en = {
  ports: "Connections of the EV3", port: p => `Port ${p}`, nothing: "nothing", empty: "Nothing connected. Click to choose.", choose: "Click to change",
  devices: { color: "Colour sensor", ultrasonic: "Ultrasonic sensor", touch: "Touch sensor", gyro: "Gyro sensor", infrared: "Infrared sensor", large: "Large motor", medium: "Medium motor" },
  places: { left: "left", middle: "in the middle", right: "right", front: "at the front", back: "at the back" }, looks: { color: "On the robot: ", ultrasonic: "On the robot: ", infrared: "On the robot: ", touch: "On the robot: " },
  colours: ["none", "black", "blue", "green", "yellow", "red", "white", "brown"], pressed: "pressed", released: "free",
  simulation: "Simulation", build: "Robot …", buildTitle: "How the robot is built", wheel: "Diameter of the wheels in cm", track: "Distance between the wheels in cm", left: "Left wheel", right: "Right wheel", ok: "OK", cancel: "Cancel",
  robot: "EV3", connected: how => `Connected by ${how === "USB" ? "USB" : "Bluetooth"}`, usb: "Connect by USB", bluetooth: "Connect by Bluetooth", disconnect: "Disconnect", start: "On the robot", startAbout: "Send the program to the EV3 and start it", stop: "Stop the robot", files: "Save for the EV3's drive (.uf2) …", rbf: "Save as program file (.rbf) …",
  noUsb: "This browser cannot connect to an EV3 by cable. Edge and Chrome on a computer can. Everywhere else: save the program for the EV3's drive.", trial: "Connecting to a real EV3 is new and has not been tried with every one yet.",
  sending: share => `Sending … ${Math.round(share * 100)} %`, started: "The program runs on the EV3.", halted: "The EV3 has stopped.", other: "Something else is connected to the EV3 than shown here.", take: "Take over",
  saved: "In your downloads. With firmware 1.10E or newer the EV3 is a USB drive: copy the file there, and it starts.", savedRbf: "In your downloads, in the format of the EV3 itself.",
  errors: { noAccess: "The browser cannot open the EV3. Does another program use it, or does Linux not allow it?", noAnswer: "The EV3 does not answer. Is it switched on, with LEGO's own firmware?", gone: "The connection to the EV3 is lost.", refused: "The EV3 did not accept this.", full: "There is no space left on the EV3." },
  smaller: "Smaller", bigger: "Larger", fit: "Show everything", undo: "Undo", redo: "Redo", newVariable: "Make a variable", variableName: "Name of the variable", newBlock: "Make a block", blockName: "What does the block do?", name: "Name", damaged: "This file is damaged and cannot be shown as blocks.", code: "Blocks",
};
const de = {
  ports: "Anschlüsse des EV3", port: p => `Anschluss ${p}`, nothing: "nichts", empty: "Nichts angeschlossen. Klicke, um etwas zu wählen.", choose: "Klicke, um das zu ändern",
  devices: { color: "Farbsensor", ultrasonic: "Ultraschallsensor", touch: "Berührungssensor", gyro: "Kreiselsensor", infrared: "Infrarotsensor", large: "Großer Motor", medium: "Mittlerer Motor" },
  places: { left: "links", middle: "in der Mitte", right: "rechts", front: "vorne", back: "hinten" }, looks: { color: "Am Roboter: ", ultrasonic: "Am Roboter: ", infrared: "Am Roboter: ", touch: "Am Roboter: " },
  colours: ["keine", "schwarz", "blau", "grün", "gelb", "rot", "weiß", "braun"], pressed: "gedrückt", released: "frei",
  simulation: "Simulation", build: "Roboter …", buildTitle: "Wie der Roboter gebaut ist", wheel: "Durchmesser der Räder in cm", track: "Abstand der Räder in cm", left: "Linkes Rad", right: "Rechtes Rad", ok: "OK", cancel: "Abbrechen",
  robot: "EV3", connected: how => `Verbunden über ${how === "USB" ? "USB" : "Bluetooth"}`, usb: "Über USB verbinden", bluetooth: "Über Bluetooth verbinden", disconnect: "Trennen", start: "Auf dem Roboter", startAbout: "Das Programm auf den EV3 übertragen und starten", stop: "Roboter anhalten", files: "Für das EV3-Laufwerk speichern (.uf2) …", rbf: "Als Programmdatei speichern (.rbf) …",
  noUsb: "Dieser Browser kann sich nicht über das Kabel mit einem EV3 verbinden. Edge und Chrome am Computer können es. Überall sonst: Speichere das Programm für das EV3-Laufwerk.", trial: "Die Verbindung mit einem echten EV3 ist neu und noch nicht mit jedem ausprobiert.",
  sending: share => `Wird übertragen … ${Math.round(share * 100)} %`, started: "Das Programm läuft auf dem EV3.", halted: "Der EV3 hat angehalten.", other: "Am EV3 ist etwas anderes angeschlossen, als hier steht.", take: "Übernehmen",
  saved: "Liegt in deinen Downloads. Ab Firmware 1.10E ist der EV3 ein USB-Laufwerk: Kopiere die Datei dorthin, dann startet sie.", savedRbf: "Liegt in deinen Downloads, im Format des EV3 selbst.",
  errors: { noAccess: "Der Browser kann den EV3 nicht öffnen. Benutzt ihn ein anderes Programm, oder erlaubt Linux es nicht?", noAnswer: "Der EV3 antwortet nicht. Ist er eingeschaltet, mit der Firmware von LEGO?", gone: "Die Verbindung zum EV3 ist weg.", refused: "Der EV3 hat das nicht angenommen.", full: "Auf dem EV3 ist kein Platz mehr." },
  smaller: "Kleiner", bigger: "Größer", fit: "Alles zeigen", undo: "Rückgängig", redo: "Wiederholen", newVariable: "Neue Variable", variableName: "Name der Variablen", newBlock: "Neuer Block", blockName: "Was macht der Block?", name: "Name", damaged: "Diese Datei ist beschädigt und lässt sich nicht als Blöcke zeigen.", code: "Blöcke",
};

const HEAD = `
codebude-ide > .codebude-blocks { position: absolute; inset: 0; font: 14px/1.4 system-ui, sans-serif; }
.codebude-blocks .blocklySvg { background: var(--background, #fff); outline: none; }
.codebude-blocks .blocklyMainBackground { stroke: none; }
.codebude-blocks .blocklyGridPattern line, .codebude-blocks pattern line { stroke: var(--line, #ccc); }
.codebude-blocks .blocklyToolbox { background: var(--panel, #f5f5f5); border-inline-end: 1px solid var(--line, #ddd); padding: 4px 0; color: var(--text, #222); scrollbar-width: thin; }
.codebude-blocks .blocklyToolboxCategory { height: auto; margin: 0; padding: 5px 4px; border: 0 !important; border-radius: 0; line-height: 1.2; }
.codebude-blocks .blocklyToolboxCategory:hover { background: var(--hover, #eee) !important; }
.codebude-blocks .blocklyToolboxSelected, .codebude-blocks .blocklyToolboxSelected:hover { background: var(--hover, #eee) !important; }
.codebude-blocks .blocklyTreeRowContentContainer { display: flex; flex-direction: column; align-items: center; gap: 3px; pointer-events: none; }
.codebude-blocks .blocklyToolboxCategoryIcon { width: 18px; height: 18px; border-radius: 50%; background: var(--dot); visibility: visible; }
${Object.entries(COLOURS).map(([id, c]) => `.codebude-blocks .ev3-${id} { --dot: ${c}; }`).join("\n")}
.codebude-blocks .blocklyToolboxCategoryContainer { height: auto; }
.codebude-blocks .blocklyToolboxCategoryLabel { font: 11.5px/1.2 system-ui, sans-serif; color: var(--text, #222); }
.codebude-blocks .blocklyFlyoutBackground { fill: var(--panel, #f5f5f5); fill-opacity: .97; }
.codebude-blocks .blocklyFlyoutButton .blocklyText, .codebude-blocks .blocklyFlyoutButton text { fill: var(--text, #222) !important; }
.codebude-blocks .blocklyFlyoutButtonBackground { fill: var(--background, #fff); stroke: var(--line, #ccc); }
.codebude-blocks .blocklyFlyoutButtonShadow { fill: none; }
.codebude-blocks .blocklyScrollbarHandle { fill: var(--soft, #888); fill-opacity: .35; }
.codebude-blocks .runs > .blocklyPath { stroke: #ffd84a; stroke-width: 3px; }
.codebude-blocks .wrong > .blocklyPath { stroke: #d02020; stroke-width: 3px; stroke-dasharray: 7 4; }
.codebude-blocks .blocklyBubble .blocklyDraggable { fill: #f2cf45; stroke: #d9b52e; }
.codebude-blocks .blocklyBubbleTail { display: none; }
.codebude-blocks .blocklyTextarea, .codebude-blocks .blocklyCommentTextarea { background: #fff7cf !important; color: #333 !important; font: 14px/1.35 system-ui, sans-serif; }
`;
export const blocksStyle = `
.blocks-editor { position: relative; }
.ports { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 5px 8px; border-bottom: 1px solid var(--line); background: var(--panel); }
.tool .ports button.port { display: grid; grid-template: "name icon" 22px "value value" 16px / 11px 24px; column-gap: 3px; flex: none; min-width: 58px; height: 46px; padding: 3px 6px; justify-content: center; line-height: 1; }
.ports .port b { grid-area: name; font-weight: 600; font-size: 13px; color: var(--soft); align-self: center; }
.tool .ports .port svg { grid-area: icon; width: 24px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ports .port span { grid-area: value; font-size: 12px; font-variant-numeric: tabular-nums; color: light-dark(#1769c2, #7db8f5); text-align: center; }
.ports .port.none svg { color: var(--soft); opacity: .55; }
.ports .port.other { outline: 1.5px dashed var(--error); outline-offset: -2px; }
.ports .devices { display: contents; }
.ports .controls { flex: 1 0 auto; display: flex; align-items: center; justify-content: end; gap: 4px; }
.robot-says { flex: none; display: flex; align-items: center; gap: 10px; min-height: 30px; padding: 3px 12px; border-bottom: 1px solid var(--line); background: color-mix(in srgb, var(--accent) 10%, var(--background)); }
.robot-says.bad { background: color-mix(in srgb, var(--error) 12%, var(--background)); }
.robot-says[hidden] { display: none; }
.robot-says span { flex: 1; }
.blocks-place { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.blocks-editor .view-controls { position: absolute; inset: auto 14px 12px auto; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
@container editor (max-width: 600px) {
  .ports { padding: 2px 4px; }
  .ports .devices { display: flex; gap: 2px; overflow-x: auto; flex: 1 1 100%; }
  .ports .controls { overflow-x: auto; flex: 1 1 100%; justify-content: start; }
  .ports .controls button { flex: none; }
  .tool .ports button.port { min-width: 48px; padding-inline: 3px; }
  .tool .ports button.none { min-width: 36px; grid-template-columns: 10px 15px; }
  .tool .ports .none svg { width: 15px; }
  .blocks-editor .view-controls { inset: auto 4px 4px auto; }
}
@container editor (max-width: 380px) {
  .ports { flex-wrap: nowrap; overflow-x: auto; }
  .ports .devices, .ports .controls { flex: none; }
}
`;

const THEME = Blockly.Theme.defineTheme("codebude", {
  name: "codebude", base: Blockly.Themes.Zelos, startHats: true, fontStyle: { family: "system-ui, sans-serif", weight: "600", size: 11 },
  componentStyles: { workspaceBackgroundColour: "transparent", toolboxBackgroundColour: "", flyoutOpacity: 1, scrollbarOpacity: 0.4, insertionMarkerColour: "#667", insertionMarkerOpacity: 0.3 },
});
let count = 0, asking = null;
// questions of Blockly are asked by the editor in which they come up
Blockly.dialog.setPrompt((message, value, done) => asking ? asking(message, value).then(done) : done(null));

/** Blocks and texts in this language, for all that is made from now on. */
function speak(isGerman) {
  Blockly.setLocale(isGerman ? german : english);
  const all = definitions(isGerman);
  for (const { type } of all) delete Blockly.Blocks[type];
  Blockly.defineBlocksWithJsonArray(all);
}

export class BlocksEditor {
  #T; #o; #p; #text; #box; #ws = null; #ports; #says; #saysTimer = 0; #timer = 0; #isQuiet = false; #emit = 0; #marks = []; #sizes; #start; #menu; #devices = "";

  /**
   * `host`: the IDE's element; `readOnly`; `runner()`: the Ev3 of the IDE, or null while it loads; `name()`: of the project; `onChange(text)`.
   */
  constructor(text, options) {
    const T = this.#T = options.isGerman ? de : en;
    this.#o = options;
    this.#text = text;
    this.#p = readProject(text);
    if (!document.getElementById("codebude-blocks-style")) document.head.append(make("style", { id: "codebude-blocks-style" }, HEAD));
    const slot = `blocks-${++count}`;
    this.#box = make("div", { className: "codebude-blocks" });
    this.#box.slot = slot;
    this.#ports = make("div", { className: "ports", role: "toolbar", ariaLabel: T.ports });
    this.#says = make("div", { className: "robot-says", role: "status", hidden: true });
    const zoom = make("div", { className: "view-controls", role: "group" }, button("smaller", T.smaller, () => this.#ws?.zoomCenter(-1)), button("bigger", T.bigger, () => this.#ws?.zoomCenter(1)), button("fit", T.fit, () => this.#ws?.zoomToFit()));
    const place = make("div", { className: "blocks-place" }, make("slot", { name: slot }), zoom);
    this.element = make("section", { className: "tool blocks-editor" }, this.#ports, this.#says, place);
    this.#showPorts();
    options.host.append(this.#box);
    // Blockly measures its place, so it begins when it can be seen
    this.#sizes = new ResizeObserver(() => {
      if (!place.clientWidth || !place.clientHeight) return;
      if (this.#ws) Blockly.svgResize(this.#ws);
      else this.#begin();
    });
    this.#sizes.observe(place);
    this.#timer = setInterval(() => this.#look(), 120);
  }

  #begin() {
    const o = this.#o, T = this.#T;
    speak(o.isGerman);
    const ws = this.#ws = Blockly.inject(this.#box, {
      readOnly: !!o.readOnly, toolbox: o.readOnly ? undefined : toolbox(o.isGerman, this.#p), renderer: "zelos", theme: THEME, media: MEDIA, sounds: false, trashcan: false, comments: true, maxTrashcanContents: 0,
      grid: { spacing: 28, length: 2, colour: "#ccc", snap: false }, zoom: { controls: false, wheel: true, pinch: true, startScale: 0.75, maxScale: 2, minScale: 0.3, scaleSpeed: 1.15 }, move: { scrollbars: true, drag: true, wheel: true },
    });
    givePictures(this.#box);
    if (!o.readOnly) {
      ws.registerButtonCallback("ev3_new_variable", () => this.#newVariable());
      ws.registerButtonCallback("ev3_new_block", () => this.#newBlock());
      ws.registerToolboxCategoryCallback("ev3_variable", () => [
        { kind: "button", text: T.newVariable, callbackkey: "ev3_new_variable" },
        ...ws.getVariableMap().getAllVariables().flatMap((v, i) => [...i ? [] : ["ev3_set", "ev3_change"].map(t => forToolbox(t, this.#p, { VAR: { id: v.getId() } })), forToolbox("ev3_get", this.#p, { VAR: { id: v.getId() } })]),
      ]);
      ws.registerToolboxCategoryCallback("ev3_own", () => [{ kind: "button", text: T.newBlock, callbackkey: "ev3_new_block" }, ...this.#own().map(NAME => forToolbox("ev3_call", this.#p, { NAME }))]);
    }
    this.#box.addEventListener("pointerdown", () => { asking = (message, value) => this.#ask(message, value); }, true);
    this.#fill();
    ws.addChangeListener(e => this.#changed(e));
    ws.scrollCenter();
    const top = ws.getTopBlocks(true)[0];
    if (top) {
      // the beginning of the program at the top left
      const at = top.getRelativeToSurfaceXY();
      const margin = this.#box.clientWidth <= 600 ? 12 : 40;
      ws.scroll(-(at.x * ws.scale) + margin, -(at.y * ws.scale) + margin);
    }
  }
  #fill() {
    this.#isQuiet = true;
    Blockly.Events.disable();
    try { Blockly.serialization.workspaces.load(this.#p.blocks, this.#ws); } finally {
      Blockly.Events.enable();
      this.#isQuiet = false;
    }
    this.#ws.clearUndo();
    this.#check();
    // twice: the notes come after the blocks
    Blockly.renderManagement.finishQueuedRenders().then(() => Blockly.renderManagement.finishQueuedRenders()).then(() => new Promise(done => setTimeout(done))).then(() => {
      for (const top of this.#p.blocks.blocks?.blocks ?? []) for (const b of everyBlock(top)) if (b.icons?.comment && b.icons.comment.x === undefined) this.#placeNote(this.#ws?.getBlockById(b.id));
    });
  }
  /** Notes hang beside the blocks, not above them. */
  #placeNote(b) {
    const note = b?.getIcon(Blockly.icons.CommentIcon.TYPE);
    if (!note?.bubbleIsVisible()) return;
    const at = b.getRelativeToSurfaceXY();
    // to the right of what is wide in this stack
    const wide = Math.max(...b.getRootBlock().getDescendants(false).filter(o => o.getRelativeToSurfaceXY().y > at.y - 40 && o.getRelativeToSurfaceXY().y < at.y + 80).map(o => o.getRelativeToSurfaceXY().x + o.width));
    note.setBubbleLocation(new Blockly.utils.Coordinate(wide + 24, at.y));
  }
  #own() { return this.#ws.getBlocksByType("ev3_define").map(b => b.getFieldValue("NAME")).filter((n, i, all) => n && all.indexOf(n) === i); }

  async #ask(message, value = "") {
    const T = this.#T, answer = await askFields(this.element, { title: message, fields: [{ name: "name", label: T.name, type: "text", value }], ok: T.ok, cancel: T.cancel });
    return answer?.name.trim() || null;
  }
  async #newVariable() {
    const name = await this.#ask(this.#T.variableName);
    if (!name) return;
    if (!this.#ws.getVariableMap().getVariable(name)) this.#ws.getVariableMap().createVariable(name);
    const box = this.#ws.getToolbox();
    box?.setSelectedItem(box.getToolboxItemById("ev3-group-variable"));
    box?.refreshSelection();
  }
  async #newBlock() {
    const name = await this.#ask(this.#T.blockName);
    if (!name || this.#own().includes(name)) return;
    const ws = this.#ws, m = ws.getMetrics(), b = Blockly.serialization.blocks.append({ type: "ev3_define", fields: { NAME: name } }, ws);
    ws.getToolbox()?.clearSelection();
    b.moveBy((m.viewLeft + m.viewWidth / 2) / ws.scale, (m.viewTop + 60) / ws.scale);
  }

  #changed(e) {
    if (this.#isQuiet || e.isUiEvent || !this.#ws) return;
    // an own block has another name now: where it is used, too
    if (e.type === Blockly.Events.BLOCK_CHANGE && e.element === "field" && e.name === "NAME" && this.#ws.getBlockById(e.blockId)?.type === "ev3_define" && e.oldValue && !this.#own().includes(e.oldValue)) {
      for (const b of this.#ws.getBlocksByType("ev3_call")) if (b.getFieldValue("NAME") === e.oldValue) b.setFieldValue(e.newValue, "NAME");
    }
    if (e.type === Blockly.Events.BLOCK_CHANGE && e.element === "comment" && !e.oldValue) this.#placeNote(this.#ws.getBlockById(e.blockId));
    clearTimeout(this.#emit);
    this.#emit = setTimeout(() => this.#write(), 80);
  }
  /** The file from what is on the screen. */
  #write() {
    clearTimeout(this.#emit);
    this.#emit = 0;
    if (this.#ws) this.#p.blocks = Blockly.serialization.workspaces.save(this.#ws);
    this.#p.blocks.blocks ??= { languageVersion: 0, blocks: [] };
    const text = writeProject(this.#p);
    if (text === this.#text) return;
    this.#text = text;
    this.#check();
    this.#o.onChange(text);
  }
  /** Marks the blocks that do not fit. */
  #check() {
    const wrong = new Set(compile(this.#p).problems.map(p => p.id));
    for (const b of this.#ws?.getAllBlocks(false) ?? []) b.getSvgRoot().classList.toggle("wrong", wrong.has(b.id));
  }

  // ---- connections

  #showPorts() {
    const T = this.#T, p = this.#p, port = name => {
      const d = p.ports[name], label = d ? T.devices[d.type] : T.nothing, b = make("button", { type: "button", className: d ? "port" : "port none", disabled: !!this.#o.readOnly, title: `${T.port(name)}: ${label}${d?.place ? `, ${T.places[d.place]}` : ""}${this.#o.readOnly ? "" : `\n${T.choose}`}` });
      b.dataset.port = name;
      b.ariaLabel = `${T.port(name)}: ${label}`;
      b.innerHTML = `<b></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d ? symbolPath(d.type) : "M12 7v10M7 12h10"}"/></svg><span></span>`;
      b.firstChild.textContent = name;
      b.onclick = () => this.#choosePort(b, name);
      return b;
    };
    this.#start = button("play", T.start, () => this.#onRobot(), { text: true });
    this.#start.title = T.startAbout;
    this.#start.classList.add("go");
    this.#menu = menuButton(T.robot, () => this.#robotMenu());
    this.#menu.classList.add("ev3");
    const devices = make("span", { className: "devices" }, ...SENSORS.map(port), gap(), ...MOTORS.map(port));
    this.#ports.replaceChildren(devices, make("span", { className: "controls" }, this.#o.readOnly ? null : this.#worldMenu(), this.#start, this.#menu));
    this.#devices = "";
    this.#look();
  }
  #worldMenu() {
    const T = this.#T, i = this.#o.isGerman ? 1 : 0, b = menuButton(`${T.simulation}: ${(WORLDS[this.#p.world] ?? WORLDS.table).name[i]}`, () => [
      ...Object.entries(WORLDS).map(([id, w]) => ({ text: w.name[i], hint: id === this.#p.world ? "✓" : "", action: () => this.#set(p => { p.world = id; }) })), null, { text: T.build, action: () => this.#build() },
    ]);
    b.classList.add("world");
    return b;
  }
  /** A change of what is not a block. */
  #set(change) {
    change(this.#p);
    this.#write();
    this.#showPorts();
    this.#ws?.updateToolbox(toolbox(this.#o.isGerman, this.#p));
  }
  #choosePort(b, name) {
    const T = this.#T, kind = SENSORS.includes(name) ? "sensor" : "motor", now = this.#p.ports[name], box = b.getBoundingClientRect(), places = now ? DEVICES[now.type].places : [];
    openMenu(this.element.getRootNode(), box.left, box.bottom + 3, [
      ...Object.keys(DEVICES).filter(d => DEVICES[d].port === kind).map(type => ({ text: T.devices[type], hint: now?.type === type ? "✓" : "", action: () => this.#set(p => { p.ports[name] = { type }; }) })),
      { text: T.nothing, hint: now ? "" : "✓", action: () => this.#set(p => { delete p.ports[name]; }) },
      ...places.length ? [null, ...places.map(place => ({ text: T.looks[now.type] + T.places[place], hint: now.place === place ? "✓" : "", action: () => this.#set(p => { p.ports[name].place = place; }) }))] : [],
    ]);
  }
  async #build() {
    const T = this.#T, p = this.#p, motors = MOTORS.map(m => [m, m]);
    const v = await askFields(this.element, { title: T.buildTitle, ok: T.ok, cancel: T.cancel, fields: [
      { name: "wheel", label: T.wheel, type: "text", value: String(p.wheel) }, { name: "track", label: T.track, type: "text", value: String(p.track) }, { name: "left", label: T.left, type: "select", options: motors, value: p.drive[0] }, { name: "right", label: T.right, type: "select", options: motors, value: p.drive[1] },
    ] });
    if (!v) return;
    const number = (text, old) => Number(text.replace(",", ".")) || old;
    this.#set(() => { this.#p = readProject(JSON.stringify({ ...p, wheel: number(v.wheel, p.wheel), track: number(v.track, p.track), drive: [v.left, v.right] })); });
  }

  /** Values of the ports and the blocks that run, several times a second. */
  #look() {
    if (!this.element.isConnected || !this.element.checkVisibility()) return;
    const ev3 = this.#o.runner();
    this.#start.hidden = !ev3?.brick.isConnected;
    if (!ev3) return;
    const { values, devices, modes } = ev3.live;
    for (const b of this.#ports.querySelectorAll(".port")) {
      const name = b.dataset.port, type = this.#p.ports[name]?.type, said = b.lastChild, text = type && values[name] !== undefined && (!devices || devices[name] === type) ? this.#inWords(type, values[name], modes[name] ?? 0) : "";
      if (said.textContent !== text) said.textContent = text;
      b.classList.toggle("other", !!devices && (devices[name] ?? null) !== (type ?? null));
    }
    const isOther = !!devices && [...SENSORS, ...MOTORS].some(n => (devices[n] ?? null) !== (this.#p.ports[n]?.type ?? null)), seen = isOther ? JSON.stringify(devices) : "";
    if (seen !== this.#devices) {
      this.#devices = seen;
      if (isOther && !this.#o.readOnly) this.#say(this.#T.other, { action: [this.#T.take, () => this.#set(p => { p.ports = Object.fromEntries(Object.entries(ev3.brick.devices).map(([n, type]) => [n, p.ports[n]?.type === type ? p.ports[n] : { type }])); })], stays: true });
      else if (!isOther) this.#say(null);
    }
    this.#mark(ev3.session?.active ?? []);
  }
  #inWords(type, v, mode) {
    const T = this.#T, n = (v, digits = 0) => v.toLocaleString(this.#o.isGerman ? "de" : "en", { maximumFractionDigits: digits, useGrouping: false });
    if (type === "color") return mode === 2 ? T.colours[Math.round(v)] ?? "" : `${n(v)} %`;
    if (type === "ultrasonic") return `${n(v, 1)} cm`;
    if (type === "touch") return v > 0 ? T.pressed : T.released;
    return type === "infrared" ? `${n(v)} %` : `${n(v)}°`;
  }
  #mark(ids) {
    if (ids.join() === this.#marks.join() || !this.#ws) return;
    for (const [list, on] of [[this.#marks, false], [ids, true]]) for (const id of list) this.#ws.getBlockById(id)?.getSvgRoot().classList.toggle("runs", on);
    this.#marks = ids;
  }

  // ---- the real robot

  #say(text, { isBad = false, action = null, stays = false } = {}) {
    clearTimeout(this.#saysTimer);
    this.#says.hidden = !text;
    this.#says.classList.toggle("bad", isBad);
    this.#says.replaceChildren(...text ? [make("span", {}, text), ...action ? [button(null, action[0], () => {
      this.#say(null);
      action[1]();
    }, { text: true })] : [], button("close", this.#T.cancel, () => this.#say(null))] : []);
    if (text && !stays) this.#saysTimer = setTimeout(() => this.#say(null), 9000);
  }
  async #try(work) {
    try { await work(); } catch (e) {
      if (e.words === "cancelled") return;
      if (!e.words) console.error(e);
      this.#say(this.#T.errors[e.words] ?? String(e.message ?? e), { isBad: true, stays: true });
    }
  }
  #robotMenu() {
    const T = this.#T, ev3 = this.#o.runner(), brick = ev3?.brick, connect = how => () => this.#try(async () => {
      await brick.connect(how);
      this.#say(`${T.connected(brick.name)}. ${T.trial}`);
      this.#devices = "";
    });
    if (!ev3) return [];
    return [
      ...brick.isConnected ? [{ text: T.connected(brick.name), disabled: true, action() { } }, { text: T.stop, action: () => this.#try(async () => {
        await brick.stop();
        this.#say(T.halted);
      }) }, { text: T.disconnect, action: () => brick.disconnect() }]
        : [{ text: T.usb, action: ev3.can.usb ? connect("usb") : () => this.#say(T.noUsb, { stays: true }) }, { text: T.bluetooth, disabled: !ev3.can.bluetooth, action: connect("bluetooth") }],
      null, { text: T.files, action: () => this.#save("uf2") }, { text: T.rbf, action: () => this.#save("rbf") },
    ];
  }
  #program() {
    this.#write();
    const program = this.#o.runner().program(this.#p, this.#o.name());
    if (!program.problem) return program;
    this.#say(program.problem.join(". "), { isBad: true });
    return null;
  }
  #onRobot() {
    const program = this.#program();
    if (program) this.#try(async () => {
      this.#start.disabled = true;
      try { await this.#o.runner().brick.start(program.name, program.rbf, share => this.#say(this.#T.sending(share), { stays: true })); } finally { this.#start.disabled = false; }
      this.#say(this.#T.started);
    });
  }
  #save(ending) {
    const program = this.#program();
    if (!program) return;
    const url = URL.createObjectURL(new Blob([program[ending]])), a = make("a", { href: url, download: `${program.name}.${ending}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    this.#say(ending === "uf2" ? this.#T.saved : this.#T.savedRbf, { stays: true });
  }

  // ---- for the IDE

  /** Shows the block with this number, see listOf in the package ev3. */
  reveal(line) {
    let n = 0;
    for (const top of this.#p.blocks.blocks?.blocks ?? []) for (const b of everyBlock(top)) if (++n === line) {
      const block = this.#ws?.getBlockById(b.id);
      if (!block) return;
      this.#ws.centerOnBlock(b.id, true);
      return Blockly.common.setSelected(block);
    }
  }
  undo() { this.#ws?.undo(false); }
  redo() { this.#ws?.undo(true); }
  /** It is shown again. */
  refresh() {
    this.#box.hidden = false;
    if (this.#ws) requestAnimationFrame(() => this.#ws && Blockly.svgResize(this.#ws));
  }
  hide() {
    this.#ws?.hideChaff();
    this.#ws?.getToolbox()?.clearSelection();
  }
  async flush() { if (this.#emit) this.#write(); }
  destroy() {
    clearInterval(this.#timer);
    clearTimeout(this.#emit);
    clearTimeout(this.#saysTimer);
    this.#sizes.disconnect();
    this.#ws?.dispose();
    this.#ws = null;
    this.#box.remove();
  }
}

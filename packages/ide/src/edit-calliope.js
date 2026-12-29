// The editor for the Calliope mini: MakeCode's blocks with the toolbox beside them, and the way to a real Calliope, for the buttons beside Run.
// Like in edit-blocks.js, Blockly's part is a child of the IDE that is shown through a slot. It is another Blockly: MakeCode changes much of it.
import { blocksIn } from "@code-bude/calliope";
import { EMPTY, listOf, readBlocks } from "@code-bude/calliope/project";
import { headStyle } from "./edit-blocks-style.js";
import { askFields, button, make } from "./edit-parts.js";
import { saveAs } from "./files.js";
import { foldable } from "./fold-blocks.js";

const en = {
  sending: n => `The program is being sent: ${n} %. Leave the cable plugged in.`, sent: "The program is on the Calliope and runs.",
  usb: {
    none: "No Calliope was chosen. If it is not in the list, check the cable, or save the program as a file.", denied: "The computer does not allow access to the Calliope. You can save the program as a file and copy it to the drive MINI.", busy: "The Calliope is in use by another tab or program. Close that, or unplug the Calliope and plug it in again.",
    gone: "The Calliope was unplugged. Plug it in and send the program again.", silent: "The Calliope does not answer. Unplug it, plug it in again and send the program once more.", refused: "The Calliope does not take the program this way. Save it as a file and copy it to the drive MINI.", noUsb: "This page may not use USB. Save the program as a file and copy it to the drive MINI.",
  },
  making: "The program is being prepared …",
  saved: name => `${name} is in your downloads. Connect the Calliope with a USB cable and copy the file to the drive MINI: then it starts.`,
  smaller: "Smaller", bigger: "Larger", fit: "Show everything", ok: "OK", cancel: "Cancel", name: "Name", loading: "The blocks are being loaded …", failed: "The blocks could not be loaded.",
  damaged: "This file is damaged and cannot be shown as blocks.", unknown: "This program uses blocks that Codebude does not have: ",
  function: "What does the function do?", input: n => `Input ${n}`, inputName: n => `Name of input ${n}`, types: { "": "none", number: "Number", string: "Text", boolean: "True or false" }, names: { number: "num", string: "text", boolean: "bool" },
};
const de = {
  sending: n => `Das Programm wird übertragen: ${n} %. Lass das Kabel stecken.`, sent: "Das Programm ist auf dem Calliope und läuft.",
  usb: {
    none: "Es wurde kein Calliope ausgewählt. Wenn er nicht in der Liste steht, prüfe das Kabel oder sichere das Programm als Datei.", denied: "Der Computer erlaubt den Zugriff auf den Calliope nicht. Du kannst das Programm als Datei sichern und auf das Laufwerk MINI kopieren.", busy: "Der Calliope wird von einem anderen Tab oder Programm benutzt. Schließe es, oder zieh den Calliope ab und steck ihn wieder an.",
    gone: "Der Calliope wurde abgezogen. Steck ihn an und übertrage das Programm noch einmal.", silent: "Der Calliope antwortet nicht. Zieh ihn ab, steck ihn wieder an und übertrage das Programm noch einmal.", refused: "Der Calliope nimmt das Programm so nicht an. Sichere es als Datei und kopiere sie auf das Laufwerk MINI.", noUsb: "Diese Seite darf USB nicht benutzen. Sichere das Programm als Datei und kopiere sie auf das Laufwerk MINI.",
  },
  making: "Das Programm wird vorbereitet …",
  saved: name => `${name} liegt in deinen Downloads. Verbinde den Calliope mit einem USB-Kabel und kopiere die Datei auf das Laufwerk MINI: Dann startet sie.`,
  smaller: "Kleiner", bigger: "Größer", fit: "Alles zeigen", ok: "OK", cancel: "Abbrechen", name: "Name", loading: "Die Blöcke werden geladen …", failed: "Die Blöcke konnten nicht geladen werden.",
  damaged: "Diese Datei ist beschädigt und lässt sich nicht als Blöcke zeigen.", unknown: "Dieses Programm benutzt Blöcke, die Codebude nicht hat: ",
  function: "Was macht die Funktion?", input: n => `Eingabe ${n}`, inputName: n => `Name von Eingabe ${n}`, types: { "": "keine", number: "Zahl", string: "Text", boolean: "Wahr oder falsch" }, names: { number: "zahl", string: "text", boolean: "wahr" },
};
const HEAD = headStyle + `
.codebude-calliope .blocklyToolboxCategory { padding: 6px 12px 6px 6px; border-inline-start: 6px solid var(--dot, transparent) !important; }
.codebude-calliope .blocklyTreeRowContentContainer { flex-direction: row; }
.codebude-calliope .blocklyToolboxCategoryIcon { display: none !important; }
.codebude-calliope .blocklyToolboxCategoryLabel { font-size: 13px; }
.codebude-calliope .blocklyFlyoutLabelText { fill: var(--text, #222) !important; font: 600 14px system-ui, sans-serif; }
`;
const INPUTS = 3;
let count = 0, asking = null;

export class BlocksEditor {
  #T; #o; #text; #box; #ws = null; #blocks = null; #says; #saysTimer = 0; #isQuiet = false; #emit = 0; #sizes; #isBusy = false; #isGone = false; #place;

  /** `host`: the IDE's element; `readOnly`; `runner()`: the Calliope of the IDE, or null while it loads; `name()`: of the project; `onChange(text)`. */
  constructor(text, options) {
    const T = this.#T = options.isGerman ? de : en;
    this.#o = options;
    this.#text = text;
    if (!document.getElementById("codebude-calliope-style")) document.head.append(make("style", { id: "codebude-calliope-style" }, HEAD));
    const slot = `calliope-${++count}`;
    this.#box = make("div", { className: "codebude-blocks codebude-calliope" });
    this.#box.slot = slot;
    this.#says = make("div", { className: "robot-says", role: "status", hidden: true });
    const zoom = make("div", { className: "view-controls", role: "group" }, button("smaller", T.smaller, () => this.#ws?.zoomCenter(-1)), button("bigger", T.bigger, () => this.#ws?.zoomCenter(1)), button("fit", T.fit, () => this.#ws?.zoomToFit()));
    this.#place = make("div", { className: "blocks-place" }, make("slot", { name: slot }), zoom);
    this.element = make("section", { className: "tool blocks-editor" }, this.#says, this.#place);
    options.host.append(this.#box);
    // Blockly measures its place, so it begins when it can be seen
    this.#sizes = new ResizeObserver(() => {
      if (!this.#place.clientWidth || !this.#place.clientHeight) return;
      if (this.#ws) this.#blocks.Blockly.svgResize(this.#ws);
      else this.#begin();
    });
    this.#sizes.observe(this.#place);
  }

  async #begin() {
    if (this.#isBusy) return;
    this.#isBusy = true;
    const T = this.#T, o = this.#o;
    this.#say(T.loading, { stays: true });
    let blocks, xml;
    try { blocks = this.#blocks = await blocksIn(o.isGerman); } catch (e) {
      console.error(e);
      this.#isBusy = false;
      return this.#say(T.failed, { isBad: true, stays: true });
    }
    if (this.#isGone) return;
    try { xml = readBlocks(this.#text); } catch { return this.#say(T.damaged, { isBad: true, stays: true }); }
    // Blockly would leave them out, and the next change would delete them
    const unknown = blocks.unknown(xml);
    if (unknown.length) return this.#say(T.unknown + unknown.join(", "), { isBad: true, stays: true });
    // meanwhile the program may already be on its way
    if (this.#says.textContent === T.loading) this.#say(null);
    const { Blockly } = blocks, ws = this.#ws = Blockly.inject(this.#box, {
      ...blocks.options, media: "data:,/", readOnly: !!o.readOnly, toolbox: o.readOnly ? undefined : blocks.toolbox(), sounds: false, trashcan: false, comments: true, disable: false, collapse: false, maxTrashcanContents: 0,
      grid: { spacing: 28, length: 2, colour: "#ccc", snap: false }, zoom: { controls: false, wheel: true, pinch: true, startScale: 0.75, maxScale: 2, minScale: 0.3, scaleSpeed: 1.15 }, move: { scrollbars: true, drag: true, wheel: true },
    });
    if (!o.readOnly) {
      blocks.register(ws);
      foldable(Blockly, ws, this.#box, o.isGerman);
    }
    // questions of Blockly are asked by the editor in which they come up
    blocks.dialogs({ ask: async (message, value) => await asking?.ask(message, value) ?? null, edit: async f => await asking?.edit(f) ?? null });
    asking = { ask: (m, v) => this.#ask(m, v), edit: f => this.#edit(f) };
    this.#box.addEventListener("pointerdown", () => { asking = { ask: (m, v) => this.#ask(m, v), edit: f => this.#edit(f) }; }, true);
    this.#isQuiet = true;
    try { blocks.load(xml, ws); } catch (e) {
      console.error(e);
      ws.dispose();
      this.#ws = null;
      return this.#say(T.damaged, { isBad: true, stays: true });
    } finally { this.#isQuiet = false; }
    ws.clearUndo();
    if (!this.#text.trim() && !o.readOnly) this.#text = "";
    ws.addChangeListener(e => {
      if (this.#isQuiet || e.isUiEvent || !this.#ws || e.type === Blockly.Events.FINISHED_LOADING) return;
      clearTimeout(this.#emit);
      this.#emit = setTimeout(() => this.#write(), 80);
    });
    await Blockly.renderManagement.finishQueuedRenders();
    if (!this.#ws) return;
    const all = ws.getTopBlocks(true).map(b => b.getRelativeToSurfaceXY());
    // the beginning of the program at the top left
    if (all.length) ws.scroll(-Math.min(...all.map(p => p.x)) * ws.scale + 30, -Math.min(...all.map(p => p.y)) * ws.scale + 30);
  }
  /** The file from what is on the screen. */
  #write() {
    clearTimeout(this.#emit);
    this.#emit = 0;
    if (!this.#ws || this.#o.readOnly) return;
    const text = this.#blocks.save(this.#ws) + "\n";
    if (text === this.#text) return;
    this.#text = text;
    this.#o.onChange(text);
  }

  async #ask(message, value = "") {
    const T = this.#T, toolbox = this.#ws?.getToolbox(), drawer = toolbox?.getSelectedItem(), answer = await askFields(this.element, { title: message, fields: [{ name: "name", label: T.name, type: "text", value }], ok: T.ok, cancel: T.cancel });
    // the question has closed the drawer in which the new variable appears now
    if (drawer) setTimeout(() => this.#ws && toolbox.setSelectedItem(drawer));
    return answer?.name.trim() || null;
  }
  /** Name and inputs of a function. What it had more than can be asked for stays. */
  async #edit({ name, parameters }) {
    const T = this.#T, few = Array.from({ length: INPUTS }, (_, i) => parameters[i] ?? { name: "", type: "" }), isKnown = p => p.type in T.types;
    const answer = await askFields(this.element, { title: T.function, ok: T.ok, cancel: T.cancel, fields: [
      { name: "name", label: T.name, type: "text", value: name },
      ...few.flatMap((p, i) => [{ name: `type${i}`, label: T.input(i + 1), type: "select", options: [...Object.entries(T.types), ...isKnown(p) ? [] : [[p.type, p.type]]], value: p.type }, { name: `name${i}`, label: T.inputName(i + 1), type: "text", value: p.name }]),
    ] });
    if (!answer?.name.trim()) return null;
    const next = [], taken = new Set([answer.name.trim(), ...parameters.slice(INPUTS).map(p => p.name)]);
    few.forEach((p, i) => {
      const type = answer[`type${i}`], base = answer[`name${i}`].trim() || T.names[type] || type;
      if (!type) return;
      let free = base;
      for (let n = 2; taken.has(free); n++) free = base + n;
      taken.add(free);
      next.push({ id: type === p.type ? p.id : null, type, name: free });
    });
    return { name: answer.name.trim(), parameters: [...next, ...parameters.slice(INPUTS)] };
  }
  #say(text, { isBad = false, stays = false } = {}) {
    clearTimeout(this.#saysTimer);
    this.#says.hidden = !text;
    this.#says.classList.toggle("bad", isBad);
    this.#says.replaceChildren(...text ? [make("span", {}, text), button("close", this.#T.cancel, () => this.#say(null))] : []);
    if (text && !stays) this.#saysTimer = setTimeout(() => this.#say(null), 9000);
  }
  /** Does something with the finished program and says what goes wrong. */
  async #withProgram(job) {
    const T = this.#T, calliope = this.#o.runner();
    if (!calliope) return this.#say(T.loading);
    if (this.#emit) this.#write();
    this.#say(T.making, { stays: true });
    try { await job(calliope); } catch (e) {
      console.error(e);
      this.#say(T.usb[e.words] ?? String(e.message ?? e), { isBad: true, stays: true });
    }
  }
  /** Sends the program over the USB cable; soon after a click. */
  toBoard() {
    const T = this.#T;
    let shown = -1;
    return this.#withProgram(async calliope => {
      const { problem } = await calliope.transfer(this.#text || EMPTY, this.#o.name(), part => {
        const percent = Math.floor(part * 100);
        if (percent !== shown) this.#say(T.sending(shown = percent), { stays: true });
      });
      if (problem) return this.#say(problem.filter(Boolean).join(". "), { isBad: true });
      this.#say(T.sent);
    });
  }
  /** Saves the program for the drive of a Calliope. */
  toFile() {
    const T = this.#T;
    return this.#withProgram(async calliope => {
      const { name, hex, problem } = await calliope.program(this.#text || EMPTY, this.#o.name());
      if (problem) return this.#say(problem.filter(Boolean).join(". "), { isBad: true });
      saveAs(new Blob([hex], { type: "application/x-microbit-hex" }), name);
      this.#say(T.saved(name), { stays: true });
    });
  }

  // ---- for the IDE

  /** Shows the block with this number, see listOf in the package calliope. */
  reveal(line) {
    const id = listOf(this.#text || EMPTY)[line - 1], block = id && this.#ws?.getBlockById(id);
    if (!block) return;
    this.#ws.centerOnBlock(id, true);
    this.#blocks.Blockly.common.setSelected(block);
  }
  undo() { this.#ws?.undo(false); }
  redo() { this.#ws?.undo(true); }
  /** It is shown again. */
  refresh() {
    this.#box.hidden = false;
    if (this.#ws) requestAnimationFrame(() => this.#ws && this.#blocks.Blockly.svgResize(this.#ws));
  }
  hide() {
    this.#ws?.hideChaff();
    this.#ws?.getToolbox()?.clearSelection();
  }
  async flush() { if (this.#emit) this.#write(); }
  destroy() {
    this.#isGone = true;
    clearTimeout(this.#emit);
    clearTimeout(this.#saysTimer);
    this.#sizes.disconnect();
    this.#ws?.dispose();
    this.#ws = null;
    this.#box.remove();
  }
}

// The editor for a file code.scratch: Scratch's blocks, and above them what the sprite is like when the program starts.
// Blockly does not work inside a shadow root, so its part is a child of the IDE that is shown through a slot. There is one for each IDE; it moves to the editor that is seen.
import { say } from "./index.js";
import { blockColors as colours } from "./gui/colours.js";
import connect from "./gui/blocks.js";
import makeToolbox from "./gui/make-toolbox-xml.js";
import { blockMessages } from "./messages.js";
import { readSprite } from "./project.js";
import { make, words } from "./texts.js";

/** Pictures and pointers of the blocks. Who moves the files of this package says here where they are. */
export const places = { media: new URL("./media/", import.meta.url).href };

const ICONS = {
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', brush: '<path d="M19 4L10 13M9 14c-3 0-3 3-5 5 3 1 7 0 7-3z"/><path d="M18 14v7M14.500 17.500h7"/>', sound: '<path d="M3 9v6h4l5 4V5L7 9z"/><path d="M18 9v7M14.500 12.500h7"/>',
  place: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', across: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>', up: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>', arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>', fold: '<path d="M12 6l-6 6 6 6M19 6l-6 6 6 6"/>', more: '<path d="M4 5h4l1.500 1.500h2L13 5h7v6h-7l-1.500 1.500h-2L8 11H4zM16 14.500v7M12.500 18h7"/>',
};
const icon = name => {
  const box = make("i", { ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return box;
};
/** Where a sprite starts is shown for all or for none. */
let areSettingsOpen = false;
/** Whether only the kinds of blocks are shown, for more room; this browser remembers it. */
const FOLDED = "codebude-ide/blocks-folded";
let isFolded = false;
try { isFolded = localStorage[FOLDED] === "true"; } catch { /* no storage */ }

export const editorStyle = `
.sprite-editor { flex: 1; min-height: 0; height: 100%; display: flex; flex-direction: column; font: 14px/1.4 system-ui, sans-serif; }
.sprite-editor .sprite-bar { container-type: inline-size; flex: none; display: flex; flex-direction: column; gap: 6px; padding: 6px 10px; border-bottom: 1px solid var(--line, #ddd); background: var(--panel, #f5f5f5); }
.sprite-editor i { display: inline-grid; } .sprite-editor i svg { width: 20px; height: 20px; }
.sprite-editor .bar-row { display: flex; align-items: center; gap: 10px; }
@container (max-width: 520px) { .settings span { display: none; } } @container (max-width: 400px) { .add span { display: none; } }
.sprite-editor .costumes { flex: 0 1 auto; min-width: 72px; display: flex; gap: 6px; overflow-x: auto; padding: 2px; } .sprite-editor .costumes:empty { display: none; }
.sprite-editor .sprite-bar button { height: auto; min-height: 44px; border-radius: 10px; }
.sprite-editor .sprite-bar .costume { position: relative; flex: none; display: grid; justify-items: center; width: 68px; padding: 3px; border-width: 2px; }
.sprite-editor .costume img { width: 56px; height: 36px; object-fit: contain; pointer-events: none; } .sprite-editor .costume span { max-width: 58px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; line-height: 14px; }
.sprite-editor .costume[aria-pressed=true] { border-color: var(--accent, #007864); }
.sprite-editor .costume i { position: absolute; top: 2px; right: 2px; padding: 2px; border-radius: 6px; background: var(--accent, #007864); color: var(--on-accent, #fff); } .sprite-editor .costume i svg { width: 13px; height: 13px; }
.sprite-editor :is(.add, .settings) { flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 3px 12px; }
.sprite-editor .settings { margin-inline-start: auto; } .sprite-editor .settings[aria-expanded=true] { border-color: var(--accent, #007864); background: var(--hover, #eee); }
.sprite-editor .panel { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; padding: 4px 2px; } .sprite-editor .panel p { flex: 1 0 100%; margin: 0; color: var(--soft, #666); font-size: 13px; }
.sprite-editor .setting { display: inline-flex; align-items: center; gap: 6px; } .sprite-editor .setting i { color: var(--accent, #007864); }
.sprite-editor input[type=range] { width: 110px; min-height: 0; padding: 0; border: 0; background: none; accent-color: var(--accent, #007864); }
.sprite-editor .dial { width: 40px; height: 40px; display: grid; place-items: center; border: 2px solid var(--accent, #007864); border-radius: 50%; background: var(--background, #fff); cursor: grab; touch-action: none; } .sprite-editor .dial.off { cursor: default; opacity: .6; }
.sprite-editor :is(input, select, button) { font: inherit; color: inherit; box-sizing: border-box; min-height: 30px; padding: 3px 8px; border: 1px solid var(--line, #ccc); border-radius: 6px; background: var(--background, #fff); }
.sprite-editor input[type=number] { width: 72px; } .sprite-editor input[type=checkbox] { min-height: 0; width: 16px; height: 16px; accent-color: var(--accent, #007864); } .sprite-editor select { max-width: 160px; }
.sprite-editor button { cursor: pointer; } .sprite-editor button:hover { background: var(--hover, #eee); }
.sprite-editor :focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: 1px; }
.sprite-editor .says { flex: none; padding: 8px 12px; background: var(--panel, #f5f5f5); border-bottom: 1px solid var(--line, #ddd); } .sprite-editor .says[hidden] { display: none; }
.sprite-editor .sprite-blocks { position: relative; flex: 1; min-height: 0; overflow: hidden; }
`;
const HEAD = `
codebude-ide > .codebude-sprites { position: absolute; inset: 0; isolation: isolate; }
/* the area around the blocks has the colours of the IDE; the blocks keep theirs, and so does what is written in them */
.codebude-sprites { --colour-workspace: var(--background, #f9f9f9); --colour-flyout: var(--panel, #f9f9f9); --colour-toolbox: var(--panel, #fff); --colour-toolboxText: var(--text, #575e75); --colour-toolboxSelected: var(--hover, #e9eef2); }
.codebude-sprites .blocklySvg { outline: none; }
/* little room: the blocks to choose from come when somebody taps on a kind */
.codebude-sprites.drawer:not(.open) :is(.blocklyFlyout, .blocklyFlyoutScrollbar) { display: none !important; }
.codebude-sprites .blocklyMainBackground { stroke: none; }
.codebude-sprites pattern line { stroke: var(--line, #ddd); }
.codebude-sprites .blocklyToolbox { border-color: var(--line, #ddd); }
.codebude-sprites:has(> .more-blocks) .blocklyToolbox { height: calc(100% - 88px) !important; }
.codebude-sprites.narrow:has(> .more-blocks) .blocklyToolbox { height: calc(100% - 52px) !important; }
.codebude-sprites.narrow > .fold-blocks { display: none; }
.codebude-sprites > .fold-blocks { position: absolute; left: 0; bottom: 52px; z-index: 41; width: 60px; height: 36px; display: grid; place-items: center; padding: 0; border: 0; border-top: 1px solid var(--line, #ddd); border-right: 1px solid var(--line, #ddd); background: var(--panel, #fff); color: var(--accent, #007864); cursor: pointer; }
.codebude-sprites > .fold-blocks:hover { background: var(--hover, #eee); } .codebude-sprites > .fold-blocks svg { width: 20px; height: 20px; } .codebude-sprites > .fold-blocks i { display: grid; }
.codebude-sprites > .fold-blocks[aria-expanded=false] i { transform: rotate(180deg); }
.codebude-sprites > .fold-blocks:focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: -2px; }
.codebude-sprites > .more-blocks { position: absolute; left: 0; bottom: 0; z-index: 41; width: 60px; height: 52px; display: grid; place-items: center; align-content: center; gap: 1px; padding: 0; border: 0; border-top: 1px solid var(--line, #ddd); border-right: 1px solid var(--line, #ddd); background: var(--panel, #fff); color: var(--accent, #007864); font: 10px/1.1 system-ui, sans-serif; cursor: pointer; }
.codebude-sprites > .more-blocks:hover { background: var(--hover, #eee); } .codebude-sprites > .more-blocks svg { width: 22px; height: 22px; } .codebude-sprites > .more-blocks i { display: grid; }
.codebude-sprites > .more-blocks:focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: -2px; }
.codebude-sprites .blocklyFlyoutBackground { fill-opacity: .97; }
.codebude-sprites .blocklyFlyoutLabelText, .codebude-sprites .blocklyFlyoutButton .blocklyText { fill: var(--text, #575e75) !important; }
.codebude-sprites .blocklyFlyoutButtonBackground { fill: var(--background, #fff); stroke: var(--line, #c6c6c6); }
.codebude-sprites .blocklyFlyoutButtonShadow { fill: none; }
.codebude-sprites .blocklyScrollbarHandle { fill: var(--soft, #888) !important; fill-opacity: .4; }
.codebude-sprites .blocklyZoom image { filter: invert(calc(var(--is-dark, 0) * .87)); }
.codebude-sprites .blocklyInsertionMarker > .blocklyPath { fill: light-dark(#000, #fff) !important; }
.codebude-sprites textarea { color: #333; color-scheme: light; }
.blocklyWidgetDiv .blocklyHtmlInput, .blocklyDropDownDiv { color-scheme: light; }
.blocklyWidgetDiv.codebude-dark .blocklyMenu { background: #222; border-color: #3c3c3c; color: #f5f5f5; }
.blocklyWidgetDiv.codebude-dark .blocklyMenuItem { color: #f5f5f5; }
.blocklyWidgetDiv.codebude-dark .blocklyMenuItemDisabled { color: #888; }
.codebude-new-block { position: fixed; inset: 0; z-index: 99990; display: grid; place-items: center; background: rgb(0 0 0 / .45); font: 15px system-ui, sans-serif; color: light-dark(#222, #f5f5f5); --colour-workspace: light-dark(#f9f9f9, #1e1e1e); }
.codebude-new-block .blocklyMainBackground { stroke: none; } .codebude-new-block .blocklyScrollbarHandle { fill: #888; fill-opacity: .4; }
.codebude-new-block > div { width: min(700px, 94vw); display: flex; flex-direction: column; gap: 12px; padding: 16px; box-sizing: border-box; border-radius: 12px; background: light-dark(#fff, #222); }
.codebude-new-block .place { position: relative; height: min(240px, 36vh); border: 1px solid light-dark(#ddd, #3c3c3c); border-radius: 8px; overflow: hidden; }
.codebude-new-block p { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; } .codebude-new-block p:last-child { justify-content: flex-end; }
.codebude-new-block button { font: inherit; padding: 7px 14px; border: 1px solid light-dark(#ccc, #3c3c3c); border-radius: 8px; background: light-dark(#fff, #1e1e1e); color: inherit; cursor: pointer; } .codebude-new-block button.main { background: #007864; border-color: #007864; color: #fff; }
`;

// Scratch's blocks ask one engine what sprites and costumes there are. With several IDEs on a page it is the one that is used at the moment.
let active = null, Blocks = null;
const engineInUse = new Proxy({}, { get: (_, key) => {
  const value = active?.engine.vm[key];
  return typeof value === "function" ? value.bind(active.engine.vm) : value;
} });
function blocksFor(isGerman) {
  if (!Blocks) {
    Blocks = connect(engineInUse);
    Blocks.ScratchMsgs.locales = blockMessages;
    document.head.append(make("style", { id: "codebude-sprites-style" }, HEAD));
    const ask = (...all) => active?.prompt(...all);
    Blocks.dialog.setPrompt(ask);
    Blocks.ScratchVariables.setPromptHandler(ask);
    Blocks.dialog.setAlert((text, done) => {
      active?.editor?.say(text);
      done?.();
    });
    Blocks.dialog.setConfirm(async (text, done) => done(!!active?.editor && await active.editor.ask({ title: text, fields: [] }) !== null));
    Blocks.ScratchProcedures.externalProcedureDefCallback = (mutation, done) => active?.newBlock(mutation, done);
    Blocks.FieldColourSlider.activateEyedropper_ = done => {
      active?.editor?.say(words(active.engine.options.isGerman()).pick);
      active?.engine.stage.pickColour(colour => {
        active?.editor?.say(null);
        done(colour);
      });
    };
  }
  Blocks.ScratchMsgs.setLocale(isGerman ? "de" : "en");
  return Blocks;
}

/** The blocks of one IDE. */
class Board {
  editor = null; ws = null; box; engine; #views = new Map(); #bar = ""; #timer = 0; #isGerman; #readOnly;
  constructor(engine, host) {
    this.engine = engine;
    this.box = make("div", { className: "codebude-sprites" });
    host.append(this.box);
    new ResizeObserver(() => this.#fit()).observe(this.box);
    this.box.addEventListener("click", e => { if (e.target.closest?.(".blocklyToolboxCategory, .blocklyToolboxCategoryContainer")) this.#drawer(this.#kind !== this.#chosen || !this.box.classList.contains("open")); });
    this.box.addEventListener("pointerdown", e => {
      this.#kind = this.#chosen;
      if (!e.target.closest?.(".blocklyToolbox, .blocklyFlyout, .blocklyFlyoutScrollbar, .more-blocks, .fold-blocks")) this.#drawer(false);
    }, true);
    for (const e of ["pointerdown", "focusin"]) this.box.addEventListener(e, () => { active = this; }, true);
    const { vm } = engine;
    vm.on("workspaceUpdate", ({ xml }) => this.#load(xml));
    const glow = isOn => ({ id }) => { if (this.ws?.getBlockById(id)) try { Blocks.glowStack(id, isOn); } catch { } };
    vm.on("SCRIPT_GLOW_ON", glow(true));
    vm.on("SCRIPT_GLOW_OFF", glow(false));
    vm.on("VISUAL_REPORT", ({ id, value }) => { if (this.#isSeen) this.#inUse(() => Blocks.reportValue(id, value)); });
    vm.on("EXTENSION_ADDED", info => this.#extension(info));
    vm.on("BLOCKSINFO_UPDATE", info => this.#extension(info));
    vm.on("MONITORS_UPDATE", all => {
      const flyout = this.ws?.getFlyout();
      if (flyout) for (const m of all.values()) {
        flyout.setCheckboxState?.(m.get("id"), m.get("visible"));
        const block = vm.runtime.monitorBlocks.getBlock(m.get("id"));
        if (block) block.isMonitored = m.get("visible");
      }
    });
  }
  #kind = null;
  get #chosen() { return this.ws?.getToolbox()?.getSelectedItem()?.getId() ?? null; }
  /** Opens or closes the blocks to choose from, where they cover the program. */
  #drawer(isOpen) {
    if (!this.box.classList.contains("drawer") || this.box.classList.contains("open") === isOpen) return;
    this.box.classList.toggle("open", isOpen);
    // where a block is thrown away
    this.ws?.recordDragTargets?.();
  }
  #fit() {
    if (!this.box.clientWidth) return;
    const isNarrow = this.box.clientWidth < 520, isDrawer = isNarrow || isFolded;
    this.box.classList.toggle("narrow", isNarrow);
    if (this.box.classList.contains("drawer") === isDrawer) return;
    this.box.classList.toggle("drawer", isDrawer);
    this.box.classList.remove("open");
    if (!this.ws) return;
    this.#inUse(() => Blocks.svgResize(this.ws));
    this.#start();
  }
  /** Shows only the kinds of blocks, or the blocks beside them again. */
  #fold(button) {
    isFolded = !isFolded;
    try { localStorage[FOLDED] = isFolded; } catch { /* then it is forgotten */ }
    this.#showFold(button);
    const { scrollX, scrollY } = this.ws;
    this.#fit();
    this.ws.scroll(scrollX, scrollY);
  }
  #showFold(button) {
    const T = words(this.#isGerman);
    button.ariaExpanded = String(!isFolded);
    button.title = button.ariaLabel = isFolded ? T.unfoldBlocks : T.foldBlocks;
  }
  get #isSeen() { return !!this.ws && !!this.editor && this.box.clientWidth > 0; }
  #inUse(job) {
    active = this;
    return job();
  }

  /** This editor is the one that is seen. */
  show(editor) {
    active = this;
    const { isGerman, readOnly } = editor.options, isOther = this.editor !== editor;
    this.editor = editor;
    this.box.slot = editor.slot;
    this.box.hidden = false;
    if (this.ws && (this.#isGerman !== isGerman || this.#readOnly !== readOnly)) this.close();
    if (!this.ws) this.#open(isGerman, readOnly);
    else Blocks.svgResize(this.ws);
    if (isOther || this.engine.vm.editingTarget?.id !== this.engine.of(editor.path)?.id) {
      this.#keepView();
      this.engine.edit(editor.path);
    }
  }
  #open(isGerman, readOnly) {
    const B = blocksFor(isGerman), { vm } = this.engine;
    this.#isGerman = isGerman;
    this.#readOnly = readOnly;
    for (const info of vm.runtime._blockInfo ?? []) this.#define(info);
    const ws = this.ws = B.inject(this.box, {
      theme: this.#theme = new B.Theme("codebude", colours), toolbox: readOnly ? undefined : this.#bar = this.#toolbox(), readOnly, media: places.media, comments: true, collapse: false, sounds: false, trashcan: false, modalInputs: false,
      zoom: { controls: true, wheel: true, pinch: true, startScale: 0.675 }, move: { scrollbars: true, drag: true, wheel: true }, grid: { spacing: 40, length: 2, colour: "#ddd" }, scratchTheme: "classic",
    });
    // menus are at the end of the page, outside of the IDE
    this.box.oncontextmenu = this.box.onpointerdown = () => B.WidgetDiv.getDiv()?.classList.toggle("codebude-dark", this.#isDark);
    this.#styles();
    for (const e of this.box.querySelectorAll(":scope > :is(.more-blocks, .fold-blocks)")) e.remove();
    if (readOnly) return;
    const T = words(isGerman), more = make("button", { type: "button", className: "more-blocks", title: T.moreBlocks, onclick: () => {
      const { right, top } = more.getBoundingClientRect();
      this.editor?.moreBlocks(right + 4, top - 30);
    } }, icon("more"), T.more);
    const fold = make("button", { type: "button", className: "fold-blocks", onclick: () => this.#fold(fold) }, icon("fold"));
    this.#showFold(fold);
    this.box.append(fold, more);
    ws.registerToolboxCategoryCallback("VARIABLE", B.ScratchVariables.getVariablesCategory);
    ws.registerToolboxCategoryCallback("PROCEDURE", B.ScratchProcedures.getProceduresCategory);
    // in a drawer, the blocks to choose from take no place from the program
    const metrics = ws.getMetricsManager(), measured = metrics.getFlyoutMetrics.bind(metrics);
    metrics.getFlyoutMetrics = (...o) => this.box.classList.contains("drawer") ? { ...measured(...o), width: 0, height: 0 } : measured(...o);
    ws.addChangeListener(e => { if (e.type === B.Events.BLOCK_DRAG && e.isStart) this.#drawer(false); });
    ws.addChangeListener(vm.blockListener);
    ws.addChangeListener(e => {
      if ([B.Events.VAR_CREATE, B.Events.VAR_RENAME, B.Events.VAR_DELETE].includes(e.type) || e.type === B.Events.BLOCK_DELETE && e.oldJson?.type === "procedures_definition" || e.type === B.Events.BLOCK_CREATE && e.json?.type === "procedures_definition" && !e.recordUndo) this.refreshToolbox(true);
    });
    const flyout = ws.getFlyout().getWorkspace();
    flyout.addChangeListener(vm.flyoutBlockListener);
    flyout.addChangeListener(vm.monitorBlockListener);
    flyout.addChangeListener(e => { if (e.type === "change" && e.element === "checkbox") setTimeout(() => this.engine.keepMonitors(true), 80); });
    for (const [key, type] of [["MAKE_A_VARIABLE", ""], ["MAKE_A_LIST", "list"]]) flyout.registerButtonCallback(key, () => this.#inUse(() => B.ScratchVariables.createVariable(ws, null, type)));
    flyout.registerButtonCallback("MAKE_A_PROCEDURE", () => this.#inUse(() => B.ScratchProcedures.createProcedureDefCallback(ws)));
    ws.getToolbox().selectItemByPosition(0);
  }
  #theme = null;
  get #isDark() { return getComputedStyle(this.box).colorScheme === "dark"; }

  #toolbox() {
    const { vm } = this.engine, stage = vm.runtime.getTargetForStage(), target = vm.editingTarget ?? stage;
    if (!target) return makeToolbox(false, true, "", [], "", "", "", colours);
    return makeToolbox(false, target.isStage, target.id, vm.runtime.getBlocksXML(target), target.getCostumes().at(-1)?.name, stage.getCostumes().at(-1)?.name, target.getSounds().at(-1)?.name ?? "", colours);
  }
  /** Other sprites have other blocks, and new variables and extensions bring more. */
  refreshToolbox(isForced = false) {
    clearTimeout(this.#timer);
    this.#isForced ||= isForced;
    this.#timer = setTimeout(() => {
      const box = this.ws?.getToolbox();
      if (!box) return;
      const next = this.#toolbox();
      if (next === this.#bar && !this.#isForced) return;
      this.#isForced = false;
      this.#bar = next;
      const flyout = this.ws.getFlyout(), list = flyout.getWorkspace(), chosen = box.getSelectedItem(), name = chosen?.getName(), start = () => (flyout.getCategoryScrollPosition(name) ?? 0) * list.scale;
      const below = name ? list.getMetrics().viewTop - start() : 0;
      this.ws.updateToolbox(next);
      box.forceRerender();
      // the same place as before, or the beginning of what was just added
      const item = box.getToolboxItemById(this.#wanted ?? chosen?.getId());
      if (item) box.setSelectedItem(item);
      if (item && !this.#wanted && name === item.getName()) list.scrollbar?.setY(start() + below);
      // what was just added is seen
      if (this.#wanted) this.#drawer(true);
      this.#wanted = null;
    });
  }
  #isForced = false; #wanted = null;

  #load(xml) {
    if (!this.ws) return;
    active = this;
    const B = Blocks, ws = this.ws;
    B.hideChaff();
    B.Events.disable();
    try { B.clearWorkspaceAndLoadFromXml(B.utils.xml.textToDom(xml), ws); } catch (e) { console.error(e); } finally { B.Events.enable(); }
    ws.clearUndo();
    const name = this.#shown = this.engine.editing, view = this.#views.get(name);
    if (view) {
      ws.setScale(view.scale);
      ws.scroll(view.x, view.y);
    } else this.#start();
    this.refreshToolbox();
  }
  #shown = null;
  /** The beginning of the program at the top left. */
  #start() {
    const all = this.ws.getTopBlocks(false).map(b => b.getRelativeToSurfaceXY());
    this.ws.scroll(-Math.min(0, ...all.length ? [Math.min(...all.map(p => p.x))] : []) * this.ws.scale + 30, 30 - (all.length ? Math.min(...all.map(p => p.y)) : 0) * this.ws.scale);
  }
  #keepView() { if (this.ws && this.#shown) this.#views.set(this.#shown, { x: this.ws.scrollX, y: this.ws.scrollY, scale: this.ws.scale }); }

  // ---- extensions

  #define(info) {
    const json = [...Object.values(info.customFieldTypes ?? {}).map(f => f.scratchBlocksDefinition), ...info.menus ?? [], ...info.blocks ?? []].map(b => b?.json).filter(Boolean);
    Blocks.defineBlocksWithJsonArray(json.filter(b => !Blocks.Blocks[b.type]));
  }
  #styles() {
    const { vm } = this.engine;
    for (const { id, color1, color2, color3 } of vm.runtime._blockInfo ?? []) {
      this.#theme.setBlockStyle(id, { colourPrimary: color1, colourSecondary: color2, colourTertiary: color3, colourQuaternary: color3 });
      this.#theme.setBlockStyle(`${id}_selected`, { colourPrimary: color3, colourSecondary: color3, colourTertiary: color3, colourQuaternary: color3 });
    }
    this.ws.setTheme(this.#theme);
  }
  #extension(info) {
    if (!this.ws) return;
    this.#define(info);
    this.#styles();
    this.refreshToolbox();
  }
  async addExtension(id) {
    const { extensionManager } = this.engine.vm;
    if (!extensionManager.isExtensionLoaded(id)) await extensionManager.loadExtensionURL(id);
    this.#wanted = id;
    this.refreshToolbox(true);
  }

  // ---- questions

  async prompt(message, value, done, title, type) {
    const B = Blocks, { editor, engine } = this, T = words(this.#isGerman), isNew = type !== undefined && title !== B.Msg.RENAME_VARIABLE_MODAL_TITLE && title !== B.Msg.RENAME_LIST_MODAL_TITLE;
    const hasScope = isNew && type !== B.BROADCAST_MESSAGE_VARIABLE_TYPE && !engine.vm.editingTarget?.isStage;
    const answer = await editor?.ask({ title: title ?? message, fields: [{ name: "name", label: T.name, type: "text", value: value ?? "" }, ...hasScope ? [{ name: "scope", label: T.scope, type: "select", options: [["global", T.all], ["local", T.one]], value: "global" }] : []] });
    active = this;
    if (!answer?.name.trim()) return done(null);
    done(answer.name.trim(), engine.vm.runtime.getAllVarNamesOfType(type ?? ""), { scope: answer.scope ?? "global", isCloud: false });
  }
  /** The form for a block of one's own. It is a workspace too, so it is no <dialog>: the fields of Blockly would be behind it. */
  newBlock(mutation, done) {
    const B = Blocks, T = words(this.#isGerman), place = make("div", { className: "place" }), before = document.activeElement;
    const add = (text, name) => make("button", { type: "button", onclick: () => root[name]() }, text), warp = make("input", { type: "checkbox", onchange: () => root.setWarp(warp.checked) });
    const close = answer => {
      B.WidgetDiv.hide();
      B.getFocusManager().focusTree(this.ws);
      ws.dispose();
      form.remove();
      before?.focus?.({ preventScroll: true });
      if (!answer) return;
      active = this;
      done(answer);
      this.#wanted = "myBlocks";
      this.refreshToolbox(true);
    };
    const form = make("div", { className: "codebude-new-block", role: "dialog", ariaModal: "true", ariaLabel: T.block }, make("div", {}, make("b", {}, T.block), place,
      make("p", {}, add(T.number, "addStringNumberExternal"), add(T.boolean, "addBooleanExternal"), add(T.label, "addLabelExternal")), make("label", {}, warp, " ", T.warp),
      make("p", {}, make("button", { type: "button", onclick: () => close(null) }, T.cancel), make("button", { type: "button", className: "main", onclick: () => close(root.mutationToDom(true)) }, T.ok))));
    form.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape" && !e.target.closest(".blocklyWidgetDiv")) close(null);
    });
    form.style.colorScheme = this.#isDark ? "dark" : "light";
    document.body.append(form);
    const ws = B.inject(place, { theme: this.#theme, media: places.media, zoom: { controls: false, wheel: false, startScale: 0.9 }, comments: false, collapse: false, scrollbars: true, modalInputs: false, sounds: false, scratchTheme: "classic" }), root = ws.newBlock("procedures_declaration");
    root.setMovable(false);
    root.setDeletable(false);
    root.contextMenu = false;
    ws.addChangeListener(() => {
      root.onChangeFn();
      const { viewWidth, viewHeight } = ws.getMetrics(), { x, y } = root.getRelativeToSurfaceXY();
      const dx = (root.width > viewWidth ? viewWidth - root.width : (viewWidth - root.width) / 2) - x, dy = (viewHeight - root.height) / 2 - y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) root.moveBy(dx, dy);
    });
    root.domToMutation(mutation);
    root.initSvg();
    root.render();
    warp.checked = root.getWarp();
    setTimeout(() => root.focusLastEditor_?.());
  }

  /** Nobody sees the blocks. */
  leave(editor) {
    if (this.editor !== editor) return;
    if (this.ws) Blocks.hideChaff();
    this.#keepView();
    this.editor = null;
    this.box.hidden = true;
  }
  close() {
    this.#keepView();
    clearTimeout(this.#timer);
    Blocks.WidgetDiv.hide();
    Blocks.getFocusManager().focusNode(this.ws);
    this.ws.dispose();
    this.ws = null;
    this.engine.vm.clearFlyoutBlocks();
  }
}

const boards = new WeakMap();
let count = 0;

export class SpriteEditor {
  element; slot = `sprite-${++count}`; path; options;
  #board = null; #bar; #says; #place; #sizes; #text; #isGone = false; #timer = 0;

  /**
   * `host`: the element of the IDE; `path`; `isGerman`; `readOnly`; `runner()`: the runner of the IDE, or null while it loads;
   * `ask({ title, fields })`: a dialog, see askFields in the IDE; `newFile(path)`: a new picture or sound, resolves to its path; `upload(folder)`; `open(path)`; `menu(x, y, entries)`.
   */
  constructor(text, options) {
    this.options = options;
    this.path = options.path;
    this.#text = text;
    this.#bar = make("div", { className: "sprite-bar", role: "toolbar", ariaLabel: words(options.isGerman).bar });
    this.#says = make("div", { className: "says", role: "status", hidden: true });
    this.#place = make("div", { className: "sprite-blocks" }, make("slot", { name: this.slot }));
    this.element = make("section", { className: "tool sprite-editor" }, make("style", { textContent: editorStyle }), this.#bar, this.#says, this.#place);
    // Blockly measures its place, so it begins when it can be seen
    this.#sizes = new ResizeObserver(() => this.refresh());
    this.#sizes.observe(this.#place);
  }
  get #engine() { return this.options.runner()?.engine ?? null; }
  get #T() { return words(this.options.isGerman); }

  /** It is shown, maybe again. */
  refresh() {
    clearTimeout(this.#timer);
    if (this.#isGone || !this.#place.clientWidth || !this.#place.clientHeight) return;
    const engine = this.#engine, T = this.#T;
    let isDamaged = false;
    try { readSprite(this.#text); } catch { isDamaged = true; }
    if (isDamaged || engine?.problem) {
      this.#board?.leave(this);
      this.#bar.replaceChildren();
      if (engine) this.#listen(engine);
      return this.say(say(isDamaged ? { kind: "damaged" } : engine.problem, T).filter(Boolean).join(". "), true);
    }
    if (!engine?.of(this.path)) {
      // the runner is loading, or the project is
      this.say(T.loading, true);
      if (engine) this.#listen(engine);
      this.#timer = setTimeout(() => this.refresh(), 150);
      return;
    }
    if (this.#saying === T.loading) this.say(null);
    this.#listen(engine);
    if (!boards.has(engine)) boards.set(engine, new Board(engine, this.options.host));
    this.#board = boards.get(engine);
    this.#board.show(this);
    this.#showBar();
  }
  #listen(engine) {
    engine.onLoaded = () => this.refresh();
    engine.onPlaced = path => { if (path === this.path) this.#showBar(); };
  }

  // ---- above the blocks: the costumes as pictures, and where the sprite starts

  #barSeen = ""; #pictures = new Map(); #settings = null;
  #showBar() {
    const T = this.#T, engine = this.#engine, t = engine?.of(this.path);
    if (!t) return;
    const { sprite } = t, { isStage } = sprite, costumes = engine.costumes(this.path), { readOnly } = this.options, folder = this.path.replace(/code\.scratch$/i, "");
    this.#settings?.(sprite);
    const chosen = costumes.includes(sprite.costume) ? sprite.costume : costumes[0], seen = JSON.stringify([isStage, readOnly, chosen, areSettingsOpen, costumes.map(c => [c, this.#picture(folder + c)])]);
    if (seen === this.#barSeen) return;
    this.#barSeen = seen;
    const tile = file => {
      const name = file.replace(/\.\w+$/, ""), isChosen = file === chosen, title = isChosen && !readOnly ? T.edit(name) : name;
      const picture = make("img", { src: this.#picture(folder + file), alt: "", draggable: false });
      const b = make("button", { type: "button", className: "costume", title, ariaLabel: title, ariaPressed: String(isChosen), disabled: readOnly && !isChosen, onclick: () => {
        if (!isChosen) engine.place(this.path, { costume: file });
        else this.options.open(folder + file);
      } }, picture, make("span", {}, name), ...isChosen && !readOnly ? [icon("pencil")] : []);
      b.dataset.key = `costume ${file}`;
      return b;
    };
    const add = (key, sign, text, entries) => {
      const b = make("button", { type: "button", className: "add", title: text, ariaLabel: text, ariaHasPopup: "menu", onclick: () => {
        const { left, bottom } = b.getBoundingClientRect();
        this.options.menu(left, bottom + 4, entries());
      } }, icon(sign), make("span", {}, text));
      b.dataset.key = key;
      return b;
    };
    const create = async (name, isCostume) => {
      const path = await this.options.newFile(folder + name);
      // what is drawn is seen on the stage
      if (path && isCostume) engine.place(this.path, { costume: path.slice(folder.length) });
    };
    const choose = kind => !this.options.hasMedia?.(kind) ? [] : [{ text: T.collection, action: async () => {
      const found = await this.options.takeMedia(kind, folder);
      if (!found) return;
      if (kind !== "sounds") engine.addCostume(this.path, found.path, found.centre);
      else this.say(T.added(found.path.slice(folder.length).replace(/\.\w+$/, "")));
    } }];
    const upload = { text: T.upload, action: () => this.options.upload(folder) };
    const settings = make("button", { type: "button", className: "settings", title: T.settings, ariaLabel: T.settings, ariaExpanded: String(areSettingsOpen), onclick: () => {
      areSettingsOpen = !areSettingsOpen;
      this.#showBar();
    } }, icon("place"), make("span", {}, T.settings));
    settings.dataset.key = "settings";
    const focused = this.#bar.getRootNode().activeElement?.dataset?.key, list = make("div", { className: "costumes", role: "group", ariaLabel: isStage ? T.backdrops : T.costumes }, ...costumes.map(tile)), { scrollLeft = 0 } = this.#bar.querySelector(".costumes") ?? {};
    this.#settings = null;
    this.#bar.replaceChildren(make("div", { className: "bar-row" }, list,
      ...readOnly ? [] : [add("add-costume", "brush", isStage ? T.backdrop : T.costume, () => [...choose(isStage ? "backdrops" : "costumes"), { text: T.draw, action: () => create(`${isStage ? T.backdrop : T.costume}.svg`, true) }, upload]),
        add("add-sound", "sound", T.sound, () => [...choose("sounds"), { text: T.record, action: () => create(`${T.sound}.wav`) }, upload])],
      ...isStage ? [] : [settings]), ...isStage || !areSettingsOpen ? [] : [this.#makeSettings(sprite)]);
    list.scrollLeft = scrollLeft;
    if (focused) [...this.#bar.querySelectorAll("[data-key]")].find(e => e.dataset.key === focused)?.focus();
  }
  /** The address of a costume as a picture. It is another one after every change. */
  #picture(file) {
    const content = this.#engine.content(file), old = this.#pictures.get(file);
    if (old && old.content === content) return old.url;
    if (old) URL.revokeObjectURL(old.url);
    const url = content?.length ? URL.createObjectURL(new Blob([content], { type: /\.svg$/i.test(file) ? "image/svg+xml" : "" })) : "";
    this.#pictures.set(file, { content, url });
    return url;
  }
  #makeSettings(sprite) {
    const T = this.#T, { readOnly: disabled } = this.options, place = values => this.#engine.place(this.path, values), all = [];
    const field = (key, normal, min, max, type = "number", ends = [min, max]) => {
      const input = make("input", { type, min: ends[0], max: ends[1], disabled, ariaLabel: T[key] });
      input.dataset.key = type === "number" ? key : `${key} ${type}`;
      // a number that is being typed is not written over, whatever else is drawn again
      let isTyping = false;
      if (type === "number") {
        input.oninput = () => { isTyping = true; };
        input.onblur = () => { isTyping = false; };
      }
      input[type === "number" ? "onchange" : "oninput"] = () => {
        isTyping = false;
        if (Number.isFinite(input.valueAsNumber)) place({ [key]: Math.min(max, Math.max(min, input.valueAsNumber)) });
      };
      all.push(s => { if (!isTyping) input.value = Math.round((s[key] ?? normal) * 100) / 100; });
      return input;
    };
    const row = (text, ...parts) => make("div", { className: "setting" }, make("span", {}, text), ...parts);
    const visible = make("input", { type: "checkbox", disabled, onchange: () => place({ visible: visible.checked }) });
    visible.dataset.key = "visible";
    // an arrow that is turned by hand; the number beside it is for the keyboard
    const dial = make("div", { className: "dial", title: T.turn }, icon("arrow")), turn = e => {
      const r = dial.getBoundingClientRect(), angle = Math.round(Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 12 / Math.PI) * 15;
      place({ direction: angle === -180 ? 180 : angle });
    };
    dial.classList.toggle("off", disabled);
    if (!disabled) {
      dial.onpointerdown = e => {
        dial.setPointerCapture(e.pointerId);
        turn(e);
      };
      dial.onpointermove = e => { if (dial.hasPointerCapture(e.pointerId)) turn(e); };
    }
    all.push(s => {
      visible.checked = s.visible ?? true;
      dial.firstElementChild.style.transform = `rotate(${(s.direction ?? 90) - 90}deg)`;
    });
    this.#settings = s => { for (const f of all) f(s); };
    const panel = make("div", { className: "panel" },
      row(T.x, icon("across"), field("x", 0, -1000, 1000)), row(T.y, icon("up"), field("y", 0, -1000, 1000)),
      row(T.size, field("size", 100, 1, 1000, "range", [10, 300]), field("size", 100, 1, 1000)), row(T.direction, dial, field("direction", 90, -180, 180)),
      make("label", { className: "setting" }, visible, T.visible), make("p", {}, T.drag));
    this.#settings(sprite);
    return panel;
  }
  /** The menu with more kinds of blocks, below the categories. */
  moreBlocks(x, y) {
    const T = this.#T;
    this.options.menu(x, y, Object.entries(T.extensions).map(([id, text]) => ({ text, action: () => this.#board.addExtension(id).catch(e => {
      console.error(e);
      this.say(T.failed);
    }) })));
  }
  #saying = null;
  say(text, stays = false) {
    this.#saying = text;
    this.#says.hidden = !text;
    this.#says.replaceChildren(...text ? [make("span", {}, text), " ", ...stays ? [] : [make("button", { type: "button", onclick: () => this.say(null) }, this.#T.close)]] : []);
  }
  ask(question) { return this.options.ask({ ok: this.#T.ok, cancel: this.#T.cancel, ...question }); }

  // ---- for the IDE

  reveal() { }
  undo() { this.#board?.ws?.undo(false); }
  redo() { this.#board?.ws?.undo(true); }
  hide() { this.#board?.leave(this); }
  async flush() { this.#engine?.collect(); }
  destroy() {
    this.#isGone = true;
    clearTimeout(this.#timer);
    this.#sizes.disconnect();
    for (const { url } of this.#pictures.values()) URL.revokeObjectURL(url);
    this.#board?.leave(this);
  }
}

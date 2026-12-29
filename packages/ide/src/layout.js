// Which parts of the IDE are seen: files, code, stage and panels, on large screens, on phones and beside other content.
// What the parts contain is none of its business; index.js tells it what there is and is told when something has to be drawn.
import { icon } from "./icons.js";

const COMMON = ["problems", "console", "classes", "objects", "debugger"];
const isDiagram = panel => panel === "classes" || panel === "objects";

/**
 * What the layout wants to know from the IDE (read again each time), and what it calls:
 * @typedef {object} Host
 * @property {object} type the type of the project, see types.js
 * @property {object} jaja what compiles and runs, or null
 * @property {boolean} isReady the parts are on the page
 * @property {boolean} isRunning @property {boolean} isPaused
 * @property {boolean} hasScreen a program shows something @property {boolean} hasStage there is a stage, or something on it @property {boolean} hasReference
 * @property {boolean} hasClasses for the diagrams
 * @property {boolean} hasComparison there is a template to compare with @property {boolean} isBehind the template is what is shown
 * @property {boolean} isDesigned the stage is there for placing figures @property {boolean} isPreviewed the file is shown as it looks
 * @property {number} fileCount
 * @property {() => void} onSides what is seen has changed: calls `update` @property {() => void} onView the same, and another view may need its contents
 * @property {() => void} onFiles the tree is shown or hidden @property {() => void} onDiagram a diagram is opened @property {() => void} onResize
 */
export class Layout {
  #element; #root; #$; /** @type {Host} */ #host;
  isPage = false;
  #view = "code"; #wanted = "stage"; #arrangement = "both"; #panel = "problems";
  /** What fits, see `#measure`. */
  #form = null;
  /** The part that is seen when there is room for one: "code", or "visual": the stage, beside other content the output. A panel comes before both. */
  #pane = "code";
  /** The panel that comes back when there is more room. */
  #folded = null;
  #showFiles = null; #showTree = false;
  /** For types whose files are at hand elsewhere (`files: "closed"` in types.js): whether the tree was opened in this project. */
  #wasOpened = false;
  /** The program does one step at the moment. */
  isStep = false;

  /** `$(id)`: a part, or a spare one if this layout does not have it. */
  constructor(element, root, $, host) {
    this.#element = element;
    this.#root = root;
    this.#$ = $;
    this.#host = host;
  }

  // ---- beginning

  /** Before the parts are drawn. */
  begin(isPage) {
    this.isPage = isPage;
    if (!isPage) return;
    this.#view = "stage";
    this.#showFiles ??= !this.isNarrow;
  }
  /** Follows the size of the element from now on. */
  watch() {
    this.#fit();
    new ResizeObserver(() => this.#fit()).observe(this.#element);
  }
  /** Another project: it begins with the code, or with the drawing to copy. */
  reset() {
    this.#pane = this.#host.hasComparison ? "visual" : "code";
    if (!this.isPage) return;
    this.#wasOpened = false;
    // Leave space for editing on phones. Running or finding errors opens the relevant panel.
    this.#wanted = this.#view = "stage";
    if (this.#arrangement === "code") this.#arrangement = "both";
    this.#host.onView();
    const { type } = this.#host;
    if (this.isNarrow || type.isQuiet) this.panel = null;
    else if (this.panels.includes(type.ui.opens)) this.panel = type.ui.opens;
    else if (!type.isShown && !this.#host.hasStage && this.panels.includes("classes")) this.panel = "classes";
    else this.panel = this.#panel;
  }

  // ---- what fits

  /**
   * What fits into the element: null: everything; "solo": one part at a time, chosen with buttons; "wide": a phone on its side, with code and stage beside each other;
   * "tall": code above the stage, on a full page that is narrow and high.
   */
  #measure() {
    const width = this.#element.clientWidth || innerWidth, height = this.#element.clientHeight || innerHeight;
    if (this.#element.getAttribute("layout") === "player") return null;
    if (this.isPage && height <= 480 && width >= 560 && width <= 1000) return "wide";
    return width > 760 ? null : this.isPage && height >= 900 ? "tall" : "solo";
  }
  get isNarrow() { return this.#measure() !== null; }
  /** There is room for one part at a time. */
  get isSolo() { return this.#form === "solo"; }
  /** A phone where a program shows its stage: the console does not cover it. */
  get keepsStage() { return (this.isSolo || this.#form === "wide") && this.views.length > 0; }
  #fit() {
    const form = this.#measure(), ide = this.#$("ide"), { isRunning, hasScreen } = this.#host;
    if (form === this.#form && ide.dataset.form) return;
    const isFirst = !ide.dataset.form, wasSolo = this.isSolo;
    this.#form = form;
    ide.dataset.form = form ?? "full";
    // the output is not always seen; how it goes is
    if (!this.isPage && this.#root.getElementById("switch")) form === "solo" ? this.#$("switch").append(this.#$("status")) : this.#$("frames").before(this.#$("status"));
    // less room: what runs stays in sight; without a program a panel does not cover the code, and it comes back later
    if (!isFirst && this.isSolo && !wasSolo) {
      if (isRunning && hasScreen) this.#pane = "visual";
      this.#folded = isRunning || !this.isPage ? null : this.#panel;
      if (this.#folded) this.panel = null;
    } else if (wasSolo && !this.isSolo && this.#folded) {
      if (this.isPage && this.#panel === null) this.panel = this.#folded;
      this.#folded = null;
    }
    this.#host.onSides();
    this.showPanels();
  }

  // ---- code and stage

  get view() { return this.#view; }
  set view(view) {
    const { isReady } = this.#host;
    if (isDiagram(view)) { this.panel = view; return; }
    if (!["stage", "reference"].includes(view) || !(isReady ? this.isPage : this.#element.getAttribute("layout") === "page")) return;
    if (isReady && !this.views.includes(view)) return;
    this.#wanted = this.#view = view;
    if (!isReady) return;
    if (this.#arrangement === "code") this.#arrangement = "both";
    if (this.isSolo) this.turnTo("visual");
    this.#host.onView();
  }
  get views() {
    if (!this.isPage) return [];
    if (this.#host.type.isShown) return ["stage"];
    const has = { stage: this.#host.hasStage || this.#host.hasComparison || !!this.#$("stage").querySelector("canvas"), reference: this.#host.hasReference };
    return Object.keys(has).filter(v => has[v]);
  }

  get arrangement() { return this.isSolo && this.isPage ? this.#pane : this.#arrangement; }
  get arrangements() { return !this.isPage ? [] : !this.views.length ? ["code"] : this.isSolo ? ["code", "visual"] : ["code", "both", "visual"]; }
  set arrangement(value) {
    const { isReady } = this.#host;
    if (!["code", "both", "visual"].includes(value)) return;
    if (isReady && this.isSolo && this.isPage) {
      if (value !== "both") this.turnTo(value);
      return;
    }
    this.#arrangement = value;
    if (isReady) this.#host.onView();
  }
  /** What is seen of code and stage at this moment: "code", "both" or "visual". */
  get seen() { return this.isPage && !this.views.length ? "code" : !this.isSolo ? this.#arrangement : this.#isStepping ? "code" : this.#pane; }

  /** Whether somebody goes through the program step by step: then the code and the debugger share the place. */
  get #isStepping() { return this.#host.isPaused || this.isStep && this.#host.isRunning; }
  #showPane() {
    const visual = this.#root.querySelector('[data-pane="visual"]'), isSplit = this.#isStepping && (!this.isPage || this.#panel === "debugger" || this.isOwn), hasPanel = this.isPage && this.#panel !== null;
    if (!visual) return;
    visual.hidden = this.isPage && !this.views.length;
    const pane = this.#$("ide").dataset.pane = isSplit ? "split" : hasPanel ? "panel" : visual.hidden ? "code" : this.#pane;
    for (const b of this.#root.querySelectorAll("button[data-pane]")) b.ariaPressed = String(b.dataset.pane === pane || pane === "split" && !this.isPage);
  }
  /** Shows the code or the stage, in place of anything else if there is room for one part only. */
  turnTo(pane) {
    this.#pane = pane;
    if (this.isPage && this.#panel !== null) this.panel = null;
    this.#host.onSides();
  }
  /** The code has to be seen. */
  toCode() {
    if (!this.isSolo) { if (this.#arrangement === "visual") this.arrangement = "both"; }
    else if (!this.#isStepping) this.turnTo("code");
  }
  /** Beside other content, a program that starts is seen; the parts follow with the next `update`. */
  toOutput() { if (!this.isPage) this.#pane = "visual"; }
  /** Nobody goes step by step any more. On a phone the stage comes back, if there is one. */
  endSteps() { if (this.#panel === "debugger") this.panel = this.isSolo && this.views.length ? null : "console"; }

  // ---- files

  get canShowFiles() { return this.#element.getAttribute("file-tree") !== "none" && !(this.isPage && this.#host.type.ui.files === "several" && this.#host.fileCount < 2); }
  get #startsClosed() { return this.#host.type.ui.files === "closed"; }
  get showFiles() { return this.#startsClosed ? this.#wasOpened : this.#showFiles ?? true; }
  set showFiles(value) {
    if (this.#startsClosed && this.#host.isReady) this.#wasOpened = !!value;
    else this.#showFiles = !!value;
    if (!this.#host.isReady || !this.isPage) return;
    this.#host.onSides();
    this.#host.onFiles();
  }
  /** In the compact layout the tree is there when the user has opened it; it holds the actions for the files. */
  get isTreeOpen() { return this.canShowFiles && !!(this.isPage ? this.showFiles : this.#showTree); }
  /** By hand. Pages can remember it for other projects, but not where the tree is closed at the beginning anyway. */
  toggleFiles() {
    if (!this.isPage) {
      this.#showTree = !this.isTreeOpen;
      return this.#host.onFiles();
    }
    this.showFiles = !this.showFiles;
    if (!this.#startsClosed) this.#element.dispatchEvent(new CustomEvent("codebude-files", { bubbles: true, composed: true, detail: { shown: this.showFiles } }));
  }
  closeTree() { this.#showTree = false; }

  // ---- panels

  /** The panels that this type has, or those of them that the page names in the attribute `panels`. */
  get #panelList() {
    const named = this.#element.getAttribute("panels")?.split(/[\s,]+/);
    return this.#host.type.ui.panels.map(p => typeof p === "string" ? { id: p } : p).filter(p => !named || named.includes(p.id));
  }
  get panels() {
    if (!this.isPage) return [];
    const list = this.#panelList.map(p => p.id), hasClasses = list.some(isDiagram) && this.#host.hasClasses, panels = list.filter(id => !isDiagram(id) || hasClasses);
    // what a program says is never lost
    if (!panels.includes("console") && this.#$("console").childNodes.length) panels.push("console");
    return panels;
  }
  /** The panel, or what there is in its place. */
  #fitting(panel) {
    if (panel === null || panel === "debugger") return panel;
    const panels = this.panels;
    return panels.includes(panel) ? panel : panels.includes("console") ? "console" : panels[0] ?? null;
  }
  get panel() { return this.#panel; }
  set panel(panel) {
    this.#panel = panel;
    if (!this.isPage) return;
    // what this project does not have
    if (this.#host.isReady) this.#panel = panel = this.#fitting(panel);
    this.#$("bottom").classList.toggle("folded", panel === null);
    this.#$("fold").ariaExpanded = String(panel !== null);
    this.#$("lower").hidden = panel === null;
    this.showPanels();
    const shown = { problems: "problems", console: "results", classes: "diagrams", objects: "diagrams", debugger: "debugger" }[panel] ?? (panel && "own");
    for (const e of this.#$("own").children) e.hidden = e.dataset.own !== panel;
    for (const id of ["problems", "results", "diagrams", "own"]) this.#$(id).hidden = id !== shown;
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.ariaPressed = String(b.dataset.panel === panel);
    if (panel === "console") {
      this.markConsole(false);
      this.#$("console").scrollTop = this.#$("console").scrollHeight;
    }
    if (!isDiagram(panel)) return;
    for (const kind of ["classes", "objects"]) for (const e of this.#root.querySelectorAll("#options ." + kind)) e.hidden = panel !== kind || !!this.#host.type.hasTables;
    this.#host.onDiagram();
  }
  /** Whether the open panel is one that only this type has. */
  get isOwn() { return !!this.#panel && !COMMON.includes(this.#panel); }
  get isDiagram() { return isDiagram(this.#panel); }
  /** A dot at the console: there is new text that nobody has seen. */
  markConsole(isNew) { this.#root.querySelector('[data-panel="console"]')?.classList.toggle("news", isNew); }

  /** Fills the panels that only this type has. */
  fillPanels() {
    this.#$("own").replaceChildren(...this.#panelList.filter(p => p.create).map(({ id, create }) => {
      const box = document.createElement("div");
      box.dataset.own = id;
      box.append(create(this.#host.jaja));
      return box;
    }));
    this.panel = this.#panel;
  }
  /** Which panels there are; without any, the place below is gone. */
  showPanels() {
    if (!this.isPage) return;
    if (this.#fitting(this.#panel) !== this.#panel) return void (this.panel = this.#panel);
    const panels = this.panels, isPaused = this.#isStepping, isNeedless = this.#$("bottom").hidden = !panels.length && !isPaused && !this.isSolo;
    this.#showPane();
    for (const b of this.#root.querySelectorAll("[data-panel]")) {
      if (b.dataset.panel !== "debugger") b.hidden = !panels.includes(b.dataset.panel);
      b.ariaPressed = String(b.dataset.panel === this.#panel);
    }
    this.#$("lower").hidden = isNeedless || this.#panel === null;
    // someone who looks at a panel of the type goes on step by step there
    this.#$("debugger").hidden = this.#panel !== "debugger" && !(this.isOwn && isPaused);
    this.#$("debugger").classList.toggle("steps-only", this.isOwn);
  }

  // ---- all of it

  /** Shows and hides the parts. Returns false if the view is another one now, because the program uses Scratch or no longer does; then the IDE has to begin again. */
  update() {
    const { isPreviewed, isBehind } = this.#host;
    this.#showPane();
    this.#$("editor").hidden = isPreviewed;
    this.#$("preview").hidden = !isPreviewed;
    this.#$("side").hidden = !this.isTreeOpen;
    this.#$("show-tree").hidden = !this.canShowFiles;
    if (!this.isPage) return true;
    // what the user had chosen comes back with it
    const { views, seen } = this, view = views.includes(this.#wanted) ? this.#wanted : views[0];
    for (const b of this.#root.querySelectorAll("[data-view]")) b.hidden = !views.includes(b.dataset.view);
    this.showPanels();
    // a website is only its page: the little browser around it has what the bar would have
    this.#$("visual").firstElementChild.hidden = !!this.#host.type.hasBrowser && !this.#host.hasComparison;
    this.#$("arrangement").hidden = !views.length;
    if (view && view !== this.#view) {
      this.#view = view;
      return false;
    }
    for (const b of this.#root.querySelectorAll("[data-view]")) b.ariaPressed = String(b.dataset.view === this.#view && !(this.#view === "stage" && isBehind));
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.ariaPressed = String(b.dataset.show === this.#arrangement);
    this.#$("project").hidden = seen === "visual";
    this.#$("visual").hidden = seen === "code";
    this.#$("splitter").hidden = seen !== "both";
    this.#$("panes").dataset.show = seen;
    const { isDesigned } = this.#host;
    this.#$("stage").hidden = this.#view !== "stage" || isDesigned;
    this.#$("frames").hidden = isDesigned;
    this.#$("reference").hidden = this.#view !== "reference";
    this.#$("designer").hidden = !isDesigned || isBehind;
    return true;
  }

  /** Names the buttons, and draws those of the panels that only this type has. */
  label(T) {
    if (this.isPage) {
      for (const b of this.#root.querySelectorAll("#panels .own")) b.remove();
      for (const { id, create } of this.#panelList) if (create) this.#root.querySelector('[data-panel="debugger"]').insertAdjacentHTML("beforebegin", `<button class="own" data-panel="${id}" part="tab">${icon(id)}<span></span></button>`);
    }
    const panels = { problems: T.problems, console: T.console, classes: T.viewClasses, objects: T.viewObjects, debugger: T.debugger, ...T.panels }, views = { stage: T.stage, reference: T.reference };
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.textContent = T.arrangements[b.dataset.show];
    for (const b of this.#root.querySelectorAll("button[data-pane]")) b.lastElementChild.textContent = b.dataset.pane === "code" ? T.arrangements.code : this.isPage ? T.stage : T.output;
    for (const b of this.#root.querySelectorAll("[data-panel]")) b.lastElementChild.textContent = panels[b.dataset.panel];
    for (const b of this.#root.querySelectorAll("[data-view]")) b.textContent = views[b.dataset.view];
  }

  listen() {
    for (const b of this.#root.querySelectorAll("button[data-show]")) b.onclick = () => { this.arrangement = b.dataset.show; };
    for (const b of this.#root.querySelectorAll("button[data-pane]")) b.onclick = () => this.turnTo(b.dataset.pane);
    this.#$("panels").onclick = e => {
      const panel = e.target.closest("[data-panel]")?.dataset.panel;
      if (panel) this.panel = this.isNarrow && this.#panel === panel ? null : panel;
    };
    this.#$("fold").onclick = () => { this.panel = this.#panel === null ? "console" : null; };
    this.#$("show-tree").onclick = () => this.toggleFiles();
    this.#split();
  }

  /** The borders between the parts can be moved, with the keys too. */
  #split() {
    const movable = (bar, area, part, name, upright) => {
      const size = () => upright ? part.offsetHeight / area.offsetHeight * 100 : part.offsetWidth / area.offsetWidth * 100;
      const set = share => {
        const value = Math.min(85, Math.max(upright ? 8 : 15, share));
        area.style.setProperty(name, value + "%");
        bar.ariaValueNow = String(Math.round(value));
        this.#host.onResize();
      };
      // whether the part whose size is set comes after the border
      const isAfter = () => !!(bar.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING) !== getComputedStyle(part).order > 0;
      bar.onpointerdown = e => {
        bar.setPointerCapture(e.pointerId);
        area.classList.add("resizing");
        const box = area.getBoundingClientRect(), after = isAfter();
        bar.onpointermove = m => set(upright ? (box.bottom - m.clientY) / box.height * 100 : (after ? box.right - m.clientX : m.clientX - box.left) / box.width * 100);
      };
      bar.onlostpointercapture = () => {
        bar.onpointermove = null;
        area.classList.remove("resizing");
      };
      bar.onkeydown = e => {
        const step = (upright ? { ArrowUp: 3, ArrowDown: -3 } : isAfter() ? { ArrowLeft: 3, ArrowRight: -3 } : { ArrowLeft: -3, ArrowRight: 3 })[e.key];
        if (!step) return;
        e.preventDefault();
        set(size() + step);
      };
    };
    if (this.isPage) {
      movable(this.#$("splitter"), this.#$("panes"), this.#$("visual"), "--split", false);
      movable(this.#$("lower"), this.#$("main"), this.#$("bottom"), "--lower", true);
    } else movable(this.#$("splitter"), this.#$("columns"), this.#$("output"), "--split", false);
  }
}

// The stage: what the engine draws, the variables on it, questions, and what mouse and keyboard do.
import { RenderWebGL } from "./engine-parts.js";
import { make, words } from "./texts.js";

const WIDTH = 480, HEIGHT = 360, COLOURS = { motion: "#4c97ff", looks: "#9966ff", sound: "#cf63cf", sensing: "#5cb1d6", data_variable: "#ff8c1a", data_listcontents: "#ff661a", music: "#0fbd8c" };
const style = `
.blockflow-view { flex: 1; min-height: 0; width: 100%; height: 100%; align-self: stretch; box-sizing: border-box; display: grid; place-items: center; container-type: size; background: var(--canvas, var(--panel, #e9edec)); outline: none; }
.blockflow-view .screen { position: relative; width: min(100cqw, 100cqh * 4 / 3); aspect-ratio: 4 / 3; overflow: hidden; background: #fff; container-type: size; touch-action: none; -webkit-user-select: none; user-select: none; }
.blockflow-view:focus-visible .screen { box-shadow: 0 0 0 2px var(--accent, #007864); }
.blockflow-view .screen canvas { grid-area: auto; position: absolute; inset: 0; width: 100% !important; height: 100% !important; margin: 0 !important; max-width: none; display: block; outline: 0 !important; }
.blockflow-view .screen.placing canvas { cursor: grab; } .blockflow-view .screen.picking canvas { cursor: crosshair; }
.blockflow-view .layer { position: absolute; inset: 0 auto auto 0; width: 480px; height: 360px; transform-origin: 0 0; pointer-events: none; font: 600 12px/1.3 system-ui, sans-serif; color: #575e75; }
.blockflow-view .monitor { position: absolute; pointer-events: auto; box-sizing: border-box; display: flex; align-items: center; gap: 5px; padding: 3px 5px; border: 1px solid #c4ccd8; border-radius: 4px; background: #e6f0ff; white-space: pre; }
.blockflow-view .monitor output { min-width: 32px; padding: 0 5px; border-radius: 4px; background: var(--dot); color: #fff; text-align: center; }
.blockflow-view .monitor.large { padding: 0; border: 0; background: none; } .blockflow-view .monitor.large output { min-width: 40px; padding: 2px 8px; font-size: 16px; }
.blockflow-view .monitor.slider { flex-wrap: wrap; justify-content: center; } .blockflow-view .monitor.slider input { width: 100%; margin: 0; accent-color: var(--dot); }
.blockflow-view .monitor.list { flex-direction: column; align-items: stretch; gap: 2px; padding: 0; overflow: hidden; } .blockflow-view .monitor.list b, .blockflow-view .monitor.list small { text-align: center; background: #fff; padding: 2px; font-size: 12px; }
.blockflow-view .monitor.list ol { flex: 1; min-height: 0; overflow: auto; margin: 0; padding: 0 3px; list-style: none; touch-action: pan-y; } .blockflow-view .monitor.list li { display: flex; gap: 4px; margin: 2px 0; } .blockflow-view .monitor.list li span { flex: 1; min-width: 0; min-height: 1.3em; padding: 1px 5px; border-radius: 4px; background: var(--dot); color: #fff; overflow-wrap: anywhere; white-space: pre-wrap; }
.blockflow-view form { position: absolute; inset: auto 12px 12px; display: flex; gap: 6px; flex-wrap: wrap; padding: 10px; border: 1px solid #c4ccd8; border-radius: 8px; background: #fff; color: #333; font: 14px system-ui, sans-serif; }
.blockflow-view form[hidden] { display: none; } .blockflow-view form label { flex: 1 0 100%; font-weight: 600; } .blockflow-view form input { flex: 1; min-width: 0; font: inherit; padding: 6px 10px; border: 1px solid #c4ccd8; border-radius: 6px; background: #fff; color: #222; }
.blockflow-view form button { font: inherit; padding: 6px 12px; border: 0; border-radius: 6px; background: var(--accent, #007864); color: var(--on-accent, #fff); cursor: pointer; }
`;

export class Stage {
  element; renderer;
  #engine; #isGerman; #screen; #canvas; #layer; #form; #monitors = new Map(); #drag = null; #keys = new Set(); #pick = null;

  constructor(engine, isGerman) {
    this.#engine = engine;
    this.#isGerman = isGerman;
    this.#canvas = make("canvas", { width: WIDTH, height: HEIGHT });
    if (!RenderWebGL.isSupported(make("canvas"))) throw new Error(words(isGerman()).noWebgl);
    this.renderer = new RenderWebGL(this.#canvas);
    this.renderer.draw();
    this.#layer = make("div", { className: "layer" });
    this.#form = make("form", { hidden: true });
    this.#screen = make("div", { className: "screen" }, this.#canvas, this.#layer, this.#form);
    this.element = make("div", { className: "blockflow-view", tabIndex: 0, role: "application" }, make("style", { textContent: style }), this.#screen);
    this.showLanguage();
    new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = this.#screen;
      if (!w || !h) return;
      this.renderer.resize(w, h);
      this.renderer.draw();
      this.#layer.style.transform = `scale(${w / WIDTH})`;
    }).observe(this.#screen);
    this.#pointer();
    this.#keyboard();
    const { vm } = engine;
    vm.on("MONITORS_UPDATE", all => this.#show(all));
    vm.runtime.on("QUESTION", question => this.#ask(question));
  }
  showLanguage() {
    const T = words(this.#isGerman());
    this.element.ariaLabel = T.stage;
    this.#canvas.title = "";
    this.element.title = "";
  }

  // ---- keyboard

  #keyboard() {
    const send = (key, isDown) => this.#engine.vm.postIOData("keyboard", { key, isDown });
    this.element.addEventListener("keydown", e => {
      if (!this.#engine.isRunning || e.target !== this.element || e.ctrlKey || e.metaKey || e.altKey) return;
      this.#keys.add(e.key);
      send(e.key, true);
      if (/^(Arrow| |PageUp|PageDown|Home|End|['/])/.test(e.key)) e.preventDefault();
    });
    this.element.addEventListener("keyup", e => {
      if (this.#keys.delete(e.key)) send(e.key, false);
    });
    this.element.addEventListener("blur", () => this.release());
  }
  /** The program is over. */
  end() {
    this.release();
    this.#form.hidden = true;
  }
  /** Keys that were let go of elsewhere are not pressed for ever. */
  release() {
    for (const key of this.#keys) this.#engine.vm.postIOData("keyboard", { key, isDown: false });
    this.#keys.clear();
  }

  // ---- mouse and fingers

  #at(e) {
    const box = this.#screen.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    return { x, y, canvasWidth: box.width, canvasHeight: box.height, stageX: x / box.width * WIDTH - WIDTH / 2, stageY: HEIGHT / 2 - y / box.height * HEIGHT };
  }
  #pointer() {
    const { vm } = this.#engine, c = this.#canvas;
    c.addEventListener("pointerdown", e => {
      if (e.button) return;
      const at = this.#at(e);
      if (this.#pick) {
        const { r, g, b } = this.renderer.extractColor(at.x, at.y, 20).color, done = this.#pick;
        this.#pick = null;
        this.#screen.classList.remove("picking");
        return done("#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join(""));
      }
      this.element.focus({ preventScroll: true });
      c.setPointerCapture?.(e.pointerId);
      const isPlacing = !this.#engine.isRunning, ids = vm.runtime.targets.filter(t => !t.isStage && Number.isFinite(t.drawableID) && (t.draggable || isPlacing && t.isOriginal && !this.#engine.isLocked(this.#engine.targets.find(o => o.id === t.id)?.path))).map(t => t.drawableID);
      if (ids.length) {
        const drawable = this.renderer.pick(at.x, at.y, 1, 1, ids), id = drawable > -1 ? vm.getTargetIdForDrawableId(drawable) : null, target = id && vm.runtime.getTargetById(id);
        if (target) this.#drag = { target, isPlacing, from: at, dx: target.x - at.stageX, dy: target.y - at.stageY, isMoving: false };
      }
      if (!isPlacing) vm.postIOData("mouse", { ...at, isDown: true });
    });
    c.addEventListener("pointermove", e => {
      const at = this.#at(e), d = this.#drag;
      if (d && !d.isMoving && Math.hypot(at.x - d.from.x, at.y - d.from.y) > 3) {
        d.isMoving = true;
        if (!d.isPlacing) d.target.goToFront();
        vm.startDrag(d.target.id);
      }
      if (d?.isMoving) d.target.setXY(Math.round(at.stageX + d.dx), Math.round(at.stageY + d.dy), true);
      if (this.#engine.isRunning) vm.postIOData("mouse", at);
    });
    const up = e => {
      const at = this.#at(e), d = this.#drag;
      this.#drag = null;
      if (this.#engine.isRunning) vm.postIOData("mouse", { ...at, isDown: false, wasDragged: !!d?.isMoving });
      if (!d?.isMoving) return;
      // not vm.stopDrag: it would also show the blocks of this sprite
      vm._dragTarget = null;
      d.target.stopDrag();
      const file = this.#engine.targets.find(t => t.id === d.target.id)?.path;
      if (d.isPlacing && file) this.#engine.place(file, { x: Math.round(d.target.x), y: Math.round(d.target.y) });
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => {
      if (!this.#engine.isRunning) return;
      vm.postIOData("mouseWheel", { deltaY: e.deltaY });
      e.preventDefault();
    }, { passive: false });
    c.addEventListener("pointerenter", () => this.#screen.classList.toggle("placing", !this.#engine.isRunning));
  }
  /** The next click gives its colour. */
  pickColour(done) {
    this.#pick = done;
    this.#screen.classList.add("picking");
  }

  // ---- questions

  #ask(question) {
    if (question === null) return void (this.#form.hidden = true);
    const T = words(this.#isGerman()), input = make("input", { type: "text", autocomplete: "off", ariaLabel: question || T.answer });
    this.#form.replaceChildren(...question ? [make("label", {}, question)] : [], input, make("button", {}, T.send));
    this.#form.hidden = false;
    this.#form.onsubmit = e => {
      e.preventDefault();
      this.#form.hidden = true;
      this.element.focus({ preventScroll: true });
      this.#engine.vm.runtime.emit("ANSWER", input.value);
    };
    if (this.element.contains(this.element.getRootNode().activeElement)) input.focus({ preventScroll: true });
  }

  // ---- variables on the stage

  #label(m) {
    const T = words(this.#isGerman()), opcode = m.get("opcode"), params = m.get("params") ?? {}, known = T.labels[opcode];
    const label = params.VARIABLE ?? params.LIST ?? (Array.isArray(known) ? known[params.NUMBER_NAME === "name" ? 1 : 0] : known && typeof known === "object" ? known[params.CURRENTMENU] : known) ?? opcode;
    return m.get("spriteName") ? `${m.get("spriteName")}: ${label}` : label;
  }
  #show(all) {
    const seen = new Set(), T = words(this.#isGerman());
    // those without a place go below each other at the left, where nothing else is
    const heightOf = m => m.get("mode") === "list" ? m.get("height") || 200 : 24, full = [...all.values()].filter(m => m.get("visible") && m.get("x") !== null && m.get("x") < 100).map(m => [m.get("y"), m.get("y") + heightOf(m)]);
    const placeFor = height => {
      let y = 5;
      for (let hit; (hit = full.find(([from, to]) => y < to && y + height > from));) y = hit[1] + 4;
      full.push([y, y + height]);
      return [5, y];
    };
    for (const m of all.values()) {
      const id = m.get("id");
      if (!m.get("visible")) continue;
      seen.add(id);
      const mode = m.get("mode"), label = this.#label(m), raw = m.get("value"), list = Array.isArray(raw) ? raw : raw?.toArray?.() ?? null;
      let e = this.#monitors.get(id);
      const shape = `${mode} ${label} ${m.get("sliderMin")} ${m.get("sliderMax")}`;
      if (e?.shape !== shape) {
        e?.node.remove();
        e = this.#build(id, mode, label, m);
        e.shape = shape;
        this.#monitors.set(id, e);
        this.#layer.append(e.node);
      }
      const x = m.get("x"), y = m.get("y"), at = x === null || y === null ? placeFor(heightOf(m)) : [x, y];
      if (!e.isDragged) e.node.style.translate = `${at[0]}px ${at[1]}px`;
      e.at = at;
      if (list) {
        const text = JSON.stringify(list);
        if (text === e.text) continue;
        e.text = text;
        // a list can be very long
        e.items.replaceChildren(...list.length ? list.slice(0, 500).map((v, i) => make("li", {}, String(i + 1), make("span", {}, String(v)))) : [make("li", {}, T.empty)]);
        e.foot.textContent = T.length(list.length);
      } else {
        const text = typeof raw === "number" ? String(Number(raw.toFixed(6))) : String(raw ?? "");
        if (e.output.textContent !== text) e.output.textContent = text;
        if (e.input && !e.input.matches(":active")) e.input.value = text;
      }
    }
    for (const [id, e] of this.#monitors) if (!seen.has(id)) {
      e.node.remove();
      this.#monitors.delete(id);
    }
  }
  #build(id, mode, label, m) {
    const { runtime } = this.#engine.vm, opcode = m.get("opcode"), e = { isDragged: false }, node = e.node = make("div", { className: `monitor ${mode}`, title: words(this.#isGerman()).monitor });
    node.style.setProperty("--dot", COLOURS[opcode] ?? COLOURS[opcode.split("_")[0]] ?? "#ff8c1a");
    if (mode === "list") {
      e.items = make("ol");
      e.foot = make("small");
      node.append(make("b", {}, label), e.items, e.foot);
      Object.assign(node.style, { width: `${m.get("width") || 100}px`, height: `${m.get("height") || 200}px` });
    } else {
      e.output = make("output");
      if (mode !== "large") node.append(label);
      node.append(e.output);
      if (mode === "slider") {
        const min = m.get("sliderMin"), max = m.get("sliderMax");
        e.input = make("input", { type: "range", min, max, step: m.get("isDiscrete") === false ? 0.01 : 1, ariaLabel: label });
        e.input.oninput = () => {
          const target = m.get("targetId") ?? runtime.getTargetForStage().id;
          this.#engine.vm.setVariableValue(target, id, e.input.valueAsNumber);
        };
        node.append(e.input);
      }
    }
    const change = values => {
      runtime.requestUpdateMonitor(new Map([["id", id], ...Object.entries(values)]));
      setTimeout(() => this.#engine.keepMonitors(), 60);
    };
    let start = null;
    node.onpointerdown = event => {
      if (this.#engine.isRunning || event.button || event.target === e.input || event.target.closest("ol")) return;
      const at = this.#at(event);
      start = [at.stageX - e.at[0], at.stageY + e.at[1]];
      node.setPointerCapture?.(event.pointerId);
    };
    node.onpointermove = event => {
      if (!start) return;
      const at = this.#at(event);
      e.isDragged = true;
      e.to = [Math.round(Math.min(WIDTH - 20, Math.max(0, at.stageX - start[0]))), Math.round(Math.min(HEIGHT - 10, Math.max(0, start[1] - at.stageY)))];
      node.style.translate = `${e.to[0]}px ${e.to[1]}px`;
    };
    node.onpointerup = node.onpointercancel = () => {
      start = null;
      if (e.isDragged) change({ x: e.to[0], y: e.to[1] });
      e.isDragged = false;
    };
    if (mode !== "list" && !this.#engine.isRunning) node.ondblclick = () => change({ mode: { default: "large", large: opcode === "data_variable" ? "slider" : "default", slider: "default" }[mode] });
    return e;
  }

  picture(width) {
    const to = make("canvas", { width, height: Math.round(width * 3 / 4) });
    // the picture is there only until the browser shows it
    this.renderer.draw();
    to.getContext("2d").drawImage(this.#canvas, 0, 0, to.width, to.height);
    return to.toDataURL("image/jpeg", 0.85);
  }
}

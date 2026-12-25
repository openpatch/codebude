// The editor for Tiled maps: tiles, layers, and objects with their properties.
import { Choice, History, View, askFields, button, copyCode, drawFrame, foot, gap, isTyping, javaString, make, menuButton } from "./edit-parts.js";
import { openMenu } from "./menu.js";
import { readStage, showMap, stagesOf } from "./stage-code.js";
import { FLIP_X, FLIP_Y, TURN, TiledFile, newMap } from "./tmx.js";

export { newMap };
const KEYS = { b: "brush", e: "eraser", g: "fill", r: "rectangle", i: "picker", m: "area", s: "object", n: "new-rectangle", o: "new-ellipse", p: "new-point", y: "new-polygon" };
const TILE_TOOLS = ["brush", "eraser", "fill", "rectangle", "picker", "area"];
let copiedTiles = null, copiedObject = null;

export class MapEditor {
  #T; #options; #map; #history; #view; #tools; #images = new Map(); #layer = null; #set = null; #brush = { w: 1, h: 1, cells: [0] }; #area = null; #object = null;
  #start = null; #hover = null; #isChanged = false; #polygon = []; #hasGrid = true; #palette; #paletteFrom = null; #busy = Promise.resolve(); #isDestroyed = false;
  #layers; #fields = {}; #form; #sets; #status; #undo; #redo; #opacity; #message = ""; #overview; #small = null;

  /** `files`: `text(path)`, `image(path)`; `pictures()`: paths for new tilesets; `onChange(text)`. */
  static async open(text, options) {
    const editor = new MapEditor(options);
    await editor.#read(text);
    editor.#history = new History(text, s => s.length * 2);
    editor.#layer = editor.#map.layers.find(l => l.kind === "tiles") ?? editor.#map.layers[0] ?? null;
    if (editor.#layer?.kind === "objects") editor.#tools.value = "object";
    editor.#set = editor.#map.sets[0] ?? null;
    editor.#firstTile();
    editor.#show();
    editor.#view.resize(editor.#map.width * editor.#map.tileWidth, editor.#map.height * editor.#map.tileHeight);
    return editor;
  }

  constructor(options) {
    const T = this.#T = options.T;
    this.#options = options;
    const key = (id, label) => `${label} (${Object.entries(KEYS).find(k => k[1] === id)[0].toUpperCase()})`;
    this.#tools = new Choice([["brush", "pencil", T.brushTiles], ["eraser", "eraser", T.eraser], ["fill", "fill", T.fill], ["rectangle", "rectangle", T.rectangleTiles], ["picker", "picker", T.pickTile], ["area", "select", T.selectTiles],
      ["object", "arrow", T.selectObject], ["new-rectangle", "new-rectangle", T.newRectangle], ["new-ellipse", "ellipse", T.newEllipse], ["new-point", "point", T.newPoint], ["new-polygon", "hitbox", T.newPolygon]].map(([id, icon, label]) => [id, icon, key(id, label)]), "brush", tool => {
      this.#polygon = [];
      this.#area = null;
      // the tool decides on which kind of layer to work
      const kind = TILE_TOOLS.includes(tool) ? "tiles" : "objects";
      if (this.#layer?.kind !== kind) {
        const other = this.#map.layers.filter(l => l.kind === kind).at(kind === "tiles" ? 0 : -1);
        if (other) this.#layer = other;
      }
      if (kind === "tiles") this.#object = null;
      this.#show();
    });
    this.#view = new View({
      label: T.map, draw: (c, pixel) => this.#draw(c, pixel), down: (p, e) => this.#down(p, e), move: (p, e) => this.#move(p, e), up: (p, e) => this.#up(p, e), cancel: () => this.#cancel(),
      hover: p => {
        this.#hover = p;
        this.#tell();
        this.#view.redraw();
      },
    });
    this.#view.canvas.addEventListener("dblclick", () => this.#endPolygon());
    const back = action => () => {
      action();
      this.#view.canvas.focus({ preventScroll: true });
    };
    this.#undo = button("undo", T.undo, back(() => this.undo()));
    this.#redo = button("redo", T.redo, back(() => this.redo()));
    const grid = button("grid", T.grid, back(() => {
      this.#hasGrid = !this.#hasGrid;
      grid.ariaPressed = String(this.#hasGrid);
      this.#view.redraw();
    }));
    grid.ariaPressed = "true";
    this.#layers = make("div", { className: "layers", role: "listbox", ariaLabel: T.layers });
    this.#opacity = make("input", { type: "range", min: 0, max: 100, title: T.opacity, ariaLabel: T.opacity, onchange: () => {
      const value = Number(this.#opacity.value) / 100;
      value < 1 ? this.#layer.element.setAttribute("opacity", value) : this.#layer.element.removeAttribute("opacity");
      this.#commit();
    } });
    this.#sets = make("select", { ariaLabel: T.tileset, onchange: () => {
      this.#set = this.#map.sets[this.#sets.value];
      this.#firstTile();
      this.#show();
    } });
    this.#palette = make("canvas", { className: "tiles", ariaLabel: T.tileset });
    this.#listenToPalette();
    this.#form = make("div", { className: "object-form" });
    this.#status = make("span", { role: "status" });
    const go = e => {
      const box = this.#overview.getBoundingClientRect(), map = this.#map;
      if (e.buttons) this.#view.goTo((e.clientX - box.left) / box.width * map.width * map.tileWidth, (e.clientY - box.top) / box.height * map.height * map.tileHeight);
    };
    this.element = make("section", { className: "tool map-editor", onkeydown: e => this.#key(e) },
      make("div", { className: "tool-bar" }, this.#undo, this.#redo, gap(), menuButton(T.mapMenu, () => [
        { text: T.resizeMap, action: () => this.#resize() }, { text: T.addTileset + " …", action: () => this.#addTileset() }, null, { text: T.flipBrushX, action: back(() => this.#flip(true)) }, { text: T.flipBrushY, action: back(() => this.#flip(false)) }, null, { text: T.copyCode, action: () => this.#copyCode() },
      ]), make("span", { className: "space" }), ...this.#options.hasScratch ? [button("play", T.useMap, () => this.#use(), { text: true })] : []),
      make("div", { className: "tool-middle" }, make("div", { className: "tool-rail", role: "toolbar", ariaLabel: T.tools }, ...this.#tools.elements.flatMap(b => b.dataset.tool === "object" ? [make("hr"), b] : [b])), this.#view.canvas, this.#overview = make("canvas", { className: "overview", title: T.overview, ariaLabel: T.overview, hidden: true }),
        make("div", { className: "tool-side" },
          make("b", {}, T.layers), this.#layers,
          make("div", { className: "tool-bar" }, button("add", T.addLayer, e => {
            const box = e.currentTarget.getBoundingClientRect();
            openMenu(this.element.getRootNode(), box.left, box.bottom + 3, [{ text: T.addTiles, action: () => this.#addLayer("tiles") }, { text: T.addObjects, action: () => this.#addLayer("objects") }]);
          }), button("up", T.layerUp, () => this.#moveLayer(1)), button("down", T.layerDown, () => this.#moveLayer(-1)), button("rename", T.renameLayer, () => this.#renameLayer()), button("remove", T.removeLayer, () => this.#removeLayer())),
          make("label", { className: "opacity" }, T.opacity, this.#opacity),
          make("div", { className: "tileset" }, make("b", {}, T.tileset), make("div", { className: "row" }, this.#sets, button("add", T.addTileset, () => this.#addTileset())), make("div", { className: "tiles-box" }, this.#palette)),
          this.#form)),
      foot(T, this.#status, { smaller: back(() => this.#view.zoomBy(1 / 1.5)), bigger: back(() => this.#view.zoomBy(1.5)), fit: back(() => this.#view.fit()) }, grid));
    this.#overview.onpointerdown = this.#overview.onpointermove = go;
  }

  // ---- state. The text of the map is what can be undone.

  async #read(text) {
    const files = {
      text: this.#options.files.text,
      image: async path => {
        if (!this.#images.has(path)) this.#images.set(path, await this.#options.files.image(path));
        return this.#images.get(path);
      },
    };
    const map = await TiledFile.read(this.#options.path, text, files);
    this.#map = map;
    this.#map.files = files;
    if (map.missing.length) this.#message = this.#T.missing(map.missing);
  }

  #commit() {
    const text = this.#map.toString();
    this.#message = "";
    if (text !== this.#history.state) {
      this.#history.push(text);
      this.#options.onChange(text);
    }
    this.#show();
  }

  undo() { this.#step(() => this.#history.undo()); }
  redo() { this.#step(() => this.#history.redo()); }
  #step(go) {
    this.#busy = this.#busy.then(async () => {
      if (this.#isDestroyed || !go()) return;
      const layer = this.#map.layers.indexOf(this.#layer), set = this.#map.sets.indexOf(this.#set), id = this.#object?.getAttribute("id");
      await this.#read(this.#history.state);
      const { layers, sets } = this.#map;
      this.#layer = layers[Math.min(layer, layers.length - 1)] ?? null;
      this.#set = sets[Math.max(0, Math.min(set, sets.length - 1))] ?? null;
      this.#object = id ? [...this.#map.root.querySelectorAll("object")].find(o => o.getAttribute("id") === id) ?? null : null;
      this.#area = null;
      this.#options.onChange(this.#history.state);
      this.#show();
    }).catch(e => console.error(e));
  }
  async flush() { await this.#busy; }

  /** Brings everything beside the map up to date. */
  #show() {
    const map = this.#map, T = this.#T;
    this.#view.resize(map.width * map.tileWidth, map.height * map.tileHeight);
    this.#undo.disabled = !this.#history?.canUndo;
    this.#redo.disabled = !this.#history?.canRedo;
    this.#layers.replaceChildren(...[...map.layers].reverse().map(layer => {
      const isOwnVisible = layer.element.getAttribute("visible") !== "0", name = layer.group + map.nameOf(layer);
      const seen = make("input", { type: "checkbox", checked: isOwnVisible, ariaLabel: T.visible(name), title: T.visible(name), onchange: () => {
        seen.checked ? layer.element.removeAttribute("visible") : layer.element.setAttribute("visible", "0");
        this.#commit();
      } });
      return make("div", { role: "option", ariaSelected: String(layer === this.#layer) }, seen, make("button", { type: "button", title: T.layerKinds[layer.kind], onclick: () => {
        this.#layer = layer;
        this.#object = this.#area = null;
        const fits = TILE_TOOLS.includes(this.#tools.value) === (layer.kind === "tiles");
        if (!fits) this.#tools.value = layer.kind === "tiles" ? "brush" : "object";
        this.#show();
      } }, name || "–", make("small", {}, T.layerKinds[layer.kind])));
    }));
    this.#opacity.disabled = !this.#layer;
    this.#opacity.value = Math.round(Number(this.#layer?.element.getAttribute("opacity") ?? 1) * 100);
    const isTiles = TILE_TOOLS.includes(this.#tools.value);
    this.#sets.closest(".tileset").hidden = !isTiles;
    this.#sets.replaceChildren(...map.sets.map((s, i) => make("option", { value: i }, s.name || String(i + 1))));
    this.#sets.value = String(map.sets.indexOf(this.#set));
    this.#sets.disabled = !map.sets.length;
    this.#drawPalette();
    this.#showForm();
    this.#small = null;
    this.#tell();
    this.#view.redraw();
  }

  #tell(text) {
    if (text !== undefined) this.#message = text;
    const map = this.#map, T = this.#T, h = this.#hover, x = h && Math.floor(h.x / map.tileWidth), y = h && Math.floor(h.y / map.tileHeight), tool = this.#tools.value;
    const hint = !map.sets.length && TILE_TOOLS.includes(tool) ? T.noTileset : tool === "new-polygon" ? T.polygonHint : TILE_TOOLS.includes(tool) && this.#layer?.kind !== "tiles" ? T.needTileLayer : !TILE_TOOLS.includes(tool) && this.#layer?.kind !== "objects" ? T.needObjectLayer : null;
    this.#status.textContent = this.#message || [`${map.width} × ${map.height}`, h && map.isInside(x, y) ? T.cell(x, y) + `  (x ${Math.round(h.x)}, y ${Math.round(h.y)})` + (this.#options.hasScratch ? ", " + T.scratchAt(Math.round(h.x), -Math.round(h.y)) : "") : null, hint].filter(Boolean).join("  ·  ");
  }

  // ---- layers and tilesets

  async #name(title, value) {
    const T = this.#T, answer = await askFields(this.element, { title, ok: T.ok, cancel: T.cancel, fields: [{ name: "name", label: T.name, type: "text", value }] });
    return answer?.name.trim() || null;
  }
  async #addLayer(kind) {
    const T = this.#T, name = await this.#name(kind === "tiles" ? T.addTiles : T.addObjects, kind === "tiles" ? "Tiles" : "Objects");
    if (!name) return;
    this.#layer = this.#map.addLayer(kind, name);
    this.#commit();
    this.#tools.value = kind === "tiles" ? "brush" : "new-rectangle";
  }
  #moveLayer(by) { if (this.#layer && this.#map.moveLayer(this.#layer, by)) this.#commit(); }
  async #renameLayer() {
    if (!this.#layer) return;
    const layer = this.#layer, name = await this.#name(this.#T.renameLayer, this.#map.nameOf(layer));
    if (!name) return;
    layer.element.setAttribute("name", name);
    this.#commit();
  }
  #removeLayer() {
    if (!this.#layer) return;
    this.#map.removeLayer(this.#layer);
    this.#object = null;
    this.#layer = this.#map.layers.at(-1) ?? null;
    this.#commit();
  }
  async #addTileset() {
    const T = this.#T, map = this.#map, pictures = this.#options.pictures();
    if (!pictures.length) return this.#tell(T.noPictures);
    const answer = await askFields(this.element, { title: T.addTileset, ok: T.ok, cancel: T.cancel, fields: [{ name: "picture", label: T.picture, type: "select", value: pictures[0], options: pictures.map(p => [p, p]) }, { name: "w", label: T.tileWidth, type: "number", value: map.tileWidth, min: 1, max: 1024 }, { name: "h", label: T.tileHeight, type: "number", value: map.tileHeight, min: 1, max: 1024 }] });
    if (!answer) return;
    const image = await map.files.image(answer.picture);
    if (!image) return this.#tell(T.missing([answer.picture]));
    if (image.width < answer.w || image.height < answer.h) return this.#tell(T.tilesTooLarge(image.width, image.height));
    this.#set = await map.addTileset(answer.picture, image, answer.w, answer.h, map.files);
    this.#firstTile();
    this.#commit();
    if (!TILE_TOOLS.includes(this.#tools.value)) this.#tools.value = "brush";
  }
  async #resize() {
    const T = this.#T, map = this.#map;
    const answer = await askFields(this.element, { title: T.resizeMap, ok: T.ok, cancel: T.cancel, fields: [{ name: "width", label: T.columns, type: "number", value: map.width, min: 1, max: 1000 }, { name: "height", label: T.rows, type: "number", value: map.height, min: 1, max: 1000 }, { name: "anchor", label: T.stands, type: "select", value: "0", options: T.anchors.map((a, i) => [String(i), a]) }] });
    if (!answer || map !== this.#map) return;
    const at = Number(answer.anchor), part = (space, i) => i === 0 ? 0 : i === 1 ? Math.floor(space / 2) : space;
    map.resize(answer.width, answer.height, part(answer.width - map.width, at % 3), part(answer.height - map.height, Math.floor(at / 3)));
    this.#area = null;
    this.#commit();
  }

  #firstTile() {
    const s = this.#set, id = s?.tiles.keys().next().value;
    this.#brush = { w: 1, h: 1, cells: [s && id !== undefined ? s.first + id : 0] };
  }

  // ---- the tiles to choose from

  #paletteSize() {
    const s = this.#set, ids = [...s?.tiles.keys() ?? []], columns = s?.columns || Math.max(1, Math.min(8, ids.length)), w = Math.max(1, s?.w ?? 1), h = Math.max(1, s?.h ?? 1);
    // small tiles are shown larger
    return { ids, columns, w, h, scale: Math.max(1, Math.ceil(24 / w)), rows: Math.ceil((s?.columns ? Math.max(-1, ...ids) + 1 : ids.length) / columns) };
  }
  #drawPalette() {
    const { ids, columns, rows, w, h, scale } = this.#paletteSize(), canvas = this.#palette, c = canvas.getContext("2d"), s = this.#set;
    canvas.width = Math.max(1, columns * w * scale);
    canvas.height = Math.max(1, Math.min(16000, rows * h * scale));
    canvas.hidden = !ids.length;
    c.imageSmoothingEnabled = false;
    const chosen = new Set(this.#brush.cells.map(g => (g & 0x0fffffff) >>> 0));
    ids.forEach((id, i) => {
      const t = s.tiles.get(id), at = s.columns ? id : i, x = at % columns * w * scale, y = Math.floor(at / columns) * h * scale;
      c.drawImage(t.image, t.x, t.y, t.w, t.h, x, y, w * scale, h * scale);
      c.strokeStyle = "rgb(120 130 150 / .35)";
      c.strokeRect(x + 0.5, y + 0.5, w * scale, h * scale);
      if (chosen.has(s.first + id)) {
        c.fillStyle = "rgb(76 151 255 / .4)";
        c.fillRect(x, y, w * scale, h * scale);
        c.strokeStyle = "#1864ff";
        c.strokeRect(x + 1, y + 1, w * scale - 2, h * scale - 2);
      }
    });
  }
  #listenToPalette() {
    const canvas = this.#palette, at = e => {
      const box = canvas.getBoundingClientRect(), { columns, rows } = this.#paletteSize();
      return [Math.max(0, Math.min(columns - 1, Math.floor((e.clientX - box.left) / box.width * columns))), Math.max(0, Math.min(rows - 1, Math.floor((e.clientY - box.top) / box.height * rows)))];
    };
    const choose = ([x0, y0], [x1, y1]) => {
      const s = this.#set, { ids, columns } = this.#paletteSize(), left = Math.min(x0, x1), top = Math.min(y0, y1), w = Math.abs(x0 - x1) + 1, h = Math.abs(y0 - y1) + 1;
      const cells = Array.from({ length: w * h }, (_, i) => {
        const n = (top + Math.floor(i / w)) * columns + left + i % w, id = s.columns ? n : ids[n];
        return s.tiles.has(id) ? s.first + id : 0;
      });
      if (!cells.some(Boolean)) return;
      this.#brush = { w, h, cells };
      this.#drawPalette();
    };
    canvas.onpointerdown = e => {
      if (e.button) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch { } // a simulated pointer
      this.#paletteFrom = at(e);
      choose(this.#paletteFrom, this.#paletteFrom);
      if (!["brush", "fill", "rectangle"].includes(this.#tools.value)) this.#tools.value = "brush";
    };
    canvas.onpointermove = e => { if (this.#paletteFrom) choose(this.#paletteFrom, at(e)); };
    canvas.onpointerup = canvas.onpointercancel = () => { this.#paletteFrom = null; };
  }

  // ---- tools

  #cell(p) { return [Math.floor(p.x / this.#map.tileWidth), Math.floor(p.y / this.#map.tileHeight)]; }
  /** Objects stand on the grid, unless the Alt key is held. */
  #snap(n, size, e) { return e?.altKey ? Math.round(n) : Math.round(n / (size / 2)) * size / 2; }

  #stamp(x, y) {
    const { w, h, cells } = this.#brush;
    cells.forEach((gid, i) => { if (gid) this.#map.setCell(this.#layer, x + i % w, y + Math.floor(i / w), gid); });
    this.#isChanged = true;
  }
  /** The cells between two that are painted one after the other. */
  #between([x0, y0], [x1, y1], f) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) f(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n));
  }
  #erase(x, y) {
    this.#map.setCell(this.#layer, x, y, 0);
    this.#isChanged = true;
  }

  #down(p, e) {
    const tool = this.#tools.value, map = this.#map, [x, y] = this.#cell(p), isTiles = TILE_TOOLS.includes(tool);
    this.#message = "";
    this.#start = null;
    if (this.#layer?.kind !== (isTiles ? "tiles" : "objects")) return this.#tell();
    const isPainting = ["brush", "fill", "rectangle"].includes(tool);
    if (e.button === 2 && isTiles || tool === "picker") {
      const gid = map.cell(this.#layer, x, y);
      if (!gid) return;
      this.#brush = { w: 1, h: 1, cells: [gid] };
      this.#set = map.setOf(gid) ?? this.#set;
      if (tool === "picker") this.#tools.value = "brush";
      return this.#show();
    }
    if (isPainting && !this.#brush.cells.some(Boolean)) return this.#tell(this.#T.noTileset);
    this.#start = { p, cell: [x, y], last: [x, y], moved: false };
    if (tool === "brush") this.#stamp(x, y);
    else if (tool === "eraser") this.#erase(x, y);
    else if (tool === "fill") {
      map.fill(this.#layer, x, y, this.#brush);
      this.#isChanged = true;
    } else if (tool === "area") this.#area = null;
    else if (tool === "object") {
      const o = this.#object && map.object(this.#object), near = 9 / this.#view.zoom * (e.pointerType === "touch" ? 2 : 1);
      if (o && ["rectangle", "ellipse"].includes(o.shape) && (o.w || o.h) && Math.hypot(p.x - o.x - o.w, p.y - o.y - o.h) < near) this.#start.size = o;
      else {
        // the chosen layer comes first, then what lies on top
        const others = map.layers.filter(l => l.kind === "objects" && l !== this.#layer && map.isVisible(l)).reverse();
        this.#object = null;
        for (const layer of [this.#layer, ...others]) {
          this.#object = this.#objectAt(layer, p, near);
          if (!this.#object) continue;
          this.#layer = layer;
          break;
        }
        if (this.#object) this.#start.object = map.object(this.#object);
        this.#show();
      }
    } else if (tool === "new-polygon") {
      const at = [this.#snap(p.x, map.tileWidth, e), this.#snap(p.y, map.tileHeight, e)], first = this.#polygon[0];
      this.#start = null;
      if (first && this.#polygon.length > 2 && Math.hypot(first[0] - p.x, first[1] - p.y) * this.#view.zoom < 12) return this.#endPolygon();
      if (this.#polygon.at(-1)?.join() !== at.join()) this.#polygon.push(at);
    } else if (tool === "new-point") {
      this.#start = null;
      this.#object = map.addObject(this.#layer, "point", this.#snap(p.x, map.tileWidth, e), this.#snap(p.y, map.tileHeight, e));
      this.#commit();
    }
    this.#view.redraw();
  }

  #objectAt(layer, p, near) {
    for (const o of this.#map.objectsOf(layer).reverse()) {
      const x = p.x - o.x, y = p.y - o.y;
      if (o.points.length) {
        const c = this.#palette.getContext("2d"), path = new Path2D(o.shape === "polygon" ? `M${o.points.map(q => q.join(" ")).join("L")}Z` : `M${o.points.map(q => q.join(" ")).join("L")}`);
        c.save();
        c.resetTransform();
        c.lineWidth = 2 * near;
        const isOn = o.shape === "polygon" && c.isPointInPath(path, x, y) || c.isPointInStroke(path, x, y);
        c.restore();
        if (isOn) return o.element;
      } else if (o.shape === "tile" ? x >= 0 && x <= o.w && y <= 0 && y >= -o.h : o.w || o.h ? x >= 0 && y >= 0 && x <= o.w && y <= o.h : Math.hypot(x, y) < near * 1.5) return o.element;
    }
    return null;
  }

  #move(p, e) {
    const s = this.#start, map = this.#map, tool = this.#tools.value;
    if (!s) return;
    const cell = this.#cell(p);
    if (tool === "brush" || tool === "eraser") {
      if (cell.join() !== s.last.join()) {
        // a brush of several tiles is put next to where it was, not over itself
        if (tool === "eraser") this.#between(s.last, cell, (x, y) => this.#erase(x, y));
        else this.#between(s.last, cell, (x, y) => { if ((x - s.cell[0]) % this.#brush.w === 0 && (y - s.cell[1]) % this.#brush.h === 0) this.#stamp(x, y); });
      }
    } else if (tool === "area") {
      const inside = (n, end) => Math.max(0, Math.min(end - 1, n)), [ax, ay, bx, by] = [inside(s.cell[0], map.width), inside(s.cell[1], map.height), inside(cell[0], map.width), inside(cell[1], map.height)];
      this.#area = { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 };
    } else if (s.object || s.size) {
      if (!s.moved && Math.hypot(p.x - s.p.x, p.y - s.p.y) * this.#view.zoom < 4) return;
      const o = s.object ?? s.size;
      if (s.object) {
        map.setObject(o.element, "x", this.#snap(o.x + p.x - s.p.x, map.tileWidth, e));
        map.setObject(o.element, "y", this.#snap(o.y + p.y - s.p.y, map.tileHeight, e));
      } else {
        map.setObject(o.element, "width", Math.max(1, this.#snap(o.x + o.w + p.x - s.p.x, map.tileWidth, e) - o.x));
        map.setObject(o.element, "height", Math.max(1, this.#snap(o.y + o.h + p.y - s.p.y, map.tileHeight, e) - o.y));
      }
      this.#isChanged = true;
    }
    s.last = cell;
    s.moved = true;
    s.now = p;
    this.#view.redraw();
  }

  /** The rectangle that is being drawn, in pixels. */
  #drawn(p, e) {
    const m = this.#map, { x: x0, y: y0 } = this.#start.p, ax = this.#snap(x0, m.tileWidth, e), ay = this.#snap(y0, m.tileHeight, e), bx = this.#snap(p.x, m.tileWidth, e), by = this.#snap(p.y, m.tileHeight, e);
    return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx), h: Math.abs(ay - by) };
  }

  #up(p, e) {
    const s = this.#start, tool = this.#tools.value, map = this.#map;
    this.#start = null;
    if (!s) return;
    if (tool === "rectangle") {
      const [x1, y1] = this.#cell(p), [x0, y0] = s.cell, { w, h, cells } = this.#brush, left = Math.min(x0, x1), top = Math.min(y0, y1);
      for (let y = top; y <= Math.max(y0, y1); y++) for (let x = left; x <= Math.max(x0, x1); x++) map.setCell(this.#layer, x, y, cells[(y - top) % h * w + (x - left) % w]);
      this.#isChanged = true;
    } else if (tool === "new-rectangle" || tool === "new-ellipse") {
      this.#start = s;
      let box = this.#drawn(p, e);
      this.#start = null;
      // a click makes one of the size of a tile
      if (!box.w || !box.h) box = { x: s.cell[0] * map.tileWidth, y: s.cell[1] * map.tileHeight, w: map.tileWidth, h: map.tileHeight };
      this.#object = map.addObject(this.#layer, tool === "new-ellipse" ? "ellipse" : "rectangle", box.x, box.y, box.w, box.h);
      this.#isChanged = true;
    }
    if (this.#isChanged) {
      this.#isChanged = false;
      this.#commit();
    }
    this.#view.redraw();
  }

  /** Takes back what the finger began. */
  #cancel() {
    this.#start = null;
    if (!this.#isChanged) return;
    this.#isChanged = false;
    this.#busy = this.#busy.then(async () => {
      const layer = this.#map.layers.indexOf(this.#layer);
      await this.#read(this.#history.state);
      this.#layer = this.#map.layers[layer] ?? null;
      this.#object = null;
      this.#show();
    });
  }

  #endPolygon() {
    const points = this.#polygon;
    this.#polygon = [];
    if (points.length > 2 && this.#layer?.kind === "objects") {
      const [x, y] = points[0];
      this.#object = this.#map.addObject(this.#layer, "polygon", x, y, 0, 0, points.map(p => [p[0] - x, p[1] - y]));
      this.#commit();
    }
    this.#view.redraw();
  }

  #flip(isX) {
    const { w, h, cells } = this.#brush, out = cells.map((_, i) => {
      const x = i % w, y = Math.floor(i / w), gid = cells[isX ? y * w + w - 1 - x : (h - 1 - y) * w + x];
      return gid ? (gid ^ (isX ? FLIP_X : FLIP_Y)) >>> 0 : 0;
    });
    this.#brush = { w, h, cells: out };
    this.#view.redraw();
  }

  #copyArea() {
    if (!this.#area) return false;
    const { x, y, w, h } = this.#area;
    copiedTiles = { w, h, cells: Array.from({ length: w * h }, (_, i) => this.#map.cell(this.#layer, x + i % w, y + Math.floor(i / w))), sets: this.#map.sets.map(s => s.first + s.name).join() };
    copiedObject = null;
    return true;
  }
  #delete() {
    if (this.#object) {
      this.#object.remove();
      this.#object = null;
    } else if (this.#area) {
      const { x, y, w, h } = this.#area;
      for (let i = 0; i < w * h; i++) this.#map.setCell(this.#layer, x + i % w, y + Math.floor(i / w), 0);
    } else return;
    this.#commit();
  }
  #pasteCopied() {
    if (copiedObject) {
      if (this.#layer?.kind !== "objects") this.#tools.value = "object";
      if (this.#layer?.kind !== "objects") return;
      this.#object = this.#map.copyObject(this.#layer, copiedObject, this.#map.tileWidth, this.#map.tileHeight);
      copiedObject = this.#object.cloneNode(true);
      this.#commit();
    } else if (copiedTiles && copiedTiles.sets === this.#map.sets.map(s => s.first + s.name).join()) {
      // the copy becomes the brush: a click puts it down
      this.#tools.value = "brush";
      this.#brush = copiedTiles;
      this.#show();
    }
  }

  /** Writes the map into the constructor of a stage. */
  async #use() {
    const T = this.#T, o = this.#options, stages = stagesOf(o.sources()).filter(s => !o.isLocked(s.path));
    if (!stages.length) return this.#tell(T.noStage);
    const name = stages.length === 1 ? stages[0].name : (await askFields(this.element, { title: T.useMap, ok: T.ok, cancel: T.cancel, fields: [{ name: "stage", label: T.useMapStage, type: "select", value: stages[0].name, options: stages.map(s => [s.name, s.name]) }] }))?.stage;
    if (!name) return;
    const changes = showMap(readStage(o.sources(), name), o.codePath, this.#map.layers.filter(l => l.kind === "tiles" && !l.group).map(l => this.#map.nameOf(l)));
    if (!changes) return this.#tell(T.useMapKnown(name));
    o.edit(changes[0].path, changes);
    this.#tell(T.useMapDone(name));
  }

  #copyCode() {
    const names = this.#map.layers.filter(l => l.kind === "tiles" && !l.group).map(l => `\nmap.showLayer(${javaString(this.#map.nameOf(l))}, Layer.BACKGROUND);`);
    copyCode(`TiledMap map = new TiledMap(${javaString(this.#options.codePath)}, this);${names.join("")}`, text => this.#tell(text), this.#T);
  }

  // ---- the chosen object

  #showForm() {
    const T = this.#T, e = this.#object;
    this.#form.hidden = !e;
    if (!e) return this.#form.replaceChildren();
    const o = this.#map.object(e), set = (name, input, isNumber) => () => {
      if (isNumber && !Number.isFinite(input.valueAsNumber)) return;
      this.#map.setObject(e, name, isNumber ? input.valueAsNumber : input.value.trim());
      this.#later();
    };
    const field = (label, name, value, isNumber) => {
      const input = make("input", { type: isNumber ? "number" : "text", value, step: "any", autocomplete: "off", spellcheck: false });
      input.onchange = set(name, input, isNumber);
      return make("label", {}, make("span", {}, label), input);
    };
    const list = this.#map.properties(e), store = () => {
      this.#map.setProperties(e, list.filter(p => p.name));
      this.#later();
    };
    const row = p => make("div", { className: "row" }, ...["name", "value"].map(key => {
      const input = make("input", { type: "text", value: p[key], placeholder: key === "name" ? T.name : T.value, ariaLabel: key === "name" ? T.name : T.value, autocomplete: "off", spellcheck: false });
      input.onchange = () => {
        p[key] = input.value;
        store();
      };
      return input;
    }), button("remove", T.delete, () => {
      list.splice(list.indexOf(p), 1);
      store();
    }));
    const rows = make("div", {}, ...list.map(row)), hasSize = ["rectangle", "ellipse", "tile"].includes(o.shape) && !!(o.w || o.h);
    this.#form.replaceChildren(make("b", {}, T.object), field(T.name, "name", o.name), field(T.type, "type", o.type), make("div", { className: "row" }, field("x", "x", o.x, true), field("y", "y", o.y, true)),
      ...hasSize ? [make("div", { className: "row" }, field(T.width, "width", o.w, true), field(T.height, "height", o.h, true))] : [], make("b", {}, T.properties), rows,
      make("div", { className: "tool-bar" }, button("add", T.addProperty, () => {
        const p = { name: "", type: "string", value: "" };
        list.push(p);
        rows.append(row(p));
        rows.lastChild.querySelector("input").focus();
      }), button("remove", T.removeObject, () => this.#delete())));
  }
  /** The form is drawn again only after the focus has moved to where the user wants it. */
  #later() {
    setTimeout(() => {
      if (this.#isDestroyed) return;
      const root = this.element.getRootNode(), all = () => [...this.#form.querySelectorAll("input, button")], at = all().indexOf(root.activeElement);
      this.#commit();
      all()[at]?.focus();
    });
  }

  // ---- keys

  #key(e) {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase(), isOnButton = ["button", "input"].includes(e.composedPath()[0].localName);
    if (e.ctrlKey || e.metaKey) {
      const copy = () => {
        if (!this.#object) return this.#copyArea();
        copiedObject = this.#object.cloneNode(true);
        return true;
      };
      const action = {
        z: () => e.shiftKey ? this.redo() : this.undo(), y: () => this.redo(), c: copy, x: () => copy() && this.#delete(), v: () => this.#pasteCopied(), "+": () => this.#view.zoomBy(1.5), "=": () => this.#view.zoomBy(1.5), "-": () => this.#view.zoomBy(1 / 1.5), 0: () => this.#view.fit(),
        a: () => {
          if (this.#layer?.kind !== "tiles") return;
          this.#tools.value = "area";
          this.#area = { x: 0, y: 0, w: this.#map.width, h: this.#map.height };
        },
      }[key];
      if (!action) return;
      action();
    } else if (e.altKey) return;
    else if (key === "delete" || key === "backspace") this.#delete();
    else if (key === "enter" && !isOnButton) this.#endPolygon();
    else if (key === "escape") {
      this.#polygon = [];
      this.#area = this.#object = null;
      this.#show();
    } else if (key.startsWith("arrow") && this.#object && !isOnButton) {
      const [dx, dy] = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key], o = this.#map.object(this.#object), n = e.shiftKey ? 10 : 1;
      this.#map.setObject(this.#object, "x", o.x + dx * n);
      this.#map.setObject(this.#object, "y", o.y + dy * n);
      this.#commit();
    } else if (KEYS[key]) this.#tools.value = KEYS[key];
    else return;
    e.preventDefault();
    e.stopPropagation();
    this.#view.redraw();
  }

  // ---- the overview: the whole map, small, when not all of it is in sight

  #showOverview(isFresh) {
    const map = this.#map, canvas = this.#overview, w = map.width * map.tileWidth, h = map.height * map.tileHeight, box = this.#view.canvas.getBoundingClientRect(), [left, top] = this.#view.toWindow(0, 0), zoom = this.#view.zoom;
    const isAll = left >= box.left - 1 && top >= box.top - 1 && left + w * zoom <= box.right + 1 && top + h * zoom <= box.bottom + 1;
    canvas.hidden = isAll || box.width < 340;
    if (isFresh) this.#small = null;
    if (canvas.hidden) return;
    const k = Math.min(150 / w, 110 / h, 1);
    if (!this.#small) {
      this.#small = make("canvas", { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
      const c = this.#small.getContext("2d");
      c.scale(k, k);
      this.#drawLayers(c, 1 / k, [0, 0, map.width, map.height], false);
    }
    if (canvas.width !== this.#small.width || canvas.height !== this.#small.height) Object.assign(canvas, { width: this.#small.width, height: this.#small.height });
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.drawImage(this.#small, 0, 0);
    c.strokeStyle = "#007864";
    c.lineWidth = 2;
    c.strokeRect((box.left - left) / zoom * k, (box.top - top) / zoom * k, box.width / zoom * k, box.height / zoom * k);
  }

  // ---- drawing

  #tile(c, gid, x, y, w, h) {
    const t = this.#map.tileOf(gid);
    if (!t) {
      // a tile whose picture is missing
      c.fillStyle = "rgb(224 49 49 / .35)";
      c.fillRect(x, y - (h ?? this.#map.tileHeight), w ?? this.#map.tileWidth, h ?? this.#map.tileHeight);
      return;
    }
    w ??= t.w;
    h ??= t.h;
    if (!(gid & (FLIP_X | FLIP_Y | TURN))) return void c.drawImage(t.image, t.x, t.y, t.w, t.h, x, y - h, w, h);
    c.save();
    c.translate(x + w / 2, y - h / 2);
    c.scale(gid & FLIP_X ? -1 : 1, gid & FLIP_Y ? -1 : 1);
    if (gid & TURN) c.transform(0, 1, 1, 0, 0, 0);
    c.drawImage(t.image, t.x, t.y, t.w, t.h, -w / 2, -h / 2, w, h);
    c.restore();
  }

  #drawLayers(c, pixel, [x0, y0, x1, y1], hasObjects) {
    const map = this.#map, tw = map.tileWidth, th = map.tileHeight;
    for (const layer of map.layers) {
      if (!map.isVisible(layer)) continue;
      c.save();
      c.globalAlpha = map.opacityOf(layer);
      c.translate(...map.offsetOf(layer));
      if (layer.image) c.drawImage(layer.image, 0, 0);
      if (layer.cells) {
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const gid = layer.cells[y * map.width + x];
            if (gid) this.#tile(c, gid, x * tw, (y + 1) * th);
          }
        }
      }
      if (hasObjects && layer.kind === "objects") for (const o of map.objectsOf(layer)) this.#drawObject(c, o, pixel, layer.element.getAttribute("color")?.replace(/^#?/, "#") ?? "#ffb300", o.element === this.#object);
      c.restore();
    }
  }

  #draw(c, pixel) {
    const map = this.#map;
    if (!map) return;
    const tw = map.tileWidth, th = map.tileHeight, width = map.width * tw, height = map.height * th, tool = this.#tools.value, isTiles = TILE_TOOLS.includes(tool);
    c.fillStyle = map.root.getAttribute("backgroundcolor")?.replace(/^#?/, "#") ?? "rgb(128 138 155 / .25)";
    c.fillRect(0, 0, width, height);
    // only what is in sight
    const [left, top] = this.#view.toWindow(0, 0), box = this.#view.canvas.getBoundingClientRect(), x0 = Math.max(0, Math.floor((box.left - left) * pixel / tw) - 3), y0 = Math.max(0, Math.floor((box.top - top) * pixel / th) - 3), x1 = Math.min(map.width, Math.ceil((box.right - left) * pixel / tw) + 3), y1 = Math.min(map.height, Math.ceil((box.bottom - top) * pixel / th) + 3);
    this.#drawLayers(c, pixel, [x0, y0, x1, y1], true);
    this.#showOverview(false);
    if (this.#hasGrid && Math.min(tw, th) / pixel >= 6) {
      c.strokeStyle = "rgb(90 100 120 / .35)";
      c.lineWidth = pixel;
      c.beginPath();
      for (let x = 0; x <= map.width; x++) {
        c.moveTo(x * tw, 0);
        c.lineTo(x * tw, height);
      }
      for (let y = 0; y <= map.height; y++) {
        c.moveTo(0, y * th);
        c.lineTo(width, y * th);
      }
      c.stroke();
    }
    const s = this.#start, h = this.#hover;
    if (this.#area) drawFrame(c, this.#area.x * tw, this.#area.y * th, this.#area.w * tw, this.#area.h * th, pixel);
    if (s?.now && tool === "rectangle") {
      const [ax, ay] = s.cell, [bx, by] = this.#cell(s.now);
      drawFrame(c, Math.min(ax, bx) * tw, Math.min(ay, by) * th, (Math.abs(ax - bx) + 1) * tw, (Math.abs(ay - by) + 1) * th, pixel);
    } else if (s?.now && (tool === "new-rectangle" || tool === "new-ellipse")) {
      const b = this.#drawn(s.now);
      drawFrame(c, b.x, b.y, b.w, b.h, pixel);
    } else if (h && !s && isTiles && this.#layer?.kind === "tiles") {
      const [x, y] = this.#cell(h), { w, h: rows, cells } = tool === "brush" ? this.#brush : { w: 1, h: 1, cells: [] };
      c.save();
      c.globalAlpha = 0.6;
      cells.forEach((gid, i) => { if (gid && map.isInside(x + i % w, y + Math.floor(i / w))) this.#tile(c, gid, (x + i % w) * tw, (y + Math.floor(i / w) + 1) * th); });
      c.restore();
      drawFrame(c, x * tw, y * th, w * tw, rows * th, pixel);
    }
    if (this.#polygon.length) {
      c.strokeStyle = "#ff7800";
      c.fillStyle = "#ff7800";
      c.lineWidth = 2 * pixel;
      c.beginPath();
      for (const p of this.#polygon) c.lineTo(...p);
      if (h) c.lineTo(h.x, h.y);
      c.stroke();
      for (const [x, y] of this.#polygon) c.fillRect(x - 4 * pixel, y - 4 * pixel, 8 * pixel, 8 * pixel);
    }
  }

  #drawObject(c, o, pixel, colour, isChosen) {
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.rotation * Math.PI / 180);
    if (o.gid) this.#tile(c, o.gid, 0, 0, o.w || undefined, o.h || undefined);
    c.beginPath();
    if (o.shape === "ellipse") c.ellipse(o.w / 2, o.h / 2, o.w / 2, o.h / 2, 0, 0, 7);
    else if (o.points.length) {
      for (const p of o.points) c.lineTo(...p);
      if (o.shape === "polygon") c.closePath();
    } else if (o.gid) c.rect(0, -o.h, o.w, o.h);
    else if (o.w || o.h) c.rect(0, 0, o.w, o.h);
    else c.arc(0, 0, 6 * pixel, 0, 7);
    c.fillStyle = c.strokeStyle = isChosen ? "#0678d6" : colour;
    if (o.shape !== "polyline" && !o.gid) {
      const { globalAlpha } = c;
      c.globalAlpha *= 0.25;
      c.fill();
      c.globalAlpha = globalAlpha;
    }
    c.lineWidth = (isChosen ? 3 : 1.5) * pixel;
    c.stroke();
    if (isChosen && ["rectangle", "ellipse"].includes(o.shape) && (o.w || o.h)) c.fillRect(o.w - 4 * pixel, o.h - 4 * pixel, 8 * pixel, 8 * pixel);
    const label = o.text || o.name || o.type;
    if (label) {
      c.font = `${12 * pixel}px system-ui, sans-serif`;
      c.lineWidth = 3 * pixel;
      c.lineJoin = "round";
      c.strokeStyle = "rgb(0 0 0 / .75)";
      c.fillStyle = "#fff";
      c.strokeText(label, 0, (o.gid ? -o.h : 0) - 4 * pixel);
      c.fillText(label, 0, (o.gid ? -o.h : 0) - 4 * pixel);
    }
    c.restore();
  }

  /** For tests. */
  get view() { return this.#view; }
  hide() { }
  destroy() {
    this.#isDestroyed = true;
    this.#view.destroy();
  }
}

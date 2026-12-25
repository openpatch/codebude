// A Tiled map that can be changed. The XML stays what it was, except for what is edited, and is written the way Tiled does.
import { folderOf, resolvePath } from "./files.js";
import { inside, number, parse, readCells, readTileset } from "./tiled.js";

export const FLAGS = 0xe0000000, FLIP_X = 0x80000000, FLIP_Y = 0x40000000, TURN = 0x20000000;
export const idOf = gid => (gid & 0x0fffffff) >>> 0;

/** How a file is named in another one: from the other's folder. */
export function relativePath(from, to) {
  const a = folderOf(from).split("/").filter(Boolean), b = to.split("/");
  while (a.length && b.length > 1 && a[0] === b[0]) {
    a.shift();
    b.shift();
  }
  return "../".repeat(a.length) + b.join("/");
}

const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
function write(e, depth, out) {
  const space = " ".repeat(depth), children = [...e.children], text = children.length ? "" : e.textContent;
  out.push(`${space}<${e.tagName}${[...e.attributes].map(a => ` ${a.name}="${escape(a.value).replaceAll("\n", "&#10;")}"`).join("")}`);
  if (!children.length && !text.trim()) out.push("/>\n");
  else if (!children.length) out.push(`>${escape(text)}</${e.tagName}>\n`);
  else {
    out.push(">\n");
    for (const c of children) write(c, depth + 1, out);
    out.push(`${space}</${e.tagName}>\n`);
  }
}
const setOrRemove = (e, name, value) => value === "" || value === null ? e.removeAttribute(name) : e.setAttribute(name, value);

export const newMap = ({ width = 20, height = 15, size = 32 } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<map version="1.10" tiledversion="1.10.2" orientation="orthogonal" renderorder="right-down" width="${width}" height="${height}" tilewidth="${size}" tileheight="${size}" infinite="0" nextlayerid="3" nextobjectid="1">
 <layer id="1" name="Ground" width="${width}" height="${height}">
  <data encoding="csv">
${Array(height).fill(Array(width).fill(0).join(",")).join(",\n")}
</data>
 </layer>
 <objectgroup id="2" name="Objects"/>
</map>
`;

export class TiledFile {
  /** `files`: `text(path)` and `image(path)`, as for the preview. */
  static async read(path, text, files) {
    const root = parse(text, "map");
    const kind = root.getAttribute("orientation") ?? "orthogonal";
    if (kind !== "orthogonal") throw new Error(kind);
    if (number(root, "infinite")) throw new Error("infinite");
    const map = new TiledFile();
    Object.assign(map, { root, path, width: number(root, "width"), height: number(root, "height"), tileWidth: number(root, "tilewidth"), tileHeight: number(root, "tileheight"), missing: [], sets: [], layers: [] });
    if (!(map.width > 0 && map.height > 0 && map.tileWidth > 0 && map.tileHeight > 0)) throw new Error("size");
    for (const e of inside(root, "tileset")) await map.#addSet(e, files);
    const walk = async (parent, group) => {
      for (const e of parent.children) {
        const kind = { layer: "tiles", objectgroup: "objects", imagelayer: "image" }[e.localName];
        if (e.localName === "group") await walk(e, `${group}${e.getAttribute("name") ?? ""}/`);
        if (!kind) continue;
        const layer = { element: e, kind, group };
        map.layers.push(layer);
        if (kind === "tiles") {
          const [data] = inside(e, "data"), cells = data ? await readCells(data) : [];
          layer.cells = Uint32Array.from({ length: map.width * map.height }, (_, i) => cells[i] || 0);
        } else if (kind === "image") {
          const [image] = inside(e, "image"), at = image && resolvePath(path, image.getAttribute("source") ?? "");
          layer.image = at ? await files.image(at) : null;
          if (at && !layer.image) map.missing.push(at);
        }
      }
    };
    await walk(root, "");
    return map;
  }

  async #addSet(e, files) {
    const source = e.getAttribute("source");
    let set;
    if (source) {
      const at = resolvePath(this.path, source), other = at && await files.text(at);
      if (!other) return void this.missing.push(at ?? source);
      set = await readTileset(parse(other, "tileset"), at, files);
    } else set = await readTileset(e, this.path, files);
    this.missing.push(...set.missing);
    const first = number(e, "firstgid", 1);
    // of a picture that is missing, the numbers are still taken
    this.sets.push({ ...set, first, name: set.name ?? source ?? "", element: e, count: Math.max(number(e, "tilecount"), ...[...set.tiles.keys()].map(i => i + 1), 0) });
  }

  tileOf(gid) {
    const id = idOf(gid);
    return id ? this.setOf(gid)?.tiles.get(id - this.setOf(gid).first) : undefined;
  }
  setOf(gid) {
    const id = idOf(gid);
    return this.sets.reduce((best, s) => id >= s.first && (!best || s.first > best.first) ? s : best, null);
  }

  // ---- layers

  nameOf(layer) { return layer.element.getAttribute("name") ?? ""; }
  isVisible(layer) {
    for (let e = layer.element; e !== this.root; e = e.parentNode) if (e.getAttribute("visible") === "0") return false;
    return true;
  }
  /** Where a layer is moved to, with its groups. */
  offsetOf(layer) {
    let x = 0, y = 0;
    for (let e = layer.element; e !== this.root; e = e.parentNode) {
      x += number(e, "offsetx");
      y += number(e, "offsety");
    }
    return [x, y];
  }
  opacityOf(layer) {
    let all = 1;
    for (let e = layer.element; e !== this.root; e = e.parentNode) all *= number(e, "opacity", 1);
    return all;
  }

  #nextId(name, elements) {
    const id = Math.max(number(this.root, name, 1), ...elements.map(e => number(e, "id") + 1));
    this.root.setAttribute(name, id + 1);
    return id;
  }
  #new(name, attributes = {}) {
    const e = this.root.ownerDocument.createElementNS(this.root.namespaceURI, name);
    for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, value);
    return e;
  }

  addLayer(kind, name) {
    const id = this.#nextId("nextlayerid", [...this.root.querySelectorAll("layer, objectgroup, group, imagelayer")]);
    const layer = { kind, group: "", element: this.#new(kind === "tiles" ? "layer" : "objectgroup", { id, name, ...kind === "tiles" ? { width: this.width, height: this.height } : {} }) };
    if (kind === "tiles") layer.cells = new Uint32Array(this.width * this.height);
    this.root.append(layer.element);
    this.layers.push(layer);
    return layer;
  }
  removeLayer(layer) {
    layer.element.remove();
    this.layers.splice(this.layers.indexOf(layer), 1);
  }
  /** Changes places with the next (1) or the previous (-1) layer of the same group. */
  moveLayer(layer, by) {
    const e = layer.element, isLayer = o => ["layer", "objectgroup", "imagelayer", "group"].includes(o.localName);
    let other = by > 0 ? e.nextElementSibling : e.previousElementSibling;
    while (other && !isLayer(other)) other = by > 0 ? other.nextElementSibling : other.previousElementSibling;
    if (!other) return false;
    by > 0 ? other.after(e) : other.before(e);
    const order = [...this.root.querySelectorAll("layer, objectgroup, imagelayer")];
    this.layers.sort((a, b) => order.indexOf(a.element) - order.indexOf(b.element));
    return true;
  }

  // ---- tiles

  isInside(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
  cell(layer, x, y) { return this.isInside(x, y) ? layer.cells[y * this.width + x] : 0; }
  setCell(layer, x, y, gid) { if (this.isInside(x, y)) layer.cells[y * this.width + x] = gid; }

  /** Fills the area of equal tiles around a cell with a pattern { w, h, cells }. */
  fill(layer, x, y, pattern) {
    if (!this.isInside(x, y)) return;
    const old = this.cell(layer, x, y), done = new Set(), todo = [[x, y]];
    while (todo.length) {
      const [cx, cy] = todo.pop(), i = cy * this.width + cx;
      if (!this.isInside(cx, cy) || done.has(i) || layer.cells[i] !== old) continue;
      done.add(i);
      todo.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    const from = (n, start, size) => ((n - start) % size + size) % size;
    for (const i of done) layer.cells[i] = pattern.cells[from(Math.floor(i / this.width), y, pattern.h) * pattern.w + from(i % this.width, x, pattern.w)];
  }

  /** `dx`, `dy`: how many columns and rows come before what there is. */
  resize(width, height, dx = 0, dy = 0) {
    if (dx || dy) for (const e of this.root.querySelectorAll("object")) {
      e.setAttribute("x", number(e, "x") + dx * this.tileWidth);
      e.setAttribute("y", number(e, "y") + dy * this.tileHeight);
    }
    for (const layer of this.layers) {
      if (layer.kind !== "tiles") continue;
      const old = layer.cells, before = this.width;
      layer.cells = Uint32Array.from({ length: width * height }, (_, i) => {
        const x = i % width - dx, y = Math.floor(i / width) - dy;
        return x >= 0 && y >= 0 && x < before && y < this.height ? old[y * before + x] : 0;
      });
    }
    this.width = width;
    this.height = height;
  }

  /** `picture`: the path of an image of the project. */
  async addTileset(picture, image, w, h, files) {
    const first = Math.max(1, ...this.sets.map(s => s.first + s.count)), columns = Math.floor(image.width / w), count = columns * Math.floor(image.height / h);
    const e = this.#new("tileset", { firstgid: first, name: picture.slice(picture.lastIndexOf("/") + 1).replace(/\.[^.]+$/, ""), tilewidth: w, tileheight: h, tilecount: count, columns });
    e.append(this.#new("image", { source: relativePath(this.path, picture), width: image.width, height: image.height }));
    const last = inside(this.root, "tileset").at(-1), layer = [...this.root.children].find(c => ["layer", "objectgroup", "imagelayer", "group"].includes(c.localName));
    if (last) last.after(e);
    else this.root.insertBefore(e, layer ?? null);
    await this.#addSet(e, files);
    return this.sets.at(-1);
  }

  // ---- objects

  objectsOf(layer) { return inside(layer.element, "object").map(e => this.object(e)); }
  object(e) {
    const shape = ["ellipse", "point", "polygon", "polyline", "text"].find(s => inside(e, s).length) ?? (e.hasAttribute("gid") ? "tile" : "rectangle"), [form] = inside(e, shape);
    return {
      element: e, shape, id: number(e, "id"), name: e.getAttribute("name") ?? "", type: e.getAttribute("type") ?? e.getAttribute("class") ?? "", x: number(e, "x"), y: number(e, "y"), w: number(e, "width"), h: number(e, "height"),
      rotation: number(e, "rotation"), gid: number(e, "gid"), text: form?.textContent ?? "", points: (form?.getAttribute("points") ?? "").split(/\s+/).filter(Boolean).map(p => p.split(",").map(Number)),
    };
  }
  addObject(layer, shape, x, y, w = 0, h = 0, points = null) {
    const id = this.#nextId("nextobjectid", [...this.root.querySelectorAll("object")]), e = this.#new("object", { id, x, y, ...w || h ? { width: w, height: h } : {} });
    if (shape !== "rectangle") e.append(this.#new(shape, points ? { points: points.map(p => p.join(",")).join(" ") } : {}));
    layer.element.append(e);
    return e;
  }
  copyObject(layer, element, dx, dy) {
    const e = this.root.ownerDocument.importNode(element, true);
    e.setAttribute("id", this.#nextId("nextobjectid", [...this.root.querySelectorAll("object")]));
    e.setAttribute("x", number(e, "x") + dx);
    e.setAttribute("y", number(e, "y") + dy);
    layer.element.append(e);
    return e;
  }
  /** name, type, x, y, width, height */
  setObject(e, name, value) {
    if (name === "type" && !e.hasAttribute("type") && e.hasAttribute("class")) name = "class";
    if (["x", "y", "width", "height"].includes(name)) {
      value = Math.round(value * 1000) / 1000;
      if (value === 0 && (name === "width" || name === "height")) value = "";
    }
    setOrRemove(e, name, String(value));
  }
  properties(e) {
    const [box] = inside(e, "properties");
    return box ? inside(box, "property").map(p => ({ name: p.getAttribute("name") ?? "", type: p.getAttribute("type") ?? "string", value: p.getAttribute("value") ?? p.textContent })) : [];
  }
  setProperties(e, list) {
    const [old] = inside(e, "properties");
    old?.remove();
    if (!list.length) return;
    const box = this.#new("properties");
    for (const p of list) box.append(this.#new("property", { name: p.name, ...p.type === "string" ? {} : { type: p.type }, value: p.value }));
    e.prepend(box);
  }

  toString() {
    this.root.setAttribute("width", this.width);
    this.root.setAttribute("height", this.height);
    for (const { kind, element, cells } of this.layers) {
      if (kind !== "tiles") continue;
      element.setAttribute("width", this.width);
      element.setAttribute("height", this.height);
      let [data] = inside(element, "data");
      if (!data) element.append(data = this.#new("data"));
      data.setAttribute("encoding", "csv");
      data.removeAttribute("compression");
      const rows = [];
      for (let y = 0; y < this.height; y++) rows.push(cells.subarray(y * this.width, (y + 1) * this.width).join(","));
      data.textContent = `\n${rows.join(",\n")}\n`;
    }
    const out = ['<?xml version="1.0" encoding="UTF-8"?>\n'];
    write(this.root, 0, out);
    return out.join("");
  }
}

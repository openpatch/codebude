// Draws maps (.tmx) and tilesets (.tsx) of the editor Tiled.
import { resolvePath } from "./files.js";

const LARGEST = 4096;
export const number = (e, name, otherwise = 0) => e.hasAttribute(name) ? Number(e.getAttribute(name)) : otherwise;
export const inside = (e, name) => [...e.children].filter(c => c.localName === name);

export function parse(text, root) {
  const found = new DOMParser().parseFromString(text, "text/xml").documentElement;
  if (found.localName !== root) throw new Error("not a Tiled file");
  return found;
}

/** `files.text(path)` and `files.image(path)` read other files of the project; null if there is no such file. */
export async function readTileset(e, path, files) {
  const missing = [], picture = async (image) => {
    const at = resolvePath(path, image.getAttribute("source") ?? ""), found = at && await files.image(at);
    if (!found) missing.push(at ?? image.getAttribute("source"));
    return found;
  };
  const w = number(e, "tilewidth"), h = number(e, "tileheight"), margin = number(e, "margin"), spacing = number(e, "spacing"), [sheet] = inside(e, "image"), tiles = new Map();
  let columns = number(e, "columns");
  if (sheet) {
    const image = await picture(sheet);
    if (image) {
      columns ||= Math.floor((image.width - 2 * margin + spacing) / (w + spacing));
      const count = number(e, "tilecount") || columns * Math.floor((image.height - 2 * margin + spacing) / (h + spacing));
      for (let i = 0; i < count; i++) tiles.set(i, { image, x: margin + i % columns * (w + spacing), y: margin + Math.floor(i / columns) * (h + spacing), w, h });
    }
  } else {
    for (const t of inside(e, "tile")) {
      const [own] = inside(t, "image"), image = own && await picture(own);
      if (image) tiles.set(number(t, "id"), { image, x: number(t, "x"), y: number(t, "y"), w: number(t, "width", image.width), h: number(t, "height", image.height) });
    }
  }
  return { name: e.getAttribute("name"), w, h, columns, tiles, missing };
}

export async function readCells(data) {
  const encoding = data.getAttribute("encoding"), compression = data.getAttribute("compression");
  if (!encoding) return inside(data, "tile").map(t => number(t, "gid"));
  if (encoding === "csv") return data.textContent.split(",").map(Number);
  let bytes = Uint8Array.from(atob(data.textContent.trim()), c => c.charCodeAt(0));
  if (compression === "zlib" || compression === "gzip") {
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(compression === "zlib" ? "deflate" : "gzip"))).arrayBuffer());
  } else if (compression) throw new Error(`compression ${compression}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return Array.from({ length: bytes.length >> 2 }, (_, i) => view.getUint32(4 * i, true));
}

/** A map: `draw(canvas)`, `layers` with `visible` to switch, `objects`, and the files that were `missing`. */
export async function readMap(path, text, files) {
  const root = parse(text, "map"), orientation = root.getAttribute("orientation") ?? "orthogonal";
  if (orientation !== "orthogonal" && orientation !== "isometric") throw new Error(orientation);
  const w = number(root, "width"), h = number(root, "height"), tw = number(root, "tilewidth"), th = number(root, "tileheight"), iso = orientation === "isometric";
  const missing = [], sets = [];
  for (const e of inside(root, "tileset")) {
    const first = number(e, "firstgid"), source = e.getAttribute("source");
    let set;
    if (source) {
      const at = resolvePath(path, source), other = at && await files.text(at);
      if (other === null) {
        missing.push(at ?? source);
        continue;
      }
      set = await readTileset(parse(other, "tileset"), at, files);
    } else set = await readTileset(e, path, files);
    missing.push(...set.missing);
    sets.unshift({ ...set, first });
  }
  const tileOf = gid => {
    const id = (gid & 0x0fffffff) >>> 0, set = sets.find(s => id >= s.first);
    return id ? set?.tiles.get(id - set.first) : undefined;
  };

  const layers = [], objects = [];
  let left = 0, top = 0, right = w, bottom = h;
  const walk = async (parent, above) => {
    for (const e of parent.children) {
      const kind = { layer: "tiles", objectgroup: "objects", imagelayer: "image", group: "group" }[e.localName];
      if (!kind) continue;
      const own = { opacity: above.opacity * number(e, "opacity", 1), dx: above.dx + number(e, "offsetx"), dy: above.dy + number(e, "offsety"), visible: above.visible && number(e, "visible", 1) === 1 };
      if (kind === "group") {
        await walk(e, own);
        continue;
      }
      const layer = { ...own, kind, name: e.getAttribute("name") ?? "", colour: e.getAttribute("color") ?? "#a0a0a4", parts: [], objects: [] };
      layers.push(layer);
      const [data] = inside(e, "data");
      if (kind === "tiles" && data) {
        const chunks = inside(data, "chunk");
        if (!chunks.length) layer.parts.push({ x: 0, y: 0, w: number(e, "width", w), cells: await readCells(data) });
        for (const c of chunks) {
          for (const name of ["encoding", "compression"]) if (data.hasAttribute(name)) c.setAttribute(name, data.getAttribute(name));
          const part = { x: number(c, "x"), y: number(c, "y"), w: number(c, "width"), cells: await readCells(c) };
          layer.parts.push(part);
          left = Math.min(left, part.x);
          top = Math.min(top, part.y);
          right = Math.max(right, part.x + part.w);
          bottom = Math.max(bottom, part.y + number(c, "height"));
        }
      } else if (kind === "image") {
        const [image] = inside(e, "image"), at = image && resolvePath(path, image.getAttribute("source") ?? "");
        layer.image = at ? await files.image(at) : null;
        if (at && !layer.image) missing.push(at);
      } else {
        for (const o of inside(e, "object")) {
          const shape = ["ellipse", "point", "polygon", "polyline", "text"].find(s => inside(o, s).length) ?? "rectangle", [form] = inside(o, shape);
          const object = {
            layer: layer.name, id: number(o, "id"), name: o.getAttribute("name") ?? "", type: o.getAttribute("type") ?? o.getAttribute("class") ?? "", shape, text: form?.textContent ?? "",
            x: number(o, "x"), y: number(o, "y"), w: number(o, "width"), h: number(o, "height"), rotation: number(o, "rotation"), gid: number(o, "gid"),
            points: (form?.getAttribute("points") ?? "").split(/\s+/).filter(Boolean).map(p => p.split(",").map(Number)),
          };
          layer.objects.push(object);
          objects.push(object);
        }
      }
    }
  };
  await walk(root, { opacity: 1, dx: 0, dy: 0, visible: true });

  const columns = right - left, rows = bottom - top;
  const width = Math.max(1, iso ? (columns + rows) * tw / 2 : columns * tw), height = Math.max(1, iso ? (columns + rows) * th / 2 : rows * th);
  /** Bottom left corner of a cell's box. */
  const cell = (x, y) => iso ? [(x - y) * tw / 2 + (rows - 1) * tw / 2, (x + y) * th / 2 + th] : [x * tw, (y + 1) * th];

  function tile(c, gid, x, y, sw, sh) {
    const t = tileOf(gid);
    if (!t) return;
    const w2 = sw ?? t.w, h2 = sh ?? t.h, across = (gid & 0x20000000) !== 0;
    c.save();
    c.translate(x + w2 / 2, y - h2 / 2);
    c.scale(gid & 0x80000000 ? -1 : 1, gid & 0x40000000 ? -1 : 1);
    if (across) c.transform(0, 1, 1, 0, 0, 0); // mirrored at the diagonal
    c.drawImage(t.image, t.x, t.y, t.w, t.h, -w2 / 2, -h2 / 2, w2, h2);
    c.restore();
  }

  function outline(c, o, colour) {
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.rotation * Math.PI / 180);
    c.strokeStyle = colour;
    c.fillStyle = colour;
    c.lineWidth = Math.max(1, Math.min(tw, th) / 16);
    c.beginPath();
    if (o.shape === "ellipse") c.ellipse(o.w / 2, o.h / 2, o.w / 2, o.h / 2, 0, 0, 7);
    else if (o.shape === "point" || o.shape === "rectangle" && !o.w && !o.h) c.arc(0, 0, Math.max(3, th / 6), 0, 7);
    else if (o.points.length) {
      o.points.forEach(([x, y]) => c.lineTo(x, y));
      if (o.shape === "polygon") c.closePath();
    } else if (!o.gid) c.rect(0, 0, o.w, o.h);
    c.stroke();
    if (o.shape !== "polyline") {
      c.globalAlpha *= 0.2;
      c.fill();
      c.globalAlpha *= 5;
    }
    const label = o.shape === "text" ? o.text : o.name || o.type;
    if (label) {
      c.font = `${Math.max(9, Math.min(16, th / 2.5))}px system-ui, sans-serif`;
      c.lineWidth = 3;
      c.strokeStyle = "rgb(0 0 0 / .75)";
      c.fillStyle = "#fff";
      const at = o.shape === "text" ? [0, 14] : [0, o.gid ? -o.h - 3 : -4];
      c.strokeText(label, ...at);
      c.fillText(label, ...at);
    }
    c.restore();
  }

  return {
    columns: w, rows: h, tileWidth: tw, tileHeight: th, layers, objects, missing: [...new Set(missing)],
    draw(canvas) {
      const scale = Math.min(1, LARGEST / width, LARGEST / height), c = canvas.getContext("2d");
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      c.scale(scale, scale);
      c.imageSmoothingEnabled = scale < 1;
      const background = root.getAttribute("backgroundcolor");
      if (/^#[\da-f]{6}$/i.test(background ?? "")) {
        c.fillStyle = background;
        c.fillRect(0, 0, width, height);
      }
      for (const l of layers) {
        if (!l.visible) continue;
        c.save();
        c.globalAlpha = l.opacity;
        c.translate(l.dx - (iso ? 0 : left * tw), l.dy - (iso ? 0 : top * th));
        if (l.image) c.drawImage(l.image, 0, 0);
        for (const p of l.parts) {
          p.cells.forEach((gid, i) => {
            const x = p.x + i % p.w, y = p.y + Math.floor(i / p.w);
            if (gid) tile(c, gid, ...(iso ? cell(x - left, y - top) : cell(x, y)));
          });
        }
        for (const o of l.objects) {
          if (iso) {
            // objects on isometric maps are placed in units of the tile height
            const x = o.x / th - left, y = o.y / th - top;
            const place = { ...o, x: (x - y) * tw / 2 + rows * tw / 2, y: (x + y) * th / 2 };
            if (o.gid) tile(c, o.gid, place.x - o.w / 2, place.y, o.w, o.h);
            outline(c, { ...place, shape: o.gid ? o.shape : "point", points: [], w: o.gid ? o.w : 0, h: o.gid ? o.h : 0 }, l.colour);
          } else {
            if (o.gid) tile(c, o.gid, o.x, o.y, o.w || undefined, o.h || undefined);
            outline(c, o, l.colour);
          }
        }
        c.restore();
      }
    },
  };
}

/** A tileset: all its tiles with their numbers. */
export async function readTiles(path, text, files) {
  const set = await readTileset(parse(text, "tileset"), path, files), ids = [...set.tiles.keys()], columns = set.columns || Math.min(8, ids.length) || 1;
  const w = Math.max(1, set.w, ...[...set.tiles.values()].map(t => t.w)), h = Math.max(1, set.h, ...[...set.tiles.values()].map(t => t.h)), scale = Math.max(1, Math.ceil(36 / w));
  return {
    name: set.name, tileWidth: set.w, tileHeight: set.h, count: ids.length, missing: set.missing,
    draw(canvas) {
      const c = canvas.getContext("2d"), cw = w * scale + 1, ch = h * scale + 1;
      canvas.width = columns * cw;
      canvas.height = Math.min(LARGEST * 2, Math.ceil(ids.length / columns) * ch);
      c.imageSmoothingEnabled = false;
      c.font = "10px system-ui, sans-serif";
      ids.forEach((id, i) => {
        const t = set.tiles.get(id), x = i % columns * cw, y = Math.floor(i / columns) * ch;
        c.drawImage(t.image, t.x, t.y, t.w, t.h, x, y, t.w * scale, t.h * scale);
        c.strokeStyle = "rgb(0 0 0 / .7)";
        c.fillStyle = "#fff";
        c.lineWidth = 2.5;
        c.strokeText(id, x + 2, y + 10);
        c.fillText(id, x + 2, y + 10);
      });
    },
  };
}

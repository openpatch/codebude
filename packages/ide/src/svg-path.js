// The outlines of SVG: reads the `d` of a path into points with handles, and writes them again.
// A path is a list of { closed, nodes: [{ x, y, in, out }] }; `in` and `out` are the handles [x, y] of the curves there, or null for a straight line.

const COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** [[command, ...numbers]], each with all its numbers. What cannot be read ends the path, as in browsers. */
function commandsOf(d) {
  const found = [], number = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y, flag = /[\s,]*([01])/y, letter = /[\s,]*([a-zA-Z])/y;
  let at = 0, command = null;
  for (;;) {
    letter.lastIndex = at;
    const next = letter.exec(d);
    if (next) {
      command = next[1];
      at = letter.lastIndex;
    } else if (!command || /z/i.test(command)) return found;
    const kind = command.toUpperCase(), count = COUNT[kind], values = [];
    if (count === undefined || !found.length && kind !== "M") return found;
    while (values.length < count) {
      const one = kind === "A" && (values.length === 3 || values.length === 4) ? flag : number;
      one.lastIndex = at;
      const m = one.exec(d);
      if (!m) return found;
      values.push(Number(m[1]));
      at = one.lastIndex;
    }
    found.push([command, ...values]);
    // more numbers after a move are lines
    if (kind === "M") command = command === "M" ? "L" : "l";
  }
}

/** An arc as curves: [[x1, y1, x2, y2, x, y]]. After the notes on implementing arcs in the standard. */
function arc(x0, y0, rx, ry, degrees, isLarge, isSweep, x, y) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry) return [[x0, y0, x, y, x, y]];
  if (x0 === x && y0 === y) return [];
  const turn = degrees * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), dx = (x0 - x) / 2, dy = (y0 - y) / 2, px = cos * dx + sin * dy, py = cos * dy - sin * dx;
  const large = Math.sqrt(px * px / (rx * rx) + py * py / (ry * ry));
  if (large > 1) [rx, ry] = [rx * large, ry * large];
  const under = rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px, k = (isLarge === isSweep ? -1 : 1) * Math.sqrt(Math.max(0, under) / (rx * rx * py * py + ry * ry * px * px));
  const cx = k * rx * py / ry, cy = -k * ry * px / rx, mx = cos * cx - sin * cy + (x0 + x) / 2, my = sin * cx + cos * cy + (y0 + y) / 2;
  const from = Math.atan2((py - cy) / ry, (px - cx) / rx);
  let sweep = Math.atan2((-py - cy) / ry, (-px - cx) / rx) - from;
  if (isSweep && sweep < 0) sweep += 2 * Math.PI;
  if (!isSweep && sweep > 0) sweep -= 2 * Math.PI;
  const parts = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-6)), step = sweep / parts, h = 4 / 3 * Math.tan(step / 4), at = (u, v) => [mx + cos * rx * u - sin * ry * v, my + sin * rx * u + cos * ry * v];
  return Array.from({ length: parts }, (_, i) => {
    const a = from + i * step, b = a + step;
    return [...at(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)), ...at(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)), ...i === parts - 1 ? [x, y] : at(Math.cos(b), Math.sin(b))];
  });
}

export function readPath(d) {
  const paths = [];
  let path = null, x = 0, y = 0, sx = 0, sy = 0, cubic = null, quadratic = null;
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const curve = (x1, y1, x2, y2, tx, ty) => {
    const last = path.nodes.at(-1);
    last.out = near(x1, last.x) && near(y1, last.y) ? null : [x1, y1];
    path.nodes.push({ x: tx, y: ty, in: near(x2, tx) && near(y2, ty) ? null : [x2, y2], out: null });
    [x, y] = [tx, ty];
  };
  const begin = () => paths.push(path = { closed: false, nodes: [{ x, y, in: null, out: null }] });
  for (const [command, ...v] of commandsOf(d ?? "")) {
    const kind = command.toUpperCase(), ox = command === kind ? 0 : x, oy = command === kind ? 0 : y, wasCubic = cubic, wasQuadratic = quadratic;
    cubic = quadratic = null;
    if (kind === "M") {
      [x, y] = [sx, sy] = [v[0] + ox, v[1] + oy];
      begin();
      continue;
    }
    if (kind === "Z") {
      path.closed = true;
      const first = path.nodes[0], last = path.nodes.at(-1);
      // back at the beginning: that is the same point
      if (path.nodes.length > 1 && near(first.x, last.x) && near(first.y, last.y)) {
        first.in = last.in;
        path.nodes.pop();
      }
      [x, y] = [sx, sy];
      continue;
    }
    if (path.closed) begin();
    if (kind === "L") curve(x, y, v[0] + ox, v[1] + oy, v[0] + ox, v[1] + oy);
    else if (kind === "H") curve(x, y, v[0] + ox, y, v[0] + ox, y);
    else if (kind === "V") curve(x, y, x, v[0] + oy, x, v[0] + oy);
    else if (kind === "C" || kind === "S") {
      const [x1, y1] = kind === "C" ? [v[0] + ox, v[1] + oy] : wasCubic ? [2 * x - wasCubic[0], 2 * y - wasCubic[1]] : [x, y], [x2, y2, tx, ty] = v.slice(-4).map((n, i) => n + (i % 2 ? oy : ox));
      curve(x1, y1, x2, y2, tx, ty);
      cubic = [x2, y2];
    } else if (kind === "Q" || kind === "T") {
      const [qx, qy] = quadratic = kind === "Q" ? [v[0] + ox, v[1] + oy] : wasQuadratic ? [2 * x - wasQuadratic[0], 2 * y - wasQuadratic[1]] : [x, y], tx = v.at(-2) + ox, ty = v.at(-1) + oy;
      curve(x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, tx + (qx - tx) * 2 / 3, ty + (qy - ty) * 2 / 3, tx, ty);
    } else for (const c of arc(x, y, v[0], v[1], v[2], v[3], v[4], v[5] + ox, v[6] + oy)) curve(...c);
  }
  return paths;
}

const short = n => String(Number(n.toFixed(3)));
export function writePath(paths) {
  const at = (...n) => n.map(short).join(" ");
  return paths.filter(p => p.nodes.length).map(({ nodes, closed }) => {
    let d = `M${at(nodes[0].x, nodes[0].y)}`;
    const to = (a, b) => { d += a.out || b.in ? `C${at(...a.out ?? [a.x, a.y], ...b.in ?? [b.x, b.y], b.x, b.y)}` : `L${at(b.x, b.y)}`; };
    for (let i = 1; i < nodes.length; i++) to(nodes[i - 1], nodes[i]);
    if (closed) {
      // a straight way back needs no line of its own
      if (nodes.at(-1).out || nodes[0].in) to(nodes.at(-1), nodes[0]);
      d += "Z";
    }
    return d;
  }).join("");
}

/** The outline of a shape: { name of an element, numbers of its attributes }. Null if it has none. */
export function pathOfShape(name, n, points = "") {
  if (name === "rect") {
    const { x = 0, y = 0, width: w = 0, height: h = 0 } = n, rx = Math.min(n.rx ?? n.ry ?? 0, w / 2), ry = Math.min(n.ry ?? n.rx ?? 0, h / 2);
    if (!rx || !ry) return readPath(`M${x} ${y}h${w}v${h}h${-w}z`);
    return readPath(`M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}z`);
  }
  if (name === "circle" || name === "ellipse") {
    const { cx = 0, cy = 0 } = n, rx = n.rx ?? n.r ?? n.ry ?? 0, ry = n.ry ?? n.r ?? rx;
    return readPath(`M${cx} ${cy - ry}a${rx} ${ry} 0 0 1 ${rx} ${ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}a${rx} ${ry} 0 0 1 ${rx} ${-ry}z`);
  }
  if (name === "line") return readPath(`M${n.x1 ?? 0} ${n.y1 ?? 0}L${n.x2 ?? 0} ${n.y2 ?? 0}`);
  if (name === "polygon" || name === "polyline") return readPath(`M${points}${name === "polygon" ? "z" : ""}`);
  return null;
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The pieces of a path between its points: [{ from, to, index of `to`, curve: [4 points] }]. */
export const piecesOf = ({ nodes, closed }) => nodes.slice(closed ? 0 : 1).map((_, i) => {
  const from = nodes[i], at = (i + 1) % nodes.length, to = nodes[at];
  return { from, to, index: i + 1, curve: [[from.x, from.y], from.out ?? [from.x, from.y], to.in ?? [to.x, to.y], [to.x, to.y]] };
});
/** The place on a curve that is closest to a point: { t, distance }. */
export function closest([a, b, c, d], x, y) {
  let best = { t: 0, distance: Infinity };
  const at = t => mix(mix(mix(a, b, t), mix(b, c, t), t), mix(mix(b, c, t), mix(c, d, t), t), t), look = t => {
    const [px, py] = at(t), distance = Math.hypot(px - x, py - y);
    if (distance < best.distance) best = { t, distance };
  };
  for (let i = 0; i <= 24; i++) look(i / 24);
  for (let step = 1 / 48; step > 1e-4; step /= 2) for (const t of [best.t - step, best.t + step]) if (t > 0 && t < 1) look(t);
  return best;
}
/** Puts a point into a piece of a path without changing its look. Returns its index. */
export function split(path, { from, to, index, curve: [a, b, c, d] }, t) {
  const isStraight = !from.out && !to.in, ab = mix(a, b, t), bc = mix(b, c, t), cd = mix(c, d, t), abc = mix(ab, bc, t), bcd = mix(bc, cd, t), [x, y] = isStraight ? mix(a, d, t) : mix(abc, bcd, t);
  if (!isStraight) {
    from.out = ab;
    to.in = cd;
  }
  path.nodes.splice(index, 0, { x, y, in: isStraight ? null : abc, out: isStraight ? null : bcd });
  return index;
}

/** Fewer points, none further than `tolerance` from the old line (Ramer, Douglas and Peucker). */
function simplified(points, tolerance) {
  const keep = new Set([0, points.length - 1]), todo = [[0, points.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop(), [ax, ay] = points[i], [bx, by] = points[j], length = Math.hypot(bx - ax, by - ay);
    let far = tolerance, at = -1;
    for (let k = i + 1; k < j; k++) {
      const [x, y] = points[k], off = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (off > far) [far, at] = [off, k];
    }
    if (at > 0) {
      keep.add(at);
      todo.push([i, at], [at, j]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}
/** A line drawn by hand as a smooth path; one that ends where it began is closed. */
export function smoothPath(points, tolerance, closing = 0) {
  const isClosed = points.length > 8 && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < closing, few = simplified(isClosed ? [...points.slice(0, -1), points[0]] : points, tolerance);
  if (isClosed) few.pop();
  const n = few.length, nodes = few.map(([x, y], i) => {
    const before = few[i - 1] ?? (isClosed ? few[n - 1] : null), after = few[i + 1] ?? (isClosed ? few[0] : null), node = { x, y, in: null, out: null };
    if (!before || !after) return node;
    const dx = after[0] - before[0], dy = after[1] - before[1], length = Math.hypot(dx, dy) || 1, a = Math.hypot(x - before[0], y - before[1]) / 3, b = Math.hypot(after[0] - x, after[1] - y) / 3;
    // a sharp corner stays one
    if (((x - before[0]) * (after[0] - x) + (y - before[1]) * (after[1] - y)) < -0.2 * a * b * 9) return node;
    node.in = [x - dx / length * a, y - dy / length * a];
    node.out = [x + dx / length * b, y + dy / length * b];
    return node;
  });
  return { closed: isClosed, nodes };
}

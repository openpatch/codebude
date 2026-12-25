// Where the boxes of a diagram go, and how its lines run around them.
// The arrangement follows the diagrams of the Scratch for Java IDE.

const GAP_X = 48, GAP_Y = 84, GAP_WRAP = 44, EDGE = 20;

/**
 * The row of each box: a subclass is below its superclass, and what has no superclass here is below
 * the boxes that refer to it. A circle of references is cut where a walk comes back round.
 * `links`: [{ from, to, inherits }]
 */
export function layers(ids, links) {
  const below = new Map(ids.map(id => [id, new Set()])), hasParent = new Set();
  for (const { from, to, inherits } of links) {
    if (!inherits || from === to || !below.has(from) || !below.has(to)) continue;
    below.get(to).add(from);
    hasParent.add(from);
  }
  for (const { from, to, inherits } of links) {
    if (!inherits && from !== to && below.has(from) && below.has(to) && !hasParent.has(to)) below.get(from).add(to);
  }
  const done = new Set(), open = new Set();
  const cut = id => {
    if (done.has(id)) return;
    open.add(id);
    for (const next of [...below.get(id)]) {
      if (open.has(next)) below.get(id).delete(next);
      else cut(next);
    }
    open.delete(id);
    done.add(id);
  };
  // start with those nobody refers to, then with those that refer to most
  const incoming = new Map(ids.map(id => [id, 0]));
  for (const targets of below.values()) for (const t of targets) incoming.set(t, incoming.get(t) + 1);
  for (const id of ids.toSorted((a, b) => (incoming.get(a) > 0) - (incoming.get(b) > 0) || below.get(b).size - below.get(a).size)) cut(id);

  const count = new Map(ids.map(id => [id, 0])), layer = new Map(count);
  for (const targets of below.values()) for (const t of targets) count.set(t, count.get(t) + 1);
  const ready = ids.filter(id => count.get(id) === 0);
  while (ready.length) {
    const id = ready.shift();
    for (const t of below.get(id)) {
      layer.set(t, Math.max(layer.get(t), layer.get(id) + 1));
      count.set(t, count.get(t) - 1);
      if (count.get(t) === 0) ready.push(t);
    }
  }
  return layer;
}

/**
 * Sets x and y of the boxes ({ id, w, h }). `wrap`: the width at which a row goes on below, 0 for never.
 * `pinned`: Map of id to { x, y } for boxes that were moved by hand.
 */
export function place(boxes, links, { wrap = 0, pinned = new Map() } = {}) {
  const byId = new Map(boxes.map(b => [b.id, b])), layer = layers(boxes.map(b => b.id), links), parent = new Map(), room = new Map();
  for (const l of links) if (l.inherits) parent.set(l.from, l.to);
  for (const l of links) {
    if (l.from === l.to) room.set(l.from, Math.max(room.get(l.from) ?? 0, 36 + 7 * l.label.length)); // for its loop
    else if (!l.inherits && !parent.has(l.to)) parent.set(l.to, l.from);
  }
  const between = new Map();
  for (const l of links) if (!l.inherits) between.set([l.from, l.to].sort().join("|"), 7 * l.label.length + 44);
  const gap = (a, b) => Math.max(GAP_X + (room.get(a.id) ?? 0), between.get([a.id, b.id].sort().join("|")) ?? 0);
  const middle = id => {
    const b = byId.get(id);
    return b?.x === undefined ? Infinity : b.x + b.w / 2;
  };
  for (const b of boxes) b.x = b.y = undefined;
  if (wrap) {
    // boxes without any line come last, so that no line has to pass them
    const linked = new Set(links.flatMap(l => l.from === l.to ? [] : [l.from, l.to])), end = Math.max(-1, ...[...layer].filter(([id]) => linked.has(id)).map(([, n]) => n)) + 1;
    for (const b of boxes) if (!linked.has(b.id)) layer.set(b.id, end);
  }

  const rows = [];
  let y = EDGE;
  for (let n = 0; n <= Math.max(0, ...layer.values()); n++) {
    const order = new Map(boxes.filter(b => layer.get(b.id) === n).map((b, i) => [b, [middle(parent.get(b.id)), i]]));
    const row = [...order.keys()].sort((a, b) => {
      const [x1, i1] = order.get(a), [x2, i2] = order.get(b);
      return x1 === x2 ? i1 - i2 : x1 - x2;
    });
    let height = 0, last = null;
    for (const b of row) {
      let x = last ? last.x + last.w + gap(last, b) : EDGE;
      const above = middle(parent.get(b.id));
      if (above !== Infinity) x = Math.max(x, above - b.w / 2);
      if (wrap && x + b.w > wrap && x > EDGE) {
        // directly below the others; the parent may be far to the right
        const packed = last ? last.x + last.w + gap(last, b) : EDGE;
        if (packed + b.w <= wrap) x = packed;
        else {
          y += height + GAP_WRAP;
          x = EDGE;
          height = 0;
        }
      }
      b.x = x;
      b.y = y;
      last = b;
      height = Math.max(height, b.h);
    }
    y += height + GAP_Y;
    rows.push(row);
  }

  // from the bottom up, every box moves over the middle of those that hang below it
  if (!wrap) {
    for (const row of rows.toReversed()) {
      const wanted = new Map(row.map(b => {
        const children = boxes.filter(c => parent.get(c.id) === b.id && layer.get(c.id) > layer.get(b.id)).map(c => c.x + c.w / 2);
        return [b, children.length ? (Math.min(...children) + Math.max(...children)) / 2 : b.x + b.w / 2];
      }));
      let last = null;
      for (const b of row.toSorted((a, c) => wanted.get(a) - wanted.get(c))) {
        b.x = Math.max(last ? last.x + last.w + gap(last, b) : EDGE, wanted.get(b) - b.w / 2);
        last = b;
      }
    }
  }

  // boxes that came after others were moved by hand keep their arrangement, below those
  const fixed = boxes.filter(b => pinned.has(b.id)), loose = boxes.filter(b => !pinned.has(b.id));
  for (const b of fixed) Object.assign(b, pinned.get(b.id));
  if (fixed.length && loose.length) {
    const down = Math.max(...fixed.map(b => b.y + b.h)) + GAP_Y - Math.min(...loose.map(b => b.y));
    for (const b of loose) b.y += down;
  }
}

// ---- lines

const MARGIN = 16, LANE = 9, BEND = 24, CROSS = 16, OVERLAP = 600;
const MAX_NODES = 90000;

/**
 * Right-angled lines around the boxes, each on a lane of its own; lines to one superclass share their end.
 * Returns a list of points for each link. What is not done after `budget` milliseconds becomes a straight line.
 */
export function route(boxes, links, budget = 400) {
  const end = performance.now() + budget, byId = new Map(boxes.map(b => [b.id, b])), sides = new Map();
  const ends = links.map(l => {
    const a = byId.get(l.from), b = byId.get(l.to);
    if (a === b) return null;
    const [s, t] = b.y >= a.y + a.h + 2 * MARGIN ? ["bottom", "top"] : a.y >= b.y + b.h + 2 * MARGIN ? ["top", "bottom"]
      : b.x >= a.x + a.w ? ["right", "left"] : a.x >= b.x + b.w ? ["left", "right"] : [null];
    if (!s) return null;
    const port = (box, side, other, bundle) => {
      const key = box.id + "|" + side, list = sides.get(key) ?? [];
      sides.set(key, list);
      let p = bundle && list.find(q => q.bundle);
      if (!p) list.push(p = { box, side, at: 0, bundle });
      p.at += side === "top" || side === "bottom" ? other.x + other.w / 2 : other.y + other.h / 2;
      p.n = (p.n ?? 0) + 1;
      return p;
    };
    return [port(a, s, b, false), port(b, t, a, l.inherits)];
  });
  for (const list of sides.values()) {
    list.sort((p, q) => p.at / p.n - q.at / q.n);
    list.forEach((p, i) => {
      const { box, side } = p, part = (i + 1) / (list.length + 1);
      p.x = side === "left" ? box.x : side === "right" ? box.x + box.w : Math.round(box.x + box.w * part);
      p.y = side === "top" ? box.y : side === "bottom" ? box.y + box.h : Math.round(box.y + box.h * part);
    });
  }

  const straight = i => {
    const l = links[i], a = byId.get(l.from), b = byId.get(l.to);
    if (a === b) {
      const x = a.x + a.w, top = a.y + Math.min(12, a.h / 4), bottom = a.y + Math.min(36, a.h * 3 / 4);
      return [[x, top], [x + 24, top], [x + 24, bottom], [x, bottom]];
    }
    const center = c => [c.x + c.w / 2, c.y + c.h / 2], border = (c, [tx, ty]) => {
      const [x, y] = center(c), dx = tx - x, dy = ty - y, k = Math.min(c.w / 2 / (Math.abs(dx) || 1e-9), c.h / 2 / (Math.abs(dy) || 1e-9), 1);
      return [x + dx * k, y + dy * k];
    };
    return [border(a, center(b)), border(b, center(a))];
  };

  // lanes: beside every box, and through every port
  const lanes = boxes.length > 24 ? [MARGIN] : boxes.length > 12 ? [MARGIN, MARGIN + LANE] : [MARGIN, MARGIN + LANE, MARGIN + 2 * LANE, MARGIN + 3 * LANE];
  const ports = [...sides.values()].flat();
  const collect = (from, size, port) => [...new Set([
    ...boxes.flatMap(b => lanes.flatMap(d => [Math.round(b[from] - d), Math.round(b[from] + b[size] + d)])), ...ports.map(p => p[port]),
  ])].sort((a, b) => a - b);
  const xs = collect("x", "w", "x"), ys = collect("y", "h", "y"), W = xs.length, H = ys.length;
  if (W * H > MAX_NODES) return links.map((_, i) => straight(i));
  const xAt = new Map(xs.map((x, i) => [x, i])), yAt = new Map(ys.map((y, i) => [y, i]));
  const blocked = new Uint8Array(W * H), usedX = new Uint16Array(W * H), usedY = new Uint16Array(W * H);
  for (const b of boxes) {
    for (let j = 0; j < H; j++) {
      if (ys[j] <= b.y - MARGIN / 2 || ys[j] >= b.y + b.h + MARGIN / 2) continue;
      for (let i = 0; i < W; i++) if (xs[i] > b.x - MARGIN / 2 && xs[i] < b.x + b.w + MARGIN / 2) blocked[j * W + i] = 1;
    }
  }
  const out = { top: [0, -MARGIN], bottom: [0, MARGIN], left: [-MARGIN, 0], right: [MARGIN, 0] };
  /** The first point of a line that is free of its box. */
  const free = p => {
    const x = p.x + out[p.side][0], y = p.y + out[p.side][1];
    return (yAt.get(Math.round(y)) ?? nearest(ys, y)) * W + (xAt.get(Math.round(x)) ?? nearest(xs, x));
  };

  const cost = new Float64Array(W * H * 2), from = new Int32Array(W * H * 2);
  function find(p, q, id) {
    const start = free(p), goal = free(q), upright = s => s === "top" || s === "bottom";
    cost.fill(Infinity);
    from.fill(-1);
    const heap = new Heap(), gx = xs[goal % W], gy = ys[goal / W | 0];
    const first = start * 2 + (upright(p.side) ? 1 : 0);
    cost[first] = 0;
    heap.push(0, first);
    while (heap.size) {
      const state = heap.pop(), node = state >> 1, vertical = state & 1, i = node % W, j = node / W | 0;
      if (node === goal) {
        const points = [];
        for (let s = state; s !== -1; s = from[s]) {
          const n = s >> 1, before = from[s] >> 1;
          points.push([xs[n % W], ys[n / W | 0]]);
          if (from[s] !== -1) ((s & 1) ? usedY : usedX)[Math.min(n, before)] = id;
        }
        return points.reverse();
      }
      const here = cost[state];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= W || b >= H) continue;
        const next = b * W + a, v = dj !== 0 ? 1 : 0;
        if (blocked[next] && next !== goal && next !== start) continue;
        const used = (v ? usedY : usedX)[Math.min(node, next)], across = (v ? usedX : usedY)[next];
        const c = here + Math.abs(xs[a] - xs[i]) + Math.abs(ys[b] - ys[j]) + (v !== vertical ? BEND : 0)
          + (used ? used === id ? -0.7 * (Math.abs(xs[a] - xs[i]) + Math.abs(ys[b] - ys[j])) : OVERLAP : 0) + (across && across !== id ? CROSS : 0)
          + (next === goal && v !== (upright(q.side) ? 1 : 0) ? BEND : 0);
        const s = next * 2 + v;
        if (c < cost[s] - 1e-6) {
          cost[s] = c;
          from[s] = state;
          heap.push(c + 0.3 * (Math.abs(xs[a] - gx) + Math.abs(ys[b] - gy)), s);
        }
      }
    }
    return null;
  }

  const result = links.map(() => null), bundles = new Map();
  const length = i => Math.abs(ends[i][0].x - ends[i][1].x) + Math.abs(ends[i][0].y - ends[i][1].y);
  // the lines to superclasses first, then the short ones
  const order = links.map((_, i) => i).filter(i => ends[i]).sort((a, b) => !!links[b].inherits - !!links[a].inherits || length(a) - length(b));
  let id = 0;
  for (const i of order) {
    if (performance.now() > end) break;
    const [p, q] = ends[i];
    let own = ++id;
    if (links[i].inherits) {
      own = bundles.get(q) ?? own;
      bundles.set(q, own);
    }
    const way = find(p, q, own);
    if (way) result[i] = tidy([[p.x, p.y], ...way, [q.x, q.y]]);
  }
  return result.map((points, i) => points ?? straight(i));
}

function nearest(list, x) {
  let best = 0;
  for (let i = 1; i < list.length; i++) if (Math.abs(list[i] - x) < Math.abs(list[best] - x)) best = i;
  return best;
}

/** Without points in the middle of a straight part; a slightly shifted end becomes a proper corner. */
function tidy(points) {
  const [first, second] = points, last = points.at(-1), before = points.at(-2);
  for (const [a, b] of [[first, second], [last, before]]) {
    if (a[0] !== b[0] && a[1] !== b[1]) points.splice(a === first ? 1 : -1, 0, Math.abs(a[0] - b[0]) < Math.abs(a[1] - b[1]) ? [a[0], b[1]] : [b[0], a[1]]);
  }
  return points.filter((p, i) => {
    const a = points[i - 1], b = points[i + 1];
    return !a || !b || !(a[0] === p[0] && p[0] === b[0] || a[1] === p[1] && p[1] === b[1]);
  });
}

class Heap {
  #keys = []; #values = [];
  get size() { return this.#keys.length; }
  push(key, value) {
    const K = this.#keys, V = this.#values;
    let i = K.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (K[up] <= key) break;
      K[i] = K[up];
      V[i] = V[up];
      i = up;
    }
    K[i] = key;
    V[i] = value;
  }
  pop() {
    const K = this.#keys, V = this.#values, top = V[0], key = K.pop(), value = V.pop(), n = K.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= key) break;
        K[i] = K[c];
        V[i] = V[c];
        i = c;
      }
      K[i] = key;
      V[i] = value;
    }
    return top;
  }
}

// Painting on ImageData-like pictures { width, height, data }: whole pixels, no soft edges. Without the DOM.

export const blank = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
export const copyOf = p => ({ width: p.width, height: p.height, data: p.data.slice() });

/** Puts colour [r, g, b, a] over the pixel at byte `i`. */
export function blend(data, i, [r, g, b, a]) {
  if (a === 0) return;
  if (a === 255) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
    return;
  }
  const over = a / 255, under = data[i + 3] / 255 * (1 - over), sum = over + under;
  data[i] = (r * over + data[i] * under) / sum;
  data[i + 1] = (g * over + data[i + 1] * under) / sum;
  data[i + 2] = (b * over + data[i + 2] * under) / sum;
  data[i + 3] = sum * 255;
}

/** The part of a picture in a rectangle; outside of it, it is transparent. */
export function cut(p, x, y, w, h) {
  const out = blank(w, h);
  for (let row = Math.max(0, -y); row < Math.min(h, p.height - y); row++) {
    const from = Math.max(0, x), to = Math.min(p.width, x + w);
    if (to > from) out.data.set(p.data.subarray(((y + row) * p.width + from) * 4, ((y + row) * p.width + to) * 4), (row * w + from - x) * 4);
  }
  return out;
}

/** Puts `top` over `p` at x, y. */
export function paste(p, top, x, y) {
  for (let row = Math.max(0, -y); row < Math.min(top.height, p.height - y); row++) {
    for (let col = Math.max(0, -x); col < Math.min(top.width, p.width - x); col++) {
      const i = (row * top.width + col) * 4;
      blend(p.data, ((y + row) * p.width + x + col) * 4, top.data.subarray(i, i + 4));
    }
  }
}

export function clear(p, x, y, w, h) {
  for (let row = Math.max(0, y); row < Math.min(p.height, y + h); row++) p.data.fill(0, (row * p.width + Math.max(0, x)) * 4, Math.max(0, (row * p.width + Math.min(p.width, x + w)) * 4));
}

/** Every pixel comes from `where(x, y)`: [x, y] in `p`. */
function moved(p, width, height, where) {
  const out = blank(width, height), from = new Uint32Array(p.data.buffer, p.data.byteOffset, p.width * p.height), to = new Uint32Array(out.data.buffer);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [px, py] = where(x, y);
      to[y * width + x] = from[py * p.width + px];
    }
  }
  return out;
}
export const flipX = p => moved(p, p.width, p.height, (x, y) => [p.width - 1 - x, y]);
export const flipY = p => moved(p, p.width, p.height, (x, y) => [x, p.height - 1 - y]);
/** A quarter turn clockwise. */
export const turn = p => moved(p, p.height, p.width, (x, y) => [y, p.height - 1 - x]);
/** Another size with sharp pixels. */
/** The rectangle around the painted pixels of a part: [x, y, width, height]; the whole part if nothing is painted. */
export function painted(p, x0 = 0, y0 = 0, w = p.width, h = p.height) {
  let left = w, top = h, right = -1, bottom = -1;
  for (let y = Math.max(0, -y0); y < Math.min(h, p.height - y0); y++) for (let x = Math.max(0, -x0); x < Math.min(w, p.width - x0); x++) {
    if (!p.data[((y + y0) * p.width + x + x0) * 4 + 3]) continue;
    left = Math.min(left, x), right = Math.max(right, x), top = Math.min(top, y), bottom = y;
  }
  return right < 0 ? [0, 0, w, h] : [left, top, right - left + 1, bottom - top + 1];
}
/** Whether two sides of a polygon [{ x, y }] cross. */
export function isCrossed(corners) {
  const n = corners.length, side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const [a, b, c, d] = [corners[i], corners[i + 1], corners[j], corners[(j + 1) % n]];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
  }
  return false;
}
export const scale = (p, w, h) => moved(p, w, h, (x, y) => [Math.floor((x + 0.5) * p.width / w), Math.floor((y + 0.5) * p.height / h)]);

/**
 * One stroke or shape. It remembers which pixels it has painted, so that a half transparent colour
 * does not get darker where the stroke crosses itself. `colour` null erases.
 */
export class Stroke {
  #before; #marks; #dots;
  constructor(picture, colour, size) {
    this.picture = picture;
    this.colour = colour;
    this.#before = picture.data.slice();
    this.#marks = new Uint8Array(picture.width * picture.height);
    // the round brush, as distances from its middle
    const r = size / 2, from = -Math.floor((size - 1) / 2);
    this.#dots = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (size < 3 || Math.hypot(x + 0.5 - r, y + 0.5 - r) <= r - 0.1 + (size === 3 ? -0.2 : 0)) this.#dots.push([from + x, from + y]);
  }
  /** Takes back what was painted. */
  reset() {
    this.picture.data.set(this.#before);
    this.#marks.fill(0);
  }
  pixel(x, y) {
    const { width, height, data } = this.picture;
    if (x < 0 || y < 0 || x >= width || y >= height || this.#marks[y * width + x]) return;
    this.#marks[y * width + x] = 1;
    const i = (y * width + x) * 4;
    if (this.colour) blend(data, i, this.colour);
    else data.fill(0, i, i + 4);
  }
  dot(x, y) { for (const [dx, dy] of this.#dots) this.pixel(x + dx, y + dy); }
  line(x0, y0, x1, y1) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    for (let error = dx + dy; ;) {
      this.dot(x0, y0);
      if (x0 === x1 && y0 === y1) return;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x0 += sx; }
      if (twice <= dx) { error += dx; y0 += sy; }
    }
  }
  /** Between two corners, both included. */
  rectangle(x0, y0, x1, y1, isFilled) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
    [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
    if (isFilled) {
      for (let y = Math.max(0, y0); y <= Math.min(y1, this.picture.height - 1); y++) for (let x = Math.max(0, x0); x <= Math.min(x1, this.picture.width - 1); x++) this.pixel(x, y);
    } else {
      this.line(x0, y0, x1, y0);
      this.line(x1, y0, x1, y1);
      this.line(x1, y1, x0, y1);
      this.line(x0, y1, x0, y0);
    }
  }
  ellipse(x0, y0, x1, y1, isFilled) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
    [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
    const rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2, cx = x0 + rx, cy = y0 + ry;
    /** The first and the last pixel of a row. */
    const row = y => {
      const half = rx * Math.sqrt(Math.max(0, 1 - ((y + 0.5 - cy) / ry) ** 2)), from = Math.min(Math.round(cx - half), Math.floor(cx - 0.5));
      return [from, x0 + x1 - from];
    };
    for (let y = y0; y <= y1; y++) {
      const [from, to] = row(y);
      if (isFilled) for (let x = from; x <= to; x++) this.pixel(x, y);
      else {
        // the edge reaches to where the row further out begins, so that it has no holes
        const outer = y + 0.5 < cy ? y - 1 : y + 1, inner = outer < y0 || outer > y1 ? Math.floor(cx) : Math.max(from, row(outer)[0] - 1);
        for (let x = from; x <= inner; x++) {
          this.dot(x, y);
          this.dot(x0 + x1 - x, y);
        }
      }
    }
  }
}

/** Fills the area of one colour around a pixel. Returns whether anything changed. */
export function fill(p, x, y, colour) {
  const { width, height, data } = p, all = new Uint32Array(data.buffer, data.byteOffset, width * height), old = all[y * width + x], isEmpty = data[(y * width + x) * 4 + 3] === 0;
  const fits = i => all[i] === old || isEmpty && data[i * 4 + 3] === 0, done = new Uint8Array(width * height), todo = [y * width + x];
  done[todo[0]] = 1;
  let changed = false;
  while (todo.length) {
    const i = todo.pop(), col = i % width;
    for (const [next, isInside] of [[i - 1, col > 0], [i + 1, col < width - 1], [i - width, i >= width], [i + width, i < width * (height - 1)]]) {
      if (isInside && !done[next] && fits(next)) {
        done[next] = 1;
        todo.push(next);
      }
    }
    const before = all[i];
    blend(data, i * 4, colour);
    changed ||= all[i] !== before;
  }
  return changed;
}

/** Twice as large, with corners that follow the edges (Scale2x). */
function twice(p) {
  const { width: w, height: h } = p, out = blank(w * 2, h * 2), a = new Uint32Array(p.data.buffer, p.data.byteOffset, w * h), b = new Uint32Array(out.data.buffer);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, e = a[i], up = y ? a[i - w] : e, down = y < h - 1 ? a[i + w] : e, left = x ? a[i - 1] : e, right = x < w - 1 ? a[i + 1] : e, j = y * 4 * w + x * 2, isEdge = up !== down && left !== right;
      b[j] = isEdge && left === up ? left : e;
      b[j + 1] = isEdge && up === right ? right : e;
      b[j + 2 * w] = isEdge && left === down ? left : e;
      b[j + 2 * w + 1] = isEdge && down === right ? right : e;
    }
  }
  return out;
}
/**
 * A picture scaled to w × h and turned by degrees clockwise, large enough for all of it. Every pixel has a colour of the original.
 * `isSmooth`: as RotSprite does it, from a picture eight times as large, which keeps the lines of small pictures whole.
 */
export function transformed(p, w, h, degrees, isSmooth = true) {
  const angle = (degrees % 360 + 360) % 360, base = w === p.width && h === p.height ? p : scale(p, w, h);
  if (angle === 0) return copyOf(base);
  if (angle % 90 === 0) {
    let out = base;
    for (let i = 0; i < angle / 90; i++) out = turn(out);
    return out;
  }
  let large = base, k = 1;
  if (isSmooth) while (k < 8 && large.width * large.height * 4 <= 2 ** 23) {
    large = twice(large);
    k *= 2;
  }
  const a = angle * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), width = Math.max(1, Math.ceil(Math.abs(w * cos) + Math.abs(h * sin) - 1e-6)), height = Math.max(1, Math.ceil(Math.abs(w * sin) + Math.abs(h * cos) - 1e-6));
  const out = blank(width, height), from = new Uint32Array(large.data.buffer, large.data.byteOffset, large.width * large.height), to = new Uint32Array(out.data.buffer);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - width / 2, dy = y + 0.5 - height / 2, px = Math.floor((dx * cos + dy * sin + w / 2) * k), py = Math.floor((dy * cos - dx * sin + h / 2) * k);
      if (px >= 0 && py >= 0 && px < large.width && py < large.height) to[y * width + x] = from[py * large.width + px];
    }
  }
  return out;
}

/** The colours of a picture that are not transparent, the most frequent first: [[r, g, b]]. */
export function coloursOf(p, most = 256) {
  const counts = new Map(), all = new Uint32Array(p.data.buffer, p.data.byteOffset, p.width * p.height);
  for (const c of all) if (c >>> 24) counts.set(c & 0xffffff, (counts.get(c & 0xffffff) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, most).map(([c]) => [c & 255, c >> 8 & 255, c >> 16 & 255]);
}

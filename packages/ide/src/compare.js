// How close a picture is to another one. From Hyperbook (packages/markdown/ide-bundle/compare.js), MIT License, Copyright OpenPatch.

/** A colour blended over white, as YIQ, for a perceptual difference. */
const yiq = (data, i) => {
  const a = data[i + 3] / 255;
  const r = 255 + (data[i] - 255) * a;
  const g = 255 + (data[i + 1] - 255) * a;
  const b = 255 + (data[i + 2] - 255) * a;
  return [
    r * 0.29889531 + g * 0.58662247 + b * 0.11448223,
    r * 0.59597799 - g * 0.2741761 - b * 0.32180189,
    r * 0.21147017 - g * 0.52261711 + b * 0.31114694,
  ];
};

/** The squared YIQ distance of two pixels, 0 … 35215. */
const distance = (a, i, b, j) => {
  const [y1, i1, q1] = yiq(a, i);
  const [y2, i2, q2] = yiq(b, j);
  const dy = y1 - y2, di = i1 - i2, dq = q1 - q2;
  return 0.5053 * dy * dy + 0.299 * di * di + 0.1957 * dq * dq;
};

const brightness = (data, i) => yiq(data, i)[0];

/**
 * Whether the pixel at (x, y) of `img` looks like anti-aliasing: it lies
 * between a darkest and a brightest neighbour, and one of those sits in a
 * flat area in both images. (pixelmatch's test, simplified.)
 */
const antialiased = (img, x, y, width, height, other) => {
  let zeroes = x === 0 || x === width - 1 || y === 0 || y === height - 1 ? 1 : 0;
  let min = 0, max = 0, minX, minY, maxX, maxY;
  const center = brightness(img, (y * width + x) * 4);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const delta = center - brightness(img, (ny * width + nx) * 4);
      if (delta === 0) {
        zeroes++;
        if (zeroes > 2) return false;
      } else if (delta < min) {
        min = delta; minX = nx; minY = ny;
      } else if (delta > max) {
        max = delta; maxX = nx; maxY = ny;
      }
    }
  }
  if (min === 0 || max === 0) return false;
  const flat = (data, fx, fy) => {
    const c = (fy * width + fx) * 4;
    let same = 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = fx + dx, ny = fy + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < width && ny < height) {
          const n = (ny * width + nx) * 4;
          if (
            data[c] === data[n] && data[c + 1] === data[n + 1] &&
            data[c + 2] === data[n + 2] && data[c + 3] === data[n + 3]
          ) {
            same++;
          }
        }
      }
    }
    return same >= 3;
  };
  return (
    (flat(img, minX, minY) && flat(other, minX, minY)) ||
    (flat(img, maxX, maxY) && flat(other, maxX, maxY))
  );
};

/** Whether a pixel of `img` is within `maxDelta` of the colour at `i`. */
const near = (img, x, y, width, height, ref, i, maxDelta) => {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (distance(img, (ny * width + nx) * 4, ref, i) <= maxDelta) return true;
    }
  }
  return false;
};

/** The largest squared YIQ distance two colours can have (black, white). */
const MAX_DISTANCE = 35215;

/**
 * The background of a picture: the colour most of its edge has. A single
 * corner would be wrong as soon as the drawing touches it.
 */
const backgroundOf = (image) => {
  const { data, width, height } = image;
  const counts = new Map();
  const count = (x, y) => {
    const i = (y * width + x) * 4;
    // Transparent counts as the white it is shown on.
    const key = data[i + 3] === 0 ? -1 : (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  };
  for (let x = 0; x < width; x++) {
    count(x, 0);
    if (height > 1) count(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    count(0, y);
    if (width > 1) count(width - 1, y);
  }
  let best = -1;
  let most = -1;
  for (const [key, n] of counts) {
    if (n > most) {
      most = n;
      best = key;
    }
  }
  return best === -1
    ? new Uint8ClampedArray([255, 255, 255, 0])
    : new Uint8ClampedArray([(best >> 16) & 255, (best >> 8) & 255, best & 255, 255]);
};

/**
 * How far each pixel is from the nearest marked one, in pixels, up to `cap`
 * (a two-pass chamfer distance: 1 across, 1.4 diagonally).
 *
 * @param {Uint8Array} marks 1 where marked.
 */
const distances = (marks, width, height, cap) => {
  const dist = new Float32Array(width * height).fill(cap);
  for (let i = 0; i < marks.length; i++) if (marks[i]) dist[i] = 0;
  const relax = (i, j, step) => {
    if (dist[j] + step < dist[i]) dist[i] = dist[j] + step;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (x > 0) relax(i, i - 1, 1);
      if (y > 0) {
        relax(i, i - width, 1);
        if (x > 0) relax(i, i - width - 1, 1.4);
        if (x < width - 1) relax(i, i - width + 1, 1.4);
      }
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (x < width - 1) relax(i, i + 1, 1);
      if (y < height - 1) {
        relax(i, i + width, 1);
        if (x < width - 1) relax(i, i + width + 1, 1.4);
        if (x > 0) relax(i, i + width - 1, 1.4);
      }
    }
  }
  return dist;
};

/**
 * How well two sets of marked pixels agree, 0 … 1: each mark scores by how
 * close the other image has one (full within `full` pixels, nothing from
 * `none` on), both ways, as F1 of the two. A missing shape lowers the first
 * direction, an extra one the second.
 */
const agreement = (a, b, width, height, full, none) => {
  let countA = 0;
  let countB = 0;
  for (let i = 0; i < a.length; i++) {
    countA += a[i];
    countB += b[i];
  }
  if (countA === 0 && countB === 0) return 1;
  if (countA === 0 || countB === 0) return 0;
  // Distances are stored as 32-bit floats: at the cap counts as too far.
  const cap = Math.fround(none);
  const credit = (d) =>
    d <= full ? 1 : d >= cap ? 0 : Math.max(0, 1 - (d - full) / (none - full));
  const toB = distances(b, width, height, none);
  const toA = distances(a, width, height, none);
  let recall = 0;
  let precision = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i]) recall += credit(toB[i]);
    if (b[i]) precision += credit(toA[i]);
  }
  recall /= countA;
  precision /= countB;
  return recall + precision === 0 ? 0 : (2 * recall * precision) / (recall + precision);
};

/**
 * Whether a comparison solves the task: the score and each of its parts at
 * the pass score. With the background counted, a shape in the wrong colour
 * can reach it in total, but not in colour.
 *
 * @param {number} score
 * @param {{ colour: number, outline: number, area: number }} parts
 * @param {number} pass
 */
export const isSolved = (score, parts, pass) =>
  score >= pass && Object.values(parts).every((part) => part >= pass);

/** The weights of colour, outline and area in the score. */
const WEIGHTS = { colour: 0.5, outline: 0.3, area: 0.2 };

/**
 * Compares two images of the same size, in three parts:
 *
 * - colour (half the score): how alike the pixels are, all of them, the
 *   background too. A pixel matches fully if its colour is within
 *   `threshold`, if the other image has its colour a pixel away (a line drawn
 *   a hair off), or if it is an anti-aliased edge; otherwise it scores by how
 *   close its colour is.
 * - outline (30 %): whether the edges of shapes are where the target has
 *   them: full within 2 pixels, falling off over about 5 % of the drawing's
 *   size.
 * - area (20 %): whether the drawn areas cover each other, whatever their
 *   colour: full within a pixel, falling off over about 3 % of its size.
 *
 * Outline and area look only at the drawing: what differs from the target's
 * background. So a shape in a slightly wrong colour keeps them, a shape of
 * the wrong form or place loses them, and an empty canvas gets nothing for
 * them: against two dots on white, a white canvas scores about 50.
 *
 * @param {{data: Uint8ClampedArray, width: number, height: number}} target
 * @param {{data: Uint8ClampedArray, width: number, height: number}} output
 * @param {{ threshold?: number, zero?: number }} [options] `threshold`, 0 … 1:
 *   how different two colours may be and still match fully. `zero`, 0 … 1:
 *   from how different on they score nothing.
 * @returns {{ score: number, parts: { colour: number, outline: number, area: number }, mismatched: number, drawn: number, diff: Uint8ClampedArray }}
 *   The score and its parts in percent, the pixels drawn in either image and
 *   those whose colour does not fully match, and an RGBA image marking mismatches red,
 *   the stronger the further off.
 */
export const compareImages = (target, output, { threshold = 0.1, zero = 0.4 } = {}) => {
  const { width, height } = target;
  if (output.width !== width || output.height !== height) {
    throw new Error("Images to compare must have the same size");
  }
  const maxDelta = MAX_DISTANCE * threshold * threshold;
  const full = Math.sqrt(maxDelta);
  const none = Math.sqrt(MAX_DISTANCE) * zero;
  /** How alike two colours at a squared distance are: 1 … 0. */
  const similarity = (d) =>
    d <= maxDelta ? 1 : Math.max(0, 1 - (Math.sqrt(d) - full) / (none - full));

  const a = target.data;
  const b = output.data;
  const background = backgroundOf(target);
  const size = width * height;
  const diff = new Uint8ClampedArray(size * 4);
  /** What is drawn, in each image: not the target's background. */
  const areaA = new Uint8Array(size);
  const areaB = new Uint8Array(size);
  /** Edges: where a pixel's colour differs from its right or lower one. */
  const edgesA = new Uint8Array(size);
  const edgesB = new Uint8Array(size);
  let drawn = 0;
  let mismatched = 0;
  let matched = 0;
  // The box around what is drawn in either image, for how far off counts.
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const i = p * 4;
      // A faded copy of the target, so the marks have a context.
      const gray = 255 - (255 - brightness(a, i)) * 0.25;
      diff[i] = diff[i + 1] = diff[i + 2] = gray;
      diff[i + 3] = 255;

      for (const [img, edges] of [[a, edgesA], [b, edgesB]]) {
        if (
          (x + 1 < width && distance(img, i, img, i + 4) > maxDelta) ||
          (y + 1 < height && distance(img, i, img, i + width * 4) > maxDelta)
        ) {
          edges[p] = 1;
        }
      }

      const inTarget = distance(a, i, background, 0) > maxDelta;
      const inOutput = distance(b, i, background, 0) > maxDelta;
      areaA[p] = inTarget ? 1 : 0;
      areaB[p] = inOutput ? 1 : 0;
      if (inTarget || inOutput) {
        drawn++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const d = distance(a, i, b, i);
      if (
        d <= maxDelta ||
        antialiased(a, x, y, width, height, b) ||
        antialiased(b, x, y, width, height, a) ||
        (near(b, x, y, width, height, a, i, maxDelta) &&
          near(a, x, y, width, height, b, i, maxDelta))
      ) {
        matched++;
        continue;
      }
      const alike = similarity(d);
      matched += alike;
      mismatched++;
      // Red, as strong as the pixel is off.
      const off = 1 - alike;
      diff[i] = gray + (230 - gray) * off;
      diff[i + 1] = gray + (40 - gray) * off;
      diff[i + 2] = gray + (60 - gray) * off;
    }
  }
  // How far off still earns something grows with the drawing: a few pixels
  // matter more in a small one.
  const diagonal = maxX < 0 ? 0 : Math.hypot(maxX - minX + 1, maxY - minY + 1);
  const reach = (share, min, max) => Math.min(max, Math.max(min, diagonal * share));
  const parts = {
    // Every pixel, the background too.
    colour: (100 * matched) / size,
    outline: 100 * agreement(edgesA, edgesB, width, height, 2, reach(0.05, 4, 20)),
    area: 100 * agreement(areaA, areaB, width, height, 1, reach(0.03, 3, 10)),
  };
  const score =
    WEIGHTS.colour * parts.colour +
    WEIGHTS.outline * parts.outline +
    WEIGHTS.area * parts.area;
  return { score, parts, mismatched, drawn, diff };
};

/**
 * Draws a captured image onto a white canvas of the comparison's size, at
 * its own size and from the top left, so a drawing of the wrong size shows
 * as a difference instead of being scaled to fit.
 *
 * @param {CanvasImageSource} source
 * @param {number} sourceWidth Logical width (CSS pixels) of the source.
 * @param {number} sourceHeight
 * @param {number} width The comparison's size.
 * @param {number} height
 */
export const normalize = (
  source,
  sourceWidth,
  sourceHeight,
  width,
  height,
  { centered = false } = {},
) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  // The turtle draws around the middle, p5 from the top left.
  const x = centered ? Math.round((width - sourceWidth) / 2) : 0;
  const y = centered ? Math.round((height - sourceHeight) / 2) : 0;
  ctx.drawImage(source, x, y, sourceWidth, sourceHeight);
  return canvas;
};

const hex = (r, g, b) =>
  `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;

/**
 * The colours a target is made of, most used first, as on CSSBattle.
 *
 * Counts exact colours of opaque pixels. Anti-aliased edges blend two colours
 * into many rare ones, so a colour has to cover a share of the drawing to be
 * listed, and colours very close to one already listed are left out.
 *
 * @param {{data: Uint8ClampedArray, width: number, height: number}} image
 * @param {{ max?: number, minShare?: number }} [options]
 * @returns {{ color: string, share: number }[]}
 */
export const extractPalette = (
  image,
  { max = 8, minShare = 0.02, minPixels = 20 } = {},
) => {
  const counts = new Map();
  const { data } = image;
  let opaque = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue;
    opaque++;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const palette = [];
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  // The background is listed anyway; the others are measured against the
  // drawing, or a thin line on a large canvas would never count.
  const drawing = Math.max(1, opaque - (sorted[0]?.[1] ?? 0));
  for (const [key, count] of sorted) {
    if (palette.length >= max) break;
    const first = palette.length === 0;
    if (!first && (count < minPixels || count / drawing < minShare)) continue;
    const rgb = [(key >> 16) & 255, (key >> 8) & 255, key & 255];
    const close = palette.some(
      ({ rgb: other }) =>
        Math.abs(other[0] - rgb[0]) + Math.abs(other[1] - rgb[1]) + Math.abs(other[2] - rgb[2]) < 12,
    );
    if (close) continue;
    palette.push({ rgb, color: hex(...rgb), share: count / opaque });
  }
  return palette.map(({ color, share }) => ({ color, share }));
};


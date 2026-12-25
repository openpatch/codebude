// Host for Node: files and PNG decoding.
import fs from "node:fs"; import zlib from "node:zlib"; import path from "node:path";
const root = new URL("../../../scratch-for-java/core/src/main/resources/", import.meta.url).pathname;
export const N = globalThis.$N = { resources: { get: p => { let f = path.join(root, p); if (!fs.existsSync(f)) f = path.join(root, "../../../../examples/src/main/java", p); return fs.existsSync(f) ? new Uint8Array(fs.readFileSync(f)) : undefined; } }, out: s => console.log(s), err: s => console.error(s) };
N["spike.SpikePlatform.image"] = (name, b) => png(Buffer.from(b.buffer, b.byteOffset, b.byteLength));
export function png(b) {
  let p = 8, w, h, type, pal, trns; const idat = [];
  while (p < b.length) { const n = b.readUInt32BE(p), t = b.toString("latin1", p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error("png kind"); } if (t === "PLTE") pal = d; if (t === "tRNS") trns = d; if (t === "IDAT") idat.push(d); p += 12 + n; }
  const c = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = zlib.inflateSync(Buffer.concat(idat)), s = w * c, out = new Int32Array(2 + w * h); out[0] = w; out[1] = h; let prev = new Uint8Array(s);
  for (let y = 0, q = 0; y < h; y++) { const f = raw[q++], r = new Uint8Array(raw.subarray(q, q + s)); q += s;
    for (let i = 0; i < s; i++) { const a = i >= c ? r[i - c] : 0, u = prev[i], ul = i >= c ? prev[i - c] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = a + u >> 1; else if (f === 4) { const e = a + u - ul, x = Math.abs(e - a), y2 = Math.abs(e - u), z = Math.abs(e - ul); v = x <= y2 && x <= z ? a : y2 <= z ? u : ul; } r[i] += v; }
    for (let x = 0; x < w; x++) { const i = x * c; let R, G, B, A = 255; if (type === 6) [R, G, B, A] = r.subarray(i, i + 4); else if (type === 2) [R, G, B] = r.subarray(i, i + 3); else if (type === 3) { const k = r[i]; [R, G, B] = pal.subarray(k * 3, k * 3 + 3); A = trns && k < trns.length ? trns[k] : 255; } else { R = G = B = r[i]; if (type === 4) A = r[i + 1]; } out[2 + y * w + x] = A << 24 | R << 16 | G << 8 | B; }
    prev = r; }
  return out;
}

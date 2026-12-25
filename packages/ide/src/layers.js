// The layers of a picture, kept in its own PNG file: in a chunk that is private to Codebude and that other programs skip.
// They see the layers put together. If another program has changed the picture, its layers no longer fit and are left out.
const NAME = "jaLA", encoder = new TextEncoder(), decoder = new TextDecoder();

let table = null;
function crc(bytes) {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1;
    return n;
  });
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 0xffffffff) >>> 0;
}
/** The chunks of a PNG: [{ name, from, to, data }]. */
function chunks(png) {
  const view = new DataView(png.buffer, png.byteOffset, png.length), found = [];
  for (let at = 8; at + 12 <= png.length;) {
    const length = view.getUint32(at), to = at + 12 + length;
    if (to > png.length) break;
    found.push({ name: decoder.decode(png.subarray(at + 4, at + 8)), from: at, to, data: png.subarray(at + 8, at + 8 + length) });
    at = to;
  }
  return found;
}
const joined = parts => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
};
/** Tells whether the picture itself is still the one that the layers belong to. */
const mark = all => crc(joined(all.filter(c => c.name === "IHDR" || c.name === "IDAT").map(c => c.data)));

/** `layers`: [{ name, visible, opacity, png }], from the bottom. */
export function withLayers(png, layers, active) {
  const all = chunks(png), head = encoder.encode(JSON.stringify({ mark: mark(all), active, layers: layers.map(({ name, visible, opacity, png }) => ({ name, visible, opacity, size: png.length })) }));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, head.length);
  const body = joined([encoder.encode(NAME), size, head, ...layers.map(l => l.png)]), frame = new DataView(new ArrayBuffer(8)), end = all.find(c => c.name === "IEND").from;
  frame.setUint32(0, body.length - 4);
  frame.setUint32(4, crc(body));
  return joined([png.subarray(0, end), new Uint8Array(frame.buffer, 0, 4), body, new Uint8Array(frame.buffer, 4, 4), png.subarray(end)]);
}
/** { active, layers } as given to `withLayers`, or null. */
export function layersOf(png) {
  try {
    const all = chunks(png), data = all.find(c => c.name === NAME)?.data;
    if (!data) return null;
    const size = new DataView(data.buffer, data.byteOffset).getUint32(0), head = JSON.parse(decoder.decode(data.subarray(4, 4 + size)));
    if (head.mark !== mark(all)) return null;
    let at = 4 + size;
    return { active: head.active, layers: head.layers.map(({ size, ...l }) => ({ ...l, png: data.slice(at, at += size) })) };
  } catch { return null; }
}

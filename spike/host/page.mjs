// Host for the browser: resources, image decoding, WebGL. Exports the compiled library.
const canvas = document.getElementById("stage"), gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
const N = globalThis.$N = { resources: new Map(), images: new Map(), out: s => console.log(s), err: s => console.error(s) };
const files = ["Jersey10-Regular.ttf", "UbuntuMono-Regular.ttf", ...["cat", "jumper", "platformer", "space_shooter", "tappy_plane"].flatMap(n => ["images/" + n + ".png", "images/" + n + ".xml"])];
const lib = globalThis.jajaLib ?? "/out/scratch.mjs", examples = globalThis.jajaLib ? await (await fetch("/assets.json")).json() : [];
N.services = { "org.openpatch.scratch.extension.Extension": ["tiled.Tiled", "ui.Ui", "drawing.Drawing", "actions.Actions", "gamepad.Gamepad"].map(n => "org.openpatch.scratch." + n + "Extension") };
await Promise.all([...files, ...examples].map(async f => {
  const b = await (await fetch((examples.includes(f) ? "/ex/" : "/res/") + encodeURI(f))).arrayBuffer(); N.resources.set(f, new Uint8Array(b));
  if (!f.endsWith(".png")) return;
  const i = await createImageBitmap(new Blob([b])), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0);
  const d = c.getImageData(0, 0, i.width, i.height).data, out = new Int32Array(2 + i.width * i.height); out[0] = i.width; out[1] = i.height;
  for (let k = 0, j = 2; k < d.length; k += 4) out[j++] = d[k + 3] << 24 | d[k] << 16 | d[k + 1] << 8 | d[k + 2]; N.images.set(f, out);
}));
N["spike.SpikePlatform.image"] = name => N.images.get(name.replace(/^\//, ""));
const s4j = await (await fetch("/s4j.js")).text(), code = await (await fetch(lib)).text();
// the GL part of Scratch's existing browser backend, reused as it is
const api = new Function("gl", s4j.slice(s4j.indexOf("const objects"), s4j.indexOf("// ---- window and input")) + "return glApi")(gl);
const G = {};
for (const m of new Set([...code.matchAll(/\.(gl[A-Z]\w*\$[\w$]*)\(/g)].map(x => x[1]))) {
  const n = m.slice(2, m.indexOf("$")); let k = n[0].toLowerCase() + n.slice(1); if (!api[k]) k = k.replace(/s$/, ""); const f = api[k];
  if (m in G) continue;
  G[m] = n === "ReadPixels" ? (x, y, w, h, a, b, out) => out.set(api.readPixels(x, y, w, h)) : n === "GetIntegerv" ? (p, out) => out.set(api.getIntegerv(p)) : n === "BufferData" ? (t, d, c, u) => api.bufferData(t, d.subarray(0, c), u) : n === "VertexAttribPointer" ? (a, b, c, d, e, o) => f(a, b, c, d, e, Number(o)) : f ?? (() => { throw new Error("GL " + m); });
}
N["spike.SpikePlatform.gl0"] = () => G;
export const J = await import(lib); export const H = J.spike_Harness, D = J.$D;
J.spike_SpikePlatform.install$(); export { canvas };

/** Real browser events, through the input code of Scratch's existing browser backend, as it is. */
export function input(L) {
  const src = s4j.slice(s4j.indexOf("const events = []"), s4j.indexOf("/** Framebuffer at device pixels"));
  const events = new Function("canvas", "unlockAudio", src + "return events")(canvas, () => {}); const names = {};
  addEventListener("keydown", e => { names.last = e.key; }, true); addEventListener("keyup", e => { names.last = e.key; }, true);
  const q = events.push.bind(events); events.push = (...a) => { for (const e of a) if (e[0] === 1) e.name = names.last; return q(...a); };
  return () => { for (const e of events.splice(0)) { const [k, a, b, c] = e;
    if (k === 1) { if (c !== 2) L.key$int$String$boolean(a, e.name?.length === 1 ? e.name : null, c === 1); } else if (k === 2) L.typed$int(a); else if (k === 3) L.move$double$double(a, b); else if (k === 4) L.button$int$boolean(a, b === 1); else L.wheel$double(-b); } };
}

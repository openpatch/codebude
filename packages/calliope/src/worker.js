// Compiling takes a moment, so it happens beside the page.
import { pxt, ts } from "makecode:compiler";
import { LZMA } from "makecode:lzma";
import { Compiler } from "./compiler.js";

const text = async url => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return answer.text();
};
// written out, so that bundlers take them along
const FIRMWARE = {
  "cb6c1be750edd5d01561c484a16d6e3b41b57d15b8d745d73bafba1a2cff0ea7": () => new URL("./firmware/mini1.hex", import.meta.url).href,
  "411a920db1031b20f77b35e9d57b1d5d728b86f579064e7fdb4df207fc91cd09": () => new URL("./firmware/mini3.hex", import.meta.url).href,
};
const ready = text(new URL("./target.json", import.meta.url).href).then(target => {
  pxt.setAppTarget(JSON.parse(target));
  return new Compiler({ pxt, ts }, LZMA, async name => {
    if (!FIRMWARE[name]) throw new Error("There is no firmware for these libraries: " + name);
    return text(FIRMWARE[name]());
  });
});
let last = Promise.resolve();
onmessage = ({ data: { id, task, data } }) => {
  // one after the other: the compiler keeps things in variables of its own
  last = last.then(async () => {
    try { postMessage({ id, result: await (await ready)[task](data) }); } catch (e) { postMessage({ id, failure: String(e?.message ?? e) }); }
  });
};

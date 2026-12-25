import { create } from "./host.js";

/** @type {import("@openpatch/jaja").Library} */
export default {
  name: "scratch",
  manifest: new URL("./manifest.json", import.meta.url),
  sources: new URL("./sources.json", import.meta.url),
  resources: new URL("./resources.bin", import.meta.url),
  blocks: new URL("./blocks.json", import.meta.url),
  reference: new URL("./api.json", import.meta.url),
  part: new URL("./part.js", import.meta.url),
  create,
};

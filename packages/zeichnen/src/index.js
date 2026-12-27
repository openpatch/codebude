import { create } from "./host.js";

/** @type {import("@code-bude/jaja").Library} */
export default {
  name: "zeichnen",
  manifest: new URL("./manifest.json", import.meta.url),
  sources: new URL("./sources.json", import.meta.url),
  part: new URL("./part.js", import.meta.url),
  create,
};

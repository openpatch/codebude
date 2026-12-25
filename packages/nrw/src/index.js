/** @type {import("@openpatch/jaja").Library} */
export default {
  name: "nrw",
  manifest: new URL("./manifest.json", import.meta.url),
  sources: new URL("./sources.json", import.meta.url),
};

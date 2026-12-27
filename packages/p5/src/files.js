// Where the files of this package are. Every address is written out: bundlers only take along what they can read here.
export const files = {
  "p5.min.js": new URL("./p5.min.js", import.meta.url).href,
  "names.json": new URL("./names.json", import.meta.url).href,
};

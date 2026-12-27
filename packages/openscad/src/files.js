// Where the files of this package are. Every address is written out: bundlers only take along what they can read here.
export const files = {
  "openscad.js": new URL("./openscad.js", import.meta.url).href,
  "openscad.wasm": new URL("./openscad.wasm", import.meta.url).href,
  "pythonscad.js": new URL("./pythonscad.js", import.meta.url).href,
  "pythonscad.wasm": new URL("./pythonscad.wasm", import.meta.url).href,
  "pythonscad.bin": new URL("./pythonscad.bin", import.meta.url).href,
  "codebude_scad.py": new URL("./codebude_scad.py", import.meta.url).href,
  "Roboto-Regular.ttf": new URL("./Roboto-Regular.ttf", import.meta.url).href,
  "libraries/BOSL2.json": new URL("./libraries/BOSL2.json", import.meta.url).href,
  "libraries/MCAD.json": new URL("./libraries/MCAD.json", import.meta.url).href,
};

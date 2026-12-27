// Where the files of this package are. Every address is written out: bundlers only take along what they can read here.
export const files = {
  "typst-compiler.wasm": new URL("./typst-compiler.wasm", import.meta.url).href,
  "typst-renderer.wasm": new URL("./typst-renderer.wasm", import.meta.url).href,
  "fonts/LibertinusSerif-Regular.otf": new URL("./fonts/LibertinusSerif-Regular.otf", import.meta.url).href,
  "fonts/LibertinusSerif-Bold.otf": new URL("./fonts/LibertinusSerif-Bold.otf", import.meta.url).href,
  "fonts/LibertinusSerif-Italic.otf": new URL("./fonts/LibertinusSerif-Italic.otf", import.meta.url).href,
  "fonts/LibertinusSerif-BoldItalic.otf": new URL("./fonts/LibertinusSerif-BoldItalic.otf", import.meta.url).href,
  "fonts/NewCMMath-Regular.otf": new URL("./fonts/NewCMMath-Regular.otf", import.meta.url).href,
  "fonts/NewCMMath-Bold.otf": new URL("./fonts/NewCMMath-Bold.otf", import.meta.url).href,
  "fonts/DejaVuSansMono.ttf": new URL("./fonts/DejaVuSansMono.ttf", import.meta.url).href,
  "fonts/DejaVuSansMono-Bold.ttf": new URL("./fonts/DejaVuSansMono-Bold.ttf", import.meta.url).href,
};

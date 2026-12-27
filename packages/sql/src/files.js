// Where the files of this package are. Every address is written out: bundlers only take along what they can read here.
export const files = {
  "sql-wasm-browser.wasm": new URL("./sql-wasm-browser.wasm", import.meta.url).href,
};

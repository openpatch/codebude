import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

let nextSurface = 1;
const base = {
  resources: new Map(), images: new Map(),
  out: s => process.stdout.write(s + "\n"),
  err: s => process.stderr.write(s + "\n"),
  write: (kind, s) => (kind === "err" ? process.stderr : process.stdout).write(s),
};
globalThis.$N = new Proxy(base, {
  get(target, key) {
    if (key in target) return target[key];
    return (...args) => key.endsWith(".createSurface") ? nextSurface++ : 0;
  },
});
const J = await import(pathToFileURL(resolve(process.argv[2])).href);
J.Main.$clinit?.();
J.Main.main$String_A([]);

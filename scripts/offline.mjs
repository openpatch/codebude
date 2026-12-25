// The full-page app without a connection: a service worker that keeps all files of one version, and never mixes two.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Writes `sw.js` into the app's folder, for all files in it. */
export function writeWorker(app) {
  const hash = createHash("sha256"), files = [];
  let size = 0;
  for (const f of fs.readdirSync(app, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(app, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).sort()) {
    if (f === "sw.js" || /(^|\/)(LICENSE|THIRD-PARTY\.md)$|\.(d\.ts|licenses\.txt|license\.md)$/.test(f)) continue;
    const bytes = fs.readFileSync(path.join(app, f));
    hash.update(f).update(bytes);
    size += bytes.length;
    files.push(f.split("/").map(encodeURIComponent).join("/"));
  }
  fs.writeFileSync(path.join(app, "sw.js"), `// Written by scripts/offline.mjs. A new version is loaded in the background and takes over when all tabs of the old one are closed.
const PREFIX = "jaja-app-", CACHE = PREFIX + "${hash.digest("hex").slice(0, 16)}", FILES = ${JSON.stringify(files)};
addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "no-cache" }))))));
addEventListener("activate", e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await clients.claim();
})()));
addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const url = new URL(e.request.url), wanted = e.request.mode === "navigate" && url.href.split(/[?#]/)[0] === registration.scope ? new URL("index.html", registration.scope).href : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(wanted, { ignoreSearch: true, ignoreVary: true })).then(found => found ?? fetch(e.request)));
});
`);
  return size;
}

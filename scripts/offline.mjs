// The full-page app without a connection: a service worker that keeps all files of one version, and never mixes two.
import { PAGES } from "../platform/server/src/shared/routes.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Writes `sw.js` into the app's folder, for all files in it. */
export function writeWorker(app) {
  const hash = createHash("sha256"), files = [];
  let size = 0;
  for (const f of fs.readdirSync(app, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(app, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).sort()) {
    // the collection is the one of the server, if it has one
    if (f === "sw.js" || f === "chunks.json" || f.startsWith("asset-library/") || /(^|\/)(LICENSE|THIRD-PARTY\.md)$|\.(d\.ts|licenses\.txt|license\.md)$/.test(f)) continue;
    // large, and not for everybody: kept when it is used for the first time
    const isRare = /^standalone\/(python|typst|openscad|p5|blockflow)\//.test(f);
    const bytes = fs.readFileSync(path.join(app, f));
    hash.update(f).update(bytes);
    if (!isRare) size += bytes.length;
    if (!isRare) files.push(f.split("/").map(encodeURIComponent).join("/"));
  }
  const worker = `// Written by scripts/offline.mjs. A new version is loaded in the background and takes over when all tabs of the old one are closed.
const PREFIX = "codebude-app-", CACHE = PREFIX + "${hash.digest("hex").slice(0, 16)}", FILES = ${JSON.stringify(files)};
addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "no-cache" }))))));
addEventListener("activate", e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await clients.claim();
})()));
addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const path = e.request.url.split(/[?#]/)[0].slice(registration.scope.length);
  // what the server has in its collection changes at any time: from there, and without a connection what was there before
  if (path.startsWith("asset-library/")) return e.respondWith(caches.open(CACHE).then(c => fetch(e.request).then(answer => {
    if (answer.status === 200 && !e.request.headers.has("range")) e.waitUntil(c.put(e.request, answer.clone()).catch(() => { }));
    return answer;
  }, async problem => await c.match(e.request, { ignoreVary: true }) ?? Promise.reject(problem))));
  // the pages, see routes.js
  const page = e.request.mode !== "navigate" ? null : path === "" || ${PAGES}.test("/" + path) ? "index.html" : path === "projects/" ? "projects/index.html" : null;
  const wanted = page ? new URL(page, registration.scope).href : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(wanted, { ignoreSearch: true, ignoreVary: true })).then(async found => {
    if (found) return found;
    const answer = await fetch(e.request);
    if (/^standalone\\/(python|typst|openscad|p5|blockflow)\\//.test(path) && answer.ok) {
      const copy = answer.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => { }));
    }
    return answer;
  }));
});
`;
  new Function(worker); // a mistake in it would only be noticed without a connection
  fs.writeFileSync(path.join(app, "sw.js"), worker);
  return size;
}

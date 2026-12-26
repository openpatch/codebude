// The addresses of the pages. Each page is loaded by itself; app.js shows what its address says.
//   /   /projects/<id>   and on a server for schools   /classes/<id>   /classes/<id>/tasks/new?from=…&title=…   /tasks/<id>   /submissions/<id>   /admin   /login   /gallery   /gallery/<id>   /studios/<id>   /live/<task>   /live/<task>/<student>   /library   /library/task?path=… or ?from=…&title=…
// Without such a server the files lie in plain folders, where only the pages that exist can have an address: projects/?id=<id>.
// The same list is in packages/server/src/server.js and scripts/offline.mjs.
const ROOT = new URL("./", import.meta.url).href, isServer = !!document.querySelector('meta[name="codebude-server"]');

/** `name`: home, projects, classes, new (a task of the class), tasks, submissions, admin, login, gallery (all, or one project), studios, library, item (a task in it), live (a task while the class works on it), work (`id`: "task/student"). */
export function addressOf(name, id = "", query = null) {
  const path = name === "home" ? "" : name === "admin" || name === "login" || name === "library" || name === "gallery" && !id ? name : name === "item" ? "library/task" : name === "live" || name === "work" ? `live/${id.split("/").map(encodeURIComponent).join("/")}` : name === "new" ? `classes/${encodeURIComponent(id)}/tasks/new` : isServer ? `${name}/${encodeURIComponent(id)}` : `${name}/?id=${encodeURIComponent(id)}`;
  return ROOT + path + (query ? "?" + new URLSearchParams(query) : "");
}

/** { name, id, query }, or null for what is no page of the app. */
export function routeOf(address) {
  const url = new URL(address, ROOT), query = url.searchParams;
  if (!url.href.startsWith(ROOT)) return null;
  const path = url.href.split(/[?#]/)[0].slice(ROOT.length);
  if (path === "" || path === "index.html") return { name: "home", id: "", query };
  if (!isServer) return /^projects\/(index\.html)?$/.test(path) ? { name: "projects", id: query.get("id") ?? "", query } : null;
  if (path === "admin" || path === "login" || path === "gallery" || path === "library") return { name: path, id: "", query };
  const live = /^live\/([\w-]+(\/[\w-]+)?)$/.exec(path);
  if (live) return { name: live[2] ? "work" : "live", id: live[1], query };
  if (path === "library/task") return { name: "item", id: "", query };
  const [, name, id, isNew] = /^(projects|classes|tasks|submissions|gallery|studios)\/([\w-]+)(\/tasks\/new)?$/.exec(path) ?? [];
  return !name || isNew && name !== "classes" ? null : { name: isNew ? "new" : name, id, query };
}

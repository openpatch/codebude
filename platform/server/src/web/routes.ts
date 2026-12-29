import { matchRoutes } from "react-router";

// The bundle sits at the app root, including on static hosts under a prefix.
export const root = new URL(/* @vite-ignore */ "./", import.meta.url);
const server = !!document.querySelector('meta[name="codebude-server"]');
const pages = {
  home: "", projects: "projects/:id", classes: "classes/:id", new: "classes/:id/tasks/new",
  tasks: "tasks/:id", submissions: "submissions/:id", admin: "admin", login: "login",
  gallery: "gallery/:id?", studios: "studios/:id", library: "library", item: "library/task",
  collections: "collections/:id?",
  live: "live/:id", work: "live/:id/:student",
} as const;
type PageName = keyof typeof pages;
export type Route = { name: PageName; id: string; query: URLSearchParams };

export const routes = (Object.keys(pages) as PageName[])
  .filter(name => server || name === "home" || name === "projects")
  .map(name => ({ name, path: !server && name === "projects" ? "projects" : pages[name], caseSensitive: true }));

export function addressOf(name: PageName, id = "", query?: Record<string, string>) {
  if (!server && name === "projects") return new URL("projects/?id=" + encodeURIComponent(id), root).href;
  const [task, student] = id.split("/");
  const path = pages[name].replace("/:id?", id ? "/" + encodeURIComponent(id) : "")
    .replace(":id", encodeURIComponent(task)).replace(":student", encodeURIComponent(student));
  const url = new URL(path, root);
  if (query) url.search = new URLSearchParams(query).toString();
  return url.href;
}

export function routeOf(address: string): Route | null {
  const url = new URL(address, root);
  if (!url.href.startsWith(root.href)) return null;
  const path = url.pathname.slice(root.pathname.length).replace(/(^|\/)index\.html$/, "$1");
  const match = matchRoutes(routes, "/" + path)?.[0];
  if (!match) return null;
  const name = match.route.name, query = url.searchParams;
  const id = !server && name === "projects" ? query.get("id") ?? ""
    : name === "work" ? match.params.id + "/" + match.params.student : match.params.id ?? "";
  return { name, id, query };
}

// The library of each teacher: tasks that belong to no class yet. It is a git repository, so what is changed in the browser and what is pushed are the same thing.
// A task is a folder with a task.md; what is in its folders start, given, tests, template and solution is the project, with the role of the folder.
import { STARTS } from "../shared/project-types.js";
import { Changed, MB, Repositories, blobName, blobs, git, newest, quote } from "./repository.js";

const LARGEST_TASK = 20 * MB;
/** The folder for each role. The first one that has a file counts; a file of the same name in solution/ is what it should become. */
export const FOLDERS = { edit: "start", readonly: "given", hidden: "tests", target: "template", teacher: "solution" };
const ROLES = Object.fromEntries(Object.entries(FOLDERS).map(([role, folder]) => [folder, role]));
/** Types other than java, by the ending of a file that they have. */
const { java, ...TYPES } = STARTS;
/** The same files as in packages/ide/src/files.js. */
export const isText = p => /\.(java|md|markdown|tmx|tsx|txt|csv|tsv|json|xml|html?|css|m?js|yaml|yml|properties|ini|vert|log|tmj|tsj|fnt|atlas|sql|gitignore|py|typ|scad|bib|toml|cfg|sh|ts|jsonl|asm|gpl|blocks|calliope|scratch|frag|glsl)$/i.test(p) && !/\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i.test(p);
/** What programs leave behind. */
const UNWANTED = /(^|\/)(\.git|\.gitkeep|\.DS_Store|\.idea|\.vscode|\.settings|\.project|\.classpath|Thumbs\.db|[^/]*\.class|__pycache__|node_modules)(\/|$)/;

// ---- task.md: a few lines between two ---, then the text for the students
const plain = value => {
  if (/^".*"$/.test(value)) try { return String(JSON.parse(value)); } catch { }
  return /^'.*'$/.test(value) ? value.slice(1, -1).replaceAll("''", "'") : value;
};
const quoted = value => /^[\s"'&*!|>%@`#[\]{}?,-]|: | #|:$|\s$/.test(value) ? JSON.stringify(value) : value;
/** `assets: server, Animals` are the collections that the task offers: `offer`, null for those for everybody. { title, type, libraries, offer, text, more: lines with other names, which are kept } */
export function readAbout(source) {
  const all = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), head = /^---[ \t]*\n([^]*?)(?:^|\n)---[ \t]*(?:\n|$)/.exec(all), found = { title: "", type: "", libraries: undefined, offer: null, more: [] };
  for (const line of head?.[1].split("\n") ?? []) {
    const [, name, value] = /^(title|type|libraries|assets)[ \t]*:[ \t]*(.*?)[ \t]*$/.exec(line) ?? [];
    if (name === "libraries") found.libraries = value.replace(/[[\]"']/g, "").split(/[\s,]+/).filter(l => l && l !== "none");
    else if (name === "assets") {
      const names = plain(value).split(",").map(n => n.trim()).filter(n => n && n !== "none");
      found.offer = { server: names.includes("server"), names: names.filter(n => n !== "server") };
    } else if (name) found[name] = plain(value).trim();
    else if (line.trim()) found.more.push(line);
  }
  let text = (head ? all.slice(head[0].length) : all).replace(/^\n+/, "");
  if (!found.title) {
    // a plain file: its heading is the title
    const heading = /^#[ \t]+(.+?)[ \t]*#*\n*(?:\n|$)/.exec(text);
    if (heading) {
      found.title = heading[1];
      text = text.slice(heading[0].length).replace(/^\n+/, "");
    }
  }
  return { ...found, title: found.title.slice(0, 100), text: text.trimEnd() };
}
export const typeOf = libraries => libraries?.find(l => Object.hasOwn(TYPES, l)) ?? "java";
const writeAbout = ({ title, text, libraries, offer = null, more = [] }) => {
  const type = typeOf(libraries);
  return `---\ntitle: ${quoted(title)}\ntype: ${type}\n${type === "java" && libraries ? `libraries: ${libraries.join(", ") || "none"}\n` : ""}${offer ? `assets: ${quoted([...offer.server ? ["server"] : [], ...offer.names].join(", ") || "none")}\n` : ""}${more.map(l => l + "\n").join("")}---\n\n${text.trimEnd()}\n`;
};

/** "Bienen jagen!" → "bienen-jagen" */
export const slug = title => title.toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss").normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-$/, "") || "task";
/** A folder that can be made in the browser; every computer can have it. */
export const isFolder = p => typeof p === "string" && p.length <= 200 && p.split("/").length <= 6 && p.split("/").every(x => /^[\p{L}\p{N}_](?:[\p{L}\p{N} ._-]*[\p{L}\p{N}_-])?$/u.test(x) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x));

/**
 * What the newest commit has: { commit, entries: Map(path → { name, size }), tasks: Map(path → task) }.
 * A task: { path, title, type, libraries, text, more, version (changes with anything in it), files: [{ path, role, at, name }], solutions: the same for files that another folder has as well, problems: [{ code, file }] }
 */
export async function readTasks(folder, commit) {
  const entries = new Map(), trees = new Map(), tasks = new Map();
  if (!commit) return { commit: null, entries, tasks };
  for (const line of (await git(folder, ["ls-tree", "-r", "-t", "-z", "-l", commit])).toString().split("\0")) {
    const [, mode, name, size, at] = /^(\d+) \w+ ([0-9a-f]+) +(\d+|-)\t([^]*)$/.exec(line) ?? [];
    if (mode === "040000") trees.set(at, name);
    else if (/^100/.test(mode)) entries.set(at, { name, size: Number(size) }); // neither links nor other repositories
  }
  const inside = p => { for (let i = p.lastIndexOf("/"); i > 0; i = p.lastIndexOf("/", i - 1)) if (tasks.has(p.slice(0, i))) return true; };
  for (const at of [...entries.keys()].filter(p => p.endsWith("/task.md") && !UNWANTED.test(p)).sort((a, b) => a.split("/").length - b.split("/").length || (a < b ? -1 : 1))) {
    const p = at.slice(0, -8);
    if (!inside(p)) tasks.set(p, { path: p, version: trees.get(p), files: [], solutions: [], problems: [], found: new Map(), size: 0 });
  }
  for (const [at, { name, size }] of entries) {
    let end = at.indexOf("/");
    while (end > 0 && !tasks.has(at.slice(0, end))) end = at.indexOf("/", end + 1);
    const task = end > 0 && tasks.get(at.slice(0, end)), rest = at.slice(end + 1), cut = rest.indexOf("/"), role = ROLES[rest.slice(0, cut)];
    if (!task || cut < 0 || !Object.hasOwn(ROLES, rest.slice(0, cut)) || UNWANTED.test(rest)) continue;
    task.found.set(rest, { path: rest.slice(cut + 1), role, at, name, size });
  }
  const about = await blobs(folder, [...tasks.keys()].map(p => entries.get(p + "/task.md")).filter(e => e.size <= MB).map(e => e.name));
  for (const task of tasks.values()) {
    const taken = new Map();
    for (const role of Object.keys(FOLDERS)) for (const f of task.found.values()) {
      if (f.role !== role) continue;
      const other = taken.get(f.path);
      if (other && role !== "teacher") task.problems.push({ code: "twice", file: f.at.slice(task.path.length + 1), other: other.at.slice(task.path.length + 1) });
      else if (f.path.length > 300 || f.path.split("/").some(x => x === "..") || (task.size += f.size) > LARGEST_TASK || task.files.length + task.solutions.length >= 2000) {
        if (!task.problems.some(x => x.code === "large")) task.problems.push({ code: "large", file: f.at.slice(task.path.length + 1) });
      } else if (other) task.solutions.push(f);
      else {
        taken.set(f.path, f);
        task.files.push(f);
      }
    }
    const { type, libraries, ...more } = readAbout(about.get(entries.get(task.path + "/task.md").name)?.toString() ?? "");
    if (type && type !== "java" && !Object.hasOwn(TYPES, type)) task.problems.push({ code: "type", file: type });
    const kind = type === "java" || Object.hasOwn(TYPES, type) ? type : Object.keys(TYPES).find(t => task.files.some(f => TYPES[t].test(f.path))) ?? "java";
    if (!task.files.some(f => f.role !== "teacher")) task.problems.push({ code: "empty", file: "start/" });
    delete task.found;
    Object.assign(task, more, { title: more.title || task.path.split("/").at(-1), type: kind, libraries: kind !== "java" ? [kind] : libraries?.filter(l => /^[a-z][\w-]{0,30}$/.test(l)).slice(0, 20) ?? null });
  }
  return { commit, entries, tasks };
}
export class Libraries extends Repositories {
  #known = new Map();
  hook = ["post-receive", "hook.js"];
  changed(user) { this.#known.delete(user); }

  /** See readTasks. Read once after each change: all of them pass through here. */
  read(user) {
    if (!this.#known.has(user)) {
      const reading = (async () => {
        const folder = await this.open(user);
        return readTasks(folder, await newest(folder));
      })();
      this.#known.set(user, reading);
      reading.catch(() => { if (this.#known.get(user) === reading) this.#known.delete(user); });
    }
    return this.#known.get(user);
  }
  /** A task as the app edits it: { path, title, text, libraries, version, problems, roles, files, assets, solution: { files, assets } }, or null. */
  async task(user, wanted) {
    const found = (await this.read(user)).tasks.get(wanted);
    if (!found) return null;
    const { path: at, title, text, libraries, type, offer, version, problems } = found, contents = await blobs(await this.open(user), [...found.files, ...found.solutions].map(f => f.name)), roles = [], start = { files: [], assets: [] }, solution = { files: [], assets: [] };
    for (const f of [...found.files, ...found.solutions]) {
      const { files, assets } = found.solutions.includes(f) ? solution : start;
      const bytes = contents.get(f.name);
      let words = null;
      if (isText(f.path)) try { words = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { }
      if (words !== null) files.push([f.path, words]);
      else assets.push([f.path, { data: bytes.toString("base64") }]);
      if (f.role !== "edit" && files === start.files) roles.push([f.path, f.role]);
    }
    return { path: at, title, text, libraries, type, offer, version, problems: [...problems], roles: Object.fromEntries(roles), files: Object.fromEntries(start.files), assets: Object.fromEntries(start.assets),
      ...found.solutions.length ? { solution: { files: Object.fromEntries(solution.files), assets: Object.fromEntries(solution.assets) } } : {} };
  }

  /**
   * Keeps a task in the folder `to`; `from`: where it was, null for a new one. `version`: what the change was made from, null to overwrite whatever is there.
   * `contents`, `solution`: Map(path in the project → bytes). What else is in the folder stays. Returns the task as `read` has it.
   */
  save(user, author, { from = null, to, version = null, title, text, libraries, offer = null, roles, contents, solution = new Map() }, message) {
    return this.write(user, async () => {
      const { commit, entries, tasks } = await this.read(user), old = from === null ? null : tasks.get(from);
      if (from !== null && !old || old && version && old.version !== version) throw new Changed();
      if (to !== from) {
        const taken = p => entries.has(p) || [...entries.keys()].some(e => e.startsWith(p + "/")), parents = to.split("/").map((_, i, all) => all.slice(0, i + 1).join("/"));
        if (taken(to) || to.startsWith(from + "/") || parents.some(p => tasks.has(p) || entries.has(p))) throw new Error("taken");
      }
      const wanted = new Map(/** @type {[string, Buffer][]} */ ([["task.md", Buffer.from(writeAbout({ title, text, libraries, offer, more: old?.more }))], ...[...contents].map(([p, bytes]) => [`${FOLDERS[roles[p]] ?? FOLDERS.edit}/${p}`, bytes]), ...[...solution].map(([p, bytes]) => [`${FOLDERS.teacher}/${p}`, bytes])]));
      const lines = [];
      if (old && to !== from) lines.push(`R ${quote(from)} ${quote(to)}\n`);
      for (const f of old ? [...old.files, ...old.solutions] : []) if (!wanted.has(f.at.slice(from.length + 1))) lines.push(`D ${quote(to + f.at.slice(from.length))}\n`);
      for (const [p, bytes] of wanted) {
        const known = old && entries.get(`${from}/${p}`);
        if (known && known.name === blobName(bytes, known.name.length)) continue;
        lines.push(`M 100644 inline ${quote(`${to}/${p}`)}\ndata ${bytes.length}\n`, bytes, "\n");
      }
      if (lines.length) await this.commit(user, commit, author, message, lines);
      return (await this.read(user)).tasks.get(to);
    });
  }
  remove(user, author, at, message) {
    return this.write(user, async () => {
      const { commit, tasks } = await this.read(user);
      if (!tasks.has(at)) throw new Changed();
      await this.commit(user, commit, author, message, [`D ${quote(at)}
`]);
    });
  }
}

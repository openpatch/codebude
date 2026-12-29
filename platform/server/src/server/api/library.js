// The library of tasks of a teacher, see ../library.js.
import { hashOf, newId } from "../data.js";
import { isFolder, slug, typeOf } from "../library.js";
import { Changed } from "../repository.js";
import { fromItem, name, no, parse, roles, taskBase, text, times } from "./checks.js";

export function createLibrary({ db, checkSpace, classOf, ownTask, offer, offerOf, keepOffer, withNames, withIds, appFile }) {
  const { libraries } = db;
  const words = (language, de, en) => language === "de" ? de : en;
  const itemOf = async (user, wanted) => {
    if (!libraries.isAvailable) no(503, "git");
    return typeof wanted === "string" && (await libraries.read(user.id)).tasks.get(wanted) || no(404, "missing");
  };
  /** What a task has to do with the library now. A folder that was only moved is found by what is in it. */
  const originOf = (task, tasks) => {
    if (!task.origin) return null;
    const now = tasks?.get(task.origin) ?? [...tasks?.values() ?? []].find(t => t.version === task.version);
    return { path: now?.path ?? task.origin, version: now?.version ?? null, isNewer: !!now && now.version !== task.version, isGone: !!tasks && !now };
  };
  const tasksOf = async user => libraries.isAvailable ? (await libraries.read(user.id)).tasks : null;
  /** A checked project into the library: { title, text, project, roles } to a folder. */
  const intoLibrary = async (user, { from = null, to, version = null, title, text: about, project, roles: r, offer: given = null, language }) => {
    if (!libraries.isAvailable) no(503, "git");
    const bytesOf = ({ files, assets }) => new Map(/** @type {[string, Buffer][]} */ ([...Object.entries(files).map(([p, t]) => [p, Buffer.from(t)]), ...Object.entries(assets).map(([p, a]) => [p, typeof a === "string" ? appFile(a) ?? no(400, "invalid") : Buffer.from(a.data, "base64")])]));
    const contents = bytesOf(project), solution = bytesOf(project.solution ?? { files: {}, assets: {} });
    if (to !== from && !isFolder(to)) no(400, "folder");
    try {
      return await libraries.save(user.id, user, { from, to, version, title, text: about, libraries: project.libraries ?? null, offer: withNames(given), roles: r, contents, solution }, `${title} (${from === null ? words(language, "im Browser angelegt", "made in the browser") : words(language, "im Browser geändert", "changed in the browser")})`);
    } catch (e) {
      if (e instanceof Changed) no(409, "changed");
      if (e.message === "taken") no(409, "folderTaken");
      throw e;
    }
  };
  /** A folder that is still free: "java/bees", "java/bees-2" … */
  const freeFolder = async (user, project, title) => {
    const { entries } = await libraries.read(user.id), first = `${typeOf(project.libraries)}/${slug(title)}`, taken = p => [...entries.keys()].some(e => e === p || e.startsWith(p + "/"));
    let at = first;
    for (let i = 2; taken(at); i++) at = `${first}-${i}`;
    return at;
  };

  const teachers = {
    "GET library": async ({ user }) => {
      if (!libraries.isAvailable) return { isAvailable: false, tasks: [], keys: [] };
      const { tasks } = await libraries.read(user.id), given = db.all("SELECT tasks.id, tasks.origin, tasks.version, classes.name AS className FROM tasks JOIN classes ON classes.id = tasks.class WHERE classes.teacher = ? AND origin NOT NULL ORDER BY tasks.created DESC", user.id);
      const uses = Map.groupBy(given.map(g => ({ task: g.id, className: g.className, ...originOf(g, tasks) })), g => g.path);
      return {
        isAvailable: true, tasks: [...tasks.values()].map(({ path: at, title, type, version, problems }) => ({ path: at, title, type, version, problems, uses: (uses.get(at) ?? []).map(({ task, className, isNewer }) => ({ task, className, isNewer })) })),
        keys: db.all("SELECT id, name, created, used FROM keys WHERE user = ? ORDER BY created DESC", user.id),
      };
    },
    "GET library/task": async ({ user, query }) => {
      await itemOf(user, query.get("path"));
      const task = await libraries.task(user.id, query.get("path")), { offer: given, missing } = withIds(user, task.offer);
      return { ...task, offer: given, problems: [...task.problems, ...missing.map(n => ({ code: "collection", file: n }))] };
    },
    /** `from`: where the task was, null for a new one; `path`: where it goes, empty for a folder named after the title; `version`: what was changed, null to overwrite. */
    "PUT library/task": async ({ user, body }) => {
      const project = taskBase(body), title = text(body.title, 100, "name"), from = body.from ? (await itemOf(user, body.from)).path : null;
      const to = String(body.path ?? "").trim().replace(/^\/+|\/+$/g, "") || from || (libraries.isAvailable ? await freeFolder(user, project, title) : "");
      const kept = await intoLibrary(user, { from, to, version: from !== null && body.version ? String(body.version) : null, title, text: String(body.text ?? "").slice(0, 100000), project, roles: parse(roles(body.roles, { ...project.files, ...project.assets })), offer: offer(user, body.offer), language: body.language });
      // the tasks of classes go on belonging to it
      if (from !== null && from !== to) db.run("UPDATE tasks SET origin = ? WHERE origin = ? AND class IN (SELECT id FROM classes WHERE teacher = ?)", to, from, user.id);
      return { path: kept.path, version: kept.version };
    },
    "DELETE library/task": async ({ user, query }) => {
      const item = await itemOf(user, query.get("path"));
      await libraries.remove(user.id, user, item.path, `${item.title} (${words(query.get("language"), "im Browser gelöscht", "deleted in the browser")})`);
      return {};
    },
    /** A task of the library for some classes: { path, classes, start, due, published }. */
    "POST library/assign": async ({ user, body }) => {
      const item = await itemOf(user, body.path), [start, due] = times(body), rows = Array.isArray(body.classes) && body.classes.length && body.classes.length <= 50 ? body.classes.map(c => classOf(user, c)) : no(400, "noClass");
      const full = await libraries.task(user.id, item.path), { title, text: about, version, roles: r } = full, packed = await db.pack(fromItem(full));
      return db.all_or_nothing(() => {
        checkSpace(user, packed);
        db.keep(packed);
        return rows.map(row => {
          const task = newId();
          db.run("INSERT INTO tasks (id, class, title, text, start, due, published, base, roles, created, origin, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", task, row.id, title, about, start, due, +!!body.published, packed.hash, JSON.stringify(r), Date.now(), item.path, version);
          keepOffer(task, withIds(user, full.offer).offer);
          return { id: task, class: row.id };
        });
      });
    },
    /** What the library has by now, for a task of a class. The times stay, and what students have written. */
    "POST tasks/:id/update": async ({ user, id }) => {
      const task = ownTask(user, id), origin = originOf(task, await tasksOf(user)), item = origin?.version ? await libraries.task(user.id, origin.path) : no(404, "missing"), packed = await db.pack(fromItem(item));
      db.all_or_nothing(() => {
        checkSpace(user, packed);
        db.keep(packed);
        db.run("UPDATE tasks SET title = ?, text = ?, base = ?, roles = ?, origin = ?, version = ? WHERE id = ?", item.title, item.text, packed.hash, JSON.stringify(item.roles), item.path, item.version, id);
        keepOffer(id, withIds(user, item.offer).offer);
      });
      return {};
    },
    /** A task of a class goes into the library, or back to where it came from. `isForced`: also over what has changed there. */
    "POST tasks/:id/library": async ({ user, id, body }) => {
      if (!libraries.isAvailable) no(503, "git");
      const task = ownTask(user, id), origin = originOf(task, await tasksOf(user)), project = await db.content(task.base), from = origin?.version ? origin.path : null;
      const kept = await intoLibrary(user, { from, to: from ?? await freeFolder(user, project, task.title), version: from !== null && !body.isForced ? task.version : null, title: task.title, text: task.text, project, roles: parse(task.roles), offer: offerOf(task), language: body.language });
      db.run("UPDATE tasks SET origin = ?, version = ? WHERE id = ?", kept.path, kept.version, id);
      return { path: kept.path };
    },
    /** What git logs in with, for the library and the collections. */
    "GET keys": ({ user }) => libraries.isAvailable ? db.all("SELECT id, name, created, used FROM keys WHERE user = ? ORDER BY created DESC", user.id) : no(503, "git"),
    /** What git asks for as a password. It is shown once. */
    "POST keys": ({ user, body }) => {
      if (db.get("SELECT count(*) AS n FROM keys WHERE user = ?", user.id).n >= 50) no(400, "invalid");
      const key = `cb-${newId()}${newId()}`, row = { id: newId(), name: name(body.name) };
      db.run("INSERT INTO keys VALUES (?, ?, ?, ?, ?, NULL)", row.id, user.id, row.name, hashOf(key), Date.now());
      return { ...row, key };
    },
    "DELETE keys/:id": ({ user, id }) => db.run("DELETE FROM keys WHERE id = ? AND user = ?", id, user.id) ? {} : no(404, "missing"),
  };
  return { originOf, tasksOf, routes: { teachers } };
}

// The projects of whoever is logged in, and their versions.
import { hashOf, newId } from "../data.js";
import { base, changes, forStudent, id, name, no, parse, time } from "./checks.js";

const AUTOMATIC = 30;
/** The name of a version that another device had written. The app has words for it. */
const OTHER = "@other";

export function createProjects({ db, checkSpace, taskFor, projectOf }) {
  /** Changes whenever what a project began with changes. */
  const baseOf = row => {
    const task = row.task && db.get("SELECT base, roles FROM tasks WHERE id = ?", row.task);
    return task ? hashOf(task.base + task.roles) : row.base;
  };
  const fullProject = async row => {
    const task = row.task && db.get("SELECT * FROM tasks WHERE id = ?", row.task), kept = await db.content(task ? task.base : row.base);
    return { id: row.id, name: task ? task.title : row.name, task: row.task, time: row.time, rev: row.rev, base: baseOf(row), changes: await db.content(row.changes), ...task ? forStudent(kept, parse(task.roles)) : { ...kept, roles: {} } };
  };
  const addVersion = (user, project, hash, versionName, at = Date.now()) => {
    const list = db.all("SELECT * FROM versions WHERE user = ? AND project = ? ORDER BY time DESC, rowid DESC", user.id, project);
    if (list.length && list[0].changes === hash) {
      if (versionName) db.run("UPDATE versions SET name = ? WHERE id = ?", versionName, list[0].id);
      return;
    }
    db.run("INSERT INTO versions VALUES (?, ?, ?, ?, ?, ?)", newId(), user.id, project, versionName, at, hash);
    for (const v of list.filter(v => !v.name || v.name === OTHER).slice(AUTOMATIC - 1)) db.run("DELETE FROM versions WHERE id = ?", v.id);
  };
  /** Works on this task become projects of their own, without what students were not to see. */
  const freeWorks = async tasks => {
    const jobs = [];
    for (const task of tasks) {
      const { files, assets, libraries: l } = await db.content(task.base), r = parse(task.roles), mine = o => Object.fromEntries(Object.entries(o).filter(([p]) => !["teacher", "hidden", "target"].includes(r[p])));
      const packed = await db.pack({ files: mine(files), assets: mine(assets), ...l ? { libraries: l } : {} });
      jobs.push(() => {
        db.keep(packed);
        db.run("UPDATE projects SET task = NULL, base = ?, name = ?, rev = rev + 1 WHERE task = ?", packed.hash, task.title, task.id);
      });
    }
    return () => { for (const job of jobs) job(); };
  };

  const users = {
    "GET projects": ({ user }) => db.all("SELECT projects.id, coalesce(tasks.title, projects.name) AS name, projects.task, projects.time, projects.rev, projects.base, tasks.base AS taskBase, tasks.roles FROM projects LEFT JOIN tasks ON tasks.id = projects.task WHERE projects.user = ?", user.id)
      .map(({ taskBase, roles: r, ...p }) => ({ ...p, base: p.task ? hashOf(taskBase + r) : p.base })),
    "GET projects/:id": ({ user, id }) => fullProject(projectOf(user, id)),
    "PUT projects/:id": async ({ user, id: wanted, body }) => {
      id(wanted);
      const task = body.task && !db.get("SELECT 1 FROM projects WHERE user = ? AND id = ?", user.id, wanted) ? taskFor(user, body.task) : null, n = name(body.name), at = time(body.time), packed = await db.pack(changes(body.changes)), first = body.base ? await db.pack(base(body.base)) : null;
      const { row, isTheirs } = db.all_or_nothing(() => {
        checkSpace(user, packed);
        const old = db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, wanted), hash = db.keep(packed);
        if (!old) {
          if (!task && !first) no(404, "missing");
          if (db.get("SELECT count(*) AS n FROM projects WHERE user = ?", user.id).n >= 1000) no(413, "space");
          db.run("INSERT INTO projects (id, user, task, name, base, changes, time, rev, received) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)", wanted, user.id, task?.id ?? null, n, task ? null : db.keep(first), hash, at, Date.now());
          return { row: db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, wanted) };
        }
        // two devices: the later one wins, and what the other had written becomes a version
        const isConflict = old.rev !== body.rev && old.changes !== hash, isTheirs = isConflict && old.time > at;
        if (isConflict) addVersion(user, wanted, isTheirs ? hash : old.changes, OTHER, isTheirs ? at : old.time);
        if (!isTheirs) db.run("UPDATE projects SET name = ?, base = ?, changes = ?, time = ?, rev = rev + 1, received = ? WHERE user = ? AND id = ?", n, first && !old.task ? db.keep(first) : old.base, hash, at, old.changes === hash ? old.received : Date.now(), user.id, wanted);
        return { row: db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, wanted), isTheirs };
      });
      return { rev: row.rev, base: baseOf(row), ...isTheirs ? { project: await fullProject(row) } : {} };
    },
    "DELETE projects/:id": ({ user, id }) => {
      projectOf(user, id);
      db.run("DELETE FROM projects WHERE user = ? AND id = ?", user.id, id);
      return {};
    },
    "GET projects/:id/versions": ({ user, id }) => {
      projectOf(user, id);
      return Promise.all(db.all("SELECT id, name, time, changes FROM versions WHERE user = ? AND project = ? ORDER BY time DESC, rowid DESC", user.id, id).map(async v => ({ ...v, changes: await db.content(v.changes) })));
    },
    "POST projects/:id/versions": async ({ user, id, body }) => {
      projectOf(user, id);
      const packed = await db.pack(changes(body.changes)), n = body.name ? name(body.name) : null;
      db.all_or_nothing(() => {
        checkSpace(user, packed);
        projectOf(user, id);
        addVersion(user, id, db.keep(packed), n, time(body.time));
      });
      return {};
    },
    "DELETE versions/:id": ({ user, id }) => {
      db.run("DELETE FROM versions WHERE user = ? AND id = ?", user.id, id);
      return {};
    },
  };
  return { freeWorks, routes: { users } };
}

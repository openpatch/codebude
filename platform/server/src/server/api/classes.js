// Classes and who is in them.
import { newCode, newId } from "../data.js";
import { newPseudonym } from "../pseudonyms.js";
import { counts, forStudent, id, name, no, parse } from "./checks.js";

export function createClasses({ db, classOf, loginCode, isFree, addUser, freeWorks, originOf, tasksOf }) {
  const memberOf = (row, wanted) => db.get("SELECT users.* FROM users JOIN members ON members.user = users.id WHERE members.class = ? AND users.id = ? AND users.role = 'student'", row.id, id(wanted)) ?? no(404, "missing");

  const users = {
    "GET classes": ({ user }) => user.role === "student"
      ? db.all("SELECT classes.id, classes.name, users.name AS teacher FROM classes JOIN members ON members.class = classes.id JOIN users ON users.id = classes.teacher WHERE members.user = ? ORDER BY classes.created DESC", user.id).map(c => ({
        ...c, tasks: db.all(`SELECT id, title, due, (SELECT time FROM projects WHERE task = tasks.id AND user = ?1) AS begun, (SELECT state FROM submissions WHERE task = tasks.id AND user = ?1 ORDER BY time DESC, rowid DESC LIMIT 1) AS state
          FROM tasks WHERE class = ?2 AND published = 1 AND (start IS NULL OR start <= ?3) ORDER BY due IS NULL, due, created`, user.id, c.id, Date.now()),
      }))
      : db.all(`SELECT id, name, code, open, (SELECT count(*) FROM members WHERE class = classes.id) AS students, (SELECT count(*) FROM tasks WHERE class = classes.id) AS tasks,
          (SELECT count(*) FROM submissions AS s JOIN tasks ON tasks.id = s.task WHERE tasks.class = classes.id AND s.state = 'new' AND NOT EXISTS (SELECT 1 FROM submissions AS n WHERE n.task = s.task AND n.user = s.user AND n.rowid > s.rowid)) AS waiting
          FROM classes WHERE teacher = ? ORDER BY created DESC`, user.id),
  };
  const teachers = {
    "POST classes": ({ user, body }) => {
      const row = { id: newId(), name: name(body.name) };
      let code;
      do code = newCode(6); while (db.get("SELECT 1 FROM classes WHERE code = ?", code));
      db.run("INSERT INTO classes VALUES (?, ?, ?, ?, 1, ?)", row.id, row.name, user.id, code, Date.now());
      return row;
    },
    "PATCH classes/:id": ({ user, id, body }) => {
      const row = classOf(user, id);
      db.run("UPDATE classes SET name = ?, open = ?, code = ? WHERE id = ?", body.name === undefined ? row.name : name(body.name), +(body.open ?? row.open), body.code ? newCode(6) : row.code, id);
      return {};
    },
    "GET classes/:id": async ({ user, id }) => {
      const row = classOf(user, id), known = db.get("SELECT 1 FROM tasks WHERE class = ? AND origin NOT NULL", id) ? await tasksOf(user) : null;
      return {
        id, name: row.name, code: row.code, open: !!row.open,
        students: db.all("SELECT users.id, users.name, users.seen, users.fresh FROM users JOIN members ON members.user = users.id WHERE members.class = ? ORDER BY users.folded", id).map(s => ({ ...s, fresh: !!s.fresh })),
        tasks: db.all("SELECT id, title, start, due, published, origin, version FROM tasks WHERE class = ? ORDER BY created DESC, rowid DESC", id).map(({ origin, version, ...t }) => ({ ...t, published: !!t.published, isNewer: !!originOf({ origin, version }, known)?.isNewer })),
        works: db.all("SELECT projects.task, projects.user, projects.time FROM projects JOIN tasks ON tasks.id = projects.task WHERE tasks.class = ?", id),
        submissions: db.all(`SELECT s.id, s.task, s.user, s.time, s.state, s.results, s.checked, tasks.due FROM submissions AS s JOIN tasks ON tasks.id = s.task
          WHERE tasks.class = ? AND NOT EXISTS (SELECT 1 FROM submissions AS n WHERE n.task = s.task AND n.user = s.user AND n.rowid > s.rowid)`, id)
          .map(({ due, results: r, checked, ...s }) => ({ ...s, late: !!due && s.time > due, results: counts(checked ?? r), isChecked: !!checked })),
      };
    },
    /** `accounts`: also the students who are in no other class. */
    "DELETE classes/:id": async ({ user, id, query }) => {
      classOf(user, id);
      const free = await freeWorks(db.all("SELECT * FROM tasks WHERE class = ?", id));
      db.all_or_nothing(() => {
        if (query.get("accounts")) db.run("DELETE FROM users WHERE role = 'student' AND id IN (SELECT user FROM members WHERE class = ?1) AND id NOT IN (SELECT user FROM members WHERE class <> ?1)", id);
        free();
        db.run("DELETE FROM classes WHERE id = ?", id);
      });
      return {};
    },
    /** Everything the students of a class have handed in, for the teacher's own files. */
    "GET classes/:id/submissions": async ({ user, id }) => {
      classOf(user, id);
      const list = db.all("SELECT s.*, users.id AS studentId, users.name AS student, tasks.title FROM submissions AS s JOIN tasks ON tasks.id = s.task JOIN users ON users.id = s.user WHERE tasks.class = ? ORDER BY s.time", id), out = [];
      for (const s of list) out.push({ user: s.studentId, student: s.student, task: s.title, time: s.time, state: s.state, results: counts(s.checked ?? s.results), feedback: parse(s.feedback), ...forStudent(await db.content(s.base), parse(s.roles)), changes: await db.content(s.changes) });
      return out;
    },
    "POST classes/:id/students": async ({ user, id, body }) => {
      classOf(user, id);
      if (!Number.isInteger(body.count) || body.count < 1 || body.count > 100) no(400, "invalid");
      const list = await Promise.all(Array.from({ length: body.count }, loginCode));
      return db.all_or_nothing(() => list.map(s => {
        const person = addUser(newPseudonym(isFree, body.language), "student", s.hash, true);
        db.run("INSERT INTO members VALUES (?, ?)", id, person.id);
        return { id: person.id, name: person.name, code: s.code };
      }));
    },
    "POST classes/:id/students/:other/code": async ({ user, id, other }) => {
      const person = memberOf(classOf(user, id), other), { code, hash } = await loginCode();
      db.all_or_nothing(() => {
        db.run("UPDATE users SET password = ?, fresh = 1 WHERE id = ?", hash, person.id);
        db.run("DELETE FROM sessions WHERE user = ?", person.id);
      });
      return { id: person.id, name: person.name, code };
    },
    /** Out of the class; an account without any class goes with everything in it. */
    "DELETE classes/:id/students/:other": ({ user, id, other }) => {
      const person = memberOf(classOf(user, id), other);
      db.all_or_nothing(() => {
        db.run("DELETE FROM members WHERE class = ? AND user = ?", id, person.id);
        db.run("UPDATE exhibits SET class = NULL WHERE class = ? AND user = ?", id, person.id);
        if (!db.get("SELECT 1 FROM members WHERE user = ?", person.id)) db.run("DELETE FROM users WHERE id = ?", person.id);
      });
      return {};
    },
  };
  return { routes: { users, teachers } };
}

// What only admins do: teachers, settings of the server, backups.
import fs from "node:fs";
import path from "node:path";
import { hashPassword, newCode, newId } from "../data.js";
import { id, name, no } from "./checks.js";

export function createAdmin({ db, isFree, addUser }) {
  const { libraries } = db;
  const teacherOf = wanted => db.get("SELECT * FROM users WHERE id = ? AND role <> 'student'", id(wanted)) ?? no(404, "missing");

  const admins = {
    "GET admin": () => ({
      name: db.setting("name", ""), months: db.setting("months", 0),
      teachers: db.all("SELECT id, name, role, seen, fresh, (SELECT count(*) FROM classes WHERE teacher = users.id) AS classes FROM users WHERE role <> 'student' ORDER BY folded").map(t => ({ ...t, fresh: !!t.fresh })),
      students: db.get("SELECT count(*) AS n FROM users WHERE role = 'student'").n, size: fs.statSync(path.join(db.folder, "codebude.sqlite")).size,
    }),
    "PATCH admin": ({ body }) => {
      if (body.name !== undefined) db.set("name", String(body.name).trim().slice(0, 80));
      if (body.months !== undefined) db.set("months", [0, 6, 12, 24, 36].includes(body.months) ? body.months : no(400, "invalid"));
      return {};
    },
    "POST admin/teachers": async ({ body }) => {
      const n = name(body.name), first = newCode(10), hash = await hashPassword(first);
      if (!isFree(n)) no(409, "taken");
      addUser(n, "teacher", hash, true);
      return { name: n, password: first };
    },
    "POST admin/teachers/:id/password": async ({ id }) => {
      const person = teacherOf(id), first = newCode(10), hash = await hashPassword(first);
      db.all_or_nothing(() => {
        db.run("UPDATE users SET password = ?, fresh = 1 WHERE id = ?", hash, person.id);
        db.run("DELETE FROM sessions WHERE user = ?", person.id);
        db.run("DELETE FROM keys WHERE user = ?", person.id);
      });
      return { name: person.name, password: first };
    },
    "DELETE admin/teachers/:id": async ({ user, id }) => {
      const person = teacherOf(id);
      if (person.id === user.id) no(400, "yourself");
      if (db.get("SELECT 1 FROM classes WHERE teacher = ?", person.id)) no(409, "classes");
      await db.collections.leave(person.id);
      db.run("DELETE FROM users WHERE id = ?", person.id);
      libraries.forget(person.id);
      db.assets.forget(person.id);
      return {};
    },
    "GET admin/backup": async () => {
      const file = path.join(db.folder, `download-${newId()}.sqlite`);
      await db.backup(file);
      return { file, name: `codebude-${new Date().toISOString().slice(0, 10)}.sqlite` };
    },
  };
  return { routes: { admins } };
}

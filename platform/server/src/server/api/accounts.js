// Who somebody is: logging in, joining, passwords.
import { hashCode, hashOf, hashPassword, isPassword, newCode, newId, newSalt } from "../data.js";
import { newPseudonym } from "../pseudonyms.js";
import { HOUR, folded, name, no, password } from "./checks.js";

export function createAccounts({ db, attempts, setupCode }) {
  const userOf = row => ({ id: row.id, name: row.name, role: row.role, fresh: !!row.fresh && row.role !== "student" });
  const info = () => ({ name: db.setting("name", "") });
  const startSession = (user, stay) => {
    const token = newId() + newId(), ends = Date.now() + (stay ? 90 * 24 : 12) * HOUR;
    db.run("INSERT INTO sessions VALUES (?, ?, ?)", hashOf(token), user.id, ends);
    db.run("UPDATE users SET seen = ? WHERE id = ?", Date.now(), user.id);
    return { answer: { user: userOf(user), server: info() }, cookie: { token, stay } };
  };
  if (!db.setting("salt")) db.set("salt", newSalt());
  const plain = code => String(code ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
  /** What a student logs in with: "abcd-efgh". Only its hash is kept. */
  const loginCode = async () => {
    const code = newCode(8);
    return { code: `${code.slice(0, 4)}-${code.slice(4)}`, hash: await hashCode(code, db.setting("salt")) };
  };
  const isFree = n => !db.get("SELECT 1 FROM users WHERE folded = ?", folded(n));
  /** Hashing takes a while: check the name again afterwards. */
  const addUser = (n, role, hash, fresh) => {
    const user = { id: newId(), name: n, role, fresh: +fresh }, now = Date.now();
    db.run("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?)", user.id, n, folded(n), role, hash, +fresh, now, now);
    return user;
  };
  const codeOf = value => db.get("SELECT * FROM classes WHERE code = ? AND open = 1", String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")) ?? no(404, "code");

  const anyone = {
    "GET me": ({ user }) => ({ user: user && userOf(user), server: info(), setup: !db.get("SELECT 1 FROM users") }),
    "POST setup": async ({ body }) => {
      if (!setupCode || db.get("SELECT 1 FROM users")) no(404, "missing");
      const isRight = attempts.start([["setup", 20]]);
      if (String(body.code ?? "").trim() !== setupCode) no(403, "setup");
      isRight();
      const n = name(body.name), hash = await hashPassword(password(body.password));
      return startSession(db.all_or_nothing(() => {
        if (db.get("SELECT 1 FROM users")) no(404, "missing");
        db.set("name", String(body.school ?? "").trim().slice(0, 80));
        return addUser(n, "admin", hash, false);
      }), false);
    },
    "POST login": async ({ body, address }) => {
      if (body.code !== undefined) {
        // a whole school may come from one address; 200 wrong codes of 31^8 in ten minutes are no danger
        const isRight = attempts.start([[`code ${address}`, 200]]);
        const student = db.get("SELECT * FROM users WHERE role = 'student' AND password = ?", await hashCode(plain(body.code), db.setting("salt")));
        if (!student) no(403, "loginCode");
        isRight();
        db.run("UPDATE users SET fresh = 0 WHERE id = ?", student.id);
        return startSession(student, !!body.stay);
      }
      const n = folded(String(body.name ?? "").replace(/\s+/g, " ").trim()).slice(0, 80), isRight = attempts.start([[`${address} ${n}`, 10], [`name ${n}`, 60], [`address ${address}`, 200]]);
      const user = db.get("SELECT * FROM users WHERE folded = ? AND role <> 'student'", n);
      if (!await isPassword(String(body.password ?? "").slice(0, 200), user?.password)) no(403, "login");
      isRight();
      return startSession(user, !!body.stay);
    },
    "POST logout": ({ token }) => {
      if (token) db.run("DELETE FROM sessions WHERE hash = ?", hashOf(token));
      return { answer: {}, cookie: { token: "" } };
    },
    /** With the code of a class: a new account, or one more class for the own one. */
    "POST join": async ({ body, user, address }) => {
      const isRight = attempts.start([[`join ${address}`, 60]]), row = codeOf(body.code);
      isRight();
      const enter = person => {
        if (db.get("SELECT count(*) AS n FROM members WHERE class = ?", row.id).n >= 300) no(400, "full");
        db.run("INSERT OR IGNORE INTO members VALUES (?, ?)", row.id, person.id);
      };
      if (user) {
        if (user.role !== "student") no(400, "teacher");
        enter(user);
        return { class: row.name };
      }
      // no name is asked for, and one that is sent is not looked at
      const { code, hash } = await loginCode(), entered = startSession(db.all_or_nothing(() => {
        const person = addUser(newPseudonym(isFree, body.language), "student", hash, false);
        enter(person);
        return person;
      }), !!body.stay);
      return { ...entered, answer: { ...entered.answer, code } };
    },
  };
  const teachers = {
    "POST password": async ({ user, body, address, token }) => {
      const isRight = attempts.start([[`${address} ${folded(user.name)}`, 10]]);
      if (!await isPassword(String(body.old ?? "").slice(0, 200), user.password)) no(403, "login");
      isRight();
      const hash = await hashPassword(password(body.password));
      if (body.password === body.old) no(400, "same");
      db.all_or_nothing(() => {
        db.run("UPDATE users SET password = ?, fresh = 0 WHERE id = ?", hash, user.id);
        db.run("DELETE FROM sessions WHERE user = ? AND hash <> ?", user.id, hashOf(token));
      });
      return {};
    },
  };
  return { loginCode, isFree, addUser, routes: { anyone, teachers } };
}

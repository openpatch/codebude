// What the server keeps: one SQLite file. Contents (files, changes) lie once each, packed, under their hash.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { Libraries } from "./library.js";

const pack = promisify(gzip), unpack = promisify(gunzip), derive = promisify(scrypt);
export const hashOf = text => createHash("sha256").update(text).digest("base64url");
export const newId = () => randomBytes(12).toString("base64url");
/** Letters and digits that cannot be mixed up on paper. */
export const newCode = length => Array.from({ length }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password.normalize("NFKC"), salt, 32, COST)).toString("base64url")}`;
}
/** Students have only a code. It is found by its hash, so all codes of a server share one salt; `scrypt` keeps a stolen file from being guessed quickly. */
export const hashCode = async (code, salt) => "code." + (await derive(code, Buffer.from(salt, "base64url"), 32, COST)).toString("base64url");
export const newSalt = () => randomBytes(16).toString("base64url");
const NOBODY = `${"A".repeat(22)}.${"A".repeat(43)}`;
/** Takes as long for a name that does not exist, so that names cannot be guessed. */
export async function isPassword(password, kept) {
  const [salt, key] = (kept ?? NOBODY).split(".").map(x => Buffer.from(x, "base64url"));
  return timingSafeEqual(await derive(password.normalize("NFKC"), salt, 32, COST), key) && !!kept;
}

const SCHEMA = [`
  CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE blobs (hash TEXT PRIMARY KEY, data BLOB NOT NULL);
  CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, folded TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
    password TEXT NOT NULL, fresh INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL);
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, ends INTEGER NOT NULL);
  CREATE INDEX sessions_user ON sessions (user);
  CREATE TABLE classes (id TEXT PRIMARY KEY, name TEXT NOT NULL, teacher TEXT NOT NULL REFERENCES users, code TEXT NOT NULL UNIQUE, open INTEGER NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE members (class TEXT NOT NULL REFERENCES classes ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, PRIMARY KEY (class, user));
  CREATE INDEX members_user ON members (user);
  CREATE TABLE tasks (id TEXT PRIMARY KEY, class TEXT NOT NULL REFERENCES classes ON DELETE CASCADE, title TEXT NOT NULL, text TEXT NOT NULL, due INTEGER, published INTEGER NOT NULL,
    base TEXT NOT NULL, roles TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE INDEX tasks_class ON tasks (class);
  CREATE TABLE projects (id TEXT NOT NULL, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, task TEXT REFERENCES tasks, name TEXT NOT NULL, base TEXT, changes TEXT,
    time INTEGER NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY (user, id));
  CREATE UNIQUE INDEX projects_task ON projects (user, task) WHERE task IS NOT NULL;
  CREATE TABLE versions (id TEXT PRIMARY KEY, user TEXT NOT NULL, project TEXT NOT NULL, name TEXT, time INTEGER NOT NULL, changes TEXT,
    FOREIGN KEY (user, project) REFERENCES projects (user, id) ON DELETE CASCADE);
  CREATE INDEX versions_project ON versions (user, project);
  CREATE TABLE submissions (id TEXT PRIMARY KEY, task TEXT NOT NULL REFERENCES tasks ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, time INTEGER NOT NULL,
    base TEXT NOT NULL, roles TEXT NOT NULL, changes TEXT, results TEXT, checked TEXT, state TEXT NOT NULL CHECK (state IN ('new', 'returned', 'accepted')), feedback TEXT, answered INTEGER);
  CREATE INDEX submissions_task ON submissions (task, user, time);
  CREATE INDEX submissions_user ON submissions (user);
`, `
  ALTER TABLE tasks ADD COLUMN start INTEGER;
`, `
  -- what people show each other: a copy of a project, seen by others only as "accepted"
  CREATE TABLE exhibits (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, project TEXT NOT NULL, task TEXT, name TEXT NOT NULL, text TEXT NOT NULL, picture TEXT, content TEXT NOT NULL,
    time INTEGER NOT NULL, state TEXT NOT NULL CHECK (state IN ('new', 'returned', 'accepted')), note TEXT, teacher TEXT REFERENCES users ON DELETE SET NULL);
  CREATE INDEX exhibits_user ON exhibits (user, project);
  CREATE INDEX exhibits_state ON exhibits (state, time);
  CREATE TABLE studios (id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, teacher TEXT REFERENCES users ON DELETE SET NULL, created INTEGER NOT NULL, password TEXT);
  -- who has entered the password of a studio
  CREATE TABLE opened (studio TEXT NOT NULL REFERENCES studios ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, PRIMARY KEY (studio, user));
  CREATE TABLE shown (studio TEXT NOT NULL REFERENCES studios ON DELETE CASCADE, exhibit TEXT NOT NULL REFERENCES exhibits ON DELETE CASCADE, PRIMARY KEY (studio, exhibit));
  CREATE INDEX shown_exhibit ON shown (exhibit);
`, `
  -- "new" is seen by the class, in its studio (a teacher has decided about it if there is one); "accepted" now by everybody, also without an account:
  -- so what was accepted before that waits for a new decision
  ALTER TABLE exhibits ADD COLUMN class TEXT REFERENCES classes ON DELETE SET NULL;
  UPDATE exhibits SET class = coalesce((SELECT class FROM tasks WHERE tasks.id = exhibits.task), (SELECT min(class) FROM members WHERE members.user = exhibits.user));
  UPDATE exhibits SET state = 'new', teacher = NULL WHERE state = 'accepted';
  CREATE INDEX exhibits_class ON exhibits (class);
`, `
  -- where the comments are in the student's code by now, and which ones are done: { id: { file, line, code, isDone } }
  ALTER TABLE submissions ADD COLUMN marks TEXT;
`, `
  -- the folder in the teacher's library that a task was made from, and which version of it
  ALTER TABLE tasks ADD COLUMN origin TEXT;
  ALTER TABLE tasks ADD COLUMN version TEXT;
  -- what git logs in with, instead of the password
  CREATE TABLE keys (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, used INTEGER);
  CREATE INDEX keys_user ON keys (user);
  -- only in backups: the libraries, which lie in folders of their own otherwise
  CREATE TABLE bundles (user TEXT PRIMARY KEY, data BLOB NOT NULL);
`, `
  -- for the live view of a task: when the last change came in, by the server's clock, and the last run of the tests: { passed, all, at }
  ALTER TABLE projects ADD COLUMN received INTEGER;
  ALTER TABLE projects ADD COLUMN progress TEXT;
`];

export class Data {
  #statements = new Map();
  constructor(folder) {
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    this.folder = folder;
    this.database = new DatabaseSync(path.join(folder, "codebude.sqlite"));
    this.database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;");
    const { user_version: version } = this.get("PRAGMA user_version");
    if (version > SCHEMA.length) throw new Error("These data belong to a newer version of Codebude");
    for (let i = version; i < SCHEMA.length; i++) this.all_or_nothing(() => this.database.exec(`${SCHEMA[i]}; PRAGMA user_version = ${i + 1};`));
    this.libraries = new Libraries(path.join(folder, "libraries"));
    // the file is a backup that has been put in place
    if (this.libraries.isAvailable) for (const { user, data } of this.all("SELECT * FROM bundles")) {
      this.libraries.restore(user, data);
      this.run("DELETE FROM bundles WHERE user = ?", user);
    }
  }

  #prepare(sql) {
    let s = this.#statements.get(sql);
    if (!s) this.#statements.set(sql, s = this.database.prepare(sql));
    return s;
  }
  get(sql, ...values) { return this.#prepare(sql).get(...values); }
  all(sql, ...values) { return this.#prepare(sql).all(...values); }
  run(sql, ...values) { return this.#prepare(sql).run(...values).changes; }
  /** `job` must not wait for anything. */
  all_or_nothing(job) {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = job();
      this.database.exec("COMMIT");
      return result;
    } catch (e) {
      this.database.exec("ROLLBACK");
      throw e;
    }
  }

  setting(name, otherwise = null) { return JSON.parse(this.get("SELECT value FROM settings WHERE name = ?", name)?.value ?? "null") ?? otherwise; }
  set(name, value) { this.run("INSERT INTO settings VALUES (?, ?) ON CONFLICT DO UPDATE SET value = excluded.value", name, JSON.stringify(value)); }

  /** Packs a value; `keep` it in the same transaction as what refers to it. */
  async pack(value) {
    if (value === null || value === undefined) return null;
    const text = JSON.stringify(value);
    return { hash: hashOf(text), data: await pack(text) };
  }
  keep(packed) {
    if (packed) this.run("INSERT OR IGNORE INTO blobs VALUES (?, ?)", packed.hash, packed.data);
    return packed?.hash ?? null;
  }
  async content(hash) {
    if (!hash) return null;
    const row = this.get("SELECT data FROM blobs WHERE hash = ?", hash);
    return row ? JSON.parse(await unpack(row.data)) : null;
  }

  /** Bytes of everything a person keeps. */
  spaceOf(user) {
    return this.get(`SELECT coalesce(sum(length(data)), 0) AS size FROM blobs WHERE hash IN (
      SELECT base FROM projects WHERE user = ?1 UNION SELECT changes FROM projects WHERE user = ?1 UNION SELECT changes FROM versions WHERE user = ?1 UNION SELECT changes FROM submissions WHERE user = ?1 UNION SELECT content FROM exhibits WHERE user = ?1
      UNION SELECT base FROM tasks WHERE class IN (SELECT id FROM classes WHERE teacher = ?1))`, user).size;
  }

  /** One consistent file with everything, also while others write. */
  async backup(file) {
    const bundles = await this.libraries.bundles();
    fs.rmSync(file, { force: true });
    this.database.prepare("VACUUM INTO ?").run(file);
    fs.chmodSync(file, 0o600);
    const copy = new DatabaseSync(file);
    try { for (const [user, bundle] of bundles) copy.prepare("INSERT OR REPLACE INTO bundles VALUES (?, ?)").run(user, bundle); } finally { copy.close(); }
  }

  /** Once a day: what nobody needs any more goes, and a copy is made. */
  async tidy(now = Date.now()) {
    const months = this.setting("months", 0);
    this.all_or_nothing(() => {
      this.run("DELETE FROM sessions WHERE ends < ?", now);
      if (months) this.run("DELETE FROM users WHERE role = 'student' AND seen < ?", now - months * 30.5 * 864e5);
      this.run(`DELETE FROM blobs WHERE hash NOT IN (SELECT base FROM projects WHERE base NOT NULL UNION SELECT changes FROM projects WHERE changes NOT NULL UNION SELECT changes FROM versions WHERE changes NOT NULL
        UNION SELECT base FROM tasks UNION SELECT base FROM submissions UNION SELECT changes FROM submissions WHERE changes NOT NULL UNION SELECT content FROM exhibits)`);
    });
    await this.libraries.tidy(user => !!this.get("SELECT 1 FROM users WHERE id = ?", user));
    const folder = path.join(this.folder, "backups");
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    await this.backup(path.join(folder, `codebude-${new Date(now).toISOString().slice(0, 10)}.sqlite`));
    for (const f of fs.readdirSync(folder).filter(f => /^codebude-\d{4}-\d\d-\d\d\.sqlite$/.test(f)).sort().slice(0, -7)) fs.rmSync(path.join(folder, f));
  }
  close() { this.database.close(); }
}
